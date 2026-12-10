import {writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
export const repository = 'ismailarainisc-isc/agent-main';
export const source = `https://api.github.com/repos/${repository}`;
const unknown = (reason) => ({value:null,status:'unavailable',reason});
const count = (value, at) => Number.isSafeInteger(value)&&value>=0 ? {value,status:'observed',source,observedAt:at,period:'point in time'} : unknown('Missing or invalid source field');
export async function collect(fetcher=globalThis.fetch) {
 const at=new Date().toISOString();
 const metrics={stars:unknown('Not fetched'),forks:unknown('Not fetched'),contributors:unknown('External merged PR attribution not implemented'),npmDownloads:unknown('Registry ownership/publication not verified'),pypiDownloads:unknown('Registry ownership/publication not verified'),dependentRepos:unknown('Dependency graph source not connected'),dependentPackages:unknown('Dependency graph source not connected'),mergedPRs:unknown('Complete PR enumeration not implemented'),criticality:unknown('OpenSSF measurement not run'),scorecard:unknown('OpenSSF measurement not run')};
 try {
  const res=await fetcher(source,{headers:{Accept:'application/vnd.github+json','User-Agent':'AgentReplay-community'},redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!res.ok) throw new Error(`HTTP ${res.status}`);
  const r=await res.json();
  if(r.full_name?.toLowerCase()!==repository || r.private!==false) throw new Error('Repository identity or visibility mismatch');
  metrics.stars=count(r.stargazers_count,at); metrics.forks=count(r.forks_count,at);
 } catch(e) {const reason=e instanceof Error && /^HTTP \d{3}$/.test(e.message)?e.message:'Source unavailable or invalid'; metrics.stars=unknown(reason);metrics.forks=unknown(reason);}
 return {schemaVersion:1,repository,attemptedAt:at,metrics};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){const report=await collect();await writeFile(new URL('../website/metrics.json',import.meta.url),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));}
