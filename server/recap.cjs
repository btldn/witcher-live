'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {soundtrack}=require('./recap-audio.cjs');
const {findSteam}=require('./steam.cjs');

const bundle='content/content0/bundles/movies.bundle';
function findBundle(){
 if(process.env.WITCHER3_DIR)return path.join(process.env.WITCHER3_DIR,bundle);
 const steam=findSteam();
 const roots=new Set([steam,'C:/Steam','D:/Steam','D:/SteamLibrary']);
 if(steam){
  try{
   const libraries=fs.readFileSync(path.join(steam,'steamapps/libraryfolders.vdf'),'utf8');
   for(const [,root] of libraries.matchAll(/"path"\s+"([^"]+)"/ig))roots.add(root.replaceAll('\\\\','\\'));
  }catch{ /* Try the main library. */ }
 }
 const games=['C:/GOG Games/The Witcher 3 Wild Hunt','D:/GOG Games/The Witcher 3 Wild Hunt'];
 for(const root of roots)if(root)games.push(path.join(root,'steamapps/common/The Witcher 3'));
 return games.map(game=>path.join(game,bundle)).find(file=>fs.existsSync(file));
}

// The first subtitle covers both opening sentences. End in the following pause.
function episode(movie,subs){
 if(movie.toString('ascii',0,4)!=='CRID'||!movie.subarray(0,2048).includes('ST_1_C_RU.wav'))return;
 const captions=[];
 for(const line of subs.split(/\r?\n/)){
  const match=line.match(/^(\d+),\s*(\d+),\s*(.+)$/);
  if(match){
   captions.push({start:Number(match[1]),end:Number(match[2]),text:match[3].trim()});
   break;
  }
 }
 if(!captions.length||!captions[0].text.includes('Белый Сад'))return;
 const fps=30,endMs=captions[0].end;
 const frameCount=Math.round(endMs*fps/1000);
 if(!Number.isSafeInteger(frameCount)||frameCount<1||frameCount>900)return;
 const video=[],voice=[],bed=[];
 for(let pos=0;pos<movie.length;){
  if(pos+32>movie.length)return;
  const tag=movie.toString('ascii',pos,pos+4);
  const end=pos+8+movie.readUInt32BE(pos+4);
  const start=pos+8+movie[pos+9],stop=end-movie.readUInt16BE(pos+10);
  if(end>movie.length||start<pos+32||stop<start)return;
  if(movie[pos+15]===0){
   const packet=movie.subarray(start,stop);
   if(tag==='@SFV')video.push(packet);
   if(tag==='@SFA'&&movie[pos+12]===8)voice.push(packet);
   if(tag==='@SFA'&&movie[pos+12]===0)bed.push(packet);
  }
  pos=end;
 }
 if(video.length<frameCount||!voice.length||!bed.length)return;
 // Keep two lookahead pictures for MPEG B-frames, but never display them.
 const frames=Buffer.concat(video.slice(0,frameCount+2));
 if(frames.length<12||frames.length>16000000||frames.readUInt32BE(0)!==0x1b3||
    frames.readUInt32BE(4)!==0x78043815||!frames.subarray(0,512).includes('TMPGEXS')||
    !video.at(-1).subarray(-4).equals(Buffer.from([0,0,1,0xb7])))return;
 const wave=soundtrack(Buffer.concat(bed),Buffer.concat(voice),endMs);
 const meta=Buffer.from(JSON.stringify({captions,frameCount,fps}));
 const header=Buffer.alloc(12);
 header.write('W3R2');
 header.writeUInt32LE(meta.length,4);
 header.writeUInt32LE(wave.length,8);
 return {clip:Buffer.concat([header,meta,wave,frames]),wave};
}

function readRecap(file=findBundle()){
 if(!file)return;
 const fd=fs.openSync(file,'r');
 try{
  function read(offset,length){
   const bytes=Buffer.alloc(length);
   if(fs.readSync(fd,bytes,0,length,offset)!==length)throw Error('Incomplete bundle');
   return bytes;
  }
  const header=read(0,32),size=header.readUInt32LE(16);
  if(header.toString('ascii',0,8)!=='POTATO70'||size>4*1024*1024||size%304)return;
  const index=read(32,size);
  function entry(name,limit){
   const at=index.indexOf('movies\\cutscenes\\storybook\\'+name+'\0');
   if(at<0||at%304||index.readUInt32LE(at+280)!==index.readUInt32LE(at+284))return;
   const offset=Number(index.readBigUInt64LE(at+272));
   const length=index.readUInt32LE(at+280);
   if(Number.isSafeInteger(offset)&&length<=limit)return read(offset,length);
  }
  const subs=entry('subs\\st_1_ru.subs',4096)?.toString('utf16le');
  if(!subs)return;
  const movie=entry('st_1.usm',32*1024*1024);
  if(movie)return episode(movie,subs);
 }finally{fs.closeSync(fd);}
}
module.exports={readRecap};
