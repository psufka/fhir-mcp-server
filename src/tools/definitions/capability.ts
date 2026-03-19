import { z } from 'zod';
import * as fhir from '../primitives/fhir-client.js';
import { RESOURCE_DESCRIPTIONS } from '../../utils/fhir-constants.js';

// --- get_server_capabilities ---

export const capabilitiesSchema = z.object({
  summary: z.boolean().optional().describe("If true, return a concise summary instead of the full CapabilityStatement"),
});

export async function capabilitiesHandler(args: z.infer<typeof capabilitiesSchema>) {
  try {
    const result = await fhir.capabilities();
    if (!result.success || !result.data) {
      return { content: [{ type: "text" as const, text: `Error: ${result.error}` }], isError: true };
    }

    if (args.summary) {
      const cap = result.data as any;
      const resources = cap.rest?.[0]?.resource || [];
      const resourceList = resources.map((r: any) => {
        const interactions = (r.interaction || []).map((i: any) => i.code).join(', ');
        const searchParams = (r.searchParam || []).length;
        return `  ${r.type}: [${interactions}] (${searchParams} search params)`;
      });

      const summary = [
        `FHIR Version: ${cap.fhirVersion || 'unknown'}`,
        `Status: ${cap.status || 'unknown'}`,
        `Software: ${cap.software?.name || 'unknown'} ${cap.software?.version || ''}`,
        `Resources (${resources.length}):`,
        ...resourceList,
      ].join('\n');

      return { content: [{ type: "text" as const, text: summary }] };
    }

    return { content: [{ type: "text" as const, text: JSON.stringify(result.data, null, 2) }] };
  } catch (err) {
    return { content: [{ type: "text" as const, text: `Error: ${(err as Error).message}` }], isError: true };
  }
}

// --- list_resource_types ---

export const listResourceTypesSchema = z.object({
  category: z.enum(["clinical", "all"]).optional().describe("Filter: 'clinical' for common clinical types, 'all' for everything the server supports"),
});

export async function listResourceTypesHandler(args: z.infer<typeof listResourceTypesSchema>) {
  try {
    if (args.category !== "all") {
      // Return curated clinical resource list with descriptions
      const lines = Object.entries(RESOURCE_DESCRIPTIONS)
        .map(([type, desc]) => `  ${type}: ${desc}`)
        .join('\n');
      return { content: [{ type: "text" as const, text: `Clinical FHIR Resource Types:\n${lines}` }] };
    }

    // Query the server for its full resource list
    const result = await fhir.capabilities();
    if (!result.success || !result.data) {
      return { content: [{ type: "text" as const, text: `Error: ${result.error}` }], isError: true };
    }

    const cap = result.data as any;
    const resources = cap.rest?.[0]?.resource || [];
    const lines = resources.map((r: any) => {
      const desc = RESOURCE_DESCRIPTIONS[r.type] || '';
      const interactions = (r.interaction || []).map((i: any) => i.code).join(', ');
      return `  ${r.type}: ${desc}${desc ? ' — ' : ''}[${interactions}]`;
    }).join('\n');

    return { content: [{ type: "text" as const, text: `Server-supported resource types (${resources.length}):\n${lines}` }] };
  } catch (err) {
    return { content: [{ type: "text" as const, text: `Error: ${(err as Error).message}` }], isError: true };
  }
}

// --- get_patient_context ---

export const patientContextSchema = z.object({});

export async function patientContextHandler() {
  try {
    const ctx = await fhir.getPatientContext();
    if (!ctx.patient) {
      return { content: [{ type: "text" as const, text: "No patient context set. The SMART launch did not include a patient selection." }] };
    }

    // Fetch the patient resource
    const result = await fhir.read('Patient', ctx.patient);
    if (!result.success || !result.data) {
      return { content: [{ type: "text" as const, text: `Patient ID: ${ctx.patient}\nFHIR Base: ${ctx.fhirBase}\n\nCould not fetch patient details: ${result.error}` }] };
    }

    const pt = result.data as any;
    const name = pt.name?.[0];
    const displayName = name
      ? `${name.given?.join(' ') || ''} ${name.family || ''}`.trim()
      : 'Unknown';

    const summary = [
      `Patient: ${displayName}`,
      `ID: ${ctx.patient}`,
      `DOB: ${pt.birthDate || 'unknown'}`,
      `Gender: ${pt.gender || 'unknown'}`,
      `FHIR Base: ${ctx.fhirBase}`,
    ].join('\n');

    return { content: [{ type: "text" as const, text: summary }] };
  } catch (err) {
    return { content: [{ type: "text" as const, text: `Error: ${(err as Error).message}` }], isError: true };
  }
}
