# Security and reliability preview (v0.5.0)

Use trusted local workspaces only. Keep a separate verified backup. No online services or API keys are required.

## Commands

From the project directory, `npm test` runs the Node suite. `npm run cli -- security` reports the current cooperative lock/freeze state and available security audit metadata. `npm run cli -- freeze` blocks new cooperating writes; `npm run cli -- unfreeze` restores them. These operations do not interrupt a running synchronous writer: an existing lock causes refusal. They do not stop arbitrary filesystem access or external provider work.

For encrypted archives, first create a selected-file checkpoint using `npm run cli -- checkpoint FILE`. Set `AGENTREPLAY_VAULT_PASSPHRASE` in your process environment using your trusted local secret-management mechanism (at least 12 characters, use a strong unique passphrase; do not commit it, pass it as a command-line argument, or log it). Use:

- `npm run cli -- vault-create CHECKPOINT_ID` — non-destructive encrypted copy of a verified selected-file checkpoint.
- `npm run cli -- vault-verify ARCHIVE_ID` — decrypt/authenticate and verify saved file hashes, no plaintext export.
- `npm run cli -- vault-rotate ARCHIVE_ID` — set `AGENTREPLAY_NEW_PASSPHRASE` as well; creates a separate new encrypted archive. The old archive is retained and still decryptable with the old passphrase.
- `npm run cli -- vault-export ARCHIVE_ID` — explicitly exports verified bytes to a new plaintext directory beneath `.agentreplay/vault-exports`; does not overwrite workspace files.

Unset passphrase environment variables when done. Environment variables can be visible to local privileged processes; this is not an OS credential vault. Losing the passphrase may permanently prevent access to the archive. Archive salt, nonce, format and UUID are public; payload metadata and contents are encrypted. AES-256-GCM authenticates the payload and format/ID associated data; scrypt parameters are fixed by format version. There is no centralized key lifecycle or recovery key. Archive operations are bounded to the selected-file checkpoint size limit. Archive export can leave a partial newly created directory if interrupted; only a successful return identifies a completed export. Plaintext originals are never automatically removed. Audit append failures can occur after a control/archive operation has already committed; inspect local state before retrying.

## Dashboard

`npm run dashboard` opens a local read-only console. Security Center reads actual state via `/api/security`. `npm run dashboard -- --allow-restore` enables reviewed restore in the existing recovery UI. Dashboard restore tickets expire after five minutes, are scope-bound and single-use, and are lost on restart. Existing CLI plan hashes are unchanged and are not authorization credentials. There is no multi-user permission manager. Security Center does not accept passphrases or execute freeze/rotation/export actions.

## Incremental trace persistence

Use `new Recorder({persistRoot: workspacePath})` from the existing TypeScript integration SDK to publish a verified trace envelope after each successfully added event. By default text is not captured. Text capture is opt-in and redaction remains best effort; traces are plaintext. Each publication uses a same-directory staged file and file fsync. Prior trace remains available if an event is refused before publication. This does not ensure directory metadata survives power loss, or guarantee external requests will not be repeated by a caller. The recorder does not execute or replay external actions. External cancellation is cooperative.

## Feature status

| Planned feature | v0.5.0 status |
|---|---|
| Encrypted storage | Partial: checkpoint archives only |
| Key management | Partial: passphrase environment input; no OS vault |
| Key rotation | Partial: new archive, old retained |
| Authenticated manifests | Partial: encrypted archive payload only |
| Workspace locking | Implemented for cooperating synchronous writers; no lease or stale-lock automation |
| Transaction journal | Existing Phase 2 forward journal; no new multi-file atomicity |
| Crash recovery | Existing reviewed forward recovery; no power-loss verification |
| Transaction rollback | Pending |
| Automatic integrity scan | Pending; existing per-checkpoint and archive verification remain available |
| Permission engine | Partial: existing local auth and reviewed restore gate; no per-role policy |
| Approval expiration | Implemented for dashboard restore/recovery tickets |
| Secret redaction | Existing best-effort Phase 3 patterns; comprehensive policy pending |
| Audit logs | Partial: limited control and archive event metadata; no authenticated audit chain |
| Durable streaming | Partial: optional per-event file publication; no power-loss durability guarantee |
| Execution limits | Existing bounded retry, trace limits and cooperative cancellation; deadlines pending |
| Emergency freeze | Implemented for cooperating workspace writes only |
| Backup and restore | Partial: verified selected-file archive and new-directory export |
| Storage migration | Partial: non-destructive checkpoint archive conversion, no whole-store migration |
| Security Center | Implemented read-only API and UI source; browser acceptance not verified |
| Diagnostics | Partial: actual lock, freeze and audit metadata; comprehensive health scans pending |

## Verification

Local Linux, Node 22.16.0, Python 3.13.5: 87 Node.js tests and 8 Python tests passed; `node --check dashboard/app.js` passed. Strict TypeScript source check passed with TypeScript 5.8.3 and locally available Node type declarations. No independent security audit, real power-loss test, browser acceptance, Windows/macOS run or GitHub publication is claimed. Prior browser policy and upload blockers have not been bypassed. Do not rely on this preview for production-sensitive data.

Phase 8 update: pending selected-file rollback and on-demand integrity scan have been added. The table above describes Phase 5, not the current release. See ../RELEASE-READINESS.md for remaining blockers.
