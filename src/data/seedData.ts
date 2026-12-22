import type {
  AdminDocument,
  AIConversation,
  Appointment,
  ApprovalRequest,
  AuditLog,
  Bill,
  Department,
  Doctor,
  InsuranceRecord,
  NotificationItem,
  Patient,
  Payment,
  SystemSetting,
  UserProfile,
  Workflow,
} from '../types';
import { ASSETS } from '../types';
import { buildStandardDepartments } from './standardDepartments';

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function offsetDateISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function buildSeedData(actorUid = 'demo-admin-01') {
  const now = new Date().toISOString();
  const today = todayISO();
  const tomorrow = offsetDateISO(1);
  const yesterday = offsetDateISO(-1);
  const in2Days = offsetDateISO(2);
  const in5Days = offsetDateISO(5);

  const departments: Department[] = buildStandardDepartments(now);

  const doctors: Doctor[] = [
    { id: 'DOC-101', name: 'Dr. Thomas Miller', departmentId: 'DEPT-CARD', department: 'Cardiology', specialty: 'Preventive Cardiology', qualification: 'MD, FACC', experienceYears: 14, phone: '+1 (555) 310-4001', consultationFee: 220, room: 'Suite 302', email: 't.miller@northstar-med.example', availableDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], workingHoursStart: '08:30', workingHoursEnd: '16:30', appointmentDuration: 30, availability: 'Mon–Fri · 08:30–16:30', isActive: true, status: 'In Clinic', createdAt: now, updatedAt: now },
    { id: 'DOC-102', name: 'Dr. Priya Nair', departmentId: 'DEPT-ORTH', department: 'Orthopedics', specialty: 'Sports & Joint Reconstruction', qualification: 'MS (Ortho), FAAOS', experienceYears: 11, phone: '+1 (555) 220-8002', consultationFee: 240, room: 'Suite 214', email: 'p.nair@northstar-med.example', availableDays: ['Mon', 'Tue', 'Wed', 'Thu'], workingHoursStart: '09:00', workingHoursEnd: '17:00', appointmentDuration: 30, availability: 'Mon–Thu · 09:00–17:00', isActive: true, status: 'Available', createdAt: now, updatedAt: now },
    { id: 'DOC-103', name: 'Dr. Marcus Chen', departmentId: 'DEPT-GMED', department: 'General Medicine', specialty: 'Primary Care & Diagnostics', qualification: 'MD, FACP', experienceYears: 9, phone: '+1 (555) 112-0003', consultationFee: 160, room: 'Suite 108', email: 'm.chen@northstar-med.example', availableDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], workingHoursStart: '08:30', workingHoursEnd: '16:00', appointmentDuration: 30, availability: 'Mon–Fri · 08:30–16:00', isActive: true, status: 'In Clinic', createdAt: now, updatedAt: now },
    { id: 'DOC-104', name: 'Dr. Elena Alvarez', departmentId: 'DEPT-PEDI', department: 'Pediatrics', specialty: 'Developmental Pediatrics', qualification: 'MD, FAAP', experienceYears: 12, phone: '+1 (555) 241-5004', consultationFee: 175, room: 'Suite 226', email: 'e.alvarez@northstar-med.example', availableDays: ['Tue', 'Wed', 'Thu', 'Fri', 'Sat'], workingHoursStart: '09:00', workingHoursEnd: '15:30', appointmentDuration: 30, availability: 'Tue–Sat · 09:00–15:30', isActive: true, status: 'Available', createdAt: now, updatedAt: now },
    { id: 'DOC-105', name: 'Dr. Hannah Brooks', departmentId: 'DEPT-NEUR', department: 'Neurology', specialty: 'Migraine & Sleep Medicine', qualification: 'MD, PhD', experienceYears: 15, phone: '+1 (555) 408-2005', consultationFee: 260, room: 'Suite 410', email: 'h.brooks@northstar-med.example', availableDays: ['Mon', 'Wed', 'Fri'], workingHoursStart: '09:30', workingHoursEnd: '16:30', appointmentDuration: 30, availability: 'Mon, Wed, Fri · 09:30–16:30', isActive: true, status: 'Available', createdAt: now, updatedAt: now },
    { id: 'DOC-106', name: 'Dr. David Okafor', departmentId: 'DEPT-DERM', department: 'Dermatology', specialty: 'Clinical Dermatology', qualification: 'MD, FAAD', experienceYears: 8, phone: '+1 (555) 150-9006', consultationFee: 190, room: 'Suite 119', email: 'd.okafor@northstar-med.example', availableDays: ['Mon', 'Tue', 'Wed', 'Thu'], workingHoursStart: '10:00', workingHoursEnd: '16:30', appointmentDuration: 30, availability: 'Mon–Thu · 10:00–16:30', isActive: false, status: 'On Leave', createdAt: now, updatedAt: now },
  ];

  const patients: Patient[] = [
    { id: 'P1001', fullName: 'Aarav Patel', dateOfBirth: '1988-04-12', gender: 'Male', phone: '+1 (555) 210-4891', email: 'aarav.patel@example.com', address: '412 Cedar Ridge Ave, Seattle, WA 98101', emergencyContact: 'Meera Patel · +1 (555) 210-4892', registrationDate: offsetDateISO(-42), registrationStatus: 'Active', insuranceSummary: 'BlueCross Horizon · Verified', createdBy: actorUid, updatedAt: now },
    { id: 'P1002', fullName: 'Sophia Lindholm', dateOfBirth: '1976-11-03', gender: 'Female', phone: '+1 (555) 391-7204', email: 'sophia.lindholm@example.com', address: '89 Pinehurst Way, Bellevue, WA 98004', emergencyContact: 'Erik Lindholm · +1 (555) 391-7290', registrationDate: offsetDateISO(-29), registrationStatus: 'Active', insuranceSummary: 'Aetna CarePlus · Under Review', createdBy: actorUid, updatedAt: now },
    { id: 'P1003', fullName: 'Daniel Ramirez', dateOfBirth: '1994-07-22', gender: 'Male', phone: '+1 (555) 482-1193', email: 'd.ramirez@example.com', address: '1755 Harbor Blvd, Tacoma, WA 98402', emergencyContact: 'Lucia Ramirez · +1 (555) 482-1199', registrationDate: offsetDateISO(-18), registrationStatus: 'Pending Review', insuranceSummary: 'Cigna Premier · Pending', createdBy: actorUid, updatedAt: now },
    { id: 'P1004', fullName: 'Amira Hassan', dateOfBirth: '1965-02-19', gender: 'Female', phone: '+1 (555) 603-8841', email: 'amira.hassan@example.com', address: '2200 Maple Terrace, Redmond, WA 98052', emergencyContact: 'Tariq Hassan · +1 (555) 603-8845', registrationDate: offsetDateISO(-12), registrationStatus: 'Active', insuranceSummary: 'UnitedHealth Core · Verified', createdBy: actorUid, updatedAt: now },
    { id: 'P1005', fullName: 'Ethan Gallagher', dateOfBirth: '2001-09-30', gender: 'Male', phone: '+1 (555) 744-3209', email: 'ethan.g@example.com', address: '603 Lakeview Dr, Kirkland, WA 98033', emergencyContact: 'Claire Gallagher · +1 (555) 744-3211', registrationDate: offsetDateISO(-5), registrationStatus: 'Incomplete', insuranceSummary: 'Missing Policy Card', createdBy: actorUid, updatedAt: now },
    { id: 'P1006', fullName: 'Nadia Kowalski', dateOfBirth: '1983-06-14', gender: 'Female', phone: '+1 (555) 895-5510', email: 'nadia.kowalski@example.com', address: '918 Summit St, Seattle, WA 98122', emergencyContact: 'Tomasz Kowalski · +1 (555) 895-5518', registrationDate: offsetDateISO(-2), registrationStatus: 'Active', insuranceSummary: 'Kaiser Select · Verified', createdBy: actorUid, updatedAt: now },
    { id: 'P1007', fullName: 'Kenneth Takahashi', dateOfBirth: '1970-12-08', gender: 'Male', phone: '+1 (555) 901-6642', email: 'k.takahashi@example.com', address: '334 Birchwood Ct, Bothell, WA 98011', emergencyContact: 'Yuki Takahashi · +1 (555) 901-6648', registrationDate: yesterday, registrationStatus: 'Active', insuranceSummary: 'BlueCross Horizon · Pending', createdBy: actorUid, updatedAt: now },
    { id: 'P1008', fullName: 'Priyanka Sharma', dateOfBirth: '1991-03-27', gender: 'Female', phone: '+1 (555) 612-9034', email: 'priyanka.sharma@example.com', address: '1490 Mercer Rd, Mercer Island, WA 98040', emergencyContact: 'Rohan Sharma · +1 (555) 612-9038', registrationDate: today, registrationStatus: 'Active', insuranceSummary: 'Aetna CarePlus · Verified', createdBy: actorUid, updatedAt: now },
  ];

  const appointments: Appointment[] = [
    { id: 'APT-2001', patientId: 'P1001', patientName: 'Aarav Patel', departmentId: 'DEPT-CARD', department: 'Cardiology', doctorId: 'DOC-101', doctorName: 'Dr. Thomas Miller', date: today, time: '09:30', type: 'Follow-Up', reason: 'Annual blood pressure & ECG review', status: 'Completed', notes: 'Check-in completed on time.', createdBy: actorUid, updatedAt: now },
    { id: 'APT-2002', patientId: 'P1002', patientName: 'Sophia Lindholm', departmentId: 'DEPT-ORTH', department: 'Orthopedics', doctorId: 'DOC-102', doctorName: 'Dr. Priya Nair', date: today, time: '10:30', type: 'Consultation', reason: 'Right knee mobility evaluation', status: 'Confirmed', notes: 'Insurance under review; copay estimate provided.', createdBy: actorUid, updatedAt: now },
    { id: 'APT-2003', patientId: 'P1003', patientName: 'Daniel Ramirez', departmentId: 'DEPT-GMED', department: 'General Medicine', doctorId: 'DOC-103', doctorName: 'Dr. Marcus Chen', date: today, time: '11:30', type: 'Screening', reason: 'Comprehensive executive wellness panel', status: 'Scheduled', notes: 'Awaiting fasting confirmation SMS.', createdBy: actorUid, updatedAt: now },
    { id: 'APT-2004', patientId: 'P1004', patientName: 'Amira Hassan', departmentId: 'DEPT-NEUR', department: 'Neurology', doctorId: 'DOC-105', doctorName: 'Dr. Hannah Brooks', date: today, time: '14:00', type: 'Follow-Up', reason: 'Sleep study administrative follow-up', status: 'Confirmed', notes: 'Prior authorization confirmed.', createdBy: actorUid, updatedAt: now },
    { id: 'APT-2005', patientId: 'P1006', patientName: 'Nadia Kowalski', departmentId: 'DEPT-PEDI', department: 'Pediatrics', doctorId: 'DOC-104', doctorName: 'Dr. Elena Alvarez', date: today, time: '15:30', type: 'Telehealth', reason: 'Vaccination schedule administrative consult', status: 'Scheduled', notes: 'Video link scheduled 15 minutes prior.', createdBy: actorUid, updatedAt: now },
    { id: 'APT-2006', patientId: 'P1008', patientName: 'Priyanka Sharma', departmentId: 'DEPT-CARD', department: 'Cardiology', doctorId: 'DOC-101', doctorName: 'Dr. Thomas Miller', date: tomorrow, time: '09:00', type: 'Consultation', reason: 'New patient baseline cardiovascular screening', status: 'Confirmed', notes: 'Intake packet verified.', createdBy: actorUid, updatedAt: now },
    { id: 'APT-2007', patientId: 'P1007', patientName: 'Kenneth Takahashi', departmentId: 'DEPT-GMED', department: 'General Medicine', doctorId: 'DOC-103', doctorName: 'Dr. Marcus Chen', date: tomorrow, time: '13:30', type: 'Procedure', reason: 'Outpatient pulmonary clearance paperwork', status: 'Rescheduled', notes: 'Moved from yesterday per patient request.', createdBy: actorUid, updatedAt: now },
    { id: 'APT-2008', patientId: 'P1005', patientName: 'Ethan Gallagher', departmentId: 'DEPT-ORTH', department: 'Orthopedics', doctorId: 'DOC-102', doctorName: 'Dr. Priya Nair', date: in2Days, time: '10:00', type: 'Consultation', reason: 'Shoulder strain evaluation', status: 'Scheduled', notes: 'Emergency contact verification still pending.', createdBy: actorUid, updatedAt: now },
    { id: 'APT-2009', patientId: 'P1001', patientName: 'Aarav Patel', departmentId: 'DEPT-GMED', department: 'General Medicine', doctorId: 'DOC-103', doctorName: 'Dr. Marcus Chen', date: yesterday, time: '14:30', type: 'Follow-Up', reason: 'Routine lab requisition pickup', status: 'Completed', notes: 'Documents handed to patient.', createdBy: actorUid, updatedAt: now },
    { id: 'APT-2010', patientId: 'P1003', patientName: 'Daniel Ramirez', departmentId: 'DEPT-DERM', department: 'Dermatology', doctorId: 'DOC-106', doctorName: 'Dr. David Okafor', date: in5Days, time: '11:00', type: 'Consultation', reason: 'Skin screening referral', status: 'Cancelled', notes: 'Physician on leave; pending rebooking.', createdBy: actorUid, updatedAt: now },
  ];

  const insuranceRecords: InsuranceRecord[] = [
    { id: 'INS-3001', patientId: 'P1001', patientName: 'Aarav Patel', provider: 'BlueCross Horizon', policyNumber: 'BCH-8841209', planType: 'PPO Gold', validFrom: '2026-01-01', validUntil: '2026-12-31', coverageLimit: 250000, copay: 35, status: 'Verified', pendingDocs: '', reviewerNotes: 'Eligibility verified via payer portal.', updatedBy: actorUid, updatedAt: now },
    { id: 'INS-3002', patientId: 'P1002', patientName: 'Sophia Lindholm', provider: 'Aetna CarePlus', policyNumber: 'ACP-5519082', planType: 'HMO Select', validFrom: '2026-01-01', validUntil: '2027-01-01', coverageLimit: 180000, copay: 40, status: 'Under Review', pendingDocs: 'Orthopedic referral authorization', reviewerNotes: 'Awaiting employer group confirmation.', updatedBy: actorUid, updatedAt: now },
    { id: 'INS-3003', patientId: 'P1003', patientName: 'Daniel Ramirez', provider: 'Cigna Premier', policyNumber: 'CGP-3019447', planType: 'PPO Standard', validFrom: '2026-03-01', validUntil: '2027-02-28', coverageLimit: 150000, copay: 50, status: 'Pending', pendingDocs: 'Back side of insurance card', reviewerNotes: 'Patient notified via email.', updatedBy: actorUid, updatedAt: now },
    { id: 'INS-3004', patientId: 'P1004', patientName: 'Amira Hassan', provider: 'UnitedHealth Core', policyNumber: 'UHC-9920411', planType: 'Medicare Advantage', validFrom: '2026-01-01', validUntil: '2026-12-31', coverageLimit: 500000, copay: 20, status: 'Verified', pendingDocs: '', reviewerNotes: 'Active primary coverage confirmed.', updatedBy: actorUid, updatedAt: now },
    { id: 'INS-3005', patientId: 'P1006', patientName: 'Nadia Kowalski', provider: 'Kaiser Select', policyNumber: 'KSR-7140293', planType: 'HMO Family', validFrom: '2026-01-01', validUntil: '2026-12-31', coverageLimit: 300000, copay: 25, status: 'Verified', pendingDocs: '', reviewerNotes: 'Dependent coverage verified.', updatedBy: actorUid, updatedAt: now },
    { id: 'INS-3006', patientId: 'P1007', patientName: 'Kenneth Takahashi', provider: 'BlueCross Horizon', policyNumber: 'BCH-6201184', planType: 'HDHP Saver', validFrom: '2026-06-01', validUntil: '2027-05-31', coverageLimit: 200000, copay: 60, status: 'Pending', pendingDocs: 'Updated policy endorsement sheet', reviewerNotes: 'Scheduled for batch eligibility check.', updatedBy: actorUid, updatedAt: now },
    { id: 'INS-3007', patientId: 'P1005', patientName: 'Ethan Gallagher', provider: 'Guardian Health', policyNumber: 'GRD-0092341', planType: 'Basic', validFrom: '2025-01-01', validUntil: '2025-12-31', coverageLimit: 50000, copay: 75, status: 'Rejected', pendingDocs: 'Active renewal policy certificate', reviewerNotes: 'Policy expired on 2025-12-31; renewal needed.', updatedBy: actorUid, updatedAt: now },
  ];

  const bills: Bill[] = [
    { id: 'BILL-4001', invoiceNumber: 'INV-2026-1041', patientId: 'P1001', patientName: 'Aarav Patel', serviceName: 'Cardiology Follow-Up & ECG Panel', department: 'Cardiology', amount: 420, insuranceCovered: 350, paidAmount: 70, balance: 0, issuedDate: offsetDateISO(-10), dueDate: offsetDateISO(20), status: 'Paid', updatedBy: actorUid, updatedAt: now },
    { id: 'BILL-4002', invoiceNumber: 'INV-2026-1042', patientId: 'P1002', patientName: 'Sophia Lindholm', serviceName: 'Orthopedic Diagnostic Imaging', department: 'Orthopedics', amount: 1280, insuranceCovered: 780, paidAmount: 200, balance: 300, issuedDate: offsetDateISO(-7), dueDate: offsetDateISO(8), status: 'Partially Paid', updatedBy: actorUid, updatedAt: now },
    { id: 'BILL-4003', invoiceNumber: 'INV-2026-1043', patientId: 'P1003', patientName: 'Daniel Ramirez', serviceName: 'Executive Wellness Blood Panel', department: 'Internal Medicine', amount: 640, insuranceCovered: 0, paidAmount: 0, balance: 640, issuedDate: offsetDateISO(-4), dueDate: offsetDateISO(11), status: 'Unpaid', updatedBy: actorUid, updatedAt: now },
    { id: 'BILL-4004', invoiceNumber: 'INV-2026-1044', patientId: 'P1004', patientName: 'Amira Hassan', serviceName: 'Sleep Center Administrative Intake', department: 'Neurology', amount: 890, insuranceCovered: 810, paidAmount: 80, balance: 0, issuedDate: offsetDateISO(-14), dueDate: offsetDateISO(16), status: 'Paid', updatedBy: actorUid, updatedAt: now },
    { id: 'BILL-4005', invoiceNumber: 'INV-2026-1045', patientId: 'P1005', patientName: 'Ethan Gallagher', serviceName: 'Outpatient Consultation Deposit', department: 'Orthopedics', amount: 350, insuranceCovered: 0, paidAmount: 0, balance: 350, issuedDate: yesterday, dueDate: offsetDateISO(14), status: 'Pending', updatedBy: actorUid, updatedAt: now },
    { id: 'BILL-4006', invoiceNumber: 'INV-2026-1046', patientId: 'P1007', patientName: 'Kenneth Takahashi', serviceName: 'Pulmonary Clearance Workup', department: 'Internal Medicine', amount: 1520, insuranceCovered: 900, paidAmount: 0, balance: 620, issuedDate: today, dueDate: offsetDateISO(30), status: 'Unpaid', updatedBy: actorUid, updatedAt: now },
  ];

  const payments: Payment[] = [
    { id: 'PAY-5001', billId: 'BILL-4001', invoiceNumber: 'INV-2026-1041', patientId: 'P1001', patientName: 'Aarav Patel', amount: 70, method: 'Card (Simulated)', reference: 'SIM-TXN-88412', paidAt: offsetDateISO(-8), recordedBy: actorUid },
    { id: 'PAY-5002', billId: 'BILL-4002', invoiceNumber: 'INV-2026-1042', patientId: 'P1002', patientName: 'Sophia Lindholm', amount: 200, method: 'Bank Transfer (Simulated)', reference: 'SIM-TXN-90214', paidAt: offsetDateISO(-3), recordedBy: actorUid },
    { id: 'PAY-5003', billId: 'BILL-4004', invoiceNumber: 'INV-2026-1044', patientId: 'P1004', patientName: 'Amira Hassan', amount: 80, method: 'Insurance Claim', reference: 'SIM-CLM-77120', paidAt: offsetDateISO(-9), recordedBy: actorUid },
  ];

  const documents: AdminDocument[] = [
    { id: 'DOC-6001', fileName: 'sophia_lindholm_aetna_card.pdf', category: 'Insurance', patientId: 'P1002', patientName: 'Sophia Lindholm', mimeType: 'application/pdf', sizeBytes: 412800, status: 'Pending Review', aiSummary: 'Aetna CarePlus HMO Select policy card detected. Valid Jan 2026 – Jan 2027. Referral endorsement required before final verification.', aiExtractedFields: 'Provider: Aetna CarePlus | Policy: ACP-5519082 | Copay: $40', aiConfidence: 0.91, uploadedBy: actorUid, uploadedAt: yesterday },
    { id: 'DOC-6002', fileName: 'daniel_ramirez_intake_form.pdf', category: 'Registration', patientId: 'P1003', patientName: 'Daniel Ramirez', mimeType: 'application/pdf', sizeBytes: 289100, status: 'Pending Review', aiSummary: 'Patient registration intake sheet parsed. Emergency contact verified; secondary insurance card missing.', aiExtractedFields: 'Patient: Daniel Ramirez | DOB: 1994-07-22 | Phone: +1 (555) 482-1193', aiConfidence: 0.87, uploadedBy: actorUid, uploadedAt: today },
    { id: 'DOC-6003', fileName: 'amira_hassan_consent_2026.pdf', category: 'Consent', patientId: 'P1004', patientName: 'Amira Hassan', mimeType: 'application/pdf', sizeBytes: 198400, status: 'Verified', aiSummary: 'Signed general administrative privacy acknowledgment and communication consent.', aiExtractedFields: 'Signed: Yes | Effective Date: 2026-12-08', aiConfidence: 0.97, uploadedBy: actorUid, uploadedAt: offsetDateISO(-12), reviewedBy: 'System Admin' },
    { id: 'DOC-6004', fileName: 'ethan_gallagher_expired_policy.jpg', category: 'Insurance', patientId: 'P1005', patientName: 'Ethan Gallagher', mimeType: 'image/jpeg', sizeBytes: 645200, status: 'Needs Correction', aiSummary: 'Expiration date reads 2025-12-31. Flagged for human review and patient renewal outreach.', aiExtractedFields: 'Provider: Guardian Health | Policy: GRD-0092341 | Valid Until: 2025-12-31', aiConfidence: 0.74, uploadedBy: actorUid, uploadedAt: offsetDateISO(-4) },
    { id: 'DOC-6005', fileName: 'kenneth_takahashi_inv1046.pdf', category: 'Billing', patientId: 'P1007', patientName: 'Kenneth Takahashi', mimeType: 'application/pdf', sizeBytes: 154000, status: 'Pending Review', aiSummary: 'Itemized outpatient pulmonary clearance invoice totaling $1,520 before insurance adjustment.', aiExtractedFields: 'Invoice: INV-2026-1046 | Total: $1,520 | Balance Due: $620', aiConfidence: 0.95, uploadedBy: actorUid, uploadedAt: today },
  ];

  const workflows: Workflow[] = [
    { id: 'WF-01', name: 'New Patient Registration Welcome', description: 'Sends intake checklist, generates ID summary, and queues document check for newly registered patients.', trigger: 'On Patient Created', enabled: true, lastStatus: 'Succeeded', lastRunAt: today + 'T08:15:00.000Z', successCount: 142, failureCount: 1, updatedBy: actorUid },
    { id: 'WF-02', name: 'Appointment Confirmation Dispatch', description: 'Prepares appointment confirmation notice and checks slot conflict constraints.', trigger: 'On Appointment Scheduled', enabled: true, lastStatus: 'Succeeded', lastRunAt: today + 'T09:02:00.000Z', successCount: 318, failureCount: 0, updatedBy: actorUid },
    { id: 'WF-03', name: '24-Hour Appointment Reminders', description: 'Compiles upcoming appointment reminders for tomorrow’s clinic roster.', trigger: 'Daily · 08:00 AM', enabled: true, lastStatus: 'Succeeded', lastRunAt: today + 'T08:00:00.000Z', successCount: 89, failureCount: 2, updatedBy: actorUid },
    { id: 'WF-04', name: 'Appointment Rescheduling Sync', description: 'Re-validates doctor availability and notifies front desk upon reschedule requests.', trigger: 'On Appointment Rescheduled', enabled: true, lastStatus: 'Succeeded', lastRunAt: yesterday + 'T16:40:00.000Z', successCount: 54, failureCount: 0, updatedBy: actorUid },
    { id: 'WF-05', name: 'Insurance Verification Request', description: 'Queues pending or expiring policies for Insurance Staff eligibility verification.', trigger: 'On Policy Added / Updated', enabled: true, lastStatus: 'Succeeded', lastRunAt: today + 'T07:45:00.000Z', successCount: 97, failureCount: 3, updatedBy: actorUid },
    { id: 'WF-06', name: 'Pending Billing Reminders', description: 'Generates polite payment follow-up notifications for unpaid or overdue balances.', trigger: 'Weekly · Mondays 09:00', enabled: true, lastStatus: 'Idle', lastRunAt: offsetDateISO(-5) + 'T09:00:00.000Z', successCount: 61, failureCount: 1, updatedBy: actorUid },
    { id: 'WF-07', name: 'Document Human Review Escalation', description: 'Routes low-confidence AI document extractions to the Approval Center for staff review.', trigger: 'On Document Uploaded', enabled: true, lastStatus: 'Succeeded', lastRunAt: today + 'T10:12:00.000Z', successCount: 73, failureCount: 0, updatedBy: actorUid },
  ];

  const notifications: NotificationItem[] = [
    { id: 'NTF-7001', type: 'Approval', title: 'Appointment conflict review pending', message: 'Request AR-8001 asks to double-book Dr. Thomas Miller at 09:30 tomorrow.', severity: 'Warning', read: false, createdAt: today + 'T09:40:00.000Z', targetModule: 'agent' },
    { id: 'NTF-7002', type: 'Insurance', title: 'Expired policy flagged for Ethan Gallagher', message: 'Guardian Health policy GRD-0092341 expired on 2025-12-31 and requires renewal.', severity: 'Critical', read: false, createdAt: today + 'T08:55:00.000Z', targetModule: 'insurance' },
    { id: 'NTF-7003', type: 'Billing', title: '2 unpaid invoices awaiting settlement', message: 'Daniel Ramirez ($640) and Kenneth Takahashi ($620) have open balances.', severity: 'Warning', read: false, createdAt: today + 'T08:30:00.000Z', targetModule: 'billing' },
    { id: 'NTF-7004', type: 'Document', title: '3 documents awaiting human verification', message: 'AI extraction completed for insurance cards and intake forms; manual sign-off required.', severity: 'Info', read: true, createdAt: yesterday + 'T17:15:00.000Z', targetModule: 'documents' },
    { id: 'NTF-7005', type: 'Appointment', title: 'Today’s roster confirmed', message: '5 appointments scheduled across Cardiology, Orthopedics, Internal Medicine, Neurology, and Pediatrics.', severity: 'Info', read: true, createdAt: today + 'T07:30:00.000Z', targetModule: 'appointments' },
  ];

  const approvalRequests: ApprovalRequest[] = [
    {
      id: 'AR-8001',
      requestedAction: 'Override Appointment Conflict',
      module: 'appointments',
      entityId: 'APT-2006',
      submittedBy: 'MediAdmin Assistant',
      submittedByRole: 'AI Agent',
      date: today + 'T09:40:00.000Z',
      reason: 'Urgent follow-up requested for Dr. Thomas Miller during an existing booked slot.',
      aiExplanation: 'Dr. Thomas Miller already has APT-2006 confirmed at 09:00 tomorrow. Human administrator confirmation is required before adding an overlapping slot or shifting the schedule.',
      payloadSummary: 'Doctor: Dr. Thomas Miller | Date: ' + tomorrow + ' | Time: 09:00 | Patient: P1001',
      status: 'Pending',
    },
    {
      id: 'AR-8002',
      requestedAction: 'Verify Low-Confidence Insurance Scan',
      module: 'documents',
      entityId: 'DOC-6004',
      submittedBy: 'Intake Desk',
      submittedByRole: 'Receptionist',
      date: yesterday + 'T15:20:00.000Z',
      reason: 'AI document extraction confidence was 74% with an expired policy date.',
      aiExplanation: 'Optical text read expiration as 2025-12-31 for Guardian Health policy GRD-0092341. Confirm whether the patient has an updated renewal sheet before approving.',
      payloadSummary: 'Document: ethan_gallagher_expired_policy.jpg | Patient: P1005',
      status: 'Pending',
    },
    {
      id: 'AR-8003',
      requestedAction: 'Approve High-Value Billing Invoice',
      module: 'billing',
      entityId: 'BILL-4006',
      submittedBy: 'MediAdmin Assistant',
      submittedByRole: 'AI Agent',
      date: today + 'T08:10:00.000Z',
      reason: 'Invoice amount ($1,520) exceeds automated $1,000 review threshold.',
      aiExplanation: 'Drafted invoice INV-2026-1046 for Kenneth Takahashi (Pulmonary Clearance Workup). Please review insurance coverage portion ($900) prior to patient dispatch.',
      payloadSummary: 'Patient: P1007 | Gross: $1,520 | Balance: $620',
      status: 'Pending',
    },
    {
      id: 'AR-8004',
      requestedAction: 'Approve Incomplete Registration Override',
      module: 'patients',
      entityId: 'P1005',
      submittedBy: 'Front Desk Intake',
      submittedByRole: 'Receptionist',
      date: offsetDateISO(-3) + 'T11:05:00.000Z',
      reason: 'Patient requested active status prior to submitting updated insurance card.',
      aiExplanation: 'All personal contact fields are present, but insurance documentation remains rejected/expired. Admin sign-off granted for temporary consultation booking only.',
      payloadSummary: 'Patient: Ethan Gallagher (P1005)',
      status: 'Approved',
      decidedBy: 'System Administrator',
      decidedAt: offsetDateISO(-2) + 'T09:15:00.000Z',
      decisionNote: 'Approved for initial consult with deposit requirement.',
    },
  ];

  const auditLogs: AuditLog[] = [
    { id: 'AUD-9001', actorUid, actorName: 'MediAdmin Assistant', actorRole: 'AI Agent', action: 'FLAG_APPROVAL_REQUEST', module: 'appointments', targetId: 'AR-8001', details: 'Created conflict override review for Dr. Thomas Miller slot.', source: 'AI Agent', timestamp: today + 'T09:40:00.000Z' },
    { id: 'AUD-9002', actorUid, actorName: 'Workflow Engine', actorRole: 'System', action: 'RUN_WORKFLOW', module: 'workflows', targetId: 'WF-02', details: 'Dispatched appointment confirmation notices for 5 active bookings.', source: 'Workflow', timestamp: today + 'T09:02:00.000Z' },
    { id: 'AUD-9003', actorUid, actorName: 'Ananya Rao', actorRole: 'Administrator', action: 'REGISTER_PATIENT', module: 'patients', targetId: 'P1008', details: 'Registered Priyanka Sharma in Cardiology intake queue.', source: 'Staff UI', timestamp: today + 'T08:45:00.000Z' },
    { id: 'AUD-9004', actorUid, actorName: 'MediAdmin Assistant', actorRole: 'AI Agent', action: 'EXTRACT_DOCUMENT', module: 'documents', targetId: 'DOC-6005', details: 'Extracted invoice fields from kenneth_takahashi_inv1046.pdf (95% confidence).', source: 'AI Agent', timestamp: today + 'T08:20:00.000Z' },
    { id: 'AUD-9005', actorUid, actorName: 'David Park', actorRole: 'Billing Staff', action: 'RECORD_PAYMENT', module: 'billing', targetId: 'PAY-5002', details: 'Recorded $200 simulated bank transfer toward INV-2026-1042.', source: 'Staff UI', timestamp: offsetDateISO(-3) + 'T14:22:00.000Z' },
  ];

  const aiConversations: AIConversation[] = [
    { id: 'CONV-1001', userId: actorUid, userName: 'Ananya Rao', userRole: 'Administrator', summary: 'Checked today’s appointment roster & flagged conflict', messageCount: 4, toolsUsed: 'getAppointments, createApprovalRequest', updatedAt: today + 'T09:41:00.000Z' },
    { id: 'CONV-1002', userId: actorUid, userName: 'Ananya Rao', userRole: 'Administrator', summary: 'Reviewed pending insurance verifications and unpaid bills', messageCount: 6, toolsUsed: 'searchInsuranceRecords, getPendingTasks', updatedAt: yesterday + 'T16:10:00.000Z' },
  ];

  const demoStaff: UserProfile[] = [
    { uid: 'demo-admin-01', displayName: 'Ananya Rao', email: 'ananya.rao@northstar-med.example', role: 'Administrator', department: 'Hospital Operations', status: 'Active', avatarUrl: ASSETS.avatarAdmin, createdAt: offsetDateISO(-180), updatedAt: now },
    { uid: 'demo-recep-01', displayName: 'Maya Jenkins', email: 'maya.jenkins@northstar-med.example', role: 'Receptionist', department: 'Front Desk & Intake', status: 'Active', createdAt: offsetDateISO(-140), updatedAt: now },
    { uid: 'demo-doc-01', displayName: 'Dr. Thomas Miller', email: 't.miller@northstar-med.example', role: 'Doctor', department: 'Cardiology', status: 'Active', avatarUrl: ASSETS.avatarDoctor, createdAt: offsetDateISO(-240), updatedAt: now },
    { uid: 'demo-bill-01', displayName: 'David Park', email: 'david.park@northstar-med.example', role: 'Billing Staff', department: 'Revenue Cycle', status: 'Active', createdAt: offsetDateISO(-110), updatedAt: now },
    { uid: 'demo-ins-01', displayName: 'Fatima Al-Mansoor', email: 'fatima.a@northstar-med.example', role: 'Insurance Staff', department: 'Payer Verification', status: 'Active', createdAt: offsetDateISO(-95), updatedAt: now },
  ];

  const settings: SystemSetting = {
    id: 'facilityConfig',
    facilityName: 'Northstar Regional Medical Center',
    approvalBillThreshold: 1000,
    requireApprovalForConflicts: true,
    requireApprovalForCancellations: true,
    requireApprovalForDocVerify: true,
    seeded: true,
    updatedAt: now,
    updatedBy: actorUid,
  };

  return {
    departments,
    doctors,
    patients,
    appointments,
    insuranceRecords,
    bills,
    payments,
    documents,
    workflows,
    notifications,
    approvalRequests,
    auditLogs,
    aiConversations,
    demoStaff,
    settings,
  };
}
