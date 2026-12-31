'use strict';
const fs=require('node:fs');
const path=require('node:path');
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

// Only the opening line of st_1. Russian narration is separate from the music.
function firstLine(movie,subtitle){
 if(movie.toString('ascii',0,4)!=='CRID'||!movie.subarray(0,2048).includes('ST_1_C_RU.wav'))return;
 const video=[],voice=[];
 let audioSize=0;
 for(let pos=0;pos+32<=movie.length;){
  const tag=movie.toString('ascii',pos,pos+4);
  const end=pos+8+movie.readUInt32BE(pos+4);
  const start=pos+8+movie[pos+9],stop=end-movie.readUInt16BE(pos+10);
  if(end>movie.length||start<pos+32||stop<start)return;
  if(movie[pos+15]===0){
   if(tag==='@SFV'&&video.length<214)video.push(movie.subarray(start,stop));
   if(tag==='@SFA'&&movie[pos+12]===8&&audioSize<191000){
    voice.push(movie.subarray(start,stop));
    audioSize+=stop-start;
   }
  }
  if(video.length===214&&audioSize>=191000){
   const frames=Buffer.concat(video);
   if(frames.readUInt32BE(0)!==0x1b3||frames.readUInt32BE(4)!==0x78043815||
      !frames.subarray(0,512).includes('TMPGEXS'))return;
   const header=Buffer.alloc(8);
   header.writeUInt32LE(subtitle.length);
   header.writeUInt32LE(audioSize,4);
   return Buffer.concat([header,subtitle,...voice,frames]);
  }
  pos=end;
 }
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
   if(Number.isSafeInteger(offset))return read(offset,Math.min(limit,index.readUInt32LE(at+280)));
  }
  const subs=entry('subs\\st_1_ru.subs',4096)?.toString('utf16le');
  const line=subs?.match(/^\d+,\s*\d+,\s*([^\r\n.]{1,220}\.)/m)?.[1];
  if(!line?.includes('Белый Сад'))return;
  const movie=entry('st_1.usm',9*1024*1024);
  if(movie)return firstLine(movie,Buffer.from(line));
 }finally{fs.closeSync(fd);}
}
module.exports={readRecap};
