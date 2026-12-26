const {story,side}=journal;
const byId=id=>document.getElementById(id), list=byId('list');
const chains=side.filter(q=>q.steps), single=side.filter(q=>!q.steps);
const all=side.flatMap(q=>q.steps||q);
const changes=new Set(), opened=new Set(), hints=new Set(), future=new Set();
if(location.hash==='#tournaments'){
 const index=chains.findIndex(c=>c.name==='Кулачные турниры');
 opened.add(index);
}
let version=['v1','v2','v3'].includes(location.hash.slice(1))?location.hash.slice(1):'v2';
let plot=false, hide=false, reveal=false, filter='all', detail=null, lastScroll=0;
const state=q=>changes.has(q.id)?(q.state==='done'?'new':'done'):q.state;
const done=q=>state(q)==='done';
const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
const press=on=>' aria-pressed="'+on+'"';
const expand=on=>' aria-expanded="'+on+'"';
const btn=(key,label,attrs='')=>'<button data-k="'+key+'" '+attrs+'>'+label+'</button>';
const text=(cls,s)=>s?'<span class="'+cls+'">'+s+'</span>':'';
const risk=(q,common)=>q.deadline&&q.deadline!==common&&!done(q)?text('warn',icon('time')+'Можно пропустить'):'';
function row(q,common=null){
 const st=state(q), checked=done(q), manual=changes.has(q.id);
 const mark=plot?text('mark',checked?'✓':st==='active'?'◆':'◇'):btn('m'+q.id,checked?'◆':'◇','class="mark" aria-label="Отметка · '+q.name+'"'+press(checked));
 let status=manual?(checked?'Отмечено вручную':'Отметка снята вручную'):q.status||({active:'В процессе',done:'Завершено',future:'Не открыто'}[st]);
 if(!manual&&version==='v2'&&common===null&&['Завершено','Не начато','В процессе','Не открыто'].includes(status))status='';
 const hint=hints.has(q.id)?text('hint',q.hint.replace(/^Где взять/,'').replace(/\.([А-ЯЁ«])/g,'. $1')):'';
 const pin=q.hint?btn('h'+q.id,icon('pin'),'class="pin" aria-label="Где взять · '+q.name+'"'+expand(hints.has(q.id))):'';
 const copy=text('name',q.name)+text('meta',text('',status)+risk(q,common))+text('note',!checked&&q.deadline!==common?q.deadline:'')+text('note',!checked?q.detail:'')+hint;
 return '<div class="row '+st+'">'+mark+text('copy',copy)+pin+'</div>';
}
function elsewhere(q){
 const [mark,label]=({'not-started':['◇','Не начато'],active:['◆','В процессе'],done:['✓','Завершено'],failed:['×','Провалено']})[q.state]||['?','Статус неизвестен'];
 return '<div class="elsewhere '+q.state+'" title="'+label+'"><span role="img" aria-label="'+label+'">'+mark+'</span><span>'+q.region+' · '+q.name+'</span></div>';
}
function chain(c){
 const n=chains.indexOf(c), open=version==='v3'?detail===c:opened.has(n);
 const steps=c.steps.filter(q=>!hide||!done(q));
 const next=steps.find(q=>state(q)==='active')||steps.find(q=>!done(q)&&q.state!=='future');
 const count=c.steps.filter(done).length, complete=count===c.steps.length;
 const deadline=complete?'':c.deadline;
 const info=complete?'Завершено':open?'':next?'Текущий шаг · '+next.name:'Остались продолжения';
 const current=version==='v2'&&next;
 const copy=current
  ?(open||next.name!==c.name?text('branch-name',c.name):'')+(!open?text('name',next.name):'')+text('meta',deadline?risk(c):'')+text('note',deadline)
  :text('name',c.name)+text('meta',text('',info)+(deadline?risk(c):''))+text('note',deadline);
 const label=text('mark',open?'⌄':'›')+text('copy',copy)+text('count',count+' / '+c.steps.length);
 let html=btn('c'+n,label,'class="head'+(current?' branch':'')+'"'+expand(open)+' aria-controls="steps-'+n+'"');
 if(!open)return html+'<div id="steps-'+n+'" hidden></div>';
 const shown=future.has(n), later=steps.filter(q=>q.state==='future');
 const visible=steps.filter(q=>q.state!=='future');
 if(current)visible.sort((a,b)=>Number(b===next)-Number(a===next));
 html+='<div class="steps" id="steps-'+n+'">'+visible.map(q=>row(q,deadline)).join('');
 if(later.length||c.other.length){
 html+=btn('f'+n,shown?'Скрыть продолжения':'Показать продолжения · '+(later.length+c.other.length)+' (спойлеры)','class="more"'+expand(shown));
 if(shown)html+=later.map(q=>row(q,deadline)).join('')+c.other.map(elsewhere).join('');
 }
 return html+'</div>';
}
function render(top=0,focus){
 document.body.classList.remove('v1','v2','v3');document.body.classList.add(version);
 document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.k===version));
 byId('sections').innerHTML=btn('story','Сюжетные задания <small>4 / 6</small>',press(plot))+btn('side','Дополнительные задания <small>'+all.filter(q=>done(q)&&!['quest-466','quest-382'].includes(q.id)).length+' / 35</small>',press(!plot));
 document.querySelector('[data-k=reset]').disabled=!changes.size;
 const special=version==='v3'&&!plot;
 let tools='<div class="tools"><h1>'+(plot?'Сюжетные задания':'Дополнительные задания')+'</h1>'+btn('hide',hide?'Показать всё':'Скрыть выполненные',press(hide))+'</div>';
 if(special)tools+='<div class="tabs">'+(detail?btn('back','‹ Вернуться к списку'):btn('all','Все',press(filter==='all'))+btn('single','Одиночные · '+single.length,press(filter==='single'))+btn('chains','Цепочки · '+chains.length,press(filter==='chains')))+'</div>';
 if(plot)tools+=btn('reveal',reveal?'Скрыть неоткрытые':'Показать неоткрытые · возможны спойлеры','class="more"'+expand(reveal));
 byId('tools').innerHTML=tools;
 let data=plot?story.filter(q=>reveal||q.state!=='future'):special?(detail?[detail]:filter==='chains'?chains:filter==='single'?single:side):side;
 const group=q=>!q.steps?state(q):q.steps.every(done)?'done':q.steps.some(s=>state(s)==='active')?'active':'new';
 data=data.filter(q=>!hide||group(q)!=='done'||q===detail);
 const draw=q=>q.steps?chain(q):row(q);
 let html='';
 if(version==='v2'||plot){
 for(const [key,title] of Object.entries({active:'В процессе',new:'Не начато',done:'Завершено',future:'Не открыты'})){
 const items=data.filter(q=>group(q)===key);
 if(items.length)html+='<h3 class="'+key+'">'+title+' · '+items.length+'</h3>'+items.map(draw).join('');
 }
 }else html=data.map(draw).join('');
 list.innerHTML=html||'<p>Все задания этой группы отмечены.</p>';list.scrollTop=top;
 if(focus)document.querySelector('[data-k="'+focus+'"]')?.focus({preventScroll:true});
}
function toggle(set,key){if(!set.delete(key))set.add(key)}
document.addEventListener('click',e=>{
 const k=e.target.closest('button')?.dataset.k;if(!k)return;
 let top=list.scrollTop,focus=k;
 if(k==='theme'){e.target.textContent=document.body.classList.toggle('light')?'Тёмная тема':'Светлая тема';return}
 if(k==='reset'){changes.clear();top=0}
 else if(k==='hide'){hide=!hide;top=0}
 else if(k==='reveal')reveal=!reveal;
 else if(k==='story'||k==='side'){plot=k==='story';detail=null;top=0}
 else if(k.startsWith('v')){version=k;detail=null;top=0;location.hash=k}
 else if(['chains','single','all'].includes(k)){filter=k;top=0}
 else if(k==='back'||(detail&&k.startsWith('c'))){focus='c'+chains.indexOf(detail);detail=null;top=lastScroll}
 else if(k.startsWith('c')){
 if(version==='v3'){lastScroll=top;detail=chains[+k.slice(1)];top=0;focus='back'}
 else toggle(opened,+k.slice(1))
 }else if(k.startsWith('f'))toggle(future,+k.slice(1));
 else if(k.startsWith('h'))toggle(hints,k.slice(1));
 else if(k.startsWith('m'))toggle(changes,k.slice(1));
 render(top,focus);
});
window.onhashchange=()=>{const v=location.hash.slice(1);if(['v1','v2','v3'].includes(v)&&v!==version){version=v;detail=null;render()}};
render();


