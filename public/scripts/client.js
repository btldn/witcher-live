'use strict';
const home='white-orchard';
let current=home, catalog=[], sections=[];
function storageKey(region=current){return 'witcher3-checklist-'+region+'-live-v1';}
let markerTotals={},powerTotals={};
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
 if(id==='power')return live?.states.powerByRegion?.[region]??(region===home?live?.states.power:null);
 return live?.states[id];
}
function showMarkers(){
 const stats=live?.markers?.[current];
 const total=stats?.total??markerTotals[current];
 $('marker-count').textContent=(stats?.cleared??'—')+' из '+(total??'—');
}
function switchRegion(id){
 current=id;
 sections=catalog.filter(group=>group.region===id);
 selected=id===home?Math.max(0,sections.findIndex(group=>group.title==='Дополнительные задания')):0;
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
const $=id=>document.getElementById(id);
const locations={fire:'Кузнец Вилли в деревне Белый Сад.',missing:'Доска объявлений или Дуни в Разграбленной деревне.',well:'Доска объявлений и Одолан в Белом Саду.',pan:'Старушка у запертой хижины на берегу, северо-западнее корчмы.',cargo:'Торговец у дороги через болота в сторону нильфгаардского гарнизона.',healing:'У Томиры, по мере продвижения местного сюжета.',dirty:'Поиски сокровищ при исследовании карты.',gold:'Поиски сокровищ при исследовании карты.',temeria:'Поиски сокровищ при исследовании карты.',viper:'Найти оба чертежа мечей.'};
function sanitize(value,itemsForRegion=items){
 if(!value||typeof value!=='object')throw Error('Это не файл отметок.');
 const manual={};
 if(value.manual&&typeof value.manual==='object'&&!Array.isArray(value.manual)){
  // Keep older manual marks for global achievements without counting them locally.
  const globalItems=catalog.find(group=>group.region===null)?.items??[];
  for(const [id] of [...itemsForRegion,...globalItems])if(typeof value.manual[id]==='boolean')manual[id]=value.manual[id];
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
 return entries.length>0&&entries.every(item=>checkedInRegion(item,region,manual));
}
function updateRegionChecks(){
 for(const button of $('regions').children){
  button.querySelector('.region-check').hidden=!regionComplete(button.dataset.region);
 }
}
function restoreFocus(id){const input=document.querySelector('[data-id="'+id+'"]');if(input)input.focus();else $('filter').focus();}
let selected=0;
function setupJournal(){
 const categories={
  'Дополнительные задания':['fire','Задания'],
  'Ведьмачьи заказы':['well','Задания'],
  'Охота за сокровищами':['dirty','Исследование'],
  'Чертежи':['viper','Исследование'],
  'Находки':['skull','Исследование'],
  'Гвинт':['scholar','Коллекция'],
  'Достижения':['achievement','Коллекция'],
  'Мои заметки':['notes','Личное']
 };
 const icons={
  fire:'M6 3h13a2 2 0 0 1 2 2v2h-4m2-4a2 2 0 0 0-2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2h10v2a2 2 0 0 0 2 2M6 17V3m3 5h5m-5 4h4',
  well:'M8 14 17 3l4-1-1 5L10 16M5 11l8 8m-5-3-5 5m-1-2 3 3',
  dirty:'M3 11V8q0-4 4-4h10q4 0 4 4v12H3v-9h18M7 4v16M17 4v16M11 11v4h2v-4',
  viper:'M3 5h14v16H3zM7 9h6m-6 4h3m-3 4h6M7 5V2h14v15h-4',
  scholar:'M4 7h12v15H4zM8 7l1-5 12 2-2 15-3-1M10 10l3 4-3 4-3-4z',
  skull:'M12 2l2 7 7 3-7 2-2 8-2-8-7-2 7-3zM4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  achievement:'M7 3h10v5q0 7-5 7T7 8zM7 5H3q0 7 5 7m9-7h4q0 7-5 7m-4 3v5m-5 1h10',
  notes:'M3 21 17 7M7 17Q5 5 22 2l-2 7-5 2h4q-3 6-12 6Z'
 };
 let previousHeading;
 groups=[...sections,{title:'Мои заметки',items:[]}].map((section,index)=>{
  const {title}=section;
  const [icon,sectionTitle]=categories[title];
  const button=document.createElement('button');
  const count=document.createElement('small');
  button.append($('category-frame').content.cloneNode(true),title,count);
  button.querySelector('.category-icon path').setAttribute('d',icons[icon]);
  button.onclick=()=>{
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
function render(){
 if($('regions').matches(':popover-open'))updateRegionChecks();
 const root=$('groups');
 root.replaceChildren();
 const done=items.filter(isChecked).length;
 const notes=selected===groups.length-1;
 $('notes').hidden=$('format').hidden=!notes;
 $('filter').hidden=notes;
 document.querySelector('.notice').hidden=current!==home||groups[selected].title!=='Дополнительные задания';
 $('heading').textContent=groups[selected].title;
 groups.forEach(({button,count,items},index)=>{
  button.setAttribute('aria-current',String(index===selected));
  count.textContent=items.length?items.filter(isChecked).length+' / '+items.length:'';
 });
 const group=groups[selected];
 const section=document.createElement('section');
 const header=document.createElement('header');
  if(group.note){const p=document.createElement('p');p.textContent=group.note;header.append(p);}section.append(header);
  let visible=0,hasLockedStory=false;
  for(const item of group.items){
   const [id,title,originalDetail]=item,checked=isChecked(item),status=itemStatus(id);
   if(!checked&&storyAchievements.has(id)){hasLockedStory=true;continue;}
   if(hide&&checked)continue;
   visible++;
   const row=document.createElement('div');row.className='row'+(checked?' done':'');
   const field=document.createElement('label');field.className='field';
   const input=document.createElement('input');input.type='checkbox';input.checked=checked;input.dataset.id=id;
   if(status?.steam)input.disabled=true;
   input.onchange=()=>{state.manual[id]=input.checked;save();render();restoreFocus(id);};
   const content=document.createElement('span'),name=document.createElement('span'),tag=document.createElement('span'),sub=document.createElement('span');name.className='title';name.textContent=title;
   const unknown=!status||status.done===null;tag.className='badge'+(status?.status==='failed'?' failed':unknown?' unknown':status.status==='active'?' in-progress':status.done?' complete':' neutral');
   const manual=hasManual(id);
   tag.textContent=status?.status==='unknown'&&id!=='power'?'Ручная проверка':status?.label||'Проверка…';
   if(!unknown)tag.title=status.steam?'Steam':'В сохранении';
   if(manual&&!unknown&&checked!==status.done)tag.textContent='В игре · '+tag.textContent;
   content.append(name,tag);
   if(item[5]){
    if(id.startsWith('quest-')&&!status?.done)sub.textContent=originalDetail;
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
   else sub.textContent=originalDetail;
   if(sub.textContent){
    sub.className='detail';
    content.append(sub);
   }
   field.append(input,content);
   row.append(field);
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
    reset.onclick=()=>{delete state.manual[id];save();render();restoreFocus(id);};
    row.append(reset);
   }
   section.append(row);
  }
 root.append(section);
 $('empty').hidden=notes||visible>0||hasLockedStory;
 $('counter').hidden=$('progress').hidden=!items.length;
 $('counter').textContent=done+' из '+items.length+' отмечено';
 $('progress').max=items.length||1;
 $('progress').value=done;
}
const regions={
 'white-orchard':'Белый Сад',wyzima:'Вызима',
 velen:'Велен',novigrad:'Новиград',shared:'Велен и Новиград',
 skellige:'Скеллиге','kaer-morhen':'Каэр Морхен',
 island:'Остров Туманов',spiral:'Между мирами',
 hearts:'Каменные сердца',toussaint:'Туссент'
};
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
 if(busy)return;busy=true;
 if(!background){
 $('refresh').disabled=true;$('refresh').textContent='Проверяю…';$('refresh').setAttribute('aria-busy','true');
 $('connection').className='connection waiting';$('connection').textContent='Проверяю последнее сохранение…';
 }
 try{
  const response=await fetch('/api/state'+(choice?'?steam='+encodeURIComponent(choice):''),{cache:'no-store',signal:AbortSignal.timeout(6000)});if(!response.ok)throw Error('HTTP '+response.status);const result=await response.json();
  if(choice!==steamChoice)return;
  const steamChanged=updateSteam(result.steam);
  if(steamChanged)render();
  markerTotals=result.markerTotals||{};
  const good=result.connection==='ok'?result:result.lastGood;
  if(!good)showMarkers();
  if(good){live=good;showSave(good,result.connection!=='ok');if(good.revision!==lastRevision){const focused=document.activeElement?.dataset?.id;lastRevision=good.revision;render();if(focused)restoreFocus(focused);}}
  $('connection').className='connection '+(result.connection==='ok'?'':result.connection==='waiting'?'waiting':'error');
  $('connection').textContent=result.connection==='ok'?'Проверено в '+new Intl.DateTimeFormat('ru-RU',{timeStyle:'medium',timeZone:'Europe/Moscow'}).format(new Date(result.checkedAt))+'':result.message+(good?' Показаны данные предыдущего сохранения.':'');
 }catch(error){$('connection').className='connection error';$('connection').textContent='Сервис недоступен. Запусти «start.cmd» и нажми «Обновить».';if(live)showSave(live,true);}
 finally{busy=false;if(choice!==steamChoice)queueMicrotask(()=>refresh(true));if(!background){$('refresh').disabled=false;$('refresh').textContent='Обновить';$('refresh').setAttribute('aria-busy','false');}}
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
function setupAutoRefresh(){
 const toggle=$('auto-refresh');
 const key='witcher3-auto-refresh';
 let timer;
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
 const response=await fetch('/api/checklist',{signal:AbortSignal.timeout(6000)});if(!response.ok)throw Error('Не удалось загрузить список.');const data=await response.json();catalog=data.groups;
 if(!Array.isArray(catalog)||!catalog.some(group=>group.region===home)){
  throw Error('Сервер загрузил старый список заданий. После перезапуска трекера обнови страницу.');
 }
 powerTotals=data.powerTotals||{};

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
   $('regions').hidePopover();
   switchRegion(id);
   $('region-name').focus();
  };
  $('regions').append(button);
 }
 const menu=$('regions');
 function positionMenu(){
  const rect=$('region-name').getBoundingClientRect();
  const width=menu.offsetWidth||Math.min(300,innerWidth*.92);
  menu.style.left=Math.max(8,Math.min(innerWidth-width-8,rect.left+(rect.width-width)/2))+'px';
  menu.style.top=Math.max(8,Math.min(innerHeight-menu.offsetHeight-8,rect.bottom+8))+'px';
 }
 menu.onbeforetoggle=e=>{if(e.newState==='open'){updateRegionChecks();positionMenu();}};
 menu.ontoggle=()=>{if(menu.matches(':popover-open'))positionMenu();};
 window.addEventListener('resize',positionMenu);
 let preferred;
 try{preferred=localStorage.getItem('witcher3-selected-region');}catch{}
 switchRegion(!location.hash.startsWith('#import=')&&Object.hasOwn(regions,preferred)?preferred:home);
 if(location.hash.startsWith('#import=')){
  try{importMarks(JSON.parse(decodeURIComponent(location.hash.slice(8))));}catch(error){alert('Не удалось перенести отметки: '+error.message);}
  history.replaceState(null,'',location.pathname);
 }
 loadNotes();showMarkers();
 $('refresh').onclick=()=>refresh();
 $('filter').onclick=()=>{hide=!hide;$('filter').textContent=hide?'Показать всё':'Скрыть выполненные';$('filter').setAttribute('aria-pressed',String(hide));render();};
 setupNotes();
 $('export').onclick=()=>{const blob=new Blob([JSON.stringify({schema:4,region:current,exportedAt:new Date().toISOString(),...state},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='Ведьмак 3 — '+regions[current]+' — мои отметки.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);};
 $('import').onclick=()=>$('file').click();
 $('file').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;if(file.size>2000000)throw Error('Файл слишком большой.');const data=JSON.parse(await file.text());importMarks(data);loadNotes();showMarkers();render();}catch(error){alert('Не удалось загрузить отметки: '+error.message);}finally{e.target.value='';}};
 setupAutoRefresh();
 render();await refresh();
}
async function openJournal(){
 const loader=$('loader'),main=document.querySelector('main');
 main.inert=true;
 const loaded=new Promise(resolve=>window.addEventListener('load',resolve,{once:true}));
 const ready=init().then(()=>Promise.all([loaded,document.fonts.ready])).catch(error=>{
  $('connection').className='connection error';
  $('connection').textContent=error.message;
 });
 await Promise.race([ready,new Promise(resolve=>setTimeout(resolve,2500))]);
 main.inert=false;
 loader.classList.add('ready');
 setTimeout(()=>loader.remove(),250);
}
openJournal();

function setupPlayTimer(){
 const key='witcher3-playtime-v1';
 const clock=$('play-clock'), toggle=$('play-toggle'), reset=$('play-reset');
 let elapsed=0, started=null, interval;
 function total(now=Date.now()){
  return elapsed+(started===null?0:Math.max(0,now-started));
 }
 function tick(){
  const seconds=Math.floor(total()/1000);
  clock.textContent=[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60]
   .map(n=>String(n).padStart(2,'0')).join(':');
  $('time-current').textContent=clock.textContent;
 }
 function render(){
  clearInterval(interval);
  tick();
  if(started!==null) interval=setInterval(tick,250);
  clock.parentElement.classList.toggle('running',started!==null);
  toggle.textContent=started!==null?'Стоп':elapsed?'Дальше':'Старт';
  reset.disabled=started!==null || !elapsed;
 }
 function load(){
  try{
   const state=JSON.parse(localStorage.getItem(key));
   elapsed=state?.elapsed??0;
   started=state?.started??null;
  }catch{}
  render();
 }
 function save(){
  render();
  try{localStorage.setItem(key,JSON.stringify({elapsed,started}));}
  catch{clock.title='Время сохранится только до закрытия страницы';}
 }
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
  const now=Date.now();
  elapsed=Math.max(0,total(now)+(draft()-initial)*1000);
  if(started!==null)started=now;
  save();
  closeEditor();
 };
 toggle.onclick=()=>{
  if(started===null) started=Date.now();
  else{
   elapsed=total();
   started=null;
  }
  save();
 };
 reset.onclick=()=>{
  if(!confirm('Сбросить накопленное время в игре?')) return;
  elapsed=0;
  save();
 };
 window.addEventListener('storage',event=>{
  if(event.key===key || event.key===null) load();
 });
 document.addEventListener('visibilitychange',tick);
 load();
}
setupPlayTimer();
