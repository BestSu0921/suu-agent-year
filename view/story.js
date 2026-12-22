// The same annual ring, day buckets and share poster as the interactive report.
function createStory(R,poster,conceal=false){
  const W=1080,H=1920,X=540,Y=960,T=2*Math.PI;
  const sheet=(w=W,h=H)=>{const a=document.createElement('canvas');a.width=w;a.height=h;return a};
  const film=sheet(),ctx=film.getContext('2d',{willReadFrequently:true});
  const ring=sheet(1680,1680);
  drawDial(ring,R.days,palettes[0],-1,R.cutoff);
  const ink='#f0f7ff',ice='#a4e5ff',gold='#ffdaa5',dark='#070d1a';
  const rand=seed(26);
  const clamp=x=>Math.max(0,Math.min(1,x)),ease=x=>1-(1-clamp(x))**5;
  const smooth=(t,a,b)=>.5-.5*Math.cos(Math.PI*clamp((t-a)/(b-a)));
  function layer(alpha,x,y,z,angle,paint){
    if(alpha<=0||z<=0)return;
    ctx.save();ctx.globalAlpha*=clamp(alpha);ctx.translate(x,y);ctx.rotate(angle);ctx.scale(z,z);
    paint();ctx.restore();
  }
  function type(s,x,y,size,f=han,col=ink,max=950,align='center'){
    ctx.save();ctx.fillStyle=col;ctx.font=size+'px '+f;ctx.textBaseline='middle';ctx.textAlign=align;
    ctx.fillText(String(s),x,y,max);ctx.restore();
  }
  function numeral(s,x,y,size,col=ink,limit=950){
    ctx.save();ctx.fillStyle=col;ctx.font='italic '+size+'px '+serif;ctx.textBaseline='middle';ctx.textAlign='center';
    ctx.fillText(String(s),x,y,limit);ctx.restore();
  }
  function orb(x,y,r,col,w=0,a=0,b=T){
    ctx.beginPath();ctx.arc(x,y,Math.max(0,r),a,b);
    if(w){ctx.lineWidth=w;ctx.strokeStyle=col;ctx.stroke()}else{ctx.fillStyle=col;ctx.fill()}
  }
  function bar(x,y,w,h,col){
    ctx.fillStyle=col;ctx.beginPath();ctx.roundRect(x,y,w,h,Math.min(w,h)/2);ctx.fill();
  }
  function starburst(x,y,k=1,tone=gold){
    ctx.save();ctx.translate(x,y);ctx.scale(k,k);
    glow(ctx,0,0,103,tone,.6);star(ctx,0,0,31,'#fffdf8');
    line(ctx,-100,0,100,0,tone,1.5,.72);ctx.restore();
  }
  function dial(x,y,w,rotation=0,alpha=1){
    layer(alpha,x,y,1,rotation,()=>ctx.drawImage(ring,-w/2,-w/2,w,w));
  }
  const base=sheet(),b=base.getContext('2d');
  b.fillStyle=dark;b.fillRect(0,0,W,H);
  glow(b,340,558,953,'#183567',.54);glow(b,888,1353,905,'#3d2e76',.45);
  for(let i=0;i<2450;i++){
    b.fillStyle=ink;b.globalAlpha=rand()*.55;
    const w=.5+rand()**4*2.8;b.fillRect(W*rand(),H*rand(),w,w);
  }
  const sparks=Array.from({length:260},()=>[T*rand(),rand(),rand()]);
  function sky(t,speed=0){
    ctx.drawImage(base,0,0);
    for(const [a,d,p] of sparks){
      const r=110+((d+.046*t)%1)**2*1070,s=r+1.7+p*r*speed*.32,x=Math.cos(a),y=Math.sin(a);
      line(ctx,X+x*r,Y+y*r,X+x*s,Y+y*s,ice,.5+2*p,.18+p*.45);
    }
  }
  function heading(text,y,t,size=68,col=ink,center=X){
    const letters=Array.from(text),dx=Math.min(1.15*size,900/letters.length);
    letters.forEach((ch,i)=>{
      const v=ease((t-.04*i)/.52);
      layer(v,center+(i-(letters.length-1)/2)*dx,y+(1-v)*82,1,0,()=>type(ch,0,0,size,han,col));
    });
  }
  const blend=(a,b,p)=>a+(b-a)*p;
  // Keep the final unit while digits roll, even when the first few frames round to zero.
  function counter(n,total){
    if(n>=total)return short(total);
    const [scale,unit]=units(total);
    return (n/scale).toFixed(scale===1?0:total/scale>=100?1:2)+unit;
  }
  function comet(x,y,r,a,color,k=1){
    ctx.save();
    for(let j=0;j<16;j++){
      ctx.globalAlpha=(1-j/16)**2;
      orb(x,y,r,color,k*(6-j*.31),a-.036*(j+1),a-.036*j+.002);
    }
    ctx.restore();starburst(x+r*Math.cos(a),y+r*Math.sin(a),k,color);
  }
  function opening(t){
    const rush=smooth(t,2.36,3.5),close=smooth(t,1.55,2.88);
    sky(t,rush);
    dial(X,Y,2370-770*smooth(t,-.7,2.45)+rush*620,-.65+.23*t,.91);
    glow(ctx,X,Y,785,dark,.95);
    const fade=1-smooth(t,2.38,2.89);
    for(let i=0;i<4;i++){
      const v=smooth(t+.44-.105*i,-.24,.64);
      layer(fade*v,X+(i-1.5)*(162+97*(1-v)),Y-202-320*(1-v)+26*t,1+.58*(1-v),-.15*(1-v),
        ()=>numeral('2026'[i],0,0,303,gold));
    }
    layer(fade,X,1146-18*t,1+.05*(1-close),0,()=>{
      const v=smooth(t,.12,.94);
      ctx.beginPath();ctx.rect(-488,-67,976*v,137);ctx.clip();
      type('我的 AI 年度星轨',0,0,83,han,ink,900);
    });
    // Two opposite points on the same inclined orbit converge on the iris.
    for(let i=0;i<2;i++){
      const a=i*Math.PI+t*2.12+.55+close*1.3,r=457*(1-close);
      layer(1,X,Y,1,.13-.25*t,()=>{
        ctx.scale(1,.66);
        comet(0,0,r,a,i?ice:gold,1.03-.48*close);
      });
    }
    for(const beat of [2,2.375]){
      const p=clamp((t-beat)/.66);
      if(p>0)layer(1-p,X,Y,1,0,()=>orb(0,0,23+154*p,ice,2.5));
    }
    glow(ctx,X,Y,120+100*close,ice,.38+.55*close);
    orb(X,Y,8+22*close,ice);
  }
  const activeDates=R.days.flatMap((v,i)=>v?[i]:[]);
  function activeDays(t){
    const s=t-3,k=smooth(s,0,.72),p=smooth(s,.28,3);
    if(k<1)opening(t);
    ctx.save();orb(X,Y,30+1230*k,dark);ctx.clip();sky(t);
    const n=p*(R.active-1),i=Math.floor(n);
    const day=blend(activeDates[i],activeDates[Math.ceil(n)],n-i);
    const a=angle(day+1),z=1.13-.15*p+.071*smooth(s,3.1,4);
    layer(1,X,Y,z,0,()=>{
      dial(0,0,1090,0,.23);
      ctx.save();ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,801,-T/4,a);ctx.clip();
      dial(0,0,1090);
      ctx.restore();
      orb(0,0,462,'#a2dbffb0',2.6,-T/4,a);
      comet(0,0,462,a,ice,1);
      if(p===1)orb(462*Math.cos(a),462*Math.sin(a),7+77*smooth(s,3,4),'#ffdaa59c',2);
    });
    layer(1-k,X,Y,1,0,()=>orb(0,0,15+405*k,ice,30-26*k));
    layer(smooth(s,.23,.69),X,Y,1,0,()=>{
      numeral(i+1,0,-38,192,ink,365);
      type('活跃日',0,100,49,han,gold);
    });
    layer(smooth(s,.52,1.12),X,1664-81*p,1,0,()=>{
      type(md(R.first)+'   —   '+md(Math.floor(day)),0,0,52,mono,ice);
    });
    ctx.restore();
  }
  const count=R.streak,cols=Math.min(count,Math.max(7,Math.ceil(Math.sqrt(count*1.2))));
  const rows=Math.ceil(count/cols),step=Math.min(111,820/Math.max(1,cols-1),587/Math.max(1,rows-1));
  function monthBase(i,s){
    const a=(i-5.5)*.26,v=smooth(s,.1,1.24);
    return [blend(X+455*Math.sin(a),118+i*77,v),1444-(1-v)*269*Math.cos(a)];
  }
  function calendar(s){
    const p=smooth(s,.14,2.09),lit=Math.max(1,Math.ceil(count*p));
    const exit=smooth(s,3.02,3.61);
    for(let i=0;i<count;i++){
      const row=Math.floor(i/cols),c=row%2?cols-1-i%cols:i%cols;
      const land=smooth(s-i/count*.45,-.22,.46);
      const leave=smooth(s-i/count*.15,2.58,3.22);
      const a=angle(R.start+i)+1.42*(1-land);
      const [mx,my]=monthBase(i%12,s-3);
      const x=blend(blend(X+450*Math.cos(a),X+(c-(cols-1)/2)*step,land),mx,leave);
      const y=blend(blend(Y+450*Math.sin(a),1183+(row-(rows-1)/2)*step,land),my,leave);
      const rad=.225*step*(1-.65*leave);
      if(i>=lit){orb(x,y,rad*.73,'#e9f3ff43',1.8);continue}
      const f=clamp((p*count-i)*.53),strength=(R.days[R.start+i]/R.days[R.peak])**.32;
      const v=1+.62*Math.sin(Math.PI*f);
      layer(1-exit,x,y,1,0,()=>orb(0,0,rad*v*(.67+.55*strength),i===count-1?gold:ice));
      if(i===lit-1)starburst(x,y,(.88-.46*smooth(s,2.09,2.65))*(1-exit));
    }
    return lit;
  }
  function streak(t){
    const s=t-7,v=smooth(s,-.15,.56),exit=smooth(s,2.65,3.03);
    sky(t,1-v);
    dial(245,1460,2100,.7+s*.12,.24*(1-exit));
    const lit=calendar(s);
    layer(1-exit,X,-175*exit,1,0,()=>{
      heading('最长连续',357,s+.12,65,ink,0);
      layer(v,0,624,1+.45*(1-v),0,()=>{
        numeral(lit,-40,0,286,gold,690);
        type('天',Math.min(335,75+69*String(lit).length),58,72);
      });
      layer(smooth(s,.57,1.01),0,1610+172*exit,1,0,()=>{
        type(md(R.start)+'   —   '+md(R.start+lit-1),0,0,52,mono,ice);
      });
    });
  }
  const bestX=118+(R.best.n-1)*77;
  function monthly(t){
    const s=t-10,exit=smooth(s,2.51,3),align=smooth(s,.1,1.24);
    sky(t,exit*.48);
    if(s<.61)calendar(3+s);
    dial(X,1977-177*align,1800,-.62+.19*s,.3*align*(1-exit));
    const grown=smooth(s,.39,1.96);
    layer(1-exit,X,0,1,0,()=>{
      heading('用量最高的月份',303,s-.07,53,ice,0);
      const v=smooth(s,.08,.74);
      layer(v,0,518+165*(1-v),1+.29*(1-v),0,()=>{
        numeral(pad(R.best.n),-56,0,242,gold);
        type('月',150,41,75);
      });
      layer(smooth(s,.42,.85),0,714,1,0,()=>{
        type(conceal?R.best.active+' 个活跃日':counter(R.best.total*grown,R.best.total)+' Token',0,0,76);
      });
    });
    layer(1,X,1444,1+exit*.76,0,()=>{
      ctx.translate(-X-(bestX-X)*exit,-1444+254*exit);
      bar(78,1444,924,2,'#92b7ff77');
      for(const m of R.months){
        const v=smooth(s-.034*m.n,-.07,.66);
        const [x,y]=monthBase(m.n-1,s);
        const lead=smooth(s,.18+m.n*.097,1.26+m.n*.069);
        const h=m.total?Math.max(4,530*m.total/R.best.total)*(m===R.best?grown:lead):0;
        const color=m===R.best?gold:ice;
        layer(v,x,y,.75+.25*align,0,()=>{
          type(pad(m.n),0,68,34+16*align,mono,m.total?color:'#8796b1');
          if(!h)return;
          const g=ctx.createLinearGradient(0,-Math.max(h,10),0,4);
          g.addColorStop(0,color);g.addColorStop(.44,m===R.best?'#efaa73':'#829afa');
          g.addColorStop(1,m===R.best?'#9d625c4d':'#7063ed46');
          bar(-22,-h,44,h+2,g);
          bar(-22,-h,44,Math.min(9,h+2),color);
        });
        if(m===R.best&&s>.49)starburst(x,y-h,.38+.58*grown+exit*.85);
      }
    });
  }
  const peakMonth=R.months[monthOf(R.peak)-1],begin=monthStarts[peakMonth.n-1];
  const end=Math.min(monthStarts[peakMonth.n]-1,R.cutoff);
  const daily=Array.from({length:end-begin+1},(_,i)=>[end===begin?X:95+890*i/(end-begin),1452-539*R.days[begin+i]/R.days[R.peak]]);
  function peak(t){
    const s=t-13,p=.72*clamp(s/2.16)+.28*smooth(s,0,2.16);
    const pos=(end-begin)*p,i=Math.floor(pos),next=daily[Math.ceil(pos)];
    const [cx,cy]=daily[i],x=blend(cx,next[0],pos-i),y=blend(cy,next[1],pos-i);
    let high=0;
    for(let j=1;j<=i;j++)if(daily[j][1]<daily[high][1])high=j;
    const [px,py]=daily[high],locked=smooth(s,2.13,2.58);
    sky(t);glow(ctx,px,py,880,'#924e3d',.32);
    heading('单日峰值',318,s+.12,63);
    layer(R.days[begin+high]?smooth(s,.03,.43):0,X,548,1+.045*Math.sin(locked*Math.PI),0,()=>{
      numeral(md(begin+high),0,0,215,gold);
      type(conceal?weekdays(begin+high):short(R.days[begin+high])+' Token',0,178,70);
    });
    const g=ctx.createLinearGradient(0,884,0,1515);
    g.addColorStop(0,'#ffdda9c7');g.addColorStop(1,'#a689ec00');
    bar(93,1452,894,2,'#b7d0ff58');
    ctx.save();ctx.beginPath();ctx.rect(0,835,x+1,690);ctx.clip();
    ctx.beginPath();ctx.moveTo(daily[0][0],1452);
    for(const [dx,dy] of daily)ctx.lineTo(dx,dy);
    ctx.lineTo(daily.at(-1)[0],1452);ctx.closePath();ctx.fillStyle=g;ctx.fill();
    ctx.beginPath();for(const [dx,dy] of daily)ctx.lineTo(dx,dy);
    ctx.lineJoin='round';ctx.lineWidth=6;ctx.strokeStyle=gold;ctx.stroke();
    ctx.restore();
    for(let j=0;j<=i;j++)orb(...daily[j],6,ink);
    line(ctx,px,py,px,1495,gold,2,.63);
    orb(px,py,12,gold);
    const focusX=blend(x,px,locked),focusY=blend(y,py,locked)-Math.sin(Math.PI*locked)*108;
    starburst(focusX,focusY,1+.23*locked);
    if(s>=2.24){
      const pulse=smooth(s,2.24,2.95);
      layer(1-pulse*.94,px,py,1,0,()=>orb(0,0,18+110*pulse,gold,3));
    }
    type(md(begin),90,1578,50,mono,ice,225,'left');
    if(end>begin)type(md(end),990,1578,50,mono,ice,225,'right');
  }
  const colors=[gold,ice,'#beacff','#85eddb','#ffad9b','#95afff','#f3bcef','#aeceff'];
  const boardItems=R.list.length>8?[...R.list.slice(0,7),{name:'其他 '+(R.list.length-7)+' 个',total:R.list.slice(7).reduce((s,x)=>s+x.total,0)}]:R.list;
  const lanes=boardItems.map((a,i)=>{
    // Spread smaller lists across the same six-note phrase. Up to eight fit before the cadence.
    const slot=boardItems.length<6?Math.round(i*5/Math.max(1,boardItems.length-1)):i;
    const at=.25+Math.min(5,slot)*.375+Math.max(0,slot-5)*.25;
    return {...a,at,duration:boardItems.length===1?2.68:Math.min(.875,3.27-at),color:colors[i]};
  });
  function board(t){
    const s=t-16,travel=smooth(s,.14,2.98),turn=smooth(s,3.56,4.83);
    const y=blend(628-214*travel,Y,turn),r=blend(475-48*travel,524,turn);
    const tilt=blend(-.24+.043*s,0,turn),squash=blend(.49+.085*travel,1,turn);
    const focus=smooth(s,2.99,3.41),leave=smooth(s,3.56,4.34);
    sky(t,Math.sin(turn*Math.PI));
    dial(48,1641,2240,.13+s*.17,.21*(1-turn));
    if(turn>0)dial(X,y,1250,.58*(1-turn),.94*turn);
    const h=Math.min(177,1054/lanes.length),top=1210-h*(lanes.length-1)/2;
    let sum=0,angle=-T/4;
    const bars=lanes.map((a,i)=>{
      const v=smooth(s,a.at,a.at+a.duration);
      const value=Math.round(a.total*v);
      sum+=value;
      const phase=angle,span=T*a.total/R.total;
      angle+=span*v;
      const show=smooth(s,a.at-.12,a.at+.25);
      const out=smooth(s+i*.024,3.75,4.1);
      const row=top+h*i+254*(1-travel)+52*(1-show)+210*out;
      if(show<1)layer((1-show)*.48,84,row,1,0,()=>{
        bar(0,56,912*smooth(s,.08+i*.075,.68+i*.075),3,'#cfdeff50');
      });
      layer((1-out)*show,84+71*(1-show),row,1-.08*(1-show),0,()=>{
        type(a.name,0,0,53,han,ink,conceal?880:571,'left');
        if(!conceal)type(counter(value,a.total),912,0,54,han,a.color,324,'right');
        bar(0,52,912,12,'#e0eeff23');
        const w=912*value/lanes[0].total;
        if(w>0){
          bar(0,52,w,12,a.color);
          const pulse=Math.sin(v*Math.PI);
          if(pulse>.01)starburst(w,58,.84*pulse,a.color);
        }
      });
      return {phase,span,v,color:a.color};
    });
    // Project the running total into the same circle that becomes the portrait dial.
    layer(1-turn,X,y,1,tilt,()=>{
      ctx.scale(1,squash);
      orb(0,0,r-30,'#addcff35',2);
      orb(0,0,r,'#c5dbff26',15);
      orb(0,0,r+32,'#b7d7ff54',1.5);
      for(let i=0;i<96;i++){
        const a=T*i/96+s*.19;
        orb(0,0,r+20,i%8?'#bddfff69':'#dcefffbd',i%8?6:16,a,a+.004);
      }
      for(const {phase,span,v,color} of bars){
        if(!v)continue;
        const gap=Math.min(span*.16,.018),a=phase+v*(span-gap);
        orb(0,0,r,color,18,phase,a);
        const pulse=Math.sin(v*Math.PI);
        if(pulse>.005)starburst(r*Math.cos(a),r*Math.sin(a),1.45*pulse,color);
      }
      if(focus>0&&turn<1)comet(0,0,r+32,-T/4+T*smooth(s,2.97,4.26),gold,1.16*(1-turn));
    });
    layer((1-leave)*smooth(s,.07,.39),X,y,1+.083*Math.sin(Math.PI*focus)-.49*leave,0,()=>{
      type(conceal?R.list.length+' 个 Agent':counter(sum,R.total),0,-33,134,han,gold,635);
      type(conceal?'年度主力搭档':'累计 Token',0,95,46,han,ice);
    });
  }
  const portraitSize=Math.min(129,486/Array.from(R.portrait).length);
  // Sample our own typeset title once. Each lit point flies in along the orbit.
  const dust=(()=>{
    const mask=sheet(560,192).getContext('2d');
    mask.textAlign='center';mask.textBaseline='middle';mask.font=portraitSize+'px '+han;
    mask.fillText(R.portrait,280,96);
    const pixels=mask.getImageData(0,0,560,192).data,points=[];
    for(let y=0;y<192;y+=4)for(let x=0;x<560;x+=4){
      if(pixels[(560*y+x)*4+3]>128)points.push([x-280,y-96,rand()*T,rand(),rand()]);
    }
    return points;
  })();
  function portrait(t){
    const s=t-20,land=smooth(s,2.42,3.49),word=smooth(s,1.15,1.67);
    const y=blend(Y,783.75,land),r=blend(1250,898.5,land);
    if(s<.83)board(t);
    else{
      sky(t,.4*land);
      dial(X,y,r,(s-.83)*.14*(1-land),.94);
    }
    if(s<1.68){
      ctx.save();ctx.globalCompositeOperation='lighter';
      for(const [dx,dy,theta,d,l] of dust){
        const p=smooth(s,.08+.38*d,.98+.36*d+.27*(dx/496+.5));
        const a=theta+s*(.65+d)+p*1.63,radius=295+425*l;
        const x=blend(radius*Math.cos(a),dx,p),y=blend(radius*Math.sin(a),dy,p);
        ctx.globalAlpha=(1-word)*(.37+.63*l)*smooth(s,.03,.42);
        orb(X+x,Y+y,1.3+1.86*d,l>.18?gold:ice);
      }
      ctx.restore();
    }
    layer(word*(1-smooth(s,3.13,3.57)),X,blend(Y,1243,land),blend(1,.46,land),0,()=>{
      type(R.portrait,0,0,portraitSize,han,gold);
    });
    if(s>.56&&land<1){
      for(let i=0;i<2;i++){
        const a=(s-.56)*2.4+Math.PI*i;
        comet(X,y,r*(i?.378:.346),a,i?ice:gold,.84*smooth(s,.56,1.1)*(1-land));
      }
    }
  }
  function finish(t){
    const s=t-23;
    if(s<.57)portrait(t);
    else sky(t);
    const reveal=smooth(s,.1,.57);
    layer(reveal,0,0,1,0,()=>{
      ctx.beginPath();ctx.rect(0,0,W,1363);ctx.clip();
      ctx.drawImage(poster,0,0,W,H);
    });
    for(let i=0;i<4;i++){
      const y=[1363,1511,1582,1712,1920],v=smooth(s,.27+i*.17,.84+i*.17);
      layer(v,0,(1-v)*74,1,0,()=>{
        ctx.beginPath();ctx.rect(0,y[i],W,y[i+1]-y[i]);ctx.clip();
        ctx.drawImage(poster,0,0,W,H);
      });
    }
    const p=smooth(s,.45,2.56);
    if(p>0&&p<1)comet(X,783.75,898.5*.424,angle(R.peak)-T*(1-p),gold,.74*Math.sin(Math.PI*p));
  }
  function transition(t){
    if(Math.abs(t-7)<.32){
      for(let i=0;i<9;i++){
        const q=clamp((t-7+.28)/.56*1.12-i*.015);
        const y=H*(smooth(q,0,.43)-1+smooth(q,.57,1));
        const glass=ctx.createLinearGradient(0,y,0,y+H);
        glass.addColorStop(0,'#344f8e');glass.addColorStop(.6,'#112244');glass.addColorStop(1,'#5387bc');
        ctx.fillStyle=glass;ctx.fillRect(i*120,y,121,H+1);
        bar(i*120,y+H-12,120,12,ice);
      }
    }else if(Math.abs(t-13)<.32){
      const p=smooth(t,12.68,13.32),v=Math.sin(Math.PI*p),exit=smooth(t,12.51,13);
      const x=X+(bestX-X)*(1-exit)*(1+.76*exit),y=1444+(-530+254*exit)*(1+.76*exit);
      orb(x,y,1190*v**3,dark);
      for(let i=0;i<4;i++)orb(x,y,(1140-i*79)*v**3,gold,2,t*4+i,t*4+i+3.1);
      starburst(x,y,v*2);
    }else if(Math.abs(t-16)<.38){
      const p=smooth(t,15.62,16.38);
      layer(1,X,Y,1,-.34,()=>{
        for(let j=-1;j<=1;j++){
          const x=(p-.5)*4640+j*642-322;
          const g=ctx.createLinearGradient(x,0,x+644,0);
          g.addColorStop(0,j===1?'#828cb3':'#ccb997');g.addColorStop(.03,'#34416e');
          g.addColorStop(.44,'#101a32');g.addColorStop(1,'#0b1022');
          ctx.fillStyle=g;ctx.fillRect(x,-1500,645,3000);
          bar(x+627,-1500,12,3000,j?ice:gold);
        }
      });
    }
  }
  return function frame(t){
    ctx.resetTransform();ctx.globalAlpha=1;ctx.imageSmoothingQuality='high';
    if(t<3)opening(t);
    else if(t<7)activeDays(t);
    else if(t<10)streak(t);
    else if(t<13)monthly(t);
    else if(t<16)peak(t);
    else if(t<20)board(t);
    else if(t<23)portrait(t);
    else finish(t);
    transition(t);
    return film;
  };
}
