# The MCP server's own hostname, mcp.openproduct.live (openproduct-mcp MC9).
#
# A WORKERS CUSTOM DOMAIN on openproduct-gateway-prod, the shape openproduct.live
# and api.openproduct.live already have: Cloudflare creates and owns the
# hostname's DNS record and certificate, and requests reach the worker before
# any origin. On that host the gateway serves the signed-in MCP endpoint at
# /mcp (gateway/wrangler.jsonc MCP_HOST).
#
# The zone is READ, never owned: openproduct.live's zone belongs to the
# account and to `openproduct-domain`. State is on the platform (http
# backend), like infra/media and infra/hyperdrive.

terraform {
  required_version = ">= 1.15.0"

  # State lives on the platform: the runner exports TF_HTTP_* per job.
  backend "http" {}

  required_providers {
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 4.52"
    }
  }
}

# Authenticates via the CLOUDFLARE_API_TOKEN env var (provider-native).
provider "cloudflare" {}

# --- Variables (standard Orun parameters) ---

variable "cloudflare_account_id" {
  type        = string
  sensitive   = true
  default     = ""
  description = "Cloudflare account ID (from CLOUDFLARE_ACCOUNT_ID env var)"
}

variable "orgName" {
  type    = string
  default = "sourceplane"
}

variable "owner" {
  type    = string
  default = "pullely"
}

variable "repo" {
  type    = string
  default = "openproduct"
}

variable "namespace" {
  type    = string
  default = "sourceplane"
}

variable "namespacePrefix" {
  type    = string
  default = ""
}

variable "lane" {
  type    = string
  default = "verify"
}

variable "environment" {
  type    = string
  default = "stage"
}

variable "component" {
  type    = string
  default = "openproduct-mcp-domain"
}

variable "stackName" {
  type    = string
  default = "openproduct-mcp-domain"
}

variable "terraformDir" {
  type    = string
  default = "terraform"
}

variable "terraformVersion" {
  type    = string
  default = "1.15.3"
}

# --- The hostname ---

variable "apex" {
  type        = string
  default     = "openproduct.live"
  description = "The openproduct zone."
}

variable "mcpSubdomain" {
  type        = string
  default     = "mcp"
  description = "The label the MCP server answers on, under the apex."
}

variable "gatewayNamePrefix" {
  type        = string
  default     = "openproduct-gateway"
  description = "Gateway Worker name prefix; full service name is {prefix}-{environment}"
}

locals {
  # PROD ONLY: the component subscribes to prod alone, and this guard makes a
  # run in any other environment plan to nothing rather than attach a prod
  # hostname to a stage worker.
  enabled      = var.environment == "prod"
  mcp_hostname = "${var.mcpSubdomain}.${var.apex}"
  gateway_name = "${var.gatewayNamePrefix}-${var.environment}"
}

data "cloudflare_zone" "openproduct" {
  count = local.enabled ? 1 : 0
  name  = var.apex
}

# v4 `cloudflare_workers_domain` under the ~> 4.52 pin, as openproduct-domain
# uses it; rename to `cloudflare_workers_custom_domain` with a state move when
# the repo moves to provider v5.
resource "cloudflare_workers_domain" "mcp" {
  count = local.enabled ? 1 : 0

  account_id  = var.cloudflare_account_id
  zone_id     = data.cloudflare_zone.openproduct[0].id
  hostname    = local.mcp_hostname
  service     = local.gateway_name
  environment = "production"
}

# --- Outputs ---

output "openproduct_mcp_hostname" {
  description = "The MCP server's hostname, or empty outside prod"
  value       = local.enabled ? local.mcp_hostname : ""
}
