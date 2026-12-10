import { dashboard } from './dashboard.ts';
const args=process.argv.slice(2);const allowRestore=args.includes('--allow-restore');const paths=args.filter(x=>x!=='--allow-restore');
if(paths.length>1||paths.some(x=>x.startsWith('-'))) {console.error('Usage: npm run dashboard -- [workspace] [--allow-restore]');process.exit(1);}
const {server}=dashboard(paths[0]??process.cwd(),{allowRestore});server.listen(0,'127.0.0.1',()=>{const a=server.address();if(a&&typeof a!=='string')console.log(`AgentReplay: http://127.0.0.1:${a.port}/ (${allowRestore?'reviewed restore enabled; stop other writers':'read-only'})`);});
