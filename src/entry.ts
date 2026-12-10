#!/usr/bin/env node
if (process.argv[2] === '--version') console.log('0.8.0-rc.3');
else if (process.argv[2] === 'dashboard') {
  process.argv.splice(2,1);
  await import('./dashboard-cli.ts');
} else if (process.argv[2] === 'import-trace') {
  process.argv.splice(2,1);
  await import('./import-trace.ts');
} else await import('./cli.ts');
