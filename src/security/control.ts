import { managedRead, managedWrite, syncParent } from '../core.ts';
import { encryptedMode } from './live.ts';
import { randomUUID } from 'node:crypto';
import { closeSync, existsSync, fsyncSync, lstatSync, mkdirSync, openSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { realpathSync } from 'node:fs';
const active=new Set<string>();
function directory(path:string){try{mkdirSync(path,{mode:0o700});}catch(e){if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;}const s=lstatSync(path);if(!s.isDirectory()||s.isSymbolicLink())throw Error('Unsafe control directory');}
function location(root:string){const base=realpathSync(root),store=join(base,'.agentreplay');directory(store);const dir=join(store,'control');directory(dir);return dir;}
function frozen(dir:string){try{const st=lstatSync(join(dir,'frozen'));if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1)throw Error('Unsafe freeze marker');return true;}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return false;throw e;}}
export function withWorkspaceWrite<T>(root:string,fn:()=>T,allowFrozen=false, initializing=false):T{
 const dir=location(root);if(active.has(dir))return fn();const lock=join(dir,'writer.lock');try{mkdirSync(lock,{mode:0o700});}catch(e){if((e as NodeJS.ErrnoException).code==='EEXIST')throw Error('Workspace writer lock exists; review before manual recovery');throw e;}
 active.add(dir);try{const protectedStore=encryptedMode(join(dir,'..'));if(!protectedStore&&!initializing&&process.env.AGENTREPLAY_STORAGE_KEY!==undefined)throw Error('Storage key set but encryption marker missing');if(!allowFrozen&&frozen(dir))throw Error('Workspace writes frozen');return fn();}finally{active.delete(dir);rmdirSync(lock);}
}
export function setFreeze(root:string,on:boolean){return withWorkspaceWrite(root,()=>{const dir=location(root),path=join(dir,'frozen');parseAudit(auditBytes(root));if(on&&!frozen(dir)){const fd=openSync(path,'wx',0o600);try{writeFileSync(fd,'frozen\n');fsyncSync(fd);}finally{closeSync(fd);}syncParent(path);}if(on){audit(root,'freeze');}else{audit(root,'unfreeze');if(frozen(dir)){unlinkSync(path);syncParent(path);}}return {frozen:frozen(dir)};},true);}
export function controlStatus(root:string){const dir=location(root);return {frozen:frozen(dir),writerLock:existsSync(join(dir,'writer.lock')),scope:'cooperating synchronous AgentReplay writers only'};}
const AUDIT_LIMIT=1024*1024;
const kinds=['freeze','unfreeze','vault-created','vault-verified','vault-rotated','vault-exported'] as const;
function auditBytes(root:string){const dir=location(root);try{return managedRead(join(dir,'..'),['control','audit.jsonl'],AUDIT_LIMIT);}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return null;throw e;}}
function parseAudit(bytes:Buffer|null){if(!bytes)return [];if(bytes.length&&bytes.at(-1)!==10)throw Error('Incomplete audit log');return bytes.toString('utf8').trim().split('\n').filter(Boolean).map(line=>{const x=JSON.parse(line);if(typeof x.id!=='string'||typeof x.at!=='string'||!Number.isFinite(Date.parse(x.at))||!kinds.includes(x.kind))throw Error('Invalid audit entry');return {id:x.id,at:x.at,kind:x.kind};});}
export function audit(root:string,kind:typeof kinds[number]){
 const dir=location(root),prior=auditBytes(root);parseAudit(prior);
 const line=Buffer.from(JSON.stringify({id:randomUUID(),at:new Date().toISOString(),kind})+'\n');
 managedWrite(join(dir,'..'),['control','audit.jsonl'],Buffer.concat([prior??Buffer.alloc(0),line]),prior!==null,AUDIT_LIMIT);
}
export function readAudit(root:string){return parseAudit(auditBytes(root));}
