(function(root,factory){
 'use strict';
 if(typeof module==='object'&&module.exports)module.exports=factory();
 else root.PlayDays=factory();
})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const pad=n=>String(n).padStart(2,'0');
 function key(date){
  return [date.getFullYear(),pad(date.getMonth()+1),pad(date.getDate())].join('-');
 }
 function format(ms){
  const seconds=Math.floor(ms/1000);
  return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(pad).join(':');
 }
 // Split at local midnight, including on days with a daylight-saving change.
 function add(days,from,until){
  if(from===null)return;
  while(from<until){
   const date=new Date(from),id=key(date);
   const end=Math.min(until,date.setHours(24,0,0,0));
   days[id]=(days[id]||0)+(end-from);
   from=end;
  }
 }
 function restore(state={},now=Date.now()){
  const days={};
  for(const [id,ms] of Object.entries(state.days||{})){
   if(/^\d{4}-\d{2}-\d{2}$/.test(id)&&Number.isSafeInteger(ms)&&ms>0)days[id]=ms;
  }
  const {started,dayStart,skipped,pausedAt}=state;
  if(!Number.isSafeInteger(started)||started<=0)return {days,from:null};
  if(Number.isSafeInteger(dayStart)&&dayStart>=started)return {days,from:dayStart};
  // Legacy totals have no dates. Only attribute a running session when its
  // previously deducted AFK time can be placed unambiguously.
  if(skipped&&key(new Date(started))!==key(new Date(pausedAt??now)))return {days,from:now};
  return {days,from:started+(skipped||0)};
 }
 // Only completed spans are committed. The running span stays provisional
 // because an idle timeout can still roll it back across midnight.
 function finish(history,until,next=null){
  add(history.days,history.from,until);
  history.from=next;
 }
 // Apply after finishing the live span. A correction belongs to the local
 // date of the edit, even if an AFK pause started on the previous day.
 function adjust(history,now,delta){
  const id=key(new Date(now)),ms=(history.days[id]||0)+delta;
  if(ms>0)history.days[id]=ms;
  else delete history.days[id];
 }
 function resume(history,breaks){
  for(const [begin,end] of breaks){
   if(history.from===null||end<=history.from)continue;
   finish(history,begin,end);
  }
 }
 function snapshot(history,until){
  const days={...history.days};
  add(days,history.from,until);
  return days;
 }
 return {key,format,restore,finish,adjust,resume,snapshot};
});
