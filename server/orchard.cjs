'use strict';
const {hasBlock}=require('./quest-block.cjs');

const camp=Buffer.from('ce3a8199be43894c9bf88cc23ecc2851','hex');
const playerInventory=Buffer.from('a21535b6','hex');
function containsItem(block,names,name){
 const id=n=>names.indexOf(n)+1;
 const index=id(name),dye=id('Dye Default'),color=id('dye_default');
 if(!index||!dye||!color)return false;
 const item=Buffer.alloc(2);
 item.writeUInt16LE(index);
 for(let p=block.indexOf(item);p>=0&&p+17<=block.length;p=block.indexOf(item,p+1)){
  if(block.readUInt32LE(p+6)===1&&block.readUInt16LE(p+13)===dye&&
     block.readUInt16LE(p+15)===color)return true;
 }
 return false;
}
function inventory({raw,names}){
 const component=names.indexOf('CInventoryComponent')+1,body=names.indexOf('Body underwear 01')+1;
 if(!component||!body)return null;
 for(let p=raw.indexOf(playerInventory);p>=0;p=raw.indexOf(playerInventory,p+1)){
  if(p+12>raw.length||raw.readUInt16LE(p+4)!==component||raw.readUInt16LE(p+10)!==body)continue;
  const end=raw.indexOf('SXAP',p+10);
  if(end>p&&end-p<100000)return raw.subarray(p+10,end);
 }
 return null;
}
function skullState({raw,names},bag=inventory({raw,names})){
 const containsSkull=block=>containsItem(block,names,'q001_crystal_skull');
 if(bag&&containsSkull(bag))return {done:true,status:'done',label:'В инвентаре Геральта'};
 // persistent_content: PLAYER HasItem -> dialogue with Yennefer -> removal and reward.
 if(hasBlock({raw,names},'3393ef1a8e32e648b22cb74b15351f91'))
  return {done:true,status:'done',label:'Открыт разговор с Йеннифэр о черепе'};
 const start=raw.indexOf(Buffer.concat([camp,Buffer.from('ROTS')]));
 if(start>=0&&start+24<=raw.length&&raw.toString('latin1',start+16,start+20)==='ROTS'){
  const size=raw.readUInt32LE(start+20);
  if(size<=4096&&start+24+size<=raw.length&&containsSkull(raw.subarray(start+24,start+24+size)))
   return {done:false,status:'not-done',label:'Остался у привала'};
 }
 if(hasBlock({raw,names},'d06f62c09f9dcd46987e548de5eabce5'))
  return {done:false,status:'not-done',label:'Череп ещё не подобран'};
 // A missing container alone does not establish that the player took the item.
 return null;
}
module.exports={skullState,inventory,containsItem};
