// FHIR MCP Server Types

export interface FhirTokens {
  access_token: string;
  refresh_token?: string;
  expires_at: number; // Unix timestamp
  token_type: string;
  scope: string;
  patient?: string; // Patient ID from SMART launch context
  fhir_base: string; // FHIR server base URL
  iss: string; // Issuer (FHIR server URL)
  client_id: string;
}

export interface FhirConfig {
  fhir_base: string;
  client_id?: string;
  scope?: string;
  redirect_uri?: string;
}

export interface FhirResource {
  resourceType: string;
  id?: string;
  meta?: {
    versionId?: string;
    lastUpdated?: string;
    profile?: string[];
  };
  [key: string]: unknown;
}

export interface FhirBundle {
  resourceType: "Bundle";
  type: string;
  total?: number;
  link?: Array<{
    relation: string;
    url: string;
  }>;
  entry?: Array<{
    fullUrl?: string;
    resource?: FhirResource;
    search?: { mode?: string; score?: number };
    request?: { method: string; url: string };
    response?: { status: string; location?: string };
  }>;
}

export interface FhirCapabilityStatement {
  resourceType: "CapabilityStatement";
  status: string;
  fhirVersion: string;
  rest?: Array<{
    mode: string;
    resource?: Array<{
      type: string;
      interaction?: Array<{ code: string }>;
      searchParam?: Array<{ name: string; type: string; documentation?: string }>;
    }>;
  }>;
}

export interface FhirOperationOutcome {
  resourceType: "OperationOutcome";
  issue: Array<{
    severity: string;
    code: string;
    diagnostics?: string;
    details?: { text?: string };
  }>;
}

export interface SearchParams {
  [key: string]: string | string[] | number | boolean | undefined;
}

// Common FHIR resource types for clinical workflows
export const CLINICAL_RESOURCE_TYPES = [
  "Patient",
  "Observation",
  "Condition",
  "MedicationRequest",
  "MedicationStatement",
  "AllergyIntolerance",
  "Encounter",
  "DiagnosticReport",
  "DocumentReference",
  "Procedure",
  "Immunization",
  "CarePlan",
  "CareTeam",
  "Goal",
  "ServiceRequest",
  "Coverage",
  "FamilyMemberHistory",
  "Practitioner",
  "PractitionerRole",
  "Organization",
  "Location",
  "Medication",
  "Appointment",
  "Task",
  "Communication",
  "QuestionnaireResponse",
  "RiskAssessment",
  "NutritionOrder",
  "Claim",
  "ExplanationOfBenefit",
] as const;

export type ClinicalResourceType = typeof CLINICAL_RESOURCE_TYPES[number];
