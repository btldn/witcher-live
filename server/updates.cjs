'use strict';
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const exec=require('node:util').promisify(require('node:child_process').execFile);
const root=path.resolve(__dirname,'..');
const source='https://github.com/btldn/witcher-live.git';
const interval=15*60*1000;

async function run(cwd,file,args,timeout=15000){
 const {stdout}=await exec(file,args,{
  cwd,windowsHide:true,timeout,maxBuffer:2*1024*1024,
  env:{...process.env,GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'never',GIT_OPTIONAL_LOCKS:'0'}
 });
 return stdout.trim();
}

// Validate the incoming revision without touching the running copy or loading a save.
async function validate(git,revision){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'witcher-live-'));
 const tree=path.join(dir,'check');
 try{
  await git('worktree','add','--quiet','--detach',tree,revision);
  try{
   await run(tree,process.execPath,['-e',"require('./server/updates.cjs');const server=require('./server/server.cjs');if(typeof server.start!=='function')throw Error('Missing start');require('fs').accessSync('public/index.html')"]);
   const scripts='public/scripts';
   for(const file of fs.readdirSync(path.join(tree,scripts)).filter(f=>f.endsWith('.js'))){
    await run(tree,process.execPath,['--check',path.join(scripts,file)]);
   }
   const tests=fs.readdirSync(path.join(tree,'tests')).filter(f=>f.endsWith('.test.cjs'));
   if(!tests.length)throw Error('Missing tests');
   await run(tree,process.execPath,['--test',...tests.map(f=>path.join('tests',f))],60000);
  }finally{await git('worktree','remove',tree);}
 }finally{
  try{fs.rmdirSync(dir);}catch{ /* Keep unexpected files intact. */ }
 }
}

async function check(cwd,state,active=()=>true,expected=source){
 if(!fs.existsSync(path.join(cwd,'.git')))return 'archive';
 const git=(...args)=>run(cwd,'git',['-c','credential.helper=',...args]);
 const main=async()=>await git('branch','--show-current')==='main'&&
  (await git('remote','get-url','origin')).replace(/\.git$/,'')===expected.replace(/\.git$/,'');
 const clean=async()=>{
  const dir=await git('rev-parse','--absolute-git-dir');
  if(['index.lock','MERGE_HEAD','REBASE_HEAD','CHERRY_PICK_HEAD','REVERT_HEAD','BISECT_START','rebase-apply','rebase-merge'].some(name=>fs.existsSync(path.join(dir,name))))return false;
  return !(await git('status','--porcelain','--untracked-files=normal'));
 };
 const head=()=>git('rev-parse','HEAD');
 let failure='git';
 try{
  const before=await head();
  state.version??=before.slice(0,7);
  if(!await main())return 'branch';
  if(!await clean())return 'dirty';
  if(!active())return 'stopped';
  failure='offline';
  await git('fetch','--quiet','--no-tags','--no-recurse-submodules','origin','refs/heads/main:refs/remotes/origin/main');
  const target=await git('rev-parse','refs/remotes/origin/main');
  if(target===before)return before.startsWith(state.version)?'current':'restart';
  failure='diverged';
  await git('merge-base','--is-ancestor',before,target);
  if(!active())return 'stopped';
  state.status='testing';
  failure='failed';
  await validate(git,target);
  // A local edit, checkout or shutdown may have happened during the download.
  if(!await main()||await head()!==before||!await clean())return 'dirty';
  if(!active())return 'stopped';
  await git('merge','--ff-only','--no-overwrite-ignore','--no-edit',target);
  return 'updated';
 }catch(error){
  if(error.code==='ENOENT')return 'git';
  console.warn(new Date().toISOString(),'Update:',failure,error.code);
  return failure;
 }
}

function watch(server,state,reload){
 if(process.env.WITCHER_LIVE_AUTO_UPDATE==='0'){state.status='disabled';return;}
 let timer;
 server.once('close',()=>clearTimeout(timer));
 async function poll(){
  state.status='checking';
  const result=await check(root,state,()=>server.listening);
  if(!server.listening)return;
  state.checkedAt=Date.now();
  state.status=result;
  if(result==='updated'){
   console.log(new Date().toISOString(),'Updated from GitHub main');
   try{reload();}catch(error){state.status='restart';console.error(error);}
   return;
  }
  if(result!=='archive')timer=setTimeout(poll,interval).unref();
 }
 poll();
}
module.exports={watch,check};
