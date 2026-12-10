import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { managedEncryptionEnabled, idPattern, inspect, store, workspace } from './core.ts';
import { recoveryStatus } from './recovery.ts';
import { controlStatus } from './security/control.ts';
export function scanIntegrity(root:string, offset=0, limit=25){
 if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(limit)||limit<1||limit>100)throw Error('Invalid scan range');
 const base=workspace(root),dir=store(base),ids=readdirSync(join(dir,'checkpoints')).filter(n=>n.endsWith('.json')&&idPattern.test(n.slice(0,-5))).sort().map(n=>n.slice(0,-5));
 const items=ids.slice(offset,offset+limit).map(id=>{try{return {id,valid:true,files:inspect(base,id).files.length};}catch{return {id,valid:false};}});
 return {total:ids.length,offset,scanned:items.length,invalid:items.filter(x=>!x.valid).length,nextOffset:offset+items.length<ids.length?offset+items.length:null,items,scope:'selected checkpoint manifests and objects; not an authentication or complete store audit'};
}
export function diagnostics(root:string){let recovery;try{recovery=recoveryStatus(root);}catch{recovery={error:'Recovery journal requires operator review'};}return {control:controlStatus(root),recovery,integrity:scanIntegrity(root),liveStorageEncryption:false,managedRecordEncryption:managedEncryptionEnabled(root),independentAudit:false};}
