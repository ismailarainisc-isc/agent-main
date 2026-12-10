# AgentReplay v0.8.0-rc.3 — source readiness review

Decision: experimental source candidate; **not full feature-complete or stable**. This iteration fixes code-level defects without requiring registry accounts or external credentials. The historical rc.2 report is in `docs/history/rc2/`.

## Changes

- Core reads use one verified file descriptor, a bounded buffer, and checks for file identity and metadata changes. This narrows race windows but does not isolate hostile same-account processes or parent-directory races.
- Active restore journal blocks another restore, including a misleading no-op success. Existing forward/rollback workflow preserved.
- Unfreeze records its audit entry before removing the marker. If audit persistence fails (e.g. bounded log full), the workspace stays frozen. Audit is not a transactional, append-only, anti-rollback chain; an attempted unfreeze may be logged even if removal fails.
- Provider registry snapshots provider identifiers, model declarations and callback reference. Trusted in-process callbacks are not sandboxed.
- Dashboard list APIs now accept bounded `offset`/`limit` parameters (maximum page size 200). Inventory and historical activity views have paging controls; live activity uses the newest page. Offset paging is not snapshot-consistent during concurrent changes, and directory indexing is not implemented. Browser interaction remains unverified.
- Python trace loader rejects symlinks/hard links and non-standard JSON constants; file-descriptor identity checks and bounded reads added. It still cannot execute providers or record sessions.
- CI matrix includes Node 22.16 and 24. Cross-platform jobs are configured, not executed here.

## Remaining source-code gaps (not merely deployment tasks)

1. Non-destructive complete legacy store migration, key rotation/recovery, encrypted branch storage, complete backup/restore, authenticated audit chain and rollback protection. Existing fresh-store managed encryption is optional and does not cover original workspace files or explicit exports.
2. Central role-based permissions across all mutation paths; full freeze coverage; broader redaction/DLP; hostile filesystem protection and independent review. Current scope remains cooperative local processes.
3. Automatic stale-lock recovery, orphan-marker reconciliation, committed rollback, three-way branch merging, complete metadata preservation, full fault matrix and robust session execution continuation.
4. Native live provider integrations, semantic request-equivalence matching, full MCP transport/correlation, Python recording and provider SDK parity, hard isolation/deadlines for uncooperative adapters.
5. Dashboard indexing, live provider health/cost data, complete accessibility verification, remaining UI acceptance; pagination is implemented but browser acceptance is not verified.
6. Portable lockfile and fresh reproducible dependency build; standard SBOM and build provenance; full API reference, plugin capability expansion, richer playground and analytics coverage.

## Separate environment / publication gates

Windows/macOS CI, additional Node/Python runtimes, browser acceptance, real power loss and independent audit require appropriate environments. GitHub main, registry ownership and npm/PyPI publishing, GitHub Pages, OpenSSF and real adoption require external verification. No publishing attempted. No fabricated metrics.

## Verification

Baseline: 150 Node and 12 Python tests rerun. New tests: 8 Node and 3 Python; final Node 158/158, Python 15/15 (173 total). Strict compilation passed using locally installed TypeScript 5.8.3 and Node type definitions 25.1.0 (declared dependency is 22.19.7; fresh pinned install is not verified). Dashboard JavaScript syntax and 108 documentation links/assets passed. 300 test target not met. See current evidence logs for exact run. No new performance claim; old measurements are historical only.
