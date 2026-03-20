# fhir-mcp-server

**v0.1.0-beta** (untested)

MCP server that gives AI agents live, interactive access to the full FHIR R4 API via SMART on FHIR.

Unlike existing FHIR MCP servers that download a snapshot and query it locally, this server maintains a live connection to the FHIR endpoint. Claude (or any MCP client) can search, read, create, update, and delete FHIR resources in real-time — with human-in-the-loop confirmation for all write operations.

## Why this exists

Every existing FHIR + MCP integration takes the same approach: download everything once, query the static data offline. That works for chart review but breaks down when you need to:

- Search with arbitrary parameters you didn't anticipate at download time
- Create orders, notes, or tasks back in the EHR
- Access resource types not in a hardcoded fetch list
- Get fresh data mid-conversation

This server exposes the actual FHIR REST API as MCP tools. If the FHIR server supports it, Claude can do it.

## Quick start

```bash
# Install
git clone https://github.com/psufka/fhir-mcp-server.git
cd fhir-mcp-server
npm install
npm run build

# Register with Claude Code
claude mcp add fhir -- node /path/to/fhir-mcp-server/dist/server.js

# Authenticate against SMART Health IT Sandbox (synthetic data, no PHI)
node dist/auth/cli.js --iss https://launch.smarthealthit.org/v/r4/sim/WzMsIiIsIiIsIkFVVE8iLDAsMCwwLCIiLCIiLCIiLCIiLCIiLCIiLCIiLDAsMF0/fhir

# Restart Claude Code, then ask:
# "Get me a patient summary"
# "Search for recent lab results"
# "What medications is this patient on?"
```

## Authentication

Uses SMART on FHIR standalone launch with PKCE (no client secret required).

```bash
# Connect to SMART Health IT Sandbox
node dist/auth/cli.js --iss https://launch.smarthealthit.org/v/r4/sim/WzMsIiIsIiIsIkFVVE8iLDAsMCwwLCIiLCIiLCIiLCIiLCIiLCIiLCIiLDAsMF0/fhir

# Connect to Epic sandbox
node dist/auth/cli.js --iss https://fhir.epic.com/interconnect-fhir-oauth/api/FHIR/R4

# Check auth status
node dist/auth/cli.js --status

# Options
--client-id <id>    # OAuth2 client ID (default: fhir-mcp-server)
--scope <scope>     # OAuth2 scopes (default: openid fhirUser patient/*.cruds launch/patient offline_access)
--port <port>       # Local callback port (default: random)
```

The auth flow opens your browser for OAuth consent, then saves tokens to `~/.fhir-mcp/tokens.json`. Tokens auto-refresh during use.

## Tools (18)

### Discovery

| Tool | Description |
|------|-------------|
| `get_server_capabilities` | CapabilityStatement — what the server supports (summary or full) |
| `list_resource_types` | Available FHIR resource types with descriptions |
| `get_patient_context` | Current patient from SMART launch context with demographics |

### Generic FHIR CRUD

| Tool | Description |
|------|-------------|
| `fhir_read` | Read any resource by type + ID |
| `fhir_search` | Search any resource type with full FHIR search parameters (`_sort`, `_count`, `_include`, `_revinclude`, `_summary`, date prefixes, etc.) |
| `fhir_create` | Create any resource (preview by default, `confirm: true` to execute) |
| `fhir_update` | Update any resource (preview by default) |
| `fhir_delete` | Delete a resource (requires `confirm: true`) |
| `fhir_history` | Version history of a resource or resource type |

### Advanced

| Tool | Description |
|------|-------------|
| `fhir_operation` | Named operations: `$everything`, `$validate`, `$lastn`, etc. |
| `fhir_batch` | Batch or transaction bundles — multiple operations in one request |
| `fhir_next_page` | Follow pagination links from search results |

### Clinical convenience

| Tool | Description |
|------|-------------|
| `patient_summary` | Pre-visit chart review: demographics, active conditions, medications, allergies, recent labs, vitals, encounters — all in one call |
| `search_observations` | Labs, vitals, social history — filter by category, LOINC code, date range |
| `search_conditions` | Active problems, diagnoses, health concerns |
| `search_medications` | Active prescriptions with dosage instructions |
| `search_allergies` | Allergies and intolerances with reactions |
| `search_encounters` | Visit history with date range and type filters |
| `search_documents` | Clinical notes, reports, discharge summaries |
| `list_loinc_codes` | Searchable reference of common LOINC codes for labs and vitals |

## Write safety

All write operations (`fhir_create`, `fhir_update`, `fhir_delete`, `fhir_batch`) return a **preview** by default. You must explicitly pass `confirm: true` to execute. This is intentional — the AI drafts, the human confirms.

```
# Preview what will be created
fhir_create({ resourceType: "Condition", resource: { ... } })

# Actually create it
fhir_create({ resourceType: "Condition", resource: { ... }, confirm: true })
```

## Example usage

```
You: "Summarize this patient's chart"
Claude: [calls patient_summary] → demographics, conditions, meds, allergies, labs, vitals, encounters

You: "Any abnormal labs in the last 6 months?"
Claude: [calls search_observations with category: "laboratory", date_from: "2025-09-20", _sort: "-date"]

You: "What's their HbA1c trend?"
Claude: [calls search_observations with code: "4548-4", _sort: "-date"]

You: "Add a diagnosis of rheumatoid arthritis"
Claude: [calls fhir_create with Condition resource — shows preview]
Claude: "Here's the Condition resource I'll create. Confirm?"
You: "Yes"
Claude: [calls fhir_create with confirm: true]
```

## Architecture

```
┌─────────────────────────────────────────────┐
│  Claude Code / MCP Client                    │
│  (asks questions, gets structured responses) │
└──────────────┬──────────────────────────────┘
               │ MCP (stdio)
┌──────────────▼──────────────────────────────┐
│  fhir-mcp-server                             │
│  ┌─────────────────────────────────────────┐ │
│  │ 18 MCP Tools (Zod schemas + handlers)   │ │
│  │ - Clinical convenience tools            │ │
│  │ - Generic FHIR CRUD tools               │ │
│  └──────────────┬──────────────────────────┘ │
│  ┌──────────────▼──────────────────────────┐ │
│  │ FHIR Client (fetch + auth headers)      │ │
│  └──────────────┬──────────────────────────┘ │
│  ┌──────────────▼──────────────────────────┐ │
│  │ Token Manager (load, refresh, validate) │ │
│  │ ~/.fhir-mcp/tokens.json                 │ │
│  └─────────────────────────────────────────┘ │
└──────────────┬──────────────────────────────┘
               │ HTTPS + Bearer token
┌──────────────▼──────────────────────────────┐
│  FHIR R4 Server                              │
│  (SMART Health IT Sandbox, Epic, Cerner,     │
│   any SMART-on-FHIR compliant endpoint)      │
└──────────────────────────────────────────────┘
```

## Project structure

```
src/
  server.ts                    # MCP server entry point + tool registrations
  types.ts                     # FHIR resource interfaces
  auth/
    cli.ts                     # CLI auth command (standalone SMART launch)
    smart-auth.ts              # OAuth2 + PKCE flow
    token-manager.ts           # Token persistence, refresh, validation
  tools/
    definitions/
      capability.ts            # get_server_capabilities, list_resource_types, get_patient_context
      generic.ts               # fhir_read, fhir_search, fhir_create, fhir_update, fhir_delete, etc.
      clinical.ts              # search_observations, patient_summary, etc.
    primitives/
      fhir-client.ts           # Core FHIR REST operations (GET/POST/PUT/DELETE)
  utils/
    fhir-constants.ts          # LOINC codes, resource descriptions, search params
```

## Tested with

- [SMART Health IT Sandbox](https://launch.smarthealthit.org) (vendor-neutral, synthetic data)
- Should work with any SMART-on-FHIR compliant endpoint (Epic, Cerner/Oracle Health, etc.)

## Comparison with existing FHIR MCP servers

| Feature | flexpa/mcp-fhir | wso2/fhir-mcp-server | jmandel/health-record-mcp | jmandel/health-skillz | **This** |
|---------|-----------------|---------------------|--------------------------|----------------------|----------|
| Live API access | Partial | Partial | No (snapshot) | No (snapshot) | **Yes** |
| Full CRUD | Read only | Read only | Read only | Read only | **Yes** |
| Generic resource access | No | Limited | No | No | **Yes** |
| Arbitrary search params | Basic | Basic | N/A | N/A | **Full** |
| FHIR operations | No | No | No | No | **Yes** |
| Human-in-the-loop writes | N/A | N/A | N/A | N/A | **Yes** |
| SMART on FHIR auth | Token only | Yes | Yes | Yes | **Yes + CLI** |

## Requirements

- Node.js >= 18
- An MCP client (Claude Code, Claude Desktop, etc.)
- A SMART-on-FHIR compliant FHIR server (or the free sandbox)

## License

MIT
