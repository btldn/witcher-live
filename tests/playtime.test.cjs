'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {session,steamExit,createPlaytime}=require('../server/playtime.cjs');
const minute=60000;
const start=1_800_000_000_000;
const options={started:start,exit:true,afk:true,skipped:0,pausedAt:null};
const params=(changes={})=>new URLSearchParams({started:start,exit:1,afk:1,...changes});

test('Wait for a game, stop on its exit, never auto-start on relaunch',()=>{
 const {sample,state}=session(options);
 sample(start,'waiting',0);
 assert.equal(state.stoppedAt,null);
 sample(start+1000,'playing',0);
 sample(start+2000,'exit',0);
 sample(start+3000,'playing',start+3000);
 assert.equal(state.stoppedAt,start+2000);
});

test('Count short breaks, then exclude all 20 minutes and resume on activity only',()=>{
 const {sample,state}=session(options);
 sample(start,'playing',0);
 sample(start+19*minute,'playing',0);
 assert.equal(state.pausedAt,null);
 const last=start+19*minute;
 sample(last+100,'playing',last);
 sample(last+20*minute-1,'playing',0);
 assert.equal(state.pausedAt,null);
 sample(last+20*minute,'playing',0);
 assert.equal(state.pausedAt,last);
 sample(last+25*minute,'playing',0);
 assert.equal(state.pausedAt,last);
 sample(last+26*minute,'playing',last+26*minute);
 assert.equal(state.skipped,26*minute);
 assert.equal(state.pausedAt,null);
 sample(last+46*minute,'playing',0);
 sample(last+48*minute,'exit',0);
 assert.equal(state.pausedAt,last+26*minute);
 assert.equal(state.stoppedAt,last+48*minute);
 assert.equal(state.pausedAt-start-state.skipped,19*minute);
});

test('An input just before the threshold still counts when received a frame later',()=>{
 const {sample,state}=session(options);
 sample(start,'playing',0);
 sample(start+20*minute+50,'playing',start+20*minute-50);
 assert.equal(state.skipped,0);
 assert.equal(state.pausedAt,null);
});

test('AFK and exit are independent and an idle pause survives a server restart',()=>{
 const exitOnly=session({...options,afk:false});
 exitOnly.sample(start,'playing',0);
 exitOnly.sample(start+40*minute,'exit',0);
 assert.equal(exitOnly.state.pausedAt,null);
 assert.equal(exitOnly.state.stoppedAt,start+40*minute);
 const afkOnly=session({...options,exit:false,pausedAt:start+minute});
 afkOnly.sample(start+22*minute,'playing',0);
 afkOnly.sample(start+23*minute,'exit',0);
 assert.equal(afkOnly.state.stoppedAt,null);
 assert.equal(afkOnly.state.pausedAt,start+minute);
 afkOnly.sample(start+24*minute,'playing',start+24*minute);
 assert.equal(afkOnly.state.skipped,23*minute);
});

test('Steam recovery skips launcher, verification and exits before manual start',()=>{
 const log=String.raw`[2026-12-31 10:47:38] AppID 292030 adding PID 3 as a tracked process ""D:\steam\witcher3.exe" -verifyscriptsandexit"
[2026-12-31 10:47:43] AppID 292030 no longer tracking PID 3, exit code 0
[2026-12-31 11:30:05] AppID 292030 adding PID 123 as a tracked process ""D:\steam\witcher3.exe" "
[2026-12-31 14:32:11] AppID 292030 no longer tracking PID 444, exit code 0
[2026-12-31 14:32:12] AppID 292030 no longer tracking PID 123, exit code 0
[2026-12-31 16:27:26] AppID 292030 adding PID 5 as a tracked process ""D:\steam\witcher3.exe" "
[2026-12-31 16:27:29] AppID 292030 no longer tracking PID 123, exit code 0`;
 assert.equal(steamExit(log,Date.parse('2026-12-31T14:14:49')),Date.parse('2026-12-31T14:32:12'));
 assert.equal(steamExit(log,Date.parse('2026-12-31T16:27:28')),null);
});

test('One helper for repeated polls, no polling side effects after stop, cleanup on close',()=>{
 let active=0,send;
 const service=createPlaytime({now:()=>start+minute,recover:()=>null,watch:(afk,receive)=>{
  active++;
  send=receive;
  return ()=>{active--;};
 }});
 assert.equal(service.poll(params({started:'bad'})),null);
 assert.equal(service.poll(params({exit:0,afk:0})).status,'off');
 assert.equal(active,0);
 service.poll(params());
 send(start,'playing',0);
 assert.equal(service.poll(params()).status,'playing');
 assert.equal(active,1);
 send(start+1000,'exit',0);
 assert.equal(service.poll(params()).stoppedAt,start+1000);
 assert.equal(active,0);
 service.poll(params({exit:0,afk:0}));
 service.poll(params({started:start+2000}));
 assert.equal(active,1);
 service.close();
 assert.equal(active,0);
});

test('Restore a missed exit without attaching to the next game',()=>{
 const service=createPlaytime({now:()=>start+minute,recover:()=>start+1000,watch:()=>assert.fail()});
 assert.equal(service.poll(params()).stoppedAt,start+1000);
 service.close();
});
