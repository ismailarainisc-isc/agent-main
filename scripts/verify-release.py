"""Offline archive inspection and clean install smoke tests. Never publishes."""
import hashlib, json, os, pathlib, subprocess, sys, tarfile, tempfile, time, urllib.request, venv, zipfile
ROOT = pathlib.Path(__file__).resolve().parents[1]
RELEASE = ROOT / 'release'
def one(pattern):
    files=list(RELEASE.glob(pattern))
    if len(files)!=1: raise AssertionError('Expected exactly one artifact: '+pattern)
    return files[0]
NPM = one('*.tgz')
WHEEL = one('*.whl')
SDIST = one('*.tar.gz')
results = []
def check(name, condition):
    if not condition: raise AssertionError(name)
    results.append(name)
def run(args, cwd):
    return subprocess.check_output(args, cwd=cwd, text=True, stderr=subprocess.STDOUT, timeout=45).strip()
def inspect(names):
    for n in names:
        p = pathlib.PurePosixPath(n)
        if p.is_absolute() or '..' in p.parts or any(s in {'.agentreplay', '.env', 'node_modules', '.git', '__pycache__'} or s.startswith('.env.') or s.endswith(('.pem','.key','.p12','.pyc')) for s in p.parts):
            raise AssertionError('Forbidden archive path: '+n)
with tarfile.open(NPM) as t:
    members=t.getmembers(); inspect([m.name for m in members]); check('npm members regular files/directories only', all(m.isfile() or m.isdir() for m in members)); names={m.name for m in members}
    check('npm allowlisted directories',all(n.startswith(('package/dist/','package/dashboard/')) or n in {'package/package.json','package/README.md','package/LICENSE','package/CHANGELOG.md','package/SECURITY.md','package/BLOCKER-RESOLUTION.md','package/MIGRATION.md','package/SOURCE-READINESS.md'} for n in names))
    check('npm compiled entry, declarations, dashboard and license', {'package/dist/index.js','package/dist/index.d.ts','package/dist/entry.js','package/dashboard/index.html','package/LICENSE'}<=names)
    metadata=json.load(t.extractfile('package/package.json')); check('npm no runtime dependencies and private release guard', not metadata.get('dependencies') and metadata['private'] is True)
with zipfile.ZipFile(WHEEL) as z:
    inspect(z.namelist()); check('wheel integrity and typed SDK',z.testzip() is None and 'agentreplay/py.typed' in z.namelist()); check('wheel license',any(n.endswith('/LICENSE') for n in z.namelist()))
with tarfile.open(SDIST) as t:
    inspect(t.getnames()); check('sdist regular members and source metadata',all(m.isfile() or m.isdir() for m in t.getmembers()) and any(n.endswith('/pyproject.toml') for n in t.getnames()))
with tempfile.TemporaryDirectory(prefix='ar-release-') as tmp:
    d=pathlib.Path(tmp); (d/'package.json').write_text('{"private":true,"type":"module"}')
    npm='npm.cmd' if os.name=='nt' else 'npm'
    run([npm,'install','--offline','--ignore-scripts','--no-audit','--no-fund','--no-package-lock',str(NPM)],d)
    cli=[ 'node', str(d/'node_modules/agentreplay-preview/dist/entry.js') ]
    check('installed CLI version',run(cli+['--version'],d)=='0.8.0-rc.3')
    (d/'sample.txt').write_text('release check',encoding='utf8')
    check('installed CLI event',json.loads(run(cli+['record','release.test'],d))['kind']=='release.test')
    cp=json.loads(run(cli+['checkpoint','sample.txt'],d)); check('installed CLI checkpoint verify',json.loads(run(cli+['verify',cp['id']],d))['valid'])
    (d/'consumer.mjs').write_text("import {Recorder, verify} from 'agentreplay-preview'; import assert from 'node:assert/strict'; const rec=new Recorder({captureText:true});rec.add('model.completed',{text:'سلام 🌱'});rec.save('trace.json');assert.equal(verify(process.cwd(),process.argv[2]).valid,true);")
    run(['node','consumer.mjs',cp['id']],d); check('installed ESM SDK import', (d/'trace.json').is_file())
    # HTTP asset and backend smoke check; not a browser rendering test.
    p=subprocess.Popen(cli+['dashboard'],cwd=d,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
    try:
        import concurrent.futures
        with concurrent.futures.ThreadPoolExecutor(max_workers=1) as ex:
            future=ex.submit(p.stdout.readline)
            try: line=future.result(timeout=10)
            except TimeoutError: p.kill(); raise
        url=line.split('http://')[1].split()[0]; opener=urllib.request.build_opener(urllib.request.ProxyHandler({})); response=opener.open('http://'+url,timeout=5); html=response.read().decode(); check('installed dashboard HTTP asset',response.status==200 and 'AgentReplay' in html)
    finally:
        p.terminate(); p.communicate(timeout=10)
    venv.EnvBuilder(with_pip=True).create(d/'venv'); py=d/'venv'/('Scripts/python.exe' if os.name=='nt' else 'bin/python')
    run([str(py),'-m','pip','install','--no-index','--no-deps',str(WHEEL)],d)
    check('installed Python version',run([str(py),'-m','agentreplay','--version'],d)=='0.8.0rc3')
    check('installed Python CLI verifies Node trace',json.loads(run([str(py),'-m','agentreplay','trace.json'],d))['events']==1)
    check('installed Python SDK Unicode replay',run([str(py),'-c',"import json;from agentreplay import replay_text;assert replay_text(json.load(open('trace.json',encoding='utf8')))==['سلام 🌱'];print('OK')"],d)=='OK')
    # Independently rebuild the supplied sdist using the installed local build backend,
    # then install that wheel into a fresh virtual environment. No registry access.
    src=d/'sdist-source'; src.mkdir()
    with tarfile.open(SDIST) as archive:
        archive.extractall(src, filter='data')
    extracted=next(src.iterdir()); rebuilt=d/'rebuilt'; rebuilt.mkdir()
    run([sys.executable,'-c',f'from setuptools.build_meta import build_wheel; print(build_wheel({str(rebuilt)!r}))'],extracted)
    venv.EnvBuilder(with_pip=True).create(d/'sdist-venv'); spy=d/'sdist-venv'/('Scripts/python.exe' if os.name=='nt' else 'bin/python')
    run([str(spy),'-m','pip','install','--no-index','--no-deps',str(next(rebuilt.glob('*.whl')))],d)
    check('sdist rebuilt and installed in clean venv',run([str(spy),'-m','agentreplay','--version'],d)=='0.8.0rc3')
    check('sdist-built Python reads Node trace',json.loads(run([str(spy),'-m','agentreplay','trace.json'],d))['events']==1)
    # Use a random fixture key only in the child process environment.
    import secrets
    secure=d/'encrypted-workspace';secure.mkdir();(secure/'sample.txt').write_text('local test fixture')
    env=dict(os.environ,AGENTREPLAY_STORAGE_KEY=secrets.token_hex(32))
    def secure_run(args): return json.loads(subprocess.check_output(cli+args,cwd=secure,env=env,text=True,stderr=subprocess.STDOUT,timeout=20))
    check('installed CLI initializes encrypted managed storage',secure_run(['storage-init'])['encrypted'])
    cp2=secure_run(['checkpoint','sample.txt']);check('installed CLI verifies encrypted checkpoint',secure_run(['verify',cp2['id']])['valid'])
    check('installed encrypted object is ciphertext',(secure/'.agentreplay/objects'/cp2['files'][0]['sha256']).read_bytes().startswith(b'AR9ENC01'))
report={'checksPassed':len(results),'checks':results,'python':sys.version.split()[0],'node':run(['node','--version'],ROOT),'scope':'local artifacts only; no publishing or browser rendering'}
(RELEASE/'verification.json').write_text(json.dumps(report,indent=2)+'\n'); print(json.dumps(report,indent=2))
