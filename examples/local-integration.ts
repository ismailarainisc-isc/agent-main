import { Recorder, Registry, run, replayText, recordMcp } from '../src/integration/index.ts';
import { localProvider } from '../src/integration/local.ts';
// Demonstration callback, not a live language model.
const local = localProvider('local-demo', ['fixture'], async function*() {
  yield {type:'text', text:'سلام '};
  yield {type:'text', text:'world 🌱'};
});
const recorder = new Recorder({captureText:true}); // non-confidential demo data only
await run(new Registry().register(local), recorder, {model:'fixture',prompt:'demo'}, ['local-demo'], {allowedProviders:['local-demo']});
recordMcp(recorder,'request',{jsonrpc:'2.0',id:1,method:'tools/list'});
recordMcp(recorder,'response',{jsonrpc:'2.0',id:1,result:{tools:[]}});
if(process.argv[2]) recorder.save(process.argv[2]);
console.log(JSON.stringify(replayText(recorder.export())));
