'use strict';
const home='white-orchard';
let current=home, catalog=[], sections=[];
function storageKey(region=current){return 'witcher3-checklist-'+region+'-live-v1';}
let markerTotals={},powerTotals={},progressRules={};
let questHints={};
let achievementGuides={};
let gwentBook=null;
const openHints=new Set();
let chainModel=null,chainViews={},chainManualCache=new Map();
try{const saved=JSON.parse(localStorage.getItem('witcher3-chain-views-v1'));if(saved&&typeof saved==='object'&&!Array.isArray(saved))chainViews=Object.fromEntries(Object.entries(saved).filter(([,value])=>typeof value==='boolean'));}catch{}
let steamStates={},steamChoice='',steamKey='',steamOptions='';
try{steamChoice=localStorage.getItem('witcher3-steam')||'';}catch{}
function updateSteam(info){
 const {accounts=[],active='',states={}}=info||{};
 const key=JSON.stringify([active,states]);
 const changed=steamKey!==key;
 steamKey=key;
 steamStates=states;
 const options=JSON.stringify([accounts,active,steamChoice,Object.keys(states).length]);
 if(options!==steamOptions){
  steamOptions=options;
  const select=$('steam'),player=accounts.find(a=>a.id===active);
  const suffix=Object.keys(states).length?'':' · нет данных';
  const auto=!steamChoice&&player?' · '+player.name:'';
  select.replaceChildren(new Option('Автоматически'+auto+(!steamChoice?suffix:''),''));
  for(const {id,name} of accounts)select.add(new Option(name+' (#'+id+')'+(id===steamChoice?suffix:''),id));
  if(steamChoice&&!player)select.add(new Option('Аккаунт недоступен',steamChoice));
  select.value=steamChoice;
 }
 return changed;
}
function itemStatus(id,region=current){
 if(steamStates[id])return steamStates[id];
 if(id.startsWith('gwent-'))return Gwent.opponent(live?.states.gwent,id.slice(6));
 if(id==='power')return live?.states.powerByRegion?.[region]??(region===home?live?.states.power:null);
 return live?.states[id];
}
function showMarkers(){
 const stats=live?.markers?.[current];
 const total=stats?.total??markerTotals[current];
 $('marker-count').textContent=(stats?.cleared??'—')+' из '+(total??'—');
}
function switchRegion(id){
 const followOutcomes=groups[selected]?.title===outcomeTitle;
 const followStory=groups[selected]?.title===storyTitle;
 resetStory();
 const followGwent=groups[selected]?.title==='Гвинт';
 const followTrade=groups[selected]?.title===Merchants.title;
 const followMap=groups[selected]?.title===WorldMap.title;
 current=id;
 sections=catalog.filter(group=>group.region===id);
 if(!sections.some(group=>group.title==='Достижения'))sections=[...sections,{region:id,title:'Достижения',items:[]}];
 selected=id===home?Math.max(0,sections.findIndex(group=>group.title==='Дополнительные задания')):0;
 if(followGwent&&sections.some(g=>g.title==='Гвинт'))selected=sections.findIndex(g=>g.title==='Гвинт');
 if(storyQuests.length){
  sections.unshift({title:storyTitle,region:id,items:[]});
  selected=followStory?0:selected+1;
 }
 const outcomeIndex=sections.filter(g=>[storyTitle,'Дополнительные задания','Ведьмачьи заказы'].includes(g.title)).length;
 sections.splice(outcomeIndex,0,{title:outcomeTitle,region:id,items:[]});
 if(followOutcomes)selected=outcomeIndex;
 else if(selected>=outcomeIndex)selected++;
 if(followTrade)selected=sections.length;
 if(followMap)selected=sections.length+1;
 items=sections.flatMap(group=>group.items);
 $('markers').hidden=id==='hearts';
 $('categories').replaceChildren();
 setupJournal();
 $('region-name').textContent=regions[id];
 for(const button of $('regions').children)button.setAttribute('aria-current',String(button.dataset.region===id));
 $('crest').src='/images/'+(['shared','island','spiral','hearts'].includes(id)?'any':id)+'.png';
 document.title=regions[id]+' · журнал';
 state=sanitize({manual:{}});
 try{
  const saved=localStorage.getItem(storageKey());
  if(saved)state=sanitize(JSON.parse(saved));
  localStorage.setItem('witcher3-selected-region',id);
 }catch(error){$('storage').textContent='Не удалось загрузить или сохранить настройки локации.';}
 loadNotes();
 showMarkers();
 render();
 $('pages').scrollTop=0;
}
let groups=[],items=[],state={manual:{},notes:''},live=null,hide=false,lastRevision='',busy=false;
let journalTarget=null;
let serverStopped=false,shuttingDown=false,stopAutoRefresh=()=>{};
const $=id=>document.getElementById(id);
function setupTheme(){
 const key='witcher3-journal-theme',root=document.documentElement,button=$('theme-toggle');
 const slider=$('brightness'),reset=$('brightness-reset');
 const brightnessKey=()=>key+'-brightness-'+root.dataset.theme;
 function preview(){
  const level=slider.valueAsNumber;
  root.style.setProperty('--journal-filter',level===100?'none':'brightness('+level+'%)');
  slider.style.setProperty('--fill',100*(level-slider.min)/(slider.max-slider.min)+'%');
  slider.setAttribute('aria-valuetext',level+'%');
  $('brightness-value').value=level+'%';
  reset.disabled=level===100;
 }
 function restoreBrightness(value){
  const level=Number(value);
  slider.value=Number.isInteger(level)&&level>=slider.min&&level<=slider.max?level:100;
  preview();
 }
 function saveBrightness(){
  try{localStorage.setItem(brightnessKey(),slider.value);}catch{}
 }
 slider.oninput=preview;
 slider.onchange=saveBrightness;
 reset.onclick=()=>{
  slider.focus({preventScroll:true});
  restoreBrightness(100);
  saveBrightness();
 };
 function apply(value){
  const dark=value!=='light';
  root.dataset.theme=dark?'dark':'light';
  button.querySelector('span').textContent=dark?'Светлая тема':'Тёмная тема';
  $('brightness-label').textContent=dark?'Яркость тёмной темы':'Яркость светлой темы';
  let saved;
  try{saved=localStorage.getItem(brightnessKey());}catch{}
  restoreBrightness(saved);
 }
 try{apply(localStorage.getItem(key));}catch{apply('dark');}
 button.onclick=()=>{
  apply(root.dataset.theme==='dark'?'light':'dark');
  try{localStorage.setItem(key,root.dataset.theme);}catch{}
 };
 window.addEventListener('storage',event=>{
  if(event.key===key||event.key===null)apply(event.newValue);
  else if(event.key===brightnessKey())restoreBrightness(event.newValue);
 });
}
setupTheme();
const locations={well:'Доска объявлений и Одолан в Белом Саду.',dirty:'Поиски сокровищ при исследовании карты.',gold:'Поиски сокровищ при исследовании карты.',temeria:'Поиски сокровищ при исследовании карты.',viper:'Найти оба чертежа мечей.'};
function sanitize(value,itemsForRegion=items){
 if(!value||typeof value!=='object')throw Error('Это не файл отметок.');
 const manual={};
 if(value.manual&&typeof value.manual==='object'&&!Array.isArray(value.manual)){
  // Keep older manual marks for global achievements without counting them locally.
  const globalItems=catalog.find(group=>group.region===null)?.items??[];
  for(const [id] of [...itemsForRegion,...globalItems])if(typeof value.manual[id]==='boolean')manual[id]=value.manual[id];
  if(typeof gwentBook!=='undefined'&&gwentBook)for(const row of Object.values(gwentBook.areas).flat()){
   const id='gwent-'+row.tag;if(row.kind==='random'&&typeof value.manual[id]==='boolean')manual[id]=value.manual[id];
  }
 }else if(value.checked&&typeof value.checked==='object'&&!Array.isArray(value.checked)){
  // Old static page: only differences from its initial snapshot are manual edits.
  for(const item of itemsForRegion)if(typeof value.checked[item[0]]==='boolean'&&value.checked[item[0]]!==(item[0]==='skull'||item[3]))manual[item[0]]=value.checked[item[0]];
 }else throw Error('В файле нет отметок чек-листа.');
 return {manual,notes:typeof value.notes==='string'?value.notes:'',formattedNotes:typeof value.formattedNotes==='string'?value.formattedNotes:null};
}
function importMarks(data){
 const region=data?.region??home;
 if(region!==current)throw Error('Сначала выбери локацию «'+(regions[region]||region)+'».');
 state=sanitize(data);
 save();
}
function save(){try{localStorage.setItem(storageKey(),JSON.stringify(state));}catch(error){$('settings').showModal();$('storage').textContent='Браузер не сохраняет ручные отметки. Используй «Скачать отметки», чтобы не потерять их.';}}
function hasManual(id,manual=state.manual){return !steamStates[id]&&Object.hasOwn(manual,id);}
function checkedInRegion([id],region,manual){return hasManual(id,manual)?manual[id]:(itemStatus(id,region)?.done??false);}
function isChecked(item){return checkedInRegion(item,current,state.manual);}
function isDeferred(item,region=current,manual=state.manual){
 const rule=progressRules[item[0]],status=itemStatus(item[0],region);
 return Boolean(rule?.countWhenStarted&&!checkedInRegion(item,region,manual)&&!['active','done','failed'].includes(status?.status));
}
function progressFor(entries,region=current,manual=state.manual){
 const counted=entries.filter(item=>!isDeferred(item,region,manual)&&(!storyAchievements.has(item[0])||checkedInRegion(item,region,manual)));
 const done=counted.filter(item=>checkedInRegion(item,region,manual)).length,total=counted.length;
 // Only completed checklists show 100%, even with hundreds of entries.
 return {done,total,percent:total?Math.floor(done*100/total):null,excluded:entries.length-total};
}
function regionComplete(region){
 const stats=live?.markers?.[region];
 const total=stats?.total??markerTotals[region];
 if(region!=='hearts'&&total>0&&stats?.cleared!==total)return false;
 const entries=catalog.filter(group=>group.region===region).flatMap(group=>group.items);
 let manual=state.manual;
 if(region!==current){
  try{
   const saved=localStorage.getItem(storageKey(region));
   manual=saved?sanitize(JSON.parse(saved),entries).manual:{};
  }catch{return false;}
 }
 const {done,total:count}=progressFor(entries,region,manual);
 return count>0&&done===count;
}
function updateRegionChecks(){
 for(const button of $('regions').children){
  button.querySelector('.region-check').hidden=!regionComplete(button.dataset.region);
 }
}
function restoreFocus(id){const input=document.querySelector('[data-id="'+id+'"]');if(input){for(let details=input.closest('details');details;details=details.parentElement.closest('details'))details.open=true;input.focus();}else $('filter').focus();}
let selected=0;
const storyTitle='Сюжетные задания';
const outcomeTitle='Пропуски и провалы';
let storyQuests=[],storyGlobal=false,storyReveal=false;

function resetStory(){
 storyGlobal=false;
 storyReveal=false;
}

// Keep unseen titles out of the DOM and accessibility tree until requested.
function storyList(allRegions,reveal,hideDone){
 const result={active:[],failed:[],done:[],future:[],unknown:[],opened:0,completed:0,unseen:0};
 for(const entry of storyQuests){
  if(!allRegions&&entry.region!==current)continue;
  const status=live?.states?.[entry.id]?.status;
  if(status==='active'||status==='failed'||status==='done'){
   result.opened++;
   if(status==='done')result.completed++;
   if(status!=='done'||!hideDone)result[status].push(entry);
  }else{
   result.unseen++;
   if(reveal)result[status==='not-started'||status==='inactive'?'future':'unknown'].push(entry);
  }
 }
 return result;
}
function journalNode(tag,cls,text){
 const node=document.createElement(tag);
 node.className=cls;
 if(text!==undefined)node.textContent=text;
 return node;
}
function regionTabs(prefix,label,global,onChange){
 const scope=journalNode('div','gw-switch story-switch');
 scope.setAttribute('role','group');
 scope.setAttribute('aria-label',label);
 for(const [all,title] of [[false,regions[current]],[true,'Все регионы']]){
  const btn=journalNode('button','',title);
  btn.id=prefix+(all?'-global':'-local');
  btn.setAttribute('aria-pressed',String(global===all));
  btn.setAttribute('aria-controls',prefix+'-list');
  btn.onclick=()=>{
   if(global===all)return;
   onChange(all);
   redrawJournal(btn.id);
  };
  scope.append(btn);
 }
 return scope;
}
function redrawJournal(key){
 const top=$('pages').scrollTop;
 render();
 $('pages').scrollTop=top;
 $(key)?.focus({preventScroll:true});
}
function renderStory(section){
 const view=storyList(storyGlobal,storyReveal,hide);
 const make=journalNode;
 const panel=make('div','story');
 const list=make('div','story-list');
 list.id='story-list';
 panel.append(regionTabs('story','Регионы сюжета',storyGlobal,all=>{storyGlobal=all;storyReveal=false;}));
 const info=make('div','story-info');
 const text=make('div','story-status');
 text.setAttribute('role','status');
 text.append(make('strong','',!live?'Нет данных сохранения':view.opened?
  'Открыто '+view.opened+' · Завершено '+view.completed:'Пока нет открытых заданий'));
 text.append(make('p','','Сюжет не влияет на процент региона.'));
 info.append(text);
 if(view.unseen){
  const btn=make('button','story-reveal',storyReveal?'Скрыть неоткрытые':live?'Показать неоткрытые':'Показать весь список');
  btn.id='story-reveal';
  btn.setAttribute('aria-expanded',String(storyReveal));
  btn.setAttribute('aria-controls',list.id);
  if(!storyReveal)btn.append(make('span','','Возможны спойлеры'));
  btn.onclick=()=>{storyReveal=!storyReveal;redrawJournal(btn.id);};
  info.append(btn);
 }
 panel.append(info);
 if(!live&&!storyReveal)list.append(make('p','story-note','Нажми «Обновить», чтобы проверить последнее сохранение.'));
 if(live&&hide&&view.opened&&view.completed===view.opened)list.append(make('p','story-note','Все открытые задания завершены. Нажми «Показать завершённые», чтобы увидеть их.'));
 if(live&&!storyGlobal&&!view.opened&&!storyReveal)list.append(make('p','story-note','Во вкладке «Все регионы» можно посмотреть, какие задания открыты в других локациях.'));
 const labels={active:'В процессе',done:'Завершено',failed:'Провалено',future:'Не открыты',unknown:'Статус неизвестен'};
 for(const [key,label] of Object.entries(labels)){
  const rows=view[key];
  if(!rows.length)continue;
  const block=make('div','story-group story-'+key);
  const heading=make('h3','',label);
  heading.append(make('span','',String(rows.length)));
  block.append(heading);
  if(key==='future')block.append(make('p','story-note','Часть заданий зависит от твоих решений. За одно прохождение доступны не все.'));
  const ul=make('ul','');
  for(const row of rows){
   const li=make('li','');
   li.id='entry-'+row.id;li.tabIndex=-1;
   const mark=make('span','story-mark',({done:'✓',failed:'×',active:'◆',future:'◇',unknown:'?'})[key]);
   mark.setAttribute('aria-hidden','true');
   li.append(mark,make('span','story-name',row.title));
   if(storyGlobal)li.append(make('span','story-area',regions[row.region]));
   ul.append(li);
  }
  block.append(ul);list.append(block);
 }
 panel.append(list);section.append(panel);
}


// A deadline is a warning, not proof of failure. Only the save can confirm an outcome.
function questOutcomes(groups,story,states,risks){
 const results=[];
 if(!states)return results;
 function add(id,title,region,section){
  const state=states[id],risk=risks.get(id);
  if(!state)return;
  if(state.status==='failed'||state.status==='missed'){
   results.push({id,title,region,section,kind:state.status,detail:state.detail});
  }else if(risk?.late&&['not-started','inactive'].includes(state.status)){
   results.push({id,title,region,section,kind:'uncertain',detail:risk.text});
  }
 }
 for(const group of groups)for(const [id,title,,,,stem] of group.items){
  if(stem&&group.region)add(id,title,group.region,group.title);
 }
 for(const q of story)add(q.id,q.title,q.region,storyTitle);
 return results;
}
function renderOutcomes(section,entries){
 const make=journalNode,panel=make('div','story outcomes'),list=make('div','story-list');
 list.id='outcomes-list';
 panel.append(regionTabs('outcomes','Регионы заданий',storyGlobal,all=>{storyGlobal=all;}));
 if(!live)list.append(make('p','story-note','Нет данных сохранения. Нажми «Обновить».'));
 else if(!entries.length)list.append(make('p','story-note','В сохранении не обнаружено пропусков или провалов.'));
 for(const [kind,label,mark] of [['failed','Провалено','×'],['missed','Пропущено','×'],['uncertain','Под вопросом','?']]){
  const rows=entries.filter(row=>row.kind===kind);
  if(!rows.length)continue;
  const block=make('div','story-group '+(kind==='uncertain'?'story-active':'story-failed'));
  const heading=make('h3','',label);
  heading.append(make('span','',String(rows.length)));
  block.append(heading);
  if(kind==='uncertain')block.append(make('p','story-note','Срок мог пройти. В журнале игры нет отметки о провале.'));
  for(const entry of rows){
   const button=make('button','outcome-link'),copy=make('span','story-name');
   const icon=make('span','story-mark',mark);
   icon.setAttribute('aria-hidden','true');
   copy.append(make('span','chain-origin',(storyGlobal?regions[entry.region]+' · ':'')+entry.section),make('strong','',entry.title));
   if(entry.detail)copy.append(make('span','story-note',entry.detail));
   button.type='button';
   button.append(icon,copy);
   appendChevron(button);
   button.onclick=()=>openWorldEntry({...entry,done:checkedForChain(entry.id)});
   block.append(button);
  }
  list.append(block);
 }
 panel.append(list);section.append(panel);
}

function setupJournal(){
 const categories={
  [storyTitle]:['story','Задания'],
  [outcomeTitle]:['outcomes','Задания'],
  'Дополнительные задания':['fire','Задания'],
  'Ведьмачьи заказы':['well','Задания'],
  'Охота за сокровищами':['dirty','Исследование'],
  'Чертежи':['viper','Исследование'],
  'Находки':['skull','Исследование'],
  'Гвинт':['scholar','Коллекция'],
  'Достижения':['achievement','Коллекция'],
  [Merchants.title]:['trade','Полезное'],
  [WorldMap.title]:['world','Полезное'],
  'Мои заметки':['notes','Полезное']
 };
 const icons={
  outcomes:'M5 3h14v18l-7-4-7 4zm4 4 6 6m0-6-6 6',
  trade:'M12 3v17m-5 1h10M3 7l9-2 9 2M5 7l-4 8h8L5 7m14 0-4 8h8l-4-8M1 15q4 6 8 0m6 0q4 6 8 0',
  story:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  fire:'M6 3h13a2 2 0 0 1 2 2v2h-4m2-4a2 2 0 0 0-2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2h10v2a2 2 0 0 0 2 2M6 17V3m3 5h5m-5 4h4',
  well:'M8 14 17 3l4-1-1 5L10 16M5 11l8 8m-5-3-5 5m-1-2 3 3',
  dirty:'M3 11V8q0-4 4-4h10q4 0 4 4v12H3v-9h18M7 4v16M17 4v16M11 11v4h2v-4',
  viper:'M3 5h14v16H3zM7 9h6m-6 4h3m-3 4h6M7 5V2h14v15h-4',
  scholar:'M4 7h12v15H4zM8 7l1-5 12 2-2 15-3-1M10 10l3 4-3 4-3-4z',
  skull:'M12 2l2 7 7 3-7 2-2 8-2-8-7-2 7-3zM4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  world:'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3V5zM9 2v17M15 5v17',
  achievement:'M7 3h10v5q0 7-5 7T7 8zM7 5H3q0 7 5 7m9-7h4q0 7-5 7m-4 3v5m-5 1h10',
  notes:'M3 21 17 7M7 17Q5 5 22 2l-2 7-5 2h4q-3 6-12 6Z'
 };
 let previousHeading;
 groups=[...sections,{title:Merchants.title,items:[]},{title:WorldMap.title,items:[]},{title:'Мои заметки',items:[]}].map((section,index)=>{
  const {title}=section;
  const [icon,sectionTitle]=categories[title];
  const button=document.createElement('button');
  const count=document.createElement('small');
  button.append($('category-frame').content.cloneNode(true),title,count);
  button.querySelector('.category-icon path').setAttribute('d',icons[icon]);
  button.onclick=()=>{
   if(selected!==index)resetStory();
   journalTarget=null;
   selected=index;
   render();
   $('pages').scrollTop=0;
  };
  if(sectionTitle!==previousHeading){
   previousHeading=sectionTitle;
   const heading=document.createElement('h3');
   heading.textContent=sectionTitle;
   $('categories').append(heading);
  }
  $('categories').append(button);
  return {...section,button,count};
 });
 $('options').onclick=()=>$('settings').showModal();
}
// Only unavoidable main quest unlocks. Missable achievements stay visible.
const storyAchievements=new Set([
 'extra-5','extra-9','extra-16','extra-25','extra-26','extra-31','extra-33',
 'steam-passed-the-trial','steam-ep1-1','steam-ep1-5','steam-ep2-1'
]);
// Save state controls deadlines. Manual checks can dismiss reminders but never advance a game trigger.
let deadlineRules=[],deadlines=new Map();
function assessDeadlines(rules,save,checked){
 const result=new Map();
 if(!save?.states)return result;
 const status=id=>save.states[id]?.status;
 const started=id=>['active','done','failed'].includes(status(id));
 const passed=id=>['done','failed'].includes(status(id));
 const flag=name=>save.deadlineFlags?.[name]===true;
 for(const rule of rules){
  if(rule.requires&&!rule.requires.some(started))continue;
  if(rule.unless?.some(started)||flag(rule.pauseFlag))continue;
  const blocked=rule.past?.some(started)||rule.done?.some(passed)||rule.pastFlags?.some(flag);
  const gate=rule.during?.find(key=>status(key)==='active');
  for(const id of rule.targets){
   const own=status(id);
   if(!['active','inactive','not-started'].includes(own)||checked(id))continue;
   if(rule.onlyActive?.includes(id)&&own!=='active'||rule.onlyNew?.includes(id)&&own==='active')continue;
   const late=blocked&&!(rule.allowActive&&own==='active');
   if(late&&(rule.advice||own==='active'))continue;
   const urgent=!late&&Boolean(gate||rule.allowActive&&own==='active');
   const rank=urgent?3:late?1:2;
   if(result.get(id)?.rank>=rank)continue;
   result.set(id,{id,rank,gate,urgent,late,text:rule.text});
  }
 }
 return result;
}
function deadlineIcon(urgent=false){
 const ns='http://www.w3.org/2000/svg',icon=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
 icon.setAttribute('viewBox','0 0 24 24');
 icon.setAttribute('aria-hidden','true');
 path.setAttribute('d',urgent?'M10 2h4l-1 13h-2ZM10 20a2 2 0 1 0 4 0 2 2 0 1 0-4 0':'M5 3h14M5 21h14M7 3v4l5 5-5 5v4M17 3v4l-5 5 5 5v4');
 icon.append(path);
 return icon;
}
function deadlineNote(info){
 const note=document.createElement('span');
 note.className='deadline-note'+(info.urgent?' due':info.late?' past':'');
 const text=document.createElement('span');
 text.textContent=(info.late?'Срок мог пройти. ':'')+info.text;
 note.append(deadlineIcon(),text);
 return note;
}
function markDeadline(container,info,status){
 if(!info||info.late)return;
 container.dataset.risk=info.urgent?'urgent':'missable';
 const flag=document.createElement('span');
 flag.className='deadline-flag';
 flag.setAttribute('aria-hidden','true');
 flag.append(deadlineIcon(info.urgent));
 container.append(flag);
 const mark=document.createElement('span');
 mark.className='deadline-mark';
 mark.textContent=info.urgent?'Срочно':'Можно пропустить';
 status.append(mark);
}
function urgentEntries(){
 const rows=[];
 for(const info of deadlines.values()){
  if(!info.urgent)continue;
  const entry=chainModel.entries.get(info.id);
  if(!entry)continue;
  const member=chainModel.membership.get(info.id);
  if(member&&chainModel.stage(member.step,id=>itemStatus(id),checkedForChain,true).future)continue;
  rows.push({entry,info});
 }
 return rows.sort((a,b)=>Number(b.entry.region===current)-Number(a.entry.region===current));
}
let deadlineOpen=false;
function jumpToDeadline(entry){
 deadlineOpen=false;
 const id=entry.item[0];
 if(entry.region!==current)switchRegion(entry.region);
 const idx=groups.findIndex(g=>g.title===entry.section);
 if(idx<0)return;
 resetStory();selected=idx;
 const member=chainModel.membership.get(id);
 if(member)chosenSteps.set(member.chain.id,id);
 render();restoreFocus(id);
 document.querySelector('[data-id="'+id+'"]')?.closest('.row')?.scrollIntoView({block:'center'});
}
function showDeadlines(rows){
 const dock=$('deadline-dock');
 dock.replaceChildren();
 if(!rows.length)return;
 const {details,summary}=disclosure(null,'deadline-list',deadlineOpen);
 summary.onclick=()=>{deadlineOpen=!details.open;};
 summary.className='deadline-ribbon';
 summary.prepend($('deadline-heading').content.cloneNode(true));
 const first=rows[0].entry;
 const preview=summary.querySelector('small');
 preview.textContent=first.item[1]+' · '+regions[first.region];
 preview.title=preview.textContent;
 const count=summary.querySelector('.deadline-count');
 count.textContent=String(rows.length);
 count.setAttribute('aria-label','Всего заданий: '+rows.length);
 const body=document.createElement('div');
 body.className='deadline-body';
 const byGate=new Map();
 for(const row of rows){
  const key=row.info.gate;
  if(!byGate.has(key))byGate.set(key,[]);
  byGate.get(key).push(row);
 }
 for(const [gate,entries] of byGate){
  // Only name triggers which the player has already taken.
  const name=storyQuests.find(q=>q.id===gate)?.title||chainModel.entries.get(gate)?.item[1];
  if(name&&itemStatus(gate)?.status==='active'){
   const heading=document.createElement('h3');
   heading.textContent='Пока активно задание «'+name+'»';
   body.append(heading);
  }
  const grouped=new Map();
  for(const row of entries){
   if(!grouped.has(row.info.text))grouped.set(row.info.text,[]);
   grouped.get(row.info.text).push(row);
  }
  for(const group of grouped.values()){
   const note=deadlineNote(group[0].info);
   note.id='deadline-'+group[0].info.id;body.append(note);
   for(const {entry} of group){
    const button=document.createElement('button');
    button.type='button';button.className='deadline-link';
    const label=document.createElement('span'),area=document.createElement('span');
    label.textContent=entry.item[1];area.textContent=regions[entry.region];
    area.className='deadline-region';
    button.setAttribute('aria-describedby',note.id);
    button.append(label,area);
    button.onclick=()=>jumpToDeadline(entry);
    body.append(button);
   }
  }
 }
 details.append(body);
 dock.append(details);
}


function render(){
 chainManualCache.clear();
 deadlines=assessDeadlines(deadlineRules,live,checkedForChain);
 if($('regions').matches(':popover-open'))updateRegionChecks();
 const root=$('groups');
 WorldMap.clear();
 root.replaceChildren();
 const progress=progressFor(items);
 const outcomes=questOutcomes(catalog,storyQuests,live?.states,deadlines);
 const localOutcomes=outcomes.filter(row=>row.region===current);
 const reviewing=groups[selected].title===outcomeTitle;
 const notes=selected===groups.length-1;
 const trade=groups[selected].title===Merchants.title;
 const world=groups[selected].title===WorldMap.title;
 $('notes').hidden=$('format').hidden=!notes;
 $('filter').hidden=notes||trade||reviewing;
 $('filter').setAttribute('aria-pressed',String(hide));
 $('goods').hidden=!trade;
 $('filter').textContent=hide?(groups[selected].title===storyTitle?'Показать завершённые':'Показать всё'):'Скрыть выполненные';
 const notice=document.querySelector('.notice');
 notice.hidden=current!==home||groups[selected].title!=='Дополнительные задания';
 if(!notice.hidden){
  const firstVisit=groups[selected].items.filter(item=>!progressRules[item[0]]?.countWhenStarted);
  if(firstVisit.length&&firstVisit.every(isChecked))notice.querySelector('p').textContent='Задания первого посещения выполнены. Позднее задание сейчас выполнять не нужно.';
  else if(deadlineRules.length)notice.hidden=true;
  else notice.querySelector('p').textContent='Заверши задания первого посещения до последнего разговора с Весемиром в корчме после охоты на грифона.';
 }
 $('heading').textContent=groups[selected].title;
 groups.forEach(({button,count,items},index)=>{
  button.setAttribute('aria-current',String(index===selected));
  if(groups[index].title===outcomeTitle){
   count.textContent=live?String(localOutcomes.length):'—';
   count.title='В этом регионе, включая задания под вопросом';
   return;
  }
  if(groups[index].title===storyTitle){
   const local=storyList(false,false,false);
   count.textContent=local.opened?local.completed+' / '+local.opened:'';
   count.title='Завершено из открытых в регионе. Сюжет учитывается отдельно.';
   return;
  }
  const sectionProgress=progressFor(items);
  count.textContent=items.length?sectionProgress.done+' / '+sectionProgress.total:'';
  count.title=sectionProgress.excluded?'Пункты для более позднего этапа пока не учитываются.':'';
 });
 const group=groups[selected];
 const section=document.createElement('section');
 const header=document.createElement('header');
  if(group.note){const p=document.createElement('p');p.textContent=group.note;header.append(p);}section.append(header);
  let visible=0,hasLockedStory=false;
  showDeadlines(notes||world||reviewing?[]:urgentEntries());
  if(reviewing){renderOutcomes(section,storyGlobal?outcomes:localOutcomes);visible++;}
  if(trade){
   Merchants.render(section,current,$('goods'),id=>itemStatus(id)?.status==='done'||checkedForChain(id),switchRegion,regions);
   visible++;
  }
  if(group.title===storyTitle){renderStory(section);visible++;}
  const showCards=group.title==='Гвинт'&&gwentBook&&Gwent.switcher(section,group.items,isChecked,render);
  if(showCards){
   Gwent.render(section,{book:gwentBook,region:current,regions,snapshot:live?.states.gwent,hide,disclosure,makeQuestRow,isChecked,journalTarget});
   visible++;
  }
  const grouped=group.title==='Дополнительные задания';
  const buckets=new Map([['active','В процессе'],['new','Не начато'],['unknown','Нужна проверка'],['done','Завершено'],['failed','Провалено'],['missed','Пропущено']].map(([key,label])=>[key,{label,rows:[]}]));
  function appendQuest(node,status){
   if(grouped)buckets.get(status).rows.push(node);
   else section.append(node);
   visible++;
  }
  const emittedChains=new Set();
  for(const item of showCards?[]:group.items){
   const membership=chainModel?.membership.get(item[0]);
   if(membership){
    if(emittedChains.has(membership.chain.id))continue;
    emittedChains.add(membership.chain.id);
    const card=makeChain(membership.chain,group.title);
    if(card)appendQuest(card,card.dataset.status);
    continue;
   }
   if(!isChecked(item)&&storyAchievements.has(item[0])){hasLockedStory=true;continue;}
   if(hide&&isChecked(item))continue;
   const status=itemStatus(item[0])?.status;
   const row=makeQuestRow(item);
   appendQuest(row,isChecked(item)?'done':['active','failed','missed'].includes(status)?status:!status||status==='unknown'?'unknown':'new');
  }
  if(grouped)for(const [key,{label,rows}] of buckets){
   if(!rows.length)continue;
   const block=document.createElement('div'),heading=document.createElement('h3'),count=document.createElement('span');
   for(const node of rows){
    const badge=node.querySelector('.badge');
    if(badge&&!badge.children.length&&badge.textContent===label&&!node.querySelector('.manual-label'))badge.remove();
   }
   block.className='story-group story-'+(key==='missed'?'failed':key)+' quest-list';
   heading.textContent=label;count.textContent=rows.length;
   heading.append(count);block.append(heading,...rows);section.append(block);
  }
 if(group.title==='Достижения')visible+=addAchievementSuggestions(section,group.items);
 root.append(section);
 if(world){
  WorldMap.render(section,{region:current,regions,entries:worldEntries(),hide,openEntry:openWorldEntry});
  visible++;
 }
 $('empty').hidden=notes||visible>0||hasLockedStory;
 $('counter').hidden=$('progress-meter').hidden=!progress.total;
 $('counter').textContent=progress.percent===null?'Нет доступных пунктов':progress.done+' из '+progress.total+' отмечено';
 $('progress-label').textContent=progress.percent===null?'—':progress.percent+'%';
 $('counter').title='Прогресс чек-листа. Зачищенные места на карте считаются отдельно.'+(progress.excluded?' Пункты для более позднего этапа пока не учитываются.':'');
 $('progress').max=progress.total||1;
 $('progress').value=progress.done;
 $('progress').setAttribute('aria-valuetext',progress.percent===null?'Нет доступных пунктов':progress.percent+'%: '+progress.done+' из '+progress.total+' отмечено');
}
function addStartHint(row,id,title,hint,muted,guide=false){
 const button=document.createElement('button'),panel=document.createElement('div');
 button.type='button';
 button.className='hint-toggle'+(muted?' muted':'')+(guide?' achievement-toggle':'');
 button.title=guide?'Подсказка по достижению':'Где взять задание';
 button.setAttribute('aria-label',(guide?'Подсказка по достижению «':'Где взять задание «')+title+'»');
 panel.className='quest-hint';
 panel.id='hint-'+id;
 button.setAttribute('aria-controls',panel.id);
 const ns='http://www.w3.org/2000/svg',pin=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
 pin.setAttribute('viewBox','0 0 24 24');
 pin.setAttribute('aria-hidden','true');
 path.setAttribute('d',guide?'M7 3h10v5q0 7-5 7T7 8Z M7 5H3q0 7 5 7 M17 5h4q0 7-5 7 M12 15v6 M7 22h10':'M12 22S4 14 4 9.5a8 8 0 0 1 16 0C20 14 12 22 12 22Z M15 9.5a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z');
 pin.append(path);button.append(pin);
 const location=document.createElement('p'),heading=document.createElement('strong');
 heading.textContent=guide?'Где удобно выполнить':'Где взять';
 location.textContent=hint.start;
 panel.append(heading,location);
 if(hint.condition){
  const condition=document.createElement('p');
  condition.className='hint-condition';condition.textContent=hint.condition;
  panel.append(condition);
 }
 if(guide&&hint.spoiler){
  const fold=document.createElement('details'),summary=document.createElement('summary'),text=document.createElement('p');
  fold.className='achievement-spoiler';summary.textContent='Точные условия · спойлеры';
  text.textContent=hint.spoiler;fold.append(summary,text);panel.append(fold);
 }
 function show(open){
  panel.hidden=!open;
  button.setAttribute('aria-expanded',String(open));
 }
 show(openHints.has(id));
 button.onclick=()=>{
  if(panel.hidden)openHints.add(id);else openHints.delete(id);
  show(panel.hidden);
 };
 row.classList.add('with-hint');
 row.append(button,panel);
}
function makeQuestRow(item,stepState=null,sectionName='',reference=false){
   const [id,title,originalDetail]=item,status=reference?steamStates[id]:itemStatus(id),checked=reference?Boolean(status?.done):isChecked(item),deferred=isDeferred(item);
   const row=document.createElement('div');row.className='row'+(checked?' done':'');
   row.id='entry-'+id;
   row.tabIndex=-1;
   const field=document.createElement('label');field.className='field';
   const input=document.createElement('input');input.type='checkbox';input.checked=checked;input.dataset.id=id;
   if(status?.steam||reference)input.disabled=true;
   input.onchange=()=>updateCheck(id,input.checked);
   const content=document.createElement('span'),name=document.createElement('span'),tag=document.createElement('span'),sub=document.createElement('span');name.className='title';name.textContent=title;
   const unknown=!status||status.done===null;tag.className='badge'+(deferred?' deferred':['failed','missed'].includes(status?.status)?' failed':unknown?' unknown':status.status==='active'?' in-progress':status.done?' complete':' neutral');
   const manual=!reference&&hasManual(id);
   tag.textContent=deferred?progressRules[id].label:status?.status==='unknown'&&id!=='power'?'Ручная проверка':status?.label||'Проверка…';
   if(!unknown)tag.title=status.steam?'Steam':'В сохранении';
   if(manual&&!unknown&&checked!==status.done)tag.textContent='В игре · '+tag.textContent;
   content.append(name,tag);
   if(item[5]){
     if(!questHints[id]&&id.startsWith('quest-')&&!status?.done)sub.textContent=originalDetail;
    name.classList.add('quest-title');
    if(['not-started','inactive'].includes(status?.status)&&locations[id])sub.textContent=locations[id];
   }else if(id==='scholar')sub.textContent=status?.done?'':'Выиграй у учёного карту Золтана.';
   else if(id==='cards')sub.textContent=status?.detail?.split('. ')[0]||'';
   else if(id==='skull')sub.textContent=unknown?'Проверь инвентарь и начальный привал.':'';
   else if(id==='power'){
    if(unknown)sub.textContent=status?'Всего мест: '+powerTotals[current]:'Ожидаю данные сохранения.';
    else if(current==='shared')sub.textContent='Сумма очков Велена и Новиграда.';
    else sub.textContent=powerTotals[current]===1?'Черпни силу у камня.':'Черпни силу у каждого камня.';
   }
   else sub.textContent=achievementGuides[id]?'':originalDetail;
   const guide=achievementGuides[id];
   if(guide){
    const risk=document.createElement('span');risk.className='achievement-risk '+guide.risk;
    risk.textContent=({missable:'Можно пропустить',anytime:'Без сюжетного срока',quest:'За задание',story:'По сюжету'})[guide.risk];
    content.append(risk);
    if(reference&&!status){tag.textContent='Статус Steam недоступен';tag.className='badge unknown';}
   }
   if(status?.status==='missed'){
    sub.textContent=status.detail;
    tag.title='По условиям задания и данным сохранения';
   }
   if(deferred)sub.textContent=progressRules[id].detail;
   if(stepState?.future){tag.textContent=stepState.label;tag.className='badge chain-future-badge';if(stepState.detail)sub.textContent=stepState.detail;}
   else if(stepState?.kind==='next'||stepState?.kind==='during'){tag.textContent=stepState.label;if(stepState.detail)sub.textContent=stepState.detail;}
   if(sectionName&&sectionName!==groups[selected].title){const origin=document.createElement('span');origin.className='chain-origin';origin.textContent=sectionName;content.prepend(origin);}
   if(sub.textContent){
    sub.className='detail';
    content.append(sub);
   }
   if(deadlines.has(id))content.append(deadlineNote(deadlines.get(id)));
   if(!checked&&id==='quest-754'&&status?.status==='not-started'&&deadlines.has('quest-1031')&&!deadlines.get('quest-1031').late)content.append(deadlineNote(deadlines.get('quest-1031')));
   field.append(input,content);
   row.append(field);
   if(!checked&&!stepState?.future)markDeadline(row,deadlines.get(id),tag);
   if(manual){
    const note=document.createElement('span');
    note.className='manual-label';
    note.textContent='✎';
    note.title=checked?'Отмечено вручную':'Галочка снята вручную';
    note.setAttribute('role','img');
    note.setAttribute('aria-label',note.title);
    name.append(note);
    const reset=document.createElement('button');
    reset.className='manual-reset';
    reset.textContent='↶';
    reset.title=unknown?'Вернуть исходную отметку':'Вернуть отметку из сохранения';
    reset.setAttribute('aria-label',reset.title+' — '+title);
    reset.onclick=()=>updateCheck(id);
    row.append(reset);
   }
   const hint=questHints[id];
   const map=questMapData?.records[id];
   if(map){
    const button=questMapButton(title,{...hint,...map,start:map.start||hint?.start||sub.textContent});
    if(checked||status?.status==='active'||status?.status==='failed')button.classList.add('muted');
    row.classList.add('with-hint');
    row.append(button);
   }else if(hint)addStartHint(row,id,title,hint,checked||status?.status==='active'||status?.status==='failed');
   if(guide)addStartHint(row,id,title,{start:guide.where,condition:guide.tip,spoiler:guide.spoiler},checked,true);
   return row;
}
function addAchievementSuggestions(section,local){
 const own=new Set(local.map(i=>i[0]));
 const all=catalog.filter(g=>g.title==='Достижения').flatMap(g=>g.items);
 const candidates=all.filter(i=>!own.has(i[0])&&achievementGuides[i[0]]?.regions.includes(current)&&(!hide||!steamStates[i[0]]?.done));
 const heading=text=>{const h=document.createElement('h3');h.className='achievement-heading';h.textContent=text;return h;};
 const info=document.createElement('p');info.className='chain-note';
 info.textContent='Значок кубка открывает подсказку. Общие рекомендации ниже не входят в проценты региона. Steam подтверждает получение; промежуточные счётчики действий здесь не показаны.';
 section.prepend(info);
 if(candidates.length){section.append(heading('Удобно в этом регионе'));for(const item of candidates)section.append(makeQuestRow(item,null,'',true));}
 const globals=catalog.find(g=>g.region===null)?.items||[];
 const ids=new Set(candidates.map(i=>i[0]));
 const remaining=globals.filter(i=>!ids.has(i[0])&&!storyAchievements.has(i[0])&&(!hide||!steamStates[i[0]]?.done));
 if(remaining.length){
  const fold=document.createElement('details'),summary=document.createElement('summary');
  fold.className='achievement-library';summary.textContent='Другие общие достижения · '+remaining.length;
  fold.append(summary);for(const item of remaining)fold.append(makeQuestRow(item,null,'',true));section.append(fold);
 }
 return candidates.length+(remaining.length?1:0);
}
function checkedForChain(id){
 const entry=chainModel.entries.get(id);
 if(!entry)return false;
 return checkedInRegion(entry.item,entry.region,manualInRegion(entry.region));
}
function manualInRegion(region){
 if(region===current)return state.manual;
 if(!chainManualCache.has(region)){
  let manual={};
  try{
   const saved=localStorage.getItem(storageKey(region));
   if(saved)manual=sanitize(JSON.parse(saved),catalog.filter(group=>group.region===region).flatMap(group=>group.items)).manual;
  }catch{}
  chainManualCache.set(region,manual);
 }
 return chainManualCache.get(region);
}
function worldEntries(){
 if(!questMapData)return [];
 const entries=[];
 function addQuest(id,title,region,category){
  const map=questMapData.records[id];
  if(!map)return;
  const hint=questHints[id];
  entries.push({id,title,region,section:category,category,type:category==='Гвинт'?'gwent':'quest',
   done:checkedInRegion([id],region,manualInRegion(region)),
   hint:{...hint,...map,start:map.start||hint?.start}});
 }

 for(const group of catalog){
  if(group.region){
   for(const [id,title] of group.items)addQuest(id,title,group.region,group.title);
  }
 }
 if(gwentBook)for(const area of Object.keys(gwentBook.areas)){
  const manual=manualInRegion(area);
  const gwent=Gwent.model(gwentBook,area,live?.states.gwent,
   item=>checkedInRegion(item,area,manual));
  for(const rows of gwent.places.values())for(const row of rows){
   const hint=gwentMapHint(row);
   if(hint)entries.push({id:Gwent.entryId(row),title:row.who,region:area,section:'Гвинт',gwentSource:true,
    category:'Гвинт · '+row.place,type:'gwent',done:Boolean(row.done),hint});
  }
 }
 // Keep Gwent quest names searchable without repeating the players' pins.
 const key=pin=>pin.slice(0,3).join();
 const sources=new Map();
 for(const entry of entries.filter(e=>e.gwentSource)){
  for(const pin of entry.hint.pins)sources.set(key(pin),entry);
 }
 for(const entry of entries.filter(e=>e.type==='gwent'&&!e.gwentSource)){
  entry.hint.pins=entry.hint.pins.filter(pin=>{
   const player=sources.get(key(pin));
   if(!player)return true;
   player.aliases=(player.aliases||'')+' '+entry.title;
   return false;
  });
 }
 for(const [id,seller] of Object.entries(questMapData.sellers)){
  entries.push({id,title:seller.name,region:seller.area,category:'Продавцы · '+seller.place,type:'seller',hint:seller});
 }
 return entries.filter(entry=>entry.hint.pins.length);
}
async function openWorldEntry(entry){
 if(document.fullscreenElement)await document.exitFullscreen().catch(()=>{});
 if(entry.type==='seller')return openQuestMap(entry.title,entry.hint);
 if(entry.region!==current)switchRegion(entry.region);
 const index=groups.findIndex(group=>group.title===entry.section);
 if(index<0)return;
 journalTarget=entry.id;
 const membership=chainModel?.membership.get(entry.id);
 if(membership)chosenSteps.set(membership.chain.id,entry.id);
 if(entry.done)hide=false;
 if(entry.section==='Гвинт')Gwent.setView(entry.gwentSource?'cards':'journal');
 selected=index;
 render();
 const row=$('entry-'+entry.id);
 if(row){
  for(let details=row.closest('details');details;details=details.parentElement.closest('details'))details.open=true;
  row.focus({preventScroll:true});
  row.scrollIntoView({block:'center'});
 }else $('heading').scrollIntoView({block:'start'});
}
function appendChevron(summary){
 const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');icon.classList.add('chain-chevron');
 const line=document.createElementNS('http://www.w3.org/2000/svg','path');line.setAttribute('d','m9 5 7 7-7 7');icon.append(line);summary.append(icon);
}
function rememberDisclosure(key,open){
 chainViews[key]=open;
 try{localStorage.setItem('witcher3-chain-views-v1',JSON.stringify(chainViews));}catch{}
}
function disclosure(key,className,open=false){
 const details=document.createElement('details'),summary=document.createElement('summary');
 details.className=className;details.open=key&&Object.hasOwn(chainViews,key)?chainViews[key]:open;
 appendChevron(summary);
 if(key)summary.onclick=()=>rememberDisclosure(key,!details.open);
 details.append(summary);return {details,summary};
}
const chosenSteps=new Map();
function stepPositions(root){
 const positions=new Map();
 for(const button of root.querySelectorAll('.step-mini')){
  if(button.offsetHeight)positions.set(button.dataset.step,button.getBoundingClientRect());
 }
 return positions;
}
function updateCheck(id,value){
 const member=chainModel.membership.get(id);
 const previous=member&&document.querySelector('[data-chain="'+member.chain.id+'"]');
 const positions=previous&&stepPositions(previous);
 if(previous)chosenSteps.delete(member.chain.id);
 if(value===undefined)delete state.manual[id];else state.manual[id]=value;
 save();render();
 const card=member&&document.querySelector('[data-chain="'+member.chain.id+'"]');
 const input=card?.querySelector('input[data-id]');
 if(!input){restoreFocus(id);return;}
 input.focus({preventScroll:true});
 if(input.dataset.id!==id){
  input.closest('.row').scrollIntoView({block:'nearest'});
  animateStep(input,positions?.get(input.dataset.id));
 }
}
function animateStep(input,from){
 if(!from||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const title=input.closest('.row').querySelector('.title');
 const dy=Math.min(240,Math.max(0,from.top-title.getBoundingClientRect().top));
 title.animate([{transform:'translateY('+dy+'px)',opacity:.25},{transform:'translateY(0)',opacity:1}],{duration:230,easing:'ease-out'});
}
function promoteStep(id,from){
 const member=chainModel.membership.get(id);
 if(!member)return;
 const chain=member.chain.id;
 chosenSteps.set(chain,id);
 render();
 const input=document.querySelector('[data-id="'+id+'"]');
 if(!input)return;
 input.focus({preventScroll:true});
 input.closest('.row').scrollIntoView({block:'nearest'});
 animateStep(input,from);
}
function makeChain(chain,sectionName){
 const local=chainModel.localSteps(chain,current);
 const stages=local.map(step=>({step,stage:chainModel.stage(step,id=>itemStatus(id),checkedForChain,Boolean(live))}));
 const shown=stages.filter(s=>!hide||s.stage.kind!=='done');
 if(!shown.length)return null;
 const key=current+'/'+sectionName+'/'+chain.id;
 const card=document.createElement('div');
 card.className='quest-chain';card.dataset.chain=chain.id;
 const active=shown.find(s=>s.stage.kind==='active');
 const failed=shown.find(s=>s.stage.kind==='failed');
 const ready=shown.find(s=>!s.stage.future&&s.stage.kind!=='done'&&s.stage.kind!=='failed');
 const complete=stages.every(s=>s.stage.kind==='done');
 card.dataset.status=active?'active':failed?'failed':complete?'done':shown.some(s=>s.stage.kind==='unknown')?'unknown':'new';
 const chosen=shown.find(s=>s.step.id===chosenSteps.get(chain.id));
 const first=chosen||active||ready||failed||(complete?shown[shown.length-1]:null);
 if(first){
  const entry=chainModel.entries.get(first.step.id);
  card.append(makeQuestRow(entry.item,first.stage));
 }
 const rest=chain.steps.filter(step=>step!==first?.step&&(!hide||!checkedForChain(step.id)));
 if(!rest.length)return card;
 const summary=document.createElement('button');
 summary.type='button';summary.className='chain-summary';
 appendChevron(summary);
 const label=document.createElement('span'),count=document.createElement('span');
 label.className='chain-title';
 label.textContent=first&&chainModel.entries.get(first.step.id).item[1]===chain.title?'Цепочка заданий':chain.title;
 count.className='chain-count';
 const progress=progressFor(local.map(step=>chainModel.entries.get(step.id).item));
 count.textContent=progress.done+' / '+progress.total;
 count.title='Отмечено в этом регионе';
 summary.append(label,count);
 const list=document.createElement('div');list.className='step-list';
 for(const step of rest){
  const entry=chainModel.entries.get(step.id),remote=entry.region!==current;
  const status=itemStatus(step.id,entry.region);
  const kind=checkedForChain(step.id)?'done':status?.status||'unknown';
  const mini=document.createElement('button'),name=document.createElement('span');
  mini.type='button';mini.className='step-mini';mini.dataset.step=step.id;mini.dataset.status=kind;
  name.textContent=(remote?regions[entry.region]+' · ':'')+entry.item[1];
  const mark=document.createElement('span');
  mark.textContent=({active:'◆',done:'✓',failed:'×',unknown:'?'})[kind]||'◇';
  mark.setAttribute('aria-hidden','true');
  const state=kind==='done'?'Завершено':status?.label||'Статус неизвестен';
  mini.title=state+' · '+(remote?'Перейти в регион':'Показать сверху');
  mini.setAttribute('aria-label',name.textContent+' · '+mini.title);
  mini.append(mark,name);
  mini.onclick=()=>{
   const from=name.getBoundingClientRect();
   if(remote){
    switchRegion(entry.region);
    selected=groups.findIndex(group=>group.title===entry.section);
   }
   promoteStep(step.id,remote?null:from);
  };
  list.append(mini);
 }
 list.id='steps-'+chain.id;
 summary.setAttribute('aria-controls',list.id);
 function setOpen(open){
  list.hidden=!open;
  summary.setAttribute('aria-expanded',String(open));
 }
 setOpen(chainViews[key]===true);
 summary.onclick=()=>{
  setOpen(list.hidden);
  rememberDisclosure(key,!list.hidden);
 };
 card.prepend(summary);card.append(list);
 return card;
}

const regions={
 'white-orchard':'Белый Сад',wyzima:'Вызима',
 velen:'Велен',novigrad:'Новиград',shared:'Велен и Новиград',
 skellige:'Скеллиге','kaer-morhen':'Каэр Морхен',
 island:'Остров Туманов',spiral:'Между мирами',
 hearts:'Каменные сердца',toussaint:'Туссент'
};
function setupDeaths(){
 const open=$('deaths-open'),dialog=$('deaths'),minus=$('death-minus'),plus=$('death-plus');
 let key=null,base=null,extra=0,storageError=false;
 function renderDeaths(){
  const known=base!==null,total=known?base+extra:'—';
  $('death-total').textContent=total;
  $('death-sum').textContent=total;
  $('death-game').textContent=base??'—';
  $('death-extra').textContent=key?extra:'—';
  open.title='Смерти за прохождение · '+total+' · Изменить поправку';
  open.setAttribute('aria-label',open.title);
  minus.disabled=!known||extra===0;
  plus.disabled=!known||!Number.isSafeInteger(total+1);
  $('death-help').textContent=storageError?'Браузер не смог сохранить поправку. Она действует только в этой вкладке.':
   !known?'Нет данных игры для этого прохождения. Нажми «Обновить» после загрузки сохранения.':
   'Игра может пропускать смерти без нападавшего. Добавляй их кнопкой «+». Поправка хранится в этом браузере отдельно для каждого прохождения.';
 }
 function loadExtra(){
  if(!key){extra=0;return;}
  try{
   const value=Number(localStorage.getItem(key));
   extra=Number.isSafeInteger(value)&&value>=0&&Number.isSafeInteger(value+(base??0))?value:0;
   storageError=false;
  }catch{storageError=true;}
 }
 function adjust(step){
  if(!key||base===null||extra+step<0||!Number.isSafeInteger(base+extra+step))return;
  extra+=step;
  try{localStorage.setItem(key,String(extra));storageError=false;}catch{storageError=true;}
  renderDeaths();
 }
 open.onclick=()=>dialog.showModal();
 minus.onclick=()=>adjust(-1);
 plus.onclick=()=>adjust(1);
 window.addEventListener('storage',event=>{
  if(key&&(event.key===key||event.key===null)){loadExtra();renderDeaths();}
 });
 return value=>{
  const next=value?.playthroughId?'witcher3-deaths-extra-'+value.playthroughId:null;
  base=next&&Number.isSafeInteger(value.deathCount)&&value.deathCount>=0?value.deathCount:null;
  if(next!==key){
   if(key&&dialog.open)dialog.close();
   key=next;extra=0;storageError=false;loadExtra();
  }
  renderDeaths();
 };
}
const showDeaths=setupDeaths();
function showSave(value,stale=false){
 showMarkers();
 const region=value.region;
 const name=regions[region]||'Регион неизвестен';
 const date=new Intl.DateTimeFormat('ru-RU',{dateStyle:'short',timeStyle:'medium',timeZone:'Europe/Moscow'}).format(new Date(value.save.time));
 $('save-info').textContent=(stale?'Последняя успешная проверка: ':'Последнее сохранение: ')+name+' · '+date+' (Москва)';
 $('save-info').append(document.createElement('br'),value.save.name);
}
$('steam').onchange=()=>{
 steamChoice=$('steam').value;
 try{localStorage.setItem('witcher3-steam',steamChoice);}catch{}
 if(!busy)refresh(true);
};
async function refresh(background=false){
 const choice=steamChoice;
 if(busy||serverStopped||shuttingDown)return;busy=true;
 if(!background){
 $('refresh').disabled=true;$('refresh').textContent='Проверяю…';$('refresh').setAttribute('aria-busy','true');
 $('connection').className='connection waiting';$('connection').textContent='Проверяю последнее сохранение…';
 }
 try{
  const response=await fetch('/api/state'+(choice?'?steam='+encodeURIComponent(choice):''),{cache:'no-store',signal:AbortSignal.timeout(6000)});if(!response.ok)throw Error('HTTP '+response.status);const result=await response.json();
  if(choice!==steamChoice||serverStopped)return;
  const steamChanged=updateSteam(result.steam);
  if(steamChanged)render();
  markerTotals=result.markerTotals||{};
  const good=result.connection==='ok'?result:result.lastGood;
  showDeaths(good);
  if(!good)showMarkers();
  if(good){
   live=good;showSave(good,result.connection!=='ok');
   if(good.revision!==lastRevision){
    deadlineOpen=false;storyReveal=false;
    const focused=document.activeElement?.dataset?.id,positions=stepPositions($('groups'));
    lastRevision=good.revision;chosenSteps.clear();render();
    if(focused)restoreFocus(focused);
    for(const input of $('groups').querySelectorAll('[data-chain] input[data-id]')){
     animateStep(input,positions.get(input.dataset.id));
    }
   }
  }
  $('connection').className='connection '+(result.connection==='ok'?'':result.connection==='waiting'?'waiting':'error');
  $('connection').textContent=result.connection==='ok'?'Проверено в '+new Intl.DateTimeFormat('ru-RU',{timeStyle:'medium',timeZone:'Europe/Moscow'}).format(new Date(result.checkedAt))+'':result.message+(good?' Показаны данные предыдущего сохранения.':'');
 }catch(error){if(!serverStopped){$('connection').className='connection error';$('connection').textContent='Сервис недоступен. Запусти «start.cmd» и нажми «Обновить».';if(live)showSave(live,true);}}
 finally{busy=false;if(choice!==steamChoice)queueMicrotask(()=>refresh(true));if(!background){$('refresh').disabled=serverStopped||shuttingDown;$('refresh').textContent='Обновить';$('refresh').setAttribute('aria-busy','false');}}
}
async function shutdownServer(){
 if(serverStopped||shuttingDown||!confirm('Выключить сервер чек-листа? Для запуска снова открой start.cmd. Отметки и заметки сохранятся.'))return;
 shuttingDown=true;
 const button=$('shutdown');
 button.disabled=true;button.textContent='Выключаю…';button.setAttribute('aria-busy','true');
 $('refresh').disabled=true;
 try{
  const response=await fetch('/api/shutdown',{method:'POST',headers:{'X-Checklist-Action':'shutdown'},signal:AbortSignal.timeout(6000)});
  if(!response.ok||(await response.json()).stopped!==true)throw Error('Сервер не подтвердил выключение.');
  serverStopped=true;stopAutoRefresh();
  $('auto-refresh').disabled=true;$('steam').disabled=true;
  $('connection').className='connection';
  $('connection').textContent='Сервер выключен. Для запуска снова открой start.cmd и обнови страницу.';
  button.textContent='Сервер выключен';
 }catch(error){
  $('connection').className='connection error';
  $('connection').textContent='Не удалось подтвердить выключение сервера. '+error.message;
  button.disabled=false;button.textContent='Выключить сервер';
 }finally{
  shuttingDown=false;button.setAttribute('aria-busy','false');$('refresh').disabled=serverStopped||busy;
 }
}
const editor=$('notes');
const formatButtons=$('format').querySelectorAll('button');

// Rebuild imported formatting from inert markup. Never copy attributes or styles.
function loadNotes(){
 editor.replaceChildren();
 if(!state.formattedNotes){
  editor.textContent=state.notes;
  return;
 }
 const template=document.createElement('template');
 template.innerHTML=state.formattedNotes;
 function copy(source,target,depth){
  for(const node of source.childNodes){
   if(node.nodeType===Node.TEXT_NODE)target.append(node.data);
   else if(depth<64 && node.nodeType===Node.ELEMENT_NODE){
    const tag=node.localName;
    if(['div','br','b','strong','i','em','ul','ol','li','p','u','s','blockquote','h3'].includes(tag)){
     const el=document.createElement(tag);
     if(tag==='ul'&&node.hasAttribute('data-tasks'))el.dataset.tasks='';
     if(tag==='li'&&node.hasAttribute('data-done'))el.dataset.done='';
     target.append(el);
     copy(node,el,depth+1);
    }else copy(node,target,depth+1);
   }
  }
 }
 copy(template.content,editor,0);
}
function storeNotes(){
 state.notes=editor.innerText;
 state.formattedNotes=editor.innerHTML;
 save();
}
function currentBlock(selector){
 const node=getSelection().anchorNode;
 if(!editor.contains(node))return null;
 return (node.nodeType===1?node:node.parentElement).closest(selector);
}
function updateFormat(){
 const inside=editor.contains(getSelection().anchorNode);
 for(const button of formatButtons){
  const command=button.dataset.command;
  if(command==='removeFormat')continue;
  let active;
  if(command==='tasks')active=currentBlock('ul[data-tasks]');
  else if(command==='h3'||command==='blockquote')active=currentBlock(command);
  else if(command==='insertUnorderedList')active=currentBlock('ul:not([data-tasks])');
  else active=inside&&document.queryCommandState(command);
  button.setAttribute('aria-pressed',String(!!active));
 }
}
function toggleTask(item){
 item.toggleAttribute('data-done');
 storeNotes();
}
// Native editing commands preserve browser selection and undo history.
function formatNotes(command,value){
 editor.focus();
 if(command==='tasks'||command==='insertUnorderedList'){
  let list=currentBlock('ul');
  const tasks=command==='tasks';
  if(!list||list.hasAttribute('data-tasks')===tasks){
   document.execCommand('insertUnorderedList');
   list=currentBlock('ul');
  }
  if(list){
   list.toggleAttribute('data-tasks',tasks);
   if(!tasks)list.querySelectorAll(':scope > li').forEach(li=>li.removeAttribute('data-done'));
  }
  storeNotes();
 }else if(command==='h3'||command==='blockquote'){
  document.execCommand('formatBlock',false,currentBlock(command)?'div':command);
 }else document.execCommand(command,false,value);
 updateFormat();
}
function setupNotes(){
 document.addEventListener('selectionchange',updateFormat);
 for(const button of formatButtons){
  button.onmousedown=e=>e.preventDefault();
  button.onclick=()=>formatNotes(button.dataset.command);
 }
 editor.onclick=e=>{
  const item=e.target.closest('ul[data-tasks]>li');
  if(item&&e.clientX<item.getBoundingClientRect().left)toggleTask(item);
 };
 editor.ondrop=e=>e.preventDefault();
 editor.onpaste=e=>{
  e.preventDefault();
  formatNotes('insertText',e.clipboardData.getData('text/plain'));
 };
 editor.onkeydown=e=>{
  if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&currentBlock('blockquote')?.textContent===''){
   e.preventDefault();
   formatNotes('blockquote');
   return;
  }
  if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){
   const item=currentBlock('ul[data-tasks]>li');
   if(item){e.preventDefault();toggleTask(item);}
   return;
  }
  if(e.isComposing||e.ctrlKey||e.metaKey||e.altKey)return;
  const selection=getSelection(),node=selection.anchorNode;
  if(!selection.isCollapsed||node?.nodeType!==Node.TEXT_NODE)return;
  const offset=selection.anchorOffset;
  const before=node.data.slice(0,offset);
  const shortcuts={'-':'insertUnorderedList','*':'insertUnorderedList','+':'insertUnorderedList','1.':'insertOrderedList','[]':'tasks','[ ]':'tasks','- [ ]':'tasks','#':'h3','##':'h3','>':'blockquote'};
  if(e.key===' '&&Object.hasOwn(shortcuts,before)&&(!currentBlock('li')||shortcuts[before]==='tasks'&&!currentBlock('ul[data-tasks]'))){
   const line=node.parentElement.closest('div,p,li,h3,blockquote');
   const prefix=document.createRange();
   prefix.setStart(line,0);
   prefix.setEnd(node,offset);
   if(prefix.toString()!==before)return;
   e.preventDefault();
   selection.setBaseAndExtent(node,0,node,offset);
   formatNotes('delete');
   formatNotes(shortcuts[before]);
  }else if(e.key==='*'){
   const match=before.match(/\*\*([^*\n]+)\*$/)||before.match(/(?<!\*)\*([^*\n]+)$/);
   if(!match)return;
   e.preventDefault();
   const el=document.createElement(match[0].startsWith('**')?'b':'i');
   el.textContent=match[1];
   selection.setBaseAndExtent(node,match.index,node,offset);
   formatNotes('insertHTML',el.outerHTML);
   const command=el.localName==='b'?'bold':'italic';
   if(document.queryCommandState(command))formatNotes(command);
  }
 };
 editor.oninput=e=>{
  if(e.inputType==='insertParagraph')currentBlock('ul[data-tasks]>li')?.removeAttribute('data-done');
  storeNotes();
 };
}
function setupPatchChecks(instance){
 if(!instance)return;
 const info=$('patch-info'),settings=$('settings');
 const labels={
  checking:'Проверяю GitHub…',testing:'Проверяю новый патч…',
  current:'Установлена последняя версия',updated:'Перезапускаю трекер…',
  offline:'GitHub недоступен. Повторю через 15 минут.',
  dirty:'Обновление на паузе из-за локальных изменений.',
  diverged:'Ветки разошлись. Нужна ручная синхронизация.',
  branch:'Для обновлений нужна ветка main из btldn/witcher-live.',
  git:'Для обновлений нужен Git и доступ к репозиторию.',
  failed:'Патч не прошёл проверку или установку. Повторю позже.',
  archive:'Версия из архива. Для автообновлений нужен git clone.',
  disabled:'Автообновление программы выключено.',
  restart:'Патч загружен. Перезапусти трекер.'
 };
 let pending=false,timer;
 async function check(){
  if(pending||serverStopped||shuttingDown||document.hidden)return;
  pending=true;
  let delay=60000;
  try{
   const response=await fetch('/api/health',{cache:'no-store',signal:AbortSignal.timeout(4000)});
   if(!response.ok)return;
   const health=await response.json();
   if(serverStopped||shuttingDown||health.app!=='witcher3-checklist')return;
   if(health.instance&&health.instance!==instance){
    // Avoid interrupting an edit, dialog or save import.
    if(document.querySelector('dialog[open]')||document.activeElement?.isContentEditable||busy){
     info.textContent='Патч установлен. Страница обновится после закрытия окна или завершения ввода.';
     delay=4000;
     return;
    }
    try{sessionStorage.setItem('witcher3-after-update',JSON.stringify({region:current,section:groups[selected]?.title,hide}));}catch{}
    location.reload();
    return;
   }
   const {version,status,checkedAt}=health.update||{};
   const time=checkedAt?new Date(checkedAt).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'}):'';
   info.textContent=['Witcher Live',version,labels[status],time].filter(Boolean).join(' · ');
   if(settings.open&&['checking','testing','updated'].includes(status))delay=2000;
  }catch{info.textContent='Проверю версию при подключении к серверу.';}
  finally{
   pending=false;clearTimeout(timer);
   if(!serverStopped&&!document.hidden)timer=setTimeout(check,delay);
  }
 }
 document.addEventListener('visibilitychange',check);
 settings.addEventListener('toggle',()=>{if(settings.open)check();});
 check();
}
function setupAutoRefresh(){
 const toggle=$('auto-refresh');
 const key='witcher3-auto-refresh';
 let timer;
 stopAutoRefresh=()=>clearInterval(timer);
 try{toggle.checked=localStorage.getItem(key)!=='false';}catch{}
 function schedule(){
  clearInterval(timer);
  if(toggle.checked)timer=setInterval(()=>refresh(true),60000);
 }
 toggle.onchange=()=>{
  schedule();
  try{localStorage.setItem(key,String(toggle.checked));}catch{}
 };
 schedule();
}
async function init(){
 $('shutdown').onclick=shutdownServer;
 const response=await fetch('/api/checklist',{signal:AbortSignal.timeout(6000)});if(!response.ok)throw Error('Не удалось загрузить список.');const data=await response.json();catalog=data.groups;
 if(!Array.isArray(catalog)||!catalog.some(group=>group.region===home)){
  throw Error('Сервер загрузил старый список заданий. После перезапуска трекера обнови страницу.');
 }
 powerTotals=data.powerTotals||{};
 progressRules=data.progressRules||{};
 questHints=data.questHints||{};
 questMapData=data.questMaps;
 achievementGuides=data.achievementGuides||{};
 gwentBook=data.gwent||null;
 storyQuests=data.storyQuests||[];
 deadlineRules=data.questDeadlines||[];
 chainModel=QuestChains.create(catalog,data.questChains||[]);

 for(const [id,name] of Object.entries(regions)){
  const button=document.createElement('button');
  const label=document.createElement('span');
  const check=document.createElement('span');
  check.className='region-check';
  check.hidden=true;
  check.textContent='✓';
  check.title='Регион завершён';
  check.setAttribute('role','img');
  check.setAttribute('aria-label',check.title);
  label.textContent=name;
  button.append(label);
  button.dataset.region=id;
  if(id==='toussaint'||id==='hearts'){
   const badge=document.createElement('span');
   badge.className='dlc';
   badge.textContent='DLC';
   button.append(badge);
  }
  button.append(check);
  button.onclick=()=>{
   const fromMap=regionAnchor?.id==='world-region';
   $('regions').hidePopover();
   switchRegion(id);
   $(fromMap?'world-region':'region-name')?.focus({preventScroll:fromMap});
  };
  $('regions').append(button);
 }
 const menu=$('regions');
 let regionAnchor;
 function positionMenu(){
  const rect=(regionAnchor?.isConnected?regionAnchor:$('region-name')).getBoundingClientRect();
  const width=menu.offsetWidth||Math.min(300,innerWidth*.92);
  menu.style.left=Math.max(8,Math.min(innerWidth-width-8,rect.left+(rect.width-width)/2))+'px';
  menu.style.top=Math.max(8,Math.min(innerHeight-menu.offsetHeight-8,rect.bottom+8))+'px';
 }
 menu.onbeforetoggle=e=>{
  if(e.newState!=='open')return;
  regionAnchor=e.source||(document.activeElement?.id==='world-region'?document.activeElement:$('region-name'));
  updateRegionChecks();
  positionMenu();
 };
 menu.ontoggle=()=>{if(menu.matches(':popover-open'))positionMenu();};
 window.addEventListener('resize',positionMenu);
 let preferred;
 try{preferred=localStorage.getItem('witcher3-selected-region');}catch{}
 let resume;
 try{
  resume=JSON.parse(sessionStorage.getItem('witcher3-after-update'));
  sessionStorage.removeItem('witcher3-after-update');
 }catch{}
 if(resume&&Object.hasOwn(regions,resume.region))preferred=resume.region;
 switchRegion(!location.hash.startsWith('#import=')&&Object.hasOwn(regions,preferred)?preferred:home);
 if(resume){
  const index=groups.findIndex(group=>group.title===resume.section);
  if(index>=0)selected=index;
  hide=resume.hide===true;
  $('filter').setAttribute('aria-pressed',String(hide));
 }
 if(location.hash.startsWith('#import=')){
  try{importMarks(JSON.parse(decodeURIComponent(location.hash.slice(8))));}catch(error){alert('Не удалось перенести отметки: '+error.message);}
  history.replaceState(null,'',location.pathname);
 }
 loadNotes();showMarkers();
 $('refresh').onclick=()=>refresh();
 $('filter').onclick=()=>{hide=!hide;$('filter').setAttribute('aria-pressed',String(hide));render();};
 setupNotes();
 $('export').onclick=()=>{const blob=new Blob([JSON.stringify({schema:4,region:current,exportedAt:new Date().toISOString(),...state},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='Ведьмак 3 — '+regions[current]+' — мои отметки.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);};
 $('import').onclick=()=>$('file').click();
 $('file').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;if(file.size>2000000)throw Error('Файл слишком большой.');const data=JSON.parse(await file.text());importMarks(data);loadNotes();showMarkers();render();}catch(error){alert('Не удалось загрузить отметки: '+error.message);}finally{e.target.value='';}};
 setupAutoRefresh();
 setupPatchChecks(data.instance);
 render();await refresh();
}
async function openJournal(){
 const loader=$('loader'),main=document.querySelector('main');
 main.inert=true;
 const recap=window.playRecap?.(loader);
 const loaded=new Promise(resolve=>window.addEventListener('load',resolve,{once:true}));
 const ready=init().then(()=>Promise.all([loaded,document.fonts.ready])).catch(error=>{
  $('connection').className='connection error';
  $('connection').textContent=error.message;
 });
 await Promise.race([ready,new Promise(resolve=>setTimeout(resolve,2500))]);
 await recap;
 main.inert=false;
 loader.classList.add('ready');
 setTimeout(()=>loader.remove(),250);
}
openJournal();

function setupPlayTimer(){
 const key='witcher3-playtime-v1';
 const clock=$('play-clock'), toggle=$('play-toggle'), reset=$('play-reset');
 const onExit=$('time-exit'), afk=$('time-afk'), status=$('time-status');
 let elapsed=0, started=null, skipped=0, pausedAt=null, interval, pollTimer, revision=0;
 function total(now=Date.now()){
  return elapsed+(started===null?0:Math.max(0,(pausedAt??now)-started-skipped));
 }
 const dayDialog=$('play-days'),dayButton=$('play-open'),list=$('day-list');
 const shortDate=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long'});
 const fullDate=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric'});
 let history=PlayDays.restore(),displayDay=null;
 function showDays(now,overall){
  const today=new Date(now),id=PlayDays.key(today);
  if(displayDay===id&&$('day-total').textContent===overall)return;
  const days=PlayDays.snapshot(history,pausedAt??now);
  $('today-time').textContent=PlayDays.format(days[id]||0);
  $('day-total').textContent=overall;
  if(displayDay===id)return;
  displayDay=id;
  const yesterday=new Date(now);
  yesterday.setDate(today.getDate()-1);
  const previous=PlayDays.key(yesterday);
  $('today-date').dateTime=id;
  $('today-date').textContent=fullDate.format(today);
  const rows=[];
  for(const key of Object.keys(days).sort().reverse()){
   if(key===id)continue;
   const date=new Date(key+'T12:00:00');
   const label=document.createElement('time'),value=document.createElement('span');
   label.dateTime=key;
   label.textContent=key===previous?'Вчера, '+shortDate.format(date):
    (date.getFullYear()===today.getFullYear()?shortDate:fullDate).format(date);
   value.textContent=PlayDays.format(days[key]);
   const row=document.createElement('li');
   row.className='day-line';
   row.append(label,value);
   rows.push(row);
  }
  list.replaceChildren(...rows);
  list.hidden=!rows.length;
  $('day-note').hidden=Object.values(days).reduce((sum,time)=>sum+time,0)===total(now);
 }
 dayButton.onclick=()=>{
  dayDialog.showModal();
  render();
  list.scrollTop=0;
 };
 dayDialog.addEventListener('close',render);
 function tick(){
  const now=Date.now(),text=PlayDays.format(total(now));
  if(clock.textContent!==text||!dayButton.hasAttribute('aria-label')){
   clock.textContent=text;
   $('time-current').textContent=text;
   dayButton.setAttribute('aria-label','Время по дням. Всего '+text);
  }
  if(dayDialog.open)showDays(now,text);
 }
 function render(){
  clearInterval(interval);
  displayDay=null;
  tick();
  const running=started!==null&&pausedAt===null;
  if(running||dayDialog.open)interval=setInterval(tick,running?250:1000);
  dayButton.parentElement.classList.toggle('running',running);
  $('play-afk').hidden=pausedAt===null;
  toggle.textContent=started!==null?'Стоп':elapsed?'Дальше':'Старт';
  reset.disabled=started!==null || (!elapsed&&!Object.keys(history.days).length);
  $('afk-hint').hidden=!afk.checked;
 }
 function message(text){
  if(status.textContent!==text)status.textContent=text;
  status.hidden=!text;
 }
 function load(){
  try{
   const state=JSON.parse(localStorage.getItem(key));
   history=PlayDays.restore(state??{});
   elapsed=state?.elapsed??0;
   started=state?.started??null;
   skipped=state?.skipped??0;
   pausedAt=state?.pausedAt??null;
   onExit.checked=state?.exit!==false;
   afk.checked=state?.afk!==false;
  }catch{}
  render();
  schedule();
 }
 function save(){
  render();
  try{localStorage.setItem(key,JSON.stringify({elapsed,started,skipped,pausedAt,
   days:history.days,dayStart:history.from,exit:onExit.checked,afk:afk.checked}));}
  catch{clock.title='Время сохранится только до закрытия страницы';}
 }
 function request(params){
  return fetch('/api/playtime?'+new URLSearchParams(params),{
   method:'POST',headers:{'X-Checklist-Action':'playtime'},signal:AbortSignal.timeout(6000)
  });
 }
 function rebase(next,keepPause=false,end=next??Date.now(),adjustment=0){
  PlayDays.finish(history,pausedAt??end,next);
  if(adjustment)PlayDays.adjust(history,end,adjustment);
  if(started!==null&&started!==next)request({started}).catch(()=>{});
  started=next;
  skipped=0;
  pausedAt=keepPause?next:null;
  save();
  schedule();
 }
 function schedule(){
  clearTimeout(pollTimer);
  const current=++revision;
  message('');
  if(started===null||(!onExit.checked&&!afk.checked)||serverStopped)return;
  async function poll(){
   let delay=4000;
   try{
    const response=await request({started,exit:+onExit.checked,afk:+afk.checked,skipped,pausedAt:pausedAt??''});
    if(!response.ok)throw Error();
    const result=await response.json();
    if(current!==revision)return;
    if(!Number.isSafeInteger(result?.skipped)||result.skipped<0||
       (result.pausedAt!==null&&!Number.isSafeInteger(result.pausedAt))||
       (result.stoppedAt!==null&&!Number.isSafeInteger(result.stoppedAt)))throw Error();
    const changed=skipped!==result.skipped||pausedAt!==result.pausedAt;
    if(result.skipped>skipped)PlayDays.resume(history,result.breaks||[]);
    skipped=result.skipped;
    pausedAt=result.pausedAt;
    if(result.stoppedAt!==null){
     elapsed=total(result.stoppedAt);
     rebase(null,false,result.stoppedAt);
     message('Игра закрыта. Чтобы продолжить отсчёт, нажми «Дальше».');
     return;
    }
    if(changed)save();
    if(result.status==='unavailable')message('Windows не ответила. Управляй таймером вручную.');
    else if(pausedAt!==null)message('Таймер на паузе из-за бездействия.');
    else if(result.status==='waiting')message('Жду запуска игры. Таймер уже идёт.');
    else message('');
    if(result.status==='starting')delay=1000;
   }catch{
    if(current===revision)message('Нет связи с сервером. Проверь таймер вручную.');
    delay=12000;
   }
   if(current===revision&&!serverStopped)pollTimer=setTimeout(poll,delay);
  }
  poll();
 }
 onExit.onchange=afk.onchange=()=>{
  const now=Date.now();
  elapsed=total(now);
  rebase(started===null?null:now,afk.checked&&pausedAt!==null);
 };
 const form=$('time-edit'), open=$('time-open');
 const fields=[$('time-hours'),$('time-minutes'),$('time-seconds')];
 const units=[3600,60,1];
 let initial, repeat;
 function draft(){
  return fields.reduce((sum,input,i)=>sum+Number(input.value)*units[i],0);
 }
 function display(seconds){
  fields.forEach((input,i)=>{
   const value=Math.floor(seconds/units[i]);
   input.value=String(i?value%60:value).padStart(2,'0');
   if(i===0)input.classList.toggle('long-hours',input.value.length>4);
  });
 }
 function stopRepeat(){
  clearTimeout(repeat);
 }
 function closeEditor(){
  stopRepeat();
  form.hidden=true;
  open.setAttribute('aria-expanded','false');
  if($('settings').open)open.focus();
 }
 open.onclick=()=>{
  if(!form.hidden)return closeEditor();
  initial=Math.floor(total()/1000);
  display(initial);
  form.hidden=false;
  open.setAttribute('aria-expanded','true');
  fields[0].select();
 };
 fields.forEach((input,i)=>{
  if(i===0)input.oninput=()=>input.classList.toggle('long-hours',input.value.length>4);
  input.onfocus=()=>input.select();
  for(const button of input.parentElement.querySelectorAll('button')){
   const delta=Number(button.dataset.step)*units[i];
   function step(){
    if(form.reportValidity())display(Math.max(0,Math.min(3599999999,draft()+delta)));
   }
   button.onclick=e=>{if(e.detail===0)step();};
   button.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    button.setPointerCapture(e.pointerId);
    stopRepeat();
    step();
    let delay=180;
    function again(){
     step();
     delay=Math.max(55,delay-15);
     repeat=setTimeout(again,delay);
    }
    repeat=setTimeout(again,450);
   };
   button.onlostpointercapture=button.onpointercancel=button.onpointerup=stopRepeat;
  }
 });
 window.addEventListener('blur',stopRepeat);
 $('settings').addEventListener('close',closeEditor);
 $('settings').addEventListener('cancel',event=>{
  if(!form.hidden){event.preventDefault();closeEditor();}
 });
 $('time-cancel').onclick=closeEditor;
 form.onsubmit=event=>{
  event.preventDefault();
  const now=Date.now(),before=total(now);
  elapsed=Math.max(0,before+(draft()-initial)*1000);
  rebase(started===null?null:now,pausedAt!==null,now,elapsed-before);
  closeEditor();
 };
 toggle.onclick=()=>{
  if(started===null)rebase(Date.now());
  else{
   const now=Date.now();
   elapsed=total(now);
   rebase(null,false,now);
  }
 };
 reset.onclick=()=>{
  if(!confirm('Сбросить общее время в игре и историю по дням?'))return;
  history=PlayDays.restore();
  elapsed=0;
  rebase(null);
 };
 window.addEventListener('storage',event=>{
  if(event.key===key || event.key===null) load();
 });
 document.addEventListener('visibilitychange',()=>{
  tick();
  if(!document.hidden&&started!==null)schedule();
 });
 load();
}
setupPlayTimer();
