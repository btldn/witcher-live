'use strict';

const WorldMap=(()=>{
 const title='Карта мира';
 const layers={
  'white-orchard':'white-orchard',wyzima:'vizima-castle',
  velen:'velen-novigrad',novigrad:'velen-novigrad',shared:'velen-novigrad',hearts:'velen-novigrad',
  skellige:'skellige','kaer-morhen':'kaer-morhen',island:'isle-of-mists',
  spiral:'time-and-space',toussaint:'toussaint'
 };
 let filter='all',query='',dispose;
 const camera=new Map();
 const make=(tag,cls,text)=>{
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  if(text)el.textContent=text;
  return el;
 };

 function clear(){
  dispose?.();
  dispose=null;
 }

 function render(section,{region,regions,entries,hide,openEntry}){
  const layer=layers[region];
  if(!questMapData?.layers[layer])return;
  const toolbar=make('div','world-tools');
  const select=make('button','world-region',regions[region]);
  select.type='button';
  select.id='world-region';
  select.title='Выбрать регион карты';
  select.setAttribute('aria-label','Регион карты · '+regions[region]);
  select.setAttribute('popovertarget','regions');
  const top=make('div','world-map-top');
  const fullscreen=make('button','world-fullscreen','На весь экран');
  fullscreen.type='button';
  top.append(select,fullscreen);
  const search=make('input','world-search');
  search.type='search';
  search.value=query;
  search.placeholder='Найти задание, игрока или продавца';
  search.setAttribute('aria-label','Поиск по всем регионам');
  const switcher=make('div','gw-switch world-types');
  switcher.setAttribute('role','group');
  switcher.setAttribute('aria-label','Что показать на карте');
  const filters=new Map();
  for(const [key,label] of [['all','Всё'],['quest','Задания'],['gwent','Гвинт'],['seller','Продавцы']]){
   const button=make('button','',label);
   button.type='button';
   button.setAttribute('aria-pressed',String(filter===key));
   filters.set(key,button);
   switcher.append(button);
  }
  toolbar.append(switcher);
  const view=make('div','world-map-view');
  view.setAttribute('aria-label','Карта · '+regions[region]);
  const caption=make('div','world-caption');
  const count=make('span');
  count.setAttribute('role','status');
  const credit=make('a','','BroskiPlay · LastBoss');
  credit.href='https://broskiplay.ru/witcher3-map/'+layer+'/';
  credit.target='_blank';
  credit.rel='noopener';
  caption.append(count,credit);
  const list=make('ul','world-list');
  list.setAttribute('aria-label','Места и задания региона');
  section.classList.add('world-map');
  section.append(top,search,toolbar,view,caption,list);
  // Leaflet needs the map container to be attached before measuring it.
  const {map,bounds,focusZoom}=createAtlasMap(view,layer);
  const areas=region==='shared'?['velen','novigrad','shared']:[region];
  const regional=entries.filter(entry=>areas.includes(entry.region));
  const pinsOnLayer=entry=>entry.hint.pins.filter(pin=>pin[0]===layer);
  const positions=regional.flatMap(pinsOnLayer).map(pin=>pin.slice(1,3));
  const fit=()=>map.fitBounds(positions.length?positions:bounds,{padding:[28,28],maxZoom:focusZoom});
  const previous=camera.get(region);
  if(previous)map.setView(previous.center,previous.zoom);
  else fit();
  const reset=make('button','world-reset','Весь регион');
  reset.type='button';
  reset.onclick=fit;
  toolbar.append(reset);
  const exit=make('button','world-fullscreen-exit','Выйти из полноэкранного режима');
  exit.type='button';
  let fullscreenDialog,viewPlaceholder;
  function restoreView(){
   if(!fullscreenDialog)return;
   viewPlaceholder.replaceWith(view);
   fullscreenDialog.remove();
   fullscreenDialog=null;
   map.invalidateSize();
   if(fullscreen.isConnected)fullscreen.focus({preventScroll:true});
  }
  exit.onclick=()=>{
   if(fullscreenDialog)fullscreenDialog.close();
   else document.exitFullscreen().catch(()=>{});
  };
  L.DomEvent.disableClickPropagation(exit);
  view.append(exit);
  fullscreen.onclick=async()=>{
   try{
    await view.requestFullscreen();
   }catch{
    if(!view.isConnected)return;
    viewPlaceholder=document.createComment('World map');
    view.before(viewPlaceholder);
    fullscreenDialog=make('dialog','world-fullscreen-dialog');
    fullscreenDialog.setAttribute('aria-label','Полноэкранная карта · '+regions[region]);
    fullscreenDialog.onclose=restoreView;
    document.body.append(fullscreenDialog);
    fullscreenDialog.append(view);
    fullscreenDialog.showModal();
    map.invalidateSize();
   }
   exit.focus({preventScroll:true});
  };
  view.addEventListener('fullscreenchange',()=>{
   map.invalidateSize();
   if(document.fullscreenElement!==view&&view.isConnected)fullscreen.focus({preventScroll:true});
  });
  const markers=L.layerGroup().addTo(map);
  let searchOverview;
  const observer=new ResizeObserver(()=>map.invalidateSize());
  observer.observe(view);
  dispose=()=>{
   camera.set(region,{center:map.getCenter(),zoom:map.getZoom()});
   restoreView();
   observer.disconnect();
   map.remove();
  };

  let visible=[];
  const normalize=text=>text.toLocaleLowerCase('ru').replace(/ё/g,'е');
  function entryLink(entry,cls){
   const link=make('a',cls,entry.title);
   link.href='#'+encodeURIComponent('entry-'+entry.id);
   link.onclick=event=>{
    event.preventDefault();
    if(fullscreenDialog)fullscreenDialog.close();
    openEntry(entry);
   };
   return link;
  }
  function drawMarkers(){
   markers.clearLayers();
   const spots=[];
   for(const entry of visible){
    for(const pin of pinsOnLayer(entry)){
     const position=pin.slice(1,3);
     const pixel=map.project(position,map.getZoom());
     let spot=spots.find(candidate=>candidate.pixel.distanceTo(pixel)<28);
     if(!spot){
      spot={position,pixel,entries:new Set()};
      spots.push(spot);
     }
     spot.entries.add(entry);
    }
   }
   for(const spot of spots){
    const here=[...spot.entries.keys()];
    const kind=here.every(e=>e.type===here[0].type)?here[0].type:'both';
    const done=here.every(e=>e.done);
    const approx=here.every(e=>e.hint.approx);
    const badge=L.divIcon({
     className:'world-marker world-marker-'+kind+(done?' world-marker-done':'')+(approx?' world-marker-approx':''),
     html:here.length>1?String(here.length):kind==='gwent'?'Г':kind==='seller'?'₭':'◇',iconSize:[25,25]
    });
    const marker=L.marker(spot.position,{icon:badge,title:here.length===1?here[0].title:'Записей в этом месте: '+here.length});
    const content=make('div','world-popup');
    for(const entry of here){
     const row=make('div','world-popup-row');
     row.append(entryLink(entry,'world-popup-link'),
      make('small','',entry.category+(entry.done?' · Выполнено':'')));
     content.append(row);
    }
    marker.bindPopup(content,{maxHeight:230});
    marker.addTo(markers);
    spot.marker=marker;
   }
  }

  function draw(){
   map.closePopup();
   list.replaceChildren();
   const words=normalize(query.trim()).split(/\s+/).filter(Boolean);
   const searching=words.length>0;
   if(section.classList.toggle('world-searching',searching)){
    if(caption.previousElementSibling===view)view.before(caption,list);
   }else if(view.previousElementSibling===list)view.after(caption,list);
   const candidates=words.length?entries:regional;
   visible=candidates.filter(entry=>{
    if((filter!=='all'&&filter!==entry.type)||(hide&&entry.done))return false;
    const text=normalize(entry.title+' '+entry.category+' '+(entry.aliases||'')+' '+regions[entry.region]);
    return words.every(word=>text.includes(word));
   });
   count.textContent=words.length?'Найдено '+visible.length+' по всем регионам':'Показано '+visible.length+' из '+regional.length;
   drawMarkers();
   for(const entry of visible){
    const li=make('li','world-result');
    const name=entryLink(entry,'world-result-title');
    name.replaceChildren(make('span','',entry.title));
    const category=words.length?regions[entry.region]+' · '+entry.category:entry.category;
    name.append(make('small','',category+(entry.done?' · Выполнено':'')));
    li.append(name);
    if(entry.done)li.classList.add('world-result-done');
    list.append(li);
   }
   if(!visible.length)list.append(make('li','world-empty',words.length?'По запросу ничего не найдено.':hide?'Под этот фильтр нет невыполненных записей.':'В этом регионе нет записей этого типа.'));
  }

  search.oninput=()=>{
   if(!query.trim()&&search.value.trim())searchOverview={center:map.getCenter(),zoom:map.getZoom()};
   query=search.value;
   draw();
   if(!query.trim()&&searchOverview){
    map.setView(searchOverview.center,searchOverview.zoom,{animate:false});
    searchOverview=null;
   }else if(query.trim()&&visible.length<=4){
    const matches=visible.flatMap(pinsOnLayer).map(pin=>pin.slice(1,3));
    if(matches.length)map.fitBounds(matches,{padding:[28,28],maxZoom:focusZoom,animate:false});
   }
  };
  for(const [key,button] of filters)button.onclick=()=>{
   filter=key;
   for(const [name,control] of filters)control.setAttribute('aria-pressed',String(key===name));
   draw();
  };
  map.on('zoomend',drawMarkers);
  draw();
 }
 return {title,render,clear};
})();
