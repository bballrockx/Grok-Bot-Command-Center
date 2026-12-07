# Architecture and trust boundaries

The process owns four small subsystems. `registry.mjs` binds signed releases to pinned publisher namespaces. `contracts.mjs` and `workflow.mjs` resolve exact references and check ordered data flow. `http.mjs` and `mcp.mjs` call operator-authorized services. `state.mjs` reads and merges encrypted peer history through `store.mjs`. `src/index.mjs` is the public embedding API. The CLI uses the same operations.

## Decisions

| Decision | Reason and tradeoff |
| --- | --- |
| Ship declarative extensions | Community authors can add integrations over existing wire contracts without executing downloaded code inside the manager. A novel protocol needs a reviewed core driver or an out-of-process service. |
| Federate signed files | Anyone can host or mirror releases and operators can import several feeds offline. Namespace ownership is local to each operator's public-key pins. There is no global directory or automatic update resolver. |
| Bind authority separately | The signed manifest declares identity, driver, contract and platforms. Only a trusted local binding may specify a destination, credential reference, model or MCP tool. |
| Preflight exact, linear routes | Invalid edges fail before dispatch. Shared drivers verify actual values at each boundary. Loops, branching, semantic JSON schema inference and transactional rollback of remote effects are outside v1. |
| Replicate causal history | Separate local homes work through partitions. Concurrent values survive for an agent or operator to resolve. Bounded, full-state exports favor small coordination records. |
| Use built-in SQLite and crypto | One Node runtime supplies transactional locking, crash recovery, Ed25519, secure randomness and AES-GCM. Operators can install and run the core offline. |

## Formats

A release feed is `{"api":1,"entries":[{"payload":"<base64>","signature":"<base64>"}]}`. The signature covers the UTF-8 bytes `local-orchestrator:manifest:v1`, one zero byte, then the exact manifest bytes. Manifest input is bounded before signature verification. The registry records the SHA-256 digest of those bytes. A pin can authorize only its namespace. Removing trust removes that namespace's installed releases. Revocation applies to subsequent planning. A run that already captured its plan can finish.

A v1 state envelope consists of four ASCII bytes `LOS1`, a fresh 12-byte random GCM nonce, a 16-byte authentication tag and ciphertext. The associated data is the ASCII string `local-orchestrator/group-state/v1/LOS1`. The plaintext is a JSON array of parent-before-child events. Each event stores `id`, `key`, `agent`, `parents`, `deleted` and `value`. The store and export use the same envelope. Each export reseals with a fresh nonce. Unknown versions fail closed.

## Threat model

Untrusted parties may supply feeds, alter or replay snapshot files, or return malformed tool data. The core verifies publisher signatures, checks authenticated ciphertext before use, bounds input and response sizes, rejects unsupported formats, refuses HTTP redirects and validates contract boundaries. The local operator chooses trust roots, credentials and outbound endpoints. A configured remote service sees the input passed to it.

Possession of a publisher key permits signing descriptors in that namespace. Possession of a group key permits reading and authoring all group state, including claimed author labels. A peer can withhold updates. Importing an old snapshot into an existing healthy history preserves newer events. Restoring an older backup into an empty home has no independent freshness proof. SQLite files, installed manifests, process memory, plaintext inputs and CLI output depend on local account and disk security. The encrypted blob protects state contents and still exposes approximate size. Revocation of a local publisher pin does not revoke another peer's trust or retract a dispatched request.

Bindings are as sensitive as the permissions they grant. Scope each endpoint token to the intended operation. Treat model text, tool output and agent labels as data. Workflows can call a write-capable webhook, and a timeout can leave the action completed at the destination. The engine makes no automatic retry or approval decision. Approval-sensitive systems must enforce their own gates.

## Verification scope

The offline demo exercises native protocol shapes against local fixtures, including an MCP session and encrypted peer exchange. Tests cover tampered releases, publisher conflicts, incompatible vector spaces, absent coordinators, invalid responses, concurrent writers, interrupted transactions, wrong keys and causal conflicts. Running the suite on one OS establishes results only for that OS. The CI matrix is the cross-platform verification path. Real-service credentials and endpoints are deployment-specific.

Implementation primitives are documented in [Node crypto](https://nodejs.org/api/crypto.html) and [Node SQLite](https://nodejs.org/api/sqlite.html).

