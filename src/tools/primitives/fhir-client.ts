// Core FHIR REST client — all HTTP operations against a FHIR server

import { getValidToken } from '../../auth/token-manager.js';
import { FhirResource, FhirBundle, FhirOperationOutcome, SearchParams } from '../../types.js';

interface FhirResponse<T> {
  success: boolean;
  data?: T;
  status: number;
  error?: string;
}

async function fhirFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<FhirResponse<T>> {
  const { token, fhirBase } = await getValidToken();

  const url = path.startsWith('http') ? path : `${fhirBase}/${path}`;

  const headers: Record<string, string> = {
    'Authorization': `Bearer ${token}`,
    'Accept': 'application/fhir+json',
    ...(options.headers as Record<string, string> || {}),
  };

  if (options.body) {
    headers['Content-Type'] = 'application/fhir+json';
  }

  try {
    const res = await fetch(url, {
      ...options,
      headers,
    });

    if (!res.ok) {
      let errorMessage = `HTTP ${res.status} ${res.statusText}`;
      try {
        const errBody = await res.json() as FhirOperationOutcome;
        if (errBody.resourceType === 'OperationOutcome') {
          errorMessage = errBody.issue
            .map(i => `${i.severity}: ${i.diagnostics || i.details?.text || i.code}`)
            .join('; ');
        }
      } catch {
        errorMessage += ` — ${await res.text().catch(() => '')}`;
      }
      return { success: false, status: res.status, error: errorMessage };
    }

    // Some operations return 204 No Content
    if (res.status === 204) {
      return { success: true, status: 204 };
    }

    const data = await res.json() as T;
    return { success: true, data, status: res.status };
  } catch (err) {
    return {
      success: false,
      status: 0,
      error: `Network error: ${(err as Error).message}`,
    };
  }
}

/**
 * Build a search query string from params object
 */
function buildSearchParams(params: SearchParams): string {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) {
      for (const v of value) {
        parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
      }
    } else {
      parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
    }
  }
  return parts.join('&');
}

// --- FHIR REST Operations ---

/**
 * Read a single resource by type and ID
 */
export async function read(
  resourceType: string,
  id: string
): Promise<FhirResponse<FhirResource>> {
  return fhirFetch<FhirResource>(`${resourceType}/${id}`);
}

/**
 * Read a specific version of a resource
 */
export async function vread(
  resourceType: string,
  id: string,
  versionId: string
): Promise<FhirResponse<FhirResource>> {
  return fhirFetch<FhirResource>(`${resourceType}/${id}/_history/${versionId}`);
}

/**
 * Search for resources
 */
export async function search(
  resourceType: string,
  params: SearchParams = {}
): Promise<FhirResponse<FhirBundle>> {
  const qs = buildSearchParams(params);
  const path = qs ? `${resourceType}?${qs}` : resourceType;
  return fhirFetch<FhirBundle>(path);
}

/**
 * Create a new resource
 */
export async function create(
  resourceType: string,
  resource: FhirResource
): Promise<FhirResponse<FhirResource>> {
  return fhirFetch<FhirResource>(resourceType, {
    method: 'POST',
    body: JSON.stringify(resource),
  });
}

/**
 * Update (replace) an existing resource
 */
export async function update(
  resourceType: string,
  id: string,
  resource: FhirResource
): Promise<FhirResponse<FhirResource>> {
  return fhirFetch<FhirResource>(`${resourceType}/${id}`, {
    method: 'PUT',
    body: JSON.stringify(resource),
  });
}

/**
 * Patch a resource (JSON Patch)
 */
export async function patch(
  resourceType: string,
  id: string,
  operations: Array<{ op: string; path: string; value?: unknown }>
): Promise<FhirResponse<FhirResource>> {
  const { token, fhirBase } = await getValidToken();
  const url = `${fhirBase}/${resourceType}/${id}`;

  try {
    const res = await fetch(url, {
      method: 'PATCH',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json-patch+json',
        'Accept': 'application/fhir+json',
      },
      body: JSON.stringify(operations),
    });

    if (!res.ok) {
      const errText = await res.text();
      return { success: false, status: res.status, error: errText };
    }

    const data = await res.json() as FhirResource;
    return { success: true, data, status: res.status };
  } catch (err) {
    return { success: false, status: 0, error: (err as Error).message };
  }
}

/**
 * Delete a resource
 */
export async function deleteResource(
  resourceType: string,
  id: string
): Promise<FhirResponse<void>> {
  return fhirFetch<void>(`${resourceType}/${id}`, { method: 'DELETE' });
}

/**
 * Get resource history
 */
export async function history(
  resourceType: string,
  id?: string
): Promise<FhirResponse<FhirBundle>> {
  const path = id
    ? `${resourceType}/${id}/_history`
    : `${resourceType}/_history`;
  return fhirFetch<FhirBundle>(path);
}

/**
 * Execute a named operation (e.g., $everything, $validate)
 */
export async function operation(
  resourceType: string,
  operationName: string,
  id?: string,
  params?: Record<string, unknown>
): Promise<FhirResponse<FhirResource | FhirBundle>> {
  const basePath = id
    ? `${resourceType}/${id}/${operationName}`
    : `${resourceType}/${operationName}`;

  if (params) {
    return fhirFetch<FhirResource | FhirBundle>(basePath, {
      method: 'POST',
      body: JSON.stringify({
        resourceType: 'Parameters',
        parameter: Object.entries(params).map(([name, value]) => ({
          name,
          ...(typeof value === 'string' ? { valueString: value } :
              typeof value === 'boolean' ? { valueBoolean: value } :
              typeof value === 'number' ? { valueInteger: value } :
              { valueString: String(value) })
        })),
      }),
    });
  }

  return fhirFetch<FhirResource | FhirBundle>(basePath);
}

/**
 * Execute a batch or transaction bundle
 */
export async function batch(
  bundle: FhirBundle
): Promise<FhirResponse<FhirBundle>> {
  return fhirFetch<FhirBundle>('', {
    method: 'POST',
    body: JSON.stringify(bundle),
  });
}

/**
 * Get the server's CapabilityStatement
 */
export async function capabilities(): Promise<FhirResponse<FhirResource>> {
  return fhirFetch<FhirResource>('metadata');
}

/**
 * Follow a next-page link from a Bundle
 */
export async function nextPage(url: string): Promise<FhirResponse<FhirBundle>> {
  return fhirFetch<FhirBundle>(url);
}

/**
 * Get the current patient context from the SMART launch
 */
export async function getPatientContext(): Promise<{ patient?: string; fhirBase: string }> {
  const { patient, fhirBase } = await getValidToken();
  return { patient, fhirBase };
}
