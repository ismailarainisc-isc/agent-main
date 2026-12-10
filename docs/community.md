# Phase 7: community preview

## Run locally

`python scripts/build-docs.py` generates the static documentation. `python scripts/check-docs.py` checks its relative links. `python -m http.server 8000 --bind 127.0.0.1 --directory website` serves the docs locally. Open http://127.0.0.1:8000/ in a browser. The playground uses Web Crypto on sample text only; it is not the actual checkpoint engine. Browser rendering was not verified. No hosted deployment occurred.

## Plugin API

Use `PluginHost` with an existing `Registry`. Register a manifest with a unique ID, `apiVersion: 1`, `capabilities: ['provider']`, an explicit `create` callback and an allowed-ID list. `integrations/provider-plugin.ts` demonstrates integration with the existing `run` function. The callback is trusted in-process JavaScript, not a sandbox; capability declarations do not restrict OS or network access. Storage and monitoring plugins are not implemented. Never install untrusted plugins.

## Analytics

`node community/analytics.mjs` explicitly requests public repository metadata. Only GitHub stars and forks can become observed after exact repository identity and source-field validation. The run in this environment returned unavailable; no counts were observed. Other metrics remain unavailable until the relevant sources are connected and validated. Test fixtures are synthetic and never reported as actual metrics. See community/metrics.md. No automatic telemetry or growth manipulation.

## Community workflow

Issue forms, PR and discussion templates, conduct and proposed governance documents, suggested starter issues and a documentation artifact workflow are included. Nothing was enabled or posted remotely. GitHub Pages and registry release require separate maintainer review and authorized setup. OpenSSF scorecard and criticality assessments have not been run.

## Feature scope

README, documentation site, quick start, contributor guidance, issue/PR forms, conduct, governance, public-roadmap source and metrics UI are locally implemented. Playground demonstrates hashing only; API reference and compatibility coverage are introductory. Provider plugin API supports one plugin capability. Local integration examples are not live cloud/framework integrations. Discussions and starter issues are prepared, not activated. Release pipeline builds candidates only. Analytics is limited to two public fields with unavailable handling. OpenSSF measurement, full ecosystem adapters, hosted documentation, publishing and actual community adoption remain pending.

## Verification

98 Node.js tests (including 11 new tests), eight Python tests, 15 clean-install checks, four local example executions, strict source build and 19 HTML pages / 108 local links. All executed locally on Linux. Pinned TypeScript 5.8.3 and Node types 22.19.7 were available preinstalled; offline dependency resolution failed, so no fresh dev dependency installation or lockfile is claimed. See release/ for actual reports. No browser visual verification, production security audit or remote CI.
