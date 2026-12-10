# Architecture and failure model

## Storage

All state is local to the workspace under `.agentreplay/`. The existing Phase 1 version-1 checkpoint manifest and SHA-256 object format are preserved. New objects and manifests are staged in same-directory temporary files, flushed with fsync, and published using an exclusive hard link; replacement uses rename. This prevents a partially written file from being intentionally published, but does not fsync parent directories or guarantee power-loss durability. An abrupt stop can leave temporary files, orphan objects, incomplete branches or partial event log lines. No automatic garbage collection is provided.

- `objects/<hash>`: plaintext selected file content, deduplicated.
- `checkpoints/<uuid>.json`: manifest of selected paths and object digests.
- `events.jsonl`: event metadata, appended under a single-writer assumption.
- `restore-active.json`: exclusive active restore plan with before/after hashes and modes; pre-restore bytes are retained in the object store, but no permanent rollback manifest is generated.
- `branches/<uuid>/` and `<uuid>.json`: independent copies and completion markers.
- `sessions/<uuid>.json`: ordered checkpoint references and recorded response strings with hashes.

## Restore lifecycle

1. Verify checkpoint bytes and compare the current selected paths.
2. Produce a plan hash for review; recompute the plan when applying.
3. Retain current bytes in the object store; publish an exclusive journal before changing workspace files.
4. Recheck expected file hashes and apply each change through a staged file. Reject unsafe destinations and unexpected content.
5. Verify every resulting file, then remove the active journal.
6. If interrupted, explicit direction-specific approval rolls the pending operation forward or restores pre-transaction bytes. An interrupted rollback cannot switch back to forward recovery. Both refuse unexpected edits.

Each file replacement is atomic on supported filesystems, not the whole transaction. Recovery requires the previous writer to have exited. The journal excludes concurrent new restores, but does not provide general process locking or protect against concurrent filesystem modifications. SHA-256 does not authenticate a manifest or journal. Original historical permissions are not captured by Phase 1; current destination mode is used on restore, or a restricted default for missing files. Only selected file bytes are restored; directory and other metadata restoration are out of scope.

## Session model

The calling application explicitly invokes `startSession` and `advance` at safe boundaries. Each boundary captures the fixed selected paths, and each response is capped at 64 KiB. A session has at most 100 steps. Reading and replay validate the referenced checkpoints and response hashes. No model provider, arbitrary command execution, automatic agent resume, or external side-effect replay exists. For true execution replay, future adapters must specify deterministic input matching, tool response capture, redaction and side-effect policies.
