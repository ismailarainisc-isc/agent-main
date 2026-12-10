import { withWorkspaceWrite } from './security/control.ts';
import { randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, readdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { atomicFile, managedRead, managedWrite, managedEncryptionEnabled, checkpoint, digest, directory, idPattern, inspect, objectBytes, parts, regular, readRegular, saveObject, store, syncParent, workspace } from './core.ts';

type Change = {path: string; before: string | null; after: string; mode: number};
type Plan = {version: 1; checkpoint: string; changes: Change[]};
const missing = (e: unknown) => (e as NodeJS.ErrnoException).code === 'ENOENT';
const json = (value: unknown) => JSON.stringify(value);
function target(root: string, path: string) {
  const segments = parts(path); let p = root;
  for (const segment of segments.slice(0,-1)) {
    p = join(p, segment); const st = lstatSync(p);
    if (!st.isDirectory() || st.isSymbolicLink()) throw new Error('Unsafe parent');
  }
  return join(p, segments.at(-1)!);
}
function current(root: string, path: string) {
  const dest = target(root,path);
  try {
    const st = lstatSync(dest);
    if (!st.isFile() || st.isSymbolicLink() || st.nlink !== 1 || st.size > 16*1024*1024) throw new Error('Unsafe destination');
    const bytes = readRegular(root,parts(path));
    return {dest, bytes, hash:digest(bytes), mode:st.mode & 0o777};
  } catch (e) { if (!missing(e)) throw e; return {dest, bytes:null, hash:null, mode:0o600}; }
}
function token(plan: Plan) { return digest(Buffer.from(json(plan))); }
export function list(root: string) {
  const dir = store(workspace(root));
  return readdirSync(join(dir,'checkpoints')).filter(n=>n.endsWith('.json') && idPattern.test(n.slice(0,-5))).sort().map(n=>{
    try { const m=inspect(root,n.slice(0,-5)); return {id:m.id,createdAt:m.createdAt,count:m.files.length,valid:true}; }
    catch { return {id:n.slice(0,-5),valid:false}; }
  });
}
export function diff(root: string, id: string) {
  const base=workspace(root); const m=inspect(base,id);
  return m.files.map(f=>{
    const c=current(base,f.path);
    return {path:f.path, before:c.hash, after:f.sha256, mode:c.mode, status:c.hash===null?'missing':c.hash===f.sha256?'unchanged':'modified'};
  });
}
export function planRestore(root: string, id: string) {
  const plan:Plan={version:1,checkpoint:id,changes:diff(root,id).filter(c=>c.status!=='unchanged').map(({path,before,after,mode})=>({path,before,after,mode}))};
  return {plan,approval:token(plan)};
}
function journal(dir: string) { return join(dir,'restore-active.json'); }
function readJournal(root: string, dir: string): Plan {
  const entry=JSON.parse(managedRead(dir,['restore-active.json']).toString('utf8'));
  const p=entry.plan as Plan;
  if (p.version!==1 || !Array.isArray(p.changes) || !p.changes.length || token(p)!==entry.approval) throw new Error('Invalid journal');
  const m=inspect(root,p.checkpoint), byPath=new Map(m.files.map(f=>[f.path,f.sha256]));
  const seen=new Set<string>();
  for(const c of p.changes){
    parts(c.path);
    if(seen.has(c.path)||byPath.get(c.path)!==c.after||!Number.isInteger(c.mode)||c.mode<0||c.mode>0o777) throw new Error('Invalid journal change');
    seen.add(c.path); if(c.before!==null) objectBytes(dir,c.before); objectBytes(dir,c.after);
  }
  return p;
}
function apply(root:string, dir:string, plan:Plan) {
  // Preflight every file; already-applied files are safe to skip after interruption.
  for(const c of plan.changes){ const hash=current(root,c.path).hash; if(hash!==c.before&&hash!==c.after) throw new Error('Conflict: '+c.path); }
  for(const c of plan.changes){
    const now=current(root,c.path); if(now.hash===c.after) continue;
    if(now.hash!==c.before) throw new Error('Conflict: '+c.path);
    atomicFile(now.dest,objectBytes(dir,c.after),now.hash!==null,c.mode);
  }
  for(const c of plan.changes) if(current(root,c.path).hash!==c.after) throw new Error('Restore verification failed');
  unlinkSync(journal(dir)); syncParent(journal(dir));
  return {restored:plan.changes.length,checkpoint:plan.checkpoint};
}
function restoreInternal(root:string,id:string,approval:string) {
  const base=workspace(root),dir=store(base),p=planRestore(base,id);
  try { lstatSync(rollbackMarker(dir)); throw Error('Rollback marker exists; operator review required'); } catch(e){if(!missing(e))throw e;}
  try { lstatSync(journal(dir)); throw Error('Active restore transaction; review recovery first'); } catch(e){if(!missing(e))throw e;}
  if(p.approval!==approval) throw new Error('Approval mismatch or stale workspace');
  if(!p.plan.changes.length) return {restored:0,checkpoint:id};
  for(const c of p.plan.changes){const now=current(base,c.path);if(now.hash!==c.before) throw new Error('Conflict: '+c.path);if(now.bytes) saveObject(dir,now.bytes);}
  managedWrite(dir,['restore-active.json'],json(p)); // exclusive publication; never replaces an active transaction
  return apply(base,dir,p.plan);
}
export function recoveryStatus(root:string){
  const base=workspace(root),dir=store(base);
  try{const plan=readJournal(base,dir);return {pending:true,plan,approval:token(plan),...(rollbackPending(dir,plan)?{direction:'rollback' as const}:{})};}
  catch(e){if(missing(e)&&!readdirSync(dir).includes('restore-active.json')){if(readdirSync(dir).includes('rollback-active.json'))throw Error('Orphan rollback marker; operator review required');return {pending:false};}throw e;}
}
function recoverInternal(root:string,approval:string){
  const base=workspace(root),dir=store(base),plan=readJournal(base,dir);
  if(rollbackPending(dir,plan))throw Error('Rollback in progress; use rollback command');
  if(token(plan)!==approval)throw new Error('Recovery approval mismatch');
  return apply(base,dir,plan);
}
function branchInternal(root:string,id:string){
  const base=workspace(root),dir=store(base),m=inspect(base,id);
  if(managedEncryptionEnabled(root))throw Error('Plaintext branch copies disabled in encrypted storage mode');
  const branches=join(dir,'branches');directory(branches);
  const branchId=randomUUID(),dest=join(branches,branchId);mkdirSync(dest,{mode:0o700});
  // Publish the completion marker only after all verified bytes have been copied.
  for(const f of m.files){ const segments=parts(f.path);let parent=dest;for(const seg of segments.slice(0,-1)){parent=join(parent,seg);directory(parent);}
    atomicFile(join(parent,segments.at(-1)!),objectBytes(dir,f.sha256)); }
  atomicFile(join(branches,branchId+'.json'),json({id:branchId,checkpoint:id}));
  return {id:branchId,checkpoint:id,path:dest};
}

export function restore(root:string,id:string,approval:string) { return withWorkspaceWrite(root,()=>restoreInternal(root,id,approval)); }

export function recover(root:string,approval:string) { return withWorkspaceWrite(root,()=>recoverInternal(root,approval)); }

export function branch(root:string,id:string) { return withWorkspaceWrite(root,()=>branchInternal(root,id)); }

// Rollback direction is persisted before any write, so an interrupted rollback
// cannot accidentally be continued as a forward restore. Only cooperative,
// quiescent local workspaces are supported.
function rollbackMarker(dir:string){return join(dir,'rollback-active.json');}
function rollbackToken(plan:Plan){return digest(Buffer.from('rollback:v1:'+json(plan)));}
function rollbackPending(dir:string,plan:Plan){
  try { const m=JSON.parse(managedRead(dir,['rollback-active.json']).toString('utf8')); if(m.approval!==rollbackToken(plan))throw Error('Invalid rollback marker'); return true; }
  catch(e){if(missing(e))return false;throw e;}
}
export function planRollback(root:string){
  const base=workspace(root),dir=store(base),plan=readJournal(base,dir);
  return {plan,approval:rollbackToken(plan),direction:'rollback' as const};
}
export function rollback(root:string,approval:string){return withWorkspaceWrite(root,()=>{
  const base=workspace(root),dir=store(base),plan=readJournal(base,dir);
  if(approval!==rollbackToken(plan))throw Error('Rollback approval mismatch');
  for(const c of plan.changes){const h=current(base,c.path).hash;if(h!==c.before&&h!==c.after)throw Error('Conflict: '+c.path);}
  if(!rollbackPending(dir,plan))managedWrite(dir,['rollback-active.json'],json({approval}));
  for(const c of [...plan.changes].reverse()){
    const now=current(base,c.path);if(now.hash===c.before)continue;
    if(now.hash!==c.after)throw Error('Conflict: '+c.path);
    if(c.before===null){unlinkSync(now.dest);syncParent(now.dest);}
    else atomicFile(now.dest,objectBytes(dir,c.before),true,c.mode);
  }
  for(const c of plan.changes)if(current(base,c.path).hash!==c.before)throw Error('Rollback verification failed');
  // Clear journal first: after a crash the orphan marker is safe to retain,
  // but blocks future restore until explicitly reviewed and removed.
  unlinkSync(journal(dir));syncParent(journal(dir));unlinkSync(rollbackMarker(dir));syncParent(rollbackMarker(dir));
  return {rolledBack:plan.changes.length,checkpoint:plan.checkpoint};
});}
