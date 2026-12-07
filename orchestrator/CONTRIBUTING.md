# Contributor guide

Use Node.js 24.14+ and run `node --test` and `node examples/demo.mjs` from the repository root. Core changes must pass the checked-in Linux, macOS and Windows CI matrix. Unit tests use temporary databases and loopback endpoints. Keep credentials, tool installations and paid inference out of tests.

## Publish an extension

A community extension is a **signed descriptor for a service**. It can describe an independently hosted tool written in any language. To add one using an existing driver, copy `examples/manifests/local.chat.json`, choose your namespace and release, and specify its actual input and output contract.

```json
{
  "api": 1,
  "id": "community.summarize",
  "version": "1.0.0",
  "platforms": ["linux", "darwin", "win32"],
  "driver": "webhook",
  "input": "text@1",
  "output": "text@1"
}
```

The corresponding webhook receives `{"value":"..." }` and returns a JSON string. An operator binds `community.summarize@1.0.0` to its exact URL locally. Publish a new release for any descriptor change. The SHA-256 digest identifies the exact signed bytes.

1. Generate the publisher key once using `author-key private.pem`, then derive the distributable file with `author-public private.pem publisher.pem`. Run these subcommands through `node bin/orch.mjs`.
2. Run `pack private.pem release-1.json path/to/manifest.json`. A directory argument includes its immediate regular `.json` files, sorted by name. Distribute the feed by Git, removable media or a shared folder.
3. Give operators your public key via an independently authenticated channel. They run `trust community publisher.pem` and record the displayed SHA-256 fingerprint of the DER public key. Signatures establish ownership within each operator's pinned namespace.
4. Operators can run `install alice-feed.json bob-feed.json` or `install feeds-directory`, then `list`. One failing release rolls back the whole import. `remove community.summarize@1.0.0` uninstalls an exact release. `revoke community` removes the namespace pin and its installed releases in one transaction.
5. Submit an example binding, a minimal workflow and deterministic tests for the new integration. Explain the tool's side effects and an operator-visible failure. Keep signing keys, live endpoints and credentials out of commits.

## Contracts and drivers

| Contract | Payload |
| --- | --- |
| `text@1` | JSON string |
| `object@1` | JSON object, with tool-specific fields validated by the service |
| `hits@1` | JSON array of scored points, each with a string or safe-integer `id` and finite numeric `score` |
| `vector@1/SPACE/N` | Exactly `N` finite numbers, with `1 ≤ N ≤ 32768`. Use a distinct space identifier when an embedding model or its semantics change. |

The workflow engine checks exact contract equality at each edge. Model-specific field names within `object@1` are the responsibility of the service. Use a translation webhook or a separately versioned native contract when those names differ.

For a new native driver, add its contract pair in `src/contracts.mjs`, validate its operator binding in `src/http.mjs`, and implement its wire translation in `src/workflow.mjs`. Reuse the bounded HTTP transport and endpoint policy. Add an offline fixture and tests that exercise the public CLI or JS entry point. Include a same-origin metadata probe when the service provides a read-only check. Document supported protocol versions and how the driver behaves when the peer is missing.

## Review persistence changes

Exercise interruption before commit, concurrent processes, full-disk or read-only errors, and reopening after a failure. Preserve the previous committed state on every rejected write. Give new format versions an explicit compatibility policy and migration tests. Document platform-specific filesystem guarantees, error codes and the recovery action. See the [implementation prompt](AGENTS.md) and [recovery guide](docs/state.md).

