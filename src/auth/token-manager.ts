// Token management — load, save, refresh, validate

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';
import { FhirTokens } from '../types.js';

const CONFIG_DIR = join(homedir(), '.fhir-mcp');
const TOKENS_FILE = join(CONFIG_DIR, 'tokens.json');

function ensureConfigDir(): void {
  if (!existsSync(CONFIG_DIR)) {
    mkdirSync(CONFIG_DIR, { recursive: true });
  }
}

export function loadTokens(): FhirTokens | null {
  try {
    if (!existsSync(TOKENS_FILE)) return null;
    const data = readFileSync(TOKENS_FILE, 'utf-8');
    return JSON.parse(data) as FhirTokens;
  } catch {
    return null;
  }
}

export function saveTokens(tokens: FhirTokens): void {
  ensureConfigDir();
  writeFileSync(TOKENS_FILE, JSON.stringify(tokens, null, 2), 'utf-8');
}

export function isExpired(tokens: FhirTokens): boolean {
  // Consider expired 60 seconds before actual expiry to avoid race conditions
  return Date.now() / 1000 >= tokens.expires_at - 60;
}

export async function refreshAccessToken(tokens: FhirTokens): Promise<FhirTokens> {
  if (!tokens.refresh_token) {
    throw new Error("No refresh token available. Run 'fhir-mcp-auth' to re-authenticate.");
  }

  // Discover token endpoint from .well-known
  const wellKnownUrl = `${tokens.iss}/.well-known/smart-configuration`;
  const wellKnownRes = await fetch(wellKnownUrl);
  if (!wellKnownRes.ok) {
    throw new Error(`Failed to fetch SMART configuration: ${wellKnownRes.status}`);
  }
  const smartConfig = await wellKnownRes.json() as { token_endpoint: string };

  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: tokens.refresh_token,
    client_id: tokens.client_id,
  });

  const res = await fetch(smartConfig.token_endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Token refresh failed (${res.status}): ${errText}`);
  }

  const tokenResponse = await res.json() as {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
    token_type: string;
    scope: string;
    patient?: string;
  };

  const refreshed: FhirTokens = {
    ...tokens,
    access_token: tokenResponse.access_token,
    refresh_token: tokenResponse.refresh_token || tokens.refresh_token,
    expires_at: Math.floor(Date.now() / 1000) + tokenResponse.expires_in,
    token_type: tokenResponse.token_type,
    scope: tokenResponse.scope || tokens.scope,
  };

  saveTokens(refreshed);
  return refreshed;
}

/**
 * Get a valid access token, refreshing if needed.
 * Throws if no tokens exist or refresh fails.
 */
export async function getValidToken(): Promise<{ token: string; fhirBase: string; patient?: string }> {
  let tokens = loadTokens();

  if (!tokens) {
    throw new Error(
      "Not authenticated. Run 'npx fhir-mcp-server auth' or 'fhir-mcp-auth' to connect to a FHIR server."
    );
  }

  if (isExpired(tokens)) {
    tokens = await refreshAccessToken(tokens);
  }

  return {
    token: tokens.access_token,
    fhirBase: tokens.fhir_base,
    patient: tokens.patient,
  };
}
