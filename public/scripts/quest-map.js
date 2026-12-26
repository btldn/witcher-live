'use strict';

let questMapData;

function questMapButton(title,hint){
 const button=document.createElement('button');
 button.type='button';
 button.className='hint-toggle';
 button.title='Показать на карте';
 button.setAttribute('aria-label','Показать на карте «'+title+'»');
 button.setAttribute('aria-controls','quest-map');
 button.setAttribute('aria-haspopup','dialog');
 button.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 22S4 14 4 9.5a8 8 0 1 1 16 0C20 14 12 22 12 22Z M15 9.5a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z"/></svg>';
 button.onclick=()=>openQuestMap(title,hint);
 return button;
}

function gwentMapButton(row){
 const hint=gwentMapHint(row);
 if(hint)return questMapButton(row.who,hint);
}

function gwentMapHint(row){
 const key=JSON.stringify([row.place,row.who,row.tag??null,row.kind]);
 const hint=questMapData?.gwent[key];
 if(hint)return {...hint,gwent:true,start:row.note||row.place};
}

function openQuestMap(title,hint){
 const dialog=document.getElementById('quest-map');
 const view=document.getElementById('map-view');
 const points=document.getElementById('map-points');
 document.getElementById('map-title').textContent=title;
 document.getElementById('map-start').textContent=hint.start||(
  hint.overview?'Метки отмечают несколько мест, где можно начать собирать карты.':
  hint.pins.length?'':'Показана карта региона. Место начала пока не уточнено.');
 document.getElementById('map-condition').textContent=hint.condition||'';
 points.replaceChildren();
 dialog.showModal();
 showAtlasMap(dialog,view,points,hint);
 dialog.onclick=e=>{
  if(e.target!==dialog)return;
  const r=dialog.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
 };
}

function mapSource(region,name,url){
 document.getElementById('map-region').textContent=region;
 document.getElementById('map-view').setAttribute('aria-label','Карта · '+region);
 const source=document.getElementById('map-source');
 source.textContent=name;
 source.href=url;
}

function createAtlasMap(view,region,options={}){
 const {zoom,edges,tiles}=questMapData.layers[region];
 const allowed=new Set(tiles);
 const map=L.map(view,{zoomControl:false,attributionControl:false,zoomSnap:.5,zoomDelta:.5,
  minZoom:zoom-4,maxZoom:zoom+2,maxBoundsViscosity:1,...options});
 const [left,top,right,bottom]=edges;
 const bounds=L.latLngBounds(map.unproject([left*256,top*256],zoom),map.unproject([right*256,bottom*256],zoom));
 map.setMaxBounds(bounds);
 const AtlasTiles=L.TileLayer.extend({
  createTile(coords,done){
   if(allowed.has(coords.x+'-'+coords.y))return L.TileLayer.prototype.createTile.call(this,coords,done);
   const tile=document.createElement('div');
   requestAnimationFrame(()=>done(null,tile));
   return tile;
  }
 });
 new AtlasTiles('/atlas/'+region+'-{z}-{x}-{y}.webp',{
  noWrap:true,bounds,minNativeZoom:zoom,maxNativeZoom:zoom
 }).addTo(map);
 L.control.zoom({zoomInTitle:'Приблизить',zoomOutTitle:'Отдалить'}).addTo(map);
 return {map,bounds,focusZoom:zoom+(zoom===13?0.5:1)};
}

function showAtlasMap(dialog,view,points,hint){
 let map;
 const controls=[];
 const compact=view.clientWidth<650;
 const numbered=hint.pins.length>(compact?1:2);
 const localPins=region=>hint.pins.filter(pin=>pin[0]===region);
 function show(region,selected){
  if(map)map.remove();
  const layer=questMapData.layers[region];
  mapSource(layer.name,'BroskiPlay · LastBoss','https://broskiplay.ru/witcher3-map/'+region+'/');
  const atlas=createAtlasMap(view,region);
  const {bounds,focusZoom}=atlas;
  map=atlas.map;
  const pins=localPins(region);
  if(selected)map.setView(selected.slice(1,3),focusZoom);
  else if(pins.length===1)map.setView(pins[0].slice(1,3),focusZoom);
  else map.fitBounds(pins.length?pins.map(pin=>pin.slice(1,3)):bounds,{
   padding:[compact?25:105,58],maxZoom:focusZoom
  });
  for(const pin of pins){
   const [,lat,lng,label]=pin;
   const number=hint.pins.indexOf(pin)+1;
   const marker=L.marker([lat,lng],{interactive:false,keyboard:false,
    icon:L.divIcon({
     className:'quest-pin'+(hint.approx?' quest-pin-approx':'')+(numbered?' quest-pin-numbered':''),
     html:numbered?String(number):false,iconSize:[24,24]
    })
   }).addTo(map);
   const name=document.createElement('span');
   name.textContent=label;
   marker.bindTooltip(name,{permanent:pin===selected||!numbered,direction:'top',offset:[0,-17],className:'quest-place'});
  }
  for(const [button,pin] of controls)button.classList.toggle('map-point-selected',selected===pin);
 }
 for(const [index,pin] of hint.pins.entries()){
  const button=document.createElement('button');
  button.type='button';
  button.textContent=hint.pins.length===1?'К метке':(numbered?(index+1)+'. ':'')+pin[3];
  button.onclick=()=>show(pin[0],pin);
  points.append(button);
  controls.push([button,pin]);
 }
 if(hint.approx){
  const caption=document.createElement('small');
  caption.className='map-approx';
  caption.textContent='Ориентир по заданию';
  if(hint.gwent)caption.textContent='Ориентир в этой локации';
  points.after(caption);
 }
 show(hint.region);
 const observer=new ResizeObserver(()=>map.invalidateSize());
 observer.observe(view);
 dialog.onclose=()=>{
  observer.disconnect();
  map.remove();
  dialog.querySelector('.map-approx')?.remove();
 };
}
