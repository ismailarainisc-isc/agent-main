# AgentReplay

**v0.8.0-rc.3 | local-first workspace console | Apache-2.0**

**Experimental source candidate, not production-ready.** See [source readiness](SOURCE-READINESS.md) for current fixes, verification and unresolved code-level gaps. Earlier phase reports are historical.

AgentReplay records workspace checkpoints, compares saved and current file bytes, and supports explicit recovery and data-only playback of recorded session responses. It is a small, provider-neutral TypeScript prototype, not a full autonomous execution engine or a security boundary.

## Documentation and community

The source bundle includes a static documentation site, local-only hashing playground, source-backed community metrics report, contributor templates and a versioned provider plugin API. Start the docs locally with `python -m http.server 8000 --bind 127.0.0.1 --directory website` and open `http://127.0.0.1:8000/`. See [Phase 7 status](docs/community.md). Community figures are unavailable when their source cannot be verified. No telemetry is collected.

## Install a local release candidate

See [release instructions](https://github.com/ismailarainisc-isc/agent-main) and `docs/release.md` in the source bundle. Install the supplied local tarball or wheel only; registry names and ownership are unverified and neither package is published.

## Quick start

Requires Node.js 22.16+ (24 recommended). No installation or API key is necessary. From this source directory:

```sh
npm test
npm run cli -- record task.started
npm run cli -- checkpoint README.md package.json
npm run cli -- list
```

Use a real checkpoint ID from the output, replacing `ID` below. The workspace is the current directory; to use another trusted workspace, invoke `node --experimental-strip-types /absolute/path/to/src/cli.ts` there. Use temporary non-confidential sample files while experimenting.

```sh
npm run cli -- inspect ID
npm run cli -- diff ID
npm run cli -- plan ID
```

Review every change, save a separate backup, and only if you want to replace the selected current files, pass the exact approval hash returned by `plan`:

```sh
npm run cli -- restore ID APPROVAL
```

The approval is a stale-state check, not authentication. Restore recreates missing selected files only if their parent directories exist, replaces modified selected files, and leaves unselected files untouched. Forward restore never deletes workspace files. Reviewed rollback may remove a file created by the pending restore if it was originally absent and still matches the restored bytes. If interrupted, `recover` with no argument shows a pending journal and approval hash; only after confirming the original writer has exited and reviewing the plan, run `recover APPROVAL` to finish it. A conflicting file stops recovery; do not manually change the journal. A pending journal supports reviewed forward recovery or selected-file rollback; neither is an atomic multi-file transaction. A multi-file restore is not atomic as a group.

## Branch and session demo

```sh
npm run cli -- branch ID
npm run cli -- start README.md
npm run cli -- advance SESSION_ID "example recorded response"
npm run cli -- resume SESSION_ID
npm run cli -- replay SESSION_ID
```

`branch` copies selected checkpoint files into a new directory in the local store. It does not copy all unselected project files, run an agent, or perform Git operations. Only a branch with a completion marker is complete. `start` and `advance` capture checkpoints at caller-controlled step boundaries. `resume` reads and verifies session data; your own application is responsible for resuming model work. `replay` returns saved text only, without executing it, sending network requests or making provider calls. Never pass secrets in command arguments or recorded responses.

## SDK

```ts
import { checkpoint, verify } from './src/core.ts';
import { diff, planRestore, branch } from './src/recovery.ts';
import { startSession, advance, resume, replay } from './src/session.ts';
const root = process.cwd();
const saved = checkpoint(root, ['README.md']);
console.log(verify(root, saved.id));
console.log(diff(root, saved.id));
console.log(planRestore(root, saved.id));
```

See [architecture](docs/architecture.md), [roadmap](ROADMAP.md), [security](SECURITY.md), and [contributing](CONTRIBUTING.md).

## Verification and limits

Run `npm test`. Phase 2 originally had 30 passing local Linux tests, including a separate-process CLI workflow, synthetic interruption and conflict fixtures. GitHub CI is configured for three operating systems, but its execution has not been verified; strict source compilation passed locally in Phase 8. Requires a trusted local filesystem supporting hard links and same-directory rename. Single writer only; stop any writer before recovery. No guarantee of power-loss durability, complete rollback, hostile filesystem safety, confidentiality, or full process continuation. No package has been published; adoption metrics have not been established.

## Phase 3: provider-neutral integration preview

This version adds a local callback adapter contract, explicit provider authorization, bounded retry/failover, passive MCP JSON-RPC metadata recording, and a Python trace reader. Existing Phase 2 checkpoints and session APIs are unchanged. Integration traces are a separate v1 format; they are not automatically tied to a workspace checkpoint.

```sh
node --experimental-strip-types examples/local-integration.ts trace.json
```

The example uses a deterministic callback, not a real LLM. It exports a new local trace file; an existing destination will not be overwritten. Do not commit trace files.

For Python (3.10+), run from `sdk/python`:

```sh
python -m unittest discover -s tests -v
python -c "from agentreplay import load_trace; print(load_trace('../../trace.json')['version'])"
```

See [integration guide](docs/integration.md) for the adapter API, consent requirements, retry policy, offline replay, cost estimation and limitations. No vendor-specific cloud adapter, network transport, full MCP client, package publication, or live model verification is included. Do not use this toolkit to circumvent provider rules or access restrictions.

## Phase 4: local visual dashboard

From the extracted project directory with Node.js 22.16 or newer:

```sh
npm run dashboard
# Or point at a separate existing trusted workspace:
npm run dashboard -- /path/to/workspace
```

Open the exact `http://127.0.0.1:PORT/` address printed by the CLI. The console starts in read-only workspace-file mode (initializes its local store if missing). All 12 sections use actual persisted manifests, events, sessions, branch markers and imported trace files; a fresh workspace shows zero counts and empty states. No external frontend dependencies or build are required. For a non-confidential test workspace only, you can use the existing CLI to create a checkpoint, then edit the selected file and refresh the dashboard.

For explicitly reviewed restore writes, stop other writers, make an independent backup, and restart with `npm run dashboard -- /path/to/workspace --allow-restore`. Review the selected-file plan and confirm in the Recovery Center. The engine refuses a stale approval. Never expose the server to other hosts or proxy it publicly.

To view an existing Phase 3 exported trace, import it with `npm run import-trace -- /path/to/workspace /path/to/trace.json`. Existing trace IDs cannot be overwritten. Imported text may contain sensitive data; only select non-confidential traces. Text preview and recorded-text replay require explicit reveal. Historical provider identifiers do not prove live provider availability, and estimated cost is unavailable without verified price data.

See [dashboard guide](docs/dashboard.md) for screen descriptions, security model, testing, and current limitations. No GitHub upload, public package release or cross-platform acceptance is verified.

## Phase 5 security preview

The existing live store is **not encrypted**. Phase 5 adds opt-in authenticated encrypted checkpoint archives, cooperative write locks, freeze controls, short-lived single-use dashboard restore tickets, optional incremental trace persistence, and a read-only Security Center. See [Security & reliability guide](docs/security-reliability.md) for commands, limitations and the feature status matrix. These mechanisms are designed for trusted local workspaces, not an adversarial multi-user security boundary.

## Phase 8 local release candidate

Phase 8 historical result: 121 Node and 12 Python tests passed locally; 15 package checks passed. New commands: `diagnostics`, `scan [OFFSET] [LIMIT]`, `rollback [APPROVAL]`. Request-ID replay is available in both SDKs, and the dashboard provides bounded line diffs and diagnostics. Full live encryption, hostile filesystem protection, independent security review, browser/cross-platform verification, portable lockfile and publication are still blocked. See [release gates](RELEASE-READINESS.md), [targeted audit](SECURITY-AUDIT.md) and [migration](MIGRATION.md). This is not production-ready.

## Phase 9 — local release candidate rc.2

Fresh empty stores can opt into authenticated encryption of managed records via `agentreplay storage-init` with a securely provisioned `AGENTREPLAY_STORAGE_KEY` (32 random bytes encoded as hex). Existing stores are not migrated. Original workspace files and explicit exports remain plaintext; no production security boundary is claimed. See [SECURITY.md](SECURITY.md) and [blocker register](BLOCKER-RESOLUTION.md) for all restrictions.

Local results: 150 Node and 12 Python tests, 20 release checks, 108 docs links/assets. Two actual Linux process termination tests passed with manual fixture lock clearance. Public release remains blocked; no public publishing or independent audit.

## Current rc.3 verification

158 Node tests and 15 Python tests passed (173 total); 20 local package checks passed. Inventory endpoints accept `offset` and `limit` (up to 200). Browser rendering and fresh dependency resolution remain unverified. See [SOURCE-READINESS.md](SOURCE-READINESS.md) for the distinction between remaining code work and external release gates.
