import { z } from 'zod';
import * as fhir from '../primitives/fhir-client.js';

// --- fhir_read ---

export const readSchema = z.object({
  resourceType: z.string().describe("FHIR resource type (e.g., Patient, Observation, Condition)"),
  id: z.string().describe("Resource ID"),
});

export async function readHandler(args: z.infer<typeof readSchema>) {
  try {
    const result = await fhir.read(args.resourceType, args.id);
    if (!result.success) {
      return { content: [{ type: "text" as const, text: `Error reading ${args.resourceType}/${args.id}: ${result.error}` }], isError: true };
    }
    return { content: [{ type: "text" as const, text: JSON.stringify(result.data, null, 2) }] };
  } catch (err) {
    return { content: [{ type: "text" as const, text: `Error: ${(err as Error).message}` }], isError: true };
  }
}

// --- fhir_search ---

export const searchSchema = z.object({
  resourceType: z.string().describe("FHIR resource type to search (e.g., Patient, Observation, Condition)"),
  params: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
    .optional()
    .describe("Search parameters as key-value pairs. Examples: { code: '4548-4', date: 'ge2024-01-01', _sort: '-date', _count: '10', _include: 'Observation:patient', patient: 'smart-1234' }"),
});

export async function searchHandler(args: z.infer<typeof searchSchema>) {
  try {
    const result = await fhir.search(args.resourceType, args.params);
    if (!result.success) {
      return { content: [{ type: "text" as const, text: `Error searching ${args.resourceType}: ${result.error}` }], isError: true };
    }

    const bundle = result.data;
    if (!bundle) {
      return { content: [{ type: "text" as const, text: "No results" }] };
    }

    const total = bundle.total ?? bundle.entry?.length ?? 0;
    const entries = bundle.entry || [];
    const hasNext = bundle.link?.some(l => l.relation === 'next');

    let text = `Found ${total} ${args.resourceType} resource(s)`;
    if (hasNext) text += ' (more pages available — use fhir_next_page)';
    text += `\n\n`;

    for (const entry of entries) {
      if (entry.resource) {
        text += JSON.stringify(entry.resource, null, 2) + '\n\n';
      }
    }

    if (hasNext) {
      const nextUrl = bundle.link?.find(l => l.relation === 'next')?.url;
      text += `\n--- Next page URL: ${nextUrl} ---`;
    }

    return { content: [{ type: "text" as const, text }] };
  } catch (err) {
    return { content: [{ type: "text" as const, text: `Error: ${(err as Error).message}` }], isError: true };
  }
}

// --- fhir_create ---

export const createSchema = z.object({
  resourceType: z.string().describe("FHIR resource type to create"),
  resource: z.record(z.string(), z.unknown()).describe("The FHIR resource JSON to create. Must include resourceType field."),
  confirm: z.boolean().optional().describe("Set to true to actually create. If false/omitted, returns a preview of what will be sent."),
});

export async function createHandler(args: z.infer<typeof createSchema>) {
  try {
    const resource = { resourceType: args.resourceType, ...args.resource };

    if (!args.confirm) {
      return {
        content: [{
          type: "text" as const,
          text: `PREVIEW — Will create ${args.resourceType}:\n\n${JSON.stringify(resource, null, 2)}\n\nTo execute, call fhir_create again with confirm: true.`
        }]
      };
    }

    const result = await fhir.create(args.resourceType, resource as any);
    if (!result.success) {
      return { content: [{ type: "text" as const, text: `Error creating ${args.resourceType}: ${result.error}` }], isError: true };
    }

    const created = result.data as any;
    return {
      content: [{
        type: "text" as const,
        text: `Created ${args.resourceType}/${created.id || 'unknown'}\n\n${JSON.stringify(created, null, 2)}`
      }]
    };
  } catch (err) {
    return { content: [{ type: "text" as const, text: `Error: ${(err as Error).message}` }], isError: true };
  }
}

// --- fhir_update ---

export const updateSchema = z.object({
  resourceType: z.string().describe("FHIR resource type"),
  id: z.string().describe("Resource ID to update"),
  resource: z.record(z.string(), z.unknown()).describe("The complete updated FHIR resource JSON"),
  confirm: z.boolean().optional().describe("Set to true to actually update. If false/omitted, returns a preview."),
});

export async function updateHandler(args: z.infer<typeof updateSchema>) {
  try {
    const resource = { resourceType: args.resourceType, id: args.id, ...args.resource };

    if (!args.confirm) {
      return {
        content: [{
          type: "text" as const,
          text: `PREVIEW — Will update ${args.resourceType}/${args.id}:\n\n${JSON.stringify(resource, null, 2)}\n\nTo execute, call fhir_update again with confirm: true.`
        }]
      };
    }

    const result = await fhir.update(args.resourceType, args.id, resource as any);
    if (!result.success) {
      return { content: [{ type: "text" as const, text: `Error updating ${args.resourceType}/${args.id}: ${result.error}` }], isError: true };
    }

    return {
      content: [{
        type: "text" as const,
        text: `Updated ${args.resourceType}/${args.id}\n\n${JSON.stringify(result.data, null, 2)}`
      }]
    };
  } catch (err) {
    return { content: [{ type: "text" as const, text: `Error: ${(err as Error).message}` }], isError: true };
  }
}

// --- fhir_delete ---

export const deleteSchema = z.object({
  resourceType: z.string().describe("FHIR resource type"),
  id: z.string().describe("Resource ID to delete"),
  confirm: z.boolean().describe("Must be true to execute deletion. This is irreversible."),
});

export async function deleteHandler(args: z.infer<typeof deleteSchema>) {
  try {
    if (!args.confirm) {
      return {
        content: [{
          type: "text" as const,
          text: `Will delete ${args.resourceType}/${args.id}. Set confirm: true to proceed. This is irreversible.`
        }]
      };
    }

    const result = await fhir.deleteResource(args.resourceType, args.id);
    if (!result.success) {
      return { content: [{ type: "text" as const, text: `Error deleting ${args.resourceType}/${args.id}: ${result.error}` }], isError: true };
    }

    return { content: [{ type: "text" as const, text: `Deleted ${args.resourceType}/${args.id}` }] };
  } catch (err) {
    return { content: [{ type: "text" as const, text: `Error: ${(err as Error).message}` }], isError: true };
  }
}

// --- fhir_history ---

export const historySchema = z.object({
  resourceType: z.string().describe("FHIR resource type"),
  id: z.string().optional().describe("Resource ID (omit for type-level history)"),
});

export async function historyHandler(args: z.infer<typeof historySchema>) {
  try {
    const result = await fhir.history(args.resourceType, args.id);
    if (!result.success) {
      return { content: [{ type: "text" as const, text: `Error: ${result.error}` }], isError: true };
    }
    return { content: [{ type: "text" as const, text: JSON.stringify(result.data, null, 2) }] };
  } catch (err) {
    return { content: [{ type: "text" as const, text: `Error: ${(err as Error).message}` }], isError: true };
  }
}

// --- fhir_operation ---

export const operationSchema = z.object({
  resourceType: z.string().describe("FHIR resource type (e.g., Patient)"),
  operation: z.string().describe("Operation name including $ prefix (e.g., $everything, $validate, $match)"),
  id: z.string().optional().describe("Resource ID (for instance-level operations)"),
  params: z.record(z.string(), z.unknown()).optional().describe("Operation parameters as key-value pairs"),
});

export async function operationHandler(args: z.infer<typeof operationSchema>) {
  try {
    const result = await fhir.operation(
      args.resourceType,
      args.operation,
      args.id,
      args.params as Record<string, unknown> | undefined
    );
    if (!result.success) {
      return { content: [{ type: "text" as const, text: `Error: ${result.error}` }], isError: true };
    }
    return { content: [{ type: "text" as const, text: JSON.stringify(result.data, null, 2) }] };
  } catch (err) {
    return { content: [{ type: "text" as const, text: `Error: ${(err as Error).message}` }], isError: true };
  }
}

// --- fhir_batch ---

export const batchSchema = z.object({
  type: z.enum(["batch", "transaction"]).describe("Bundle type: 'batch' processes independently, 'transaction' is all-or-nothing"),
  entries: z.array(z.object({
    method: z.enum(["GET", "POST", "PUT", "DELETE"]).describe("HTTP method"),
    url: z.string().describe("Relative URL (e.g., Patient/123 or Observation?code=4548-4)"),
    resource: z.record(z.string(), z.unknown()).optional().describe("Resource body (for POST/PUT)"),
  })).describe("Array of bundle entries to execute"),
  confirm: z.boolean().optional().describe("Set to true to execute. Preview by default."),
});

export async function batchHandler(args: z.infer<typeof batchSchema>) {
  try {
    const bundle = {
      resourceType: "Bundle" as const,
      type: args.type,
      entry: args.entries.map(e => ({
        request: { method: e.method, url: e.url },
        ...(e.resource ? { resource: e.resource } : {}),
      })),
    };

    if (!args.confirm) {
      return {
        content: [{
          type: "text" as const,
          text: `PREVIEW — Will execute ${args.type} with ${args.entries.length} entries:\n\n${JSON.stringify(bundle, null, 2)}\n\nSet confirm: true to execute.`
        }]
      };
    }

    const result = await fhir.batch(bundle as any);
    if (!result.success) {
      return { content: [{ type: "text" as const, text: `Error: ${result.error}` }], isError: true };
    }

    return { content: [{ type: "text" as const, text: JSON.stringify(result.data, null, 2) }] };
  } catch (err) {
    return { content: [{ type: "text" as const, text: `Error: ${(err as Error).message}` }], isError: true };
  }
}

// --- fhir_next_page ---

export const nextPageSchema = z.object({
  url: z.string().describe("The next-page URL from a previous search result's Bundle.link"),
});

export async function nextPageHandler(args: z.infer<typeof nextPageSchema>) {
  try {
    const result = await fhir.nextPage(args.url);
    if (!result.success) {
      return { content: [{ type: "text" as const, text: `Error: ${result.error}` }], isError: true };
    }

    const bundle = result.data;
    if (!bundle) {
      return { content: [{ type: "text" as const, text: "No results" }] };
    }

    const entries = bundle.entry || [];
    const hasNext = bundle.link?.some(l => l.relation === 'next');
    let text = `${entries.length} resources on this page\n\n`;
    for (const entry of entries) {
      if (entry.resource) {
        text += JSON.stringify(entry.resource, null, 2) + '\n\n';
      }
    }
    if (hasNext) {
      const nextUrl = bundle.link?.find(l => l.relation === 'next')?.url;
      text += `\n--- Next page URL: ${nextUrl} ---`;
    }

    return { content: [{ type: "text" as const, text }] };
  } catch (err) {
    return { content: [{ type: "text" as const, text: `Error: ${(err as Error).message}` }], isError: true };
  }
}
