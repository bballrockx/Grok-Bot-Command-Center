# Implementation prompt for contributors

Act as a principal architect maintaining a local-first orchestration core. Implement each change through the documented CLI or JS entry point. Keep the runtime dependency-free and keep independently operated publishers, peers and services usable offline.

- Document the contract, trust boundary, operational effect and failure behavior for each new extension or transport. Include one runnable example that a first-time contributor can verify locally.
- Require explicit namespace trust and local authorization for endpoints and credentials. Treat community manifests, remote replies and transferred snapshots as untrusted input. Keep third-party executable code outside the core process.
- Preserve workflow checks across platforms and releases. Keep required approvals in the owning orchestrator. Do not infer approval from a tool's availability, a model response or a missing coordinator.
- Treat cross-platform persistence and recovery as acceptance criteria. Handle locking, concurrent writers, crash interruption, insufficient space, permissions, corrupt state, authentication failure and unsupported formats. Return an actionable typed error and preserve committed data. Document the recovery path for Linux, macOS and Windows.
- Add regression coverage for changed failure paths. Run the test suite and offline demo, and state which operating systems and external integrations were actually exercised.

