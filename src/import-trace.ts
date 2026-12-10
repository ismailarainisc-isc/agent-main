import { withWorkspaceWrite } from './security/control.ts';
import { readFileSync,lstatSync } from 'node:fs';
import { join } from 'node:path';
import { atomicFile,managedWrite,directory,store,workspace,idPattern } from './core.ts';
import { parseTrace } from './integration/index.ts';
const [root,source,...extra]=process.argv.slice(2);
try{if(!root||!source||extra.length)throw Error('Usage: npm run import-trace -- WORKSPACE TRACE.json');const s=lstatSync(source);if(!s.isFile()||s.isSymbolicLink()||s.size>6*1024*1024)throw Error('Expected regular trace file, max 6 MiB');const bytes=readFileSync(source);const t=parseTrace(JSON.parse(bytes.toString('utf8')));if(!idPattern.test(t.sessionId))throw Error('Invalid trace ID');withWorkspaceWrite(root,()=>{const dir=store(workspace(root));directory(join(dir,'traces'));managedWrite(dir,['traces',t.sessionId+'.json'],bytes,false,6*1024*1024);});console.log(t.sessionId);}catch(e){console.error(e instanceof Error?e.message:String(e));process.exitCode=1;}
