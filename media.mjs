import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {existsSync} from 'node:fs';
import {mkdtemp,readFile,rename,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename,dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {localPath} from './readonly.mjs';

const base=dirname(fileURLToPath(import.meta.url));
function browserPath(){
  const candidates=[
    process.env.YEARBOOK_BROWSER,
    ...[process.env.ProgramFiles,process.env['ProgramFiles(x86)'],process.env.LOCALAPPDATA]
      .filter(Boolean).flatMap(root=>['Google/Chrome/Application/chrome.exe','Microsoft/Edge/Application/msedge.exe'].map(p=>join(root,p))),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser','/usr/bin/microsoft-edge','/snap/bin/chromium'
  ];
  return candidates.find(p=>p && !/^[/\\]{2}/.test(p) && existsSync(p));
}

// A new offline browser with a private pipe. Never connect to a user's browser profile.
export async function withCanvas(data,visit,{conceal=false}={}){
  const executable=browserPath();
  if(!executable)throw Error('找不到 Chrome、Edge 或 Chromium。可用 YEARBOOK_BROWSER 指向浏览器程序。');
  const profile=await mkdtemp(join(tmpdir(),'star-year-'));
  let browser,done;
  try {
    browser=spawn(executable,['--headless=new','--no-first-run','--no-default-browser-check',
      '--disable-background-networking','--disable-component-update','--disable-default-apps','--disable-extensions',
      '--disable-sync','--host-resolver-rules=MAP * ~NOTFOUND','--remote-debugging-pipe',
      '--disable-renderer-backgrounding','--disable-background-timer-throttling','--autoplay-policy=no-user-gesture-required',
      '--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:['ignore','ignore','ignore','pipe','pipe']});
    const pipe=browser.stdio[3],reply=browser.stdio[4];
    let id=0,sessionId,buffer=[],active;
    function broken(){
      active?.reject(Error('本机浏览器绘图中断。'));
    }
    done=new Promise(finish=>browser.once('close',()=>{broken();finish();}));
    browser.on('error',broken);
    pipe.on('error',broken);
    reply.on('error',broken);
    reply.setEncoding('utf8');
    reply.on('data',chunk=>{
      let pos;
      while((pos=chunk.indexOf('\0'))>=0){
        buffer.push(chunk.slice(0,pos));
        const packet=JSON.parse(buffer.join(''));
        buffer=[];
        chunk=chunk.slice(pos+1);
        if(active && packet.id===active.id){
          if(packet.error)broken();else active.resolve(packet.result);
        }
      }
      if(chunk)buffer.push(chunk);
    });
    const send=(method,params={})=>new Promise((resolve,reject)=>{
      const timer=setTimeout(broken,method==='Runtime.evaluate'?90000:15000);
      active={id:++id,resolve:r=>{clearTimeout(timer);resolve(r)},reject:e=>{clearTimeout(timer);reject(e)}};
      pipe.write(JSON.stringify({method,id,params,sessionId})+'\0');
    });
    const {targetId}=await send('Target.createTarget',{url:'about:blank'});
    sessionId=(await send('Target.attachToTarget',{targetId,flatten:true})).sessionId;
    await send('Network.enable');
    await send('Network.setBlockedURLs',{urls:['*']});
    async function evaluate(expression){
      const answer=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
      if(answer.exceptionDetails)throw Error('浏览器无法绘制年报，请检查浏览器版本和本机字体。');
      return answer.result.value;
    }
    const src=await Promise.all(['stats.js','art.js','story.js'].map(f=>readFile(join(base,'view',f),'utf8')));
    const hide=Boolean(conceal);
    const init='const report=analyze(JSON.parse('+JSON.stringify(JSON.stringify(data))+'));'+
      'const paper=document.createElement("canvas"),phone=document.createElement("canvas");'+
      'drawPoster(paper,report,0,'+hide+',false);drawPoster(phone,report,0,'+hide+',true);'+
      'const story=createStory(report,paper,'+hide+');true';
    await evaluate(src.join('\n')+'\n'+init);
    await visit(evaluate);
  } finally {
    if(browser && browser.exitCode===null){
      const pipe=browser.stdio[3];
      if(pipe?.writable)pipe.end(JSON.stringify({id:0,method:'Browser.close'})+'\0');
      const stop=setTimeout(()=>browser.kill(),2500);
      await done;
      clearTimeout(stop);
    }
    if(dirname(profile)===resolve(tmpdir())&&basename(profile).startsWith('star-year-'))
      await rm(profile,{recursive:true,force:true,maxRetries:4}).catch(()=>console.warn('临时浏览器配置未完全清理。'));
  }
}

const png=async (evaluate,expression)=>{
  const value=await evaluate(expression+'.toDataURL("image/png").split(",")[1]');
  const bytes=Buffer.from(value,'base64');
  if(bytes.toString('ascii',1,4)!=='PNG')throw Error('生成的图片无效。');
  return bytes;
};

async function encode(evaluate,output){
  const animationSeconds=26,holdSeconds=3;
  const args=['-hide_banner','-nostdin','-loglevel','error','-n','-framerate','60','-f','image2pipe','-c:v','png','-i','pipe:0',
    '-i',join(base,'score.m4a'),'-map','0:v:0','-map','1:a:0','-map_metadata','-1',
    '-vf','scale=in_range=pc:out_range=tv:out_color_matrix=bt709,tpad=stop_mode=clone:stop_duration='+holdSeconds,
    '-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709','-c:v','libx264','-pix_fmt','yuv420p','-preset','veryfast','-crf','15',
    '-threads','4','-c:a','copy','-movflags','+faststart',output];
  const enc=spawn('ffmpeg',args,{windowsHide:true,stdio:['pipe','ignore','ignore']});
  let failed=false;
  const done=new Promise(finish=>enc.once('close',finish));
  enc.on('error',()=>{failed=true});
  enc.stdin.on('error',()=>{failed=true});
  try{
    for(let frame=0;frame<animationSeconds*60;frame++){
      const bytes=await png(evaluate,'story('+frame+'/60)');
      if(failed||enc.exitCode!==null)throw Error('FFmpeg 编码失败。');
      if(!enc.stdin.write(bytes))await once(enc.stdin,'drain');
      if((frame+1)%300===0)console.log('已生成影片 '+(frame+1)/60+' / '+(animationSeconds+holdSeconds)+' 秒');
    }
    enc.stdin.end();
    if(await done!==0)throw Error('需要支持 H.264 的 FFmpeg。');
  }finally{
    if(enc.exitCode===null)enc.kill();
    await done;
  }
}

// On machines without FFmpeg, keep the same timeline and let the local browser encode it.
async function browserMovie(evaluate,output){
  const type='video/mp4;codecs=avc1.42002a,mp4a.40.2';
  const supported=await evaluate('typeof MediaRecorder==="function" && MediaRecorder.isTypeSupported('+JSON.stringify(type)+')');
  if(!supported)throw Error('系统没有可用的 MP4 编码器。已生成网页和海报，视频需要 FFmpeg 或支持 MP4 录制的 Chrome / Edge。');
  const music=await readFile(join(base,'score.m4a'),'base64');
  const encoded=await evaluate('('+capture.toString()+')("'+music+'","'+type+'")');
  const buffer=Buffer.from(encoded,'base64');
  if(buffer.toString('ascii',4,8)!=='ftyp'||buffer.length<100000)throw Error('MP4 编码失败。');
  await writeFile(output,buffer,{flag:'wx',mode:0o600});
}

async function capture(sound,mimeType){
  const clock=new AudioContext({sampleRate:48000});
  await clock.resume();
  const dest=clock.createMediaStreamDestination(),track=clock.createBufferSource();
  track.buffer=await clock.decodeAudioData(Uint8Array.from(atob(sound),ch=>ch.charCodeAt(0)).buffer);
  track.connect(dest);
  const stream=story(0).captureStream(60);
  stream.addTrack(dest.stream.getAudioTracks()[0]);
  const movie=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:14000000,audioBitsPerSecond:192000});
  const bits=[];
  movie.ondataavailable=e=>bits.push(e.data);
  const result=new Promise((resolve,reject)=>{
    movie.onerror=reject;
    movie.onstop=()=>{
      const file=new FileReader();
      file.onerror=reject;
      file.onload=()=>resolve(file.result.slice(file.result.lastIndexOf(',')+1));
      file.readAsDataURL(new Blob(bits,{type:mimeType}));
    };
  });
  let raf;
  movie.start();
  const begin=clock.currentTime;
  track.onended=()=>{cancelAnimationFrame(raf);movie.stop()};
  track.start(begin);
  function paint(){story(clock.currentTime-begin);raf=requestAnimationFrame(paint)}
  paint();
  try{return await result}finally{
    cancelAnimationFrame(raf);
    stream.getTracks().forEach(t=>t.stop());
    await clock.close();
  }
}

export async function exportMedia(data,folder,{conceal=false}={}){
  if(!data.rows.length){console.log('没有可计入的逐日记录，仅生成数据来源页。');return;}
  if(!localPath(folder))throw Error('输出目录不可用。');
  const ffmpeg=spawnSync('ffmpeg',['-version'],{stdio:'ignore',windowsHide:true,timeout:10000}).status===0;
  await withCanvas(data,async evaluate=>{
    for(const [canvas,name,h] of [['paper','share',2560],['phone','phone',3120]]){
      const bytes=await png(evaluate,canvas);
      if(bytes.readUInt32BE(16)!==1440||bytes.readUInt32BE(20)!==h)throw Error('海报尺寸异常。');
      const tmp=join(folder,'.'+name+'-'+process.pid+'.png');
      await writeFile(tmp,bytes,{mode:0o600,flag:'wx'});
      await rename(tmp,join(folder,'2026-'+name+'.png'));
    }
    console.log('分享图、长屏海报已生成。');
    const temp=await mkdtemp(join(folder,'.movie-'));
    try{
      const path=join(temp,'2026.mp4');
      if(ffmpeg)await encode(evaluate,path);
      else await browserMovie(evaluate,path);
      await rename(path,join(folder,'2026.mp4'));
      console.log('个人年报视频已生成。');
    }finally{
      if(dirname(temp)===resolve(folder)&&basename(temp).startsWith('.movie-'))await rm(temp,{recursive:true,force:true});
    }
  },{conceal});
}
