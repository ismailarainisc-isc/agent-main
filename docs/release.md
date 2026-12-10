# Release candidate guide

This is a local developer preview, not a public release. npm remains private intentionally. Package names are provisional, ownership and availability have not been checked. No publishing workflow is enabled and no registry credentials are included. The npm semver `0.8.0-rc.3` and PEP 440 `0.8.0rc3` identify the same candidate.

## Install supplied artifacts

Node 22.16+; run in a temporary trusted directory:

```sh
npm install --offline --ignore-scripts /path/to/agentreplay-preview-0.8.0-rc.3.tgz
npx --no-install agentreplay --version
npx --no-install agentreplay dashboard
```

Python 3.10+; create and activate a virtual environment first:

```sh
python -m pip install --no-index --no-deps /path/to/agentreplay_preview-0.8.0rc3-py3-none-any.whl
python -m agentreplay --version
python -m agentreplay /path/to/trace.json
```

Python CLI prints metadata only. No live model or tool execution. The installed Node ESM API is documented by `dist/index.d.ts`; import only from the package root. The compiled CLI supports `dashboard`, `import-trace`, and existing workspace commands. Read SECURITY.md before use; use non-confidential fixtures.

## Build and verification

Install the development dependencies listed in package.json and setuptools 82.0.1 into a trusted build environment. Run `npm test`, `python -m unittest discover -s tests` from `sdk/python`, then `python scripts/build-release.py`. Locally the preinstalled TypeScript 5.8.3 and Node type declarations 25.1.0 were used (declared Node types: 22.19.7; fresh pinned resolution unverified). A dependency lock has not been generated; deterministic byte-identical builds are not established. The package workflow is configured but not executed remotely.

`node benchmarks/run.mjs` produces actual local synthetic measurements and machine metadata. `python scripts/verify-release.py` inspects archives and runs a clean npm install, installed CLI, SDK, dashboard HTTP and Python wheel interoperability checks. The sdist is inspected, rebuilt using the installed local setuptools backend, and its wheel installed in a separate clean virtual environment. Fresh dependency resolution remains unverified. These tests are not full security audits or browser acceptance. The SHA256SUMS and component inventory describe supplied artifacts, not signed provenance. The filename allowlist checks do not constitute secret content scanning.

## Remaining release gates

GitHub main publication, registry name and ownership checks, authorized maintainer release review, cross-platform CI, dependency lock, registry trusted-publisher configuration, verified provenance, independent security review, full live encryption, crash rollback and browser acceptance. Never publish a name or version without verified ownership and approval. Do not upload `.agentreplay` data or credentials. No adoption or registry metrics are claimed.

Phase 8: clean offline resolution did not produce a portable lockfile. A generated local-link lockfile was excluded. Build used preinstalled TypeScript/types, and local package installation is separate from dependency-build reproducibility. See ../RELEASE-READINESS.md.

Phase 9: 20 release checks passed locally; offline lockfile generation still failed ENOTCACHED. See ../BLOCKER-RESOLUTION.md.
