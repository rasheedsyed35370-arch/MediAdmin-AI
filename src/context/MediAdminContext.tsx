import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testFirestoreConnection,
} from '../lib/firebase';
import { buildSeedData, todayISO } from '../data/seedData';
import { getMissingStandardDepartments } from '../data/standardDepartments';
import { generateId, safeText } from '../lib/utils';
import {
  ASSETS,
  BOOTSTRAPPED_ADMIN_EMAIL,
  ROLE_PERMISSIONS,
  type AdminDocument,
  type AIConversation,
  type AgentPendingAction,
  type Appointment,
  type ApprovalRequest,
  type AuditLog,
  type AuditSource,
  type Bill,
  type Department,
  type Doctor,
  type InsuranceRecord,
  type ModuleKey,
  type NotificationItem,
  type Patient,
  type Payment,
  type PaymentMethod,
  type StaffRole,
  type SystemSetting,
  type UserProfile,
  type Workflow,
} from '../types';

export type WorkspaceMode = 'unauthenticated' | 'firebase' | 'demo';

export interface ToastMessage {
  id: string;
  tone: 'success' | 'error' | 'info';
  text: string;
}

export type StaffSubTab = 'staff' | 'roles' | 'doctors';

interface MediAdminContextValue {
  mode: WorkspaceMode;
  authReady: boolean;
  loadingData: boolean;
  dataError: string | null;
  clearDataError: () => void;
  firebaseUser: FirebaseUser | null;
  currentUser: UserProfile | null;
  activeRole: StaffRole;
  setPreviewRole: (role: StaffRole) => void;
  activeModule: ModuleKey;
  setActiveModule: (mod: ModuleKey) => void;
  staffSubTab: StaffSubTab;
  setStaffSubTab: (tab: StaffSubTab) => void;
  pendingOpenAddDepartment: boolean;
  clearPendingOpenAddDepartment: () => void;
  navigateToDoctorsAndDepts: (openAddDept?: boolean) => void;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;
  selectedPatientId: string | null;
  setSelectedPatientId: (id: string | null) => void;
  aiTasksCount: number;
  incrementAiTasks: () => void;
  toasts: ToastMessage[];
  notify: (text: string, tone?: 'success' | 'error' | 'info') => void;
  dismissToast: (id: string) => void;

  // Auth actions
  signInWithGoogle: () => Promise<void>;
  enterDemoMode: () => void;
  signOutUser: () => Promise<void>;
  loadSampleDataToFirestore: () => Promise<void>;
  resetDemoSandbox: () => void;

  // Domain collections
  patients: Patient[];
  appointments: Appointment[];
  doctors: Doctor[];
  departments: Department[];
  insuranceRecords: InsuranceRecord[];
  bills: Bill[];
  payments: Payment[];
  documents: AdminDocument[];
  workflows: Workflow[];
  notifications: NotificationItem[];
  approvalRequests: ApprovalRequest[];
  auditLogs: AuditLog[];
  aiConversations: AIConversation[];
  staffList: UserProfile[];
  settings: SystemSetting;

  loadingDirectory: boolean;
  directoryError: string | null;
  refreshDirectory: () => Promise<void>;

  // CRUD actions
  syncStandardDepartments: () => Promise<{ added: number; total: number }>;
  addDepartment: (input: Omit<Department, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => Promise<Department>;
  updateDepartment: (id: string, patch: Partial<Department>) => Promise<void>;
  deleteDepartment: (id: string) => Promise<void>;

  addDoctor: (input: Omit<Doctor, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => Promise<Doctor>;
  updateDoctor: (id: string, patch: Partial<Doctor>) => Promise<void>;
  deleteDoctor: (id: string) => Promise<void>;

  addPatient: (input: Omit<Patient, 'id' | 'createdBy' | 'updatedAt' | 'registrationDate'> & { id?: string; registrationDate?: string }, source?: AuditSource) => Promise<Patient>;
  updatePatient: (id: string, patch: Partial<Patient>, source?: AuditSource) => Promise<void>;
  deletePatient: (id: string) => Promise<void>;

  addAppointment: (input: Omit<Appointment, 'id' | 'createdBy' | 'updatedAt'> & { id?: string }, source?: AuditSource) => Promise<Appointment>;
  updateAppointment: (id: string, patch: Partial<Appointment>, source?: AuditSource) => Promise<void>;
  deleteAppointment: (id: string) => Promise<void>;

  addInsurance: (input: Omit<InsuranceRecord, 'id' | 'updatedBy' | 'updatedAt'>) => Promise<InsuranceRecord>;
  updateInsurance: (id: string, patch: Partial<InsuranceRecord>) => Promise<void>;
  deleteInsurance: (id: string) => Promise<void>;

  addBill: (input: Omit<Bill, 'id' | 'invoiceNumber' | 'updatedBy' | 'updatedAt'>, source?: AuditSource) => Promise<Bill>;
  updateBill: (id: string, patch: Partial<Bill>) => Promise<void>;
  recordPayment: (billId: string, amount: number, method: PaymentMethod) => Promise<void>;

  addDocument: (input: Omit<AdminDocument, 'id' | 'uploadedBy' | 'uploadedAt'>) => Promise<AdminDocument>;
  updateDocument: (id: string, patch: Partial<AdminDocument>) => Promise<void>;
  deleteDocument: (id: string) => Promise<void>;

  toggleWorkflow: (id: string) => Promise<void>;
  runWorkflowNow: (id: string) => Promise<void>;

  markNotificationRead: (id: string, read: boolean) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;

  createApprovalRequest: (
    input: Omit<ApprovalRequest, 'id' | 'date' | 'status' | 'submittedBy' | 'submittedByRole'>,
    source?: AuditSource
  ) => Promise<ApprovalRequest>;
  decideApprovalRequest: (id: string, status: ApprovalRequest['status'], decisionNote: string) => Promise<void>;

  updateStaffMemberRole: (uid: string, role: StaffRole, status: UserProfile['status']) => Promise<void>;
  saveSettings: (patch: Partial<SystemSetting>) => Promise<void>;
  logAIConversationSummary: (summary: string, messageCount: number, toolsUsed: string[]) => Promise<void>;
  applyAgentActions: (actions: AgentPendingAction[]) => Promise<string[]>;
}

const DEMO_STORAGE_KEY = 'mediadmin_ai_demo_sandbox_v1';

const MediAdminContext = createContext<MediAdminContextValue | null>(null);

export function useMediAdmin() {
  const ctx = useContext(MediAdminContext);
  if (!ctx) throw new Error('useMediAdmin must be used inside MediAdminProvider');
  return ctx;
}

export function MediAdminProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<WorkspaceMode>('unauthenticated');
  const [authReady, setAuthReady] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [loadingDirectory, setLoadingDirectory] = useState(false);
  const [directoryError, setDirectoryError] = useState<string | null>(null);
  const [dataError, setDataError] = useState<string | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [previewRole, setPreviewRoleState] = useState<StaffRole>('Administrator');
  const [activeModule, setActiveModule] = useState<ModuleKey>('overview');
  const [staffSubTab, setStaffSubTab] = useState<StaffSubTab>('staff');
  const [pendingOpenAddDepartment, setPendingOpenAddDepartment] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [aiTasksCount, setAiTasksCount] = useState(18);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const emptySeed = useMemo(() => buildSeedData('demo-admin-01'), []);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [insuranceRecords, setInsuranceRecords] = useState<InsuranceRecord[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [documents, setDocuments] = useState<AdminDocument[]>([]);
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [approvalRequests, setApprovalRequests] = useState<ApprovalRequest[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [aiConversations, setAiConversations] = useState<AIConversation[]>([]);
  const [staffList, setStaffList] = useState<UserProfile[]>([]);
  const [settings, setSettings] = useState<SystemSetting>(emptySeed.settings);

  const activeRole: StaffRole =
    mode === 'demo'
      ? previewRole
      : currentUser?.role === 'Administrator'
      ? previewRole
      : currentUser?.role || 'Receptionist';

  const notify = useCallback((text: string, tone: 'success' | 'error' | 'info' = 'success') => {
    const id = generateId('TST');
    setToasts((prev) => [...prev.slice(-3), { id, tone, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const clearDataError = useCallback(() => setDataError(null), []);

  const incrementAiTasks = useCallback(() => {
    setAiTasksCount((c) => c + 1);
  }, []);

  const clearPendingOpenAddDepartment = useCallback(() => {
    setPendingOpenAddDepartment(false);
  }, []);

  const navigateToDoctorsAndDepts = useCallback((openAddDept = false) => {
    setStaffSubTab('doctors');
    setPendingOpenAddDepartment(openAddDept);
    setActiveModule('staff');
  }, []);

  const formatDatabaseError = useCallback((err: unknown, fallback: string): string => {
    const raw = err instanceof Error ? err.message : String(err || fallback);
    let parsedError = raw;
    try {
      const json = JSON.parse(raw);
      if (json && typeof json.error === 'string') parsedError = json.error;
    } catch {
      // plain string error
    }
    if (parsedError.includes('Quota exceeded')) {
      return 'Firestore daily free-tier quota exceeded. It resets at midnight Pacific.';
    }
    if (parsedError.includes('Missing or insufficient permissions')) {
      return 'Database permission denied. Ensure you are signed in with a verified Administrator account for this action.';
    }
    return parsedError || fallback;
  }, []);

  // Persist demo snapshot to localStorage when in demo mode
  const saveDemoToStorage = useCallback(
    (snapshot: Record<string, unknown>) => {
      try {
        localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(snapshot));
      } catch {
        // Ignore quota errors in restricted iframe storage
      }
    },
    []
  );

  const hydrateDemoState = useCallback((fresh = false) => {
    let loaded = false;
    if (!fresh) {
      try {
        const raw = localStorage.getItem(DEMO_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          setPatients(parsed.patients ?? []);
          setAppointments(parsed.appointments ?? []);
          setDoctors(parsed.doctors ?? []);
          const storedDepts: Department[] = Array.isArray(parsed.departments) ? parsed.departments : [];
          let nextDepts = storedDepts;
          let upgradedDemo = false;
          if (!parsed.standardDeptsSyncedV1) {
            const missing = getMissingStandardDepartments(storedDepts);
            if (missing.length > 0) {
              nextDepts = [...storedDepts, ...missing];
              upgradedDemo = true;
            }
            parsed.standardDeptsSyncedV1 = true;
          }
          setDepartments(nextDepts);
          if (upgradedDemo || parsed.standardDeptsSyncedV1) {
            saveDemoToStorage({
              ...parsed,
              departments: nextDepts,
              standardDeptsSyncedV1: true,
            });
          }
          setInsuranceRecords(parsed.insuranceRecords ?? []);
          setBills(parsed.bills ?? []);
          setPayments(parsed.payments ?? []);
          setDocuments(parsed.documents ?? []);
          setWorkflows(parsed.workflows ?? []);
          setNotifications(parsed.notifications ?? []);
          setApprovalRequests(parsed.approvalRequests ?? []);
          setAuditLogs(parsed.auditLogs ?? []);
          setAiConversations(parsed.aiConversations ?? []);
          setStaffList(parsed.staffList ?? []);
          setSettings(parsed.settings ?? buildSeedData().settings);
          setAiTasksCount(parsed.aiTasksCount ?? 18);
          loaded = true;
        }
      } catch {
        loaded = false;
      }
    }
    if (!loaded) {
      const seed = buildSeedData('demo-admin-01');
      setPatients(seed.patients);
      setAppointments(seed.appointments);
      setDoctors(seed.doctors);
      setDepartments(seed.departments);
      setInsuranceRecords(seed.insuranceRecords);
      setBills(seed.bills);
      setPayments(seed.payments);
      setDocuments(seed.documents);
      setWorkflows(seed.workflows);
      setNotifications(seed.notifications);
      setApprovalRequests(seed.approvalRequests);
      setAuditLogs(seed.auditLogs);
      setAiConversations(seed.aiConversations);
      setStaffList(seed.demoStaff);
      setSettings(seed.settings);
      setAiTasksCount(18);
      saveDemoToStorage({
        ...seed,
        staffList: seed.demoStaff,
        aiTasksCount: 18,
      });
    }
  }, [saveDemoToStorage]);

  useEffect(() => {
    if (mode !== 'demo') return;
    const timer = window.setTimeout(() => {
      saveDemoToStorage({
        patients,
        appointments,
        doctors,
        departments,
        insuranceRecords,
        bills,
        payments,
        documents,
        workflows,
        notifications,
        approvalRequests,
        auditLogs,
        aiConversations,
        staffList,
        settings,
        aiTasksCount,
      });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [
    mode,
    patients,
    appointments,
    doctors,
    departments,
    insuranceRecords,
    bills,
    payments,
    documents,
    workflows,
    notifications,
    approvalRequests,
    auditLogs,
    aiConversations,
    staffList,
    settings,
    aiTasksCount,
    saveDemoToStorage,
  ]);

  // One-time Firestore collection load gated by auth readiness & RBAC
  const fetchFirestoreWorkspace = useCallback(async (profile: UserProfile) => {
    setLoadingData(true);
    setDataError(null);
    setDirectoryError(null);
    const isAdmin = profile.role === 'Administrator';
    const perms = ROLE_PERMISSIONS[profile.role];
    const dirErrors: string[] = [];

    const safeList = async <T extends object>(
      colName: string,
      maxItems = 100,
      trackDirectoryError = false
    ): Promise<T[]> => {
      try {
        const snap = await getDocs(collection(db, colName));
        return snap.docs.slice(0, maxItems).map((d) => {
          const data = d.data() as Record<string, unknown>;
          if (colName !== 'users') {
            const rawId = typeof data.id === 'string' && data.id.trim() ? data.id.trim() : d.id;
            return { ...data, id: rawId } as T;
          }
          return data as T;
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('Quota exceeded')) {
          const quotaMsg = 'Firestore daily free-tier quota exceeded. It resets at midnight Pacific.';
          setDataError(quotaMsg);
          if (trackDirectoryError) dirErrors.push(quotaMsg);
          return [];
        }
        if (msg.includes('Missing or insufficient permissions')) {
          if (trackDirectoryError) {
            dirErrors.push(`Permission denied reading "${colName}". Check your staff account status and role.`);
          }
          return [];
        }
        if (trackDirectoryError) {
          dirErrors.push(formatDatabaseError(err, `Unable to read "${colName}" from Firestore.`));
          return [];
        }
        handleFirestoreError(err, OperationType.LIST, colName);
      }
    };

    try {
      const [p, a, docList, deptList, ins, wf, ntf, ar] = await Promise.all([
        safeList<Patient>('patients', 150),
        safeList<Appointment>('appointments', 200, true),
        safeList<Doctor>('doctors', 120, true),
        safeList<Department>('departments', 60, true),
        safeList<InsuranceRecord>('insuranceRecords', 150),
        safeList<Workflow>('workflows', 40),
        safeList<NotificationItem>('notifications', 80),
        safeList<ApprovalRequest>('approvalRequests', 80),
      ]);

      // Auto-populate the 24 real standard medical departments into Firestore on a brand-new empty workspace
      let finalDepartments = deptList;
      if (isAdmin && dirErrors.length === 0 && deptList.length === 0) {
        const missing = getMissingStandardDepartments(deptList);
        if (missing.length > 0) {
          try {
            const batch = writeBatch(db);
            missing.forEach((d) => batch.set(doc(db, 'departments', d.id), d));
            await batch.commit();
            finalDepartments = missing;
          } catch (err) {
            dirErrors.push(formatDatabaseError(err, 'Unable to initialize standard departments in Firestore.'));
          }
        }
      }

      if (dirErrors.length > 0) {
        setDirectoryError(Array.from(new Set(dirErrors)).join(' '));
      }

      setPatients(p);
      setAppointments(a);
      setDoctors(docList);
      setDepartments(finalDepartments);
      setInsuranceRecords(ins);
      setWorkflows(wf);
      setNotifications(ntf);
      setApprovalRequests(ar);

      if (isAdmin || perms.canManageBilling || profile.role === 'Receptionist' || profile.role === 'Insurance Staff') {
        setBills(await safeList<Bill>('bills', 150));
      } else {
        setBills([]);
      }

      if (isAdmin || perms.canManageBilling) {
        setPayments(await safeList<Payment>('payments', 150));
      } else {
        setPayments([]);
      }

      setDocuments(await safeList<AdminDocument>('documents', 120));

      if (isAdmin) {
        setAuditLogs(await safeList<AuditLog>('auditLogs', 200));
        setStaffList(await safeList<UserProfile>('users', 80));
        setAiConversations(await safeList<AIConversation>('aiConversations', 60));
      } else {
        setAuditLogs([]);
        setStaffList([profile]);
        setAiConversations([]);
      }

      const settingSnap = await getDoc(doc(db, 'settings', 'facilityConfig')).catch(() => null);
      if (settingSnap && settingSnap.exists()) {
        setSettings(settingSnap.data() as SystemSetting);
      }
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Unable to load workspace data from Firestore.');
    } finally {
      setLoadingData(false);
    }
  }, [formatDatabaseError]);

  // Ensure authenticated Firebase user has a profile document (and bootstrapped admin marker)
  const ensureUserProfile = useCallback(async (fbUser: FirebaseUser): Promise<UserProfile> => {
    const isBootstrapped = fbUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() && fbUser.emailVerified;
    const userRef = doc(db, 'users', fbUser.uid);
    const now = new Date().toISOString();

    if (isBootstrapped) {
      const adminRef = doc(db, 'admins', fbUser.uid);
      const adminSnap = await getDoc(adminRef).catch(() => null);
      if (!adminSnap || !adminSnap.exists()) {
        try {
          await setDoc(adminRef, {
            uid: fbUser.uid,
            email: safeText(fbUser.email, 180),
            grantedAt: now,
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `admins/${fbUser.uid}`);
        }
      }
    }

    const existingSnap = await getDoc(userRef).catch(() => null);
    if (existingSnap && existingSnap.exists()) {
      const existingProfile = existingSnap.data() as UserProfile;
      return existingProfile;
    }

    const newProfile: UserProfile = {
      uid: fbUser.uid,
      displayName: safeText(fbUser.displayName || fbUser.email?.split('@')[0] || 'Hospital Staff', 120),
      email: safeText(fbUser.email || 'staff@example.com', 180),
      role: isBootstrapped ? 'Administrator' : 'Receptionist',
      department: isBootstrapped ? 'Hospital Operations' : 'Front Desk & Intake',
      status: 'Active',
      avatarUrl: safeText(fbUser.photoURL || ASSETS.avatarAdmin, 400),
      createdAt: now,
      updatedAt: now,
    };

    try {
      await setDoc(userRef, newProfile);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${fbUser.uid}`);
    }
    return newProfile;
  }, []);

  useEffect(() => {
    testFirestoreConnection().catch(() => undefined);
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (fbUser && fbUser.emailVerified) {
        try {
          const profile = await ensureUserProfile(fbUser);
          setCurrentUser(profile);
          setPreviewRoleState(profile.role);
          setMode('firebase');
          await fetchFirestoreWorkspace(profile);
        } catch (err) {
          setDataError(err instanceof Error ? err.message : 'Unable to initialize your account profile.');
          setMode('unauthenticated');
        }
      } else {
        setCurrentUser(null);
        setMode((prev) => (prev === 'demo' ? 'demo' : 'unauthenticated'));
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [ensureUserProfile, fetchFirestoreWorkspace]);

  const setPreviewRole = useCallback((role: StaffRole) => {
    setPreviewRoleState(role);
    const allowed = ROLE_PERMISSIONS[role].modules;
    setActiveModule((curr) => (allowed.includes(curr) ? curr : 'overview'));
    notify(`Viewing workspace with ${role} permissions.`, 'info');
  }, [notify]);

  const signInWithGoogle = useCallback(async () => {
    setDataError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      notify('Signed in with Google successfully.');
    } catch (err: any) {
      const msg = err?.code === 'auth/popup-blocked'
        ? 'Sign-in popup was blocked by the browser. Allow popups or use the Interactive Demo Sandbox.'
        : err?.message || 'Google sign-in failed.';
      setDataError(msg);
      notify(msg, 'error');
    }
  }, [notify]);

  const enterDemoMode = useCallback(() => {
    hydrateDemoState(false);
    const seed = buildSeedData('demo-admin-01');
    setCurrentUser(seed.demoStaff[0]);
    setPreviewRoleState('Administrator');
    setActiveModule('overview');
    setMode('demo');
    setDataError(null);
    notify('Entered interactive Demo Sandbox (synthetic local data).', 'info');
  }, [hydrateDemoState, notify]);

  const signOutUser = useCallback(async () => {
    if (mode === 'firebase') {
      await firebaseSignOut(auth);
    }
    setCurrentUser(null);
    setMode('unauthenticated');
    setActiveModule('overview');
    setSelectedPatientId(null);
  }, [mode]);

  const resetDemoSandbox = useCallback(() => {
    localStorage.removeItem(DEMO_STORAGE_KEY);
    hydrateDemoState(true);
    notify('Demo Sandbox reset to initial synthetic dataset.');
  }, [hydrateDemoState, notify]);

  // Explicit user-triggered sample data seeding (guarded once by sentinel doc)
  const loadSampleDataToFirestore = useCallback(async () => {
    if (mode !== 'firebase' || !currentUser) return;
    if (currentUser.role !== 'Administrator') {
      notify('Only Administrators can seed sample hospital records.', 'error');
      return;
    }
    setLoadingData(true);
    try {
      const seed = buildSeedData(currentUser.uid);
      const batch = writeBatch(db);
      seed.departments.forEach((d) => batch.set(doc(db, 'departments', d.id), d));
      seed.doctors.forEach((d) => batch.set(doc(db, 'doctors', d.id), d));
      seed.patients.forEach((p) => batch.set(doc(db, 'patients', p.id), p));
      seed.appointments.forEach((a) => batch.set(doc(db, 'appointments', a.id), a));
      seed.insuranceRecords.forEach((i) => batch.set(doc(db, 'insuranceRecords', i.id), i));
      seed.bills.forEach((b) => batch.set(doc(db, 'bills', b.id), b));
      seed.payments.forEach((p) => batch.set(doc(db, 'payments', p.id), p));
      seed.documents.forEach((d) => batch.set(doc(db, 'documents', d.id), d));
      seed.workflows.forEach((w) => batch.set(doc(db, 'workflows', w.id), w));
      seed.notifications.forEach((n) => batch.set(doc(db, 'notifications', n.id), n));
      seed.approvalRequests.forEach((r) => batch.set(doc(db, 'approvalRequests', r.id), r));
      seed.auditLogs.forEach((l) => batch.set(doc(db, 'auditLogs', l.id), l));
      batch.set(doc(db, 'settings', 'facilityConfig'), { ...seed.settings, seeded: true, updatedBy: currentUser.uid });
      await batch.commit();
      await fetchFirestoreWorkspace(currentUser);
      notify('Sample hospital dataset loaded into Firestore.');
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Unable to seed Firestore records.');
      notify('Failed to seed sample data. Check permissions or quota.', 'error');
    } finally {
      setLoadingData(false);
    }
  }, [mode, currentUser, fetchFirestoreWorkspace, notify]);

  // Helper: write audit log entry
  const appendAudit = useCallback(
    async (action: string, module: string, targetId: string, details: string, source: AuditSource = 'Staff UI') => {
      const entry: AuditLog = {
        id: generateId('AUD'),
        actorUid: currentUser?.uid || 'demo-admin-01',
        actorName: source === 'AI Agent' ? 'MediAdmin Assistant' : source === 'Workflow' ? 'Workflow Engine' : currentUser?.displayName || 'Staff User',
        actorRole: source === 'AI Agent' ? 'AI Agent' : source === 'Workflow' ? 'System' : activeRole,
        action: safeText(action, 100),
        module: safeText(module, 40),
        targetId: safeText(targetId, 80),
        details: safeText(details, 400),
        source,
        timestamp: new Date().toISOString(),
      };
      setAuditLogs((prev) => [entry, ...prev].slice(0, 250));
      if (mode === 'firebase') {
        try {
          await setDoc(doc(db, 'auditLogs', entry.id), entry);
        } catch {
          // Do not block primary UI workflow on secondary audit append errors
        }
      }
    },
    [currentUser, activeRole, mode]
  );

  // Helper: add notification
  const pushNotification = useCallback(
    async (
      type: NotificationItem['type'],
      title: string,
      message: string,
      severity: NotificationItem['severity'] = 'Info',
      targetModule?: ModuleKey
    ) => {
      const item: NotificationItem = {
        id: generateId('NTF'),
        type,
        title: safeText(title, 140),
        message: safeText(message, 360),
        severity,
        read: false,
        createdAt: new Date().toISOString(),
        targetModule,
      };
      setNotifications((prev) => [item, ...prev].slice(0, 100));
      if (mode === 'firebase') {
        try {
          await setDoc(doc(db, 'notifications', item.id), item);
        } catch {
          // Non-fatal
        }
      }
    },
    [mode]
  );

  // Synchronously persist directory mutations in demo mode so immediate refreshes never see stale localStorage
  const syncDemoDirectoryStorage = useCallback(
    (patch: { departments?: Department[]; doctors?: Doctor[]; appointments?: Appointment[] }) => {
      if (mode !== 'demo') return;
      try {
        const raw = localStorage.getItem(DEMO_STORAGE_KEY);
        const existing = raw ? JSON.parse(raw) : {};
        saveDemoToStorage({
          ...existing,
          departments: patch.departments ?? existing.departments ?? departments,
          doctors: patch.doctors ?? existing.doctors ?? doctors,
          appointments: patch.appointments ?? existing.appointments ?? appointments,
        });
      } catch {
        // Ignore storage parse/quota errors
      }
    },
    [mode, saveDemoToStorage, departments, doctors, appointments]
  );

  // -------- LIVE DIRECTORY REFRESH (Departments, Doctors, Appointments) --------
  const refreshDirectory = useCallback(async () => {
    setLoadingDirectory(true);
    setDirectoryError(null);
    if (mode === 'demo') {
      try {
        const raw = localStorage.getItem(DEMO_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed.departments)) setDepartments(parsed.departments);
          if (Array.isArray(parsed.doctors)) setDoctors(parsed.doctors);
          if (Array.isArray(parsed.appointments)) setAppointments(parsed.appointments);
        }
      } catch {
        setDirectoryError('Unable to refresh directory records from local storage.');
      } finally {
        setLoadingDirectory(false);
      }
      return;
    }
    if (mode !== 'firebase') {
      setLoadingDirectory(false);
      return;
    }
    try {
      const [deptSnap, docSnap, aptSnap] = await Promise.all([
        getDocs(collection(db, 'departments')),
        getDocs(collection(db, 'doctors')),
        getDocs(collection(db, 'appointments')),
      ]);
      setDepartments(
        deptSnap.docs.slice(0, 60).map((d) => {
          const data = d.data() as Department;
          return { ...data, id: data.id && String(data.id).trim() ? String(data.id).trim() : d.id };
        })
      );
      setDoctors(
        docSnap.docs.slice(0, 120).map((d) => {
          const data = d.data() as Doctor;
          return { ...data, id: data.id && String(data.id).trim() ? String(data.id).trim() : d.id };
        })
      );
      setAppointments(
        aptSnap.docs.slice(0, 250).map((d) => {
          const data = d.data() as Appointment;
          return { ...data, id: data.id && String(data.id).trim() ? String(data.id).trim() : d.id };
        })
      );
    } catch (err) {
      setDirectoryError(formatDatabaseError(err, 'Unable to load departments and doctors from database.'));
    } finally {
      setLoadingDirectory(false);
    }
  }, [mode, formatDatabaseError]);

  const sanitizeDocId = (raw: string, fallbackPrefix: string): string => {
    const cleaned = raw
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64);
    return cleaned || generateId(fallbackPrefix);
  };

  const buildCleanDepartmentRecord = (data: Department): Department => {
    const record: Department = {
      id: safeText(data.id, 64),
      name: safeText(data.name, 80),
      description: safeText(data.description || '', 300),
      head: safeText(data.head || 'Department Lead', 120),
      floor: safeText(data.floor || 'Main Wing', 40),
      extension: safeText(data.extension || '', 30),
      status: String(data.status ?? 'Active').trim().toLowerCase() === 'inactive' ? 'Inactive' : 'Active',
      updatedAt: safeText(data.updatedAt || new Date().toISOString(), 64),
    };
    if (data.createdAt) record.createdAt = safeText(data.createdAt, 64);
    return record;
  };

  const buildCleanDoctorRecord = (data: Doctor): Doctor => {
    const allowedDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const cleanDays = Array.isArray(data.availableDays)
      ? data.availableDays.filter((day) => allowedDays.includes(day)).slice(0, 7)
      : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
    const record: Doctor = {
      id: safeText(data.id, 64),
      name: safeText(data.name, 120),
      departmentId: safeText(data.departmentId || '', 64),
      department: safeText(data.department, 80),
      specialty: safeText(data.specialty, 100),
      qualification: safeText(data.qualification || '', 120),
      experienceYears: Math.max(0, Math.min(80, Number(data.experienceYears || 0))),
      phone: safeText(data.phone || '', 40),
      consultationFee: Math.max(0, Math.min(100000, Number(data.consultationFee || 0))),
      room: safeText(data.room || '', 40),
      email: safeText(data.email || '', 180),
      availableDays: cleanDays,
      workingHoursStart: safeText(data.workingHoursStart || '09:00', 10),
      workingHoursEnd: safeText(data.workingHoursEnd || '17:00', 10),
      appointmentDuration: Math.max(10, Math.min(120, Math.round(Number(data.appointmentDuration || 30)))),
      availability: safeText(data.availability || '', 120),
      isActive: Boolean(data.isActive),
      status: data.status,
      updatedAt: safeText(data.updatedAt || new Date().toISOString(), 64),
    };
    const rawAvatar = typeof data.avatarUrl === 'string' ? data.avatarUrl.trim() : '';
    if (
      rawAvatar &&
      rawAvatar.length <= 40000 &&
      (/^(https?:\/\/|\/)/.test(rawAvatar) || /^data:image\/(png|jpeg|jpg|webp);base64,/i.test(rawAvatar))
    ) {
      record.avatarUrl = rawAvatar;
    }
    if (data.createdAt) record.createdAt = safeText(data.createdAt, 64);
    return record;
  };

  // -------- SYNC 24 STANDARD MEDICAL DEPARTMENTS (Idempotent, No Duplicates) --------
  const syncStandardDepartments = useCallback(async (): Promise<{ added: number; total: number }> => {
    const now = new Date().toISOString();
    let currentDepts = departments;

    if (mode === 'firebase') {
      try {
        const snap = await getDocs(collection(db, 'departments'));
        currentDepts = snap.docs.map((d) => {
          const data = d.data() as Department;
          return { ...data, id: data.id && String(data.id).trim() ? String(data.id).trim() : d.id };
        });
      } catch (err) {
        throw new Error(formatDatabaseError(err, 'Unable to check existing departments in Firestore.'));
      }
      const missing = getMissingStandardDepartments(currentDepts, now);
      if (missing.length > 0) {
        try {
          const batch = writeBatch(db);
          missing.forEach((d) => batch.set(doc(db, 'departments', d.id), d));
          await batch.commit();
        } catch (err) {
          try {
            handleFirestoreError(err, OperationType.WRITE, 'departments');
          } catch (wrapped) {
            throw new Error(formatDatabaseError(wrapped, 'Failed to sync standard departments to Firestore.'));
          }
        }
        await refreshDirectory();
        await appendAudit('SYNC_STANDARD_DEPARTMENTS', 'staff', 'departments', `Synced ${missing.length} standard medical departments.`);
      }
      return { added: missing.length, total: currentDepts.length + missing.length };
    }

    const missing = getMissingStandardDepartments(currentDepts, now);
    const nextDepts = missing.length > 0 ? [...currentDepts, ...missing] : currentDepts;
    if (missing.length > 0) {
      setDepartments(nextDepts);
      syncDemoDirectoryStorage({ departments: nextDepts });
      await appendAudit('SYNC_STANDARD_DEPARTMENTS', 'staff', 'departments', `Synced ${missing.length} standard medical departments.`);
    }
    return { added: missing.length, total: nextDepts.length };
  }, [departments, mode, appendAudit, refreshDirectory, syncDemoDirectoryStorage, formatDatabaseError]);

  // -------- DEPARTMENTS --------
  const addDepartment: MediAdminContextValue['addDepartment'] = useCallback(async (input) => {
    const trimmedName = (input.name || '').trim();
    if (trimmedName.length < 2) {
      throw new Error('Department name must be at least 2 characters.');
    }
    const customIdRaw = (input.id || '').trim();
    let id: string;
    if (customIdRaw) {
      if (!/^[a-zA-Z0-9_\-\s]+$/.test(customIdRaw)) {
        throw new Error('Department ID may only contain letters, numbers, hyphens, and underscores.');
      }
      id = sanitizeDocId(customIdRaw, 'DEPT');
      if (departments.some((d) => d.id.toLowerCase() === id.toLowerCase())) {
        throw new Error(`Department ID "${id}" already exists. Choose a unique ID or leave blank to auto-generate.`);
      }
    } else {
      const slug = trimmedName.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase() || 'GEN';
      id = sanitizeDocId(`DEPT-${slug}`, 'DEPT');
      if (departments.some((d) => d.id.toLowerCase() === id.toLowerCase())) {
        id = sanitizeDocId(`${id}-${Math.floor(10 + Math.random() * 89)}`, 'DEPT');
      }
    }
    const duplicateName = departments.find(
      (d) => d.name.trim().toLowerCase() === trimmedName.toLowerCase()
    );
    if (duplicateName) {
      throw new Error(`Department "${duplicateName.name}" already exists (${duplicateName.id}).`);
    }
    const now = new Date().toISOString();
    const record = buildCleanDepartmentRecord({
      id,
      name: trimmedName,
      description: input.description || '',
      head: input.head || 'Department Lead',
      floor: input.floor || 'Main Wing',
      extension: input.extension || '',
      status: input.status === 'Inactive' ? 'Inactive' : 'Active',
      createdAt: now,
      updatedAt: now,
    });

    if (mode === 'firebase') {
      try {
        const ref = doc(db, 'departments', record.id);
        await setDoc(ref, record);
        const verifySnap = await getDoc(ref);
        if (!verifySnap.exists()) {
          throw new Error(`Department "${record.name}" could not be verified in Firestore after saving.`);
        }
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.CREATE, `departments/${record.id}`);
        } catch (wrapped) {
          throw new Error(formatDatabaseError(wrapped, `Failed to save department "${record.name}" to database.`));
        }
      }
      setDepartments((prev) => [record, ...prev.filter((d) => d.id !== record.id)]);
      await refreshDirectory();
    } else {
      const nextDepartments = [record, ...departments.filter((d) => d.id !== record.id)];
      setDepartments(nextDepartments);
      syncDemoDirectoryStorage({ departments: nextDepartments });
    }

    await appendAudit('CREATE_DEPARTMENT', 'staff', record.id, `Added department ${record.name} (${record.status}).`);
    await pushNotification('System', `Department added: ${record.name}`, `${record.id} is now ${record.status} and available for scheduling.`, 'Info', 'staff');
    return record;
  }, [departments, mode, appendAudit, pushNotification, refreshDirectory, syncDemoDirectoryStorage, formatDatabaseError]);

  const updateDepartment: MediAdminContextValue['updateDepartment'] = useCallback(async (id, patch) => {
    const existing = departments.find((d) => d.id === id);
    if (!existing) throw new Error('Department not found.');
    const trimmedName = (patch.name ?? existing.name).trim();
    if (trimmedName.length < 2) {
      throw new Error('Department name must be at least 2 characters.');
    }
    const duplicateName = departments.find(
      (d) => d.id !== id && d.name.trim().toLowerCase() === trimmedName.toLowerCase()
    );
    if (duplicateName) {
      throw new Error(`Another department named "${duplicateName.name}" already exists (${duplicateName.id}).`);
    }
    const updatedAt = new Date().toISOString();
    const nextRecord = buildCleanDepartmentRecord({
      id: existing.id,
      name: trimmedName,
      description: patch.description ?? existing.description ?? '',
      head: patch.head ?? existing.head ?? 'Department Lead',
      floor: patch.floor ?? existing.floor ?? 'Main Wing',
      extension: patch.extension ?? existing.extension ?? '',
      status: (patch.status ?? existing.status) === 'Inactive' ? 'Inactive' : 'Active',
      createdAt: existing.createdAt,
      updatedAt,
    });

    if (mode === 'firebase') {
      try {
        await setDoc(doc(db, 'departments', id), nextRecord);
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.UPDATE, `departments/${id}`);
        } catch (wrapped) {
          throw new Error(formatDatabaseError(wrapped, `Failed to update department "${nextRecord.name}".`));
        }
      }
      // Keep doctor department label synced if a department was renamed
      if (trimmedName !== existing.name) {
        const affectedDocs = doctors.filter((docItem) => docItem.departmentId === id || (!docItem.departmentId && docItem.department === existing.name));
        for (const docItem of affectedDocs) {
          const updatedDoc = buildCleanDoctorRecord({
            ...docItem,
            departmentId: id,
            department: nextRecord.name,
            updatedAt,
          });
          try {
            await setDoc(doc(db, 'doctors', docItem.id), updatedDoc);
          } catch {
            // Non-fatal sync error; department update succeeded
          }
        }
      }
      setDepartments((prev) => prev.map((d) => (d.id === id ? nextRecord : d)));
      await refreshDirectory();
    } else {
      const nextDepartments = departments.map((d) => (d.id === id ? nextRecord : d));
      let nextDoctors = doctors;
      if (trimmedName !== existing.name) {
        nextDoctors = doctors.map((docItem) =>
          docItem.departmentId === id || (!docItem.departmentId && docItem.department === existing.name)
            ? { ...docItem, departmentId: id, department: nextRecord.name, updatedAt }
            : docItem
        );
        setDoctors(nextDoctors);
      }
      setDepartments(nextDepartments);
      syncDemoDirectoryStorage({ departments: nextDepartments, doctors: nextDoctors });
    }

    await appendAudit('UPDATE_DEPARTMENT', 'staff', id, `Updated department ${nextRecord.name} (${nextRecord.status}).`);
  }, [departments, doctors, mode, appendAudit, refreshDirectory, syncDemoDirectoryStorage, formatDatabaseError]);

  const deleteDepartment = useCallback(async (id: string) => {
    const target = departments.find((d) => d.id === id);
    if (mode === 'firebase') {
      try {
        await deleteDoc(doc(db, 'departments', id));
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.DELETE, `departments/${id}`);
        } catch (wrapped) {
          throw new Error(formatDatabaseError(wrapped, `Failed to delete department ${target?.name || id}.`));
        }
      }
      setDepartments((prev) => prev.filter((d) => d.id !== id));
      await refreshDirectory();
    } else {
      const nextDepartments = departments.filter((d) => d.id !== id);
      setDepartments(nextDepartments);
      syncDemoDirectoryStorage({ departments: nextDepartments });
    }
    await appendAudit('DELETE_DEPARTMENT', 'staff', id, `Removed department ${target?.name || id}.`);
    notify(`Department ${target?.name || id} removed.`);
  }, [departments, mode, appendAudit, notify, refreshDirectory, syncDemoDirectoryStorage, formatDatabaseError]);

  // -------- DOCTORS --------
  const addDoctor: MediAdminContextValue['addDoctor'] = useCallback(async (input) => {
    const matchedDept = departments.find(
      (dept) =>
        (input.departmentId && dept.id === input.departmentId) ||
        (!input.departmentId && dept.name.trim().toLowerCase() === (input.department || '').trim().toLowerCase())
    );
    if (!matchedDept) {
      throw new Error('Please assign this doctor to a valid registered department.');
    }

    const existingNums = doctors
      .map((d) => Number(d.id.replace(/\D/g, '')))
      .filter((n) => Number.isFinite(n) && n >= 100);
    const defaultId = `DOC-${existingNums.length ? Math.max(...existingNums) + 1 : 101}`;
    const customIdRaw = (input.id || '').trim();
    let id = sanitizeDocId(customIdRaw || defaultId, 'DOC');
    if (doctors.some((d) => d.id.toLowerCase() === id.toLowerCase())) {
      if (customIdRaw) {
        throw new Error(`Doctor ID "${id}" already exists. Choose a unique ID or leave blank to auto-generate.`);
      }
      id = sanitizeDocId(`${id}-${Math.floor(10 + Math.random() * 89)}`, 'DOC');
    }

    const now = new Date().toISOString();
    const isActive = input.status === 'Inactive' || input.status === 'On Leave' ? false : input.isActive !== false;
    const record = buildCleanDoctorRecord({
      ...input,
      id,
      departmentId: matchedDept.id,
      department: matchedDept.name,
      isActive,
      createdAt: now,
      updatedAt: now,
    });

    if (mode === 'firebase') {
      try {
        const ref = doc(db, 'doctors', record.id);
        await setDoc(ref, record);
        const verifySnap = await getDoc(ref);
        if (!verifySnap.exists()) {
          throw new Error(`Doctor "${record.name}" could not be verified in Firestore after saving.`);
        }
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.CREATE, `doctors/${record.id}`);
        } catch (wrapped) {
          throw new Error(formatDatabaseError(wrapped, `Failed to register doctor "${record.name}".`));
        }
      }
      setDoctors((prev) => [record, ...prev.filter((d) => d.id !== record.id)]);
      await refreshDirectory();
    } else {
      const nextDoctors = [record, ...doctors.filter((d) => d.id !== record.id)];
      setDoctors(nextDoctors);
      syncDemoDirectoryStorage({ doctors: nextDoctors });
    }

    await appendAudit('CREATE_DOCTOR', 'staff', record.id, `Registered ${record.name} in ${record.department} (${record.status}).`);
    await pushNotification('System', `Doctor registered: ${record.name}`, `${record.specialty} · Assigned to ${record.department}.`, 'Info', 'staff');
    return record;
  }, [doctors, departments, mode, appendAudit, pushNotification, refreshDirectory, syncDemoDirectoryStorage, formatDatabaseError]);

  const updateDoctor: MediAdminContextValue['updateDoctor'] = useCallback(async (id, patch) => {
    const existing = doctors.find((d) => d.id === id);
    if (!existing) throw new Error('Doctor record not found.');
    const matchedDept = departments.find(
      (dept) =>
        (patch.departmentId && dept.id === patch.departmentId) ||
        (!patch.departmentId && patch.department && dept.name.trim().toLowerCase() === patch.department.trim().toLowerCase()) ||
        (!patch.departmentId && !patch.department && existing.departmentId && dept.id === existing.departmentId)
    );
    const nextStatus = patch.status ?? existing.status;
    const nextIsActive =
      patch.isActive !== undefined
        ? patch.isActive
        : nextStatus === 'Inactive' || nextStatus === 'On Leave'
        ? false
        : nextStatus === 'Available' || nextStatus === 'In Clinic'
        ? true
        : existing.isActive !== false;

    const updatedAt = new Date().toISOString();
    const nextRecord = buildCleanDoctorRecord({
      ...existing,
      ...patch,
      id: existing.id,
      departmentId: matchedDept?.id || patch.departmentId || existing.departmentId || '',
      department: matchedDept?.name || patch.department || existing.department,
      isActive: nextIsActive,
      status: nextStatus,
      createdAt: existing.createdAt,
      updatedAt,
    });

    if (mode === 'firebase') {
      try {
        await setDoc(doc(db, 'doctors', id), nextRecord);
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.UPDATE, `doctors/${id}`);
        } catch (wrapped) {
          throw new Error(formatDatabaseError(wrapped, `Failed to update doctor "${nextRecord.name}".`));
        }
      }
      setDoctors((prev) => prev.map((d) => (d.id === id ? nextRecord : d)));
      await refreshDirectory();
    } else {
      const nextDoctors = doctors.map((d) => (d.id === id ? nextRecord : d));
      setDoctors(nextDoctors);
      syncDemoDirectoryStorage({ doctors: nextDoctors });
    }

    await appendAudit('UPDATE_DOCTOR', 'staff', id, `Updated doctor ${nextRecord.name} (${nextRecord.department} · ${nextRecord.status}).`);
  }, [doctors, departments, mode, appendAudit, refreshDirectory, syncDemoDirectoryStorage, formatDatabaseError]);

  const deleteDoctor = useCallback(async (id: string) => {
    const target = doctors.find((d) => d.id === id);
    if (mode === 'firebase') {
      try {
        await deleteDoc(doc(db, 'doctors', id));
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.DELETE, `doctors/${id}`);
        } catch (wrapped) {
          throw new Error(formatDatabaseError(wrapped, `Failed to remove doctor ${target?.name || id}.`));
        }
      }
      setDoctors((prev) => prev.filter((d) => d.id !== id));
      await refreshDirectory();
    } else {
      const nextDoctors = doctors.filter((d) => d.id !== id);
      setDoctors(nextDoctors);
      syncDemoDirectoryStorage({ doctors: nextDoctors });
    }
    await appendAudit('DELETE_DOCTOR', 'staff', id, `Removed doctor ${target?.name || id}.`);
    notify(`Doctor ${target?.name || id} removed.`);
  }, [doctors, mode, appendAudit, notify, refreshDirectory, syncDemoDirectoryStorage, formatDatabaseError]);

  // -------- PATIENTS --------
  const addPatient: MediAdminContextValue['addPatient'] = useCallback(async (input, source = 'Staff UI') => {
    const existingNums = patients
      .map((p) => Number(p.id.replace(/\D/g, '')))
      .filter((n) => Number.isFinite(n) && n >= 1000);
    const id = input.id || `P${existingNums.length ? Math.max(...existingNums) + 1 : 1001}`;
    const record: Patient = {
      id: safeText(id, 64),
      fullName: safeText(input.fullName, 120),
      dateOfBirth: safeText(input.dateOfBirth, 20),
      gender: input.gender,
      phone: safeText(input.phone, 40),
      email: safeText(input.email, 180),
      address: safeText(input.address, 240),
      emergencyContact: safeText(input.emergencyContact, 160),
      registrationDate: input.registrationDate || todayISO(),
      registrationStatus: input.registrationStatus,
      insuranceSummary: safeText(input.insuranceSummary || 'Pending Verification', 120),
      createdBy: currentUser?.uid || 'demo-admin-01',
      updatedAt: new Date().toISOString(),
    };

    if (mode === 'firebase') {
      try {
        await setDoc(doc(db, 'patients', record.id), record);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `patients/${record.id}`);
      }
    }
    setPatients((prev) => [record, ...prev.filter((p) => p.id !== record.id)]);
    await appendAudit('REGISTER_PATIENT', 'patients', record.id, `Registered ${record.fullName} (${record.registrationStatus}).`, source);
    await pushNotification('System', `New patient registered: ${record.fullName}`, `Patient ID ${record.id} added to the intake directory.`, 'Info', 'patients');
    return record;
  }, [patients, currentUser, mode, appendAudit, pushNotification]);

  const updatePatient: MediAdminContextValue['updatePatient'] = useCallback(async (id, patch, source = 'Staff UI') => {
    const updatedAt = new Date().toISOString();
    const safePatch = { ...patch, updatedAt };
    if (mode === 'firebase') {
      try {
        await updateDoc(doc(db, 'patients', id), safePatch);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `patients/${id}`);
      }
    }
    setPatients((prev) => prev.map((p) => (p.id === id ? { ...p, ...safePatch } : p)));
    await appendAudit('UPDATE_PATIENT', 'patients', id, `Updated fields: ${Object.keys(patch).join(', ')}.`, source);
  }, [mode, appendAudit]);

  const deletePatient = useCallback(async (id: string) => {
    if (mode === 'firebase') {
      try {
        await deleteDoc(doc(db, 'patients', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `patients/${id}`);
      }
    }
    setPatients((prev) => prev.filter((p) => p.id !== id));
    await appendAudit('DELETE_PATIENT', 'patients', id, `Removed patient record ${id}.`);
    notify(`Patient ${id} removed.`);
  }, [mode, appendAudit, notify]);

  // -------- APPOINTMENTS --------
  const addAppointment: MediAdminContextValue['addAppointment'] = useCallback(async (input, source = 'Staff UI') => {
    const existingNums = appointments
      .map((a) => Number(a.id.replace(/\D/g, '')))
      .filter((n) => Number.isFinite(n) && n >= 2000);
    const id = input.id || `APT-${existingNums.length ? Math.max(...existingNums) + 1 : 2001}`;
    const record: Appointment = {
      ...input,
      id: safeText(id, 64),
      patientId: safeText(input.patientId, 64),
      patientName: safeText(input.patientName, 120),
      departmentId: safeText(input.departmentId || '', 64),
      department: safeText(input.department, 80),
      doctorId: safeText(input.doctorId || '', 64),
      doctorName: safeText(input.doctorName, 120),
      reason: safeText(input.reason, 240),
      notes: safeText(input.notes || '', 400),
      createdBy: currentUser?.uid || 'demo-admin-01',
      updatedAt: new Date().toISOString(),
    };

    if (mode === 'firebase') {
      try {
        await setDoc(doc(db, 'appointments', record.id), record);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `appointments/${record.id}`);
      }
    }
      setAppointments((prev) => {
        const next = [record, ...prev.filter((a) => a.id !== record.id)];
        syncDemoDirectoryStorage({ appointments: next });
        return next;
      });
    await appendAudit('CREATE_APPOINTMENT', 'appointments', record.id, `Scheduled ${record.patientName} with ${record.doctorName} on ${record.date} ${record.time}.`, source);
    await pushNotification('Appointment', `Appointment scheduled: ${record.patientName}`, `${record.date} at ${record.time} with ${record.doctorName}.`, 'Info', 'appointments');
    return record;
  }, [appointments, currentUser, mode, appendAudit, pushNotification, syncDemoDirectoryStorage]);

  const updateAppointment: MediAdminContextValue['updateAppointment'] = useCallback(async (id, patch, source = 'Staff UI') => {
    const updatedAt = new Date().toISOString();
    const safePatch = { ...patch, updatedAt };
    if (mode === 'firebase') {
      try {
        await updateDoc(doc(db, 'appointments', id), safePatch);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `appointments/${id}`);
      }
    }
    setAppointments((prev) => {
      const next = prev.map((a) => (a.id === id ? { ...a, ...safePatch } : a));
      syncDemoDirectoryStorage({ appointments: next });
      return next;
    });
    await appendAudit('UPDATE_APPOINTMENT', 'appointments', id, `Updated appointment: ${Object.keys(patch).join(', ')}.`, source);
  }, [mode, appendAudit, syncDemoDirectoryStorage]);

  const deleteAppointment = useCallback(async (id: string) => {
    if (mode === 'firebase') {
      try {
        await deleteDoc(doc(db, 'appointments', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `appointments/${id}`);
      }
    }
    setAppointments((prev) => {
      const next = prev.filter((a) => a.id !== id);
      syncDemoDirectoryStorage({ appointments: next });
      return next;
    });
    await appendAudit('DELETE_APPOINTMENT', 'appointments', id, `Deleted appointment ${id}.`);
    notify(`Appointment ${id} removed.`);
  }, [mode, appendAudit, notify, syncDemoDirectoryStorage]);

  // -------- INSURANCE --------
  const addInsurance: MediAdminContextValue['addInsurance'] = useCallback(async (input) => {
    const id = generateId('INS');
    const record: InsuranceRecord = {
      ...input,
      id,
      patientId: safeText(input.patientId, 64),
      patientName: safeText(input.patientName, 120),
      provider: safeText(input.provider, 120),
      policyNumber: safeText(input.policyNumber, 80),
      updatedBy: currentUser?.uid || 'demo-admin-01',
      updatedAt: new Date().toISOString(),
    };
    if (mode === 'firebase') {
      try {
        await setDoc(doc(db, 'insuranceRecords', id), record);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `insuranceRecords/${id}`);
      }
    }
    setInsuranceRecords((prev) => [record, ...prev]);
    await appendAudit('ADD_INSURANCE', 'insurance', id, `Added ${record.provider} policy ${record.policyNumber} for ${record.patientName}.`);
    if (record.status === 'Pending' || record.status === 'Under Review') {
      await pushNotification('Insurance', `Verification queued: ${record.patientName}`, `${record.provider} (${record.policyNumber}) is ${record.status}.`, 'Warning', 'insurance');
    }
    return record;
  }, [currentUser, mode, appendAudit, pushNotification]);

  const updateInsurance: MediAdminContextValue['updateInsurance'] = useCallback(async (id, patch) => {
    const updatedAt = new Date().toISOString();
    const safePatch = { ...patch, updatedBy: currentUser?.uid || 'demo-admin-01', updatedAt };
    if (mode === 'firebase') {
      try {
        await updateDoc(doc(db, 'insuranceRecords', id), safePatch);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `insuranceRecords/${id}`);
      }
    }
    setInsuranceRecords((prev) => prev.map((r) => (r.id === id ? { ...r, ...safePatch } : r)));
    await appendAudit('UPDATE_INSURANCE', 'insurance', id, `Updated insurance status/details (${patch.status || 'fields updated'}).`);
  }, [currentUser, mode, appendAudit]);

  const deleteInsurance = useCallback(async (id: string) => {
    if (mode === 'firebase') {
      try {
        await deleteDoc(doc(db, 'insuranceRecords', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `insuranceRecords/${id}`);
      }
    }
    setInsuranceRecords((prev) => prev.filter((r) => r.id !== id));
    await appendAudit('DELETE_INSURANCE', 'insurance', id, `Removed insurance record ${id}.`);
  }, [mode, appendAudit]);

  // -------- BILLING & PAYMENTS --------
  const addBill: MediAdminContextValue['addBill'] = useCallback(async (input, source = 'Staff UI') => {
    const id = generateId('BILL');
    const invoiceNumber = `INV-2026-${Math.floor(1100 + Math.random() * 8800)}`;
    const record: Bill = {
      ...input,
      id,
      invoiceNumber,
      serviceName: safeText(input.serviceName, 200),
      updatedBy: currentUser?.uid || 'demo-admin-01',
      updatedAt: new Date().toISOString(),
    };
    if (mode === 'firebase') {
      try {
        await setDoc(doc(db, 'bills', id), record);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `bills/${id}`);
      }
    }
    setBills((prev) => [record, ...prev]);
    await appendAudit('CREATE_BILL', 'billing', id, `Generated ${invoiceNumber} for ${record.patientName} ($${record.amount}).`, source);
    return record;
  }, [currentUser, mode, appendAudit]);

  const updateBill: MediAdminContextValue['updateBill'] = useCallback(async (id, patch) => {
    const updatedAt = new Date().toISOString();
    const safePatch = { ...patch, updatedBy: currentUser?.uid || 'demo-admin-01', updatedAt };
    if (mode === 'firebase') {
      try {
        await updateDoc(doc(db, 'bills', id), safePatch);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `bills/${id}`);
      }
    }
    setBills((prev) => prev.map((b) => (b.id === id ? { ...b, ...safePatch } : b)));
    await appendAudit('UPDATE_BILL', 'billing', id, `Updated invoice ${id}.`);
  }, [currentUser, mode, appendAudit]);

  const recordPayment = useCallback(async (billId: string, amount: number, method: PaymentMethod) => {
    const bill = bills.find((b) => b.id === billId);
    if (!bill) return;
    const payAmt = Math.min(amount, bill.balance);
    if (payAmt <= 0) return;

    const newPaid = Number((bill.paidAmount + payAmt).toFixed(2));
    const newBalance = Math.max(0, Number((bill.balance - payAmt).toFixed(2)));
    const newStatus: Bill['status'] = newBalance <= 0.01 ? 'Paid' : 'Partially Paid';
    const payment: Payment = {
      id: generateId('PAY'),
      billId: bill.id,
      invoiceNumber: bill.invoiceNumber,
      patientId: bill.patientId,
      patientName: bill.patientName,
      amount: payAmt,
      method,
      reference: `SIM-${Math.floor(10000 + Math.random() * 89999)}`,
      paidAt: new Date().toISOString(),
      recordedBy: currentUser?.uid || 'demo-admin-01',
    };

    const billPatch = {
      paidAmount: newPaid,
      balance: newBalance,
      status: newStatus,
      updatedBy: currentUser?.uid || 'demo-admin-01',
      updatedAt: new Date().toISOString(),
    };

    if (mode === 'firebase') {
      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'payments', payment.id), payment);
        batch.update(doc(db, 'bills', bill.id), billPatch);
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `payments/${payment.id}`);
      }
    }
    setPayments((prev) => [payment, ...prev]);
    setBills((prev) => prev.map((b) => (b.id === bill.id ? { ...b, ...billPatch } : b)));
    await appendAudit('RECORD_PAYMENT', 'billing', payment.id, `Recorded $${payAmt} (${method}) on ${bill.invoiceNumber}.`);
    notify(`Payment of $${payAmt} recorded (${newStatus}).`);
  }, [bills, currentUser, mode, appendAudit, notify]);

  // -------- DOCUMENTS --------
  const addDocument: MediAdminContextValue['addDocument'] = useCallback(async (input) => {
    const id = generateId('DOC');
    const record: AdminDocument = {
      ...input,
      id,
      fileName: safeText(input.fileName, 180),
      aiSummary: safeText(input.aiSummary || '', 600),
      aiExtractedFields: safeText(input.aiExtractedFields || '', 1000),
      uploadedBy: currentUser?.uid || 'demo-admin-01',
      uploadedAt: new Date().toISOString(),
    };
    if (mode === 'firebase') {
      try {
        await setDoc(doc(db, 'documents', id), record);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `documents/${id}`);
      }
    }
    setDocuments((prev) => [record, ...prev]);
    await appendAudit('UPLOAD_DOCUMENT', 'documents', id, `Uploaded ${record.fileName} (${record.category}).`);
    return record;
  }, [currentUser, mode, appendAudit]);

  const updateDocument: MediAdminContextValue['updateDocument'] = useCallback(async (id, patch) => {
    const safePatch = { ...patch, reviewedBy: safeText(currentUser?.displayName || 'Staff Reviewer', 128) };
    if (mode === 'firebase') {
      try {
        await updateDoc(doc(db, 'documents', id), safePatch);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `documents/${id}`);
      }
    }
    setDocuments((prev) => prev.map((d) => (d.id === id ? { ...d, ...safePatch } : d)));
    await appendAudit('REVIEW_DOCUMENT', 'documents', id, `Document status updated to ${patch.status || 'reviewed'}.`);
  }, [currentUser, mode, appendAudit]);

  const deleteDocument = useCallback(async (id: string) => {
    if (mode === 'firebase') {
      try {
        await deleteDoc(doc(db, 'documents', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `documents/${id}`);
      }
    }
    setDocuments((prev) => prev.filter((d) => d.id !== id));
    await appendAudit('DELETE_DOCUMENT', 'documents', id, `Deleted document ${id}.`);
  }, [mode, appendAudit]);

  // -------- WORKFLOWS --------
  const toggleWorkflow = useCallback(async (id: string) => {
    const wf = workflows.find((w) => w.id === id);
    if (!wf) return;
    const enabled = !wf.enabled;
    const patch = {
      enabled,
      lastStatus: (enabled ? 'Idle' : 'Paused') as Workflow['lastStatus'],
      updatedBy: currentUser?.uid || 'demo-admin-01',
    };
    if (mode === 'firebase') {
      try {
        await updateDoc(doc(db, 'workflows', id), patch);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `workflows/${id}`);
      }
    }
    setWorkflows((prev) => prev.map((w) => (w.id === id ? { ...w, ...patch } : w)));
    await appendAudit(enabled ? 'ENABLE_WORKFLOW' : 'DISABLE_WORKFLOW', 'workflows', id, `${enabled ? 'Enabled' : 'Disabled'} ${wf.name}.`);
  }, [workflows, currentUser, mode, appendAudit]);

  const runWorkflowNow = useCallback(async (id: string) => {
    const wf = workflows.find((w) => w.id === id);
    if (!wf) return;
    const now = new Date().toISOString();
    const patch = {
      lastStatus: 'Succeeded' as const,
      lastRunAt: now,
      successCount: wf.successCount + 1,
      updatedBy: currentUser?.uid || 'demo-admin-01',
    };
    if (mode === 'firebase') {
      try {
        await updateDoc(doc(db, 'workflows', id), patch);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `workflows/${id}`);
      }
    }
    setWorkflows((prev) => prev.map((w) => (w.id === id ? { ...w, ...patch } : w)));
    await appendAudit('RUN_WORKFLOW', 'workflows', id, `Manually executed workflow "${wf.name}".`, 'Workflow');
    await pushNotification('Workflow', `Workflow executed: ${wf.name}`, `Completed cleanly at ${new Date(now).toLocaleTimeString()}.`, 'Info', 'workflows');
    notify(`Workflow "${wf.name}" ran successfully.`);
  }, [workflows, currentUser, mode, appendAudit, pushNotification, notify]);

  // -------- NOTIFICATIONS --------
  const markNotificationRead = useCallback(async (id: string, read: boolean) => {
    if (mode === 'firebase') {
      try {
        await updateDoc(doc(db, 'notifications', id), { read });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
      }
    }
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read } : n)));
  }, [mode]);

  const markAllNotificationsRead = useCallback(async () => {
    const unread = notifications.filter((n) => !n.read);
    if (unread.length === 0) return;
    if (mode === 'firebase') {
      try {
        const batch = writeBatch(db);
        unread.forEach((n) => batch.update(doc(db, 'notifications', n.id), { read: true }));
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'notifications');
      }
    }
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    notify('All notifications marked as read.');
  }, [notifications, mode, notify]);

  // -------- APPROVAL REQUESTS (HITL) --------
  const createApprovalRequest: MediAdminContextValue['createApprovalRequest'] = useCallback(async (input, source = 'Staff UI') => {
    const id = generateId('AR');
    const record: ApprovalRequest = {
      id,
      requestedAction: safeText(input.requestedAction, 140),
      module: safeText(input.module, 40),
      entityId: safeText(input.entityId || '', 64),
      submittedBy: source === 'AI Agent' ? 'MediAdmin Assistant' : currentUser?.displayName || 'Staff User',
      submittedByRole: source === 'AI Agent' ? 'AI Agent' : activeRole,
      date: new Date().toISOString(),
      reason: safeText(input.reason, 300),
      aiExplanation: safeText(input.aiExplanation, 600),
      payloadSummary: safeText(input.payloadSummary || '', 600),
      status: 'Pending',
    };
    if (mode === 'firebase') {
      try {
        await setDoc(doc(db, 'approvalRequests', id), record);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `approvalRequests/${id}`);
      }
    }
    setApprovalRequests((prev) => [record, ...prev]);
    await appendAudit('CREATE_APPROVAL_REQUEST', 'approvals', id, `${record.requestedAction}: ${record.reason}`, source);
    await pushNotification('Approval', `Review requested: ${record.requestedAction}`, record.reason, 'Warning', 'agent');
    return record;
  }, [currentUser, activeRole, mode, appendAudit, pushNotification]);

  const decideApprovalRequest = useCallback(async (id: string, status: ApprovalRequest['status'], decisionNote: string) => {
    const patch = {
      status,
      decidedBy: safeText(currentUser?.displayName || 'Administrator', 120),
      decidedAt: new Date().toISOString(),
      decisionNote: safeText(decisionNote, 300),
    };
    if (mode === 'firebase') {
      try {
        await updateDoc(doc(db, 'approvalRequests', id), patch);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `approvalRequests/${id}`);
      }
    }
    setApprovalRequests((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    await appendAudit('DECIDE_APPROVAL', 'approvals', id, `Marked request ${id} as ${status}. ${decisionNote}`);
    notify(`Approval request ${id} marked as ${status}.`);
  }, [currentUser, mode, appendAudit, notify]);

  // -------- STAFF & SETTINGS --------
  const updateStaffMemberRole = useCallback(async (uid: string, role: StaffRole, status: UserProfile['status']) => {
    const updatedAt = new Date().toISOString();
    if (mode === 'firebase') {
      try {
        await updateDoc(doc(db, 'users', uid), { role, status, updatedAt });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    }
    setStaffList((prev) => prev.map((s) => (s.uid === uid ? { ...s, role, status, updatedAt } : s)));
    await appendAudit('UPDATE_STAFF_ROLE', 'staff', uid, `Set role to ${role} (${status}).`);
    notify(`Updated staff role to ${role}.`);
  }, [mode, appendAudit, notify]);

  const saveSettings = useCallback(async (patch: Partial<SystemSetting>) => {
    const next: SystemSetting = {
      ...settings,
      ...patch,
      id: 'facilityConfig',
      updatedAt: new Date().toISOString(),
      updatedBy: currentUser?.uid || 'demo-admin-01',
    };
    if (mode === 'firebase') {
      try {
        await setDoc(doc(db, 'settings', 'facilityConfig'), next);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'settings/facilityConfig');
      }
    }
    setSettings(next);
    await appendAudit('UPDATE_SETTINGS', 'settings', 'facilityConfig', 'Updated facility governance & approval rules.');
    notify('Settings saved.');
  }, [settings, currentUser, mode, appendAudit, notify]);

  const logAIConversationSummary = useCallback(async (summary: string, messageCount: number, toolsUsed: string[]) => {
    const record: AIConversation = {
      id: generateId('CONV'),
      userId: currentUser?.uid || 'demo-admin-01',
      userName: currentUser?.displayName || 'Staff User',
      userRole: activeRole,
      summary: safeText(summary, 200),
      messageCount,
      toolsUsed: safeText(toolsUsed.join(', '), 300),
      updatedAt: new Date().toISOString(),
    };
    setAiConversations((prev) => [record, ...prev].slice(0, 40));
    if (mode === 'firebase' && firebaseUser) {
      try {
        await setDoc(doc(db, 'aiConversations', record.id), record);
      } catch {
        // Non-fatal
      }
    }
  }, [currentUser, activeRole, mode, firebaseUser]);

  // Execute verified mutation intents returned by Gemini server-side tool loop
  const applyAgentActions = useCallback(async (actions: AgentPendingAction[]): Promise<string[]> => {
    const applied: string[] = [];
    for (const action of actions) {
      try {
        switch (action.type) {
          case 'registerPatient': {
            const p = action.payload as any;
            const created = await addPatient(
              {
                id: p.id,
                fullName: p.fullName,
                dateOfBirth: p.dateOfBirth || '1990-01-01',
                gender: p.gender || 'Prefer Not to Say',
                phone: p.phone || 'Pending intake',
                email: p.email || 'pending@example.com',
                address: p.address || 'Pending intake address',
                emergencyContact: p.emergencyContact || 'Pending',
                registrationDate: p.registrationDate || todayISO(),
                registrationStatus: p.registrationStatus || 'Incomplete',
              },
              'AI Agent'
            );
            applied.push(`Registered patient ${created.id} (${created.fullName})`);
            incrementAiTasks();
            break;
          }
          case 'updatePatient': {
            const { patientId, ...rest } = action.payload as any;
            if (patientId) {
              await updatePatient(String(patientId), rest, 'AI Agent');
              applied.push(`Updated patient ${patientId}`);
              incrementAiTasks();
            }
            break;
          }
          case 'createAppointment': {
            const a = action.payload as any;
            const created = await addAppointment(
              {
                id: a.id,
                patientId: a.patientId,
                patientName: a.patientName,
                department: a.department,
                doctorId: a.doctorId,
                doctorName: a.doctorName,
                date: a.date,
                time: a.time,
                type: a.type || 'Consultation',
                reason: a.reason || 'Scheduled by MediAdmin Assistant',
                status: 'Scheduled',
                notes: a.notes || 'Created via AI Assistant',
              },
              'AI Agent'
            );
            applied.push(`Booked ${created.id} for ${created.patientName}`);
            incrementAiTasks();
            break;
          }
          case 'rescheduleAppointment': {
            const a = action.payload as any;
            await updateAppointment(
              String(a.appointmentId),
              { date: String(a.date), time: String(a.time), status: 'Rescheduled' },
              'AI Agent'
            );
            applied.push(`Rescheduled ${a.appointmentId} to ${a.date} ${a.time}`);
            incrementAiTasks();
            break;
          }
          case 'cancelAppointment': {
            const a = action.payload as any;
            await updateAppointment(
              String(a.appointmentId),
              { status: 'Cancelled', notes: String(a.reason || 'Cancelled via MediAdmin Assistant') },
              'AI Agent'
            );
            applied.push(`Cancelled appointment ${a.appointmentId}`);
            incrementAiTasks();
            break;
          }
          case 'createBill': {
            const b = action.payload as any;
            const created = await addBill(
              {
                patientId: b.patientId,
                patientName: b.patientName,
                serviceName: b.serviceName,
                department: b.department,
                amount: Number(b.amount),
                insuranceCovered: Number(b.insuranceCovered || 0),
                paidAmount: 0,
                balance: Number(b.balance),
                issuedDate: todayISO(),
                dueDate: todayISO(),
                status: 'Unpaid',
              },
              'AI Agent'
            );
            applied.push(`Issued ${created.invoiceNumber} ($${created.amount})`);
            incrementAiTasks();
            break;
          }
          case 'createApprovalRequest': {
            const r = action.payload as any;
            const created = await createApprovalRequest(
              {
                requestedAction: String(r.requestedAction),
                module: String(r.module || 'operations'),
                entityId: r.entityId ? String(r.entityId) : '',
                reason: String(r.reason),
                aiExplanation: String(r.aiExplanation),
                payloadSummary: r.payloadSummary ? String(r.payloadSummary) : '',
              },
              'AI Agent'
            );
            applied.push(`Queued approval ${created.id}`);
            incrementAiTasks();
            break;
          }
        }
      } catch (err) {
        console.error('Failed to commit AI action:', action.type, err);
        notify(`Could not complete ${action.type}: ${err instanceof Error ? err.message : 'permission denied'}`, 'error');
      }
    }
    return applied;
  }, [addPatient, updatePatient, addAppointment, updateAppointment, addBill, createApprovalRequest, incrementAiTasks, notify]);

  const value: MediAdminContextValue = {
    mode,
    authReady,
    loadingData,
    loadingDirectory,
    directoryError,
    refreshDirectory,
    dataError,
    clearDataError,
    firebaseUser,
    currentUser,
    activeRole,
    setPreviewRole,
    activeModule,
    setActiveModule,
    staffSubTab,
    setStaffSubTab,
    pendingOpenAddDepartment,
    clearPendingOpenAddDepartment,
    navigateToDoctorsAndDepts,
    globalSearch,
    setGlobalSearch,
    selectedPatientId,
    setSelectedPatientId,
    aiTasksCount,
    incrementAiTasks,
    toasts,
    notify,
    dismissToast,
    signInWithGoogle,
    enterDemoMode,
    signOutUser,
    loadSampleDataToFirestore,
    resetDemoSandbox,
    patients,
    appointments,
    doctors,
    departments,
    insuranceRecords,
    bills,
    payments,
    documents,
    workflows,
    notifications,
    approvalRequests,
    auditLogs,
    aiConversations,
    staffList,
    settings,
    syncStandardDepartments,
    addDepartment,
    updateDepartment,
    deleteDepartment,
    addDoctor,
    updateDoctor,
    deleteDoctor,
    addPatient,
    updatePatient,
    deletePatient,
    addAppointment,
    updateAppointment,
    deleteAppointment,
    addInsurance,
    updateInsurance,
    deleteInsurance,
    addBill,
    updateBill,
    recordPayment,
    addDocument,
    updateDocument,
    deleteDocument,
    toggleWorkflow,
    runWorkflowNow,
    markNotificationRead,
    markAllNotificationsRead,
    createApprovalRequest,
    decideApprovalRequest,
    updateStaffMemberRole,
    saveSettings,
    logAIConversationSummary,
    applyAgentActions,
  };

  return <MediAdminContext.Provider value={value}>{children}</MediAdminContext.Provider>;
}
