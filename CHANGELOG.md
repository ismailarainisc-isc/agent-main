# v0.8.0-rc.3 — source hardening

Bounded descriptor reads, active restore guard, fail-closed unfreeze on audit failure, immutable provider declarations, paginated dashboard inventory API and UI controls, Python trace loader validation, expanded CI configuration. 173 local automated tests passed. Remaining issues are documented in SOURCE-READINESS.md.

# Changelog

## 0.8.0-rc.2 / Python 0.8.0rc2 — release blocker hardening

- Optional fresh-store managed-record encryption; existing records unchanged.
- Real child-process crash recovery and rollback tests; manual stale-lock review remains required.
- Protected audit, key gating, duplicate in-flight request protection and transactional recorder serialization.
- Additional installed encrypted CLI and sdist rebuild/install checks.
- Stable/public release remains blocked; see BLOCKER-RESOLUTION.md.

## 0.8.0-rc.1 / Python 0.8.0rc1 — targeted hardening preview
- Reviewed interrupted-restore rollback with direction marker, POSIX directory sync, bounded diagnostics, bounded line diff, request-ID replay, cooperative deadlines and stricter validation.
- Local candidate artifacts; no publication. See release-readiness report for open critical issues.


## 0.7.0-preview.1 / Python 0.7.0rc1 — community preview
- Static documentation, hashing playground, community metrics dashboard and templates.
- Trusted in-process provider plugin API v1 and local integration examples.
- No registry publication, GitHub push, live verified adoption metrics or hosted website.

## 0.6.0-preview.1 / Python 0.6.0rc1 — local package candidate
- Compiled ESM and declarations, public SDK exports, unified CLI with dashboard dispatch.
- Python wheel and source distribution, metadata-only trace CLI, typed marker.
- Offline artifact inspection, clean installation and interoperability tests, local benchmark harness.
- No registry publication or GitHub push. Security and browser limitations from Phase 5 remain.

## 0.3.0 — local integration preview
- Provider registry, callback adapter, normalized text streaming, consent-gated bounded retry/failover.
- Versioned trace export, opt-in redacted response capture, data-only playback, usage estimates and passive MCP metadata.
- Standard-library Python trace reader.
- 52 Node tests and 8 Python tests passed on Linux; Node-to-Python trace check passed separately. No live cloud, full MCP, or cross-platform verification.

## 0.2.0 — local preview
- Staged checkpoint object/manifest publication.
- Checkpoint listing, inspection and selected-file comparison.
- Approval-bound restore with a persistent forward-recovery journal.
- Independent selected-file snapshot branches.
- Caller-controlled session checkpoints, validated resume and data-only offline replay.
- 23 new tests, 30 total, including CLI integration; local Linux verification only.

## 0.1.0 — local preview
- Event recording, selected-file checkpoints, object verification and CLI.

## 0.4.0 — dashboard preview
- Local authenticated HTTP API and dependency-free responsive dashboard with 12 sections.
- Actual recorded event SSE, checkpoint and session inventory, selected-file comparison, branch metadata, explicit text reveal and offline playback.
- Read-only by default; reviewed restore and interrupted journal recovery opt-in at startup.
- Explicit trace import and historical usage reporting; no unverified pricing or live health claims.
- 15 dashboard API tests added. Browser acceptance blocked by administrator policy in the test environment.

## 0.5.0 — security preview

Optional authenticated checkpoint archives, copy-based rotation and isolated export; cooperative writer locks and freeze; expiring single-use dashboard recovery tickets; limited audit metadata and read-only Security Center; opt-in incremental trace persistence. Local source type check passed. 87 Node tests and 8 Python tests passed. Live storage remains plaintext and full transaction rollback, independent security audit and cross-platform/browser acceptance remain pending.
