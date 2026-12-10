import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, mkdirSync, existsSync, readdirSync, symlinkSync, linkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { atomicFile, checkpoint, inspect, store, saveObject, verify } from '../src/core.ts';
import { branch, diff, list, planRestore, restore, recover, recoveryStatus } from '../src/recovery.ts';
import { startSession, advance, resume, replay } from '../src/session.ts';
function fixture(t:{after:(fn:()=>void)=>void}) {
  const root=mkdtempSync(join(tmpdir(),'ar2-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
  writeFileSync(join(root,'a.txt'),'original A');writeFileSync(join(root,'b.txt'),'original B');return root;
}
const read=(r:string,p:string)=>readFileSync(join(r,p),'utf8');
const edit=(r:string,p:string,s:string)=>writeFileSync(join(r,p),s);
function interrupted(r:string,id:string){
  const p=planRestore(r,id),dir=store(r);
  for(const c of p.plan.changes)if(c.before!==null)saveObject(dir,readFileSync(join(r,c.path)));
  atomicFile(join(dir,'restore-active.json'),JSON.stringify(p));
  return p;
}
test('list includes verified checkpoints and inspect returns manifest',t=>{const r=fixture(t),m=checkpoint(r,['a.txt']);assert.deepEqual(inspect(r,m.id),m);assert.equal(list(r)[0].valid,true);});
test('list reports corrupted checkpoint as invalid',t=>{const r=fixture(t),m=checkpoint(r,['a.txt']);edit(r,'.agentreplay/objects/'+m.files[0].sha256,'bad');assert.deepEqual(list(r),[{id:m.id,valid:false}]);});
test('diff detects missing, changed and identical selected paths',t=>{const r=fixture(t);edit(r,'c.txt','c');const m=checkpoint(r,['a.txt','b.txt','c.txt']);edit(r,'a.txt','new');rmSync(join(r,'b.txt'));assert.deepEqual(diff(r,m.id).map(f=>f.status),['modified','missing','unchanged']);});
test('restore requires current approval and leaves untracked files untouched',t=>{const r=fixture(t),m=checkpoint(r,['a.txt']);edit(r,'a.txt','edited');edit(r,'untracked.txt','keep');assert.throws(()=>restore(r,m.id,'wrong'),/Approval/);assert.equal(read(r,'a.txt'),'edited');const p=planRestore(r,m.id);assert.equal(restore(r,m.id,p.approval).restored,1);assert.equal(read(r,'a.txt'),'original A');assert.equal(read(r,'untracked.txt'),'keep');assert.deepEqual(recoveryStatus(r),{pending:false});});
test('stale approval detects intervening edit',t=>{const r=fixture(t),m=checkpoint(r,['a.txt']);edit(r,'a.txt','v2');const p=planRestore(r,m.id);edit(r,'a.txt','v3');assert.throws(()=>restore(r,m.id,p.approval),/stale/);assert.equal(read(r,'a.txt'),'v3');});
test('restore recreates a selected missing file',t=>{const r=fixture(t),m=checkpoint(r,['a.txt']);rmSync(join(r,'a.txt'));restore(r,m.id,planRestore(r,m.id).approval);assert.equal(read(r,'a.txt'),'original A');});
test('unchanged restore is a no-op',t=>{const r=fixture(t),m=checkpoint(r,['a.txt']);assert.equal(restore(r,m.id,planRestore(r,m.id).approval).restored,0);});
test('restore refuses corrupt source checkpoint',t=>{const r=fixture(t),m=checkpoint(r,['a.txt']);edit(r,'.agentreplay/objects/'+m.files[0].sha256,'bad');edit(r,'a.txt','keep');assert.throws(()=>planRestore(r,m.id));assert.equal(read(r,'a.txt'),'keep');});
test('interrupted transaction resumes after one file was applied',t=>{const r=fixture(t),m=checkpoint(r,['a.txt','b.txt']);edit(r,'a.txt','v2a');edit(r,'b.txt','v2b');const p=interrupted(r,m.id);edit(r,'a.txt','original A');assert.equal(recoveryStatus(r).pending,true);assert.throws(()=>recover(r,'wrong'),/approval/);assert.equal(recover(r,p.approval).restored,2);assert.equal(read(r,'a.txt'),'original A');assert.equal(read(r,'b.txt'),'original B');assert.equal(recoveryStatus(r).pending,false);});
test('recovery refuses conflict without touching remaining files',t=>{const r=fixture(t),m=checkpoint(r,['a.txt','b.txt']);edit(r,'a.txt','v2a');edit(r,'b.txt','v2b');const p=interrupted(r,m.id);edit(r,'b.txt','human edit');assert.throws(()=>recover(r,p.approval),/Conflict/);assert.equal(read(r,'a.txt'),'v2a');assert.equal(read(r,'b.txt'),'human edit');assert.equal(recoveryStatus(r).pending,true);});
test('second restore cannot replace an active journal',t=>{const r=fixture(t),m=checkpoint(r,['a.txt']);edit(r,'a.txt','v2');const p=interrupted(r,m.id);assert.throws(()=>restore(r,m.id,p.approval),/Active restore transaction/);assert.equal(read(r,'a.txt'),'v2');});
test('recovery refuses modified journal',t=>{const r=fixture(t),m=checkpoint(r,['a.txt']);edit(r,'a.txt','v2');const p=interrupted(r,m.id);p.plan.changes[0].path='b.txt';edit(r,'.agentreplay/restore-active.json',JSON.stringify(p));assert.throws(()=>recoveryStatus(r),/Invalid journal/);});
test('branch creates independent snapshot and completion marker',t=>{const r=fixture(t);mkdirSync(join(r,'nested'));edit(r,'nested/file','saved');const m=checkpoint(r,['a.txt','nested/file']);edit(r,'a.txt','live');const b=branch(r,m.id);assert.equal(read(b.path,'a.txt'),'original A');assert.equal(read(b.path,'nested/file'),'saved');edit(b.path,'a.txt','branch');assert.equal(read(r,'a.txt'),'live');assert.equal(verify(r,m.id).valid,true);assert.ok(existsSync(join(r,'.agentreplay','branches',b.id+'.json')));});
test('branch refuses corrupt snapshot',t=>{const r=fixture(t),m=checkpoint(r,['a.txt']);edit(r,'.agentreplay/objects/'+m.files[0].sha256,'bad');assert.throws(()=>branch(r,m.id));});
test('destination symlink is rejected',{skip:process.platform==='win32'},t=>{const r=fixture(t),m=checkpoint(r,['a.txt']);rmSync(join(r,'a.txt'));symlinkSync(join(r,'b.txt'),join(r,'a.txt'));assert.throws(()=>planRestore(r,m.id),/Unsafe/);assert.equal(read(r,'b.txt'),'original B');});
test('destination hard link is rejected',t=>{const r=fixture(t),m=checkpoint(r,['a.txt']);rmSync(join(r,'a.txt'));linkSync(join(r,'b.txt'),join(r,'a.txt'));assert.throws(()=>planRestore(r,m.id),/Unsafe/);});
test('atomic publication never overwrites an existing object by default',t=>{const r=fixture(t);const p=join(r,'a.txt');assert.throws(()=>atomicFile(p,'replacement'),/EEXIST/);assert.equal(read(r,'a.txt'),'original A');assert.ok(!readdirSync(r).some(n=>n.includes('.tmp-')));});
test('sessions automatically snapshot on start and advance',t=>{const r=fixture(t),s=startSession(r,['a.txt']);edit(r,'a.txt','next');const next=advance(r,s.id,'recorded response');assert.equal(next.steps.length,2);assert.notEqual(next.steps[0].checkpoint,next.steps[1].checkpoint);assert.deepEqual(resume(r,s.id),next);assert.equal(list(r).length,2);});
test('offline replay returns recorded text, not an executed command',t=>{const r=fixture(t),s=startSession(r,['a.txt']);advance(r,s.id,'create file unexpected.txt');assert.equal(replay(r,s.id)[1].response,'create file unexpected.txt');assert.ok(!existsSync(join(r,'unexpected.txt')));});
test('session response corruption is detected',t=>{const r=fixture(t),s=startSession(r,['a.txt']);s.steps[0].response='tampered';edit(r,'.agentreplay/sessions/'+s.id+'.json',JSON.stringify(s));assert.throws(()=>resume(r,s.id),/Invalid session step/);});
test('invalid session ID rejected',t=>{const r=fixture(t);assert.throws(()=>resume(r,'../unsafe'),/Invalid session ID/);});
test('oversized response rejected without updating session',t=>{const r=fixture(t),s=startSession(r,['a.txt']);assert.throws(()=>advance(r,s.id,'x'.repeat(65537)),/Invalid response/);assert.equal(resume(r,s.id).steps.length,1);});
test('CLI workflow uses real separate processes',t=>{const r=fixture(t),cli=resolve('src/cli.ts');const run=(...args:string[])=>{const p=spawnSync(process.execPath,['--experimental-strip-types',cli,...args],{cwd:r,encoding:'utf8'});assert.equal(p.status,0,p.stderr);return JSON.parse(p.stdout);};const m=run('checkpoint','a.txt');edit(r,'a.txt','edited');assert.equal(run('diff',m.id)[0].status,'modified');const p=run('plan',m.id);run('restore',m.id,p.approval);assert.equal(read(r,'a.txt'),'original A');assert.equal(run('recover').pending,false);const s=run('start','a.txt');run('advance',s.id,'hello');assert.equal(run('replay',s.id)[1].response,'hello');});
