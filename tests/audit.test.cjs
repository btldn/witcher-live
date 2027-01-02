'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {mapCounts,createTracker}=require('../server/server.cjs');
const {skullState}=require('../server/orchard.cjs');
const {readSave}=require('../server/save-reader.cjs');

test('Ignore a short map signature before the real block and reject truncated sizes',()=>{
 const names=['DiscoveredMapPinTags','DisabledMapPinTags','Size','Uint32','MapPinTag','CName'];
 const block=id=>Buffer.from([66,83,id,0,86,76,3,0,4,0,0,0,0,0]);
 const raw=Buffer.concat([block(1).subarray(0,4),block(1),block(2)]);
 assert.equal(mapCounts({names,raw}).velen.cleared,0);
 assert.equal(mapCounts({names,raw:raw.subarray(0,-1)}),null);
});

test('A camp reference before the serialized container does not hide the skull',()=>{
 const names=['q001_crystal_skull','Dye Default','dye_default'];
 const camp=Buffer.from('ce3a8199be43894c9bf88cc23ecc2851','hex');
 const item=Buffer.alloc(17);
 item[0]=1;item[6]=1;item[13]=2;item[15]=3;
 const raw=Buffer.concat([camp,camp,Buffer.from('ROTS'),Buffer.from([17,0,0,0]),item]);
 assert.equal(skullState({names,raw}).done,false);
});

test('Quest review separates failures, missed lessons and uncertain deadlines across regions',()=>{
 const code=fs.readFileSync(require.resolve('../public/scripts/client.js'),'utf8');
 const context=vm.createContext({storyTitle:'Сюжетные задания'});
 vm.runInContext(code.slice(code.indexOf('function questOutcomes('),code.indexOf('function renderOutcomes(')),context);
 const groups=[{region:'novigrad',title:'Заказы',items:['a','b','c','d','e','f'].map(id=>[id,id,'',false,'',id]).concat([['other','Карта']])}];
 const story=[{id:'plot',title:'Сюжет',region:'velen'},{id:'hidden',title:'Неизвестно',region:'velen'}];
 const risks=new Map(['a','b','c','d','e'].map(id=>[id,{late:true,text:'Срок'}]));
 const states={a:{status:'failed'},b:{status:'missed'},c:{status:'not-started'},d:{status:'done'},e:{status:'active'},f:{status:'not-started'},other:{status:'failed'},plot:{status:'failed'},hidden:{status:'inactive'}};
 const rows=context.questOutcomes(groups,story,states,risks);
 assert.deepEqual(Array.from(rows,r=>[r.id,r.kind]),[['a','failed'],['b','missed'],['c','uncertain'],['plot','failed']]);
 assert.equal(rows[3].region,'velen');
 assert.equal(context.questOutcomes(groups,story,null,risks).length,0);
});

test('Invalid imports leave existing marks intact and legacy imports still work',()=>{
 const code=fs.readFileSync(require.resolve('../public/scripts/client.js'),'utf8');
 const writes=[];
 const context=vm.createContext({
  window:{addEventListener(){}},
  document:{
   documentElement:{dataset:{},style:{setProperty(){}}},
   getElementById:()=>({querySelectorAll:()=>[],querySelector:()=>({}),style:{setProperty(){}},setAttribute(){}})
  },
  localStorage:{getItem:()=>null,setItem:(key,value)=>writes.push(JSON.parse(value))}
 });
 vm.runInContext(code.slice(0,code.indexOf('\nopenJournal();')),context);
 vm.runInContext("items=[['power']]",context);
 assert.throws(()=>context.importMarks({region:'velen',manual:{power:true}}));
 assert.throws(()=>context.importMarks({manual:[]}));
 assert.throws(()=>context.importMarks({checked:[]}));
 assert.equal(writes.length,0);
 context.importMarks({checked:{power:true}});
 assert.deepEqual(writes[0].manual,{power:true});
});

test('Replacing a save invalidates cached progress even with unchanged length and timestamp',t=>{
 const dir=fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'journal-'));
 const file=require('node:path').join(dir,'test.sav');
 t.after(()=>{fs.unlinkSync(file);fs.rmdirSync(dir);});
 const names=['Entity','CJournalManager','CWitcherJournalManager'];
 const raw=Buffer.concat([Buffer.from('\x06EntityNMMANU'),Buffer.from([3,0,0,0,0,0,0,0]),
  ...names.map(n=>Buffer.from(String.fromCharCode(n.length)+n)),Buffer.from('BS\x02\x00BS\x03\x00')]);
 const header=Buffer.alloc(28);
 header.write('SNFHFZLC');
 [1,28,raw.length+2,raw.length].forEach((n,i)=>header.writeUInt32LE(n,8+i*4));
 const bytes=Buffer.concat([header,Buffer.from([240,raw.length-15]),raw]);
 fs.writeFileSync(file,bytes);
 fs.utimesSync(file,1000,1000);
 assert.deepEqual(readSave(file).names,names);
 const tracker=createTracker(dir);
 assert.equal(tracker.read().connection,'ok');
 bytes[0]|=128;
 const replacement=file+'.new';
 fs.writeFileSync(replacement,bytes);
 fs.utimesSync(replacement,1000,1000);
 fs.renameSync(replacement,file);
 assert.throws(()=>readSave(file),/Unknown save/);
 const result=tracker.read();
 assert.equal(result.connection,'error');
 assert.equal(result.lastGood.save.name,'test.sav');
});
