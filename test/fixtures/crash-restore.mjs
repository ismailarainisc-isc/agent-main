// Disposable test fixture: terminate the actual restore process immediately after
// publication of the first target file; not a production fault injection hook.
import fs from 'node:fs';
import {syncBuiltinESMExports} from 'node:module';
import {join} from 'node:path';
const [root,id,approval]=process.argv.slice(2);
const rename=fs.renameSync;
fs.renameSync=function(from,to){rename(from,to);if(String(to)===join(root,'a.txt'))process.kill(process.pid,'SIGKILL');};
syncBuiltinESMExports();
const {restore}=await import('../../src/recovery.ts');
restore(root,id,approval);
