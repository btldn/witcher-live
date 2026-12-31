'use strict';
const {spawn}=require('node:child_process');
const {randomUUID}=require('node:crypto');
const path=require('node:path');

// Windows desktop playback for tracker launches without an active Web Audio
// context. Only the server's own in-memory clip can be played. No input from
// HTTP is interpolated into the command or forwarded to the audio device.
const player=String.raw`
$ErrorActionPreference = 'Stop'
$memory = [System.IO.MemoryStream]::new()
[Console]::OpenStandardInput().CopyTo($memory)
$memory.Position = 0
$player = [System.Media.SoundPlayer]::new($memory)
try {
 $player.Load()
 [Console]::WriteLine('ready')
 $player.PlaySync()
} finally {
 $player.Dispose()
 $memory.Dispose()
}
`;

function playWave(wave){
 const exe=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
 const child=spawn(exe,['-NoLogo','-NoProfile','-NonInteractive','-Command',player],
  {windowsHide:true,stdio:['pipe','pipe','ignore'],timeout:27000});
 child.stdin.on('error',()=>child.kill());
 child.stdin.end(wave);
 return child;
}

function desktopAudio(play=playWave){
 let pending,current;
 function prepare(wave){
  const token=randomUUID();
  clearTimeout(pending?.expiry);
  pending={token,wave,expiry:setTimeout(()=>{pending=null;},10000).unref()};
  return token;
 }
 function start(token,res){
  if(!pending||pending.token!==token)return false;
  const {wave,expiry}=pending;
  clearTimeout(expiry);
  pending=null;
  current?.kill();
  const child=play(wave);
  current=child;
  // Hold the response open during playback. Navigating away or reloading
  // terminates this particular playback, even during player startup.
  res.once('close',()=>{if(current===child)child.kill();});
  child.stdout.once('data',()=>{
   if(res.destroyed||current!==child)return;
   res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'});
   res.write('playing\n');
  });
  function close(){
   if(current===child)current=null;
   if(!res.headersSent)res.writeHead(503);
   res.end();
  }
  child.once('error',()=>child.kill());
  child.once('close',close);
  return true;
 }
 return {prepare,start};
}
module.exports={desktopAudio};
