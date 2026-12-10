import { withWorkspaceWrite } from './security/control.ts';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { atomicFile, managedRead, managedWrite, checkpoint, digest, directory, idPattern, inspect, regular, store, workspace } from './core.ts';

type Step = {checkpoint:string; response:string; hash:string};
type Session = {version:1; id:string; paths:string[]; steps:Step[]};
function location(root:string,id:string){
  if(!idPattern.test(id))throw new Error('Invalid session ID');
  const dir=store(workspace(root));directory(join(dir,'sessions'));
  return {dir,path:join(dir,'sessions',id+'.json')};
}
function step(root:string,paths:string[],response:string):Step{
  if(typeof response!=='string'||Buffer.byteLength(response)>64*1024)throw new Error('Invalid response');
  return {checkpoint:checkpoint(root,paths).id,response,hash:digest(Buffer.from(response))};
}
function startSessionInternal(root:string,paths:string[]){
  const id=randomUUID(),{dir}=location(root,id);
  const s:Session={version:1,id,paths:[...paths].sort(),steps:[step(root,paths,'')]};
  managedWrite(dir,['sessions',id+'.json'],JSON.stringify(s));return s;
}
export function resume(root:string,id:string):Session{
  const {dir}=location(root,id),s=JSON.parse(managedRead(dir,['sessions',id+'.json']).toString('utf8')) as Session;
  if(s.version!==1||s.id!==id||!Array.isArray(s.paths)||!Array.isArray(s.steps)||!s.steps.length||s.steps.length>100)throw new Error('Invalid session');
  for(const entry of s.steps){ const m=inspect(root,entry.checkpoint);if(JSON.stringify(m.files.map(f=>f.path))!==JSON.stringify(s.paths)||typeof entry.response!=='string'||Buffer.byteLength(entry.response)>64*1024||digest(Buffer.from(entry.response))!==entry.hash)throw new Error('Invalid session step'); }
  return s;
}
function advanceInternal(root:string,id:string,response:string){
  const s=resume(root,id);if(s.steps.length>=100)throw new Error('Session step limit reached');
  s.steps.push(step(root,s.paths,response));managedWrite(location(root,id).dir,['sessions',id+'.json'],JSON.stringify(s),true);return s;
}
export function replay(root:string,id:string){
  // Data-only playback: no tools, shell commands, network or provider calls.
  return resume(root,id).steps.map((s,index)=>({index,checkpoint:s.checkpoint,response:s.response}));
}

export function startSession(root:string,paths:string[]) { return withWorkspaceWrite(root,()=>startSessionInternal(root,paths)); }

export function advance(root:string,id:string,response:string) { return withWorkspaceWrite(root,()=>advanceInternal(root,id,response)); }
