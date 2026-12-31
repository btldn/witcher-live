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

test('Read only the first line and the Russian channel from a synthetic bundle',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'recap-test-'));
 const file=path.join(dir,'movies.bundle');
 t.after(()=>{fs.unlinkSync(file);fs.rmdirSync(dir);});
 const header=Buffer.alloc(32+608);
 header.write('POTATO70');
 header.writeUInt32LE(608,16);
 const sentence='Белый Сад.';
 const sub=Buffer.from('1000\r\n1000, 13100, '+sentence+' Дальше.','utf16le');
 const frame=Buffer.from('000001b378043815544d5047455853','hex');
 const audio=Buffer.alloc(191000,42);
 const movie=Buffer.concat([
  chunk('CRID',0,Buffer.from('ST_1_C_RU.wav')),
  chunk('@SFA',0,Buffer.alloc(25,1)),chunk('@SFA',8,audio),
  ...Array(215).fill(chunk('@SFV',0,frame))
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
 const clip=readRecap(file);
 const sound=8+clip.readUInt32LE(0);
 assert.equal(clip.toString('utf8',8,sound),sentence);
 assert.equal(clip.readUInt32LE(4),audio.length);
 assert.deepEqual(clip.subarray(sound,sound+audio.length),audio);
 assert.equal(clip.length,sound+audio.length+214*frame.length);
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
