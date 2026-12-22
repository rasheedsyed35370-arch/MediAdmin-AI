export type StaffRole =
  | 'Administrator'
  | 'Receptionist'
  | 'Doctor'
  | 'Billing Staff'
  | 'Insurance Staff';

export type ModuleKey =
  | 'overview'
  | 'patients'
  | 'appointments'
  | 'agent'
  | 'insurance'
  | 'billing'
  | 'documents'
  | 'workflows'
  | 'notifications'
  | 'analytics'
  | 'staff'
  | 'audit'
  | 'settings';

export type Gender = 'Female' | 'Male' | 'Non-Binary' | 'Prefer Not to Say';
export type RegistrationStatus = 'Active' | 'Pending Review' | 'Incomplete' | 'Inactive';
export type AppointmentType = 'Consultation' | 'Follow-Up' | 'Procedure' | 'Screening' | 'Telehealth';
export type AppointmentStatus =
  | 'Pending'
  | 'Scheduled'
  | 'Confirmed'
  | 'Completed'
  | 'Cancelled'
  | 'Rescheduled'
  | 'Rejected';
export type InsuranceStatus = 'Pending' | 'Under Review' | 'Verified' | 'Rejected';
export type BillStatus = 'Paid' | 'Unpaid' | 'Partially Paid' | 'Pending';
export type PaymentMethod = 'Card (Simulated)' | 'Bank Transfer (Simulated)' | 'Insurance Claim' | 'Cash Desk';
export type DocumentCategory = 'Insurance' | 'Registration' | 'Billing' | 'Consent' | 'Identity' | 'Other';
export type DocumentStatus = 'Pending Review' | 'Verified' | 'Needs Correction' | 'Rejected';
export type WorkflowStatus = 'Idle' | 'Succeeded' | 'Failed' | 'Paused';
export type NotificationType = 'Appointment' | 'Insurance' | 'Billing' | 'Document' | 'Workflow' | 'Approval' | 'System';
export type NotificationSeverity = 'Info' | 'Warning' | 'Critical';
export type ApprovalStatus = 'Pending' | 'Approved' | 'Rejected' | 'Needs Correction';
export type AuditSource = 'Staff UI' | 'AI Agent' | 'Workflow' | 'System';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  role: StaffRole;
  department: string;
  status: 'Active' | 'Suspended';
  avatarUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Department {
  id: string;
  name: string;
  description?: string;
  head: string;
  floor: string;
  extension?: string;
  status?: 'Active' | 'Inactive';
  createdAt?: string;
  updatedAt?: string;
}

export interface Doctor {
  id: string;
  name: string;
  departmentId?: string;
  department: string;
  specialty: string;
  qualification?: string;
  experienceYears?: number;
  phone?: string;
  consultationFee?: number;
  room?: string;
  email?: string;
  availableDays?: string[];
  workingHoursStart?: string;
  workingHoursEnd?: string;
  appointmentDuration?: number;
  availability?: string;
  isActive?: boolean;
  avatarUrl?: string;
  status: 'Available' | 'In Clinic' | 'On Leave' | 'Inactive';
  createdAt?: string;
  updatedAt?: string;
}

export interface Patient {
  id: string;
  fullName: string;
  dateOfBirth: string;
  gender: Gender;
  phone: string;
  email: string;
  address: string;
  emergencyContact: string;
  registrationDate: string;
  registrationStatus: RegistrationStatus;
  insuranceSummary?: string;
  createdBy: string;
  updatedAt: string;
}

export interface Appointment {
  id: string;
  patientId: string;
  patientName: string;
  departmentId?: string;
  department: string;
  doctorId?: string;
  doctorName: string;
  date: string;
  time: string;
  type: AppointmentType;
  reason: string;
  status: AppointmentStatus;
  notes?: string;
  createdBy: string;
  updatedAt: string;
}

export interface InsuranceRecord {
  id: string;
  patientId: string;
  patientName: string;
  provider: string;
  policyNumber: string;
  planType?: string;
  validFrom: string;
  validUntil: string;
  coverageLimit?: number;
  copay?: number;
  status: InsuranceStatus;
  pendingDocs?: string;
  reviewerNotes?: string;
  updatedBy: string;
  updatedAt: string;
}

export interface Bill {
  id: string;
  invoiceNumber: string;
  patientId: string;
  patientName: string;
  serviceName: string;
  department?: string;
  amount: number;
  insuranceCovered?: number;
  paidAmount: number;
  balance: number;
  issuedDate: string;
  dueDate: string;
  status: BillStatus;
  updatedBy: string;
  updatedAt: string;
}

export interface Payment {
  id: string;
  billId: string;
  invoiceNumber?: string;
  patientId: string;
  patientName: string;
  amount: number;
  method: PaymentMethod;
  reference: string;
  paidAt: string;
  recordedBy: string;
}

export interface AdminDocument {
  id: string;
  fileName: string;
  category: DocumentCategory;
  patientId?: string;
  patientName?: string;
  mimeType: string;
  sizeBytes: number;
  status: DocumentStatus;
  aiSummary?: string;
  aiExtractedFields?: string;
  aiConfidence?: number;
  uploadedBy: string;
  uploadedAt: string;
  reviewedBy?: string;
}

export interface Workflow {
  id: string;
  name: string;
  description?: string;
  trigger: string;
  enabled: boolean;
  lastStatus: WorkflowStatus;
  lastRunAt?: string;
  successCount: number;
  failureCount: number;
  updatedBy: string;
}

export interface NotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  severity: NotificationSeverity;
  read: boolean;
  createdAt: string;
  targetModule?: ModuleKey;
}

export interface ApprovalRequest {
  id: string;
  requestedAction: string;
  module: string;
  entityId?: string;
  submittedBy: string;
  submittedByRole?: string;
  date: string;
  reason: string;
  aiExplanation: string;
  payloadSummary?: string;
  status: ApprovalStatus;
  decidedBy?: string;
  decidedAt?: string;
  decisionNote?: string;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  action: string;
  module: string;
  targetId?: string;
  details: string;
  source: AuditSource;
  timestamp: string;
}

export interface AIConversation {
  id: string;
  userId: string;
  userName: string;
  userRole: string;
  summary: string;
  messageCount: number;
  toolsUsed?: string;
  updatedAt: string;
}

export interface SystemSetting {
  id: string;
  facilityName: string;
  approvalBillThreshold: number;
  requireApprovalForConflicts: boolean;
  requireApprovalForCancellations: boolean;
  requireApprovalForDocVerify: boolean;
  seeded?: boolean;
  updatedAt: string;
  updatedBy?: string;
}

export interface AgentAttachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  kind: 'image' | 'pdf' | 'text';
  previewUrl?: string;
  base64Data?: string;
  textContent?: string;
  progress: number;
  status: 'uploading' | 'ready' | 'error';
  error?: string;
}

export interface AgentMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  attachments?: Array<Pick<AgentAttachment, 'id' | 'name' | 'mimeType' | 'sizeBytes' | 'kind' | 'previewUrl' | 'textContent'>>;
  toolsCalled?: string[];
  actionsApplied?: string[];
  pendingApprovalCreated?: boolean;
  isError?: boolean;
}

export interface AgentPendingAction {
  type:
    | 'registerPatient'
    | 'updatePatient'
    | 'createAppointment'
    | 'rescheduleAppointment'
    | 'cancelAppointment'
    | 'createBill'
    | 'createApprovalRequest';
  payload: Record<string, unknown>;
}

export interface RolePermissions {
  role: StaffRole;
  description: string;
  modules: ModuleKey[];
  canManagePatients: boolean;
  canManageAppointments: boolean;
  canManageInsurance: boolean;
  canManageBilling: boolean;
  canReviewDocuments: boolean;
  canManageWorkflows: boolean;
  canDecideApprovals: boolean;
  canViewAudit: boolean;
  canManageStaff: boolean;
}

export const ROLE_PERMISSIONS: Record<StaffRole, RolePermissions> = {
  Administrator: {
    role: 'Administrator',
    description: 'Full administrative governance across all hospital modules, approvals, staff roles, and audit logs.',
    modules: [
      'overview', 'patients', 'appointments', 'agent', 'insurance', 'billing',
      'documents', 'workflows', 'notifications', 'analytics', 'staff', 'audit', 'settings',
    ],
    canManagePatients: true,
    canManageAppointments: true,
    canManageInsurance: true,
    canManageBilling: true,
    canReviewDocuments: true,
    canManageWorkflows: true,
    canDecideApprovals: true,
    canViewAudit: true,
    canManageStaff: true,
  },
  Receptionist: {
    role: 'Receptionist',
    description: 'Front-desk patient registration, appointment scheduling, check-ins, and intake document collection.',
    modules: ['overview', 'patients', 'appointments', 'agent', 'documents', 'notifications', 'settings'],
    canManagePatients: true,
    canManageAppointments: true,
    canManageInsurance: false,
    canManageBilling: false,
    canReviewDocuments: true,
    canManageWorkflows: false,
    canDecideApprovals: false,
    canViewAudit: false,
    canManageStaff: false,
  },
  Doctor: {
    role: 'Doctor',
    description: 'View assigned appointments, patient administrative summaries, and clinic schedules.',
    modules: ['overview', 'patients', 'appointments', 'agent', 'notifications', 'analytics'],
    canManagePatients: false,
    canManageAppointments: false,
    canManageInsurance: false,
    canManageBilling: false,
    canReviewDocuments: false,
    canManageWorkflows: false,
    canDecideApprovals: false,
    canViewAudit: false,
    canManageStaff: false,
  },
  'Billing Staff': {
    role: 'Billing Staff',
    description: 'Invoice generation, payment reconciliation, balance tracking, and financial reports.',
    modules: ['overview', 'patients', 'billing', 'documents', 'agent', 'notifications', 'analytics'],
    canManagePatients: false,
    canManageAppointments: false,
    canManageInsurance: false,
    canManageBilling: true,
    canReviewDocuments: true,
    canManageWorkflows: false,
    canDecideApprovals: false,
    canViewAudit: false,
    canManageStaff: false,
  },
  'Insurance Staff': {
    role: 'Insurance Staff',
    description: 'Policy verification, pre-authorization documentation tracking, and payer inquiries.',
    modules: ['overview', 'patients', 'insurance', 'documents', 'agent', 'notifications', 'analytics'],
    canManagePatients: false,
    canManageAppointments: false,
    canManageInsurance: true,
    canManageBilling: false,
    canReviewDocuments: true,
    canManageWorkflows: false,
    canDecideApprovals: false,
    canViewAudit: false,
    canManageStaff: false,
  },
};

export const BOOTSTRAPPED_ADMIN_EMAIL = 'rasheedsyed35370@gmail.com';
export const APPOINTMENT_SLOTS = [
  '08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
  '13:00', '13:30', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30',
];

export const ASSETS = {
  heroLobby: '/src/assets/images/mediadmin_hero_lobby_1797831230568.jpg',
  avatarAdmin: '/src/assets/images/avatar_admin_1797831231305.jpg',
  avatarDoctor: '/src/assets/images/avatar_doctor_1797831230744.jpg',
  avatarAI: '/src/assets/images/avatar_ai_assistant_1797831231280.jpg',
};
