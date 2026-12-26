(function(root,factory){
 'use strict';
 if(typeof module==='object'&&module.exports)module.exports=factory();
 else root.QuestChains=factory();
})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 function create(groups,specs=[]){
  const entries=new Map(),chains=new Map(),membership=new Map();
  for(const group of groups)for(const item of group.items)entries.set(item[0],{item,region:group.region,section:group.title});
  for(const chain of specs){
   if(!/^[a-z0-9-]+$/.test(chain.id)||chains.has(chain.id)||!chain.title||!Array.isArray(chain.steps)||chain.steps.length<2)throw Error('Некорректная цепочка заданий.');
   chains.set(chain.id,chain);
   for(const step of chain.steps){
    if(!entries.has(step.id)||membership.has(step.id))throw Error('Неизвестный или повторный пункт цепочки: '+step.id);
    for(const key of ['after','afterAny','during']){
     if(step[key]&&(!Array.isArray(step[key])||!step[key].length||step[key].some(id=>!entries.has(id)||id===step.id)))throw Error('Некорректная связь задания: '+step.id);
    }
    membership.set(step.id,{chain,step});
   }
  }
  const visiting=new Set(),visited=new Set();
  function visit(id){
   if(visiting.has(id))throw Error('Циклическая связь заданий: '+id);
   if(visited.has(id))return;
   visiting.add(id);
   const step=membership.get(id)?.step;
   for(const dependency of [...step?.after||[],...step?.afterAny||[],...step?.during||[]])visit(dependency);
   visiting.delete(id);visited.add(id);
  }
  for(const id of membership.keys())visit(id);
  function stage(step,getStatus,isChecked,ready=true){
   const status=getStatus(step.id);
   if(isChecked(step.id))return {kind:'done',label:'Отмечено выполненным',future:false};
   // The actual save wins over the planned order, including skipped or failed prerequisites.
   if(status?.status==='active')return {kind:'active',label:'В процессе',future:false};
   if(status?.status==='failed')return {kind:'failed',label:'Провалено',future:false};
   if(status?.done)return {kind:'review',label:'Отметка снята вручную',future:false};
   if(!ready||!status||status.done===null)return {kind:'unknown',label:'Нужна проверка сохранения',future:false};
   const titles=ids=>ids.map(id=>'«'+entries.get(id).item[1]+'»').join(', ');
   if(step.conditional)return {kind:'conditional',label:'Возможное продолжение',future:true,detail:'Появление зависит от прохождения и решений. Отсутствие задания не означает провал.'};
   if(step.during){
    const begun=step.during.some(id=>isChecked(id)||getStatus(id)?.status==='active');
    return {kind:'during',label:begun?'В ходе текущего задания · ещё не взято':'В ходе цепочки',future:!begun,detail:'Может начаться в ходе: '+titles(step.during)+'. Не обязательно ждать завершения.'};
   }
   const all=step.after||[],any=step.afterAny||[];
   if(!all.length&&!any.length)return {kind:'start',label:'Начальный шаг',future:false};
   if(all.every(isChecked)&&(!any.length||any.some(isChecked)))return {kind:'next',label:'Следующий шаг · ещё не взято',future:false};
   return {kind:'later',label:'Далее по цепочке',future:true,detail:all.length?'После: '+titles(all)+'.':'После одного из заданий: '+titles(any)+'.'};
  }
  return {entries,chains,membership,stage,localSteps:(chain,region)=>chain.steps.filter(step=>entries.get(step.id).region===region)};
 }
 return {create};
});
