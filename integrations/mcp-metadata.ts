import { Recorder, recordMcp, replayTrace } from '../src/index.ts';
const rec=new Recorder();
recordMcp(rec,'request',{jsonrpc:'2.0',id:1,method:'tools/list'});
recordMcp(rec,'response',{jsonrpc:'2.0',id:1,result:{tools:[]}});
console.log(replayTrace(rec.export()));
