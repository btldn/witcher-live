'use strict';

// CMajorPlaceOfPowerEntity idTag bytes from the game's .w2l layers.
// Region boundaries match the journal's map pins, including the shared world.
const catalog=require('../data/power-stones.json');
const stones=Object.fromEntries(Object.entries(catalog).map(([region,entries])=>
 [region,Object.values(entries).map(hex=>Buffer.from(hex,'hex'))]));
const totals=Object.fromEntries(Object.entries(stones).map(([id,list])=>[id,list.length]));
totals.shared=totals.velen+totals.novigrad;

function readPoint(raw,guid,field){
 // References to the same entity can precede its stored state.
 const start=raw.indexOf(Buffer.concat([guid,Buffer.from('ROTS')]));
 if(start<0||start+24>raw.length)return null;
 const size=raw.readUInt32LE(start+20);
 if(size>4096||start+24+size>raw.length)return null;
 const entity=raw.subarray(start+24,start+24+size);
 const pos=entity.indexOf(field);
 if(pos<0||pos+12>=entity.length||entity[pos+12]>1)return null;
 return entity[pos+12];
}

function powerStates({raw,names}){
 const flag=names.indexOf('skillPointGranted')+1,bool=names.indexOf('Bool')+1;
 const field=Buffer.alloc(12);
 field.write('PORP');
 field.writeUInt16LE(flag,4);
 field.writeUInt16LE(bool,6);
 field.writeUInt32LE(1,8);
 const points={};
 for(const [region,list] of Object.entries(stones)){
  points[region]=list.map(guid=>flag&&bool?readPoint(raw,guid,field):null);
 }
 points.shared=points.velen.concat(points.novigrad);
 return Object.fromEntries(Object.entries(points).map(([region,values])=>{
  const total=values.length;
  const known=values.filter(v=>v!==null);
  const confirmed=known.filter(Boolean).length;
  const count=known.length===total?confirmed:null;
  const done=known.includes(0)?false:count===null?null:true;
  const label=count!==null?'Получено очков: '+count+' из '+total:
   known.length?'Подтверждено очков: '+confirmed+' · проверено мест: '+known.length+' из '+total:'Нет данных в сохранении';
  return [region,{count,total,confirmed,known:known.length,done,status:done===null?'unknown':done?'done':'not-done',label}];
 }));
}
module.exports={powerStates,totals};
