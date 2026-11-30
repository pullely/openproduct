# openproduct MCP domain

Terraform that puts the openproduct MCP server on its own hostname,
`mcp.openproduct.live`. It attaches the hostname to the `openproduct-gateway-prod`
Worker as a **Workers Custom Domain**, the shape `openproduct.live` and
`api.openproduct.live` have; Cloudflare creates the hostname's DNS record and
certificate. On that host the gateway serves the signed-in MCP endpoint at
`/mcp` (`MCP_HOST` in `gateway/wrangler.jsonc`). Prod only.

| | |
|---|---|
| **Component** | `openproduct-mcp-domain` · `terraform` |
| **Owner** | platform |
| **Environments** | prod — plan on pull requests, apply on push to `main` |
| **URL** | <https://mcp.openproduct.live/mcp> |

| Resource | What |
|---|---|
| `data.cloudflare_zone.openproduct` | Reads the `openproduct.live` zone; never owns it |
| `cloudflare_workers_domain.mcp` | `mcp.openproduct.live` → `openproduct-gateway-prod` |

State is on the platform (http backend), like `infra/media`. The token is the
brokered `CLOUDFLARE_API_TOKEN` on `openproduct/prod`.

It depends on the gateway (a Custom Domain names its Worker) and nothing
depends on it: the website only prints the address, so a late hostname is a
wrong instruction for a few minutes, never a failed build.
