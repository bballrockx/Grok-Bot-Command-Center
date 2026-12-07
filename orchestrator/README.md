# Local Orchestrator

Run a self-hosted model, vector index, automation webhook, or MCP tool in one locally configured workflow. Two operators can exchange signed extension feeds and two peers can exchange authenticated state snapshots while offline. The core runs on Node.js 24.14+ with its bundled SQLite support. There are no npm dependencies, build steps, registry accounts, or background services.

## Run it

From the repository root, run these commands on Linux, macOS, or Windows.

```sh
node --test
node examples/demo.mjs
node bin/orch.mjs --help
```

The demo starts temporary loopback fixtures, installs six signed releases, checks a retrieval pipeline, and passes a mock embedding through search to a webhook. It reads mock Orbital capabilities via MCP, then imports the workflow receipt into a second encrypted store. Look for `"received": 1` and `"added": 1` in the receipt and peer-sync output. Its temporary homes are removed on exit.

## Connect your local services

1. Choose an isolated store for the example. For Bash or zsh use `export ORCH_HOME="$PWD/.local-orch/node-a"`. For PowerShell use `$env:ORCH_HOME = "$PWD/.local-orch/node-a"`.
2. Create the example publisher and install its descriptors with the commands below. On a fresh checkout, run these once. Both example namespaces use your own development key. A community publisher supplies its own public key through an independently authenticated channel.
3. Copy `examples/bindings.json` to `.local-orch/bindings.json` and edit only the entries your workflow uses. Ensure the named Ollama model is installed. For retrieval, populate the Qdrant `notes` collection with vectors from the same embedding model, revision and dimensions. Configure the webhook to accept `{"value":[...hits]}` and return a JSON object.
4. Run `verify` for an offline contract check, `probe` for supported metadata checks, then `run` to invoke the configured services.

```sh
node -e "require('node:fs').mkdirSync('.local-orch',{recursive:true,mode:0o700})"
node bin/orch.mjs author-key .local-orch/author.pem
node bin/orch.mjs author-public .local-orch/author.pem .local-orch/public.pem
node bin/orch.mjs pack .local-orch/author.pem .local-orch/feed.json examples/manifests
node bin/orch.mjs trust local .local-orch/public.pem
node bin/orch.mjs trust orbital .local-orch/public.pem
node bin/orch.mjs install .local-orch/feed.json
node -e "require('node:fs').copyFileSync('examples/bindings.json','.local-orch/bindings.json',require('node:fs').constants.COPYFILE_EXCL)"
```

After editing the bindings for your services, check the route and run the retrieval. The final command will invoke the configured webhook.

```sh
node bin/orch.mjs verify examples/retrieve.json .local-orch/bindings.json
node bin/orch.mjs probe examples/retrieve.json .local-orch/bindings.json
node bin/orch.mjs run examples/retrieve.json .local-orch/bindings.json examples/question.json
```

For a single model call, substitute `examples/chat.json`. The JS entry point is `src/index.mjs`. Use `openStore()`, `verifyWorkflow(db, workflow, bindings)`, and `await run(db, workflow, bindings, input)`. Close the database in a `finally` block. The demo is a complete JS caller.

## What the core verifies

| Component | Behavior |
| --- | --- |
| Registry | Each operator pins an Ed25519 public key per namespace. Independent file feeds aggregate transactionally. Identical mirrors deduplicate. A release collision aborts the batch. |
| Workflow | An ordered list pins exact releases. Preflight checks the host OS, driver, authorized endpoint and adjacent contract versions. Vector contracts include the embedding space and dimensions. Each tool's actual output is checked before the next call. |
| Integrations | Built-in drivers speak Ollama chat and embedding APIs, Qdrant query, JSON webhooks and tool-oriented MCP Streamable HTTP. A local binding chooses the model, tool or endpoint and credential source. |
| Peer state | AES-256-GCM protects local state values, history and exported snapshots. Import preserves concurrent changes and deletions. Repeated imports are idempotent. SQLite serializes writers and recovers interrupted transactions. |

## Orbital Command, Astra and Jev

`examples/orbital-status.json` reads capabilities. `examples/orbital-mission.json` reads one existing mission. Replace the sample loopback URL and tool names with those advertised by your installation. Astra planning and Jev routing can stay behind Orbital's mission interface. Workflows that use only local services need no coordinator. The host integration procedure, optional standalone layer bindings and approval semantics are in the [integration guide](docs/integrations.md).

## Operate and extend

- Publish, review or revoke extensions using the [contributor guide](CONTRIBUTING.md).
- Use the [state and recovery guide](docs/state.md) to provision peers, synchronize work and resolve competing edits.
- Review the [architecture and trust boundaries](docs/architecture.md) before connecting a write-capable tool.
- The [implementation prompt](AGENTS.md) defines the documentation and persistence obligations for future contributions.

