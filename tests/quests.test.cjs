'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {groups}=require('../data/checklist-data.json');
const {questState,analyze}=require('../server/server.cjs');
const {extras}=require('../server/extras.cjs');
const quests=groups.flatMap(g=>g.items).filter(a=>a[5]);
const resource=k=>(k.startsWith('dlc\\')?'':'gameplay\\journal\\quests\\')+k+'.journal';

test('Every quest has a separate journal and supports all states',()=>{
 const rows=groups.filter(g=>!['Гвинт','Достижения','Находки','Чертежи'].includes(g.title)).flatMap(g=>g.items);
 assert.ok(rows.every(a=>a[5]));
 assert.equal(new Set(quests.map(a=>resource(a[5]))).size,quests.length);
 const hunts=groups.filter(g=>g.title==='Охота за сокровищами').flatMap(g=>g.items);
 assert.equal(hunts.length,60);
 for(const a of quests){
  const k=a[5];
  assert.equal(questState({journal:[]},k).status,'not-started');
  for(const [status,label] of Object.entries({JS_Success:'done',JS_Active:'active',JS_Failed:'failed',JS_Inactive:'inactive'})){
   const state=questState({journal:[{resource:resource(k),status}]},k);
   assert.equal(state.status,label);
   assert.equal(state.done,status==='JS_Success');
  }
 }
});
const empty={raw:Buffer.alloc(0),names:[],facts:{},journal:[]};
test('Only a confirmed loss after the visit and Broken Flowers can mark Fencing Lessons missed',()=>{
 const stem='mq3036rosaromance';
 const facts={q304_completed:[1],q304_rosa_visited:[1],q304_geralt_lost_sparing:[1]};
 const save={...empty,facts};
 const result=analyze(save)['quest-661'];
 assert.equal(result.status,'missed');
 assert.equal(result.done,false);
 for(const key of Object.keys(facts)){
  assert.equal(questState({...save,facts:{...facts,[key]:[0]}},stem).status,'not-started');
 }
 for(const [status,kind] of Object.entries({JS_Success:'done',JS_Active:'active',JS_Failed:'failed',JS_Inactive:'inactive'})){
  assert.equal(questState({...save,journal:[{resource:resource(stem),status}]},stem).status,kind);
 }
});

test('Lynch Mob counts a resolved encounter without a named journal entry only after dialogue',()=>{
 const stem='mq1015lynch';
 const raw=Buffer.from('quests\\minor_quests\\mq1015_lynch\\lynch_01\\after_hanging\\soldier_hanged');
 const facts={mq1015_talked_to_ringleader:[1]};
 const save={...empty,raw,facts,journal:[{resource:'',status:'JS_Active'}]};
 assert.deepEqual(analyze(save)['quest-415'],{status:'done',done:true,label:'Встреча завершена'});
 assert.equal(questState({...empty,raw},stem).status,'not-started');
 assert.equal(questState({...empty,facts},stem).status,'not-started');
 assert.equal(questState({...save,facts:{mq1015_talked_to_ringleader:[1,-1]}},stem).done,false);
 for(const status of ['JS_Active','JS_Failed','JS_Success']){
  const journal=[{resource:resource(stem),status}];
  assert.deepEqual(questState({...save,journal},stem),questState({journal},stem));
 }
});
test('Previously swapped quests are independent',()=>{
 for(const [a,b] of [['quest-516','quest-533'],['quest-831','quest-510'],['quest-1009','quest-1018']]){
  const k=quests.find(x=>x[0]===a)[5];
  const states=analyze({...empty,journal:[{resource:resource(k),status:'JS_Success'}]});
  assert.equal(states[a].done,true);
  assert.equal(states[b].done,false);
 }
});
test('Cards require the correct event and the complete reward',()=>{
 const cards={main:{12:1,306:1,463:1,101:1,208:1,302:1},leader:{1003:1}};
 const states={};
 extras(empty,states,cards);
 for(const id of [7,14,15])assert.equal(states['extra-'+id].done,false);
 const facts={sq301_3_won_cards_on_party:[1],sq310_fdb_cards_taken:[1],prologue_palace_gwint_player_01_defeated_unique:[1],q602_gwent_lost:[1]};
 extras({...empty,facts},states,cards);
 for(const id of [7,14,15,37])assert.equal(states['extra-'+id].done,true);
 delete cards.main[306];
 extras({...empty,facts},states,cards);
 assert.equal(states['extra-14'].done,false);
 assert.equal(states['extra-15'].done,true);
});
test('Schematic list checks learned recipes and rejects truncated records',()=>{
 const names=['craftingSchematics','array:2,0,CName',...['Armor','Boots','Gloves','Pants'].map(x=>'EP1 Witcher '+x+' schematic'),'EP1 Viper School steel sword schematic'];
 const raw=Buffer.from('504f5250010002000e0000000500000003000400050006000700','hex');
 const states={};
 extras({...empty,names,raw},states);
 assert.ok(states['extra-34'].done&&states['extra-35'].done);
 const partial={};
 extras({...empty,names,raw:raw.subarray(0,-1)},partial);
 assert.equal(partial['extra-35'],undefined);
});
function block(guid){
 return {...empty,names:['questBlock','GUID','CGUID'],raw:Buffer.from('42530100564c02000300'+guid,'hex')};
}
test('Skull quest distinguishes waiting, dialogue and an unrelated reference',()=>{
 const waiting=block('d06f62c09f9dcd46987e548de5eabce5');
 assert.equal(analyze(waiting).skull.done,false);
 assert.equal(analyze(block('3393ef1a8e32e648b22cb74b15351f91')).skull.done,true);
 assert.equal(analyze({...waiting,raw:waiting.raw.subarray(10)}).skull.done,null);
});
test('Auction conversation alone does not count as a game',()=>{
 const journal=[{resource:'dlc\ep1\journal\quests\q603bank.journal',status:'JS_Active'}];
 assert.equal(analyze(empty)['extra-38'].done,false);
 assert.equal(analyze({...empty,journal,facts:{q603_auction_gambler_done:[1]}})['extra-38'].done,null);
 assert.equal(analyze({...empty,journal,facts:{q603_gambler_lost_in_gwent:[1]}})['extra-38'].done,true);
 assert.equal(analyze({...block('cb4e767149cfc94e9655f8ae18f7452b'),journal})['extra-38'].done,true);
});
