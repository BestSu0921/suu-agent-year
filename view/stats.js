'use strict';
const names = {
  codex:'Codex', 'claude-code':'Claude Code', antigravity:'Antigravity', 'gemini-cli':'Gemini CLI',
  workbuddy:'WorkBuddy', zcode:'ZCode', dsh:'DeepSeek Harness',
  opencode:'OpenCode', openclaw:'OpenClaw', cline:'Cline', 'roo-code':'Roo Code',
  'kilo-code':'Kilo Code', 'kimi-cli':'Kimi CLI', 'qwen-code':'Qwen Code', grok:'Grok',
  trae:'Trae'
};
const units=n=>n>=1e8?[1e8,'亿']:n>=1e4?[1e4,'万']:[1,''];
function short(n) {
  const [scale,unit]=units(n);
  return Number((n/scale).toFixed(n/scale>=100?1:2))+unit;
}
const pretty=n=>n.toLocaleString('zh-CN');
const pad=n=>String(n).padStart(2,'0');
const pct=(a,b)=>!b?'—':(a>0&&a/b<.001?'<0.1':Number((100*a/b).toFixed(1)))+'%';
const iso=i=>new Date(Date.UTC(2026,0,i+1)).toISOString().slice(0,10);
const md=i=>iso(i).slice(5).replace('-','.');
const monthOf=i=>Number(iso(i).slice(5,7));
const dateOf=i=>Number(iso(i).slice(8));
const indexOfDay=s=>Math.round((Date.parse(s+'T00:00:00Z')-Date.UTC(2026,0,1))/86400000);
const weekDay=i=>(i+3)%7;
const weekNames=Array.from('一二三四五六日');
const weekdays=i=>'周'+weekNames[weekDay(i)];
const monthStarts=Array.from({length:13},(_,i)=>(Date.UTC(2026,i,1)-Date.UTC(2026,0,1))/86400000);
const rank=list=>[...list].sort((a,b)=>b.total-a.total);
const when=i=>monthOf(i)+' 月 '+dateOf(i)+' 日';
function formatModel(id) {
  if(id==='unknown')return '未识别型号';
  const title=id.replace(/-other$/, ' · 其他型号').replace(/^[a-z]+/,p=>({
    gpt:'GPT',glm:'GLM',deepseek:'DeepSeek',qwen:'Qwen',minimax:'MiniMax',gemini:'Gemini',claude:'Claude',
    gemma:'Gemma',hunyuan:'Hunyuan',doubao:'Doubao',kimi:'Kimi',grok:'Grok'})[p]||p);
  return title.replace(/^(Gemini|Claude|DeepSeek|Kimi|MiniMax|Hunyuan|Doubao)-/,'$1 ').replace(/-(?=[a-z])/g,' ').replace(/\b[a-z]/g,c=>c.toUpperCase());
}
function analyze(data) {
  const blank=()=>Array(365).fill(0);
  const days=blank(), agents=new Map(), models=new Map(), weeks=Array(7).fill(0);
  const months=Array.from({length:12},(_,i)=>({n:i+1,total:0,active:0,peak:monthStarts[i]}));
  let total=0,input=0,read=0,write=0,output=0,unsplit=0,undivided=0;
  function add(map,id,name,day,t) {
    if(!map.has(id))map.set(id,{id,name,total:0,days:blank(),active:0});
    const item=map.get(id);
    if(!item.days[day])item.active++;
    item.days[day]+=t;
    item.total+=t;
  }
  for(const [day,a,m,i,r,w,o,u,other=0] of data.rows) {
    const t=i+r+w+o+other,idx=indexOfDay(day);
    undivided+=other;
    if(!t)continue;
    total+=t;input+=i;read+=r;write+=w;output+=o;unsplit+=u;
    days[idx]+=t;
    add(agents,a,names[a],idx,t);
    add(models,m,formatModel(m),idx,t);
  }
  const first=days.findIndex(Boolean),last=days.findLastIndex(Boolean);
  let current=0,streak=0,streakEnd=0,active=0,peak=0;
  for(let d=0;d<days.length;d++) {
    if(!days[d]){current=0;continue;}
    weeks[weekDay(d)]++;
    current++;active++;
    if(current>streak){streak=current;streakEnd=d;}
    if(days[d]>days[peak])peak=d;
    const mo=months[monthOf(d)-1];
    mo.total+=days[d];mo.active++;
    if(days[d]>days[mo.peak])mo.peak=d;
  }
  const list=rank(agents.values()),ranked=rank(models.values());
  const topModel=ranked.find(x=>x.id!=='unknown');
  const best=rank(months)[0],work=weeks.slice(0,5).reduce((x,y)=>x+y,0);
  const start=streakEnd-streak+1;
  const density=active/(last-first+1);
  const portrait=!total?'尚无记录':active<=7?'初次相遇':streak>=30?'长跑者':density>=.68?'常驻搭档':
    list.length>=3&&list[0].total/total<.65?'多面手':days[peak]>total/active*4?'冲刺者':'探索者';
  const reason=!total?'':active<=7?'今年有 '+active+' 天和 AI 一起度过':streak>=30?'至少连续 30 天有使用记录':density>=.68?'首末记录之间，超过三分之二的日子有使用记录':
    portrait==='多面手'?'使用过至少 3 个 Agent，单个占比均低于 65%':portrait==='冲刺者'?'最高单日用量超过活跃日均值的 4 倍':'使用记录分布在不同的日子里';
  const recorded=total;
  const estimate=data.sources.find(s=>s.id==='trae')?.estimate;
  if(estimate){
    list.push({id:'trae',name:names.trae,total:estimate.tokens,estimate});
    list.sort((a,b)=>b.total-a.total);
    total+=estimate.tokens;
  }
  return {days,total,recorded,estimate,undivided,active,first,last,peak,streak,streakEnd,start,ranked,list,topModel,months,best,weeks,
    work,density,portrait,reason,input,read,write,output,unsplit,cache:pct(read,input+read+write-unsplit),
    cutoff:indexOfDay(data.asOf),asOf:data.asOf,sources:data.sources};
}
