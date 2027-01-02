'use strict';
const fs=require('fs'),path=require('path'),http=require('http');
const {readSave}=require('./save-reader.cjs');
const {extras}=require('./extras.cjs');
const {powerStates,totals:powerTotals}=require('./power.cjs');
const data=JSON.parse(fs.readFileSync(path.join(__dirname,'../data/checklist-data.json'),'utf8'));
const questMaps=require('../data/quest-maps.json');
const DEFAULT_DIR=path.join(process.env.USERPROFILE||require('os').homedir(),'Documents','The Witcher 3','gamesaves');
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
 // Letting the villagers proceed can leave only unnamed journal entries.
 // The hanging can also happen offscreen, so require evidence of the dialogue.
 if(!entry&&stem==='mq1015lynch'&&
    save.facts?.mq1015_talked_to_ringleader?.reduce((sum,n)=>sum+n,0)>0&&
    save.raw?.includes('quests\\minor_quests\\mq1015_lynch\\lynch_01\\after_hanging\\soldier_hanged')){
  return {status:'done',done:true,label:'Встреча завершена'};
 }
 // Losing a bout can leave the lesson out of the journal even after Rosa's invitation.
 // Wait for the end of Broken Flowers and never override an actual journal entry.
 if(!entry&&stem==='mq3036rosaromance'){
  const seen=key=>save.facts?.[key]?.some(n=>n>0);
  if(seen('q304_rosa_visited')&&seen('q304_completed')&&seen('q304_geralt_lost_sparing')){
   return {status:'missed',done:false,label:'Пропущено',detail:'Игра засчитала поражение в спарринге с Розой. Для уроков нужно выиграть оба поединка.'};
  }
 }
 if(!entry)return {status:'not-started',done:false,label:'Не начато'};
 return ({JS_Success:{status:'done',done:true,label:'Завершено'},JS_Active:{status:'active',done:false,label:'В процессе'},JS_Failed:{status:'failed',done:false,label:'Провалено'},JS_Inactive:{status:'inactive',done:false,label:'Не активно'}})[entry.status]||{...UNKNOWN};
}
// A vendor reward and a card in the collection are different facts.
// Read only the flags in the Gwent catalog, including long REDengine strings.
function gwentState(save,collection,book=data.gwent){
 if(!collection||!book)return null;
 const copies={};
 for(const [id,indices] of Object.entries(book.variants)){
  const count=indices.reduce((n,i)=>n+((i>=1000?collection.leader:collection.main)[i]||0),0);
  if(count>0)copies[id]=count;
 }
 const keys=new Set(['skel_gwint_base_deck_given']);
 for(const [key] of book.pool)keys.add('merchant_card_'+key+'_already_given');
 // Alternative quest scenes can pay out under another name for the same NPC.
 const opponentKeys=new Map();
 for(const row of Object.values(book.areas).flat())if(row.tag){
  const names=[row.tag,...(row.aliases||[])].map(tag=>'merchant_card_'+tag+'_card_already_given');
  opponentKeys.set(row.tag,names);
  for(const name of names)keys.add(name);
 }
 const flags=new Set();
 for(const key of keys)if((save.facts[key]||[]).reduce((a,b)=>a+b,0)>0)flags.add(key);
 // The general fact reader only handles one-byte lengths. 64+ characters
 // are stored as 0xC0 | (len & 63), len >> 6, followed by ASCII.
 const b=save.raw;
 if(b)for(let p=b.indexOf('merchant_card_');p>=0;p=b.indexOf('merchant_card_',p+14)){
  if(p<2||(b[p-2]&0xc0)!==0xc0||b[p-1]!==1)continue;
  const len=64+(b[p-2]&63),end=p+len;
  if(end+4>b.length||b.readUInt16LE(end)!==0||b[end+3]!==0)continue;
  const key=b.toString('latin1',p,end),count=b[end+2];
  if(!keys.has(key)||end+4+10*count>b.length)continue;
  let sum=0;for(let i=0;i<count;i++)sum+=b.readInt16LE(end+4+10*i);
  if(sum>0)flags.add(key);
 }
 const players=[],rewards=[];
 for(const [tag,names] of opponentKeys)if(names.some(name=>flags.has(name)))players.push(tag);
 for(const [key] of book.pool)if(flags.has('merchant_card_'+key+'_already_given'))rewards.push(key);
 return {copies,players,rewards,deck:flags.has('skel_gwint_base_deck_given')};
}

// The epilogue has three mutually exclusive resources under a single title.
// Prefer a real outcome over an inactive placeholder in a different branch.
function storyState(save,stems,journal){
 const variants=stems.map(stem=>questState(save,stem,journal));
 for(const kind of ['done','active','failed','unknown','inactive','not-started']){
  const result=variants.find(v=>v.status===kind);
  if(result)return result;
 }
 return {...UNKNOWN};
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
 for(const {id,stems} of data.storyQuests||[])states[id]=storyState(save,stems,journal);
 let collection;
 try{
  collection=cardCollection(save);
  const c=collection,sum=k=>(save.facts[k]||[]).reduce((a,b)=>a+b,0);
  states.scholar={status:sum('q001_card_from_academic_won')>0&&c.main[13]>0?'done':'not-done',done:sum('q001_card_from_academic_won')>0&&c.main[13]>0,label:sum('q001_card_from_academic_won')>0&&c.main[13]>0?'Карта получена':'Победа и карта не подтверждены'};
  const wanted=[[c.main,0,'Чучело'],[c.main,140,'Катапульта'],[c.main,160,'Боец Синих Полосок'],[c.main,130,'Рубайлы из Кринфрида'],[c.leader,1002,'Фольтест «Предводитель Севера»']],missing=wanted.filter(([cards,index])=>!cards[index]).map(x=>x[2]);
  states.cards={status:missing.length?'not-done':'done',done:!missing.length,label:missing.length?'Не хватает: '+missing.join(', '):'Все пять видов карт есть',detail:'Чучело: '+(c.main[0]||0)+' шт. Дополнительные копии не дают нового вида карты.'};
 }catch(error){states.scholar={...UNKNOWN,detail:'Коллекция карт не прочиталась.'};states.cards={...UNKNOWN,detail:'Коллекция карт не прочиталась.'};}
 states.gwent=gwentState(save,collection);
 extras(save,states,collection);
 states.powerByRegion=powerStates(save);
 states.power=states.powerByRegion['white-orchard'];
 return states;
}
function newestFile(dir){
 const files=[];for(const entry of fs.readdirSync(dir,{withFileTypes:true})){if(!entry.isFile()||!entry.name.toLowerCase().endsWith('.sav'))continue;const file=path.join(dir,entry.name);try{const stat=fs.statSync(file);files.push({file,name:entry.name,ctimeMs:stat.ctimeMs,mtimeMs:stat.mtimeMs,size:stat.size});}catch(error){if(error.code!=='ENOENT')throw error;}}
 files.sort((a,b)=>b.mtimeMs-a.mtimeMs||b.name.localeCompare(a.name));if(!files.length)throw Error('В папке пока нет файлов .sav.');return files[0];
}
// Read only the relevant progression flags, not the whole fact database.
const gateNames=new Set((data.questDeadlines||[]).flatMap(rule=>[...(rule.pastFlags||[]),rule.pauseFlag].filter(Boolean)));
function deadlineFlags(save){
 const flags={};
 for(const name of gateNames)if(save.facts?.[name]?.reduce((sum,value)=>sum+value,0)>0)flags[name]=true;
 return flags;
}
// The game can update this file after a death without writing a new .sav.
function readDeathCount(dir,id){
 if(!id)return null;
 try{
  const file=path.join(dir,'..','customUserData.json');
  const profile=JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'')).playthrough;
  if(profile?.playthroughID?.toLowerCase()!==id)return null;
  const count=profile.deathCount;
  return Number.isSafeInteger(count)&&count>=0?count:null;
 }catch{return null;}
}
function createTracker(dir=DEFAULT_DIR,{settleMs=1500,now=()=>Date.now()}={}){
 let lastGood=null,signature='',pending=null;
 return {read(){
  try{
   const latest=newestFile(dir),key=[latest.file,latest.mtimeMs,latest.size,latest.ctimeMs].join('|');
   if(key===signature&&lastGood){
    lastGood={...lastGood,deathCount:readDeathCount(dir,lastGood.playthroughId),checkedAt:new Date(now()).toISOString()};
    return lastGood;
   }
   if(now()-latest.mtimeMs<settleMs)return {connection:'waiting',message:'Новое сохранение ещё записывается. Повторю проверку автоматически.',latest:{name:latest.name},lastGood};
   const save=readSave(latest.file),after=fs.statSync(latest.file),selected=newestFile(dir);
   if(after.ctimeMs!==latest.ctimeMs||selected.ctimeMs!==latest.ctimeMs||after.size!==latest.size||after.mtimeMs!==latest.mtimeMs||selected.file!==latest.file||selected.mtimeMs!==latest.mtimeMs||selected.size!==latest.size)return {connection:'waiting',message:'Сохранение изменилось во время чтения. Повторю проверку автоматически.',lastGood};
   const states=analyze(save);lastGood={deadlineFlags:deadlineFlags(save),connection:'ok',region:save.region,markers:mapCounts(save),save:{name:latest.name,time:new Date(latest.mtimeMs).toISOString(),size:latest.size},states,revision:key,checkedAt:new Date(now()).toISOString(),
    playthroughId:save.playthroughId,deathCount:readDeathCount(dir,save.playthroughId)};
   signature=key;pending=null;return lastGood;
  }catch(error){pending=error.message;return {connection:'error',message:'Последнее сохранение пока не удалось прочитать. Повторю проверку автоматически.',detail:pending,lastGood};}
 }};
}
const routes=new Map([
 ['/', ['../public/index.html','text/html; charset=utf-8']],
]);
const mime={'.wasm':'application/wasm','.woff2':'font/woff2','.png':'image/png','.webp':'image/webp','.woff':'font/woff','.ttf':'font/ttf',
 '.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8'};
for(const folder of ['images','atlas','fonts','scripts','styles']){
 const directory=path.join(__dirname,'../public',folder);
 for(const file of fs.readdirSync(directory,{withFileTypes:true})){
  const type=mime[path.extname(file.name)];
  if(file.isFile() && type)routes.set('/'+folder+'/'+file.name,['../public/'+folder+'/'+file.name,type]);
 }
}
function createServer({dir=DEFAULT_DIR,port=PORT,update,readSteam=require('./steam.cjs').createSteam()}={}){
 const audio=require('./recap-windows.cjs').desktopAudio();
 const playtime=require('./playtime.cjs').createPlaytime();
 const instance=process.pid+'-'+Date.now();
 const tracker=createTracker(dir),allowedHosts=new Set(['127.0.0.1:'+port,'localhost:'+port]);
 const server=http.createServer((req,res)=>{
  const reply=(status,type,body)=>{res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"});res.end(body);};
  if(!allowedHosts.has(req.headers.host))return reply(403,'text/plain; charset=utf-8','Forbidden host');
  const url=new URL(req.url,'http://127.0.0.1:'+port);
  if(url.pathname==='/api/playtime'){
   if(req.method!=='POST'||req.headers.origin!=='http://'+req.headers.host||
      req.headers['x-checklist-action']!=='playtime')return reply(403,'text/plain','Forbidden request');
   req.resume();
   const result=playtime.poll(url.searchParams);
   return reply(result?200:400,'application/json',JSON.stringify(result));
  }
  if(url.pathname==='/api/shutdown'){
   if(req.method!=='POST')return reply(405,'text/plain; charset=utf-8','POST required');
   if(req.headers['x-checklist-action']!=='shutdown'||(req.headers.origin&&req.headers.origin!=='http://'+req.headers.host))return reply(403,'text/plain; charset=utf-8','Forbidden request');
   req.resume();
   res.once('finish',()=>{server.close();server.closeIdleConnections();});
   return reply(200,'application/json; charset=utf-8',JSON.stringify({stopped:true}));
  }
  if(url.pathname==='/api/recap/sound'){
   if(req.method!=='POST'||req.headers.origin!=='http://'+req.headers.host||
      req.headers['x-checklist-action']!=='recap')return reply(403,'text/plain','Forbidden request');
   req.resume();
   if(audio.start(req.headers['x-recap-ticket'],res))return;
   return reply(410,'text/plain','Playback expired');
  }
  if(req.method!=='GET')return reply(405,'text/plain; charset=utf-8','Read-only service');
  if(url.pathname==='/api/recap'){
   if(req.headers['x-checklist-action']!=='recap'||(req.headers.origin&&req.headers.origin!=='http://'+req.headers.host))return reply(403,'text/plain','Forbidden request');
   let clip;
   try{clip=require('./recap.cjs').readRecap();}catch{ /* The local game is optional. */ }
   if(clip&&process.platform==='win32'&&req.headers['x-recap-windows']==='1'){
    res.setHeader('X-Recap-Ticket',audio.prepare(clip.wave));
   }
   return reply(clip?200:204,'application/octet-stream',clip?.clip);
  }
  if(url.pathname==='/api/checklist')return reply(200,'application/json; charset=utf-8',JSON.stringify({...data,powerTotals,questMaps,instance}));
  if(url.pathname==='/api/health')return reply(200,'application/json',JSON.stringify({app:'witcher3-checklist',version:9,pid:process.pid,instance,update}));
  if(url.pathname==='/api/state')return reply(200,'application/json; charset=utf-8',JSON.stringify({...tracker.read(),markerTotals,steam:readSteam(url.searchParams.get('steam'))}));
  const route=routes.get(url.pathname);if(!route)return reply(404,'text/plain; charset=utf-8','Not found');
  try{reply(200,route[1],fs.readFileSync(path.join(__dirname,route[0])));}catch(error){reply(500,'text/plain; charset=utf-8','Не удалось открыть файл интерфейса.');}
 });
 server.once('close',()=>playtime.close());
 return server;
}
// Load a fresh server and data before retiring the old listener. Keep the PID
// recorded by start.ps1, and never restart a server closed by the user.
function start(){
 const update={status:'checking'};
 const server=createServer({update});
 server.on('error',error=>{console.error(error.message);process.exitCode=1;});
 server.listen(PORT,'127.0.0.1',()=>{
  console.log('Чек-лист: http://127.0.0.1:'+PORT);
  require('./updates.cjs').watch(server,update,()=>{
   for(const file of Object.keys(require.cache)){
    if(file.startsWith(__dirname+path.sep)||file.startsWith(path.resolve(__dirname,'../data')+path.sep))delete require.cache[file];
   }
   const next=require('./server.cjs');
   if(typeof next.start!=='function')throw Error('Restart required');
   server.close(()=>next.start());
   server.closeIdleConnections();
  });
 });
}
if(require.main===module)start();
module.exports={start,deadlineFlags,storyState,gwentState,mapCounts,analyze,questState,cardCollection,newestFile,createTracker,createServer};
