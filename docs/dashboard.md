# AgentReplay v0.4.0 dashboard

## Architecture

Dependency-free browser ES modules and CSS consume a local Node HTTP API connected to the existing core, recovery, session and trace APIs. No database migration, frontend compilation, remote network calls or telemetry. This is a deliberate change from the proposed React/Vite stack to reduce installation and memory requirements. Node 22.16+ required. A loopback-only server selects an available port. The UI is responsive, keyboard operable in design, and supports light/dark modes. Actual browser acceptance remains unverified.

## Sections

| Section | Source / behavior |
|---|---|
| Overview | Counts actual checkpoint, session, branch and trace records; shows recent events and pending recovery state. Counts include invalid records, not only verified ones. |
| Live Activity | Actual events.jsonl records via authenticated SSE, checked every 3 seconds. Refresh reconnects after interruption. |
| Sessions | Validated session files and step metadata. |
| Checkpoint Explorer | Verified manifest and file hashes; invalid snapshots marked unavailable. |
| Time Travel | Read-only saved/current file comparison; links to reviewed recovery. |
| File Comparison | Side-by-side explicit text reveal for UTF-8 files up to 32 KiB; changed middle region highlighted (common prefix/suffix, not a full line-diff algorithm). Binary/large files show hash/size. |
| Branch Explorer | Existing completion markers, source checkpoint and selected file comparison. No merge. |
| Replay Studio | Step-by-step data-only session/trace replay. Explicit opt-in to recorded text. |
| Recovery Center | Plan preview, explicit confirmation, stale approval rejection, forward recovery for interrupted journal. |
| Providers | Observed provider identifiers and historical results, not health checks or live connections. |
| Analytics | Adapter-reported token totals and usage-report count. No fabricated usage or pricing. |
| Settings | Current workspace, startup write mode, privacy explanation and appearance. |

## Local API

GET `/api/overview`, `/api/events`, `/api/events/stream`, `/api/checkpoints`, `/api/checkpoints/:id`, `/api/checkpoints/:id/diff`, `/api/sessions`, `/api/branches`, `/api/traces`, `/api/providers`, `/api/analytics`, `/api/recovery`.

POST `/api/preview` (id, path, reveal:true), `/api/replay` (id, type: session or trace, optional reveal:true), `/api/restore/plan` (id), `/api/restore/apply` (id, approval, confirm:true), `/api/recovery/apply` (approval, confirm:true). JSON request bodies max 16 KiB. API token delivered in local HTML per server start; do not copy it into logs or URLs. Origin and Host checks, no CORS, CSP, no-store and textContent rendering. No general file browser, arbitrary command execution, or external actions during replay. Only same-origin requests with bearer token allowed; POST must supply the exact origin. Not a multi-user authentication boundary; any trusted local process can retrieve the HTML token. Do not expose to network or public proxy.

## Limits

Single trusted workspace and single writer; stop CLI/SDK writers before enabling restore. The pending journal supports reviewed forward recovery and rollback, not a multi-file atomic transaction. No power-loss guarantee. Store is plaintext; filename exclusions and redaction are incomplete. File preview and recorded text are intentional disclosures to the local browser. A malicious local process or hostile concurrent filesystem is outside the security model. UI lists and trace scans are bounded to 200 entries, with truncation indicated; no pagination yet. Events file must be at most 16 MiB (core limit). Snapshot verification can be costly for large stores; no indexing yet. Costs remain unavailable. No automatic live provider connections, provider settings, branch execution or merge, and no arbitrary workspace switching from the browser.

## Verification

- `npm test`: existing 52 Node tests plus 15 new dashboard tests (67 total), including real HTTP requests, data integrity, read-only enforcement, stale plan refusal and approved restore, SSE, recorded trace accounting and opt-in content display.
- `cd sdk/python && python -m unittest discover -s tests -v`: 8 regression tests.
- `node --check dashboard/app.js`: syntax verification.
- Optional browser smoke: install Python Playwright and use a locally permitted Chromium installation, then `python test/browser/smoke.py` (set CHROMIUM_PATH to browser executable if needed). This test creates disposable fixtures and checks all sections, streaming, responsive layout, appearance and reviewed restoration. In the build environment Chromium navigation returned ERR_BLOCKED_BY_ADMINISTRATOR; no browser screenshot or acceptance result is claimed. The smoke script itself has not completed a browser run.
- Windows/macOS CI and strict TypeScript type-check remain pending.

Phase 8 adds Diagnostics (first page of checkpoint scan) and a bounded line diff. Rollback uses an independent expiring approval ticket. HTTP tests pass; browser rendering remains unverified.
