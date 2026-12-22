import type { Department } from '../types';

export interface StandardDepartmentSpec {
  id: string;
  name: string;
  description: string;
  floor: string;
  extension: string;
  defaultHead: string;
}

/**
 * Canonical catalog of the 24 standard medical departments.
 * Used for idempotent database seeding (Firestore & Demo Sandbox) — never hardcoded
 * as fake dropdown options outside persisted database records.
 */
export const STANDARD_MEDICAL_DEPARTMENTS: readonly StandardDepartmentSpec[] = [
  { id: 'DEPT-GMED', name: 'General Medicine', description: 'Primary adult medical care, preventive checkups, and internal diagnostics.', floor: 'Wing A · Floor 1', extension: '1101', defaultHead: 'Dr. Marcus Chen' },
  { id: 'DEPT-CARD', name: 'Cardiology', description: 'Heart diagnostics, preventive cardiology, and ECG care.', floor: 'Wing A · Floor 3', extension: '3104', defaultHead: 'Dr. Thomas Miller' },
  { id: 'DEPT-NEUR', name: 'Neurology', description: 'Neurological evaluations, migraine, and sleep medicine.', floor: 'Wing B · Floor 4', extension: '4082', defaultHead: 'Dr. Hannah Brooks' },
  { id: 'DEPT-ORTH', name: 'Orthopedics', description: 'Musculoskeletal injury, joint care, and sports medicine.', floor: 'Wing B · Floor 2', extension: '2208', defaultHead: 'Dr. Priya Nair' },
  { id: 'DEPT-DERM', name: 'Dermatology', description: 'Clinical skin screening and dermatological consultations.', floor: 'Wing C · Floor 1', extension: '1509', defaultHead: 'Dr. David Okafor' },
  { id: 'DEPT-PEDI', name: 'Pediatrics', description: 'Child & adolescent preventive care and vaccinations.', floor: 'Wing C · Floor 2', extension: '2415', defaultHead: 'Dr. Elena Alvarez' },
  { id: 'DEPT-OBGY', name: 'Gynecology & Obstetrics', description: 'Women’s health, prenatal care, and obstetric services.', floor: 'Wing C · Floor 3', extension: '3210', defaultHead: 'Department Lead' },
  { id: 'DEPT-GSUR', name: 'General Surgery', description: 'Surgical consultations, outpatient procedures, and post-op care.', floor: 'Wing D · Floor 2', extension: '2501', defaultHead: 'Department Lead' },
  { id: 'DEPT-ENT', name: 'ENT (Ear, Nose & Throat)', description: 'Otolaryngology care for ear, sinus, voice, and throat conditions.', floor: 'Wing B · Floor 1', extension: '1220', defaultHead: 'Department Lead' },
  { id: 'DEPT-OPHT', name: 'Ophthalmology', description: 'Comprehensive vision care, retinal screening, and eye surgery.', floor: 'Wing D · Floor 1', extension: '1405', defaultHead: 'Department Lead' },
  { id: 'DEPT-PSYC', name: 'Psychiatry', description: 'Behavioral health evaluations, counseling, and psychiatric care.', floor: 'Wing E · Floor 2', extension: '2612', defaultHead: 'Department Lead' },
  { id: 'DEPT-ONCO', name: 'Oncology', description: 'Cancer screening, medical oncology planning, and supportive care.', floor: 'Wing E · Floor 4', extension: '4401', defaultHead: 'Department Lead' },
  { id: 'DEPT-UROL', name: 'Urology', description: 'Urinary tract diagnostics, kidney stone care, and urologic health.', floor: 'Wing D · Floor 3', extension: '3308', defaultHead: 'Department Lead' },
  { id: 'DEPT-NEPH', name: 'Nephrology', description: 'Kidney function management, hypertension, and renal care.', floor: 'Wing A · Floor 4', extension: '4115', defaultHead: 'Department Lead' },
  { id: 'DEPT-GAST', name: 'Gastroenterology', description: 'Digestive system care, endoscopy coordination, and liver health.', floor: 'Wing B · Floor 3', extension: '3224', defaultHead: 'Department Lead' },
  { id: 'DEPT-PULM', name: 'Pulmonology', description: 'Respiratory diagnostics, asthma, and sleep-disordered breathing.', floor: 'Wing A · Floor 2', extension: '2118', defaultHead: 'Department Lead' },
  { id: 'DEPT-ENDO', name: 'Endocrinology', description: 'Hormone, thyroid, metabolic, and diabetes management.', floor: 'Wing C · Floor 4', extension: '4210', defaultHead: 'Department Lead' },
  { id: 'DEPT-DENT', name: 'Dentistry', description: 'Dental checkups, restorative care, and oral health services.', floor: 'Wing F · Floor 1', extension: '1602', defaultHead: 'Department Lead' },
  { id: 'DEPT-RADI', name: 'Radiology', description: 'Diagnostic imaging including X-ray, ultrasound, CT, and MRI.', floor: 'Wing F · Ground', extension: '1014', defaultHead: 'Department Lead' },
  { id: 'DEPT-PHYS', name: 'Physiotherapy', description: 'Rehabilitation therapy, mobility recovery, and pain management.', floor: 'Wing B · Ground', extension: '1055', defaultHead: 'Department Lead' },
  { id: 'DEPT-EMED', name: 'Emergency Medicine', description: '24/7 acute triage, trauma stabilization, and urgent care.', floor: 'Wing A · Ground', extension: '1000', defaultHead: 'Department Lead' },
  { id: 'DEPT-ANES', name: 'Anesthesiology', description: 'Perioperative anesthesia planning and pain management consults.', floor: 'Wing D · Floor 2', extension: '2520', defaultHead: 'Department Lead' },
  { id: 'DEPT-NSUR', name: 'Neurosurgery', description: 'Brain, spine, and peripheral nerve surgical evaluations.', floor: 'Wing E · Floor 3', extension: '3604', defaultHead: 'Department Lead' },
  { id: 'DEPT-PLAS', name: 'Plastic Surgery', description: 'Reconstructive, burn recovery, and cosmetic surgical care.', floor: 'Wing F · Floor 2', extension: '2640', defaultHead: 'Department Lead' },
];

export function buildStandardDepartments(now = new Date().toISOString()): Department[] {
  return STANDARD_MEDICAL_DEPARTMENTS.map((spec) => ({
    id: spec.id,
    name: spec.name,
    description: spec.description,
    head: spec.defaultHead,
    floor: spec.floor,
    extension: spec.extension,
    status: 'Active',
    createdAt: now,
    updatedAt: now,
  }));
}

/**
 * Returns only the standard departments that do not already exist in `existing`
 * (deduplicated strictly by normalized ID and department name).
 */
export function getMissingStandardDepartments(
  existing: Department[],
  now = new Date().toISOString()
): Department[] {
  const existingIds = new Set(existing.map((d) => d.id.trim().toLowerCase()));
  const existingNames = new Set(existing.map((d) => d.name.trim().toLowerCase()));
  return buildStandardDepartments(now).filter(
    (dept) =>
      !existingIds.has(dept.id.toLowerCase()) &&
      !existingNames.has(dept.name.trim().toLowerCase())
  );
}
