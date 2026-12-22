import { save } from '../build.mjs';
import { resolve } from 'node:path';
const activeIds=['codex','antigravity','gemini-cli','workbuddy','zcode','trae','dsh','claude-code','opencode','openclaw','cline','roo-code','kilo-code','kimi-cli','qwen-code','grok'];
const sources=activeIds.map((id,i)=>({id,notes:[],status:i===3?'partial':i<5&&i!==2?'ok':'missing'}));
const data={schema:'agent-year-v1',year:2026,tz:'Asia/Shanghai',asOf:'2026-12-22',sources,rows:[]};
let state=366;
for(let day=52;day<356;day++){
  state=(Math.imul(16807,state)+7)>>>0;
  if(state%7<2&&day<325)continue;
  const date=new Date(Date.UTC(2026,0,1+day)).toISOString().slice(0,10);
  const slot=day%17<2?4:day%13<2?3:day%6===4?1:0;
  const model=['gpt-5.5','gemini-3.5-pro','gemini','deepseek-v4-pro','glm-5.2'][slot];
  const volume=Math.ceil((state%189200000+1300)*(day/370)**2);
  data.rows.push([date,sources[slot].id,model,volume,volume*3,0,127001,0]);
}
data.demo=true;
await save(data,resolve('.preview'));
await save({...data,rows:[],sources:sources.map(s=>({...s,status:'missing'}))},resolve('.preview/empty'));
await save({...data,rows:[['2026-11-11','dsh','unknown',19,0,0,8,19]],sources:sources.map(s=>({...s,status:s.id==='dsh'?'ok':'missing'}))},resolve('.preview/one'));
