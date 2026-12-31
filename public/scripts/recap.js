'use strict';
(()=>{
function narration(bytes){
 const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(data.getUint16(0)!==0x8000||data.getUint32(4)!==0x03120401||data.getUint32(8)!==48000||data.getUint16(16)!==500)throw Error('Unsupported ADX');
 const samples=new Float32Array(Math.min(data.getUint32(12),Math.floor((bytes.length-data.getUint16(2)-4)/18)*32));
 const a=Math.SQRT2-Math.cos(2*Math.PI*500/48000),b=Math.SQRT2-1;
 const c=(a-Math.sqrt(a*a-b*b))/b,c1=Math.round(8192*c),c2=Math.round(-4096*c*c);
 let last=0,prior=0,i=0;
 for(let p=4+data.getUint16(2);i<samples.length;p+=18){
  const scale=data.getUint16(p);
  if(scale>=32768)break;
  for(let k=0;k<32&&i<samples.length;k++){
   const pair=bytes[p+2+(k>>1)];
   const delta=(k%2?pair<<28:pair<<24)>>28;
   const val=delta*scale+((last*c1+prior*c2)>>12);
   prior=last;
   last=Math.min(32767,Math.max(-32768,val));
   samples[i++]=last/32768;
  }
 }
 return samples;
}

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
  ctx.putImageData(pixels,0,0);
 };
}

async function unlock(audio,loader){
 if(audio.state==='running')return;
 const button=document.createElement('button');
 button.className='recap-start';
 button.textContent='Нажмите, чтобы открыть журнал';
 loader.append(button);
 button.focus({preventScroll:true});
 // A fresh browser profile can require activation before audible playback.
 await new Promise(resolve=>{
  button.onclick=resolve;
  audio.onstatechange=()=>{if(audio.state==='running')resolve();};
 });
 audio.onstatechange=null;
 button.remove();
 await Promise.race([audio.resume(),new Promise(resolve=>setTimeout(resolve,1500))]);
 if(audio.state!=='running')throw Error('Audio unavailable');
}

function play(audio,samples,draw){
 const buffer=audio.createBuffer(1,331200,48000); // End in the pause before the second sentence.
 if(samples.length<buffer.length)throw Error('Incomplete narration');
 buffer.copyToChannel(samples.subarray(0,buffer.length),0);
 const source=audio.createBufferSource(),gain=audio.createGain();
 source.buffer=buffer;
 source.connect(gain).connect(audio.destination);
 const start=audio.currentTime;
 gain.gain.setValueAtTime(1,start+buffer.duration-.1);
 gain.gain.linearRampToValueAtTime(0,start+buffer.duration);
 return new Promise(resolve=>{
  let raf,frame=0;
  function finish(){
   cancelAnimationFrame(raf);
   clearTimeout(timeout);
   resolve();
  }
  const timeout=setTimeout(finish,8500);
  function paint(){
   frame=Math.min(207,frame+4,Math.floor((audio.currentTime-start)*30));
   try{draw(frame);}catch{return finish();}
   raf=requestAnimationFrame(paint);
  }
  source.onended=finish;
  source.start(start);
  paint();
 });
}

window.playRecap=async loader=>{
 let audio;
 try{
  // A new launch opens a tab. Reloading it (including after a patch) stays quiet.
  const key='witcher3-recap-played';
  if(performance.getEntriesByType('navigation')[0]?.type==='reload'&&sessionStorage.getItem(key))return;
  const signal=AbortSignal.timeout(4500);
  const clip=await fetch('/api/recap',{headers:{'X-Checklist-Action':'recap'},signal});
  if(clip.status!==200)return;
  const [data,module]=await Promise.all([clip.arrayBuffer(),
   WebAssembly.compileStreaming(fetch('/scripts/recap.wasm',{signal}))]);
  const header=new DataView(data);
  const voice=8+header.getUint32(0,true),video=voice+header.getUint32(4,true);
  const samples=narration(new Uint8Array(data,voice,video-voice));
  const frames=new Uint8Array(data,video);
  const canvas=document.createElement('canvas');
  canvas.width=1920;
  canvas.height=1080;
  canvas.setAttribute('aria-hidden','true');
  audio=new AudioContext();
  loader.classList.add('recap');
  loader.replaceChildren(canvas);
  if(audio.state!=='running'){
   decoder(module,frames,canvas)(54);
   await unlock(audio,loader);
  }
  const draw=decoder(module,frames,canvas);
  const subtitle=document.createElement('p'),label=document.createElement('div');
  subtitle.textContent=new TextDecoder().decode(new Uint8Array(data,8,voice-8));
  label.className='recap-loading';
  label.textContent='Загрузка';
  loader.append(subtitle,label);
  await play(audio,samples,draw);
  sessionStorage.setItem(key,'1');
 }catch(error){
  console.warn('Заставка недоступна',error);
 }finally{
  audio?.close().catch(()=>{});
 }
};
})();
