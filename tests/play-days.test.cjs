'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const days=require('../public/scripts/play-days.js');
const {session}=require('../server/playtime.cjs');
const minute=60_000;
const midnight=+new Date(2027,0,1);
const today='2027-01-01',yesterday='2026-12-31';

test('Keep the legacy clock separate and count only the active span',()=>{
 const old={elapsed:134441048,started:null};
 assert.equal(days.format(old.elapsed),'37:20:41');
 assert.deepEqual(days.snapshot(days.restore(old),midnight),{});
 const live=days.restore({...old,started:midnight-5*minute});
 assert.deepEqual(days.snapshot(live,midnight+minute),{[yesterday]:5*minute,[today]:minute});
 const resumed=days.restore({started:midnight,skipped:20*minute},midnight+22*minute);
 assert.deepEqual(days.snapshot(resumed,midnight+22*minute),{[today]:2*minute});
});

test('Sum segments without counting pauses, re-renders or reloads',()=>{
 const h=days.restore({started:midnight});
 days.finish(h,midnight+minute);
 days.finish(h,midnight+2*minute,midnight+2*minute);
 const end=midnight+5*minute+185;
 assert.deepEqual(days.snapshot(h,end),{[today]:4*minute+185});
 assert.deepEqual(h.days,{[today]:minute});
 const loaded=days.restore({days:h.days,dayStart:h.from,started:h.from,elapsed:10000000});
 days.finish(loaded,end);
 assert.deepEqual(days.snapshot(loaded,end+minute),{[today]:4*minute+185});
});

test('Manual edits change today by the delta only and survive reload',()=>{
 const h=days.restore({elapsed:100*minute,days:{[yesterday]:10*minute}});
 days.adjust(h,midnight,30*minute);
 const saved=days.restore({elapsed:130*minute,days:h.days});
 assert.deepEqual(days.snapshot(saved,midnight),{[yesterday]:10*minute,[today]:30*minute});
 days.adjust(saved,midnight,-35*minute);
 assert.deepEqual(saved.days,{[yesterday]:10*minute});
});

test('Commit a running span once before editing across midnight',()=>{
 const h=days.restore({started:midnight-5*minute});
 const edit=midnight+2*minute;
 days.finish(h,edit,edit);
 days.adjust(h,edit,-minute);
 const after=days.restore({started:edit,dayStart:h.from,days:h.days});
 assert.deepEqual(days.snapshot(after,edit+minute),{[yesterday]:5*minute,[today]:2*minute});
});

test('A paused session credits the edit date without counting idle time',()=>{
 const h=days.restore({started:midnight-10*minute});
 const edit=midnight+20*minute;
 days.finish(h,midnight-3*minute,edit);
 days.adjust(h,edit,15*minute);
 assert.deepEqual(days.snapshot(h,edit),{[yesterday]:7*minute,[today]:15*minute});
});

test('Partition by local dates, omit the zero-length day at midnight',()=>{
 const h=days.restore({started:midnight-500});
 const next=+new Date(2027,0,2);
 assert.deepEqual(days.snapshot(h,midnight),{[yesterday]:500});
 assert.deepEqual(days.snapshot(h,next+500),{[yesterday]:500,[today]:next-midnight,'2027-01-02':500});
});

test('A retroactive pause can remove the new day before the session is saved',()=>{
 const start=midnight-15*minute,h=days.restore({started:start});
 const {sample,state}=session({started:start,afk:true,exit:true,skipped:0,pausedAt:null});
 sample(start,'playing',0);
 sample(midnight-5*minute,'playing',midnight-5*minute);
 assert.equal(days.snapshot(h,midnight+minute)[today],minute);
 sample(midnight+15*minute,'playing',0);
 assert.deepEqual(days.snapshot(h,state.pausedAt),{[yesterday]:10*minute});
 sample(midnight+18*minute,'exit',0);
 days.finish(h,state.pausedAt??state.stoppedAt);
 assert.deepEqual(h.days,{[yesterday]:10*minute});
});

test('Catch up after multiple AFK breaks across midnight, even with repeated polls',()=>{
 const started=midnight-15*minute;
 const {sample,state}=session({started,exit:true,afk:true,skipped:0,pausedAt:null});
 sample(started,'playing',0);
 for(const offset of [-5,17,20,45])sample(midnight+offset*minute,'playing',midnight+offset*minute);
 const h=days.restore({started});
 days.resume(h,state.breaks);
 const reloaded=days.restore({started,skipped:state.skipped,dayStart:h.from,days:h.days});
 days.resume(reloaded,state.breaks);
 sample(midnight+51*minute,'exit',0);
 days.finish(reloaded,state.stoppedAt);
 assert.deepEqual(reloaded.days,{[yesterday]:10*minute,[today]:9*minute});
 assert.equal(Object.values(reloaded.days).reduce((a,b)=>a+b),state.stoppedAt-started-state.skipped);
});
