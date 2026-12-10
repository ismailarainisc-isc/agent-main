# Roadmap

## Phase 1 — checkpoint foundation
- Implemented: event metadata, selected-file content-addressed checkpoints, verification, CLI and tests.
- Pending: verified cross-platform CI, strict type checking, authenticated manifests and log durability.

## Phase 2 — recovery preview (0.2.0)
- Implemented: checkpoint list and inspect; selected-file hash diff; approval-bound restore; stale-edit detection; per-file staged writes; journaled forward recovery; independent snapshot branches; explicit session boundaries; data-only replay and resume; CLI tests.
- Partial: automatic checkpoints require caller hooks; recovery requires explicit approval; session resume returns data, not a live model process; replay returns recorded text rather than re-executing a task; branch creation does not merge changes.
- Pending: full transaction rollback, process leases, power-loss testing, authenticated storage, three-way merge, structured tool response matching, cross-platform CI and 50+ meaningful tests.

## Phase 3 — integration preview (0.3.0)
- Implemented: provider contract and callback adapter; authorized compatible candidates; bounded transient retries before observed chunks; cooperative cancellation; text stream normalization and metadata recording; opt-in redacted text capture; trace integrity checks and offline playback; usage and caller-priced estimates; passive MCP metadata; Python trace reader.
- Pending: full live integrations and independently verified provider capabilities, full MCP transport and tool matching, Python recording/adapter parity, durable incremental trace journal, checkpoint binding, request matching, deadlines, strict type check, verified cross-platform CI and 100+ meaningful tests.

## Later
- Dashboard, authenticated storage, leases, fault injection, reproducible benchmarks.
- Package publishing, independent security review and genuine community feedback.

## Phase 4 — local dashboard preview
- [x] Twelve UI sections wired to existing local records and API routes
- [x] Read-only default, explicit recovery mode, approval and stale-plan validation
- [x] SSE, trace import, side-by-side preview, offline step playback and appearance toggle
- [x] Automated HTTP integration tests
- [ ] Browser acceptance (navigation blocked by administrator policy), cross-platform verification and type-check
- [ ] Full line diff, pagination, large-store indexing, provider live health and cost configuration

## Phase 5 — security preview (0.5.0)
- Implemented: optional encrypted checkpoint archives (AES-256-GCM / scrypt), copy-based key rotation, verified export to new directory, cooperative synchronous workspace locks, freeze marker, limited security audit, single-use expiring dashboard approval tickets, optional per-event trace publication, read-only Security Center.
- Verified locally: 87 Node.js tests, 8 Python tests, strict TypeScript source check, dashboard JavaScript syntax check.
- Pending: live-store encryption, full key lifecycle, authenticated live manifests, automatic stale-lock handling, full transaction rollback and durable directory metadata, comprehensive permission policy, tamper-resistant audit, whole-workspace backups, broader redaction and execution deadlines, independent security audit, browser acceptance and cross-platform CI. See docs/security-reliability.md.

## Phase 6 — local package candidate
- [x] Compiled ESM and declarations, local npm tarball, Python wheel and sdist
- [x] Unified npm CLI, Python trace CLI, clean-install smoke checks and local benchmarks
- [ ] GitHub source push, registry name/ownership review, trusted publishing configuration, platform CI evidence, signed provenance, dependency lock and independent security review
- [ ] Full live encryption, transaction rollback and browser acceptance remain release blockers for a stable release

## Phase 7 — local community preview
- Implemented: static documentation generator, hashing playground, contribution templates, proposed governance, starter issue backlog, explicit provider plugin API, local examples, GitHub metrics collector and unavailable-state community dashboard.
- Pending: public source and package releases, GitHub Pages, Discussions setup, actual issue creation, full live framework adapters, complete adoption metrics, OpenSSF assessment, signed provenance, browser and cross-platform acceptance, independent security review. No verified community growth claimed.

## Phase 8 — local release candidate
- Implemented: POSIX directory sync, event tail validation, hard-link checks, pending-restore rollback, bounded line diff, integrity diagnostics, opaque request-ID replay, cooperative deadline, updated candidate artifacts.
- Open: see [release readiness](RELEASE-READINESS.md) for all seven phases and [audit](SECURITY-AUDIT.md) for security findings. Stable release blocked.

## Phase 9 status

Targeted fixes and local verification completed in rc.2; stable/public release remains blocked. See BLOCKER-RESOLUTION.md for outstanding migration, permission, recovery, integration, reproducibility, external validation and publication gates.
