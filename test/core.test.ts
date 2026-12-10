import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, symlinkSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkpoint, record, verify } from '../src/core.ts';
function fixture(t: { after: (fn: () => void) => void }) {
  const root = mkdtempSync(join(tmpdir(), 'agentreplay-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(join(root, 'a.txt'), 'hello');
  return root;
}
test('binary and text snapshots survive workspace edits', t => {
  const r = fixture(t); writeFileSync(join(r, 'b.bin'), Buffer.from([0,255,1]));
  const m = checkpoint(r, ['b.bin','a.txt']);
  writeFileSync(join(r,'a.txt'),'changed');
  assert.deepEqual(verify(r,m.id),{id:m.id,valid:true,count:2});
  assert.deepEqual(m.files.map(f=>f.path),['a.txt','b.bin']);
});
test('deduplicates objects across checkpoints',t=>{
  const r=fixture(t); const a=checkpoint(r,['a.txt']); const b=checkpoint(r,['a.txt']);
  assert.notEqual(a.id,b.id); assert.equal(a.files[0].sha256,b.files[0].sha256);
});
test('detects corrupt object',t=>{
  const r=fixture(t); const m=checkpoint(r,['a.txt']);
  writeFileSync(join(r,'.agentreplay','objects',m.files[0].sha256),'wrong');
  assert.throws(()=>verify(r,m.id),/integrity/); assert.throws(()=>checkpoint(r,['a.txt']),/verification/);
});
test('rejects traversal, secrets and duplicate paths',t=>{
  const r=fixture(t); writeFileSync(join(r,'.env'),'SECRET=demo');
  for(const p of ['../a.txt','/a.txt','a\\b','.env','.agentreplay/events.jsonl','NUL.txt']) assert.throws(()=>checkpoint(r,[p]));
  assert.throws(()=>checkpoint(r,['a.txt','A.txt'])); assert.throws(()=>verify(r,'../bad'));
});
test('records structured metadata only',t=>{
  const r=fixture(t); const a=record(r,'task.started'); const b=record(r,'tool.completed');
  const events=readFileSync(join(r,'.agentreplay','events.jsonl'),'utf8').trim().split('\n').map(s=>JSON.parse(s));
  assert.deepEqual(events,[a,b]); assert.throws(()=>record(r,'contains spaces'));
});
test('rejects symlink paths', {skip:process.platform==='win32'},t=>{
  const r=fixture(t); symlinkSync(join(r,'a.txt'),join(r,'link'));
  assert.throws(()=>checkpoint(r,['link']),/symlinks/);
  mkdirSync(join(r,'real')); writeFileSync(join(r,'real','file'),'x'); symlinkSync(join(r,'real'),join(r,'dir'));
  assert.throws(()=>checkpoint(r,['dir/file']),/symlinks/);
});
test('rejects tampered manifest paths',t=>{
  const r=fixture(t); const m=checkpoint(r,['a.txt']); m.files[0].path='../escape';
  writeFileSync(join(r,'.agentreplay','checkpoints',m.id+'.json'),JSON.stringify(m));
  assert.throws(()=>verify(r,m.id));
});
