// SMART on FHIR OAuth2 authorization flow
// Standalone launch: opens browser for user consent, receives callback

import { createServer, IncomingMessage, ServerResponse } from 'http';
import { randomBytes, createHash } from 'crypto';
import { saveTokens } from './token-manager.js';
import { FhirTokens } from '../types.js';

interface SmartConfig {
  authorization_endpoint: string;
  token_endpoint: string;
  capabilities?: string[];
}

// Generate PKCE code verifier and challenge
function generatePKCE(): { verifier: string; challenge: string } {
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
}

// Discover SMART endpoints from .well-known
async function discoverSmartEndpoints(issUrl: string): Promise<SmartConfig> {
  // Try .well-known/smart-configuration first
  const smartUrl = `${issUrl}/.well-known/smart-configuration`;
  try {
    const res = await fetch(smartUrl);
    if (res.ok) {
      return await res.json() as SmartConfig;
    }
  } catch {
    // fall through to metadata
  }

  // Fall back to /metadata (CapabilityStatement)
  const metaUrl = `${issUrl}/metadata`;
  const metaRes = await fetch(metaUrl, {
    headers: { 'Accept': 'application/fhir+json' }
  });
  if (!metaRes.ok) {
    throw new Error(`Cannot discover SMART endpoints from ${issUrl}. Tried ${smartUrl} and ${metaUrl}`);
  }

  const capability = await metaRes.json() as {
    rest?: Array<{
      security?: {
        extension?: Array<{
          url: string;
          extension?: Array<{ url: string; valueUri?: string }>;
        }>;
      };
    }>;
  };

  const security = capability.rest?.[0]?.security;
  const oauthExt = security?.extension?.find(
    (e) => e.url === 'http://fhir-registry.smarthealthit.org/StructureDefinition/oauth-uris'
  );

  const authEndpoint = oauthExt?.extension?.find((e) => e.url === 'authorize')?.valueUri;
  const tokenEndpoint = oauthExt?.extension?.find((e) => e.url === 'token')?.valueUri;

  if (!authEndpoint || !tokenEndpoint) {
    throw new Error(`SMART endpoints not found in CapabilityStatement at ${metaUrl}`);
  }

  return {
    authorization_endpoint: authEndpoint,
    token_endpoint: tokenEndpoint,
  };
}

export interface AuthOptions {
  iss: string; // FHIR server base URL
  clientId?: string;
  scope?: string;
  port?: number;
}

/**
 * Run the SMART on FHIR standalone launch flow.
 * Opens browser, waits for OAuth callback, exchanges code for tokens.
 */
export async function authorize(options: AuthOptions): Promise<FhirTokens> {
  const {
    iss,
    clientId = 'fhir-mcp-server',
    scope = 'openid fhirUser patient/*.cruds launch/patient offline_access',
    port = 0, // random port
  } = options;

  console.log(`Discovering SMART endpoints from ${iss}...`);
  const smartConfig = await discoverSmartEndpoints(iss);
  console.log(`  Authorization: ${smartConfig.authorization_endpoint}`);
  console.log(`  Token: ${smartConfig.token_endpoint}`);

  const { verifier, challenge } = generatePKCE();
  const state = randomBytes(16).toString('hex');

  return new Promise<FhirTokens>((resolve, reject) => {
    const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
      try {
        const url = new URL(req.url || '/', `http://localhost`);

        if (url.pathname !== '/callback') {
          res.writeHead(404);
          res.end('Not found');
          return;
        }

        const code = url.searchParams.get('code');
        const returnedState = url.searchParams.get('state');
        const error = url.searchParams.get('error');

        if (error) {
          const desc = url.searchParams.get('error_description') || error;
          res.writeHead(400, { 'Content-Type': 'text/html' });
          res.end(`<h1>Authorization Failed</h1><p>${desc}</p>`);
          server.close();
          reject(new Error(`Authorization failed: ${desc}`));
          return;
        }

        if (!code || returnedState !== state) {
          res.writeHead(400, { 'Content-Type': 'text/html' });
          res.end('<h1>Invalid callback</h1><p>Missing code or state mismatch.</p>');
          server.close();
          reject(new Error('Invalid callback: missing code or state mismatch'));
          return;
        }

        // Exchange code for tokens
        const redirectUri = `http://localhost:${(server.address() as { port: number }).port}/callback`;
        const tokenBody = new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          redirect_uri: redirectUri,
          client_id: clientId,
          code_verifier: verifier,
        });

        const tokenRes = await fetch(smartConfig.token_endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: tokenBody.toString(),
        });

        if (!tokenRes.ok) {
          const errText = await tokenRes.text();
          res.writeHead(500, { 'Content-Type': 'text/html' });
          res.end(`<h1>Token Exchange Failed</h1><pre>${errText}</pre>`);
          server.close();
          reject(new Error(`Token exchange failed (${tokenRes.status}): ${errText}`));
          return;
        }

        const tokenData = await tokenRes.json() as {
          access_token: string;
          refresh_token?: string;
          expires_in: number;
          token_type: string;
          scope: string;
          patient?: string;
        };

        const tokens: FhirTokens = {
          access_token: tokenData.access_token,
          refresh_token: tokenData.refresh_token,
          expires_at: Math.floor(Date.now() / 1000) + tokenData.expires_in,
          token_type: tokenData.token_type,
          scope: tokenData.scope,
          patient: tokenData.patient,
          fhir_base: iss,
          iss: iss,
          client_id: clientId,
        };

        saveTokens(tokens);

        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(`
          <h1>FHIR MCP Server — Authorized</h1>
          <p>Connected to: <code>${iss}</code></p>
          ${tokens.patient ? `<p>Patient context: <code>${tokens.patient}</code></p>` : ''}
          <p>Scope: <code>${tokenData.scope}</code></p>
          <p>You can close this tab and return to your terminal.</p>
        `);

        server.close();
        resolve(tokens);
      } catch (err) {
        res.writeHead(500);
        res.end('Internal error');
        server.close();
        reject(err);
      }
    });

    server.listen(port, '127.0.0.1', () => {
      const actualPort = (server.address() as { port: number }).port;
      const redirectUri = `http://localhost:${actualPort}/callback`;

      const authUrl = new URL(smartConfig.authorization_endpoint);
      authUrl.searchParams.set('response_type', 'code');
      authUrl.searchParams.set('client_id', clientId);
      authUrl.searchParams.set('scope', scope);
      authUrl.searchParams.set('redirect_uri', redirectUri);
      authUrl.searchParams.set('state', state);
      authUrl.searchParams.set('aud', iss);
      authUrl.searchParams.set('code_challenge', challenge);
      authUrl.searchParams.set('code_challenge_method', 'S256');

      console.log(`\nListening on http://localhost:${actualPort}/callback`);
      console.log(`\nOpening browser for authorization...`);
      console.log(`If the browser doesn't open, visit:\n${authUrl.toString()}\n`);

      // Open browser
      import('child_process').then(({ exec }) => {
        exec(`open "${authUrl.toString()}"`);
      });
    });

    // Timeout after 5 minutes
    setTimeout(() => {
      server.close();
      reject(new Error('Authorization timed out after 5 minutes'));
    }, 5 * 60 * 1000);
  });
}
