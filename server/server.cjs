'use strict';
const fs=require('fs'),path=require('path'),http=require('http');
const {readSave}=require('./save-reader.cjs');
const {extras}=require('./extras.cjs');
const {powerStates,totals:powerTotals}=require('./power.cjs');
const data=JSON.parse(fs.readFileSync(path.join(__dirname,'../data/checklist-data.json'),'utf8'));
const DEFAULT_DIR=path.join(process.env.USERPROFILE||'C:/Users/Flinge','Documents','The Witcher 3','gamesaves');
const PORT=17643;
const UNKNOWN={status:'unknown',done:null,label:'Не проверено автоматически'};

// Entity tags from the installed game's hub_pins/*.w2em, split by GetJournalAreaByPosition.
const catalog=require('../data/map-tags.json');
// Group alternate versions of one pin. Keep nearby nests and places of power separate.
function mapLocations(tags){
 const groups=new Map();
 for(const tag of new Set(tags)){
  if(/^(th\d+_|q104_rat_nest|mq2006_chest|lw_lynx_set_mp$|MISSING_NAME_)/.test(tag))continue;
  const key=tag.replace(/_mp_(post|bugfix)$/,'_mp')
   .replace(/^(poi_bar_a_12_mp|poi_gor_d_07_mp)_b$/,'$1');
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(tag);
 }
 return [...groups.values()];
}
const locations=Object.fromEntries(Object.entries({...catalog,island:[],wyzima:[],
 shared:[...catalog.velen,...catalog.novigrad]}).map(([id,tags])=>[id,mapLocations(tags)]));
const markerTotals=Object.fromEntries(Object.entries(locations).map(([id,points])=>[id,points.length]));
function mapCounts({names,raw}){
 const id=name=>names.indexOf(name)+1;
 function readTags(key){
  const index=id(key);
  const size=id('Size'),uint=id('Uint32');
  if(!index||!size||!uint)return null;
  const start=raw.indexOf(Buffer.from([66,83,index&255,index>>8,86,76,size&255,size>>8,uint&255,uint>>8]));
  const field=(p,name,type)=>raw.toString('latin1',p,p+2)==='VL'&&raw.readUInt16LE(p+2)===id(name)&&raw.readUInt16LE(p+4)===id(type);
  if(start<0||start+14>raw.length)return null;
  const count=raw.readUInt32LE(start+10),tags=new Set();
  if(count>100000||start+14+8*count>raw.length)return null;
  for(let i=0;i<count;i++){
   const p=start+14+8*i;
   if(!field(p,'MapPinTag','CName'))return null;
   const tag=names[raw.readUInt16LE(p+6)-1];
   if(!tag)return null;
   tags.add(tag);
  }
  return tags;
 }
 const found=readTags('DiscoveredMapPinTags'),disabled=readTags('DisabledMapPinTags');
 if(!found||!disabled)return null;
 const counts={};
 for(const [region,points] of Object.entries(locations)){
  // A quest can disable an unseen variant. Require both flags on the same pin.
  const cleared=points.filter(tags=>tags.some(t=>found.has(t)&&disabled.has(t))).length;
  counts[region]={cleared,total:points.length};
 }
 return counts;
}

function cardCollection(save){
 const raw=save.raw,names=save.names,ix={};names.forEach((s,i)=>ix[s]=i+1);
 const marker=s=>{if(!ix[s])throw Error('Missing '+s);const b=Buffer.alloc(4);b.write('BS');b.writeUInt16LE(ix[s],2);return b;};
 const result={};
 for(const [kind,sizeName,cardName] of [['main','SBCollectionCardSize','SBCollectionCard'],['leader','SBLeaderCollectionCardSize','SBLeaderCollectionCard']]){
  let p=raw.indexOf(marker(sizeName));if(p<0)throw Error('Card collection missing');p+=4;
  if(raw.toString('latin1',p,p+2)!=='VL'||names[raw.readUInt16LE(p+2)-1]!=='Size'||names[raw.readUInt16LE(p+4)-1]!=='Uint32')throw Error('Card collection format changed');
  const n=raw.readUInt32LE(p+6);p+=10;if(n>5000)throw Error('Invalid card count');
  const cards={};for(let k=0;k<n;k++){
   if(!raw.subarray(p,p+4).equals(marker(cardName)))throw Error('Invalid card record');p+=4;const v={};
   for(const expected of ['cardIndex','numCopies']){if(raw.toString('latin1',p,p+2)!=='VL'||names[raw.readUInt16LE(p+2)-1]!==expected||names[raw.readUInt16LE(p+4)-1]!=='Int32')throw Error('Invalid card field');v[expected]=raw.readInt32LE(p+6);p+=10;}
   if(v.numCopies>0)cards[v.cardIndex]=v.numCopies;
  }result[kind]=cards;
 }return result;
}
function questState(save,stem,journal){
 const resource=(stem.startsWith('dlc\\')?stem:'gameplay\\journal\\quests\\'+stem)+'.journal';
 const entry=journal?journal.get(resource):save.journal.find(x=>x.resource?.toLowerCase()===resource);
 if(!entry)return {status:'not-started',done:false,label:'Не начато'};
 return ({JS_Success:{status:'done',done:true,label:'Завершено'},JS_Active:{status:'active',done:false,label:'В процессе'},JS_Failed:{status:'failed',done:false,label:'Провалено'},JS_Inactive:{status:'inactive',done:false,label:'Не активно'}})[entry.status]||{...UNKNOWN};
}
function analyze(save){
 const journal=new Map();
 for(const entry of save.journal){
  const key=entry.resource?.toLowerCase();
  if(key&&!journal.has(key))journal.set(key,entry);
 }
 const states={};
 for(const group of data.groups)for(const [id,,,,,stem] of group.items){
  states[id]=stem?questState(save,stem,journal):{...UNKNOWN};
 }
 let collection;
 try{
  collection=cardCollection(save);
  const c=collection,sum=k=>(save.facts[k]||[]).reduce((a,b)=>a+b,0);
  states.scholar={status:sum('q001_card_from_academic_won')>0&&c.main[13]>0?'done':'not-done',done:sum('q001_card_from_academic_won')>0&&c.main[13]>0,label:sum('q001_card_from_academic_won')>0&&c.main[13]>0?'Карта получена':'Победа и карта не подтверждены'};
  const wanted=[[c.main,0,'Чучело'],[c.main,140,'Катапульта'],[c.main,160,'Боец Синих Полосок'],[c.main,130,'Рубайлы из Кринфрида'],[c.leader,1002,'Фольтест «Предводитель Севера»']],missing=wanted.filter(([cards,index])=>!cards[index]).map(x=>x[2]);
  states.cards={status:missing.length?'not-done':'done',done:!missing.length,label:missing.length?'Не хватает: '+missing.join(', '):'Все пять видов карт есть',detail:'Чучело: '+(c.main[0]||0)+' шт. Дополнительные копии не дают нового вида карты.'};
 }catch(error){states.scholar={...UNKNOWN,detail:'Коллекция карт не прочиталась.'};states.cards={...UNKNOWN,detail:'Коллекция карт не прочиталась.'};}
 extras(save,states,collection);
 states.powerByRegion=powerStates(save);
 states.power=states.powerByRegion['white-orchard'];
 return states;
}
function newestFile(dir){
 const files=[];for(const entry of fs.readdirSync(dir,{withFileTypes:true})){if(!entry.isFile()||!entry.name.toLowerCase().endsWith('.sav'))continue;const file=path.join(dir,entry.name);try{const stat=fs.statSync(file);files.push({file,name:entry.name,ctimeMs:stat.ctimeMs,mtimeMs:stat.mtimeMs,size:stat.size});}catch(error){if(error.code!=='ENOENT')throw error;}}
 files.sort((a,b)=>b.mtimeMs-a.mtimeMs||b.name.localeCompare(a.name));if(!files.length)throw Error('В папке пока нет файлов .sav.');return files[0];
}
function createTracker(dir=DEFAULT_DIR,{settleMs=1500,now=()=>Date.now()}={}){
 let lastGood=null,signature='',pending=null;
 return {read(){
  try{
   const latest=newestFile(dir),key=[latest.file,latest.mtimeMs,latest.size,latest.ctimeMs].join('|');
   if(key===signature&&lastGood)return {...lastGood,connection:'ok',checkedAt:new Date(now()).toISOString()};
   if(now()-latest.mtimeMs<settleMs)return {connection:'waiting',message:'Новое сохранение ещё записывается. Повторю проверку автоматически.',latest:{name:latest.name},lastGood};
   const save=readSave(latest.file),after=fs.statSync(latest.file),selected=newestFile(dir);
   if(after.ctimeMs!==latest.ctimeMs||selected.ctimeMs!==latest.ctimeMs||after.size!==latest.size||after.mtimeMs!==latest.mtimeMs||selected.file!==latest.file||selected.mtimeMs!==latest.mtimeMs||selected.size!==latest.size)return {connection:'waiting',message:'Сохранение изменилось во время чтения. Повторю проверку автоматически.',lastGood};
   const states=analyze(save);lastGood={connection:'ok',region:save.region,markers:mapCounts(save),save:{name:latest.name,time:new Date(latest.mtimeMs).toISOString(),size:latest.size},states,revision:key,checkedAt:new Date(now()).toISOString()};signature=key;pending=null;return lastGood;
  }catch(error){pending=error.message;return {connection:'error',message:'Последнее сохранение пока не удалось прочитать. Повторю проверку автоматически.',detail:pending,lastGood};}
 }};
}
const routes=new Map([
 ['/', ['../public/index.html','text/html; charset=utf-8']],
]);
const mime={'.png':'image/png','.webp':'image/webp','.woff':'font/woff','.ttf':'font/ttf',
 '.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8'};
for(const folder of ['images','fonts','scripts','styles']){
 const directory=path.join(__dirname,'../public',folder);
 for(const file of fs.readdirSync(directory,{withFileTypes:true})){
  const type=mime[path.extname(file.name)];
  if(file.isFile() && type)routes.set('/'+folder+'/'+file.name,['../public/'+folder+'/'+file.name,type]);
 }
}
function createServer({dir=DEFAULT_DIR,port=PORT,readSteam=require('./steam.cjs').createSteam()}={}){
 const tracker=createTracker(dir),allowedHosts=new Set(['127.0.0.1:'+port,'localhost:'+port]);
 return http.createServer((req,res)=>{
  const reply=(status,type,body)=>{res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"});res.end(body);};
  if(!allowedHosts.has(req.headers.host))return reply(403,'text/plain; charset=utf-8','Forbidden host');
  if(req.method!=='GET')return reply(405,'text/plain; charset=utf-8','Read-only service');
  const url=new URL(req.url,'http://127.0.0.1:'+port);
  if(url.pathname==='/api/checklist')return reply(200,'application/json; charset=utf-8',JSON.stringify({...data,powerTotals}));
  if(url.pathname==='/api/health')return reply(200,'application/json',JSON.stringify({app:'witcher3-checklist',version:7,pid:process.pid}));
  if(url.pathname==='/api/state')return reply(200,'application/json; charset=utf-8',JSON.stringify({...tracker.read(),markerTotals,steam:readSteam(url.searchParams.get('steam'))}));
  const route=routes.get(url.pathname);if(!route)return reply(404,'text/plain; charset=utf-8','Not found');
  try{reply(200,route[1],fs.readFileSync(path.join(__dirname,route[0])));}catch(error){reply(500,'text/plain; charset=utf-8','Не удалось открыть файл интерфейса.');}
 });
}
if(require.main===module){const server=createServer();server.on('error',error=>{console.error(error.message);process.exitCode=1;});server.listen(PORT,'127.0.0.1',()=>console.log('Чек-лист: http://127.0.0.1:'+PORT));}
module.exports={mapCounts,analyze,questState,cardCollection,newestFile,createTracker,createServer};
