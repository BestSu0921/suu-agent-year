import { normalizeModel,dayFormatter } from './vendor/wrapped/report.js';
import { agents } from './sources.mjs';

const zone = 'Asia/Shanghai';
const formatDay = dayFormatter(zone);

// Only expose recognizable public model codes. Unrecognized labels share a single bucket.
const product = /^(?:gpt|gemini|gemma|claude|glm|deepseek|kimi|qwen|grok|minimax|hunyuan|doubao|gptoss|o[1-9])(?:[0-9]|[.-]|$)/;
const word = /^(?:[0-9]+(?:o|b|k|m|t|a[0-9]+b)?|[ovkmr]\d+[a-z]?|flash|thinking|lite|plus|codex|extra|turbo|mini|haiku|opus|sonnet|preview|fast|latest|chat|pro|max|high|medium|low|exp|nano|air|reasoner|coder|code|vision|swe|instant|xhigh|spark|astra|argon|ultra|oss|instruct|a\d+b|auto)$/;
export function displayModel(raw) {
  const normalized = normalizeModel(raw);
  if (!product.test(normalized) || normalized.length > 48 || /\d{9}/.test(normalized)) return 'unknown';
  const parts = normalized.replace(/^(?:gpt|gemini|gemma|claude|glm|deepseek|kimi|qwen|grok|minimax|hunyuan|doubao|gptoss|o[1-9])/, '')
    .split(/[.-]/).filter(Boolean);
  return parts.every(p => word.test(p)) ? normalized : normalized.match(product)[0].replace(/[.\d-]$/,'') + '-other';
}

function coverage(name, stats, counted, dropped) {
  const warnings = stats.warnings;
  const notes = [];
  if (warnings.failed) notes.push('无法读取本地用量记录');
  if (warnings['sqlite-unavailable']) notes.push('当前 Node.js 不支持内置 SQLite，建议升级到 Node.js 24+ 后重跑');
  if (warnings.switchDays) notes.push('CC Switch 日汇总补入 '+warnings.switchDays+' 天');
  if (warnings.cacheDays) notes.push('Claude 统计缓存补入 '+warnings.cacheDays+' 天，未拆分输入输出');
  if (warnings.switchDays || warnings.cacheDays) notes.push('同日只用一个来源，历史记录可能不完整');
  if (warnings.opaque) notes.push('本机数据库没有可直接读取的 SQLite 格式，未解密');
  if (warnings.unsupported) notes.push('未识别可核对的用量表');
  if (warnings.conflict) notes.push('同一请求出现不同计数，只保留总量最大的一条');
  if (warnings['fork-parent-missing'] || warnings['fork-boundary-unresolved']) notes.push('部分分叉缺少父记录，可能存在重放');
  if (warnings['protobuf-metadata-skipped'] || warnings['generation-timestamp-missing']) notes.push('部分用量缺少时间或无法解码');
  if (warnings['provider-mismatch']) notes.push('部分服务商总量与本地分项不一致，按本地分项统计');
  if (stats.skipped || stats.malformed || warnings['directory-unreadable'] || warnings['session-generation-invalid']) notes.push('部分文件或记录无法解析');
  if (dropped || warnings.inconsistent || warnings['missing-id'] || warnings['usage-bucket-anomaly'] || warnings['usage-timestamp-missing']) notes.push('已跳过无法核对的用量');
  const status = counted ? (notes.length ? 'partial' : 'ok') : 'missing';
  if (!counted && !notes.length) notes.push(!stats.files ? '没有找到本地用量日志' :
    stats.records ? '统计期内没有可计入的用量' : '找到了日志，未发现可用的 Token 计数');
  if (warnings.mirror || warnings['duplicate-conversation-step'] || warnings['fork-replay-records-removed']) notes.push('已排除可确认的重复记录');
  return { id:name, status, notes };
}

export function aggregate(data, today = new Date(), manual = null) {
  const asOf = [formatDay(today.getTime()), '2026-12-31'].sort()[0];
  const groups = new Map();
  let sum = 0;
  const sources = agents.map(name => {
    const { records, stats } = data[name];
    let dropped = false, counted = false;
    for (const r of records) {
      const counts = [r.input,r.cacheRead,r.cacheWrite,r.output,r.undivided??0];
      if (!Number.isSafeInteger(r.timestamp) || Math.abs(r.timestamp)>8640000000000000 ||
          !counts.every(n=>Number.isSafeInteger(n) && n>=0)) { dropped=true; continue; }
      const day = formatDay(r.timestamp);
      if (!day.startsWith('2026-') || day > asOf || !counts.some(Boolean)) continue;
      const model = displayModel(r.model);
      const key = [day,name,model].join('|');
      const row = groups.get(key) ?? [day,name,model,0,0,0,0,0];
      counts.forEach((n,i)=>{
        if (i===4) { if(n) row[8]=(row[8]??0)+n; }
        else row[i+3]+=n;
        sum+=n;
      });
      if (r.unknownCache) row[7] += r.input;
      groups.set(key,row);
      counted = true;
    }
    return coverage(name, {...stats,records:records.length},counted,dropped);
  });
  const trae=sources.find(s=>s.id==='trae');
  if (manual && trae.status==='missing') {
    const {from,tokens}=manual;
    if (typeof from!=='string'||!/^2026-(0[1-9]|1[0-2])$/.test(from)||from>asOf.slice(0,7)||
        !Number.isSafeInteger(tokens)||tokens<1) throw Error('Invalid Trae estimate');
    trae.status='manual';
    trae.estimate={from,tokens};
    sum+=tokens;
  }
  if (!Number.isSafeInteger(sum)) throw Error('Unsafe sum');
  const rows = [...groups.values()].sort((a,b)=>a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]) || a[2].localeCompare(b[2]));
  return { schema:'agent-year-v1',year:2026,tz:zone,asOf,sources,rows };
}
