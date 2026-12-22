import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,existsSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {zstdCompressSync} from 'node:zlib';
import {DatabaseSync} from 'node:sqlite';
import {runInNewContext} from 'node:vm';
import {aggregate} from '../report.mjs';
import {collect} from '../sources.mjs';
import {render} from '../build.mjs';

test('local metadata stores → private report → calendar, attribution and dedup',async t=>{
  const home=mkdtempSync(join(tmpdir(),'yearbook-fixtures-'));
  t.after(()=>rmSync(home,{recursive:true,force:true}));
  const ts=Date.parse('2026-10-01T16:05:00Z'),secret='do-not-export';
  const store=(folder,name,entries)=>{
    const dir=join(home,folder);mkdirSync(dir,{recursive:true});
    const s=entries.map(e=>JSON.stringify(e)).join('\n');
    writeFileSync(join(dir,name),name.endsWith('zst')||name.endsWith('zstd')?zstdCompressSync(s):s);
  };
  const wb={id:'id-1',type:'function_call',timestamp:ts,content:secret,providerData:{messageId:secret,requestModelId:'deepseek-v4-pro'},
    message:{usage:{input_tokens:100,cache_read_input_tokens:70,output_tokens:30,total_tokens:130}}};
  store('.workbuddy/projects/fake','test.jsonl',[wb,wb,{...wb,type:'message',role:'assistant',message:{usage:{input_tokens:7,output_tokens:3}}},
    {...wb,type:'message',role:'user',providerData:{messageId:'user'}},{...wb,id:'id-2',providerData:{messageId:'other',model:'user@host.local'},timestamp:ts+86400000}]);
  const meta={type:'session_meta',timestamp:ts,payload:{id:secret}};
  const usage={type:'token_usage_record',timestamp:ts,payload:{model:'gpt-5.5',response_id:secret,usage:{input_tokens:50,cached_input_tokens:20,output_tokens:9,reasoning_output_tokens:5}}};
  store('.codex/archived_sessions','fake.jsonl.zst',[meta,{type:'response_item',payload:{content:secret}},usage,usage]);
  const g={type:'gemini',content:secret,timestamp:ts,model:'gemini-3.1-pro',tokens:{input:10,cached:7,output:2,total:12}};
  store('.gemini/tmp/fake/chats','session-foo.jsonl',[g]);
  const kimi={timestamp:Math.floor(ts/1000),message:{type:'StatusUpdate',payload:{message_id:'km-1',token_usage:{input_other:14,input_cache_read:6,input_cache_creation:0,output:5}}}};
  store('.kimi/sessions/demo','wire.jsonl',[kimi]);
  const entry={type:'assistant/message',time:ts,data:{message:{source:{model:'deepseek-v4-pro'},content:secret},usage:{inputTokens:15,cacheReadTokens:20,outputTokens:3}}};
  store('.dsh/sessions/test','session.jsonl.zstd',[{type:'session',id:secret},entry]);
  const z=join(home,'.zcode/cli/db');mkdirSync(z,{recursive:true});
  const file=join(z,'db.sqlite'),db=new DatabaseSync(file);
  db.exec("PRAGMA journal_mode=WAL; CREATE TABLE model_usage(started_at,model_id,input_tokens,output_tokens,cache_read_input_tokens,cache_creation_input_tokens,computed_total_tokens,provider_total_tokens,completed_at,status)");
  const row=db.prepare('INSERT INTO model_usage VALUES(?,?,?,?,?,?,?,?,?,?)');
  row.run(ts,'glm-5.1',30,2,13,2,32,32,ts+1,'completed');
  row.run(ts,'glm-5.1',30,2,13,2,32,32,null,'running');
  row.run(ts+86400000*10,'glm-5.1',30,2,13,2,32,32,ts+1,'completed');
  db.close();
  const content=readFileSync(file);
  const data=aggregate(await collect(home,{}), new Date(ts+86400000));
  assert.deepEqual(readFileSync(file),content);
  assert.equal(existsSync(file+'-wal'),false);
  assert.equal(existsSync(file+'-shm'),false);
  assert.deepEqual(data.rows.filter(r=>r[1]==='zcode'),[['2026-10-02','zcode','glm-5.1',15,13,2,2,0]]);
  assert.equal(data.sources.find(s=>s.id==='workbuddy').status,'partial');
  assert.deepEqual(data.rows.filter(r=>r[1]==='workbuddy').map(r=>r.slice(2,7)),[['deepseek-v4-pro',30,70,0,30],['unknown',30,70,0,30]]);
  const html=await render(data);
  for(const val of [secret,home,'user@host','messageId'])assert.equal(html.includes(val),false);
  const analyze=runInNewContext(readFileSync(new URL('../view/stats.js',import.meta.url),'utf8')+'\nanalyze');
  const r=analyze(data);
  assert.equal(r.active,2);assert.equal(r.streak,2);
  assert.equal(r.total,260+59+12+25+38+32);assert.equal(r.list.length,6);
  assert.equal(r.months[9].total,r.total);
  assert.equal(r.days[r.peak],r.total-130);
  assert.equal(r.total,r.input+r.output+r.read+r.write);
  assert.equal(r.weeks[4],1);
});

test('Claude history uses one source per day, excludes unrelated apps and all-time counters',async t=>{
  const home=mkdtempSync(join(tmpdir(),'yearbook-claude-'));
  t.after(()=>rmSync(home,{recursive:true,force:true}));
  mkdirSync(join(home,'.claude/projects/demo'),{recursive:true});
  mkdirSync(join(home,'.cc-switch'));
  const secret='do-not-copy';
  const event={type:'assistant',timestamp:'2026-01-01T20:00:00Z',requestId:'r1',uuid:'uuid1',
    message:{id:'m1',model:'glm-5',role:'assistant',content:secret,usage:{input_tokens:8,output_tokens:3}}};
  writeFileSync(join(home,'.claude/projects/demo/one.jsonl'),[event,event].map(x=>JSON.stringify(x)).join('\n'));
  const file=join(home,'.cc-switch/cc-switch.db'),db=new DatabaseSync(file);
  db.exec(`CREATE TABLE usage_daily_rollups(date,app_type,model,input_tokens,output_tokens,cache_read_tokens,cache_creation_tokens);
    INSERT INTO usage_daily_rollups VALUES('2026-01-02','claude','glm-4.7',100,0,0,0),
      ('2026-01-03','claude','glm-4.7',2,3,15,0),('2026-01-03','claude','glm-5.1',4,0,0,0),
      ('2026-01-04','codex','glm-5',20,20,20,20),('2026-02-30','claude','glm-5',8,1,2,3)`);
  db.close();
  const before=readFileSync(file);
  writeFileSync(join(home,'.claude/stats-cache.json'),JSON.stringify({
    firstSessionDate:'2024-01-01',metadata:secret,modelUsage:{'glm-5':{inputTokens:900}},
    dailyModelTokens:['2026-01-02','2026-01-03','2026-01-04','2025-12-31'].map(date=>({date,tokensByModel:{'glm-5':7,[secret]:secret}}))
  }));
  const raw=await collect(home,{}),today=new Date('2026-05-11T00:00:00Z');
  const data=aggregate(raw,today);
  assert.deepEqual(readFileSync(file),before);
  assert.equal(data.sources.find(s=>s.id==='claude-code').status,'partial');
  assert.deepEqual(data.rows.map(r=>[...r.slice(0,3),r.slice(3).reduce((a,b)=>a+b)]),[
    ['2026-01-02','claude-code','glm-5',11],['2026-01-03','claude-code','glm-4.7',20],
    ['2026-01-03','claude-code','glm-5.1',4],['2026-01-04','claude-code','glm-5',7]]);
  const analyze=runInNewContext(readFileSync(new URL('../view/stats.js',import.meta.url),'utf8')+'\nanalyze');
  const baseline=analyze(data);
  assert.equal(baseline.undivided,7);
  assert.equal(baseline.total,42);
  const manual={from:'2026-01',tokens:1234567,extra:secret};
  const report=aggregate(raw,today,manual);
  assert.equal((await render(report)).includes(secret),false);
  const updated=analyze(report);
  assert.equal(updated.total,42+manual.tokens);
  assert.equal(updated.recorded,42);
  assert.equal(updated.list[0].id,'trae');
  assert.equal(updated.list[0].days,undefined);
  assert.equal(updated.active,3);
  assert.deepEqual(updated.months,baseline.months);
  assert.deepEqual(updated.ranked,baseline.ranked);
  assert.equal(updated.portrait,baseline.portrait);
  for(const bad of [{...manual,tokens:-1},{...manual,from:'2026-12'},{...manual,from:'2025-01'}])
    assert.throws(()=>aggregate(raw,today,bad),/Invalid Trae/);
  raw.trae.records=[{timestamp:today.getTime(),model:'glm-5',input:3,output:1,cacheRead:0,cacheWrite:0}];
  assert.equal(analyze(aggregate(raw,today,manual)).total,46);
});

test('agent board fits 1–16 sources, folds overflow beyond 8, and respects visibility',()=>{
  const scripts=['stats.js','art.js'].map(name=>readFileSync(new URL('../view/'+name,import.meta.url),'utf8'));
  const {drawAgentBoard,palettes,names,short}=runInNewContext(scripts.join('\n')+'\n({drawAgentBoard,palettes,names,short})');
  const agents=Object.values(names).map((name,i)=>({name,total:17654321-i*950000}));
  for(const p of palettes)for(const tall of [false,true])for(const hide of [false,true])for(let n=1;n<=agents.length;n++){
    const items=agents.slice(0,n);
    const labels=[];
    const c={save(){},restore(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},createLinearGradient(){return {addColorStop(){}}},
      measureText(){return {width:100}},fillText(text,x,y){labels.push(text);assert.ok(x>=0&&x<=1440&&y>2016&&y<(tall?3120:2560))}};
    drawAgentBoard(c,items,p,hide,tall);
    assert.equal(labels.includes(n+' 个 Agent'),true);
    const expected=n>8?[...items.slice(0,7),{name:'其他 '+(n-7)+' 个',total:items.slice(7).reduce((s,x)=>s+x.total,0)}]:items;
    for(const item of expected){
      assert.equal(labels.filter(s=>s===item.name).length,1);
      assert.equal(labels.includes(short(item.total)),!hide);
    }
    assert.equal(labels.includes('TOKEN'),!hide);
  }
});
