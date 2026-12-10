# Integration guide (v0.3 preview)

## TypeScript API

Import `Recorder`, `Registry`, `run`, `TransientError`, `recordMcp`, `replayTrace`, `replayText`, `parseTrace`, `loadTrace` and `estimateCost` from `src/integration/index.ts`. Import `localProvider` from `src/integration/local.ts`.

```ts
const adapter = localProvider('local-demo', ['fixture'], async function* (_request, signal) {
  if (signal.aborted) throw new Error('Cancelled');
  yield {type:'text', text:'local output'};
});
const registry = new Registry().register(adapter);
const recorder = new Recorder({captureText:true}); // non-sensitive text only
const result = await run(registry, recorder, {model:'fixture',prompt:'example'},
  ['local-demo'], {allowedProviders:['local-demo']});
recorder.save('trace.json');
```

The callback must be trusted and side-effect free. The SDK does not initiate network calls or enforce external isolation. Implementations receive a read-only request and a cooperative AbortSignal; an adapter ignoring cancellation can hang. No hard deadline or automatic token budget is enforced. The interface supports text and usage only, not native tool calling or multimodal content. Provider capabilities are declared by the adapter author; the registry checks identical model identifiers, not semantic equivalence. Select adapters explicitly and use only services you are authorized to use.

## Failover contract

All candidates must be explicitly authorized and declare the requested model before any callback runs. Retry only a caller-classified `TransientError` that occurs before **any** observed chunk. A partial stream, permanent error, authorization error or cancellation must not be retried automatically. Never classify account restrictions, quota exhaustion, access denials or uncertain side effects as retryable. The library cannot validate external error classification. Default one attempt per provider; maximum three, with bounded exponential delay. Failover cannot promise exactly-once remote execution; no automatic external actions are provided. Model context portability is limited to the supplied text request.

## Trace and privacy

`Recorder` records structured lifecycle, chunk-byte-count and usage metadata. It does not record prompts, raw error text or tool arguments. Response text capture is off by default. Opt-in captures assembled final text after literal and pattern redaction; unknown secrets may remain. Explicit custom `add` data and labels are caller-controlled: never put secrets in them. `add` is not a privacy filter. Use simple JSON-compatible custom data. The trace is bounded to 1 MiB of UTF-8 JSON and 4096 events. It is held in memory until explicitly saved; a process crash can lose unsaved events. Saving publishes a new file atomically using Phase 2 storage primitives, without an established power-loss guarantee. Store traces only in trusted local locations. The SHA-256 digest verifies exact UTF-8 payload bytes, not authenticity against an attacker who can rewrite both fields. This is not encrypted storage.

The outer envelope has `version:1`, `payload` (serialized JSON string), and `sha256` (hex SHA-256 of payload UTF-8). The inner payload has `version:1`, `sessionId`, `captureText`, and ordered events with `seq`, `kind`, and `data`. `replayTrace` returns recorded event data. `replayText` returns captured, redacted completed responses, not regenerated results. Neither invokes callbacks. There is no request-keyed response matching or live execution resumption in this release.

## MCP

Call `recordMcp(recorder, 'request', jsonRpcObject)` or `'response'` with messages supplied by your own client. It records request method/ID presence and response error status; it does not save IDs, params or results, establish transport, authenticate, correlate calls, validate the full MCP specification, or execute tools. Full MCP integration is future work.

## Usage and estimates

Usage appears only when an adapter supplies nonnegative integer token counts. The last usage event is interpreted as cumulative usage for the response. `estimateCost` takes caller-supplied per-million input/output rates and a currency code; it returns an estimate, not a billing record. No prices are embedded or fetched.

## Python

The standard-library-only reader lives in `sdk/python/agentreplay`. `parse_trace`, `load_trace`, `replay_events`, and `replay_text` verify and read the same versioned envelope. It is read-only and cannot run providers, capture live traces, recover files or publish packages. Use `python -m unittest discover -s tests -v` from `sdk/python`.

## Verification

Run `npm test` from the repository root. Run the Python unit tests from `sdk/python`. `examples/local-integration.ts` provides a deterministic trace that can be verified by either language. Linux local results are reported in the changelog; CI configuration for other OSes is not evidence that they passed.
