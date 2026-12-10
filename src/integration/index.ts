import { createHash, randomUUID } from 'node:crypto';
import { openSync, lstatSync, fstatSync, readFileSync, closeSync } from 'node:fs';
import { join } from 'node:path';
import { withWorkspaceWrite } from '../security/control.ts';
import { atomicFile, managedWrite, directory, store, workspace } from '../core.ts';
export type Usage = {inputTokens:number; outputTokens:number};
export type Request = {model:string; prompt:string};
export type Chunk = {type:'text'; text:string}|{type:'usage'; usage:Usage};
export interface Provider {id:string; models:readonly string[]; stream(request:Readonly<Request>, signal:AbortSignal):AsyncIterable<Chunk>}
export class TransientError extends Error {}
const MAX = 1024*1024, MAX_EVENTS=4096;
const hash = (s:string)=>createHash('sha256').update(s,'utf8').digest('hex');
const bytes = (s:string)=>Buffer.byteLength(s,'utf8');
function label(s:unknown):s is string {return typeof s==='string' && /^[a-zA-Z0-9][a-zA-Z0-9_.:/-]{0,127}$/.test(s);}
function usageValid(u:unknown):u is Usage { const v=u as Usage; return !!v && Number.isSafeInteger(v.inputTokens)&&v.inputTokens>=0&&Number.isSafeInteger(v.outputTokens)&&v.outputTokens>=0; }
export type Event = {seq:number; kind:string; data:Record<string,unknown>};
export type Trace = {version:1; sessionId:string; captureText:boolean; events:Event[]};
export type Envelope = {version:1; payload:string; sha256:string};
export class Recorder {
  #trace:Trace; #secrets:string[]; #persistRoot?:string;
  constructor(opts:{captureText?:boolean; secrets?:readonly string[]; persistRoot?:string}={}){
    this.#trace={version:1,sessionId:randomUUID(),captureText:opts.captureText===true,events:[]};
    this.#persistRoot=opts.persistRoot===undefined?undefined:workspace(opts.persistRoot);
    this.#secrets=[...new Set(opts.secrets??[])].filter(s=>typeof s==='string'&&s.length>0).sort((a,b)=>b.length-a.length);
  }
  // Redact caller-supplied literal secrets and recognizable credential patterns.
  // This is best-effort, not a general DLP boundary.
  redact(text:string){let out=text;for(const secret of this.#secrets)out=out.split(secret).join('[REDACTED]');return out.replace(/\bBearer\s+[A-Za-z0-9._~+\/-]+=*/gi,'Bearer [REDACTED]').replace(/\b(?:sk-[A-Za-z0-9_-]{8,}|ghp_[A-Za-z0-9]{8,})\b/g,'[REDACTED]');}
  get captureText(){return this.#trace.captureText;}
  add(kind:string,data:Record<string,unknown>){
    if(!label(kind)||this.#trace.events.length>=MAX_EVENTS)throw new Error('Trace event limit or invalid kind');
    const event={seq:this.#trace.events.length+1,kind,data:structuredClone(data)};
    // Validate serialized form before changing recorder state. JSON cannot encode
    // cycles or BigInt; a failed event must not poison the existing trace.
    const next=JSON.stringify({...this.#trace,events:[...this.#trace.events,event]});
    if(bytes(next)>MAX)throw new Error('Trace size limit');
    const parsed=JSON.parse(next) as Trace;const validated=parsed.events.at(-1)!;
    if(!validated.data||typeof validated.data!=='object'||Array.isArray(validated.data))throw Error('Invalid event data');
    this.#trace.events.push(validated);
    if(this.#persistRoot!==undefined){try{const root=this.#persistRoot;withWorkspaceWrite(root,()=>{const dir=store(root);directory(join(dir,'traces'));managedWrite(dir,['traces',this.#trace.sessionId+'.json'],JSON.stringify(this.export())+'\n',event.seq>1,MAX*6);});}catch(e){this.#trace.events.pop();throw e;}}
  }
  export():Envelope {const payload=JSON.stringify(this.#trace);return {version:1,payload,sha256:hash(payload)};}
  save(path:string){atomicFile(path,JSON.stringify(this.export())+'\n');}
}
export function parseTrace(envelope:Envelope):Trace {
  if(envelope?.version!==1||typeof envelope.payload!=='string'||bytes(envelope.payload)>MAX||hash(envelope.payload)!==envelope.sha256)throw new Error('Trace integrity mismatch');
  const t=JSON.parse(envelope.payload) as Trace;
  if(t?.version!==1||typeof t.sessionId!=='string'||! /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(t.sessionId)||typeof t.captureText!=='boolean'||!Array.isArray(t.events)||t.events.length>MAX_EVENTS)throw new Error('Invalid trace schema');
  for(const [i,e] of t.events.entries())if(e?.seq!==i+1||!label(e.kind)||!e.data||typeof e.data!=='object'||Array.isArray(e.data))throw new Error('Invalid trace event');
  return t;
}
export function loadTrace(path:string):Trace {const pre=lstatSync(path);if(!pre.isFile()||pre.isSymbolicLink()||pre.nlink!==1)throw Error('Unsafe trace file');const fd=openSync(path,'r');try{const st=fstatSync(fd);if(!st.isFile()||st.nlink!==1||st.dev!==pre.dev||st.ino!==pre.ino||st.size>MAX*6)throw Error('Envelope too large or not regular');const b=readFileSync(fd);if(b.length>MAX*6)throw Error('Envelope too large');return parseTrace(JSON.parse(b.toString('utf8')));}finally{closeSync(fd);}}
export function replayTrace(envelope:Envelope):Event[]{return parseTrace(envelope).events;}
export function replayText(envelope:Envelope):string[]{const t=parseTrace(envelope);if(!t.captureText)throw new Error('Text capture disabled');return t.events.filter(e=>e.kind==='model.completed').map(e=>{if(typeof e.data.text!=='string')throw new Error('Missing recorded text');return e.data.text;});}
export type RunOptions={allowedProviders:readonly string[]; attemptsPerProvider?:number; signal?:AbortSignal; delayMs?:number; deadlineMs?:number; requestId?:string};
export class Registry {
  #providers=new Map<string,Provider>();
  register(p:Provider){if(!p||!label(p.id)||this.#providers.has(p.id)||!Array.isArray(p.models)||!p.models.length||p.models.some(m=>!label(m))||typeof p.stream!=='function')throw new Error('Invalid or duplicate provider');this.#providers.set(p.id,Object.freeze({id:p.id,models:Object.freeze([...p.models]),stream:p.stream.bind(p)}));return this;}
  get(id:string){const p=this.#providers.get(id);if(!p)throw new Error('Unknown provider');return p;}
}
function wait(ms:number,signal:AbortSignal){return new Promise<void>((resolve,reject)=>{if(signal.aborted){reject(new Error('Cancelled'));return;}const onAbort=()=>{clearTimeout(timer);reject(new Error('Cancelled'));};const timer=setTimeout(()=>{signal.removeEventListener('abort',onAbort);resolve();},ms);signal.addEventListener('abort',onAbort,{once:true});});}
const runningRequests=new WeakMap<Recorder,Set<string>>();
export async function run(registry:Registry,rec:Recorder,request:Request,order:readonly string[],opts:RunOptions){
 const id=opts.requestId;if(id===undefined)return runInternal(registry,rec,request,order,opts);
 const active=runningRequests.get(rec)??new Set<string>();if(active.has(id))throw Error('Request ID already in progress');runningRequests.set(rec,active);active.add(id);
 try{return await runInternal(registry,rec,request,order,opts);}finally{active.delete(id);}
}
async function runInternal(registry:Registry,rec:Recorder,request:Request,order:readonly string[],opts:RunOptions){
  if(!label(request.model)||typeof request.prompt!=='string'||bytes(request.prompt)>MAX/2||!order.length||new Set(order).size!==order.length)throw new Error('Invalid request or provider order');
  if(opts.deadlineMs!==undefined&&(!Number.isSafeInteger(opts.deadlineMs)||opts.deadlineMs<1||opts.deadlineMs>600000))throw Error('Invalid deadline');
  if(opts.requestId!==undefined&&!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(opts.requestId))throw Error('Invalid request ID');
  const requestId=opts.requestId;
  if(requestId&&parseTrace(rec.export()).events.some(e=>e.kind==='model.completed'&&e.data.requestId===requestId))throw Error('Request ID already completed');
  const signals=[opts.signal??new AbortController().signal];if(opts.deadlineMs!==undefined)signals.push(AbortSignal.timeout(opts.deadlineMs));
  const attempts=opts.attemptsPerProvider??1,delay=opts.delayMs??50,signal=AbortSignal.any(signals);
  if(!Number.isInteger(attempts)||attempts<1||attempts>3||!Number.isFinite(delay)||delay<0||delay>1000)throw new Error('Invalid retry options');
  // Require explicit authorization for every candidate before sending any prompt.
  const providers=order.map(id=>{if(!opts.allowedProviders.includes(id))throw new Error('Provider not authorized');const p=registry.get(id);if(!p.models.includes(request.model))throw new Error('Incompatible model');return p;});
  const req=Object.freeze({model:request.model,prompt:request.prompt});
  for(const provider of providers)for(let attempt=1;attempt<=attempts;attempt++){
    if(signal.aborted)throw new Error('Cancelled');
    let observed=false, text='', usage:Usage|undefined;
    rec.add('model.started',{provider:provider.id,model:req.model,attempt});
    try{
      for await(const chunk of provider.stream(req,signal)){
        observed=true;
        if(signal.aborted)throw new Error('Cancelled');
        if(chunk.type==='text'&&typeof chunk.text==='string'){text+=chunk.text;if(bytes(text)>MAX/2)throw new Error('Response limit');rec.add('model.chunk',{provider:provider.id,bytes:bytes(chunk.text)});}
        else if(chunk.type==='usage'&&usageValid(chunk.usage)){usage={inputTokens:chunk.usage.inputTokens,outputTokens:chunk.usage.outputTokens};}
        else throw new Error('Invalid provider event');
      }
      if(signal.aborted)throw new Error('Cancelled');
    }catch(err){
      const retryable=err instanceof TransientError&&!observed&&!signal.aborted;
      rec.add('model.failed',{provider:provider.id,attempt,retryable});
      if(!retryable)throw new Error(signal.aborted?'Cancelled':'Provider failed; automatic retry refused');
      if(attempt<attempts)await wait(delay*2**(attempt-1),signal);
      continue;
    }
    // Only persist assembled text, to avoid leaking secrets spanning chunks.
    rec.add('model.completed',{provider:provider.id,model:req.model,...(requestId?{requestId}:{}),...(usage?{usage}:{}),...(rec.captureText?{text:rec.redact(text)}:{})});
    return {provider:provider.id,text,usage};
  }
  throw new Error('Authorized providers exhausted');
}
export function recordMcp(rec:Recorder,direction:'request'|'response',message:unknown){
  if(direction!=='request'&&direction!=='response')throw new Error('Invalid direction');
  const m=message as Record<string,unknown>;
  if(!m||m.jsonrpc!=='2.0')throw new Error('Invalid JSON-RPC message');
  const hasId=Object.hasOwn(m,'id');
  if(hasId&&!(m.id===null||typeof m.id==='string'||Number.isSafeInteger(m.id)))throw new Error('Invalid JSON-RPC ID');
  if(direction==='request'&&!label(m.method))throw new Error('Invalid method');
  if(direction==='response'&&(!hasId||Object.hasOwn(m,'result')===Object.hasOwn(m,'error')))throw new Error('Invalid response');
  // Passive metadata only; no arguments, raw IDs, results, error messages, or execution.
  rec.add('mcp.'+direction,{hasId,...(direction==='request'?{method:rec.redact(m.method as string)}:{isError:Object.hasOwn(m,'error')})});
}
export function estimateCost(usage:Usage,price:{inputPerMillion:number;outputPerMillion:number;currency:string}){
  if(!usageValid(usage)||!Number.isFinite(price.inputPerMillion)||!Number.isFinite(price.outputPerMillion)||price.inputPerMillion<0||price.outputPerMillion<0||!/^[A-Z]{3}$/.test(price.currency))throw new Error('Invalid usage or price');
  const amount=usage.inputTokens/1e6*price.inputPerMillion+usage.outputTokens/1e6*price.outputPerMillion;if(!Number.isFinite(amount))throw new Error('Cost overflow');return {amount,currency:price.currency,estimated:true as const};
}

// Caller-generated opaque request ID; not a prompt fingerprint or proof of request equivalence.
export function replayRequest(envelope:Envelope,requestId:string):string{if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(requestId))throw Error('Invalid request ID');const t=parseTrace(envelope);if(!t.captureText)throw Error('Text capture disabled');const matches=t.events.filter(e=>e.kind==='model.completed'&&e.data.requestId===requestId);if(matches.length!==1||typeof matches[0].data.text!=='string')throw Error('Missing or ambiguous recorded request');return matches[0].data.text;}
