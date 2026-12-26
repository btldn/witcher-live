'use strict';
const Gwent=(()=>{
 const unique=values=>[...new Set(values)];
 const playerId=row=>'gwent-'+row.tag;
 const entryId=row=>row.kind==='random'?playerId(row):'gwent-source-'+encodeURIComponent(JSON.stringify([row.place,row.who,row.kind,row.tag]));
 function opponent(snapshot,tag){
  if(!snapshot)return {status:'unknown',done:null,label:'Нет данных о награде'};
  const done=snapshot.players.includes(tag);
  return {status:done?'done':'not-done',done,label:done?'Награда получена':'Нет отметки о награде'};
 }
 function model(book,region,snapshot,isChecked){
  const count=id=>snapshot?.copies[id]||0;
  const has=id=>count(id)>0;
  const local=region==='shared'?[...book.areas.velen,...book.areas.novigrad]:book.areas[region]||[];
  const places=new Map(),origins=new Map();
  for(const [area,rows] of Object.entries(book.areas)){
   for(const row of rows)for(const id of row.cards||[]){
    if(!origins.has(id))origins.set(id,[]);
    origins.get(id).push({area,place:row.place,who:row.who});
   }
  }
  const rewards=new Set(snapshot?.rewards||[]);
  const players=new Set(snapshot?.players||[]);
  const randomLeft=book.pool.filter(([key])=>!rewards.has(key));
  const closed=snapshot&&randomLeft.length===0;
  for(const row of local){
   if(row.ifReward&&!players.has(row.tag))continue;
   if(!places.has(row.place))places.set(row.place,[]);
   const done=row.kind==='random'?closed||isChecked([playerId(row)]):
    row.kind==='deck'?snapshot?.deck:row.kind==='match'?players.has(row.tag):row.cards.every(has);
   places.get(row.place).push({...row,done});
  }
  const fixed=unique(local.flatMap(r=>r.cards||[]));
  const matches=local.filter(r=>r.kind==='match');
  const meter=ids=>({done:ids.filter(has).length,total:ids.length});
  return {places,origins,randomLeft,closed,has,count,base:meter(book.base),local:matches.length?
   {done:matches.filter(r=>players.has(r.tag)).length,total:matches.length}:meter(fixed),
   hasRandom:local.some(r=>r.kind==='random'),matches:matches.length>0};
 }
 function el(tag,cls,text){
  const node=document.createElement(tag);node.className=cls;
  if(text!==undefined)node.textContent=text;return node;
 }
 const note=text=>el('p','gw-note',text);
 const counter=text=>el('span','chain-count',text);
 const actions={win:'Выиграть',match:'Выиграть',shop:'Купить',loot:'Найти',quest:'Награда',deck:'Стартовая колода'};
 let selectedView='cards';
 function switcher(section,items,isChecked,refresh){
  const controls=el('div','gw-switch');
  controls.setAttribute('role','group');controls.setAttribute('aria-label','Разделы Гвинта');
  const progress=items.filter(isChecked).length+' / '+items.length;
  for(const [key,label] of [['cards','Карты и игроки'],['journal','Задания и отметки · '+progress]]){
   const btn=el('button','',label);
   btn.dataset.gwentView=key;btn.setAttribute('aria-pressed',String(selectedView===key));
   btn.onclick=()=>{
    if(selectedView===key)return;
    selectedView=key;refresh();
    document.querySelector('[data-gwent-view="'+key+'"]').focus({preventScroll:true});
    document.getElementById('pages').scrollTop=0;
   };
   controls.append(btn);
  }
  section.append(controls);return selectedView==='cards';
 }
 function render(section,{book,region,regions,snapshot,hide,disclosure,makeQuestRow,isChecked,journalTarget}){
  const root=el('div','gw');
  section.append(root);
  const m=model(book,region,snapshot,isChecked);
  const ratio=({done,total})=>(snapshot?done:'—')+' / '+total;
  function fold(key,title,total,preview,open=false){
   const {details,summary}=disclosure('gwent/'+region+'/'+key,'quest-chain gw-fold',open);
   summary.className='chain-summary';
   summary.append(el('span','chain-title',title),counter(total));
   if(preview)summary.append(el('span','chain-preview',preview));
   const body=el('div','chain-body');
   details.append(body);root.append(details);
   return body;
  }
  const top=el('div','gw-top');
  top.append(el('h3','gw-heading',m.matches?'Партии за колоду Скеллиге':'Виды карт в регионе'),el('strong','gw-number',ratio(m.local)));
  root.append(top);
  if(!snapshot)root.append(note('Коллекция пока не прочитана. Показаны места получения без отметок из сейва.'));
  else root.append(note(m.matches?'Засчитывается награда за партию с конкретным соперником. Стартовая колода учитывается отдельно.':
   'Галочка означает, что карта уже есть, независимо от места получения. В процент региона входят только задания и отметки.'));
  const library=fold('base','Коллекционер',ratio(m.base),'Основная игра · все регионы');
  library.append(note('Только карты с меткой коллекции в файлах игры. Например, Боец Синих Полосок в этот список не входит. Повторы считаются один раз, лидеры — по вариантам.'));
  const poolIds=new Set(book.pool.map(([,id])=>id));
  for(const id of [...book.base].sort((a,b)=>book.names[a].localeCompare(book.names[b],'ru'))){
   if(hide&&m.has(id))continue;
   const source=(m.origins.get(id)||[]).map(x=>regions[x.area]+' · '+x.place+' — '+x.who);
   if(poolIds.has(id))source.push('Случайная награда за победу');
   const entry=el('div','gw-entry');
   entry.append(card(id),note(source.join(' / ')));library.append(entry);
  }
  if(hide&&m.base.done===m.base.total)library.append(note('Все виды собраны.'));
  if(m.hasRandom){
   const remaining=m.randomLeft.length;
   const pool=fold('random','Случайные награды',ratio({done:book.pool.length-remaining,total:book.pool.length}),
    m.closed?'Все награды получены':'Общий запас для обычных соперников во всех регионах');
   pool.append(note('За первую победу игра выдаёт случайную карту из общего запаса. Сюда входят повторы и погода. Ручная отметка у игрока не меняет счётчик наград.'));
   const left={};for(const pair of m.randomLeft)(left[pair[1]]??=[]).push(pair);
   if(snapshot)pool.append(note(m.closed?'Новых карт за эти партии уже не будет.':'Осталось получить · '+Object.entries(left).map(([id,rows])=>book.names[id]+(rows.length>1?' ×'+rows.length:'')).sort((a,b)=>a.localeCompare(b,'ru')).join(', ')));
  }
  root.append(el('h3','gw-heading gw-places','Где получить'));
  if(m.hasRandom)root.append(note('Соперники отмечаются по полученной награде. Если игра не записала победу, отметь её вручную. Доступность партий зависит от сюжета.'));
  let shown=0;
  for(const [place,rows] of m.places){
   const visible=rows.filter(row=>!hide||!row.done);
   if(!visible.length)continue;
   const cards=unique(rows.flatMap(r=>r.cards||[])),missing=cards.filter(id=>!m.has(id));
   const random=rows.filter(r=>r.kind==='random'),left=random.filter(r=>!r.done).length;
   const matches=rows.filter(r=>r.kind==='match');
   const stats=[];
   if(matches.length)stats.push('Партии '+ratio({done:matches.filter(r=>r.done).length,total:matches.length}));
   else if(cards.length)stats.push('Карты '+ratio({done:cards.length-missing.length,total:cards.length}));
   if(random.length)stats.push(m.closed?'Запас исчерпан':'Игроки '+ratio({done:random.length-left,total:random.length}));
   if(!stats.length)stats.push(rows[0].done?'Получено':'Колода');
   const risk=visible.some(r=>r.risk&&!r.done);
   const preview=risk?'Можно пропустить · '+visible.filter(r=>r.risk&&!r.done).map(r=>r.who).join(', '):'';
   const body=fold('place/'+place,place,stats.join(' · '),preview,m.places.size===1);
   if(snapshot&&rows.every(row=>row.done)){
    const summary=body.previousElementSibling;
    summary.classList.add('gw-complete');
    summary.setAttribute('aria-label',[place,'Закрыто',...stats].join(', '));
   }
   if(risk)body.parentElement.classList.add('gw-risk');
   shown++;
   for(const row of visible.filter(r=>r.kind!=='random')){
    const entry=el('div','gw-entry');
    entry.id='entry-'+entryId(row);
    entry.tabIndex=-1;
    const title=el('div','gw-who',row.who);
    title.prepend(el('span','gw-action',actions[row.kind]));
    const mapButton=gwentMapButton(row);
    if(mapButton)title.append(mapButton);
    entry.append(title);
    if(row.kind==='match'||row.kind==='deck'){
     const prize=row.kind==='match'?book.names[row.cards[0]]:'Колода Скеллиге';
     entry.append(el('div','gw-card'+(row.done?' gw-got':''),prize+(row.done?' · получено':snapshot?' · нет отметки о выдаче':'')));
    }else{
     const list=el('div','gw-cards');
     for(const id of row.cards)if(!hide||!m.has(id))list.append(card(id));
     entry.append(list);
    }
    if(row.note&&(!row.done||!row.risk)){
     const hint=note(row.note);
     if(row.risk){hint.classList.add('gw-alert');hint.prepend('Можно пропустить. ')}
     entry.append(hint);
    }
    body.append(entry);
   }
   const players=visible.filter(r=>r.kind==='random');
   if(players.length){
    body.append(el('h4','gw-players','За случайную карту'));
    if(m.closed)body.append(note('Все случайные награды получены. Обычных игроков можно пропустить.'));
    for(const row of m.closed?players.filter(row=>entryId(row)===journalTarget):players){
     const entry=makeQuestRow([playerId(row),row.who,row.done?'':row.note||'']);
     const mapButton=gwentMapButton(row);
     if(mapButton){
      entry.classList.add('with-hint');
      entry.append(mapButton);
     }
     body.append(entry);
    }
   }
  }
  if(!shown)root.append(note('В этом списке больше нет неотмеченных мест.'));
  function card(id){
   const owned=m.has(id),copies=m.count(id);
   const chip=el('span','gw-card'+(owned?' gw-got':''),book.names[id]+(copies>1?' ×'+copies:''));
   if(owned)chip.setAttribute('aria-label',chip.textContent+' — есть в коллекции');
   return chip;
  }
 }
 return {model,opponent,render,switcher,entryId,setView:view=>{selectedView=view;}};
})();
if(typeof module!=='undefined')module.exports=Gwent;
