// Public preview API; internal storage primitives are intentionally excluded.
export { initializeEncryptedStorage, managedEncryptionEnabled, checkpoint, record, verify, inspect } from './core.ts';
export type { Entry, Checkpoint } from './core.ts';
export { list, diff, planRestore, restore, recoveryStatus, recover, branch, planRollback, rollback } from './recovery.ts';
export { startSession, advance, resume, replay } from './session.ts';
export { Recorder, Registry, TransientError, run, parseTrace, loadTrace, replayTrace, replayText, replayRequest, recordMcp, estimateCost } from './integration/index.ts';
export type { Provider, Request, Chunk, Usage, Trace, Envelope, RunOptions } from './integration/index.ts';
export { encryptCheckpoint, verifyArchive, rotateArchive, exportArchive } from './security/vault.ts';
export { controlStatus, setFreeze, readAudit } from './security/control.ts';
export { dashboard } from './dashboard.ts';
export { PluginHost, pluginApiVersion } from './community/plugins.ts';
export type { ProviderPlugin } from './community/plugins.ts';

export { scanIntegrity, diagnostics } from './diagnostics.ts';
export { lineDiff } from './line-diff.ts';
