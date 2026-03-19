#!/usr/bin/env node

// CLI entry point for SMART on FHIR authorization

import { authorize } from './smart-auth.js';
import { loadTokens } from './token-manager.js';

const args = process.argv.slice(2);

function printUsage(): void {
  console.log(`
FHIR MCP Server — Authentication

Usage:
  fhir-mcp-auth --iss <FHIR_BASE_URL> [options]
  fhir-mcp-auth --status

Options:
  --iss <url>        FHIR server base URL (required for auth)
  --client-id <id>   OAuth2 client ID (default: fhir-mcp-server)
  --scope <scope>    OAuth2 scopes (default: openid fhirUser patient/*.cruds launch/patient offline_access)
  --port <port>      Local callback port (default: random)
  --status           Show current auth status

Examples:
  # Connect to SMART Health IT Sandbox
  fhir-mcp-auth --iss https://launch.smarthealthit.org/v/r4/sim/WzMsIiIsIiIsIkFVVE8iLDAsMCwwLCIiLCIiLCIiLCIiLCIiLCIiLCIiLDAsMF0/fhir

  # Connect to Epic sandbox
  fhir-mcp-auth --iss https://fhir.epic.com/interconnect-fhir-oauth/api/FHIR/R4

  # Check current auth status
  fhir-mcp-auth --status
`);
}

async function main(): Promise<void> {
  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    printUsage();
    process.exit(0);
  }

  if (args.includes('--status')) {
    const tokens = loadTokens();
    if (!tokens) {
      console.log('Not authenticated. Run fhir-mcp-auth --iss <URL> to connect.');
    } else {
      const expired = Date.now() / 1000 >= tokens.expires_at;
      const hasRefresh = !!tokens.refresh_token;
      console.log(`Authenticated to: ${tokens.fhir_base}`);
      console.log(`Patient context: ${tokens.patient || 'none'}`);
      console.log(`Scope: ${tokens.scope}`);
      console.log(`Token status: ${expired ? (hasRefresh ? 'expired (has refresh token)' : 'EXPIRED (no refresh token)') : 'valid'}`);
      if (!expired) {
        const remaining = Math.floor(tokens.expires_at - Date.now() / 1000);
        console.log(`Expires in: ${Math.floor(remaining / 60)} minutes`);
      }
    }
    process.exit(0);
  }

  const issIdx = args.indexOf('--iss');
  if (issIdx === -1 || !args[issIdx + 1]) {
    console.error('Error: --iss <FHIR_BASE_URL> is required');
    printUsage();
    process.exit(1);
  }

  const iss = args[issIdx + 1];
  const clientIdIdx = args.indexOf('--client-id');
  const clientId = clientIdIdx !== -1 ? args[clientIdIdx + 1] : undefined;
  const scopeIdx = args.indexOf('--scope');
  const scope = scopeIdx !== -1 ? args[scopeIdx + 1] : undefined;
  const portIdx = args.indexOf('--port');
  const port = portIdx !== -1 ? parseInt(args[portIdx + 1], 10) : undefined;

  try {
    const tokens = await authorize({ iss, clientId, scope, port });
    console.log('\nAuthorization successful!');
    console.log(`  FHIR server: ${tokens.fhir_base}`);
    console.log(`  Patient: ${tokens.patient || 'none'}`);
    console.log(`  Scope: ${tokens.scope}`);
    console.log(`  Tokens saved to ~/.fhir-mcp/tokens.json`);
    console.log('\nYou can now use the FHIR MCP server with Claude Code.');
  } catch (err) {
    console.error(`\nAuthorization failed: ${(err as Error).message}`);
    process.exit(1);
  }
}

main();
