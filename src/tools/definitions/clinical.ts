import { z } from 'zod';
import * as fhir from '../primitives/fhir-client.js';
import { OBSERVATION_CATEGORIES, CONDITION_CATEGORIES, COMMON_LOINC_CODES } from '../../utils/fhir-constants.js';

// --- search_observations ---

export const searchObservationsSchema = z.object({
  patient: z.string().optional().describe("Patient ID (defaults to SMART launch context patient)"),
  category: z.enum(OBSERVATION_CATEGORIES).optional().describe("Observation category: laboratory, vital-signs, social-history, survey, exam, etc."),
  code: z.string().optional().describe("LOINC code (e.g., '4548-4' for HbA1c, '8867-4' for heart rate). Use list_loinc_codes to find codes."),
  date_from: z.string().optional().describe("Start date filter (YYYY-MM-DD). Uses FHIR ge prefix."),
  date_to: z.string().optional().describe("End date filter (YYYY-MM-DD). Uses FHIR le prefix."),
  status: z.string().optional().describe("Observation status: final, preliminary, amended, corrected"),
  _count: z.number().max(200).optional().describe("Max results per page (default: 20)"),
  _sort: z.string().optional().describe("Sort field, prefix with - for descending (e.g., '-date')"),
});

export async function searchObservationsHandler(args: z.infer<typeof searchObservationsSchema>) {
  try {
    const ctx = await fhir.getPatientContext();
    const patientId = args.patient || ctx.patient;

    const params: Record<string, string> = {};
    if (patientId) params.patient = patientId;
    if (args.category) params.category = args.category;
    if (args.code) params.code = args.code;
    if (args.date_from) params.date = `ge${args.date_from}`;
    if (args.date_to) params.date = params.date ? `${params.date}&date=le${args.date_to}` : `le${args.date_to}`;
    if (args.status) params.status = args.status;
    if (args._count) params._count = String(args._count);
    if (args._sort) params._sort = args._sort;

    const result = await fhir.search('Observation', params);
    if (!result.success) {
      return { content: [{ type: "text" as const, text: `Error: ${result.error}` }], isError: true };
    }

    const bundle = result.data;
    const entries = bundle?.entry || [];
    const total = bundle?.total ?? entries.length;

    if (entries.length === 0) {
      return { content: [{ type: "text" as const, text: `No observations found matching criteria.` }] };
    }

    let text = `Found ${total} observation(s):\n\n`;

    for (const entry of entries) {
      const obs = entry.resource as any;
      if (!obs) continue;

      const code = obs.code?.coding?.[0];
      const codeName = code?.display || code?.code || 'unknown';
      const value = obs.valueQuantity
        ? `${obs.valueQuantity.value} ${obs.valueQuantity.unit || ''}`
        : obs.valueCodeableConcept?.coding?.[0]?.display
        || obs.valueString
        || obs.valueDateTime
        || (obs.component ? `[${obs.component.length} components]` : 'no value');
      const date = obs.effectiveDateTime || obs.effectivePeriod?.start || 'unknown date';
      const status = obs.status || '';
      const ref = obs.referenceRange?.[0];
      const refText = ref ? ` (ref: ${ref.low?.value || ''}–${ref.high?.value || ''} ${ref.low?.unit || ''})` : '';

      text += `${date} | ${codeName}: ${value}${refText} [${status}]\n`;
    }

    const hasNext = bundle?.link?.some(l => l.relation === 'next');
    if (hasNext) {
      const nextUrl = bundle?.link?.find(l => l.relation === 'next')?.url;
      text += `\n--- More results available. Use fhir_next_page with URL: ${nextUrl} ---`;
    }

    return { content: [{ type: "text" as const, text }] };
  } catch (err) {
    return { content: [{ type: "text" as const, text: `Error: ${(err as Error).message}` }], isError: true };
  }
}

// --- search_conditions ---

export const searchConditionsSchema = z.object({
  patient: z.string().optional().describe("Patient ID (defaults to SMART launch context)"),
  category: z.enum(CONDITION_CATEGORIES).optional().describe("Condition category: problem-list-item, encounter-diagnosis, health-concern"),
  clinical_status: z.string().optional().describe("Clinical status: active, recurrence, relapse, inactive, remission, resolved"),
  code: z.string().optional().describe("Condition code (SNOMED CT or ICD-10)"),
  _count: z.number().max(200).optional(),
  _sort: z.string().optional(),
});

export async function searchConditionsHandler(args: z.infer<typeof searchConditionsSchema>) {
  try {
    const ctx = await fhir.getPatientContext();
    const patientId = args.patient || ctx.patient;

    const params: Record<string, string> = {};
    if (patientId) params.patient = patientId;
    if (args.category) params.category = args.category;
    if (args.clinical_status) params['clinical-status'] = args.clinical_status;
    if (args.code) params.code = args.code;
    if (args._count) params._count = String(args._count);
    if (args._sort) params._sort = args._sort;

    const result = await fhir.search('Condition', params);
    if (!result.success) {
      return { content: [{ type: "text" as const, text: `Error: ${result.error}` }], isError: true };
    }

    const entries = result.data?.entry || [];
    if (entries.length === 0) {
      return { content: [{ type: "text" as const, text: "No conditions found." }] };
    }

    let text = `Found ${result.data?.total ?? entries.length} condition(s):\n\n`;
    for (const entry of entries) {
      const cond = entry.resource as any;
      if (!cond) continue;
      const code = cond.code?.coding?.[0];
      const name = code?.display || cond.code?.text || 'unknown';
      const status = cond.clinicalStatus?.coding?.[0]?.code || 'unknown';
      const category = cond.category?.[0]?.coding?.[0]?.code || '';
      const onset = cond.onsetDateTime || cond.onsetPeriod?.start || '';
      text += `[${status}] ${name}${onset ? ` (onset: ${onset})` : ''}${category ? ` [${category}]` : ''}\n`;
    }

    return { content: [{ type: "text" as const, text }] };
  } catch (err) {
    return { content: [{ type: "text" as const, text: `Error: ${(err as Error).message}` }], isError: true };
  }
}

// --- search_medications ---

export const searchMedicationsSchema = z.object({
  patient: z.string().optional().describe("Patient ID (defaults to SMART launch context)"),
  status: z.string().optional().describe("Medication status: active, completed, stopped, on-hold, cancelled, draft"),
  _count: z.number().max(200).optional(),
});

export async function searchMedicationsHandler(args: z.infer<typeof searchMedicationsSchema>) {
  try {
    const ctx = await fhir.getPatientContext();
    const patientId = args.patient || ctx.patient;

    const params: Record<string, string> = {};
    if (patientId) params.patient = patientId;
    if (args.status) params.status = args.status;
    if (args._count) params._count = String(args._count);

    const result = await fhir.search('MedicationRequest', params);
    if (!result.success) {
      return { content: [{ type: "text" as const, text: `Error: ${result.error}` }], isError: true };
    }

    const entries = result.data?.entry || [];
    if (entries.length === 0) {
      return { content: [{ type: "text" as const, text: "No medications found." }] };
    }

    let text = `Found ${result.data?.total ?? entries.length} medication(s):\n\n`;
    for (const entry of entries) {
      const med = entry.resource as any;
      if (!med) continue;
      const name = med.medicationCodeableConcept?.coding?.[0]?.display
        || med.medicationCodeableConcept?.text
        || med.medicationReference?.display
        || 'unknown medication';
      const status = med.status || 'unknown';
      const dosage = med.dosageInstruction?.[0]?.text || '';
      const authored = med.authoredOn || '';
      text += `[${status}] ${name}${dosage ? ` — ${dosage}` : ''}${authored ? ` (ordered: ${authored})` : ''}\n`;
    }

    return { content: [{ type: "text" as const, text }] };
  } catch (err) {
    return { content: [{ type: "text" as const, text: `Error: ${(err as Error).message}` }], isError: true };
  }
}

// --- search_allergies ---

export const searchAllergiesSchema = z.object({
  patient: z.string().optional().describe("Patient ID (defaults to SMART launch context)"),
  clinical_status: z.string().optional().describe("Clinical status: active, inactive, resolved"),
});

export async function searchAllergiesHandler(args: z.infer<typeof searchAllergiesSchema>) {
  try {
    const ctx = await fhir.getPatientContext();
    const patientId = args.patient || ctx.patient;

    const params: Record<string, string> = {};
    if (patientId) params.patient = patientId;
    if (args.clinical_status) params['clinical-status'] = args.clinical_status;

    const result = await fhir.search('AllergyIntolerance', params);
    if (!result.success) {
      return { content: [{ type: "text" as const, text: `Error: ${result.error}` }], isError: true };
    }

    const entries = result.data?.entry || [];
    if (entries.length === 0) {
      return { content: [{ type: "text" as const, text: "No allergies found (or NKDA)." }] };
    }

    let text = `Found ${result.data?.total ?? entries.length} allergy/intolerance record(s):\n\n`;
    for (const entry of entries) {
      const allergy = entry.resource as any;
      if (!allergy) continue;
      const substance = allergy.code?.coding?.[0]?.display || allergy.code?.text || 'unknown';
      const type = allergy.type || '';
      const criticality = allergy.criticality || '';
      const status = allergy.clinicalStatus?.coding?.[0]?.code || '';
      const reactions = (allergy.reaction || [])
        .map((r: any) => r.manifestation?.[0]?.coding?.[0]?.display || r.manifestation?.[0]?.text)
        .filter(Boolean)
        .join(', ');
      text += `[${status}] ${substance}${type ? ` (${type})` : ''}${criticality ? ` [${criticality}]` : ''}${reactions ? ` — reactions: ${reactions}` : ''}\n`;
    }

    return { content: [{ type: "text" as const, text }] };
  } catch (err) {
    return { content: [{ type: "text" as const, text: `Error: ${(err as Error).message}` }], isError: true };
  }
}

// --- search_encounters ---

export const searchEncountersSchema = z.object({
  patient: z.string().optional().describe("Patient ID (defaults to SMART launch context)"),
  date_from: z.string().optional().describe("Start date (YYYY-MM-DD)"),
  date_to: z.string().optional().describe("End date (YYYY-MM-DD)"),
  status: z.string().optional().describe("Status: planned, arrived, triaged, in-progress, onleave, finished, cancelled"),
  type: z.string().optional().describe("Encounter type code"),
  _count: z.number().max(200).optional(),
  _sort: z.string().optional(),
});

export async function searchEncountersHandler(args: z.infer<typeof searchEncountersSchema>) {
  try {
    const ctx = await fhir.getPatientContext();
    const patientId = args.patient || ctx.patient;

    const params: Record<string, string> = {};
    if (patientId) params.patient = patientId;
    if (args.date_from) params.date = `ge${args.date_from}`;
    if (args.date_to) params.date = params.date ? `${params.date}&date=le${args.date_to}` : `le${args.date_to}`;
    if (args.status) params.status = args.status;
    if (args.type) params.type = args.type;
    if (args._count) params._count = String(args._count);
    if (args._sort) params._sort = args._sort;

    const result = await fhir.search('Encounter', params);
    if (!result.success) {
      return { content: [{ type: "text" as const, text: `Error: ${result.error}` }], isError: true };
    }

    const entries = result.data?.entry || [];
    if (entries.length === 0) {
      return { content: [{ type: "text" as const, text: "No encounters found." }] };
    }

    let text = `Found ${result.data?.total ?? entries.length} encounter(s):\n\n`;
    for (const entry of entries) {
      const enc = entry.resource as any;
      if (!enc) continue;
      const classCode = enc.class?.code || enc.class?.display || 'unknown';
      const type = enc.type?.[0]?.coding?.[0]?.display || enc.type?.[0]?.text || '';
      const status = enc.status || '';
      const period = enc.period;
      const dateStr = period?.start || 'unknown date';
      const reason = enc.reasonCode?.[0]?.coding?.[0]?.display || enc.reasonCode?.[0]?.text || '';
      text += `${dateStr} | [${status}] ${classCode}${type ? ` — ${type}` : ''}${reason ? ` (reason: ${reason})` : ''}\n`;
    }

    return { content: [{ type: "text" as const, text }] };
  } catch (err) {
    return { content: [{ type: "text" as const, text: `Error: ${(err as Error).message}` }], isError: true };
  }
}

// --- search_documents ---

export const searchDocumentsSchema = z.object({
  patient: z.string().optional().describe("Patient ID (defaults to SMART launch context)"),
  type: z.string().optional().describe("Document type code (LOINC)"),
  category: z.string().optional().describe("Document category"),
  date_from: z.string().optional().describe("Start date (YYYY-MM-DD)"),
  date_to: z.string().optional().describe("End date (YYYY-MM-DD)"),
  _count: z.number().max(50).optional(),
  _sort: z.string().optional(),
});

export async function searchDocumentsHandler(args: z.infer<typeof searchDocumentsSchema>) {
  try {
    const ctx = await fhir.getPatientContext();
    const patientId = args.patient || ctx.patient;

    const params: Record<string, string> = {};
    if (patientId) params.patient = patientId;
    if (args.type) params.type = args.type;
    if (args.category) params.category = args.category;
    if (args.date_from) params.date = `ge${args.date_from}`;
    if (args.date_to) params.date = params.date ? `${params.date}&date=le${args.date_to}` : `le${args.date_to}`;
    if (args._count) params._count = String(args._count);
    if (args._sort) params._sort = args._sort;

    const result = await fhir.search('DocumentReference', params);
    if (!result.success) {
      return { content: [{ type: "text" as const, text: `Error: ${result.error}` }], isError: true };
    }

    const entries = result.data?.entry || [];
    if (entries.length === 0) {
      return { content: [{ type: "text" as const, text: "No documents found." }] };
    }

    let text = `Found ${result.data?.total ?? entries.length} document(s):\n\n`;
    for (const entry of entries) {
      const doc = entry.resource as any;
      if (!doc) continue;
      const type = doc.type?.coding?.[0]?.display || doc.type?.text || 'unknown type';
      const status = doc.status || '';
      const date = doc.date || doc.context?.period?.start || 'unknown date';
      const description = doc.description || '';
      const attachments = (doc.content || []).length;
      text += `${date} | [${status}] ${type}${description ? ` — ${description}` : ''} (${attachments} attachment(s))\n`;
      text += `  ID: ${doc.id}\n`;
    }

    return { content: [{ type: "text" as const, text }] };
  } catch (err) {
    return { content: [{ type: "text" as const, text: `Error: ${(err as Error).message}` }], isError: true };
  }
}

// --- patient_summary ---

export const patientSummarySchema = z.object({
  patient: z.string().optional().describe("Patient ID (defaults to SMART launch context)"),
});

export async function patientSummaryHandler(args: z.infer<typeof patientSummarySchema>) {
  try {
    const ctx = await fhir.getPatientContext();
    const patientId = args.patient || ctx.patient;
    if (!patientId) {
      return { content: [{ type: "text" as const, text: "No patient context. Specify a patient ID or authenticate with a patient-scoped SMART launch." }], isError: true };
    }

    // Fetch key resources in parallel
    const [patientRes, conditionsRes, medsRes, allergiesRes, recentLabsRes, recentVitalsRes, encountersRes] = await Promise.all([
      fhir.read('Patient', patientId),
      fhir.search('Condition', { patient: patientId, 'clinical-status': 'active', _count: '50' }),
      fhir.search('MedicationRequest', { patient: patientId, status: 'active', _count: '50' }),
      fhir.search('AllergyIntolerance', { patient: patientId, _count: '50' }),
      fhir.search('Observation', { patient: patientId, category: 'laboratory', _sort: '-date', _count: '20' }),
      fhir.search('Observation', { patient: patientId, category: 'vital-signs', _sort: '-date', _count: '10' }),
      fhir.search('Encounter', { patient: patientId, _sort: '-date', _count: '5' }),
    ]);

    let text = '# Patient Summary\n\n';

    // Demographics
    if (patientRes.success && patientRes.data) {
      const pt = patientRes.data as any;
      const name = pt.name?.[0];
      const displayName = name ? `${name.given?.join(' ') || ''} ${name.family || ''}`.trim() : 'Unknown';
      text += `## Demographics\n`;
      text += `Name: ${displayName}\n`;
      text += `DOB: ${pt.birthDate || 'unknown'}\n`;
      text += `Gender: ${pt.gender || 'unknown'}\n`;
      text += `MRN: ${pt.identifier?.find((i: any) => i.type?.coding?.[0]?.code === 'MR')?.value || pt.id}\n\n`;
    }

    // Active Conditions
    text += `## Active Conditions\n`;
    const conditions = conditionsRes.success ? conditionsRes.data?.entry || [] : [];
    if (conditions.length === 0) {
      text += 'None on file\n\n';
    } else {
      for (const entry of conditions) {
        const c = entry.resource as any;
        const name = c?.code?.coding?.[0]?.display || c?.code?.text || 'unknown';
        const onset = c?.onsetDateTime || '';
        text += `- ${name}${onset ? ` (onset: ${onset})` : ''}\n`;
      }
      text += '\n';
    }

    // Active Medications
    text += `## Active Medications\n`;
    const meds = medsRes.success ? medsRes.data?.entry || [] : [];
    if (meds.length === 0) {
      text += 'None on file\n\n';
    } else {
      for (const entry of meds) {
        const m = entry.resource as any;
        const name = m?.medicationCodeableConcept?.coding?.[0]?.display || m?.medicationCodeableConcept?.text || 'unknown';
        const dosage = m?.dosageInstruction?.[0]?.text || '';
        text += `- ${name}${dosage ? ` — ${dosage}` : ''}\n`;
      }
      text += '\n';
    }

    // Allergies
    text += `## Allergies\n`;
    const allergies = allergiesRes.success ? allergiesRes.data?.entry || [] : [];
    if (allergies.length === 0) {
      text += 'NKDA / None on file\n\n';
    } else {
      for (const entry of allergies) {
        const a = entry.resource as any;
        const substance = a?.code?.coding?.[0]?.display || a?.code?.text || 'unknown';
        const reactions = (a?.reaction || []).map((r: any) => r.manifestation?.[0]?.coding?.[0]?.display).filter(Boolean).join(', ');
        text += `- ${substance}${reactions ? ` (${reactions})` : ''}\n`;
      }
      text += '\n';
    }

    // Recent Labs
    text += `## Recent Labs\n`;
    const labs = recentLabsRes.success ? recentLabsRes.data?.entry || [] : [];
    if (labs.length === 0) {
      text += 'None on file\n\n';
    } else {
      for (const entry of labs) {
        const obs = entry.resource as any;
        const code = obs?.code?.coding?.[0]?.display || obs?.code?.text || 'unknown';
        const value = obs?.valueQuantity ? `${obs.valueQuantity.value} ${obs.valueQuantity.unit || ''}` : obs?.valueString || 'no value';
        const date = obs?.effectiveDateTime || '';
        text += `- ${date}: ${code} = ${value}\n`;
      }
      text += '\n';
    }

    // Recent Vitals
    text += `## Recent Vitals\n`;
    const vitals = recentVitalsRes.success ? recentVitalsRes.data?.entry || [] : [];
    if (vitals.length === 0) {
      text += 'None on file\n\n';
    } else {
      for (const entry of vitals) {
        const obs = entry.resource as any;
        const code = obs?.code?.coding?.[0]?.display || obs?.code?.text || 'unknown';
        const value = obs?.valueQuantity ? `${obs.valueQuantity.value} ${obs.valueQuantity.unit || ''}` : '';
        const date = obs?.effectiveDateTime || '';
        text += `- ${date}: ${code} = ${value}\n`;
      }
      text += '\n';
    }

    // Recent Encounters
    text += `## Recent Encounters\n`;
    const encounters = encountersRes.success ? encountersRes.data?.entry || [] : [];
    if (encounters.length === 0) {
      text += 'None on file\n\n';
    } else {
      for (const entry of encounters) {
        const enc = entry.resource as any;
        const type = enc?.type?.[0]?.coding?.[0]?.display || enc?.class?.display || enc?.class?.code || 'unknown';
        const date = enc?.period?.start || 'unknown date';
        const reason = enc?.reasonCode?.[0]?.coding?.[0]?.display || '';
        text += `- ${date}: ${type}${reason ? ` — ${reason}` : ''}\n`;
      }
      text += '\n';
    }

    return { content: [{ type: "text" as const, text }] };
  } catch (err) {
    return { content: [{ type: "text" as const, text: `Error: ${(err as Error).message}` }], isError: true };
  }
}

// --- list_loinc_codes ---

export const listLoincCodesSchema = z.object({
  filter: z.string().optional().describe("Filter by name (case-insensitive substring match)"),
});

export async function listLoincCodesHandler(args: z.infer<typeof listLoincCodesSchema>) {
  const filter = args.filter?.toLowerCase();
  const entries = Object.entries(COMMON_LOINC_CODES)
    .filter(([_, name]) => !filter || name.toLowerCase().includes(filter))
    .map(([code, name]) => `  ${code}: ${name}`);

  if (entries.length === 0) {
    return { content: [{ type: "text" as const, text: `No LOINC codes matching "${args.filter}". Try a broader search or use fhir_search with the code parameter directly.` }] };
  }

  return { content: [{ type: "text" as const, text: `Common LOINC codes${filter ? ` matching "${args.filter}"` : ''}:\n${entries.join('\n')}` }] };
}
