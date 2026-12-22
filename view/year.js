const $=s=>document.querySelector(s);
const archive=JSON.parse($('#archive').textContent);
const R=analyze(archive);
if(archive.demo) document.title='示例 · '+document.title;
const tabs=['总览','搭档','月历','画像','海报'];
let page=0,ranking='agent',choice=0,month=R.best.n,style=0,conceal=false,tall=false;
const svg=i=>`<svg aria-hidden="true"><use href="#${i}"/></svg>`;
const nextTitles=['看看年度搭档','翻阅月历','查看年度画像','制作海报','回到开头'];
const plate=(n,en)=>`<div class="plate">${svg('star')} <span>${pad(n)}</span><i></i>${en}</div>`;
const goPoster=()=>`<button class="textBtn" data-go="4">直接看海报 ${svg('arr')}</button>`;
const metric=(key,value,hint='')=>`<div><div>${key}</div><b title="${hint}">${value}</b></div>`;
const hero=(n,unit)=>`<div class="hero"><strong>${n}</strong>${unit?`<span>${unit}</span>`:''}</div>`;
const header=(heading)=>`<h1>${heading}</h1>`;
const titleDate=(first,last)=>first===last?when(first):when(first)+' — '+when(last);
const sliceOf=(val,base)=>base?Math.max(val/base*100,0):0;
const circle=(text,sub,over='')=>`<div class="dialText">${over?`<small>${over}</small>`:svg('star')}<b>${text}</b><span>${sub}</span></div>`;
function dial(text,sub,over,caption) {
  return `<section class="instrument"><div class="wheel"><canvas id="ring" width="1300" height="1300" aria-hidden="true"></canvas>
    <div id="readout">${circle(text,sub,over)}</div>
    <div class="pointer" hidden><i></i></div>
    <div id="scrub" tabindex="0" role="slider" aria-label="按日查看 Token，用上下方向键选择日期" aria-valuemin="1" aria-valuemax="${R.cutoff+1}" aria-valuenow="${R.peak+1}"></div>
    </div><div class="dialFoot"><span>${svg('star')} ${caption}</span><i></i>沿环查看每日用量</div></section>`;
}
function overview(){
  return `<article class="copy">
      ${plate(1,'YEAR IN ORBIT')}
      ${header('这一年，和 AI 一起走过')}
      ${hero(R.active,'天')}
    <p class="intro">${R.active===1?when(R.first):'从 '+when(R.first)+' 到 '+when(R.last)}，<br>你和 <strong>${R.list.length} 个 Agent</strong> 留下了这圈星轨。</p>
      <div class="metrics">${metric('累计 Token',short(R.total),pretty(R.total))}${metric('最长连续',R.streak+' 天')}${metric('活跃月份',R.months.filter(m=>m.active).length+' 个月')}</div>
      ${goPoster()}
    </article>${dial('2026','每日用量','','单日峰值 '+md(R.peak))}`;
}
function partners(){
  return `<article class="copy">${plate(2,'IN GOOD COMPANY')}${header('今年的主力搭档')}
    <div class="switch" role="group" aria-label="排行方式">
      <button data-rank="agent" aria-pressed="${ranking==='agent'}">Agent</button><button data-rank="model" aria-pressed="${ranking==='model'}">模型</button>
    </div>
    <div class="ranking" id="rankList"></div>
    <p class="fine">按 Token 用量排序，点选一行查看详情。</p>
    </article><div id="component"></div>`;
}
function drawRank(){
  const order=ranking==='agent'?R.list:R.ranked;
  const entry=order[choice];
  const list=$('#rankList');
  if(!list.firstChild)list.innerHTML=order.map((r,i)=>`<button data-row="${i}" aria-pressed="false">
      <small>${pad(i+1)}</small><div><div><strong>${r.name}</strong><span title="${pretty(r.total)}">${short(r.total)}</span></div>
      <div class="meter"><i style="width:${sliceOf(r.total,order[0].total)}%"></i></div></div>
    </button>`).join('');
  list.querySelectorAll('[data-row]').forEach((e,i)=>e.setAttribute('aria-pressed',String(i===choice)));
  if(entry.estimate){
    $('#component').innerHTML=`<section class="instrument"><div class="wheel shareWheel" style="--part:${360*entry.total/R.total}deg">
      <div id="readout">${circle(pct(entry.total,R.total),short(entry.total)+' Token','全年占比')}</div>
      </div><div class="dialFoot">${svg('star')} Trae <i></i> ${entry.estimate.from.replace('-','.')} 起</div></section>`;
    return;
  }
  const peak=entry.days.indexOf(Math.max(...entry.days));
  const modelsOnly=ranking==='model'&&R.estimate;
  $('#component').innerHTML=dial(pct(entry.total,modelsOnly?R.recorded:R.total),entry.active+' 个活跃日',modelsOnly?'模型占比':'全年占比','单日峰值 '+md(peak));
  activateDial(entry.days);
}
function months(){
  return `<article class="copy">${plate(3,'HIGH TIDE')}${header('忙碌的日子，落在几月？')}
    <div id="monthInfo"></div>
    <div class="monthBars" aria-label="各月用量">${R.months.map(m=>`<button data-month="${m.n}" aria-label="${m.n}月，${short(m.total)} Token" ${monthStarts[m.n-1]>R.cutoff?'disabled':''}><i style="--h:${m.total/R.best.total}"></i>${pad(m.n)}</button>`).join('')}</div>
    <p class="fine">点选月份查看每天的用量，峰值在 ${R.best.n} 月。</p>
    </article><section class="calendar"><div id="monthName"></div><div class="week">${weekNames.map(s=>'<b>'+s+'</b>').join('')}</div>
    <div id="dates"></div><div id="dayInfo" aria-live="polite"></div></section>`;
}
function setMonth(){
  const m=R.months[month-1],start=monthStarts[month-1];
  document.querySelectorAll('[data-month]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.month===month)));
  $('#monthInfo').innerHTML=`<div class="mStats"><b>${pad(month)}<small>月</small></b>
  <span><strong>${m.active?short(m.total)+' Token':'未发现用量'}</strong>${m.active?m.active+' 个活跃日 · 占全年 '+pct(m.total,R.recorded):'本月没有可核对的记录'}</span></div>`;
  $('#monthName').innerHTML=`<span>2026 <i>/</i> ${pad(month)}</span><small>${m.active?'颜色越亮，用量越高':'暂无记录'}</small>`;
  let days='';
  for(let i=start;i<monthStarts[month];i++) {
    const ratio=R.days[i]?Math.pow(R.days[i]/R.days[m.peak],.42):0;
    days+=`<button data-day="${i}" aria-label="${when(i)} ${R.days[i]?pretty(R.days[i])+' Token':'无记录'}" ${i>R.cutoff?'disabled':''} style="${i===start?'grid-column:'+(weekDay(i)+1)+';':''}--lit:${ratio}" class="${ratio>.42?'bright':''}">${dateOf(i)}</button>`;
  }
  $('#dates').innerHTML=days;
  setDay(m.peak);
}
function setDay(i){
  document.querySelectorAll('[data-day]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.day===i)));
  $('#dayInfo').innerHTML=`<span>${md(i)} · ${weekdays(i)}</span><strong>${R.days[i]?pretty(R.days[i])+' Token':'无记录'}</strong>`;
}
function profile(){
  const most=R.weeks.indexOf(Math.max(...R.weeks));
  return `<article class="copy">${plate(4,'YOUR RHYTHM')}${header('你的年度画像')}
    <div class="titleWord">${R.portrait}</div>
    <p class="intro">${R.reason}。<br>${R.active===1?'第一格亮在 '+when(R.first)+'。':R.streak>1?md(R.start)+' 到 '+md(R.streakEnd)+'，连续 '+R.streak+' 天都有你和 AI 的记录。':'这些天分散在不同日期。'}</p>
    <div class="metrics">${metric('活跃日占比',pct(R.active,R.last-R.first+1),'首末记录之间的活跃日占比')}${metric('最长连续',R.streak+' 天')}${metric('峰值 / 日均',Number((R.days[R.peak]/(R.recorded/R.active)).toFixed(1))+' 倍')}</div>
    ${goPoster()}</article>
    <section class="rhythm"><div class="rhythmHead"><span>一周节奏</span><small>活跃天数</small></div>
    <div class="weekChart">${R.weeks.map((v,i)=>`<div class="${v===R.weeks[most]?'hot':''}"><i style="height:${sliceOf(v,R.weeks[most])}%"><b>${v}</b></i><span>周${weekNames[i]}</span></div>`).join('')}</div>
    <div class="insight">${svg('star')}<span>周一到周五共有 <b>${R.work}</b> 个活跃日，周末有 <b>${R.active-R.work}</b> 个。</span></div></section>`;
}
function studio(){
  return `<article class="copy">${plate(5,'POSTER STUDIO')}${header('把这一年，留在星轨里')}
    <div class="options"><div class="swatches" role="group" aria-label="海报配色">${palettes.map((p,i)=>`<button data-style="${i}" aria-pressed="${i===style}"><i style="background:linear-gradient(135deg,${p.colors[2]},${p.bg} 65%,${p.colors[6]})"></i>${p.name}</button>`).join('')}</div>
    <div class="config"><select aria-label="海报比例" id="aspect"><option value="story">分享图 9∶16</option><option value="phone" ${tall?'selected':''}>长屏 9∶19.5</option></select>
    <label class="hide"><input id="hide" type="checkbox" ${conceal?'checked':''}><i></i>隐藏 Token 用量</label></div>
    <button class="save" id="save">${svg('download')} 保存到本机</button>
    <p class="fine" id="spec"></p></div>
    </article><section class="print"><img id="poster" role="button" tabindex="0" alt="放大海报，可长按保存" width="1440" height="2560"></section>`;
}
let posterURL='',generation=0;
function updatePoster(){
  const ticket=++generation;
  const canvas=document.createElement('canvas');
  $('#save').disabled=true;
  $('.print').classList.toggle('tall',tall);
  $('#spec').textContent='PNG  ·  1440 × '+(tall?'3120':'2560')+'  ·  点击放大，长按可保存';
  document.querySelectorAll('[data-style]').forEach((btn,i)=>btn.setAttribute('aria-pressed',String(i===style)));
  drawPoster(canvas,R,style,conceal,tall);
  canvas.toBlob(blob=>{
    if(page!==4||ticket!==generation)return;
    if(!blob){toast('海报生成失败，请重新选择配色');return;}
    if(posterURL)URL.revokeObjectURL(posterURL);
    posterURL=URL.createObjectURL(blob);
    $('#poster').src=posterURL;$('#save').disabled=false;
  },'image/png');
}
function download(url,file){
  const a=document.createElement('a');
  a.href=url;a.download=file;
  document.body.append(a);a.click();a.remove();
}
function activateDial(days){
  const ring=$('#ring'),target=$('#scrub'),text=$('#readout'),pointer=$('.pointer');
  drawDial(ring,days,palettes[0],-1,R.cutoff);
  const initial=text.innerHTML;
  let day=days.indexOf(Math.max(...days));
  target.setAttribute('aria-valuenow',day+1);
  function display(i){
    day=i;
    text.innerHTML=circle(md(i),days[i]?short(days[i])+' Token':i>R.cutoff?'统计期外':'无记录',weekdays(i));
    pointer.hidden=false;
    pointer.style.transform='rotate('+(i*360/365)+'deg)';
    target.setAttribute('aria-valuenow',Math.min(i,R.cutoff)+1);
    target.setAttribute('aria-valuetext',when(i)+(days[i]?pretty(days[i])+' Token':i>R.cutoff?'统计期外':'无记录'));
  }
  function reset(){text.innerHTML=initial;pointer.hidden=true;}
  function follow(e){
    const b=target.getBoundingClientRect(),x=e.clientX-b.left-b.width/2,y=e.clientY-b.top-b.height/2;
    const radius=Math.hypot(x,y)/b.width;
    if(radius<.18||radius>.495){reset();return;}
    const i=Math.round(((Math.atan2(y,x)+Math.PI/2+tau)%tau)*365/tau)%365;
    if(day!==i||pointer.hidden)display(i);
  }
  target.onpointermove=follow;target.onpointerdown=follow;
  target.onpointerleave=e=>{if(e.pointerType==='mouse')reset();};
  target.onblur=reset;
  target.onkeydown=e=>{
    if(e.key==='Escape')reset();
    if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
    e.preventDefault();display(e.key==='Home'?0:e.key==='End'?R.cutoff:Math.max(0,Math.min(R.cutoff,day+(e.key==='ArrowUp'?1:-1))));
  };
}
function sourceDetails(){
  const statuses={ok:'已计入',partial:'部分计入',missing:'未采集',manual:'手动估算'};
  const hints={
    codex:'当前与归档会话，排除可识别的分叉重放',
    'claude-code':'Claude Code 会话用量，按请求合并流式计数',
    antigravity:'桌面端和 CLI 的生成用量元数据',
    'gemini-cli':'本地聊天记录中的用量字段',
    workbuddy:'按模型请求去重，包含工具调用',
    zcode:'已结束的模型调用，不重复加回合汇总',
    dsh:'优先使用可读取的最新一代会话记录',
    opencode:'本地 SQLite 与消息存储中的用量元数据',
    openclaw:'本地会话日志中的模型用量记录',
    cline:'本地任务与新版会话消息中的用量字段',
    'roo-code':'本地扩展任务记录中的 API 用量',
    'kilo-code':'本地扩展任务与 CLI 记录中的用量字段',
    'kimi-cli':'本地会话 wire 日志中的用量更新',
    'qwen-code':'本地用量台账与历史对话记录',
    grok:'本地会话中的回合完成用量字段',
    trae:'仅检查本地库格式'
  };
  return `<div class="dialogHead"><h2 id="sourceTitle">数据来源</h2><button id="dismiss" aria-label="关闭">${svg('close')}</button></div>
    <p class="fine">${archive.demo?'模拟样例，未扫描本机。':''}截至 ${R.asOf.replaceAll('-','.')}，共计入 ${R.list.length} 个 Agent。未采集的来源不按零用量计算。</p>
    <div class="details">${R.sources.map(s=>{
      const obj=R.list.find(x=>x.id===s.id);
      return `<div class="src"><div><b>${names[s.id]}</b><small class="${s.status}">${statuses[s.status]}</small>${obj?`<span title="${pretty(obj.total)}">${short(obj.total)} Token</span>`:''}</div>
        <p>${s.estimate?'自 '+s.estimate.from.replace('-',' 年 ')+' 月起，仅计入总量和 Agent 榜，不推算日期或模型。':''}${(s.notes.length?s.notes:[hints[s.id]]).join('。')}</p></div>`;
    }).join('')}</div>
    ${R.total?`<details><summary>统计口径与分项</summary>
    <p>按北京时间归日。仅统计本机保留且能识别的用量。同一天跨多个 Agent 只算一个活跃日。不同工具的记录方式有差异，汇总适合看趋势。</p>
    <p>输入含未拆分部分 ${pretty(R.input)}，缓存读取 ${pretty(R.read)}，缓存写入 ${pretty(R.write)}，输出 ${pretty(R.output)}。${R.undivided?'另有日汇总未分项 '+pretty(R.undivided)+'。':''}</p>
    ${R.estimate?`<p>有日期的记录 ${pretty(R.recorded)}，另加 Trae 手动估算 ${pretty(R.estimate.tokens)}。月历、活跃日、画像和模型榜只用有日期的记录。</p>`:''}
    <p>总计 ${pretty(R.total)} Token。无法识别的模型合并显示。活跃日占比按首末记录之间计算，日均按活跃日计算。</p>
    </details>`:''} <p class="fine">页面只带用量汇总和来源状态，所有交互均在本机完成。</p>`;
}

const dialog=$('#sources'),stage=$('#stage');
let toastId;
function toast(text){
  clearTimeout(toastId);$('#tip').textContent=text;
  toastId=setTimeout(()=>$('#tip').textContent='',3000);
}
function show(n,initial=false){
  if(!R.recorded||n<0||n>4||(!initial&&page===n))return;
  const backward=n<page;
  page=n;
  if(posterURL){URL.revokeObjectURL(posterURL);posterURL='';}
  document.querySelectorAll('nav button').forEach((b,i)=>{
    if(i===page)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');
  });
  stage.className='scene s'+page+(backward?' back':'');
  stage.innerHTML=[overview,partners,months,profile,studio][page]();
  if(page===0)activateDial(R.days);
  if(page===1)drawRank();
  if(page===2)setMonth();
  if(page===4)updatePoster();
  $('#prev').disabled=page===0;
  $('#next').innerHTML=nextTitles[page]+svg('arr');
  $('#mark').textContent=pad(page+1);
  $('#track').style.setProperty('--done',(20+page*20)+'%');
  if(!initial) {
    if(!document.activeElement.closest('button'))stage.focus({preventScroll:true});
    window.scrollTo({top:0,behavior:'instant'});
  }
}
$('#sourceBtn').onclick=()=>{dialog.showModal();dialog.scrollTop=0;};
dialog.innerHTML=sourceDetails();
$('#dismiss').onclick=()=>dialog.close();
dialog.onclick=e=>{if(e.target===dialog){const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close();}};
$('#scope').textContent=R.list.length+' / '+R.sources.length;
$('#home').onclick=()=>show(0);
$('#to').textContent='截至 '+R.asOf.replaceAll('-','.');
$('#tabs').innerHTML=tabs.map((label,i)=>`<button data-go="${i}"><span>${pad(i+1)}</span>${label}</button>`).join('');
$('#next').onclick=()=>show((page+1)%5);
$('#prev').onclick=()=>show(page-1);
document.addEventListener('click',event=>{
  const b=event.target.closest('button');
  if(!b)return;
  const d=b.dataset;
  if(d.go!=null)show(+d.go);
  if(d.rank&&d.rank!==ranking){
    choice=0;ranking=d.rank;
    document.querySelectorAll('[data-rank]').forEach(el=>el.setAttribute('aria-pressed',String(el===b)));
    $('#rankList').replaceChildren();drawRank();
  }
  if(d.row!=null&&+d.row!==choice){choice=+d.row;drawRank();}
  if(d.month){month=+d.month;setMonth();}
  if(d.day!=null)setDay(+d.day);
  if(d.style!=null&&+d.style!==style){style=+d.style;updatePoster();}
  if(b.id==='save'&&posterURL)download(posterURL,'AI-2026-'+palettes[style].name+(tall?'-长屏':'')+'.png');
});
const enlarge=$('#enlarge');
function zoom(){
  if(!posterURL||$('#save').disabled)return;
  $('#enlarge img').src=posterURL;
  enlarge.showModal();
}
enlarge.onclick=()=>enlarge.close();
stage.addEventListener('click',e=>{if(e.target.id==='poster')zoom();});
document.addEventListener('change',e=>{
  if(e.target.id==='hide'){conceal=e.target.checked;updatePoster();}
  if(e.target.id==='aspect'){tall=e.target.value==='phone';updatePoster();}
});
document.addEventListener('keydown',e=>{
  if(dialog.open||enlarge.open||e.target.tagName==='SELECT'||e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
  if(e.target.id==='poster'&&['Enter',' '].includes(e.key)){e.preventDefault();zoom();return;}
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();show(page+(e.key==='ArrowRight'?1:-1));}
});
let startSwipe;
stage.addEventListener('touchstart',e=>{
  startSwipe=e.touches.length===1&&!e.target.closest('button, label, #scrub, .ranking, img')?e.touches[0]:null;
},{passive:true});
stage.addEventListener('touchend',e=>{
  if(!startSwipe)return;
  const dx=e.changedTouches[0].clientX-startSwipe.clientX,dy=e.changedTouches[0].clientY-startSwipe.clientY;
  startSwipe=null;
  if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.7)show(page+(dx<0?1:-1));
},{passive:true});
if(R.recorded)show(0,true);
else{
  $('#tabs').hidden=true;$('#moves').hidden=true;$('.step').hidden=true;
  stage.innerHTML=`<article class="empty"><h1>还没有逐日用量</h1><p>${R.estimate?'Trae 手动估算 '+short(R.total)+' Token，缺少日期，暂时无法生成星轨。':'本机没有找到 2026 年可计入的记录。'}</p><button class="textBtn" id="inspect">查看数据来源 ${svg('arr')}</button></article>`;
  $('#inspect').onclick=()=>$('#sourceBtn').click();
}
