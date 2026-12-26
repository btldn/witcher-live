const test=require('node:test'),assert=require('node:assert/strict');
const {codes,profiles,achievements,parseVdf}=require('../server/steam.cjs');
test('Steam mappings cover the achievement catalog exactly',()=>{
 const ids=require('../data/checklist-data.json').groups.filter(g=>g.title==='Достижения').flatMap(g=>g.items.map(i=>i[0]));
 assert.equal(ids.length,78);
 assert.deepEqual(Object.keys(codes).sort(),ids.sort());
 assert.equal(new Set(Object.values(codes)).size,ids.length);
});
test('Use current bits even when historical timestamps remain',()=>{
 const schema={1:{bits:{0:{name:'LILAC'},31:{name:'POWER_OVERWHELMING'}}}};
 const cache={1:{data:0x80000000,AchievementTimes:{0:123}}};
 const states=achievements(schema,cache);
 assert.equal(states['extra-5'].done,false);
 assert.equal(states.achievement.done,true);
 assert.deepEqual(achievements(schema,{}),{});
 assert.throws(()=>parseVdf(Buffer.from([0,1])));
});
test('Only public display name and local profile reference are returned',()=>{
 const text='"76561197960265729" { "AccountName" "private" "PersonaName" "Игрок" "MostRecent" "1" }';
 assert.deepEqual(profiles(text),[{id:'1',name:'Игрок',recent:true}]);
});
