#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

// Import tool definitions
import * as capability from './tools/definitions/capability.js';
import * as generic from './tools/definitions/generic.js';
import * as clinical from './tools/definitions/clinical.js';

// Create MCP server
const server = new McpServer({
  name: "FHIR MCP Server",
  version: "0.1.0"
});

// --- Discovery & Navigation Tools ---

server.tool(
  "get_server_capabilities",
  "Get the FHIR server's CapabilityStatement — what resources, operations, and search parameters are supported",
  capability.capabilitiesSchema.shape,
  capability.capabilitiesHandler
);

server.tool(
  "list_resource_types",
  "List available FHIR resource types with descriptions. Use category='clinical' for common clinical types or 'all' for everything the server supports.",
  capability.listResourceTypesSchema.shape,
  capability.listResourceTypesHandler
);

server.tool(
  "get_patient_context",
  "Get the current patient from the SMART launch context, including demographics",
  capability.patientContextSchema.shape,
  capability.patientContextHandler
);

// --- Generic FHIR CRUD Tools ---

server.tool(
  "fhir_read",
  "Read any FHIR resource by type and ID (e.g., Patient/smart-1234, Observation/abc-123)",
  generic.readSchema.shape,
  generic.readHandler
);

server.tool(
  "fhir_search",
  "Search any FHIR resource type with arbitrary search parameters. Supports all standard FHIR search modifiers: _sort, _count, _include, _revinclude, _summary, _elements, date prefixes (gt, lt, ge, le), and resource-specific parameters.",
  generic.searchSchema.shape,
  generic.searchHandler
);

server.tool(
  "fhir_create",
  "Create a new FHIR resource. Returns a preview by default — set confirm=true to execute. Use for creating orders, notes, tasks, etc.",
  generic.createSchema.shape,
  generic.createHandler
);

server.tool(
  "fhir_update",
  "Update (replace) an existing FHIR resource. Returns a preview by default — set confirm=true to execute.",
  generic.updateSchema.shape,
  generic.updateHandler
);

server.tool(
  "fhir_delete",
  "Delete a FHIR resource. Requires confirm=true. Irreversible.",
  generic.deleteSchema.shape,
  generic.deleteHandler
);

server.tool(
  "fhir_history",
  "Get the version history of a FHIR resource or resource type",
  generic.historySchema.shape,
  generic.historyHandler
);

server.tool(
  "fhir_operation",
  "Execute a named FHIR operation (e.g., Patient/$everything, Observation/$lastn, [type]/$validate). Supports both type-level and instance-level operations.",
  generic.operationSchema.shape,
  generic.operationHandler
);

server.tool(
  "fhir_batch",
  "Execute a FHIR batch or transaction bundle — multiple operations in a single request. Returns preview by default.",
  generic.batchSchema.shape,
  generic.batchHandler
);

server.tool(
  "fhir_next_page",
  "Follow a pagination link from a previous search result to get the next page of results",
  generic.nextPageSchema.shape,
  generic.nextPageHandler
);

// --- Clinical Convenience Tools ---

server.tool(
  "search_observations",
  "Search patient observations — labs, vitals, social history, surveys. Filter by category, LOINC code, date range, status. Returns formatted results with values and reference ranges.",
  clinical.searchObservationsSchema.shape,
  clinical.searchObservationsHandler
);

server.tool(
  "search_conditions",
  "Search patient conditions — active problems, diagnoses, health concerns. Filter by category, clinical status, code.",
  clinical.searchConditionsSchema.shape,
  clinical.searchConditionsHandler
);

server.tool(
  "search_medications",
  "Search patient medications (MedicationRequest) — active prescriptions, completed, stopped. Shows medication name, dosage, and order date.",
  clinical.searchMedicationsSchema.shape,
  clinical.searchMedicationsHandler
);

server.tool(
  "search_allergies",
  "Search patient allergies and intolerances. Shows substance, type, criticality, and reactions.",
  clinical.searchAllergiesSchema.shape,
  clinical.searchAllergiesHandler
);

server.tool(
  "search_encounters",
  "Search patient encounters — office visits, admissions, ED visits. Filter by date range, status, type.",
  clinical.searchEncountersSchema.shape,
  clinical.searchEncountersHandler
);

server.tool(
  "search_documents",
  "Search patient clinical documents — notes, discharge summaries, consult notes, reports. Filter by type, category, date.",
  clinical.searchDocumentsSchema.shape,
  clinical.searchDocumentsHandler
);

server.tool(
  "patient_summary",
  "Get a comprehensive patient summary: demographics, active conditions, medications, allergies, recent labs, recent vitals, and recent encounters. The pre-visit chart review tool.",
  clinical.patientSummarySchema.shape,
  clinical.patientSummaryHandler
);

server.tool(
  "list_loinc_codes",
  "List common LOINC codes for labs and vitals. Filter by name to find the code you need for search_observations.",
  clinical.listLoincCodesSchema.shape,
  clinical.listLoincCodesHandler
);

// Start the MCP server
const transport = new StdioServerTransport();

(async function() {
  try {
    await server.connect(transport);
  } catch (err) {
    console.error(`Failed to start FHIR MCP server: ${err}`);
  }
})();
