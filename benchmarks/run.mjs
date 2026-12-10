import { performance } from 'node:perf_hooks';
import { mkdtempSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir, cpus, platform, arch, release, totalmem } from 'node:os';
import { join } from 'node:path';
import { checkpoint, verify, planRestore, restore, Recorder, replayTrace, encryptCheckpoint, verifyArchive } from '../dist/index.js';
const root=mkdtempSync(join(tmpdir(),'ar-bench-'));const measurements={};const paths=Array.from({length:32},(_,i)=>`file-${i}.bin`);
function measure(name,fn){let t=performance.now();let v=fn();(measurements[name]??=[]).push(Number((performance.now()-t).toFixed(3)));return v;}
try{
 for(let i=0;i<paths.length;i++)writeFileSync(join(root,paths[i]),Buffer.alloc(65536,i));
 const rec=new Recorder();for(let i=0;i<500;i++)rec.add('benchmark.event',{i});const envelope=rec.export();
 let cp;for(let i=0;i<5;i++){cp=measure('checkpoint_ms',()=>checkpoint(root,paths));measure('verify_ms',()=>verify(root,cp.id));measure('replay_500_events_ms',()=>replayTrace(envelope));}
 const uniqueObjects=readdirSync(join(root,'.agentreplay','objects')).length;
 for(let i=0;i<5;i++){writeFileSync(join(root,paths[0]),Buffer.alloc(65536,99));const plan=planRestore(root,cp.id);measure('restore_one_64KiB_file_ms',()=>restore(root,cp.id,plan.approval));}
 for(let i=0;i<3;i++){const a=measure('encrypt_archive_ms',()=>encryptCheckpoint(root,cp.id,'synthetic-benchmark-passphrase'));measure('verify_archive_ms',()=>verifyArchive(root,a.id,'synthetic-benchmark-passphrase'));}
 const report={environment:{platform:platform(),arch:arch(),osRelease:release(),cpu:cpus()[0]?.model,logicalCpus:cpus().length,totalMemoryBytes:totalmem(),node:process.version},dataset:{files:32,bytesPerFile:65536,checkpointCount:5,uniqueObjects,logicalSnapshotBytes:32*65536*5,uniqueObjectPayloadBytes:uniqueObjects*65536},measurements:Object.fromEntries(Object.entries(measurements).map(([k,v])=>[k,{samples:v,median:[...v].sort((a,b)=>a-b)[Math.floor(v.length/2)]}])),processMaxRssKiB:process.resourceUsage().maxRSS,limitations:'Synthetic local temporary filesystem; first checkpoint cold and later deduplicated; max RSS is for entire Node process; not a production throughput claim.'};console.log(JSON.stringify(report,null,2));
}finally{rmSync(root,{recursive:true,force:true});}
