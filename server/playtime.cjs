'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {spawn}=require('node:child_process');
const {createInterface}=require('node:readline');
const {findSteam}=require('./steam.cjs');

const idleLimit=20*60*1000;

// Recover a missed exit on page/server restart, including an intervening relaunch.
// Match the actual game PID, never REDlauncher or the script verification run.
function steamExit(log,since){
 let pid;
 for(const line of log.split('\n')){
  const entry=/^\[([0-9-]+ [0-9:]+)\] AppID 292030 (adding|no longer tracking) PID (\d+)(.*)/.exec(line);
  if(!entry)continue;
  if(entry[2]==='adding'){
   if(/\\witcher3\.exe"/i.test(entry[4])&&!/-verifyscriptsandexit/i.test(entry[4]))pid=entry[3];
  }else if(pid===entry[3]){
   const at=Date.parse(entry[1].replace(' ','T'));
   if(at>=since)return at;
   pid=null;
  }
 }
 return null;
}
function recoverExit(since){
 try{
  const log=path.join(findSteam(),'logs','gameprocess_log.txt');
  const fd=fs.openSync(log,'r');
  try{
   const size=fs.fstatSync(fd).size,buf=Buffer.alloc(Math.min(size,2*1024*1024));
   fs.readSync(fd,buf,0,buf.length,size-buf.length);
   return steamExit(buf.toString(),since);
  }finally{fs.closeSync(fd);}
 }catch{return null;}
}

function observe(afk,receive,failed){
 if(process.platform!=='win32'){failed();return ()=>{};}
 const exe=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
 const command="$ErrorActionPreference='Stop'; Add-Type -Path './playtime.cs'; [Playtime]::Run("+(afk?'$true':'$false')+")";
 const child=spawn(exe,['-NoLogo','-NoProfile','-NonInteractive','-Command',command],
  {cwd:__dirname,windowsHide:true,stdio:['pipe','pipe','ignore']});
 let closed=false;
 const lines=createInterface({input:child.stdout});
 lines.on('line',line=>{
  const match=/^(\d+) (playing|waiting|exit) (\d+)$/.exec(line);
  if(match&&!closed)receive(Number(match[1]),match[2],Number(match[3]));
 });
 const error=()=>{if(!closed)failed();};
 child.once('error',error);
 child.once('close',error);
 return ()=>{closed=true;lines.close();child.kill();};
}

// All timing decisions use the local observation time, independent of browser
// throttling. Send absolute totals so repeat polls and multiple tabs are safe.
function session({started,exit,afk,skipped,pausedAt}){
 let last=started,seen=false;
 const state={status:'starting',skipped,pausedAt,stoppedAt:null,breaks:[]};
 function sample(now,kind,activity){
  if(state.stoppedAt!==null||now<started)return;
  state.status=kind==='playing'?'playing':'waiting';
  if(kind==='playing'&&!seen){
   seen=true;
   last=pausedAt??now;
  }
  if(afk&&seen){
   const active=activity>last&&activity<=now;
   if(state.pausedAt===null&&(active?activity:now)-last>=idleLimit)state.pausedAt=last;
   if(active){
    if(state.pausedAt!==null){
     // A background tab may miss the entire pause, including a midnight boundary.
     state.breaks.push([state.pausedAt,activity]);
     state.skipped+=activity-state.pausedAt;
     state.pausedAt=null;
    }
    last=activity;
   }
  }
  if(kind==='exit'&&exit)state.stoppedAt=now;
 }
 return {state,sample};
}

function createPlaytime({watch=observe,recover=recoverExit,now=Date.now}={}){
 const sessions=new Map();
 function remove(started){
  const entry=sessions.get(started);
  if(!entry)return;
  clearTimeout(entry.expiry);
  entry.close?.();
  sessions.delete(started);
 }
 function poll(params){
  const started=Number(params.get('started')),skipped=Number(params.get('skipped'));
  const pausedAt=params.get('pausedAt')?Number(params.get('pausedAt')):null;
  const exit=params.get('exit')==='1',afk=params.get('afk')==='1';
  if(!Number.isSafeInteger(started)||started<=0||started>now()||
     !Number.isSafeInteger(skipped)||skipped<0||started+skipped>now()||
     (pausedAt!==null&&(!Number.isSafeInteger(pausedAt)||pausedAt<started+skipped||pausedAt>now())))return null;
  if(!afk&&!exit){remove(started);return {status:'off'};}
  let entry=sessions.get(started);
  if(!entry){
   if(sessions.size>=4)remove(sessions.keys().next().value);
   entry=session({started,exit,afk,skipped,pausedAt});
   sessions.set(started,entry);
   if(exit&&now()-started>3000){
    const end=recover(started);
    if(end&&end<=now())entry.sample(end,'exit',0);
   }
   if(!entry.state.stoppedAt){
    entry.close=watch(afk,(time,kind,activity)=>{
     entry.sample(time,kind,activity);
     if(entry.state.stoppedAt){entry.close?.();entry.close=null;}
    },()=>{entry.state.status='unavailable';});
   }
  }
  clearTimeout(entry.expiry);
  // Release resources if the browser goes away. A hidden tab may poll just once a minute.
  entry.expiry=setTimeout(()=>remove(started),30*60*1000).unref();
  return entry.state;
 }
 return {poll,close(){for(const key of sessions.keys())remove(key);}};
}
module.exports={createPlaytime,session,steamExit,observe};
