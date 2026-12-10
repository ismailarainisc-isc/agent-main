from pathlib import Path
from html import escape
root=Path(__file__).resolve().parents[1]; site=root/'website'
sections=[
('install','Installation','Install the local release candidate, not an unverified registry name. Node 22.16+ and Python 3.10+ are required.','npm install --offline --ignore-scripts ./agentreplay-preview-0.8.0-rc.3.tgz'),
('quickstart','Quick start','Run these commands in a temporary non-sensitive workspace. The checkpoint command saves explicitly selected files.','npx --no-install agentreplay record task.started\nnpx --no-install agentreplay checkpoint sample.txt\nnpx --no-install agentreplay list'),
('core','Core SDK','The preview exports checkpoint, record, verify and inspect. Files are stored by content hash. Verification checks stored bytes, not current workspace changes.','import { checkpoint, verify } from "agentreplay-preview";\nconst c = checkpoint(process.cwd(), ["sample.txt"]);\nconsole.log(verify(process.cwd(), c.id));'),
('recovery','Recovery','Inspect a diff and a restore plan before approving. Work in a disposable copy. The journal supports reviewed forward recovery and rollback for interrupted selected-file restores; not an atomic multi-file commit.','agentreplay diff CHECKPOINT_ID\nagentreplay plan CHECKPOINT_ID'),
('sessions','Sessions','Save session-boundary checkpoints and recorded responses. Resume returns stored session state; it does not restart an arbitrary agent process.','agentreplay start sample.txt\nagentreplay resume SESSION_ID'),
('python','Python SDK','Python verifies and replays exported v1 traces; no live provider execution.','python -m agentreplay trace.json'),
('providers','Provider adapters','Register trusted callbacks using Registry. Explicitly authorize each provider before run. A provider must declare compatible model IDs. No automatic retry after observed chunks.','import { Registry, Recorder, run } from "agentreplay-preview";'),
('mcp','MCP metadata','recordMcp records selected JSON-RPC metadata. Tool arguments and results are not recorded or executed.','recordMcp(rec, "request", {jsonrpc:"2.0", id:1, method:"tools/list"});'),
('plugins','Plugin development','The v1 PluginHost supports trusted in-process provider plugins. Explicit IDs are required. Capabilities are declarations, not a sandbox. Never load untrusted plugins.','import { PluginHost, Registry } from "agentreplay-preview";\nconst host = new PluginHost(new Registry());'),
('dashboard','Workspace dashboard','Local HTTP interface, read-only by default. Browser acceptance is pending. Do not expose it publicly.','npx --no-install agentreplay dashboard'),
('security','Security','Fresh stores can opt into authenticated encryption for managed records. Existing stores remain plaintext; workspace and explicit exports are not encrypted. Read SECURITY.md before use. Independent audit is pending.',None),
('contributing','Contributing','Use a disposable fixture and include a reproducible test. Do not share secrets, real traces or personal data. Report sensitive bugs privately.','npm test'),
('release','Release process','Local candidate artifacts only. Public publishing requires verified ownership, explicit approval and passing release gates.','python scripts/build-release.py'),
('compatibility','Compatibility','Linux local tests are the baseline. Windows and macOS CI is unconfirmed. External provider and framework integrations are unverified.',None),
('analytics','Analytics methodology','Repository stars and forks are point-in-time observations from GitHub REST. Other metrics remain unavailable until reliable sources and attribution exist. No telemetry is collected.', 'node community/analytics.mjs'),
('roadmap','Roadmap','Prioritize publication, browser acceptance, full storage encryption and cross-platform verification. New integrations must have tests.',None)]
nav='<header><a href="index.html">AgentReplay / Docs</a><nav><a href="playground.html">Playground</a> · <a href="community.html">Community</a></nav></header>'
def page(title,body):return f'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{escape(title)} | AgentReplay</title><link rel="stylesheet" href="style.css"></head><body>{nav}<main>{body}</main><footer>AgentReplay preview · local-first · Apache-2.0</footer></body></html>\n'
for slug,title,desc,code in sections:
    (site/(slug+'.html')).write_text(page(title,f'<h1>{escape(title)}</h1><p>{escape(desc)}</p>'+ (f'<pre><code>{escape(code)}</code></pre>' if code else '')+'<p><a href="index.html">All documentation</a></p>'),encoding='utf8')
(site/'index.html').write_text(page('Documentation','<p class="muted">Developer preview · v0.8.0</p><h1>Record. Recover. Replay. Resume.</h1><p>Local-first AI workspace reliability toolkit. Start with a selected-file checkpoint or explore recorded traces without executing external actions.</p><div class="grid">'+''.join(f'<article class="tile"><h2><a href="{slug}.html">{escape(title)}</a></h2><p>{escape(desc)}</p></article>' for slug,title,desc,_ in sections)+'</div>'),encoding='utf8')
print(f'Generated {len(sections)+1} documentation HTML pages')
