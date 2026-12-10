// Opt-in, fresh-workspace managed-record encryption. Not an OS security boundary.
import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const MAGIC=Buffer.from('AR9ENC01');
export const overhead=36;
const markerName='encrypted-v1.json';
const missing=(e:unknown)=>(e as NodeJS.ErrnoException).code==='ENOENT';
function key(){const s=process.env.AGENTREPLAY_STORAGE_KEY;if(typeof s!=='string'||!/^[0-9a-fA-F]{64}$/.test(s))throw Error('Storage key required (32-byte hex)');return Buffer.from(s,'hex');}
function mac(k:Buffer,id:string){return createHmac('sha256',k).update('agentreplay:storage:v1:'+id).digest();}
export function encryptionMarker(dir:string){return join(dir,markerName);}
export function newMarker(){const k=key();try{const id=randomBytes(16).toString('hex');return JSON.stringify({version:1,id,check:mac(k,id).toString('hex')});}finally{k.fill(0);}}
function mode(dir:string):{id:string;key:Buffer}|null{
 let st;try{st=lstatSync(encryptionMarker(dir));}catch(e){if(missing(e))return null;throw e;}
 if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1||st.size>1024)throw Error('Unsafe encryption marker');
 const m=JSON.parse(readFileSync(encryptionMarker(dir),'utf8'));
 if(m?.version!==1||typeof m.id!=='string'||!/^[a-f0-9]{32}$/.test(m.id)||typeof m.check!=='string'||!/^[a-f0-9]{64}$/.test(m.check))throw Error('Invalid encryption marker');
 const k=key();if(!timingSafeEqual(mac(k,m.id),Buffer.from(m.check,'hex'))){k.fill(0);throw Error('Incorrect storage key');}return {id:m.id,key:k};
}
export function encryptedMode(dir:string){const m=mode(dir);if(m)m.key.fill(0);return m!==null;}
function aad(id:string,path:string){return Buffer.from(JSON.stringify(['agentreplay',1,id,path]),'utf8');}
export function seal(dir:string,path:string,plain:Uint8Array){const m=mode(dir);if(!m){if(process.env.AGENTREPLAY_STORAGE_KEY!==undefined)throw Error('Storage key set but encryption marker missing');return Buffer.from(plain);}try{const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',m.key,iv);c.setAAD(aad(m.id,path));return Buffer.concat([MAGIC,iv,c.update(plain),c.final(),c.getAuthTag()]);}finally{m.key.fill(0);}}
export function unseal(dir:string,path:string,raw:Buffer){const m=mode(dir);const encrypted=raw.subarray(0,MAGIC.length).equals(MAGIC);if(!m){if(encrypted||process.env.AGENTREPLAY_STORAGE_KEY!==undefined)throw Error('Encrypted record or key without storage marker');return raw;}try{if(!encrypted||raw.length<overhead)throw Error('Expected authenticated record');const d=createDecipheriv('aes-256-gcm',m.key,raw.subarray(8,20));d.setAAD(aad(m.id,path));d.setAuthTag(raw.subarray(-16));return Buffer.concat([d.update(raw.subarray(20,-16)),d.final()]);}finally{m.key.fill(0);}}
