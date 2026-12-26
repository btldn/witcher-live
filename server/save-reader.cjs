const fs = require('fs'), path = require('path');
// Read-only SNFH/FZLC and REDengine journal inspection. No game files are written.
function lz4(src, expected) {
 if(!Number.isInteger(expected)||expected<0||expected>128*1024*1024)throw Error('Invalid LZ4 size');
 const out=Buffer.alloc(expected); let p=0,o=0;
 while(p<src.length){const t=src[p++];let n=t>>4;
  if(n===15){let b;do{b=src[p++];n+=b;}while(b===255);}
  if(p+n>src.length||o+n>out.length)throw Error('LZ4 literals out of bounds');
  src.copy(out,o,p,p+n);p+=n;o+=n;if(p===src.length)break;
  const off=src.readUInt16LE(p);p+=2;n=t&15;
  if(n===15){let b;do{b=src[p++];n+=b;}while(b===255);}n+=4;
  if(!off||off>o||o+n>out.length)throw Error('LZ4 match out of bounds');
  for(let i=0;i<n;i++)out[o+i]=out[o+i-off];o+=n;
 }
 if(o!==expected)throw Error('LZ4 size mismatch');return out;
}
function readPlaythroughId(raw,index){
 if(!index.playthroughId||!index.String)return null;
 const field=Buffer.from('VL\0\0\0\0','latin1');
 field.writeUInt16LE(index.playthroughId,2);
 field.writeUInt16LE(index.String,4);
 const offset=raw.indexOf(field);
 if(offset<0)return null;
 const start=offset+field.length;
 // REDengine short ANSI string, 16 hexadecimal digits.
 if(raw[start]!==0x90)return null;
 const id=raw.toString('latin1',start+1,start+17);
 return /^[0-9a-f]{16}$/i.test(id)?id.toLowerCase():null;
}
function readRegion(raw,index){
 function tag(token,...keys){
  const bytes=Buffer.alloc(2+2*keys.length);
  bytes.write(token);
  keys.forEach((key,i)=>bytes.writeUInt16LE(index[key]||0,2+2*i));
  return bytes;
 }
 const header=Buffer.concat([tag('BS','worldInfo'),tag('VL','world','String')]);
 const start=raw.indexOf(header);
 if(start<0)return null;
 const p=start+header.length,len=raw[p];
 if((len&192)!==128)return null;
 const world=raw.toString('latin1',p+1,p+1+(len&63)).split('\\').pop().toLowerCase();
 if(world!=='novigrad.w2w')return ({
  'prolog_village.w2w':'white-orchard','kaer_morhen.w2w':'kaer-morhen',
  'wyzima_castle.w2w':'wyzima','skellige.w2w':'skellige','bob.w2w':'toussaint',
  'island_of_mist.w2w':'island','spiral.w2w':'spiral'
 })[world]||null;
 const player=raw.indexOf(tag('BS','Player'),p);
 if(player<0)return 'shared';
 const block=raw.subarray(player,player+128);
 const pos=block.indexOf(tag('VL','position','Vector'));
 if(pos<0||pos+23>block.length)return 'shared';
 function axis(offset,key){
  if(block.readUInt16LE(offset)!==index[key]||block.readUInt16LE(offset+2)!==index.Float)return NaN;
  return block.readFloatLE(offset+4);
 }
 const x=axis(pos+7,'X'),y=axis(pos+15,'Y');
 if(!Number.isFinite(x)||!Number.isFinite(y))return 'shared';
 // commonMapManager.ws, GetJournalAreaByPosition
 return x>970||y<1600?'velen':'novigrad';
}
function readSave(file){
 const d=fs.readFileSync(file);if(d.toString('latin1',0,8)!=='SNFHFZLC')throw Error('Unknown save');
 if(d.length<28||d.readUInt32LE(8)<1||d.readUInt32LE(8)>4096)throw Error('Invalid save header');
 let p=d.readUInt32LE(12);const blocks=[];
 if(16+12*d.readUInt32LE(8)>p||p>d.length)throw Error('Invalid chunk table');
 let total=0;
 for(let k=0;k<d.readUInt32LE(8);k++){const c=d.readUInt32LE(16+12*k),u=d.readUInt32LE(20+12*k);total+=u;if(total>256*1024*1024||c<1||p+c>d.length)throw Error('Incomplete save chunk');blocks.push(lz4(d.subarray(p,p+c),u));p+=c;}
 const raw=Buffer.concat(blocks),h=raw.indexOf('NMMANU'),count=raw.readUInt32LE(h+6),names=[];
 if(h<0||count<1||count>65535)throw Error('Invalid name table');
 p=h+14;
 if(raw.toString('latin1',p,p+7)!=='\x06Entity')throw Error('Name table start missing');
 while(names.length<count){const n=raw[p++];if(!Number.isInteger(n)||p+n>raw.length)throw Error('Truncated name table');names.push(raw.toString('latin1',p,p+n));p+=n;}
 const index={};names.forEach((s,i)=>index[s]=i+1);const nm=i=>names[i-1];
 function vint(){const b=raw[p++];let n=b&63,s=6;if(b&64){let c;do{c=raw[p++];n+=(c&127)*2**s;s+=7;}while(c&128);}return {n,ansi:!!(b&128)};}
 function marker(s){if(!index[s])throw Error('Missing '+s);const b=Buffer.alloc(4);b.write('BS');b.writeUInt16LE(index[s],2);return b;}
 p=raw.indexOf(marker('CJournalManager'));if(p<0)throw Error('Journal missing');p+=4;const journal=[];let cur,ended=false;
 const sizes={Bool:1,Uint8:1,Int8:1,Uint16:2,Int16:2,Uint32:4,Int32:4,Float:4,Uint64:8,Int64:8,Double:8,CGUID:16};
 while(p<raw.length){const token=raw.toString('latin1',p,p+2);
  if(token==='BS'){const type=nm(raw.readUInt16LE(p+2));p+=4;if(type==='CWitcherJournalManager'){ended=true;break;}if(type==='SJournalEntryStatus'){cur={};journal.push(cur);}continue;}
  if(token!=='VL')throw Error('Unexpected journal token at '+p);
  const key=nm(raw.readUInt16LE(p+2)),type=nm(raw.readUInt16LE(p+4));p+=6;
  if(sizes[type]){if(cur&&key==='guid')cur.guid=raw.subarray(p,p+16).toString('hex');p+=sizes[type];}
  else if(type==='String'){const {n,ansi}=vint();if(cur)cur[key]=raw.toString(ansi?'latin1':'utf16le',p,p+n*(ansi?1:2));p+=n*(ansi?1:2);}
  else if(type==='CName'||type?.startsWith('E')){if(cur)cur[key]=nm(raw.readUInt16LE(p));p+=2;}
  else throw Error('Unknown type '+type);
 }
 if(!ended)throw Error('Truncated journal');
 const facts={};const s=raw.toString('latin1'),re=/([\x81-\xff])([A-Za-z0-9_.\-]+)\x00\x00(.)\x00/gs;let m;
 while((m=re.exec(s))){if(m[2].length!==m[1].charCodeAt(0)-128)continue;const vals=[];for(let i=0;i<m[3].charCodeAt(0);i++){const pos=re.lastIndex+10*i;if(pos+2>raw.length)throw Error('Fact truncated');vals.push(raw.readInt16LE(pos));}facts[m[2]]=vals;}
 const result={file,rawSize:raw.length,names,journal,facts,region:readRegion(raw,index),playthroughId:readPlaythroughId(raw,index)};
 Object.defineProperty(result,'raw',{value:raw});return result;
}
if(require.main===module){const dir=path.join(require('os').homedir(),'Documents','The Witcher 3','gamesaves');const file=process.argv[2]||fs.readdirSync(dir).filter(x=>x.endsWith('.sav')).map(x=>path.join(dir,x)).sort((a,b)=>fs.statSync(b).mtimeMs-fs.statSync(a).mtimeMs)[0];const result=readSave(file);fs.writeFileSync(path.join(__dirname,'latest.json'),JSON.stringify(result,null,2));console.log(JSON.stringify({file,rawSize:result.rawSize,journalCount:result.journal.length,factsCount:Object.keys(result.facts).length,journal:result.journal.filter(x=>/journal.*(quest|prolog|treasure|gwint)/i.test(x.resource||'')),facts:Object.fromEntries(Object.entries(result.facts).filter(([k])=>/^(mq00|q00|lwprologue)|gwint|gwent|power|place_of/.test(k)))},null,2));}
module.exports={readSave};
