import { homedir } from 'node:os';
import { join } from 'node:path';
import { closeSync, lstatSync, openSync, readSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { parseClaudeDays } from './vendor/wrapped/metadata.js';
import { dayFormatter } from './vendor/wrapped/report.js';
import { scan } from './vendor/wrapped/scan.js';
import { AgentStore, usageRecord } from './vendor/wrapped/agent-stores.js';
import { sqliteModule, warning } from './vendor/wrapped/sqlite.js';
import { timestamp, tokenSum } from './vendor/wrapped/types.js';
import { localPath, readOnlyDb } from './readonly.mjs';

export const agents = [
  'codex', 'claude-code', 'antigravity', 'gemini-cli',
  'workbuddy', 'zcode', 'dsh',
  'opencode', 'openclaw', 'cline', 'roo-code', 'kilo-code', 'kimi-cli', 'qwen-code', 'grok',
  'trae',
];
const envKeys = [
  'CODEX_HOME', 'CLAUDE_CONFIG_DIR', 'DSH_HOME', 'GEMINI_CLI_HOME',
  'WORKBUDDY_HOME', 'ZCODE_STORAGE_DIR', 'APPDATA',
  'CLINE_DIR', 'CLINE_DATA_DIR', 'CLINE_SESSION_DATA_DIR',
  'KIMI_SHARE_DIR', 'QWEN_HOME', 'QWEN_RUNTIME_DIR', 'XDG_DATA_HOME',
];
const cleanEnv = env => Object.fromEntries(envKeys
  .filter(k => env[k] && localPath(env[k])).map(k => [k, env[k]]));

function inclusive(source, time, model, key, i, o, read, write, total, stats) {
  if (![i, o, read, write].every(n => Number.isSafeInteger(n) && n >= 0) || read + write > i ||
      (total != null && total !== 0 && total !== i + o)) {
    warning(stats, 'inconsistent');
    return;
  }
  return usageRecord(source, model, timestamp(time), key,
    { input: i - read - write, output: o, cacheRead: read, cacheWrite: write }, stats);
}

export async function workbuddy(home, env, stats) {
  const store = new AgentStore(stats);
  const roots = [join(home, '.workbuddy'), join(home, '.workbuddy-ai'), env.WORKBUDDY_HOME].filter(Boolean);
  const paths = await store.files(roots.map(root => join(root, 'projects')).filter(localPath), n => n.endsWith('.jsonl'));
  stats.files = paths.length;
  const calls = new Map();
  for (const path of paths) {
    await store.lines(path, d => {
      if (d.type !== 'function_call' && !(d.type === 'message' && d.role === 'assistant')) return;
      if (d.status && !['completed', 'success', 'done'].includes(d.status)) return;
      const p = d.providerData ?? {};
      const u = d.message?.usage;
      const raw = p.rawUsage;
      if (!u && !raw) return;
      const id = p.messageId || d.message?.id || d.id;
      if (!id) return warning(stats, 'missing-id');
      const i = u?.input_tokens ?? raw?.prompt_tokens;
      const o = u?.output_tokens ?? raw?.completion_tokens;
      const read = u?.input_tokens_details?.cached_tokens ?? u?.cache_read_input_tokens ?? u?.cached_input_tokens
        ?? raw?.prompt_cache_hit_tokens ?? raw?.cache_read_input_tokens ?? raw?.cached_tokens;
      const write = u?.cache_creation_input_tokens ?? u?.cache_write_input_tokens
        ?? raw?.prompt_cache_write_tokens ?? raw?.cache_creation_input_tokens ?? 0;
      const r = inclusive('workbuddy', d.timestamp, p.requestModelId || d.message?.model || p.model,
        id, i, o, read ?? 0, write, u?.total_tokens ?? raw?.total_tokens, stats);
      if (!r) return;
      if (read == null) r.unknownCache = true;
      const prior = calls.get(id);
      if (prior) {
        const conflict = ['input','output','cacheRead','cacheWrite'].some(k => r[k] !== prior[k]);
        warning(stats, conflict ? 'conflict' : 'mirror');
        if (tokenSum(prior) >= tokenSum(r)) return;
      }
      calls.set(id, r);
    });
  }
  return Array.from(calls.values());
}

export async function zcode(home, env, stats) {
  const dirs = [...new Set([env.ZCODE_STORAGE_DIR, join(home,'.zcode','cli')].filter(Boolean))];
  const dbPath = dirs.map(p => join(p, 'db', 'db.sqlite'))
    .find(p => localPath(p) && lstatSync(p, {throwIfNoEntry:false})?.isFile());
  if (!dbPath) return [];
  stats.files = 1;
  const sqlite = await sqliteModule();
  if (!sqlite) {
    warning(stats, 'sqlite-unavailable');
    stats.skipped++;
    return [];
  }
  const db = readOnlyDb(sqlite, dbPath);
  const rows = [];
  try {
    const query = db.prepare("SELECT started_at, model_id, input_tokens, output_tokens, cache_read_input_tokens, cache_creation_input_tokens, computed_total_tokens, provider_total_tokens FROM model_usage WHERE completed_at IS NOT NULL AND status != 'running'");
    for (const row of query.iterate()) {
      const read = row.cache_read_input_tokens ?? 0, write = row.cache_creation_input_tokens ?? 0;
      const input = row.input_tokens === 0 ? read + write : row.input_tokens;
      const r = inclusive('zcode', row.started_at, row.model_id, '', input, row.output_tokens, read, write,
        row.computed_total_tokens || row.provider_total_tokens, stats);
      if (!r) continue;
      if (row.provider_total_tokens > 0 && row.provider_total_tokens !== tokenSum(r)) warning(stats, 'provider-mismatch');
      if (row.cache_read_input_tokens == null) r.unknownCache = true;
      rows.push(r);
    }
    return rows;
  } finally { db.close(); }
}

// Use just one level of evidence per day. A proxy may use different model aliases.
async function claudeHistory(home, env, data) {
  const {records, stats} = data;
  const day = dayFormatter('Asia/Shanghai');
  const used = new Set(records.map(r=>day(r.timestamp)));
  function supplement(rows, kind) {
    const additions = new Set();
    for (const row of rows) {
      const date = row.date;
      if (used.has(date) || typeof date !== 'string' || !/^2026-\d\d-\d\d$/.test(date)) continue;
      const ts = Date.parse(date+'T12:00:00+08:00');
      if (!Number.isFinite(ts) || day(ts)!==date) continue;
      const {input=0,output=0,cacheRead=0,cacheWrite=0,undivided=0} = row;
      const parts=[input,output,cacheRead,cacheWrite,undivided];
      if (!parts.every(n=>Number.isSafeInteger(n) && n>=0)) { stats.malformed++; continue; }
      if (!parts.some(Boolean)) continue;
      records.push({model:row.model,timestamp:ts,input,output,cacheRead,cacheWrite,undivided});
      additions.add(date);
    }
    for (const date of additions) used.add(date);
    if (additions.size) warning(stats,kind,additions.size);
  }
  const dbPath=join(home,'.cc-switch','cc-switch.db');
  try {
    if (localPath(dbPath) && lstatSync(dbPath,{throwIfNoEntry:false})?.isFile()) {
      stats.files++;
      const sqlite = await sqliteModule();
      if (!sqlite) {
        warning(stats, 'sqlite-unavailable');
        stats.skipped++;
      } else {
        const db=readOnlyDb(sqlite,dbPath);
        try {
          supplement(db.prepare(`SELECT date,model,input_tokens AS input,output_tokens AS output,
            cache_read_tokens AS cacheRead,cache_creation_tokens AS cacheWrite
            FROM usage_daily_rollups WHERE app_type='claude' AND date BETWEEN '2026-01-01' AND '2026-12-31'`).all(),'switchDays');
        } finally { db.close(); }
      }
    }
  } catch { stats.skipped++; }
  const roots=[env.CLAUDE_CONFIG_DIR,join(home,'.claude'),join(home,'.config','claude')];
  for (const root of new Set(roots.filter(Boolean))) {
    const path=join(root,'stats-cache.json');
    try {
      if (!localPath(path) || !lstatSync(path,{throwIfNoEntry:false})?.isFile()) continue;
      stats.files++;
      const days=parseClaudeDays(await readFile(path,'utf8'));
      supplement(days.flatMap(d=>Object.entries(d.tokensByModel??{}).map(([model,undivided])=>
        ({date:d.date,model,undivided}))), 'cacheDays');
    } catch { stats.skipped++; }
  }
}

// Only identify the file format. No credentials, conversation tables or remote billing endpoints.
function trae(home, env, stats) {
  const root = env.APPDATA || join(home, 'AppData', 'Roaming');
  for (const app of ['Trae','Trae CN','TRAE SOLO','TRAE SOLO CN']) {
    for (const source of ['ai-agent','ai-chat']) {
      const p = join(root, app, 'ModularData', source, 'database.db');
      if (!localPath(p) || !lstatSync(p, {throwIfNoEntry:false})?.isFile()) continue;
      stats.files++;
      const fd = openSync(p, 'r');
      try {
        const header = Buffer.alloc(16);
        readSync(fd, header);
        warning(stats, header.toString('ascii') === 'SQLite format 3\0' ? 'unsupported' : 'opaque');
      } finally { closeSync(fd); }
    }
  }
  return [];
}

export async function collect(home = homedir(), environment = process.env, onDone = () => {}) {
  const env = cleanEnv(environment);
  const result = {};
  const local = { workbuddy, zcode, trae };
  for (const name of agents) {
    const stats = { files:0, malformed:0, skipped:0, warnings:{} };
    try {
      if (local[name]) {
        result[name] = { records: await local[name](home,env,stats), stats };
      } else {
        const data = await scan({ home, env, sources:[name], workers:5 });
        result[name] = { records:data.records, stats:data.stats[name] };
        if (name==='claude-code') await claudeHistory(home,env,result[name]);
      }
    } catch {
      warning(stats,'failed');
      result[name] = { records:[],stats };
    }
    onDone(name);
  }
  return result;
}
