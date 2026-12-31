'use strict';
const fs=require('node:fs'),path=require('node:path');
function parseVdf(bytes){
 let pos=0;
 function string(){
  const end=bytes.indexOf(0,pos);
  if(end<0)throw Error('Missing terminator');
  const value=bytes.toString('utf8',pos,end);
  pos=end+1;
  return value;
 }
 function object(depth){
  if(depth>16)throw Error('Invalid nesting');
  const result=Object.create(null);
  while(pos<bytes.length){
   const type=bytes[pos++];
   if(type===8)return result;
   const key=string();
   if(type===0)result[key]=object(depth+1);
   else if(type===1)result[key]=string();
   else if(type===2){result[key]=bytes.readUInt32LE(pos);pos+=4;}
   else throw Error('Unsupported VDF type '+type+' at '+pos);
  }
  throw Error('Incomplete cache');
 }
 return object(0);
}

const codes={
 'extra-5':'LILAC',achievement:'POWER_OVERWHELMING','extra-9':'FAMILY_COUNSELOR',
 'extra-10':'SHRIEKER','extra-11':'FEARLESS_VAMPIRE_SLAYER','extra-12':'FRIENDS_WITH_BENEFITS',
 'extra-16':'FRIEND_IN_NEED','extra-17':'THE_DOPPLER_EFFECT','extra-18':'ASHES_TO_ASHES',
 'extra-19':'GWENT_MASTER','extra-20':'ASSASSIN','extra-21':'CARD_COLLECTOR','extra-22':'THE_PROFESSIONAL',
 'extra-24':'WOODLAND_SPIRIT','extra-25':'NECROMANCER','extra-26':'THE_KING','extra-27':'MAKER',
 'extra-30':'FULL_CREW','extra-31':'SOMETHING_MORE','extra-33':'XENONAUT',
 'extra-39':'EP1_3','extra-40':'EP1_2','extra-43':'EP2_8','extra-44':'EP2_6','extra-45':'EP2_7',
 'extra-46':'EP2_3','extra-47':'EP2_5','extra-48':'EP2_2',
 'steam-passed-the-trial':'PASSED_THE_TRIAL',
 'steam-ran-the-gauntlet':'RAN_THE_GAUNTLET',
 'steam-walked-the-path':'WALKED_THE_PATH',
 'steam-dendrologist':'DENDROLOGIST',
 'steam-enemy-of-my-enemy':'ENEMY_OF_MY_ENEMY',
 'steam-humpty-dumpty':'HUMPTY_DUMPTY',
 'steam-environmentally-unfriendly':'ENVIRONMENTALLY_UNFRIENDLY',
 'steam-kaer-morhen-trained':'KAER_MORHEN_TRAINED',
 'steam-cant-touch-this':'CANT_TOUCH_THIS',
 'steam-the-evilest-thing':'THE_EVILEST_THING',
 'steam-mutant':'MUTANT',
 'steam-butcher-of-blaviken':'BUTCHER_OF_BLAVIKEN',
 'steam-triple-threat':'TRIPLE_THREAT',
 'steam-brawler':'BRAWLER',
 'steam-overkill':'OVERKILL',
 'steam-master-marksman':'MASTER_MARKSMAN',
 'steam-what-was-that':'WHAT_WAS_THAT',
 'steam-even-odds':'EVEN_ODDS',
 'steam-globetrotter':'GLOBETROTTER',
 'steam-pest-control':'PEST_CONTROL',
 'steam-lets-cook':'LETS_COOK',
 'steam-bombardier':'BOMBARDIER',
 'steam-bookworm':'BOOKWORM',
 'steam-armed-and-dangerous':'ARMED_AND_DANGEROUS',
 'steam-brawl-master':'BRAWL_MASTER',
 'steam-fast-and-furious':'FAST_AND_FURIOUS',
 'steam-munchkin':'MUNCHKIN',
 'steam-fire-in-the-hole':'FIRE_IN_THE_HOLE',
 'steam-fist-of-the-south-star':'FIST_OF_THE_SOUTH_STAR',
 'steam-geralt-and-friends':'GERALT_AND_FRIENDS',
 'steam-all-in':'ALL_IN',
 'steam-fiend-or-foe':'FIEND_OR_FOE',
 'steam-ep1-1':'EP1_1',
 'steam-ep1-4':'EP1_4',
 'steam-ep1-5':'EP1_5',
 'steam-ep1-6':'EP1_6',
 'steam-ep1-7':'EP1_7',
 'steam-ep1-8':'EP1_8',
 'steam-ep1-9':'EP1_9',
 'steam-ep1-10':'EP1_10',
 'steam-ep1-11':'EP1_11',
 'steam-ep1-12':'EP1_12',
 'steam-ep1-13':'EP1_13',
 'steam-ep2-1':'EP2_1',
 'steam-ep2-4':'EP2_4',
 'steam-ep2-9':'EP2_9',
 'steam-ep2-10':'EP2_10',
 'steam-ep2-11':'EP2_11',
 'steam-ep2-12':'EP2_12',
 'steam-ep2-13':'EP2_13'
};
function findSteam(){
 let registry;
 if(process.platform==='win32'){
  try{
   const output=require('node:child_process').execFileSync('reg.exe',['query','HKCU\\Software\\Valve\\Steam','/v','SteamPath'],{encoding:'utf8',windowsHide:true,stdio:['ignore','pipe','ignore']});
   registry=output.match(/REG_SZ\s+([^\r\n]+)/)?.[1];
  }catch{}
 }
 return [process.env.STEAM_PATH,registry,'C:/Program Files (x86)/Steam','F:/steam'].find(root=>root&&fs.existsSync(path.join(root,'config/loginusers.vdf')));
}
function profiles(text){
 const users=[];
 for(const [,steamId,body] of text.matchAll(/"(765\d{14})"\s*\{((?:[^"}]|"(?:\\.|[^"\\])*")*)\}/g)){
  const id=String(BigInt(steamId)-76561197960265728n);
  const name=body.match(/"PersonaName"\s*"((?:\\.|[^"\\])*)"/i)?.[1]||'Игрок';
  users.push({id,name:name.replace(/\\(["\\])/g,'$1'),recent:/"MostRecent"\s*"1"/i.test(body)});
 }
 return users;
}
function achievements(schema,cache){
 const positions=new Map();
 for(const [group,stat] of Object.entries(schema)){
  for(const [bit,entry] of Object.entries(stat.bits||{}))positions.set(entry.name,[group,Number(bit)]);
 }
 if(!Object.values(schema).length||!Object.keys(schema).some(k=>schema[k].bits&&Number.isInteger(cache[k]?.data)))return {};
 const states={};
 for(const [id,code] of Object.entries(codes)){
  if(!positions.has(code))continue;
  const [group,bit]=positions.get(code);
  // Steam keeps old unlock timestamps even after a reset. Only current flags count.
  const flags=cache[group]===undefined?0:cache[group].data;
  if(!Number.isInteger(flags)||!Number.isInteger(bit)||bit<0||bit>31)continue;
  const done=Boolean(flags&(1<<bit));
  states[id]={done,status:done?'done':'not-done',label:done?'Получено в Steam':'Не получено в Steam',steam:true};
 }
 return states;
}
function createSteam(root=findSteam()){
 let schema,signature;
 return function read(selected){
  const result={accounts:[],active:'',states:{}};
  if(!root)return result;
  try{
   const dir=path.join(root,'appcache/stats');
   const file=id=>path.join(dir,'UserGameStats_'+id+'_292030.bin');
   const users=profiles(fs.readFileSync(path.join(root,'config/loginusers.vdf'),'utf8'));
   result.accounts=users.map(({id,name})=>({id,name}));
   const player=selected?users.find(u=>u.id===selected):
    users.sort((a,b)=>Number(b.recent)-Number(a.recent)).find(u=>fs.existsSync(file(u.id)))||users[0];
   if(!player)return result;
   result.active=player.id;
   const source=path.join(dir,'UserGameStatsSchema_292030.bin'),stamp=fs.statSync(source).mtimeMs;
   if(!schema||signature!==stamp){
    schema=parseVdf(fs.readFileSync(source))[292030].stats;
    signature=stamp;
   }
   result.states=achievements(schema,parseVdf(fs.readFileSync(file(player.id))).cache);
  }catch{ /* Steam may be updating its cache. Retry on the next save check. */ }
  return result;
 };
}
module.exports={findSteam,createSteam,achievements,profiles,parseVdf,codes};
