'use strict';
(()=>{
// The 1920 × 1080 st_1 frames contain 130 rows of matte on each side vertically.
const matte=130;

// The decoder and its memory belong to this playback only.
function decoder(module,video,canvas){
 const w=new WebAssembly.Instance(module).exports;
 w._initialize();
 const ptr=w.reserve_video(video.length);
 if(!ptr)throw Error('Video too large');
 new Uint8Array(w.memory.buffer,ptr,video.length).set(video);
 if(!w.start_video(ptr,video.length))throw Error('Unsupported video');
 const ctx=canvas.getContext('2d',{alpha:false});
 let pixels,frame=-1;
 return target=>{
  if(target<=frame)return;
  while(frame<target){
   if(!w.step_video())throw Error('Incomplete video');
   frame++;
  }
  const address=w.draw_video();
  pixels??=new ImageData(new Uint8ClampedArray(w.memory.buffer,address,1920*1080*4),1920,1080);
  ctx.putImageData(pixels,0,-matte);
 };
}

function unpack(data){
 const header=new DataView(data);
 if(header.getUint32(0)!==0x57335232)throw Error('Unsupported recap format');
 const offset=12+header.getUint32(4,true);
 const end=offset+header.getUint32(8,true);
 const meta=JSON.parse(new TextDecoder().decode(new Uint8Array(data,12,offset-12)));
 return {...meta,wave:data.slice(offset,end),video:new Uint8Array(data,end)};
}

async function startWindows(ticket,controller){
 const timeout=setTimeout(()=>controller.abort(),4000);
 try{
  const response=await fetch('/api/recap/sound',{
   method:'POST',signal:controller.signal,
   headers:{'X-Checklist-Action':'recap','X-Recap-Ticket':ticket}
  });
  if(!response.ok)return false;
  // Keep the connection alive until the player finishes or this page closes.
  response.text().catch(()=>{});
  return true;
 }catch{return false;}
 finally{clearTimeout(timeout);}
}

function drawEpisode(draw,subtitle,{frameCount,fps,captions},clock,signal){
 const duration=frameCount*1000/fps;
 return new Promise((resolve,reject)=>{
  let raf,frame=0;
  const timer=setTimeout(finish,duration+1000);
  function finish(){
   cancelAnimationFrame(raf);
   clearTimeout(timer);
   signal.removeEventListener('abort',finish);
   resolve();
  }
  signal.addEventListener('abort',finish,{once:true});
  function paint(){
   const ms=clock();
   if(ms>=duration)return finish();
   // Decoding is sequential. Cap work per paint when a hidden tab resumes.
   frame=Math.min(frame+5,Math.floor(ms*fps/1000));
   try{draw(frame);}catch(error){reject(error);finish();return;}
   if(ms>duration-350)subtitle.parentElement.style.setProperty('--recap-fade',(duration-ms)/350);
   const text=captions.find(cue=>cue.start<=ms&&ms<cue.end)?.text||'';
   if(subtitle.textContent!==text)subtitle.textContent=text;
   raf=requestAnimationFrame(paint);
  }
  paint();
 });
}

window.playRecap=async loader=>{
 let audio;
 const page=new AbortController(),desktop=new AbortController();
 function stop(){
  page.abort();
  desktop.abort();
  if(audio&&audio.state!=='closed')audio.close().catch(()=>{});
 }
 window.addEventListener('pagehide',stop,{once:true});
 try{
  try{audio=new AudioContext();}catch{ /* Windows audio or silent playback. */ }
  const headers={'X-Checklist-Action':'recap'};
  if(audio?.state!=='running')headers['X-Recap-Windows']='1';
  const signal=AbortSignal.timeout(8000);
  const clip=await fetch('/api/recap',{headers,signal});
  if(clip.status!==200)return;
  const ticket=clip.headers.get('X-Recap-Ticket');
  const [data,module]=await Promise.all([clip.arrayBuffer(),
   WebAssembly.compileStreaming(fetch('/scripts/recap.wasm',{signal}))]);
  const episode=unpack(data);
  const canvas=document.createElement('canvas');
  canvas.width=1920;
  canvas.height=1080-2*matte;
  canvas.setAttribute('aria-hidden','true');
  const draw=decoder(module,episode.video,canvas);
  const subtitle=document.createElement('p'),label=document.createElement('div');
  label.className='recap-loading';
  label.textContent='Загрузка';
  draw(0);
  loader.classList.add('recap');
  loader.replaceChildren(canvas,subtitle,label);
  if(document.fullscreenEnabled){
   loader.addEventListener('dblclick',event=>{
    if(event.target.closest('button'))return;
    if(document.fullscreenElement===loader)document.exitFullscreen().catch(()=>{});
    else if(!document.fullscreenElement)loader.requestFullscreen().catch(()=>{});
   },{signal:page.signal});
  }
  let clock;
  if(audio?.state==='running'){
   const source=audio.createBufferSource();
   source.buffer=await audio.decodeAudioData(episode.wave);
   source.connect(audio.destination);
   const start=audio.currentTime;
   source.start(start);
   clock=()=>1000*(audio.currentTime-start);
  }else{
   const playing=ticket&&await startWindows(ticket,desktop);
   const start=performance.now();
   clock=()=>performance.now()-start;
   if(playing){
    // Windows volume is separate from the browser tab's mute control.
    const mute=document.createElement('button');
    mute.className='recap-mute';
    mute.title='Выключить звук заставки';
    mute.setAttribute('aria-label',mute.title);
    mute.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3z M16 8q4 4 0 8 M19 5q7 7 0 14"/></svg>';
    mute.onclick=()=>{desktop.abort();mute.remove();};
    loader.append(mute);
   }else if(audio){
    // On systems without the desktop player, never hold up the video.
    // If audio becomes available, join at the current position.
    const join=async()=>{
     try{
      await audio.resume();
      const source=audio.createBufferSource();
      source.buffer=await audio.decodeAudioData(episode.wave);
      source.connect(audio.destination);
      source.start(0,clock()/1000);
     }catch{ /* Playback has already finished or audio is unavailable. */ }
    };
    loader.addEventListener('click',join,{once:true,signal:page.signal});
   }
  }
  if(!page.signal.aborted)await drawEpisode(draw,subtitle,episode,clock,page.signal);
 }catch(error){
  console.warn('Заставка недоступна',error);
 }finally{
  window.removeEventListener('pagehide',stop);
  stop();
  if(document.fullscreenElement===loader)document.exitFullscreen().catch(()=>{});
 }
};
})();
