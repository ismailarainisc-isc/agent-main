import { encryptedMode, encryptionMarker, newMarker, overhead, seal, unseal } from './security/live.ts';
import { withWorkspaceWrite } from './security/control.ts';
import { createHash, randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync, openSync, fsyncSync, closeSync, linkSync, unlinkSync, renameSync, fstatSync, readSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';

const MAX = 16 * 1024 * 1024;
export const digest = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');
const hashPattern = /^[a-f0-9]{64}$/;
export const idPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
export type Entry = { path: string; sha256: string; size: number };
export type Checkpoint = { version: 1; id: string; createdAt: string; files: Entry[] };

export function parts(path: string): string[] {
  if (typeof path!=='string' || !path || isAbsolute(path) || /[\\:\u0000-\u001f\u007f]/.test(path)) throw new Error('Unsafe path');
  const segments = path.split('/');
  if (segments.some(s => !s || s === '.' || s === '..' || /[. ]$/.test(s) || /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(s) || /[<>"|?*]/.test(s) || /^(?:\.git|\.agentreplay|node_modules|\.env(?:\..*)?|\.ssh|\.npmrc|\.netrc|credentials(?:\.json)?|id_rsa|id_ed25519)$/i.test(s) || /\.(?:pem|key|pfx|p12)$/i.test(s))) throw new Error('Excluded or unsafe path');
  return segments;
}
export function regular(root: string, segments: string[], max = MAX): string {
  let current = root;
  for (const [i, segment] of segments.entries()) {
    current = join(current, segment);
    const st = lstatSync(current);
    if (st.isSymbolicLink() || (i === segments.length - 1 ? !st.isFile() || st.nlink !== 1 : !st.isDirectory())) throw new Error('Expected regular file without symlinks');
    if (i === segments.length - 1 && st.size > max) throw new Error('File exceeds size limit');
  }
  return current;
}
// Read through one descriptor, rejecting a changed identity and bounding allocation.
// This narrows accidental races; it is not a hostile filesystem sandbox.
export function readRegular(root:string,segments:string[],max=MAX):Buffer {
  const path=regular(root,segments,max), before=lstatSync(path);
  const fd=openSync(path,'r');
  try {
    const st=fstatSync(fd);
    if(!st.isFile()||st.nlink!==1||st.dev!==before.dev||st.ino!==before.ino||st.size>max)throw Error('Unsafe or changed file');
    const data=Buffer.alloc(st.size+1);let offset=0;
    while(offset<data.length){const n=readSync(fd,data,offset,data.length-offset,null);if(n===0)break;offset+=n;}
    const after=fstatSync(fd),named=lstatSync(path);
    if(offset!==st.size||after.size!==st.size||after.mtimeMs!==st.mtimeMs||after.ctimeMs!==st.ctimeMs||named.dev!==st.dev||named.ino!==st.ino||named.isSymbolicLink()||named.nlink!==1)throw Error('File changed during read');
    return data.subarray(0,offset);
  }finally{closeSync(fd);}
}
export function directory(path: string): void {
  try { mkdirSync(path, { mode: 0o700 }); } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e; }
  const st = lstatSync(path);
  if (!st.isDirectory() || st.isSymbolicLink()) throw new Error('Unsafe storage directory');
}
export function store(root: string): string {
  const dir = join(root, '.agentreplay');
  directory(dir); directory(join(dir, 'objects')); directory(join(dir, 'checkpoints'));
  return dir;
}
export function workspace(root: string): string { return realpathSync(resolve(root)); }
// On POSIX, flush directory metadata as well as file contents. Windows lacks a
// portable Node directory fsync; real power-loss durability remains unverified.
export function syncParent(path: string): void {
  if (process.platform === 'win32') return;
  const fd = openSync(dirname(path), 'r');
  try { fsyncSync(fd); } finally { closeSync(fd); }
}
// Publish complete files with same-directory staging.
export function atomicFile(path: string, data: string | Uint8Array, replace = false, mode = 0o600): void {
  const temp = path + '.tmp-' + randomUUID();
  const fd = openSync(temp, 'wx', mode);
  try {
    try { writeFileSync(fd, data); fsyncSync(fd); } finally { closeSync(fd); }
    if (replace) renameSync(temp, path); else { linkSync(temp, path); unlinkSync(temp); }
    syncParent(path);
  } finally { try { unlinkSync(temp); } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; } }
}
// Encrypt only the explicitly managed record paths; workspace file writes stay unchanged.
export function managedRead(dir:string,segments:string[],max=MAX):Buffer {
  const raw=readRegular(dir,segments,max+overhead);
  if(raw.length>max+overhead)throw Error('Record size limit');
  const data=unseal(dir,segments.join('/'),raw);
  if(data.length>max)throw Error('Record size limit');return data;
}
export function managedWrite(dir:string,segments:string[],data:string|Uint8Array,replace=false,max=MAX):void {
  const bytes=typeof data==='string'?Buffer.from(data):data;if(bytes.length>max)throw Error('Record size limit');
  atomicFile(join(dir,...segments),seal(dir,segments.join('/'),bytes),replace);
}
export function initializeEncryptedStorage(root:string){return withWorkspaceWrite(root,()=>{
  const dir=store(workspace(root));
  // Do not silently migrate or mix existing plaintext and encrypted records.
  if(readdirSync(dir).some(n=>!['objects','checkpoints','control'].includes(n))||readdirSync(join(dir,'objects')).length||readdirSync(join(dir,'checkpoints')).length||readdirSync(join(dir,'control')).some(n=>n!=='writer.lock'))throw Error('Encryption initialization requires an empty AgentReplay store');
  atomicFile(encryptionMarker(dir),newMarker());return {encrypted:true,scope:'managed checkpoint, event, session, trace, restore and audit records'};
},false,true);}
export function managedEncryptionEnabled(root:string){return encryptedMode(store(workspace(root)));}
export function objectBytes(dir: string, hash: string): Buffer {
  if (typeof hash!=='string'||!hashPattern.test(hash)) throw new Error('Invalid object hash');
  const bytes = managedRead(dir,['objects',hash]);
  if (digest(bytes) !== hash) throw new Error('Object integrity mismatch');
  return bytes;
}
export function saveObject(dir: string, data: Uint8Array): string {
  if (data.length > MAX) throw new Error('File exceeds limit');
  const hash = digest(data);
  try { managedWrite(dir,['objects',hash],data); }
  catch (e) { if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
    try { objectBytes(dir, hash); } catch { throw new Error('Existing object failed verification'); }
  }
  return hash;
}
function recordInternal(root: string, kind: string): { version: 1; id: string; at: string; kind: string } {
  if (!/^[a-z][a-z0-9_.-]{0,63}$/.test(kind)) throw new Error('Invalid event kind');
  const dir = store(workspace(root));
  const event = { version: 1 as const, id: randomUUID(), at: new Date().toISOString(), kind };
  const path = join(dir, 'events.jsonl');
  try { regular(dir, ['events.jsonl'],MAX+overhead); } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; }
  const line = JSON.stringify(event) + '\n';
  // Refuse an incomplete last record rather than silently concatenating it.
  let prior = Buffer.alloc(0), priorExists=false;
  try { prior = managedRead(dir,['events.jsonl']); priorExists=true; } catch(e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; }
  if (prior.length && prior.at(-1) !== 10) throw Error('Incomplete event log; review required');
  if (prior.length + Buffer.byteLength(line) > MAX) throw Error('Event log size limit');
  if(encryptedMode(dir)||process.env.AGENTREPLAY_STORAGE_KEY!==undefined){managedWrite(dir,['events.jsonl'],Buffer.concat([prior,Buffer.from(line)]),priorExists);return event;}
  const fd = openSync(path, 'a', 0o600);
  try { writeFileSync(fd,line); fsyncSync(fd); } finally { closeSync(fd); }
  syncParent(path);
  return event;
}
function checkpointInternal(root: string, paths: string[]): Checkpoint {
  if (!Array.isArray(paths) || paths.some(p=>typeof p!=='string') || !paths.length || paths.length > 1000 || new Set(paths.map(p => p.toLowerCase())).size !== paths.length) throw new Error('Select 1–1000 distinct paths');
  const base = workspace(root);
  const dir = store(base);
  const files: Entry[] = [];
  let total = 0;
  for (const path of [...paths].sort()) {
    const data = readRegular(base,parts(path));
    if (data.length > MAX || (total += data.length) > 64 * 1024 * 1024) throw new Error('Checkpoint size limit exceeded');
    const sha256 = saveObject(dir, data);
    files.push({ path, sha256, size: data.length });
  }
  const manifest: Checkpoint = { version: 1, id: randomUUID(), createdAt: new Date().toISOString(), files };
  managedWrite(dir,['checkpoints',manifest.id+'.json'],JSON.stringify(manifest,null,2)+'\n');
  return manifest;
}
export function inspect(root: string, id: string): Checkpoint {
  if (!idPattern.test(id)) throw new Error('Invalid checkpoint ID');
  const dir = store(workspace(root));
  const m = JSON.parse(managedRead(dir,['checkpoints',id+'.json']).toString('utf8')) as Checkpoint;
  if (!m || m.version !== 1 || m.id !== id || typeof m.createdAt !== 'string' || !Number.isFinite(Date.parse(m.createdAt)) || !Array.isArray(m.files) || !m.files.length || m.files.length > 1000) throw new Error('Invalid manifest');
  const seen = new Set<string>();
  let total = 0;
  for (const item of m.files) {
    if (!item || typeof item.path !== 'string') throw Error('Invalid manifest entry');
    parts(item.path);
    if (seen.has(item.path.toLowerCase()) || typeof item.sha256!=='string' || !hashPattern.test(item.sha256) || !Number.isInteger(item.size) || item.size < 0 || item.size > MAX) throw new Error('Invalid manifest entry');
    seen.add(item.path.toLowerCase());
    if ((total += item.size) > 64 * 1024 * 1024) throw Error('Manifest size limit');
    const bytes = objectBytes(dir,item.sha256);
    if (bytes.length !== item.size || digest(bytes) !== item.sha256) throw new Error('Object integrity mismatch');
  }
  return m;
}
export function verify(root: string, id: string): { id: string; valid: true; count: number } {
  return {id, valid: true, count: inspect(root, id).files.length};
}

export function record(root:string,kind:string) { return withWorkspaceWrite(root,()=>recordInternal(root,kind)); }

export function checkpoint(root:string,paths:string[]) { return withWorkspaceWrite(root,()=>checkpointInternal(root,paths)); }
