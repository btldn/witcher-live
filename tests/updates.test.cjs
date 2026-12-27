'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {execFileSync}=require('node:child_process');
const {check}=require('../server/updates.cjs');

test('An unpacked checklist needs neither Git nor a network connection',async()=>{
 assert.equal(await check(path.join(__dirname,'../public'),{}),'archive');
});

test('Only a clean main branch accepts a tested fast-forward from the configured repository',async t=>{
 const git=(cwd,...args)=>execFileSync('git',['-c','user.name=Local test','-c','user.email=test@example.invalid',
  '-c','commit.gpgSign=false','-c','core.autocrlf=false',...args],{cwd,windowsHide:true,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 try{git(os.tmpdir(),'--version');}catch(error){if(error.code==='ENOENT')return t.skip('Git missing');throw error;}
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'witcher-live-test-'));
 t.after(()=>{
  if(path.dirname(tmp)===path.resolve(os.tmpdir())&&path.basename(tmp).startsWith('witcher-live-test-'))
   fs.rmSync(tmp,{recursive:true,force:true,maxRetries:3});
 });
 const upstream=path.join(tmp,'source'),local=path.join(tmp,'clone');
 fs.mkdirSync(upstream);
 git(upstream,'init','-b','main');
 for(const dir of ['public/scripts','tests','server'])fs.mkdirSync(path.join(upstream,dir),{recursive:true});
 const save=(file,data)=>fs.writeFileSync(path.join(upstream,file),data);
 const commit=()=>{git(upstream,'add','.');git(upstream,'commit','-m','test: update fixture');};
 save('server/updates.cjs','');
 save('server/server.cjs','exports.start=()=>{};');
 save('public/index.html','v1');
 save('public/scripts/client.js','void 0;');
 save('tests/ok.test.cjs','require("node:test")("ok",()=>{});');
 commit();
 git(tmp,'clone',upstream,local);
 const url=git(local,'remote','get-url','origin');
 const run=(active)=>check(local,{},active,url);
 const index=path.join(local,'public/index.html');
 const head=()=>git(local,'rev-parse','HEAD');
 const original=head();
 assert.equal(await check(local,{}),'branch');
 assert.equal(await run(),'current');
 git(local,'switch','-c','feature');
 assert.equal(await run(),'branch');
 git(local,'switch','main');
 fs.writeFileSync(index,'my customizations');
 assert.equal(await run(),'dirty');
 assert.equal(fs.readFileSync(index,'utf8'),'my customizations');
 fs.writeFileSync(index,'v1');
 save('public/index.html','v2');
 save('public/scripts/client.js','(broken');
 commit();
 assert.equal(await run(),'failed');
 assert.equal(head(),original);
 assert.equal(fs.readFileSync(index,'utf8'),'v1');
 save('public/scripts/client.js','void 1;');
 commit();
 assert.equal(await run(),'updated');
 assert.equal(head(),git(upstream,'rev-parse','HEAD'));
 assert.equal(fs.readFileSync(index,'utf8'),'v2');
 assert.equal(git(local,'worktree','list','--porcelain').split('worktree ').length,2);
 git(local,'commit','--allow-empty','-m','test: keep local work');
 const ahead=head();
 save('public/index.html','v3');
 commit();
 assert.equal(await run(),'diverged');
 assert.equal(head(),ahead);
});
