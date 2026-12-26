'use strict';
// Local sale recommendations. Roles follow gameplay/globals/economy_tagmodifiers.csv.
// A location is a practical first stop, not a quote from the current save.
const Merchants=(()=>{
 const title='Кому продать';
 const goods=[
  ['swords','Мечи и арбалеты','smith','M3 21l5-5m-4-4 8 8m-6-6L17 3l5-1-1 5-11 11M3 19l2 2'],
  ['armor','Доспехи','armor','M8 3 2 6l2 6 3-1-1 10h12l-1-10 3 1 2-6-6-3q-4 6-8 0Z'],
  ['hides','Шкуры и хлам','inn','M5 2l4 4h6l4-4 3 4-5 4v5l4 4-4 3-3-3h-4l-3 3-4-3 4-4v-5L2 6Z'],
  ['jewels','Украшения','inn','M2 9l5-6h10l5 6-10 12L2 9Zm0 0h20M12 3 8 9l4 12 4-12-4-6'],
  ['food','Еда и выпивка','inn','M4 3h12v17H4zM16 7h3q5 0 2 6l-5 2M8 7v9m4-9v9'],
  ['herbs','Травы и алхимия','herbs','M3 22 17 8M6 19C0 7 15 7 21 2c0 12-4 19-15 17ZM11 14v-4m3 1h4'],
  ['books','Книги','books','M4 5q0-3 3-3h13v17H7q-3 0-3 3V5Zm0 17h16M8 2v17m3-12h6m-6 4h4'],
  ['runes','Руны и глифы','upgrade','M12 2 4 7v10l8 5 8-5V7L12 2Zm0 16V6l4 4-4 3-4-3'],
  ['horse','Снаряжение Плотвы','smith','M6 22q6-5 5-10l-6 3-3-4 6-7V1l4 3q8 1 9 18H6ZM8 8h1'],
  ['craft','Ремесленные материалы','craft','M2 14l3-6h13l4 6v3H2zM5 8l4 6h13M9 14v3']
 ];
 const tips={
  swords:'Если до кузнеца далеко, сравни цену у бронника. У обычных купцов мечи обычно уходят дешевле.',
  armor:'Сюда же неси перчатки, штаны и сапоги. Перед продажей проверь, не нужна ли вещь для улучшения комплекта.',
  hides:'Сюда относятся обычные звериные шкуры. Если шкура лежит в разделе алхимии или ремесла, выбирай покупателя по этому разделу.',
  jewels:'За кольца и другие украшения спроси цену и у кузнеца. Если для крафта нужны камни или металл, проверь, что получишь при разборке.',
  food:'Пиво и вино можно сдать здесь. Крепкий алкоголь пригодится для пополнения зелий и бомб.',
  herbs:'Сначала оставь запас для нужных рецептов. Алхимические ингредиенты из чудовищ тоже смотри в этом разделе.',
  books:'В Новиграде за прочитанные книги стоит спросить цену у Маркуса на площади Иерарха.',
  runes:'Для лишних рун и глифов подходят оба мастера. Если у одного закончились кроны, загляни ко второму.',
  horse:'Сёдла, перемётные сумки и шоры. Поменяй снаряжение на Плотве перед продажей старого.',
  craft:'Для слитков, кожи и тканей сравни предложение мастера с ценой у купца. Редкие компоненты выгоднее приберечь для крафта.'
 };
 const bookshop=['Маркус Т. К. Ходгсон','Новиград · книжная лавка на севере площади Иерарха'];
 const oxSmith=['Кузнец в Оксенфурте','К востоку от Западных ворот'];
 const oxArmor=['Бронник в Оксенфурте','Лавка у порта Оксенфурта'];
 const bram=['Брам','Белый Сад · у моста рядом с корчмой'];
 const alternatives={
  wyzima:['white-orchard','velen'], 'kaer-morhen':['novigrad','skellige'],
  island:['skellige','novigrad'],spiral:['novigrad','velen']
 };
 // One list per item for the mainland. Inner arrays share a price tier.
 // Matching buyer types in Oxenfurt and Novigrad use area_novigrad.
 function mainland(done){
  const smith=['Новиград','Кузнец на рыбном рынке','Юго-западнее площади Иерарха'];
  const port=['Оксенфурт','Кузнец','К востоку от Западных ворот'];
  const village=['Велен','Кузнец','Большие Сучья, юго-запад деревни'];
  const armorer=['Новиград','Бронник','Площадь Иерарха, северо-запад'];
  const oxArmor=['Оксенфурт','Бронник','У порта'];
  const fergus=['Велен','Фергус','Вроницы, кузница во дворе'];
  const inn=['Новиград','Корчмарь «Зимородка»','Площадь Иерарха'];
  const alchemy=['Оксенфурт','Штепан','Корчма «Алхимия»'];
  const crossroads=['Велен','Корчмарь','Корчма «На распутье»'];
  const smiths=[smith,port];
  if(done('quest-809'))smiths.push(['Новиград','Хаттори','Западнее «Шалфея и розмарина»']);
  const weapons=[smiths,[village,['Велен','Кузнец','Залипье, север деревни']]];
  const inns=[[inn,alchemy],[crossroads]];
  return {ranking:{
   swords:weapons,
   armor:[[armorer,oxArmor],[fergus,['Велен','Бронник','Подлесье, север деревни']]],
   hides:inns,
   jewels:inns,
   food:[[crossroads,['Велен','Корчмарь','Залипье, юго-запад деревни']],[inn,alchemy]],
   herbs:[[ ['Новиград','Травник','Площадь Иерарха, юго-восток'],
            ['Оксенфурт','Травник','Хижина к северо-востоку от города'] ],
          [ ['Велен','Ворожей','Хижина к северу от Больших Сучьев'] ]],
   books:[[ ['Новиград',bookshop[0],'Север площади Иерарха'] ],
          [ ['Оксенфурт','Купец','Северо-западная часть рынка'] ],
          [ ['Велен','Купец','Вроницы, у входа в замок'] ]],
   runes:[[armorer,oxArmor,smith,port],[fergus,village]],
   horse:weapons,
   craft:weapons
  }};
 }
 function markets(region,done){
  switch(region){
   case 'velen':
   case 'novigrad':
   case 'shared':return mainland(done);
   case 'white-orchard':return {
    smith:['Квартирмейстер','Нильфгаардский гарнизон · внутри крепости'],
    armor:['Виллис','Кузница на юго-западе деревни'+(done('fire')?'':' · после «Игры с огнём»')],
    herbs:['Томира','Хижина к востоку от лесопилки'],
    inn:done('quest-226')||done('quest-272')?bram:['Эльза','Корчма у моста · только в начале игры'],
    books:bram,upgrade:['Квартирмейстер или Виллис','Гарнизон или кузница в деревне'],
    notes:{hides:'Если корчма закрыта, шкуры можно сдать Браму у моста или довезти до корчмы в Велене. '+tips.hides},
    jewels:['Квартирмейстер','Нильфгаардский гарнизон · внутри крепости']
   };
   case 'hearts':return {
    lead:'Для востока карты удобен Оксенфурт. Если надо разгрузиться у Верхней мельницы, проверь цену у офирского купца.',
    smith:oxSmith,armor:oxArmor,books:bookshop,
    inn:['Степан','Оксенфурт · корчма «Алхимия»'],
    herbs:['Травник','Хижина травника к северо-востоку от Оксенфурта'],
    notes:{books:'Лавка «Книги и свитки» стоит на северной стороне площади.'}
   };
   case 'skellige':return {
    smith:['Кузнец в крепости','Каэр Трольде · западнее указателя у моста'],
    armor:['Бронник в крепости','Каэр Трольде · у кузнеца за мостом'],
    upgrade:['Кузнец или бронник','Каэр Трольде · в крепости у моста'],
    inn:['Корчмарь Йонаш','Порт Каэр Трольде · корчма к северу от указателя'],
    herbs:['Травник','Порт Каэр Трольде · напротив доски объявлений'],
    books:['Купец в порту','Ард Скеллиг · порт Каэр Трольде']
   };
   case 'toussaint':return {
    lead:'На Турнирных полях работают сразу два мастера. Удобно, если продаёшь много снаряжения.',
    smith:['Кузнец','Турнирные поля · у кузницы'],armor:['Бронник','Турнирные поля · рядом с кузнецом'],
    inn:['Корчмарь','Турнирные поля · в корчме'],
    hides:['Гюго, если доступен','Боклер · «Лис-хитролис». Ещё вариант — корчмарь на Турнирных полях.'],
    jewels:['Гюго, если доступен','Боклер · «Лис-хитролис» или корчмарь на Турнирных полях'],
    herbs:['Травница','Боклер · по пути к Метиннским воротам'],
    books:['Купец у рынка','Боклер · к востоку от рынка'],
    notes:{hides:'Гюго может появиться после «Братской любви». Он хорошо платит за шкуры, но запас крон небольшой. '+tips.hides,
     armor:'В самом Боклере можно зайти к броннику у рынка или к гроссмейстеру Лафаргу.'}
   };
  }
 }
 function el(tag,cls,text){
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  if(text)node.textContent=text;
  return node;
 }
 function priceList(tiers){
  const list=el('ul','market-prices');
  list.setAttribute('aria-label','Другие покупатели по убыванию цены');
  tiers.forEach((buyers,rank)=>{
   for(const [town,who,where] of rank?buyers:buyers.slice(1)){
    const item=el('li');
    const price=el('span','market-rate',['≈ столько же','Ниже','Ещё ниже'][rank]);
    if(rank===0)price.classList.add('equal');
    const seller=el('span','market-seller',who);
    seller.append(el('span','market-address',' · '+where));
    item.append(el('span','market-town',town),seller,price);
    list.append(item);
   }
  });
  return list;
 }
 // Atlas IDs follow the same order as the buyers in the price comparison.
 function buyerMap(region,id,role,label,who,done){
  const smiths=[19988,20461,...(done('quest-809')?[19977]:[])];
  const mainland={smith:[...smiths,19694,19743],armor:[20037,19737,19680,19528],
   inn:[20087,19727,19366],food:[19366,19755,20087,19727],herbs:[19986,215931],
   books:[20099,19736,19681],upgrade:[20037,19737,19988,20461,19680,19694]};
  const markets={
   'white-orchard':{smith:[19460],armor:[19459],herbs:[19417],inn:[who==='Брам'?19458:19456],books:[19458],upgrade:[19460,19459],jewels:[19460]},
   skellige:{smith:[29947],armor:[29946],upgrade:[29947,29946],inn:[29344],herbs:[29940],books:[29932]},
   hearts:{smith:[20461],armor:[19737],books:[20099],inn:[19727],herbs:[215931]},
   toussaint:{smith:[215968],armor:[215967],inn:[290519],hides:[216001,290519],jewels:[216001,290519],herbs:[215974],books:[507462]},
  };
  const market=markets[region]||mainland;
  const buyers=(market[id]||market[role]||market.smith).map(key=>questMapData.sellers[key]);
  const pins=buyers.map(buyer=>[...buyer.pins[0].slice(0,3),buyer.name+' · '+buyer.place]);
  const button=questMapButton(label,{region:buyers[0].region,pins,start:'Выбери продавца, чтобы приблизить его на карте.'});
  button.classList.add('market-map');
  button.append('Показать на карте');
  return button;
 }
 const expanded=new Set();
 function render(section,region,filter,done,switchRegion,regions){
  section.className='market';
  if(!filter.options.length){
   filter.add(new Option('Вся добыча','all'));
   for(const [id,label] of goods)filter.add(new Option(label,id));
  }
  const area=markets(region,done);
  if(!area){
   filter.hidden=true;
   filter.onchange=null;
   section.append(el('p','market-lead','Здесь нет обычных лавок для продажи добычи. Посмотри, кто купит её в другом регионе.'));
   for(const next of alternatives[region]||['novigrad']){
    const button=el('button','market-jump',regions[next]+' →');
    button.onclick=()=>{switchRegion(next);filter.focus({preventScroll:true});};
    section.append(button);
   }
   return;
  }
  if(area.lead)section.append(el('p','market-lead',area.lead));
  if(area.ranking){
   const scope=el('div','market-scope');
   scope.append(el('span','','Велен · Новиград · Оксенфурт'),el('span','','По цене ↓'));
   section.append(scope);
  }
  const rows=el('div','market-rows');
  const draw=()=>{
   rows.replaceChildren();
   for(const [id,label,role,path] of goods){
    if(filter.value!=='all'&&filter.value!==id)continue;
    const tiers=area.ranking?.[id];
    const best=tiers?.[0][0];
    const [who,where]=best?[best[1],best[0]+' · '+best[2]]:area[id]||area[role]||area.smith;
    const row=el('details','market-row'),head=el('summary'),buyer=el('span','market-buyer');
    const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
    icon.setAttribute('viewBox','0 0 24 24');
    icon.setAttribute('aria-hidden','true');
    const line=document.createElementNS(icon.namespaceURI,'path');
    line.setAttribute('d',path);
    icon.append(line);
    buyer.append(el('strong','',who),el('span','market-place',where));
    head.append(icon,el('span','market-name',label),buyer);
    row.append(head,tiers?priceList(tiers):el('p','market-tip',area.notes?.[id]||tips[id]));
    row.append(buyerMap(region,id,role,label,who,done));
    row.open=filter.value===id||expanded.has(id);
    row.ontoggle=()=>{
     if(row.isConnected&&filter.value==='all'){
      if(row.open)expanded.add(id);else expanded.delete(id);
     }
    };
    rows.append(row);
   }
  };
  filter.onchange=()=>{draw();document.getElementById('pages').scrollTop=0;};
  draw();
  const info=el('details','market-info');
  info.append(el('summary','','От чего зависит цена'),
   el('p','','Порядок примерный, по профессии и региону. Цена зависит и от самой вещи. Запас крон проверяй в лавке.'));
  if(area.ranking)info.append(el('p','','У корчмаря выгоднее сдавать обычную еду, пиво и вино. Спирт для зелий относится к алхимии. Для шкур чудовищ смотри раздел вещи в рюкзаке.'));
  for(const [name,url] of [
   ['Расположение лавок · Prima Games','https://primagames.com/eguides/the-witcher-3-wild-hunt-the-complete-edition-eguide/gwent/merchants-of-the-northern-realms'],
   ['Сравнение цен на снаряжение · Reddit','https://www.reddit.com/r/Witcher3/comments/1uidw0c/'],
   ['Цены по категориям · Steam','https://steamcommunity.com/sharedfiles/filedetails/?id=756607382'],
   ['Примеры цен · Steam (возможны спойлеры)','https://steamcommunity.com/sharedfiles/filedetails/?id=2446751288&l=russian']
  ]){
   const link=el('a','',name+' ↗');
   link.href=url;link.target='_blank';link.rel='noopener noreferrer';
   info.append(link);
  }
  section.append(rows,info);
 }
 return {title,render};
})();
