import { lineDiff } from './line-diff.ts';
import { diagnostics } from './diagnostics.ts';
import { controlStatus, readAudit } from './security/control.ts';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { randomBytes } from 'node:crypto';
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { managedEncryptionEnabled, managedRead, digest, idPattern, inspect, objectBytes, parts, regular, readRegular, store, workspace } from './core.ts';
import { diff, planRestore, restore, recoveryStatus, recover, planRollback, rollback } from './recovery.ts';
import { resume, replay } from './session.ts';
import { parseTrace } from './integration/index.ts';

const assets = fileURLToPath(new URL('../dashboard/', import.meta.url));
const limit = 200, bodyLimit = 16 * 1024;
class HttpError extends Error { status:number; constructor(status:number, message:string) { super(message); this.status=status; } }
// Node 22's strip-types mode does not support parameter properties.
const fail=(status:number,message:string):never=>{throw new HttpError(status,message);};
const absent=(e:unknown)=>(e as NodeJS.ErrnoException).code==='ENOENT';
function jsonFile(dir:string,segments:string[]){return JSON.parse(managedRead(dir,segments).toString('utf8'));}
function ids(dir:string,sub:string){
  const path=join(dir,sub);
  try {const st=lstatSync(path); if(!st.isDirectory()||st.isSymbolicLink())throw new Error('Unsafe store directory');}
  catch(e){if(absent(e))return [];throw e;}
  return readdirSync(path).filter(n=>n.endsWith('.json')&&idPattern.test(n.slice(0,-5))).sort().map(n=>n.slice(0,-5));
}
type PageRange={offset:number;size:number};
const defaultRange={offset:0,size:limit};
function range(u:URL):PageRange{const a=u.searchParams.get('offset')??'0',b=u.searchParams.get('limit')??String(limit);if(!/^\d{1,10}$/.test(a)||!/^\d{1,3}$/.test(b)||Number(b)<1||Number(b)>limit)fail(400,'Invalid page range');return {offset:Number(a),size:Number(b)};}
function page<T>(items:T[],r:PageRange=defaultRange){const rows=items.slice(r.offset,r.offset+r.size);return {total:items.length,truncated:r.offset+rows.length<items.length,offset:r.offset,limit:r.size,nextOffset:r.offset+rows.length<items.length?r.offset+rows.length:null,items:rows};}
function events(dir:string,r:PageRange=defaultRange){
  let text:string;
  try{text=managedRead(dir,['events.jsonl']).toString('utf8');}catch(e){if(absent(e))return {...page([],r),invalid:0};throw e;}
  const rows=[];let invalid=0;
  for(const line of text.split('\n')){if(!line.trim())continue;try{const x=JSON.parse(line);if(x.version!==1||!idPattern.test(x.id)||typeof x.at!=='string'||!Number.isFinite(Date.parse(x.at))||! /^(?:[a-z][a-z0-9_.-]{0,63})$/.test(x.kind))throw Error();rows.push({id:x.id,at:x.at,kind:x.kind});}catch{invalid++;}}
  return {...page(rows.reverse(),r),invalid};
}
function checkpoints(root:string,dir:string,r:PageRange=defaultRange){const all=ids(dir,'checkpoints');const p=page(all,r);return {...p,items:p.items.map(id=>{try{const m=inspect(root,id);return {id,createdAt:m.createdAt,count:m.files.length,valid:true};}catch{return {id,valid:false};}})};}
function sessions(root:string,dir:string,r:PageRange=defaultRange){const all=ids(dir,'sessions');const p=page(all,r);return {...p,items:p.items.map(id=>{try{const s=resume(root,id);return {id,steps:s.steps.length,paths:s.paths,valid:true};}catch{return {id,valid:false};}})};}
function branches(root:string,dir:string,r:PageRange=defaultRange){const all=ids(dir,'branches');const p=page(all,r);return {...p,items:p.items.map(id=>{try{const m=jsonFile(dir,['branches',id+'.json']);if(m.id!==id||!idPattern.test(m.checkpoint))throw Error();const cp=inspect(root,m.checkpoint);const b=join(dir,'branches',id);const st=lstatSync(b);if(!st.isDirectory()||st.isSymbolicLink())throw Error();const unchanged=cp.files.every(f=>digest(readRegular(b,parts(f.path)))===f.sha256);return {id,checkpoint:m.checkpoint,files:cp.files.length,valid:true,unchanged};}catch{return {id,valid:false};}})};}
function trace(dir:string,id:string){if(!idPattern.test(id))fail(400,'Invalid trace ID');const t=parseTrace(jsonFile(dir,['traces',id+'.json']));if(t.sessionId!==id)throw Error('Trace ID mismatch');return t;}
function traces(dir:string,r:PageRange=defaultRange){const all=ids(dir,'traces');const p=page(all,r);return {...p,items:p.items.map(id=>{try{const t=trace(dir,id);return {id,events:t.events.length,captureText:t.captureText,valid:true};}catch{return {id,valid:false};}})};}
function usage(dir:string){
 const all=ids(dir,'traces'), providers=new Map<string,{provider:string;completed:number;failed:number;inputTokens:number;outputTokens:number;usageReports:number}>();let invalid=0;
 for(const id of all.slice(0,limit)){try{for(const e of trace(dir,id).events){if(!['model.started','model.completed','model.failed'].includes(e.kind))continue;const p=e.data.provider;if(typeof p!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9_.:/-]{0,127}$/.test(p))continue;const a=providers.get(p)??{provider:p,completed:0,failed:0,inputTokens:0,outputTokens:0,usageReports:0};if(e.kind==='model.completed'){a.completed++;const u=e.data.usage as any;if(u&&Number.isSafeInteger(u.inputTokens)&&u.inputTokens>=0&&Number.isSafeInteger(u.outputTokens)&&u.outputTokens>=0&&Number.isSafeInteger(a.inputTokens+u.inputTokens)&&Number.isSafeInteger(a.outputTokens+u.outputTokens)){a.inputTokens+=u.inputTokens;a.outputTokens+=u.outputTokens;a.usageReports++;}}if(e.kind==='model.failed')a.failed++;providers.set(p,a);}}catch{invalid++;}}
 return {providers:[...providers.values()],tracesScanned:Math.min(all.length,limit),invalid,truncated:all.length>limit,cost:null};
}
function textPreview(b:Buffer){if(b.length>32*1024||b.includes(0))return null;try{return new TextDecoder('utf-8',{fatal:true}).decode(b);}catch{return null;}}
function preview(root:string,dir:string,id:string,path:string){const m=inspect(root,id), f=m.files.find(x=>x.path===path);if(!f)fail(404,'File not in checkpoint');const changes=diff(root,id), c=changes.find(x=>x.path===path)!;const old=objectBytes(dir,f!.sha256);const now=c.before===null?null:readRegular(root,parts(path));if(now&&digest(now)!==c.before)fail(409,'Workspace changed; refresh');const savedText=textPreview(old),currentText=now?textPreview(now):null;return {path,status:c.status,lineDiff:savedText!==null&&currentText!==null?lineDiff(savedText,currentText):null,saved:{hash:f!.sha256,size:old.length,text:textPreview(old)},current:now?{hash:c.before,size:now.length,text:textPreview(now)}:null};}
async function body(req:IncomingMessage){if(req.headers['content-type']!=='application/json')fail(415,'Expected application/json');let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>bodyLimit)fail(413,'Request too large');chunks.push(chunk);}try{const x=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!x||typeof x!=='object'||Array.isArray(x))throw Error();return x;}catch{fail(400,'Invalid JSON body');}}
function idOf(v:unknown){if(typeof v!=='string'||!idPattern.test(v))fail(400,'Invalid ID');return v as string;}
export function dashboard(root:string,options:{allowRestore?:boolean;approvalTtlMs?:number}={}){
 const base=workspace(root),dir=store(base),token=randomBytes(32).toString('hex');let streams=0;
 const approvals=new Map<string,{hash:string;scope:string;expires:number}>();
 const ttl=options.approvalTtlMs??300000;
 if(!Number.isSafeInteger(ttl)||ttl<1||ttl>300000)throw Error('Invalid approval lifetime');
 function issue(hash:string,scope:string){const now=Date.now();for(const [k,v] of approvals)if(v.expires<=now)approvals.delete(k);if(approvals.size>=256)approvals.delete(approvals.keys().next().value!);const ticket=randomBytes(32).toString('hex');approvals.set(ticket,{hash,scope,expires:now+ttl});return ticket;}
 function consume(ticket:string,scope:string){const v=approvals.get(ticket);approvals.delete(ticket);if(!v||v.expires<=Date.now()||v.scope!==scope)fail(409,'Approval expired, already used or invalid');return v!.hash;}

 const server=createServer(async(req,res)=>{
  const send=(code:number,data:unknown)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data));};
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Cross-Origin-Resource-Policy','same-origin');res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
  try{
   const addr=server.address();if(!addr||typeof addr==='string')return fail(503,'Unavailable');const host='127.0.0.1:'+addr.port,origin='http://'+host;
   if(req.headers.host!==host||req.headers.origin&&req.headers.origin!==origin||req.headers['sec-fetch-site']==='cross-site')return fail(403,'Origin not allowed');
   const u=new URL(req.url??'/',origin);if(u.origin!==origin)fail(403,'Origin not allowed');
   const p=u.pathname, method=req.method;
   if(method==='GET'&&['/','/app.js','/style.css'].includes(p)){
    const file=p==='/'?'index.html':p.slice(1);let data=readFileSync(join(assets,file),'utf8');if(p==='/')data=data.replace('__SESSION_TOKEN__',token);
    res.writeHead(200,{'Content-Type':p==='/'?'text/html; charset=utf-8':p.endsWith('.js')?'text/javascript; charset=utf-8':'text/css; charset=utf-8'});res.end(data);return;
   }
   if(!p.startsWith('/api/'))fail(404,'Not found');
   if(req.headers.authorization!=='Bearer '+token)fail(401,'Authentication required');
   if(method==='POST'&&req.headers.origin!==origin)fail(403,'Origin required');
   if(method==='GET'){
    if(p==='/api/overview')return send(200,{workspace:base,checkpoints:ids(dir,'checkpoints').length,sessions:ids(dir,'sessions').length,branches:ids(dir,'branches').length,traces:ids(dir,'traces').length,activity:events(dir),recovery:recoveryStatus(base),allowRestore:options.allowRestore===true});
    if(p==='/api/events')return send(200,events(dir,range(u)));
    if(p==='/api/events/stream'){
     if(streams>=4)fail(429,'Too many event streams');streams++;res.writeHead(200,{'Content-Type':'text/event-stream','Connection':'keep-alive'});let last='';const tick=()=>{try{const data=JSON.stringify(events(dir));if(data!==last){last=data;res.write('data: '+data+'\n\n');}else res.write(': heartbeat\n\n');}catch{res.write('event: unavailable\ndata: {}\n\n');}};tick();const timer=setInterval(tick,3000);res.on('close',()=>{clearInterval(timer);streams--;});return;
    }
    if(p==='/api/checkpoints')return send(200,checkpoints(base,dir,range(u)));
    if(p==='/api/sessions')return send(200,sessions(base,dir,range(u)));
    if(p==='/api/branches')return send(200,branches(base,dir,range(u)));
    if(p==='/api/traces')return send(200,traces(dir,range(u)));
    if(p==='/api/providers'||p==='/api/analytics')return send(200,usage(dir));
    if(p==='/api/security')return send(200,{...controlStatus(base),audit:readAudit(base).slice(-100),storage:managedEncryptionEnabled(base)?'Encrypted managed records; workspace and explicit exports remain plaintext':'legacy plaintext; optional encrypted checkpoint archives',approvalTtlMs:ttl});
    if(p==='/api/diagnostics'){const d=diagnostics(base);return send(200,{...d,recovery:'pending' in d.recovery?{pending:d.recovery.pending}:d.recovery});}
    if(p==='/api/recovery'){const r=recoveryStatus(base);return send(200,{...r,...('approval' in r&&r.approval?{approval:r.direction==='rollback'?null:issue(r.approval,'recover'),rollbackApproval:issue(planRollback(base).approval,'rollback')}:{}),allowRestore:options.allowRestore===true});}
    const match=p.match(/^\/api\/checkpoints\/([^/]+)(\/diff)?$/);if(match){const id=idOf(match[1]);return send(200,match[2]?diff(base,id):inspect(base,id));}
    return fail(404,'Not found');
   }
   if(method==='POST'){
    const b=await body(req);
    if(p==='/api/preview'){if(b.reveal!==true||typeof b.path!=='string')fail(400,'Explicit content reveal required');return send(200,preview(base,dir,idOf(b.id),b.path));}
    if(p==='/api/replay'){const id=idOf(b.id);if(b.type==='session')return send(200,replay(base,id).map(e=>({index:e.index,checkpoint:e.checkpoint,...(b.reveal===true?{response:e.response}:{})})));if(b.type==='trace'){const t=trace(dir,id);return send(200,t.events.map(e=>({seq:e.seq,kind:e.kind,...(b.reveal===true&&t.captureText&&typeof e.data.text==='string'?{text:e.data.text}:{})})));}return fail(400,'Invalid replay type');}
    if(p==='/api/restore/plan'){const id=idOf(b.id),r=planRestore(base,id);return send(200,{...r,approval:issue(r.approval,'restore:'+id),expiresInMs:ttl});}
    if(p==='/api/restore/apply'||p==='/api/recovery/apply'||p==='/api/recovery/rollback'){
      if(!options.allowRestore)fail(403,'Read-only mode');if(b.confirm!==true||typeof b.approval!=='string'||!/^[a-f0-9]{64}$/.test(b.approval))fail(400,'Explicit approval required');
      if(p==='/api/recovery/rollback')return send(200,rollback(base,consume(b.approval,'rollback')));
      if(p==='/api/restore/apply'){const id=idOf(b.id);return send(200,restore(base,id,consume(b.approval,'restore:'+id)));}return send(200,recover(base,consume(b.approval,'recover')));
    }
    return fail(404,'Not found');
   }
   fail(405,'Method not allowed');
  }catch(e){if(!res.headersSent)send(e instanceof HttpError?e.status:409,{error:e instanceof HttpError?e.message:'Operation refused: invalid, unavailable, corrupt or changed local data. Check CLI for details.'});else res.end();}
 });
 server.requestTimeout=15000;server.headersTimeout=10000;server.maxConnections=32;return {server,token};
}
