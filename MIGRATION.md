# Upgrade from 0.7 to 0.8 local RC

1. Stop all AgentReplay/other workspace writers. Keep an independent copy of your workspace and `.agentreplay` directory. Do not upload stored data.
2. Review any pending journal or writer lock before upgrading. Do not remove a lock or marker merely because a process appears gone. If you cannot establish the state, retain the backup and seek a maintainer review.
3. Install the local RC package in a disposable test workspace first. The existing version 1 snapshot/trace formats remain; UUID validation and hard-link rejection are stricter. No automatic encryption or deletion is performed.
4. Run `agentreplay diagnostics` and `agentreplay scan 0 25`; scan successive offsets as needed. The scan verifies selected checkpoint content, not all logs or authentication.
5. For an interrupted selected-file restore, `agentreplay rollback` displays a direction-specific approval plan. After reviewing it and checking backups and all writers stopped, `agentreplay rollback APPROVAL` attempts to restore pre-transaction bytes. Use `recover` only for forward recovery before a rollback marker is present. If a conflict, orphan marker, lock, or corrupt object is reported, stop and retain evidence. No automatic clearing is provided.
6. Existing plaintext records and workspaces are still plaintext. Use only non-confidential data. Archive encryption is optional and does not encrypt originals.

No backwards compatibility guarantee for old versions operating on a workspace during a pending rollback. Do not run older code against such a workspace.

## Phase 9 (rc.2)

Existing rc.1 stores continue in legacy plaintext mode with no storage key configured. **Do not run storage-init against an existing store**; it deliberately refuses nonempty managed storage. A fresh empty store can opt into experimental managed record encryption using a securely provisioned `AGENTREPLAY_STORAGE_KEY` and `agentreplay storage-init`. No automatic migration, key rotation or recovery-key support. Keep independent backups; do not downgrade an encrypted store to an older client. See BLOCKER-RESOLUTION.md for boundaries and key handling. Existing portable trace exports remain readable in Python; direct encrypted store access is not supported by Python.
