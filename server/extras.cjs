'use strict';

const {inventory,containsItem,skullState}=require('./orchard.cjs');
const {hasBlock}=require('./quest-block.cjs');

function schematics({raw,names}){
 const field=names.indexOf('craftingSchematics')+1,type=names.indexOf('array:2,0,CName')+1;
 if(!field||!type)return null;
 const header=Buffer.from('PORP0000');
 header.writeUInt16LE(field,4);
 header.writeUInt16LE(type,6);
 const p=raw.indexOf(header);
 if(p<0||p+16>raw.length)return null;
 const size=raw.readUInt32LE(p+8),count=raw.readUInt32LE(p+12);
 if(size!==4+2*count||p+12+size>raw.length)return null;
 const known=new Set();
 for(let i=0;i<count;i++){
  const name=names[raw.readUInt16LE(p+16+2*i)-1];
  if(!name)return null;
  known.add(name.replace(/^NGP /,''));
 }
 return known;
}

function result(done,label,missing='Нет подтверждения в сохранении'){
 return {done,status:done?'done':'not-done',label:done?label:missing};
}

function extras(save,states,cards){
 const flag=k=>(save.facts[k]||[]).reduce((a,b)=>a+b,0)>0;
 const has=(...ids)=>ids.every(id=>cards?.main[id]>0);
 if(cards){
  states['extra-7']=result(flag('prologue_palace_gwint_player_01_defeated_unique')&&cards.leader[1003]>0,'Фольтест получен');
  states['extra-14']=result(flag('sq301_3_won_cards_on_party')&&has(12,306,463),'Выиграны все три карты');
  // The same cards can also be found later. Require the reward choice.
  states['extra-15']=result(flag('sq310_fdb_cards_taken')&&has(101,208,302),'Карты получены у Золтана');
 }
 states['extra-29']=result(flag('q401_lambert_defeated_in_gwint'),'Ламберт побеждён');
 states['extra-37']=result(['q602_wedding_gwent_won','q602_wedding_gwent_lost','q602_gwent_lost'].some(flag),'Партия сыграна');
 // q603_bank: both game outcomes pass through AfterGwent. NoGwent skips it.
 const afterGame=['cb4e767149cfc94e9655f8ae18f7452b','dd57ebda1c5528478b6fb77e368a0394','60008a10b774534a9869da9ea7f8817a'];
 if(flag('q603_gambler_lost_in_gwent')||afterGame.some(g=>hasBlock(save,g))){
  states['extra-38']=result(true,'Партия сыграна');
 }else if(Array.isArray(save.journal)&&!save.journal.some(e=>e.resource?.toLowerCase()==='dlc\\ep1\\journal\\quests\\q603bank.journal')&&!flag('q603_auction_gambler_done')){
  states['extra-38']={done:false,status:'not-started',label:'«Сезам, откройся!» не начато'};
 }
 const bag=inventory(save);
 states.skull=skullState(save,bag)??states.skull;
 if(bag){
  for(const [id,name] of [['extra-36','EP1 Viper School silver sword'],['extra-42','Aerondight EP2']]){
   const found=[name,'NGP '+name].some(key=>containsItem(bag,save.names,key));
   states[id]=result(found,'В инвентаре Геральта','Нет в инвентаре Геральта');
  }
 }
 const known=schematics(save);
 if(known){
  const count=['Armor','Boots','Gloves','Pants'].filter(part=>known.has('EP1 Witcher '+part+' schematic')).length;
  states['extra-34']=result(count===4,'Все четыре чертежа изучены','Изучено '+count+' из 4');
  states['extra-35']=result(known.has('EP1 Viper School steel sword schematic'),'Чертёж изучен','Чертёж не изучен');
 }
}
module.exports={extras,schematics};
