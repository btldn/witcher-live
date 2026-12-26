'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {powerStates,totals}=require('../server/power.cjs');
const catalog=require('../data/power-stones.json');

function fixture(active){
 const records=[];
 for(const [region,stones] of Object.entries(catalog)){
  for(const hex of Object.values(stones)){
   const header=Buffer.alloc(24);
   header.write(hex,0,'hex');
   header.write('ROTS',16);
   header.writeUInt32LE(13,20);
   records.push(header,Buffer.from('504f52500100020001000000','hex'),Buffer.from([Number(region===active)]));
  }
 }
 return {raw:Buffer.concat(records),names:['skillPointGranted','Bool']};
}

test('30 distinct stones, each counted only in its region and applicable shared total',()=>{
 assert.equal(new Set(Object.values(catalog).flatMap(Object.values)).size,30);
 for(const active of Object.keys(catalog)){
  const states=powerStates(fixture(active));
  for(const region of Object.keys(catalog)){
   assert.equal(states[region].count,region===active?totals[region]:0);
   assert.equal(states[region].done,region===active);
  }
  assert.equal(states.shared.count,states.velen.count+states.novigrad.count);
 }
});

test('incomplete region is unknown without losing other regions',()=>{
 const save=fixture('velen');
 save.raw=save.raw.subarray(0,-1);
 const states=powerStates(save);
 assert.equal(states.spiral.count,null);
 assert.equal(states.spiral.done,null);
 assert.equal(states.velen.count,7);
 assert.equal(states.shared.count,7);
});
test('References before the stored stone do not hide progress',()=>{
 const save=fixture('skellige');
 const ref=Buffer.from(Object.values(catalog.skellige)[0],'hex');
 save.raw=Buffer.concat([ref,save.raw]);
 assert.equal(powerStates(save).skellige.count,9);
});
test('Partial data preserves confirmed points without guessing the total',()=>{
 const save=fixture('skellige');
 const ref=Buffer.from(Object.values(catalog.skellige)[0],'hex');
 save.raw[save.raw.indexOf(ref)]^=1;
 const s=powerStates(save).skellige;
 assert.equal(s.confirmed,8);
 assert.equal(s.known,8);
 assert.equal(s.done,null);
 assert.equal(s.count,null);
});
