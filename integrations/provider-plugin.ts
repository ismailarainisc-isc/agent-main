import { PluginHost, Registry, Recorder, run } from '../src/index.ts';
const registry = new Registry();
const host = new PluginHost(registry);
host.register({id:'local-example',apiVersion:1,capabilities:['provider'],create:()=>({id:'local-example',models:['example'],async *stream(request){yield {type:'text',text:request.prompt.toUpperCase()};}})},['local-example']);
const rec = new Recorder({captureText:true});
console.log(await run(registry,rec,{model:'example',prompt:'hello'},['local-example'],{allowedProviders:['local-example']}));
