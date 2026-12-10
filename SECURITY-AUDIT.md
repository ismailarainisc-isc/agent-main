> Historical rc.2 review. Current rc.3 fixes and remaining issues are in [SOURCE-READINESS.md](SOURCE-READINESS.md). No independent audit or stable release.

# Phase 8 targeted internal code audit

Status: incomplete internal review, not independent security certification. Scope: reviewed core, restore/recovery, session storage, provider/trace interface, plugin registration, vault/control modules, dashboard API/UI, Python trace API and release scripts. Previous regression suite was rerun from the packaged Phase 7 ZIP. The review was targeted, not an exhaustive line-by-line audit of every file or dependency.

| Finding / limitation | Severity for stable release | Action and evidence |
|---|---|---|
| Interrupted restore could only proceed forward | High | Added direction-specific rollback, preflight conflict checks, persistent direction marker, verification and CLI/HTTP tests. |
| File content flushed but directory metadata not explicitly flushed | High | POSIX parent-directory fsync added to atomic publication and journal deletion; Windows skips directory sync; no real power-loss test. |
| Event append could concatenate a torn record or exceed read limit | High | Refuse incomplete tail and over-limit append, fsync file and parent; tests cover torn tail and hard-linked logs. |
| Source/object hard links accepted | High | Regular-file check rejects hard-linked files. No adversarial race protection. |
| Invalid timestamp and excessive total manifest sizes | Medium | Validate timestamp and 64 MiB aggregate limit; timestamp test. |
| Trace load read oversized file before checking | Medium | Stat regular file and bound size before read, then recheck actual size. Not race-safe under hostile concurrent mutation. |
| Trace session IDs were loosely validated | Medium | Exact UUID-shaped validation in Node and Python. |
| Offline response selection only by order | Medium | Caller-supplied opaque UUID request ID and unique completion matching. Does not authenticate request equivalence; no network execution. |
| Cooperative cancellation lacked deadline option | Medium | Bounded AbortSignal timeout. Uncooperative plugins may still hang. |
| Dashboard marked disjoint edits as one large changed region | Medium | Bounded LCS diff and HTTP tests. Large/binary files do not get text diffs. |
| No checkpoint integrity scan | Medium | Paged on-demand scan and diagnostics endpoint; not continuous monitoring or full-store audit. |
| Live records plaintext; unauthenticated manifests and audit chain | Critical | OPEN. Archive encryption only. Do not use confidential data. |
| Same-user local process can read dashboard token; direct filesystem bypass | High | OPEN. Not a sandbox, multi-user security boundary, or hardened hostile filesystem service. |
| Cooperative lock may remain after crash; orphan rollback marker | High | OPEN. Fail closed; operator review required. No automatic lock stealing. |
| Package lockfile could contain build-host symlinks | High | Discarded generated invalid lock. Clean offline resolution failed ENOTCACHED. |
| Browser acceptance, cross-platform and independent audit | High | OPEN. HTTP tests do not certify visual or platform behavior. |

Rollback covers only a pending selected-file restore and contents, not all metadata (ACLs, timestamps, ownership), whole-project snapshots, arbitrary commands, or already committed restores. A marker can be orphaned if interrupted after journal removal; do not remove it automatically. Equal-content human edits cannot be distinguished. File writes are not atomic as a group. An fsync error after rename/publication may leave an ambiguous outcome requiring inspection. Rollback fixtures simulate interrupted journals; actual OS/power failure durability is unverified. Maintain independent backups and stop all other writers.

## Phase 9 delta (v0.8.0-rc.2)

See [blocker register](BLOCKER-RESOLUTION.md) for current status. Fresh-store opt-in authenticated encryption now covers selected managed records, with wrong-key and tamper rejection, AAD binding, no plaintext branch copies, and protected audit rewrites. Legacy records are unchanged. This is not a migration or full security boundary. Two real SIGKILL child-process tests confirm reviewed recovery/rollback after manual fixture lock clearance; no actual power-loss test. Audit replay, marker removal without key, explicit plaintext exports, metadata leaks, environment key exposure, hostile filesystem races, full key management and central permissions remain open. Recorder serialization failure and simultaneous request-ID guard improved; cross-process request idempotency is not guaranteed. No external audit performed.
