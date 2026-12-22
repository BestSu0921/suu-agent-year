// Both the interactive dial and the exported print use this drawing, in 1000 design units.
const tau=Math.PI*2;
const palettes=[
  {name:'极夜蓝',bg:'#070c17',edge:'#101b30',ink:'#f1f6ff',muted:'#a4b2ca',accent:'#a1e9ff',star:'#ffdcab',
   colors:['#8d9ffd','#8870f2','#81a3ff','#72edff','#caf9fe','#73b7ff','#5c76f6','#c69bff','#ffd8b2','#94d9ff','#8d9ffd']},
  {name:'云母白',bg:'#f6f3eb',edge:'#e8e4d6',ink:'#1d302d',muted:'#506a64',accent:'#187f79',star:'#b56b30',
   colors:['#1f7684','#46968a','#1e7270','#338d96','#b29454','#ce8742','#b7a577','#60a49f','#347388','#1f7684']},
  {name:'赤陶红',bg:'#210f16',edge:'#431b24',ink:'#fff3dc',muted:'#dabda9',accent:'#ffce9b',star:'#ffeebe',
   colors:['#ffcb92','#e86354','#f8996b','#f66c46','#ffba80','#fbdf99','#fc926e','#e76684','#ffae83','#ffcb92']}
];
const serif='Georgia,"Times New Roman",serif';
const han='"Microsoft YaHei","PingFang SC",sans-serif';
const mono='Consolas,"Courier New",monospace';
function seed(value) {
  let x=value>>>0;
  return ()=>((x=(Math.imul(1664525,x)+1013904223)>>>0)/4294967296);
}
function line(c,x1,y1,x2,y2,color,width=1,alpha=1){
  c.globalAlpha=alpha;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.strokeStyle=color;c.lineWidth=width;c.stroke();c.globalAlpha=1;
}
function arc(c,r,color,width,alpha=1,start=0,end=tau) {
  c.globalAlpha=alpha;c.beginPath();c.arc(0,0,r,start,end);c.strokeStyle=color;c.lineWidth=width;c.stroke();c.globalAlpha=1;
}
function glow(c,x,y,r,color,alpha) {
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color);g.addColorStop(.32,color+'72');g.addColorStop(1,color+'00');
  c.globalAlpha=alpha;c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);c.globalAlpha=1;
}
function star(c,x,y,r,color) {
  c.save();c.translate(x,y);c.fillStyle=color;c.beginPath();
  for(let i=0;i<4;i++){c.moveTo(0,0);c.lineTo(0,-r);c.quadraticCurveTo(r*.035,-r*.045,r*.72,0);c.closePath();c.rotate(Math.PI/2);}
  c.fill();c.restore();
}
function label(c,text,x,y,font,color,align='center',spacing=0,max=0) {
  c.save();c.font=font;c.textAlign=align;c.textBaseline='middle';c.fillStyle=color;
  if('letterSpacing' in c)c.letterSpacing=spacing+'px';
  if(max && c.measureText(text).width>max){
    c.translate(x,y);c.scale(max/c.measureText(text).width,1);x=0;y=0;
  }
  c.fillText(text,x,y);c.restore();
}
const angle=d=>d/365*tau-Math.PI/2;
function ray(c,a,r1,r2,color,width=1,alpha=1) {
  const x=Math.cos(a),y=Math.sin(a);
  line(c,r1*x,r1*y,r2*x,r2*y,color,width,alpha);
}
function drawDial(canvas,days,p=palettes[0],highlight=-1,cutoff=364) {
  const c=canvas.getContext('2d'),size=canvas.width;
  c.save();c.clearRect(0,0,size,size);c.translate(size/2,size/2);c.scale(size/1000,size/1000);
  const light=p===palettes[1],rand=seed(261112),max=Math.max(1,...days);
  const energy=days.map(v=>v?Math.pow(v/max,.32):0);
  const wave=energy.map((_,i)=>{let w=0;for(let k=-8;k<=8;k++)w+=energy[(i+k+365)%365]*(9-Math.abs(k));return w/81;});
  const peak=days.indexOf(Math.max(...days));
  const phase=(peak+37)/365*tau;
  const col=c.createConicGradient(-Math.PI/2,0,0);
  p.colors.forEach((s,i)=>col.addColorStop(i/(p.colors.length-1),s));
  for(let i=0;i<14;i++) {
    const a=tau*i/14;
    glow(c,295*Math.cos(a),295*Math.sin(a),182,p.colors[Math.floor(((i/14+.25)%1)*(p.colors.length-1))],light?.14:.19);
  }
  // A ruled ribbon, bent by the local two-week average. Fine filaments cross over the light.
  c.globalCompositeOperation=light?'source-over':'lighter';
  const N=730;
  const coords=Array.from({length:N},(_,j)=>{
    const a=angle(j/2), t=a+.28*phase;
    const e=wave[j>>1],inner=254+23*Math.sin(3*t-.5)+13*Math.sin(5*t+1.3)+9*Math.cos(2*t);
    const outer=316+20*Math.cos(3*t+1.2)+11*Math.sin(6*t)+42*e;
    return [a,Math.cos(a),Math.sin(a),inner,outer,e];
  });
  for(let layer=0;layer<3;layer++){
    const count=layer===0?108:layer===1?52:40;
    c.strokeStyle=col;
    for(let k=0;k<count;k++) {
      const u=k/(count-1),z=u*2-1;
      c.beginPath();
      for(let j=0;j<N;j++){
        const [a,x,y,r1,r2,e]=coords[j],v=a+.28*phase;
        let radius;
        if(!layer)radius=r1+(r2-r1)*u+32*Math.sin(4*v+u*4.6+phase)*Math.sin(Math.PI*u)+5*Math.sin(8*v+u*3);
        if(layer===1)radius=287+41*Math.sin(3*v+u*2+1.9)+20*z+8*Math.sin(7*v+u*2)+18*e;
        if(layer===2)radius=282+31*z+39*Math.sin(2*v-4*u-.4)+9*Math.cos(6*v+z)+10*e;
        c.lineTo(x*radius,y*radius);
      }
      c.closePath();c.lineWidth=k%10===0?1.5:.85;
      c.globalAlpha=(layer===0?.078:.054)*(k%10===0?1.6:1)*(light?1.65:1);
      c.stroke();
    }
  }
  c.globalAlpha=1;
  for(let i=0;i<13500;i++) {
    const a=rand()*tau-Math.PI/2,v=a+.28*phase;
    const r=291+Math.sin(3*v)*30+Math.cos(5*v)*14+(rand()+rand()+rand()-1.5)*75;
    const s=rand()**4*2+.48;
    c.fillStyle=rand()<.56?p.ink:p.colors[Math.floor((a+Math.PI/2)/tau*(p.colors.length-1))];
    c.globalAlpha=.13+rand()*.63;c.fillRect(Math.cos(a)*r,Math.sin(a)*r,s,s);
  }
  c.globalAlpha=1;c.globalCompositeOperation='source-over';
  arc(c,192,p.ink,.9,.25);arc(c,184,p.ink,.65,.21);arc(c,371,p.ink,.8,.27);arc(c,424,p.ink,.75,.22);
  for(let i=0;i<120;i++)ray(c,tau*i/120,192,i%10?196:202,p.muted,i%10?.8:1.6,i%10?.34:.84);
  for(let i=0;i<365;i++){
    const a=angle(i),e=energy[i],h=highlight<0 || monthOf(i)===highlight;
    ray(c,a,378,384+e*31,e?col:p.muted,e?3.1:1.5,h?(e?.95:i<=cutoff?.34:.11):.14);
    if(e>.7&&h)ray(c,a,389+e*31,391+e*31,p.ink,2,.85);
  }
  for(let i=0;i<12;i++){
    const a=angle(monthStarts[i]),mid=angle((monthStarts[i]+monthStarts[i+1])/2);
    ray(c,a,421,434,p.ink,1.5,.75);
    label(c,pad(i+1),Math.cos(mid)*467,Math.sin(mid)*467,'23px '+mono,highlight===i+1?p.star:p.muted,'center',1);
  }
  if(highlight>0)arc(c,424,p.star,3,.95,angle(monthStarts[highlight-1]),angle(monthStarts[highlight]));
  if(days[peak]) {
    const a=angle(peak),x=424*Math.cos(a),y=424*Math.sin(a);
    ray(c,a,346,420,p.star,1.6,.7);
    glow(c,x,y,43,p.star,.9);glow(c,x,y,17,p.star,.93);star(c,x,y,20,light?p.star:'#fff6df');
  }
  for(const [a,r,s]of [[.59,288,8],[2.83,315,11],[4.1,267,7],[5.53,304,9]]){
    const x=Math.cos(a)*r,y=Math.sin(a)*r;
    glow(c,x,y,s*3,p.ink,.35);star(c,x,y,s,p.ink);
  }
  c.restore();
}

let printDial;
function drawPoster(canvas,report,style,conceal,tall) {
  const p=palettes[style],c=canvas.getContext('2d'),rand=seed(260309);
  const {active,first,last,streak,peak,list,total,portrait,days,asOf,best,cutoff}=report;
  canvas.width=1440;canvas.height=tall?3120:2560;
  const base=c.createLinearGradient(0,0,1100,canvas.height);
  base.addColorStop(0,p.edge);base.addColorStop(.32,p.bg);base.addColorStop(.75,p.bg);base.addColorStop(1,p.edge);
  c.fillStyle=base;c.fillRect(0,0,1440,canvas.height);
  glow(c,720,1160,900,p.colors[1],style===1?.08:.135);
  for(let i=0;i<4300;i++){
    const x=rand()*1440,y=rand()*canvas.height,r=rand()**6*2+.6;
    c.fillStyle=p.ink;c.globalAlpha=rand()**2*(style===1?.16:.47);c.fillRect(x,y,r,r);
  }
  c.globalAlpha=1;
  for(const [x,y,s] of [[120,739,8],[1210,304,10],[259,465,11],[1333,1710,12],[150,1598,6],[230,1830,8]])star(c,x,y,s,p.star);
  const hair=(y)=>line(c,94,y,1346,y,p.muted,1.5,.55);
  c.save();c.translate(127,117);c.rotate(-.55);
  for(const r of [12,22,31]){c.beginPath();c.ellipse(0,0,32,r,0,0,tau);c.lineWidth=2;c.strokeStyle=p.ink;c.stroke();}
  c.restore();
  label(c,'星 轨',183,118,'bold 40px '+han,p.ink,'left',2);
  label(c,'AI  YEARBOOK',324,120,'36px '+mono,p.muted,'left',4);
  label(c,asOf.replaceAll('-','.'),1345,119,'38px '+mono,p.muted,'right',4);
  hair(185);
  label(c,'2026',713,319,'italic 238px "Times New Roman",serif',p.ink,'center',-9);
  label(c,'我的 AI 年度星轨',724,464,'47px '+han,p.ink,'center',11);
  line(c,260,464,413,464,p.muted,1.5,.65);line(c,1027,464,1180,464,p.muted,1.5,.65);
  star(c,420,464,12,p.star);star(c,1020,464,12,p.star);
  if (printDial?.palette!==p || printDial.days!==days) {
    const dial=document.createElement('canvas');
    dial.width=dial.height=1512;
    drawDial(dial,days,p,-1,cutoff);
    printDial={palette:p,days,dial};
  }
  c.drawImage(printDial.dial,121,446,1198,1198);
  star(c,720,892,18,p.star);
  label(c,String(active),720,1010,'171px '+serif,p.ink,'center',-7,350);
  label(c,'活跃日',724,1127,'45px '+han,p.ink,'center',8);
  label(c,md(first)+' — '+md(last),720,1193,'36px '+mono,p.muted,'center',1);
  label(c,portrait,723,1657,'bold 72px '+han,p.ink,'center',8);
  label(c,'单日峰值  '+md(peak)+'    /    最忙的月份  '+pad(best.n)+' 月',720,1740,'42px '+han,p.muted,'center',1);
  hair(1802);
  const three=[[conceal?'主力 Agent':'累计 Token',conceal?list[0].name:short(total)],
    ['活跃月份',report.months.filter(m=>m.active).length+' 个月'],['最长连续',streak+' 天']];
  three.forEach(([title,value],i)=>{
    const x=300+420*i;
    label(c,title,x,1868,'42px '+han,p.muted,'center',1);
    label(c,value,x,1945,'bold 59px '+han,p.ink,'center',0,384);
    if(i<2)line(c,x+210,1850,x+210,1963,p.muted,1,.42);
  });
  hair(2016);
  if(tall){
    const gradient=c.createLinearGradient(0,2063,0,2183);
    gradient.addColorStop(0,p.accent);gradient.addColorStop(1,p.colors[2]);
    for(const m of report.months){
      const x=147+(m.n-1)*104,h=Math.max(4,m.total/best.total*126);
      c.fillStyle=m===best?p.star:gradient;
      c.fillRect(x-28,2195-h,56,h);
      label(c,pad(m.n),x,2243,'37px '+mono,p.muted);
    }
    hair(2300);
  }
  drawAgentBoard(c,report.list,p,conceal,tall);
}

function drawAgentBoard(c,list,p,conceal,tall) {
  const shown=list.length>8?[...list.slice(0,7),{name:'其他 '+(list.length-7)+' 个',total:list.slice(7).reduce((s,x)=>s+x.total,0)}]:list;
  const single=tall||shown.length<=3;
  const rows=single?shown.length:Math.ceil(shown.length/2);
  const y=tall?2373:2080;
  label(c,list.length+' 个 Agent',95,y,'bold 44px '+han,p.ink,'left');
  if(!conceal)label(c,'TOKEN',1346,y,'36px '+mono,p.muted,'right',4);
  const height=(tall?636:351)/rows;
  const gradient=(a,b)=>{
    const g=c.createLinearGradient(a,0,b,0);
    g.addColorStop(0,p.colors[1]);g.addColorStop(1,p.accent);
    return g;
  };
  shown.forEach((item,i)=>{
    const x=96+Math.floor(i/rows)*662, right=single?1344:x+586;
    const cy=y+44+(i%rows+.5)*height-(single?0:12);
    const start=single?x+532:x,end=single?right-(conceal?0:250):right;
    const trackY=single?cy:cy+height*.335;
    const w=(end-start)*item.total/shown[0].total;
    if(single)label(c,pad(i+1),x,cy,'36px '+mono,p.muted,'left',1);
    label(c,item.name,x+(single?77:0),cy,(single?'48':'45')+'px '+han,p.ink,'left',0,single?430:conceal?586:383);
    if(!conceal)label(c,short(item.total),right,cy,(single?'bold 49':'bold 44')+'px '+han,i===0?p.star:p.ink,'right',0,single?224:192);
    c.save();c.lineCap='round';
    line(c,start,trackY,end,trackY,p.muted,single?12:7,.19);
    line(c,start,trackY,start+Math.max(1,w),trackY,i===0?p.star:gradient(start,start+w),single?12:7);
    c.restore();
  });
}
