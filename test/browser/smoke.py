"""Run against actual Node dashboard using a disposable workspace. Requires Python Playwright + Chromium."""
import os, subprocess, tempfile, pathlib, json, sys
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[2]
NODE=['node','--experimental-strip-types']
def cli(workspace,*args):
    out=subprocess.check_output(NODE+[str(ROOT/'src/cli.ts'),*args],cwd=workspace,text=True,stderr=subprocess.DEVNULL)
    return json.loads(out)
with tempfile.TemporaryDirectory() as td:
    ws=pathlib.Path(td); (ws/'sample.txt').write_text('original line\ncommon line\n')
    cp=cli(ws,'checkpoint','sample.txt')['id']; cli(ws,'record','browser.started'); cli(ws,'branch',cp)
    sess=cli(ws,'start','sample.txt')['id']; cli(ws,'advance',sess,'Recorded browser fixture response')
    (ws/'sample.txt').write_text('edited line\ncommon line\n')
    trace=ws/'fixture.json'; subprocess.run(NODE+[str(ROOT/'examples/local-integration.ts'),str(trace)],check=True,capture_output=True)
    subprocess.run(NODE+[str(ROOT/'src/import-trace.ts'),str(ws),str(trace)],check=True,capture_output=True)
    server=subprocess.Popen(NODE+[str(ROOT/'src/dashboard-cli.ts'),str(ws),'--allow-restore'],stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,text=True)
    try:
        url=server.stdout.readline().split()[1]; print('Browser server started')
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox'])
            page=browser.new_page(viewport={'width':1440,'height':900}); errors=[];page.on('pageerror',lambda err:errors.append(str(err)))
            page.goto(url); page.get_by_text('Stored manifests',exact=True).wait_for(); assert page.locator('.number').all_text_contents()==['3','1','1','1']
            if os.environ.get('AR_SCREENSHOT'):page.screenshot(path=os.environ['AR_SCREENSHOT'],full_page=True)
            def goto(name,marker):
                page.get_by_role('button',name=name,exact=True).click();page.get_by_role('heading',name=name,exact=True).wait_for();page.get_by_text(marker,exact=True).first.wait_for()
            goto('Live Activity','browser.started');cli(ws,'record','browser.updated');page.get_by_text('browser.updated',exact=True).wait_for(timeout=9000)
            goto('Sessions','Session inventory');goto('Checkpoint Explorer','Stored checkpoints');page.get_by_label('Checkpoint',exact=True).select_option(cp);page.get_by_text('Verified manifest',exact=True).wait_for()
            goto('Time Travel','Current workspace vs. checkpoint');goto('File Comparison','Reveal selected file contents');page.get_by_role('button',name='Reveal selected file contents').click();page.get_by_text('original line',exact=False).first.wait_for();page.get_by_text('edited line',exact=False).first.wait_for()
            goto('Branch Explorer','Snapshot branches');goto('Replay Studio','Recorded playback');page.get_by_label('Workspace session').select_option(sess);page.get_by_role('button',name='Reveal recorded text').wait_for();page.get_by_role('button',name='Next').click();page.get_by_role('button',name='Reveal recorded text').click();page.get_by_text('Recorded browser fixture response',exact=False).wait_for()
            goto('Providers','Observed trace usage');goto('Analytics','Observed trace usage');page.get_by_text('Cost unavailable:',exact=False).wait_for()
            goto('Settings','Workspace & privacy');page.get_by_role('button',name='Light mode').click();assert page.locator('html').evaluate("e=>e.classList.contains('light')")
            goto('Recovery Center','Review selected-file recovery');page.get_by_role('button',name='Apply approved recovery').wait_for();page.get_by_role('button',name='Apply approved recovery').click();page.get_by_text('Review confirmation required',exact=True).wait_for();assert (ws/'sample.txt').read_text().startswith('edited');page.get_by_role('checkbox').check();page.get_by_role('button',name='Apply approved recovery').click();page.get_by_text('Verified 1 restored selected files.',exact=True).wait_for();assert (ws/'sample.txt').read_text().startswith('original')
            goto('Overview','Stored manifests');page.set_viewport_size({'width':390,'height':844});assert page.evaluate('document.documentElement.scrollWidth <= innerWidth');assert not errors,errors
            browser.close(); print('PASS: 12 screens, actual SSE, content reveal, offline replay, theme, approval restore, mobile overflow and no page errors')
    finally:
        server.terminate();server.wait(timeout=5)
