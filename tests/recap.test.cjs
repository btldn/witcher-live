'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {readRecap}=require('../server/recap.cjs');

function chunk(tag,channel,bytes){
 const header=Buffer.alloc(32);
 header.write(tag);
 header.writeUInt32BE(24+bytes.length,4);
 header[9]=24;
 header[12]=channel;
 return Buffer.concat([header,bytes]);
}

// Constant first samples make channel order observable without any game data.
function adx(values){
 const bytes=Buffer.alloc(32+values.length*18);
 bytes.writeUInt16BE(0x8000,0);
 bytes.writeUInt16BE(28,2);
 bytes.writeUInt32BE(0x03120400+values.length,4);
 bytes.writeUInt32BE(48000,8);
 bytes.writeUInt32BE(32,12);
 bytes.writeUInt16BE(500,16);
 values.forEach((value,i)=>{
  bytes.writeUInt16BE(value,32+18*i);
  bytes[34+18*i]=0x10;
 });
 return bytes;
}

test('Mix front, surround and Russian speech without the original dialogue',()=>{
 const {soundtrack}=require('../server/recap-audio.cjs');
 const voice=adx([1000]),bed=adx([100,300,800,400,9000,0]);
 const wave=soundtrack(bed,voice);
 assert.equal(wave.toString('ascii',0,4),'RIFF');
 assert.equal(wave.readUInt16LE(22),2);
 assert.equal(wave.readUInt32LE(24),48000);
 assert.equal(wave.readUInt32LE(40),32*4);
 assert.equal(wave.readInt16LE(44),100+Math.round(1800*Math.SQRT1_2));
 assert.equal(wave.readInt16LE(46),300+Math.round(1400*Math.SQRT1_2));
 assert.deepEqual(wave,soundtrack(adx([100,300,800,400,0,0]),voice));
 assert.throws(()=>soundtrack(bed.subarray(0,-1),voice),/Incomplete/);
});

test('Cut the voice and ambience together and fade the end to silence',()=>{
 const {soundtrack}=require('../server/recap-audio.cjs');
 const wave=soundtrack(adx([100,300,800,400,0,0]),adx([1000]),0.5);
 assert.equal(wave.length,44+24*4);
 assert.equal(wave.readUInt32LE(40),24*4);
 assert.notEqual(wave.readInt16LE(44),0);
 assert.equal(wave.readUInt32LE(wave.length-4),0);
});

test('Stop after both opening sentences and omit the final cue',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'recap-test-'));
 const file=path.join(dir,'movies.bundle');
 t.after(()=>{fs.unlinkSync(file);fs.rmdirSync(dir);});
 const header=Buffer.alloc(32+608);
 header.write('POTATO70');
 header.writeUInt32LE(608,16);
 const sentence='Белый Сад.';
 const sub=Buffer.from('1000\r\n1000, 13100, '+sentence+' Дальше.\r\n13200, 20400, Финал.','utf16le');
 const frame=Buffer.from('000001b378043815544d5047455853','hex');
 const audio=adx([1000]);
 const movie=Buffer.concat([
  chunk('CRID',0,Buffer.from('ST_1_C_RU.wav')),
  chunk('@SFA',0,adx([100,300,800,400,9000,0])),chunk('@SFA',8,audio),
  ...Array(612).fill(chunk('@SFV',0,frame)),
  chunk('@SFV',0,Buffer.from('000001b7','hex'))
 ]);
 function entry(pos,name,offset,size){
  header.write('movies\\cutscenes\\storybook\\'+name,pos);
  header.writeBigUInt64LE(BigInt(offset),pos+272);
  header.writeUInt32LE(size,pos+280);
  header.writeUInt32LE(size,pos+284);
 }
 entry(32,'subs\\st_1_ru.subs',header.length,sub.length);
 entry(336,'st_1.usm',header.length+sub.length,movie.length);
 fs.writeFileSync(file,Buffer.concat([header,sub,movie]));
 const {clip,wave}=readRecap(file);
 assert.equal(clip.toString('ascii',0,4),'W3R2');
 const sound=12+clip.readUInt32LE(4);
 const {captions,frameCount}=JSON.parse(clip.toString('utf8',12,sound));
 assert.deepEqual(captions,[
  {start:1000,end:13100,text:sentence+' Дальше.'}
 ]);
 assert.equal(frameCount,393);
 assert.equal(clip.readUInt32LE(8),wave.length);
 assert.deepEqual(clip.subarray(sound,sound+wave.length),wave);
 assert.equal(clip.length,sound+wave.length+(frameCount+2)*frame.length);
 movie.writeUInt32BE(0xffffffff,4);
 fs.writeFileSync(file,Buffer.concat([header,sub,movie]));
 assert.equal(readRecap(file),undefined);
 header.writeUInt32LE(0xffffffff,16);
 fs.writeFileSync(file,header);
 assert.equal(readRecap(file),undefined);
});

test('The bundled video decoder has a self-contained browser ABI',()=>{
 const bytes=fs.readFileSync(require.resolve('../public/scripts/recap.wasm'));
 const module=new WebAssembly.Module(bytes);
 assert.deepEqual(WebAssembly.Module.imports(module),[]);
 const decoder=new WebAssembly.Instance(module).exports;
 decoder._initialize();
 assert.equal(decoder.reserve_video(16000001),0);
 for(const fn of ['start_video','step_video','draw_video'])assert.equal(typeof decoder[fn],'function');
});

test('Desktop audio tickets are single-use and stop on page disconnect',()=>{
 const {EventEmitter}=require('node:events');
 const {desktopAudio}=require('../server/recap-windows.cjs');
 const child=new EventEmitter(),response=new EventEmitter();
 child.stdout=new EventEmitter();
 let killed=false,started=false,ended=false;
 child.kill=()=>{killed=true;};
 const desktop=desktopAudio(wave=>{assert.equal(wave.length,44);return child;});
 response.writeHead=status=>{assert.equal(status,200);response.headersSent=true;};
 response.write=()=>{started=true;};
 response.end=()=>{ended=true;};
 const ticket=desktop.prepare(Buffer.alloc(44));
 assert.equal(desktop.start('wrong',response),false);
 assert.equal(desktop.start(ticket,response),true);
 assert.equal(desktop.start(ticket,response),false);
 assert.equal(started,false);
 child.stdout.emit('data',Buffer.from('ready'));
 assert.equal(started,true);
 response.emit('close');
 assert.equal(killed,true);
 child.emit('close');
 assert.equal(ended,true);
});
