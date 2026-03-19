// Common FHIR search parameters and code systems

export const COMMON_SEARCH_PARAMS: Record<string, string> = {
  "_id": "Resource ID",
  "_lastUpdated": "Date last updated (gt, lt, ge, le prefixes)",
  "_count": "Number of results per page",
  "_sort": "Sort field (prefix with - for descending)",
  "_include": "Include referenced resources",
  "_revinclude": "Include resources that reference this one",
  "_summary": "Return summary (true, text, count, data, false)",
  "_elements": "Comma-separated list of elements to return",
  "_total": "Whether to include total count (none, estimate, accurate)",
};

export const OBSERVATION_CATEGORIES = [
  "laboratory",
  "vital-signs",
  "social-history",
  "survey",
  "exam",
  "therapy",
  "activity",
  "imaging",
  "procedure",
] as const;

export const CONDITION_CATEGORIES = [
  "problem-list-item",
  "encounter-diagnosis",
  "health-concern",
] as const;

export const COMMON_LOINC_CODES: Record<string, string> = {
  // Vitals
  "8867-4": "Heart rate",
  "8310-5": "Body temperature",
  "8462-4": "Diastolic BP",
  "8480-6": "Systolic BP",
  "29463-7": "Body weight",
  "8302-2": "Body height",
  "39156-5": "BMI",
  "2708-6": "SpO2",
  "9279-1": "Respiratory rate",
  // Labs
  "4548-4": "HbA1c",
  "2345-7": "Glucose",
  "2160-0": "Creatinine",
  "3094-0": "BUN",
  "2093-3": "Total cholesterol",
  "2571-8": "Triglycerides",
  "2085-9": "HDL cholesterol",
  "13457-7": "LDL cholesterol (calculated)",
  "718-7": "Hemoglobin",
  "4544-3": "Hematocrit",
  "6690-2": "WBC",
  "777-3": "Platelets",
  "1742-6": "ALT",
  "1920-8": "AST",
  "1975-2": "Total bilirubin",
  "2951-2": "Sodium",
  "2823-3": "Potassium",
  "17861-6": "Calcium",
  "14749-6": "Glucose (fasting)",
  "33762-6": "NT-proBNP",
  "30313-1": "Hemoglobin A1c",
  "48065-7": "D-dimer",
  // Rheumatology-specific
  "13969-1": "CRP",
  "30522-7": "ESR",
  "5130-0": "ANA",
  "11572-5": "RF",
  "53027-9": "Anti-CCP",
  "56888-1": "Uric acid",
};

export const MEDICATION_STATUS = [
  "active",
  "completed",
  "entered-in-error",
  "intended",
  "stopped",
  "on-hold",
  "unknown",
  "not-taken",
  "draft",
  "cancelled",
] as const;

export const ENCOUNTER_CLASS: Record<string, string> = {
  "AMB": "Ambulatory (outpatient)",
  "EMER": "Emergency",
  "IMP": "Inpatient",
  "OBSENC": "Observation encounter",
  "SS": "Short stay",
  "HH": "Home health",
  "VR": "Virtual",
  "PRENC": "Pre-admission",
};

// Resource type descriptions for tool help
export const RESOURCE_DESCRIPTIONS: Record<string, string> = {
  Patient: "Demographics, identifiers, contact info",
  Observation: "Labs, vitals, social history, surveys",
  Condition: "Active problems, diagnoses, health concerns",
  MedicationRequest: "Prescribed medications and orders",
  MedicationStatement: "Medications patient reports taking",
  AllergyIntolerance: "Allergies and adverse reactions",
  Encounter: "Visits and admissions",
  DiagnosticReport: "Lab reports, imaging reports, pathology",
  DocumentReference: "Clinical notes, discharge summaries, consult notes",
  Procedure: "Surgeries, procedures performed",
  Immunization: "Vaccine administration records",
  CarePlan: "Treatment plans, care coordination",
  CareTeam: "Care team members and roles",
  Goal: "Patient goals and targets",
  ServiceRequest: "Orders for services, referrals",
  Coverage: "Insurance coverage information",
  FamilyMemberHistory: "Family health history",
  Practitioner: "Clinician demographics",
  Organization: "Healthcare organizations",
  Location: "Facilities and locations",
  Medication: "Medication definitions",
  Appointment: "Scheduled appointments",
  Task: "Workflow tasks",
  Communication: "Messages between providers/patients",
  QuestionnaireResponse: "Completed questionnaires/assessments",
  RiskAssessment: "Clinical risk assessments",
  NutritionOrder: "Diet and nutrition orders",
  Claim: "Insurance claims submitted",
  ExplanationOfBenefit: "Insurance claim adjudication results",
};
