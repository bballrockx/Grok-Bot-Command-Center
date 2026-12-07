# Integration guide

## Bind a service

Bindings belong to the operator. Each key is an exact installed release. A binding authorizes its driver and full endpoint, including the endpoint path. Use `127.0.0.1` or `[::1]` for cleartext HTTP. If a remote deployment is intentional, use HTTPS and set `"allowRemote": true`. TLS certificate verification stays enabled and redirects fail. Credentials come from an environment variable designated by the operator.

```json
{
  "orbital.status@1.0.0": {
    "driver": "mcp-tool",
    "url": "https://your-host.example/mcp",
    "allowRemote": true,
    "tool": "orbital_capabilities",
    "auth": "bearer",
    "tokenEnv": "ORBITAL_ACCESS_TOKEN"
  }
}
```

Replace the illustrative hostname with the operator-provided endpoint and grant an appropriately scoped token. Tool names come from `tools/list`. ChatGPT's connector authentication is separate from this local process. The bootstrap accepts an existing bearer token or `api-key` header. Interactive OAuth acquisition and token refresh belong to the host.

## Native wire contracts

| Driver | Request | Output and probe |
| --- | --- | --- |
| `ollama-chat` | `POST /api/chat` with the configured model, one user message and `stream:false` | Extracts `message.content`. Probe checks model presence via `GET /api/tags`. |
| `ollama-embed` | `POST /api/embed` with the model and input text | Extracts `embeddings[0]` and verifies finite numbers and declared dimensions. Probe checks the configured model name. |
| `qdrant-query` | `POST /collections/<collection>/points/query` with `query`, `limit:5` and `with_payload:true` | Extracts `result.points`. Probe reads the collection and checks its unnamed dense vector size. The operator is responsible for matching the collection's embedding provenance. |
| `webhook` | `POST` to the bound automation URL with `{"value": <input>}` | Uses the whole JSON response as the output. Probe checks the binding offline so it cannot trigger a workflow. For n8n, set the webhook to POST and configure a response matching the output contract. |
| `mcp-tool` | MCP initialize, initialized notification, paginated tool discovery, then a call to the configured tool | Returns the whole tool result including content, structured content and pending decisions. Probe performs discovery only. |

Upstream wire references are available for [Ollama chat](https://docs.ollama.com/api/chat), [Ollama embeddings](https://docs.ollama.com/api/embed), [Qdrant query](https://api.qdrant.tech/api-reference/search/query-points) and [MCP Streamable HTTP](https://modelcontextprotocol.io/specification/2025-06-18/basic/transports).

## Connect Orbital Command

1. Obtain your installation's MCP endpoint, tool names and authentication method. The URL and port in the examples are placeholders. Configure the `orbital.status@1.0.0` and `orbital.mission@1.0.0` bindings.
2. Install the supplied example descriptors, using the signed feed procedure in the README. Run the following read-only capability check.

```sh
node bin/orch.mjs probe examples/orbital-status.json .local-orch/bindings.json
node bin/orch.mjs run examples/orbital-status.json .local-orch/bindings.json examples/empty.json
```

3. To inspect an existing mission, create an input file containing `{"taskId":"<your-existing-mission-id>"}`. Run `node bin/orch.mjs run examples/orbital-mission.json .local-orch/bindings.json mission-input.json`. The adapter passes the full MCP result to the caller, including any reported verification limits or pending human decisions.
4. In a host application, expose Astra planning and verification when the capability response advertises them. Use Jev routing when the companion is connected and routing is advertised. An absent or disconnected layer should remain unavailable in the host. The generic core never chooses a different decision-maker. Orbital retains ownership of mission transitions and human approvals. The supplied profiles are read-only.

A standalone Astra or Jev service can expose an MCP tool independently of Orbital. Copy a `mcp-tool` descriptor into your own namespace, bind the advertised tool name and endpoint, then give it its own workflow. An installation that exposes a JSON webhook instead can use the documented webhook contract. No vendor SDK is required. A deployment that exposes neither wire contract needs a service-side adapter.

All required MCP tools are discovered before a workflow invokes its first tool. A missing tool, failed negotiation or unreachable coordinator stops that workflow with a typed error. Local-only workflows remain available. A tool result reporting a pending decision is data for the caller. For approval-sensitive work, end the workflow at that read and let the owning system enforce the next transition. This release includes no conditional approval engine.

The MCP client supports the `2025-06-18` tools profile, bounded pagination, sessions, JSON responses and matching replies within a POST SSE stream. It does not implement stdio transport, OAuth flows, server-initiated sampling, resumable streams or automatic retries. Each HTTP request has a 15-second deadline and a 2 MiB payload limit. A timeout after dispatch can leave a side effect at the peer. Inspect its receipt before an explicit retry.

