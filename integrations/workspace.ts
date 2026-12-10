import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkpoint, verify, diff } from '../src/index.ts';
const root=mkdtempSync(join(tmpdir(),'ar-example-'));
try {writeFileSync(join(root,'sample.txt'),'hello');const c=checkpoint(root,['sample.txt']);writeFileSync(join(root,'sample.txt'),'updated');console.log(verify(root,c.id),diff(root,c.id));}finally{rmSync(root,{recursive:true,force:true});}
