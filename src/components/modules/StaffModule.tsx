import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Check,
  CheckCircle2,
  Edit3,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { useMediAdmin } from '../../context/MediAdminContext';
import {
  doctorMatchesDepartment,
  formatAvailabilitySummary,
  getDoctorSchedule,
  isDepartmentActive,
  isDoctorActive,
  WEEKDAYS,
} from '../../lib/scheduling';
import { getMissingStandardDepartments } from '../../data/standardDepartments';
import {
  ROLE_PERMISSIONS,
  type Department,
  type Doctor,
  type StaffRole,
} from '../../types';
import { SearchableDepartmentSelect } from '../ui/SearchableDepartmentSelect';
import {
  Card,
  EmptyState,
  ErrorBanner,
  Field,
  inputClass,
  Modal,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  StatusText,
} from '../ui/Primitives';

const ROLES: StaffRole[] = ['Administrator', 'Receptionist', 'Doctor', 'Billing Staff', 'Insurance Staff'];

const MATRIX_ROWS: Array<{ label: string; check: (r: StaffRole) => boolean }> = [
  { label: 'Register & edit patients', check: (r) => ROLE_PERMISSIONS[r].canManagePatients },
  { label: 'Book & reschedule appointments', check: (r) => ROLE_PERMISSIONS[r].canManageAppointments },
  { label: 'Manage insurance policies', check: (r) => ROLE_PERMISSIONS[r].canManageInsurance },
  { label: 'Create invoices & record payments', check: (r) => ROLE_PERMISSIONS[r].canManageBilling },
  { label: 'Review uploaded documents', check: (r) => ROLE_PERMISSIONS[r].canReviewDocuments },
  { label: 'Toggle & run workflows', check: (r) => ROLE_PERMISSIONS[r].canManageWorkflows },
  { label: 'Decide human approvals', check: (r) => ROLE_PERMISSIONS[r].canDecideApprovals },
  { label: 'Inspect audit trail', check: (r) => ROLE_PERMISSIONS[r].canViewAudit },
  { label: 'Manage staff roles', check: (r) => ROLE_PERMISSIONS[r].canManageStaff },
];

const EMPTY_DEPT_FORM = {
  id: '',
  name: '',
  description: '',
  head: '',
  floor: '',
  extension: '',
  status: 'Active' as 'Active' | 'Inactive',
};

const EMPTY_DOCTOR_FORM = {
  id: '',
  name: '',
  specialty: '',
  departmentId: '',
  qualification: '',
  experienceYears: 5,
  phone: '',
  email: '',
  consultationFee: 150,
  room: '',
  avatarUrl: '',
  availableDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] as string[],
  workingHoursStart: '09:00',
  workingHoursEnd: '17:00',
  appointmentDuration: 30,
  status: 'Available' as Doctor['status'],
};

function getInitials(name: string): string {
  const parts = name
    .replace(/^Dr\.?\s+/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'DR';
  return (parts[0][0] + (parts[parts.length - 1]?.[0] || '')).toUpperCase().slice(0, 2);
}

function previewWorkingSlots(start: string, end: string, duration: number): string[] {
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  if (!Number.isFinite(sh) || !Number.isFinite(sm) || !Number.isFinite(eh) || !Number.isFinite(em)) {
    return [];
  }
  const startMin = sh * 60 + sm;
  const endMin = eh * 60 + em;
  const step = Math.max(10, Math.min(120, Number(duration) || 30));
  if (endMin <= startMin) return [];
  const slots: string[] = [];
  for (let t = startMin; t + step <= endMin && slots.length < 36; t += step) {
    if (t >= 12 * 60 && t < 13 * 60 && endMin > 13 * 60 && startMin < 12 * 60) continue;
    slots.push(`${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`);
  }
  return slots;
}

async function compressAvatarImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('The selected file is not a valid image.'));
      img.onload = () => {
        const maxSide = 200;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Unable to process image in this browser.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        if (dataUrl.length > 38000) {
          reject(new Error('Compressed image is still too large. Choose a smaller photo or enter an image URL.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function StaffModule() {
  const {
    staffList,
    doctors,
    departments,
    activeRole,
    staffSubTab: tab,
    setStaffSubTab: setTab,
    pendingOpenAddDepartment,
    clearPendingOpenAddDepartment,
    setActiveModule,
    loadingDirectory,
    directoryError,
    refreshDirectory,
    updateStaffMemberRole,
    syncStandardDepartments,
    addDepartment,
    updateDepartment,
    deleteDepartment,
    addDoctor,
    updateDoctor,
    deleteDoctor,
    notify,
  } = useMediAdmin();

  const canManageStaff = ROLE_PERMISSIONS[activeRole].canManageStaff;

  // Department modal state
  const [deptModalOpen, setDeptModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [deptForm, setDeptForm] = useState(EMPTY_DEPT_FORM);
  const [deptError, setDeptError] = useState('');
  const [savingDept, setSavingDept] = useState(false);
  const [directorySuccess, setDirectorySuccess] = useState('');

  // Doctor modal state
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<Doctor | null>(null);
  const [docForm, setDocForm] = useState(EMPTY_DOCTOR_FORM);
  const [docError, setDocError] = useState('');
  const [savingDoc, setSavingDoc] = useState(false);
  const [syncingStandard, setSyncingStandard] = useState(false);
  const [doctorDeptFilter, setDoctorDeptFilter] = useState('All');
  const [doctorSearch, setDoctorSearch] = useState('');

  // Refresh live directory whenever opening Doctors & Depts tab
  useEffect(() => {
    if (tab === 'doctors') {
      refreshDirectory().catch(() => undefined);
    }
  }, [tab, refreshDirectory]);

  // Honor deep-link navigation from Book Appointment ("Add Department →")
  useEffect(() => {
    if (pendingOpenAddDepartment) {
      if (canManageStaff) {
        setEditingDept(null);
        setDeptForm(EMPTY_DEPT_FORM);
        setDeptError('');
        setDeptModalOpen(true);
      }
      clearPendingOpenAddDepartment();
    }
  }, [pendingOpenAddDepartment, canManageStaff, clearPendingOpenAddDepartment]);

  const activeDepartments = useMemo(
    () => departments.filter((d) => isDepartmentActive(d)),
    [departments]
  );

  const missingStandardCount = useMemo(
    () => getMissingStandardDepartments(departments).length,
    [departments]
  );

  const sortedDepartments = useMemo(
    () => [...departments].sort((a, b) => a.name.localeCompare(b.name)),
    [departments]
  );

  const filteredDoctors = useMemo(() => {
    const q = doctorSearch.trim().toLowerCase();
    return doctors.filter((docItem) => {
      if (doctorDeptFilter !== 'All') {
        const deptObj = departments.find((d) => d.id === doctorDeptFilter);
        if (!doctorMatchesDepartment(docItem, deptObj, doctorDeptFilter)) return false;
      }
      if (!q) return true;
      return (
        docItem.name.toLowerCase().includes(q) ||
        docItem.specialty.toLowerCase().includes(q) ||
        docItem.department.toLowerCase().includes(q) ||
        docItem.id.toLowerCase().includes(q)
      );
    });
  }, [doctors, departments, doctorDeptFilter, doctorSearch]);

  const doctorSlotPreview = useMemo(
    () =>
      previewWorkingSlots(
        docForm.workingHoursStart,
        docForm.workingHoursEnd,
        docForm.appointmentDuration
      ),
    [docForm.workingHoursStart, docForm.workingHoursEnd, docForm.appointmentDuration]
  );

  const handleSyncStandardDepartments = async () => {
    setSyncingStandard(true);
    setDirectorySuccess('');
    setDocError('');
    try {
      const result = await syncStandardDepartments();
      const msg =
        result.added > 0
          ? `Synced ${result.added} standard medical department${result.added === 1 ? '' : 's'} into the database (${result.total} total).`
          : `All 24 standard medical departments are already present (${result.total} total).`;
      setDirectorySuccess(msg);
      notify(msg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sync standard departments.';
      setDocError(msg);
      notify(msg, 'error');
    } finally {
      setSyncingStandard(false);
    }
  };

  const openAddDept = () => {
    setEditingDept(null);
    setDeptForm(EMPTY_DEPT_FORM);
    setDeptError('');
    setDeptModalOpen(true);
  };

  const openEditDept = (dept: Department) => {
    setEditingDept(dept);
    setDeptForm({
      id: dept.id,
      name: dept.name,
      description: dept.description || '',
      head: dept.head,
      floor: dept.floor,
      extension: dept.extension || '',
      status: dept.status === 'Inactive' ? 'Inactive' : 'Active',
    });
    setDeptError('');
    setDeptModalOpen(true);
  };

  const handleSaveDept = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeptError('');
    setDirectorySuccess('');
    const trimmedId = deptForm.id.trim();
    if (!editingDept && trimmedId && !/^[a-zA-Z0-9_\-\s]+$/.test(trimmedId)) {
      setDeptError('Department ID may only contain letters, numbers, hyphens, and underscores.');
      return;
    }
    if (deptForm.name.trim().length < 2) {
      setDeptError('Department name must be at least 2 characters.');
      return;
    }
    setSavingDept(true);
    try {
      if (editingDept) {
        await updateDepartment(editingDept.id, {
          name: deptForm.name.trim(),
          description: deptForm.description.trim(),
          head: deptForm.head.trim() || 'Department Lead',
          floor: deptForm.floor.trim() || 'Main Wing',
          extension: deptForm.extension.trim(),
          status: deptForm.status,
        });
        const msg = `Department "${deptForm.name.trim()}" saved (${deptForm.status}).`;
        setDirectorySuccess(msg);
        notify(msg);
      } else {
        const created = await addDepartment({
          id: trimmedId || undefined,
          name: deptForm.name.trim(),
          description: deptForm.description.trim(),
          head: deptForm.head.trim() || 'Department Lead',
          floor: deptForm.floor.trim() || 'Main Wing',
          extension: deptForm.extension.trim(),
          status: deptForm.status,
        });
        const msg =
          created.status === 'Active'
            ? `Department "${created.name}" (${created.id}) saved to database and is now available in Book Appointment.`
            : `Department "${created.name}" (${created.id}) saved as Inactive.`;
        setDirectorySuccess(msg);
        notify(msg);
      }
      setDeptModalOpen(false);
    } catch (err) {
      setDeptError(err instanceof Error ? err.message : 'Unable to save department.');
    } finally {
      setSavingDept(false);
    }
  };

  const handleToggleDeptStatus = async (dept: Department) => {
    const nextStatus = isDepartmentActive(dept) ? 'Inactive' : 'Active';
    setDirectorySuccess('');
    try {
      await updateDepartment(dept.id, { status: nextStatus });
      const msg = `Department "${dept.name}" marked ${nextStatus}. Appointment booking dropdown updated.`;
      setDirectorySuccess(msg);
      notify(msg);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update department status.', 'error');
    }
  };

  const handleDeleteDept = async (dept: Department) => {
    setDirectorySuccess('');
    try {
      await deleteDepartment(dept.id);
      setDirectorySuccess(`Department "${dept.name}" (${dept.id}) removed from database.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete department.', 'error');
    }
  };

  const handleDeleteDoctor = async (docItem: Doctor) => {
    setDirectorySuccess('');
    try {
      await deleteDoctor(docItem.id);
      setDirectorySuccess(`Doctor "${docItem.name}" (${docItem.id}) removed from database.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete doctor.', 'error');
    }
  };

  const openAddDoctor = () => {
    setEditingDoc(null);
    setDocForm({
      ...EMPTY_DOCTOR_FORM,
      departmentId: '',
    });
    setDocError('');
    setDocModalOpen(true);
    refreshDirectory().catch(() => undefined);
  };

  const openEditDoctor = (docItem: Doctor) => {
    const sched = getDoctorSchedule(docItem);
    const matchedDept = departments.find(
      (dept) =>
        (docItem.departmentId && dept.id === docItem.departmentId) ||
        dept.name.trim().toLowerCase() === docItem.department.trim().toLowerCase()
    );
    setEditingDoc(docItem);
    setDocForm({
      id: docItem.id,
      name: docItem.name,
      specialty: docItem.specialty,
      departmentId: matchedDept?.id || docItem.departmentId || '',
      qualification: docItem.qualification || '',
      experienceYears: docItem.experienceYears ?? 5,
      phone: docItem.phone || '',
      email: docItem.email || '',
      consultationFee: docItem.consultationFee ?? 150,
      room: docItem.room || '',
      avatarUrl: docItem.avatarUrl || '',
      availableDays: sched.days,
      workingHoursStart: sched.start,
      workingHoursEnd: sched.end,
      appointmentDuration: sched.durationMinutes,
      status: docItem.status,
    });
    setDocError('');
    setDocModalOpen(true);
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(file.type.toLowerCase())) {
      setDocError('Profile image must be a PNG, JPG, JPEG, or WEBP file.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setDocError('Profile image must be under 5 MB.');
      return;
    }
    try {
      const dataUrl = await compressAvatarImage(file);
      setDocForm((prev) => ({ ...prev, avatarUrl: dataUrl }));
      setDocError('');
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'Unable to load profile image.');
    }
  };

  const toggleDay = (day: string) => {
    setDocForm((prev) => ({
      ...prev,
      availableDays: prev.availableDays.includes(day)
        ? prev.availableDays.filter((d) => d !== day)
        : WEEKDAYS.filter((d) => d === day || prev.availableDays.includes(d)),
    }));
  };

  const handleSaveDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    setDocError('');
    setDirectorySuccess('');
    if (docForm.name.trim().length < 2) {
      setDocError('Doctor full name is required.');
      return;
    }
    if (!docForm.departmentId) {
      setDocError('Please select a medical department.');
      return;
    }
    const selectedDept = departments.find((d) => d.id === docForm.departmentId);
    if (!selectedDept) {
      setDocError('Please select a registered department from the database.');
      return;
    }
    if (docForm.specialty.trim().length < 2) {
      setDocError('Doctor specialization is required.');
      return;
    }
    if (docForm.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(docForm.email.trim())) {
      setDocError('Please enter a valid email address.');
      return;
    }
    const trimmedAvatar = docForm.avatarUrl.trim();
    if (
      trimmedAvatar &&
      !/^(https?:\/\/|\/)/.test(trimmedAvatar) &&
      !/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(trimmedAvatar)
    ) {
      setDocError('Profile image must be an uploaded image or a valid http(s) URL.');
      return;
    }
    if (docForm.availableDays.length === 0) {
      setDocError('Select at least one available working day.');
      return;
    }
    if (docForm.workingHoursEnd <= docForm.workingHoursStart) {
      setDocError('Working hours end time must be after the start time.');
      return;
    }

    const availability = formatAvailabilitySummary(
      docForm.availableDays,
      docForm.workingHoursStart,
      docForm.workingHoursEnd
    );
    const isActive = docForm.status !== 'Inactive' && docForm.status !== 'On Leave';

    setSavingDoc(true);
    try {
      if (editingDoc) {
        await updateDoctor(editingDoc.id, {
          name: docForm.name.trim(),
          specialty: docForm.specialty.trim(),
          departmentId: selectedDept.id,
          department: selectedDept.name,
          qualification: docForm.qualification.trim(),
          experienceYears: Number(docForm.experienceYears) || 0,
          phone: docForm.phone.trim(),
          email: docForm.email.trim(),
          consultationFee: Number(docForm.consultationFee) || 0,
          room: docForm.room.trim(),
          avatarUrl: trimmedAvatar || undefined,
          availableDays: docForm.availableDays,
          workingHoursStart: docForm.workingHoursStart,
          workingHoursEnd: docForm.workingHoursEnd,
          appointmentDuration: Number(docForm.appointmentDuration) || 30,
          availability,
          isActive,
          status: docForm.status,
        });
        const msg = `Doctor "${docForm.name.trim()}" updated under ${selectedDept.name}.`;
        setDirectorySuccess(msg);
        notify(msg);
      } else {
        const created = await addDoctor({
          id: docForm.id.trim() || undefined,
          name: docForm.name.trim(),
          specialty: docForm.specialty.trim(),
          departmentId: selectedDept.id,
          department: selectedDept.name,
          qualification: docForm.qualification.trim(),
          experienceYears: Number(docForm.experienceYears) || 0,
          phone: docForm.phone.trim(),
          email: docForm.email.trim(),
          consultationFee: Number(docForm.consultationFee) || 0,
          room: docForm.room.trim(),
          avatarUrl: trimmedAvatar || undefined,
          availableDays: docForm.availableDays,
          workingHoursStart: docForm.workingHoursStart,
          workingHoursEnd: docForm.workingHoursEnd,
          appointmentDuration: Number(docForm.appointmentDuration) || 30,
          availability,
          isActive,
          status: docForm.status,
        });
        const msg = `Doctor "${created.name}" registered under ${selectedDept.name} and available for appointment booking.`;
        setDirectorySuccess(msg);
        notify(msg);
      }
      setDocModalOpen(false);
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'Unable to save doctor record.');
    } finally {
      setSavingDoc(false);
    }
  };

  const handleToggleDoctorStatus = async (docItem: Doctor) => {
    const active = isDoctorActive(docItem);
    const nextStatus: Doctor['status'] = active ? 'Inactive' : 'Available';
    try {
      await updateDoctor(docItem.id, { status: nextStatus, isActive: !active });
      notify(`${docItem.name} marked ${nextStatus}.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update doctor status.', 'error');
    }
  };

  return (
    <div>
      <PageHeader
        title="Staff & Role Management"
        description="Configure role-based access control across Administrator, Receptionist, Doctor, Billing Staff, and Insurance Staff accounts."
        actions={
          <div className="flex items-center gap-1 p-1 segmented-dark rounded-xl">
            {([
              { id: 'staff', label: 'Staff Directory' },
              { id: 'roles', label: 'Permissions Matrix' },
              { id: 'doctors', label: 'Doctors & Depts' },
            ] as const).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap transition-all ${
                  tab === t.id
                    ? 'bg-gradient-to-r from-[#1769FF] to-[#00D9FF] text-[#F4F9FF] shadow-[0_0_14px_rgba(0,217,255,0.35)]'
                    : 'text-[#8BEAFF]/75 hover:text-[#F4F9FF] hover:bg-white/5'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        }
      />

      {tab === 'staff' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-semibold text-slate-600">
                  <th className="py-3 px-4 whitespace-nowrap">Name</th>
                  <th className="py-3 px-4 whitespace-nowrap">Email</th>
                  <th className="py-3 px-4 whitespace-nowrap">Department</th>
                  <th className="py-3 px-4 whitespace-nowrap">Role</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {staffList.map((s) => (
                  <tr key={s.uid} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-medium text-[#0B1F3A]">{s.displayName}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">{s.email}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">{s.department}</td>
                    <td className="py-3 px-4">
                      {canManageStaff ? (
                        <select
                          aria-label={`Role for ${s.displayName}`}
                          value={s.role}
                          onChange={(e) => updateStaffMemberRole(s.uid, e.target.value as StaffRole, s.status)}
                          className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-[#0B1F3A]"
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>{r}</option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-xs font-medium text-[#0891B2]">{s.role}</span>
                      )}
                    </td>
                    <td className="py-3 px-4"><StatusText status={s.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'roles' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-semibold text-slate-600">
                  <th className="py-3 px-4">Capability</th>
                  {ROLES.map((r) => (
                    <th key={r} className="py-3 px-3 text-center whitespace-nowrap">{r}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {MATRIX_ROWS.map((row) => (
                  <tr key={row.label}>
                    <td className="py-3 px-4 text-slate-700 font-medium">{row.label}</td>
                    {ROLES.map((r) => {
                      const allowed = row.check(r);
                      return (
                        <td key={r} className="py-3 px-3 text-center">
                          {allowed ? (
                            <Check className="w-4 h-4 text-emerald-600 mx-auto" aria-label="Allowed" />
                          ) : (
                            <Minus className="w-4 h-4 text-slate-300 mx-auto" aria-label="Restricted" />
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'doctors' && (
        <div className="space-y-5">
          {directoryError && <ErrorBanner message={directoryError} />}
          {directorySuccess && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/95 px-4 py-3 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{directorySuccess}</span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setActiveModule('appointments')}
                  className="font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                >
                  Open Book Appointment →
                </button>
                <button
                  type="button"
                  onClick={() => setDirectorySuccess('')}
                  className="text-emerald-700 hover:underline cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {/* Toolbar for Departments & Doctors Management */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-sky-100/85">
              <span>{activeDepartments.length} active departments</span>
              <span>·</span>
              <span>{doctors.filter((d) => isDoctorActive(d)).length} active physicians</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <SecondaryButton onClick={() => refreshDirectory()} disabled={loadingDirectory}>
                {loadingDirectory ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
                <span>Refresh</span>
              </SecondaryButton>
              {canManageStaff && (
                <>
                  {missingStandardCount > 0 && (
                    <SecondaryButton
                      onClick={handleSyncStandardDepartments}
                      disabled={syncingStandard}
                    >
                      {syncingStandard ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Sparkles className="w-4 h-4 text-[#0891B2]" />
                      )}
                      <span>Load {missingStandardCount} Standard Depts</span>
                    </SecondaryButton>
                  )}
                  <SecondaryButton onClick={openAddDept}>
                    <Building2 className="w-4 h-4" />
                    <span>Add Department</span>
                  </SecondaryButton>
                  <PrimaryButton onClick={openAddDoctor}>
                    <UserPlus className="w-4 h-4" />
                    <span>Add Doctor</span>
                  </PrimaryButton>
                </>
              )}
            </div>
          </div>

          <Card className="overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <div className="font-display text-sm font-semibold text-[#0B1F3A]">
                  Physician Roster
                </div>
                <span className="text-xs text-slate-500">
                  {filteredDoctors.length} of {doctors.length}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 sm:flex-none min-w-[180px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={doctorSearch}
                    onChange={(e) => setDoctorSearch(e.target.value)}
                    placeholder="Search doctor or specialty..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50/70 pl-8 pr-2.5 py-1.5 text-xs focus:bg-white focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                  />
                </div>
                <select
                  aria-label="Filter doctors by department"
                  value={doctorDeptFilter}
                  onChange={(e) => setDoctorDeptFilter(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#0B1F3A] max-w-[220px]"
                >
                  <option value="All">All Departments ({departments.length})</option>
                  {sortedDepartments.map((dept) => (
                    <option key={dept.id} value={dept.id}>
                      {dept.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {filteredDoctors.length === 0 ? (
              <EmptyState
                icon={UserPlus}
                title={doctors.length === 0 ? 'No doctors registered yet' : 'No matching doctors found'}
                description={
                  doctors.length === 0
                    ? 'Add a physician and assign an active department so they appear in the Book Appointment dropdown.'
                    : 'Try clearing the search query or selecting All Departments.'
                }
                action={
                  doctors.length === 0 && canManageStaff ? (
                    <PrimaryButton onClick={openAddDoctor}>
                      <Plus className="w-4 h-4" />
                      <span>Add Doctor</span>
                    </PrimaryButton>
                  ) : (
                    <SecondaryButton
                      onClick={() => {
                        setDoctorDeptFilter('All');
                        setDoctorSearch('');
                      }}
                    >
                      <span>Clear Filters</span>
                    </SecondaryButton>
                  )
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-semibold text-slate-600">
                      <th className="py-3 px-4 whitespace-nowrap">Doctor</th>
                      <th className="py-3 px-4 whitespace-nowrap">Department</th>
                      <th className="py-3 px-4 whitespace-nowrap">Specialty / Qual.</th>
                      <th className="py-3 px-4 whitespace-nowrap">Schedule / Suite</th>
                      <th className="py-3 px-4 whitespace-nowrap">Fee</th>
                      <th className="py-3 px-4 whitespace-nowrap">Status</th>
                      {canManageStaff && (
                        <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredDoctors.map((d) => {
                      const sched = getDoctorSchedule(d);
                      const availText =
                        d.availability ||
                        formatAvailabilitySummary(sched.days, sched.start, sched.end);
                      return (
                        <tr key={d.id} className="hover:bg-slate-50/60">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              {d.avatarUrl ? (
                                <img
                                  src={d.avatarUrl}
                                  alt={d.name}
                                  referrerPolicy="no-referrer"
                                  className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                                />
                              ) : (
                                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#1D4ED8]/15 to-[#06B6D4]/25 border border-blue-200/70 text-[#1D4ED8] text-xs font-semibold flex items-center justify-center shrink-0">
                                  {getInitials(d.name)}
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="font-medium text-[#0B1F3A] truncate">{d.name}</div>
                                <div className="font-mono text-[11px] text-slate-400">
                                  {d.id}
                                  {d.experienceYears ? ` · ${d.experienceYears} yrs exp` : ''}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-700">
                            <div className="font-medium text-[#0B1F3A]">{d.department}</div>
                            {d.departmentId && (
                              <div className="font-mono text-[10px] text-slate-400">{d.departmentId}</div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            <div className="font-medium text-[#0B1F3A]">{d.specialty}</div>
                            {d.qualification && (
                              <div className="text-[11px] text-slate-500">{d.qualification}</div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-500">
                            <div>{availText}</div>
                            <div className="text-[11px] text-slate-400">
                              {d.room || 'Suite TBD'} · {sched.durationMinutes} min slots
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-[#0B1F3A] tabular-nums whitespace-nowrap">
                            {d.consultationFee ? `$${d.consultationFee}` : '—'}
                          </td>
                          <td className="py-3 px-4">
                            <StatusText status={d.isActive === false ? 'Inactive' : d.status} />
                          </td>
                          {canManageStaff && (
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleToggleDoctorStatus(d)}
                                  className="text-[11px] font-medium text-[#1D4ED8] hover:underline px-1.5 cursor-pointer"
                                >
                                  {isDoctorActive(d) ? 'Deactivate' : 'Activate'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditDoctor(d)}
                                  aria-label={`Edit ${d.name}`}
                                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[#1D4ED8] cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteDoctor(d)}
                                  aria-label={`Delete ${d.name}`}
                                  className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-sm font-semibold text-[#F4F9FF]">
                Departments ({departments.length})
              </h2>
            </div>
            {departments.length === 0 ? (
              <Card>
                <EmptyState
                  icon={Building2}
                  title="No departments configured"
                  description="Load the 24 standard medical departments or create a custom department so doctors can be assigned."
                  action={
                    canManageStaff && (
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <PrimaryButton
                          onClick={handleSyncStandardDepartments}
                          disabled={syncingStandard}
                        >
                          {syncingStandard ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Sparkles className="w-4 h-4" />
                          )}
                          <span>Load 24 Standard Departments</span>
                        </PrimaryButton>
                        <SecondaryButton onClick={openAddDept}>
                          <Plus className="w-4 h-4" />
                          <span>Add Custom Department</span>
                        </SecondaryButton>
                      </div>
                    )
                  }
                />
              </Card>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {sortedDepartments.map((dept) => {
                  const deptActive = isDepartmentActive(dept);
                  const assignedDoctors = doctors.filter((docItem) =>
                    doctorMatchesDepartment(docItem, dept)
                  );
                  return (
                    <Card key={dept.id} className="p-4 flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-display text-sm font-semibold text-[#0B1F3A] truncate">
                              {dept.name}
                            </div>
                            <div className="font-mono text-[10px] text-slate-400">{dept.id}</div>
                          </div>
                          <StatusText status={deptActive ? 'Active' : 'Inactive'} />
                        </div>
                        {dept.description && (
                          <p className="text-xs text-slate-600 mt-2 line-clamp-2">{dept.description}</p>
                        )}
                        <div className="text-xs text-slate-600 mt-2">Head: {dept.head}</div>
                        <div className="font-mono text-[11px] text-slate-500 mt-1">
                          {dept.floor} · Ext {dept.extension || '—'} · {assignedDoctors.length} doctor{assignedDoctors.length === 1 ? '' : 's'}
                        </div>
                        {assignedDoctors.length > 0 && (
                          <div className="mt-2 pt-2 border-t border-slate-100 space-y-1">
                            {assignedDoctors.slice(0, 3).map((docItem) => (
                              <button
                                key={docItem.id}
                                type="button"
                                onClick={() => setDoctorDeptFilter(dept.id)}
                                className="w-full flex items-center justify-between gap-2 text-left text-[11px] text-slate-700 hover:text-[#1D4ED8] cursor-pointer"
                              >
                                <span className="truncate font-medium">{docItem.name}</span>
                                <span className="text-[10px] text-slate-400 truncate shrink-0">
                                  {docItem.specialty}
                                </span>
                              </button>
                            ))}
                            {assignedDoctors.length > 3 && (
                              <button
                                type="button"
                                onClick={() => setDoctorDeptFilter(dept.id)}
                                className="text-[10px] font-medium text-[#1D4ED8] hover:underline cursor-pointer"
                              >
                                +{assignedDoctors.length - 3} more doctors
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                      {canManageStaff && (
                        <div className="flex items-center justify-end gap-2 pt-2.5 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => handleToggleDeptStatus(dept)}
                            className="text-[11px] font-medium text-[#1D4ED8] hover:underline cursor-pointer"
                          >
                            {deptActive ? 'Deactivate' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditDept(dept)}
                            aria-label={`Edit ${dept.name}`}
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[#1D4ED8] cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteDept(dept)}
                            aria-label={`Delete ${dept.name}`}
                            className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add / Edit Department Modal */}
      <Modal
        open={deptModalOpen}
        onClose={() => setDeptModalOpen(false)}
        title={editingDept ? `Edit Department · ${editingDept.id}` : 'Add Department'}
        subtitle="Active departments automatically populate the Book Appointment dropdown."
      >
        <form onSubmit={handleSaveDept} className="space-y-4">
          {deptError && <ErrorBanner message={deptError} onDismiss={() => setDeptError('')} />}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Department ID">
              <input
                type="text"
                disabled={Boolean(editingDept)}
                value={deptForm.id}
                onChange={(e) => setDeptForm({ ...deptForm, id: e.target.value })}
                placeholder="Auto-generated (e.g. DEPT-CARD)"
                className={inputClass}
              />
            </Field>
            <Field label="Department Name" required>
              <input
                type="text"
                required
                value={deptForm.name}
                onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })}
                placeholder="e.g. Ophthalmology"
                className={inputClass}
              />
            </Field>
            <Field label="Head of Department" required>
              <input
                type="text"
                value={deptForm.head}
                onChange={(e) => setDeptForm({ ...deptForm, head: e.target.value })}
                placeholder="e.g. Dr. Anita Desai"
                className={inputClass}
              />
            </Field>
            <Field label="Floor / Wing" required>
              <input
                type="text"
                value={deptForm.floor}
                onChange={(e) => setDeptForm({ ...deptForm, floor: e.target.value })}
                placeholder="e.g. Wing D · Floor 2"
                className={inputClass}
              />
            </Field>
            <Field label="Extension">
              <input
                type="text"
                value={deptForm.extension}
                onChange={(e) => setDeptForm({ ...deptForm, extension: e.target.value })}
                placeholder="e.g. 2401"
                className={inputClass}
              />
            </Field>
            <Field label="Department Status" required>
              <select
                value={deptForm.status}
                onChange={(e) => setDeptForm({ ...deptForm, status: e.target.value as 'Active' | 'Inactive' })}
                className={inputClass}
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </Field>
          </div>

          <Field label="Description">
            <textarea
              rows={2}
              value={deptForm.description}
              onChange={(e) => setDeptForm({ ...deptForm, description: e.target.value })}
              placeholder="Brief overview of services handled by this department."
              className={inputClass}
            />
          </Field>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
            <SecondaryButton type="button" onClick={() => setDeptModalOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit" disabled={savingDept}>
              {savingDept && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{editingDept ? 'Save Department' : 'Create Department'}</span>
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Add / Edit Doctor Modal */}
      <Modal
        open={docModalOpen}
        onClose={() => setDocModalOpen(false)}
        title={editingDoc ? `Edit Doctor · ${editingDoc.id}` : 'Add Doctor'}
        subtitle="Assigned department and schedule immediately power appointment booking slots."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveDoctor} className="space-y-4">
          {docError && <ErrorBanner message={docError} onDismiss={() => setDocError('')} />}

          {missingStandardCount > 0 && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/90 px-3.5 py-2.5 text-xs text-[#0B1F3A] flex flex-wrap items-center justify-between gap-2">
              <span>
                {departments.length === 0
                  ? 'No departments loaded yet. Load all 24 standard medical departments into the database.'
                  : `${missingStandardCount} of 24 standard medical departments are not yet loaded.`}
              </span>
              {canManageStaff && (
                <button
                  type="button"
                  disabled={syncingStandard}
                  onClick={handleSyncStandardDepartments}
                  className="inline-flex items-center gap-1 font-semibold text-[#1D4ED8] hover:underline disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {syncingStandard && <Loader2 className="w-3 h-3 animate-spin" />}
                  <span>Load All 24 Departments</span>
                </button>
              )}
            </div>
          )}

          {/* Doctor Profile Image Upload / URL Preview */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 rounded-xl border border-slate-200/85 bg-slate-50/60 p-3.5">
            <div className="relative shrink-0">
              {docForm.avatarUrl ? (
                <img
                  src={docForm.avatarUrl}
                  alt={docForm.name || 'Doctor profile preview'}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-2xl object-cover border border-slate-200 shadow-sm bg-white"
                />
              ) : (
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#1D4ED8]/15 to-[#06B6D4]/25 border border-blue-200/70 text-[#1D4ED8] font-display text-lg font-bold flex items-center justify-center">
                  {getInitials(docForm.name)}
                </div>
              )}
              {docForm.avatarUrl && (
                <button
                  type="button"
                  aria-label="Remove doctor profile image"
                  onClick={() => setDocForm((prev) => ({ ...prev, avatarUrl: '' }))}
                  className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center shadow cursor-pointer hover:bg-rose-700"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
            <div className="flex-1 min-w-0 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[#0B1F3A]">Doctor Profile Image</div>
                  <div className="text-[11px] text-slate-500">Upload PNG/JPG/WEBP (auto-resized) or paste an image URL.</div>
                </div>
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#1D4ED8] hover:border-[#38BDF8] cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Photo</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/jpg,image/webp"
                    onChange={handleAvatarUpload}
                    className="sr-only"
                  />
                </label>
              </div>
              <input
                type="url"
                value={docForm.avatarUrl.startsWith('data:') ? '' : docForm.avatarUrl}
                onChange={(e) => setDocForm((prev) => ({ ...prev, avatarUrl: e.target.value }))}
                placeholder={
                  docForm.avatarUrl.startsWith('data:')
                    ? 'Uploaded photo ready (paste URL to replace)'
                    : 'https://example.com/doctor-photo.jpg'
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#071530] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#06B6D4]/20"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Doctor Full Name" required>
              <input
                type="text"
                required
                value={docForm.name}
                onChange={(e) => setDocForm({ ...docForm, name: e.target.value })}
                placeholder="e.g. Dr. Sameer Khan"
                className={inputClass}
              />
            </Field>
            <Field label="Medical Department" required>
              <SearchableDepartmentSelect
                departments={departments}
                value={docForm.departmentId}
                required
                placeholder="Select Medical Department"
                ariaLabel="Medical Department"
                onChange={(deptId) => {
                  setDocForm((prev) => ({ ...prev, departmentId: deptId }));
                  setDocError('');
                }}
              />
            </Field>
            <Field label="Specialization" required>
              <input
                type="text"
                required
                value={docForm.specialty}
                onChange={(e) => setDocForm({ ...docForm, specialty: e.target.value })}
                placeholder="e.g. Retinal Surgery"
                className={inputClass}
              />
            </Field>
            <Field label="Experience (Years)">
              <input
                type="number"
                min={0}
                max={80}
                value={docForm.experienceYears}
                onChange={(e) => setDocForm({ ...docForm, experienceYears: Number(e.target.value) })}
                className={inputClass}
              />
            </Field>
            <Field label="Email Address">
              <input
                type="email"
                value={docForm.email}
                onChange={(e) => setDocForm({ ...docForm, email: e.target.value })}
                placeholder="doctor@hospital.example"
                className={inputClass}
              />
            </Field>
            <Field label="Phone Number">
              <input
                type="tel"
                value={docForm.phone}
                onChange={(e) => setDocForm({ ...docForm, phone: e.target.value })}
                placeholder="+1 (555) 000-0000"
                className={inputClass}
              />
            </Field>
            <Field label="Consultation Fee ($)">
              <input
                type="number"
                min={0}
                max={100000}
                value={docForm.consultationFee}
                onChange={(e) => setDocForm({ ...docForm, consultationFee: Number(e.target.value) })}
                className={inputClass}
              />
            </Field>
            <Field label="Qualification">
              <input
                type="text"
                value={docForm.qualification}
                onChange={(e) => setDocForm({ ...docForm, qualification: e.target.value })}
                placeholder="e.g. MBBS, MD"
                className={inputClass}
              />
            </Field>
            <Field label="Doctor ID">
              <input
                type="text"
                disabled={Boolean(editingDoc)}
                value={docForm.id}
                onChange={(e) => setDocForm({ ...docForm, id: e.target.value })}
                placeholder="Auto-generated (e.g. DOC-107)"
                className={inputClass}
              />
            </Field>
            <Field label="Suite / Room">
              <input
                type="text"
                value={docForm.room}
                onChange={(e) => setDocForm({ ...docForm, room: e.target.value })}
                placeholder="e.g. Suite 205"
                className={inputClass}
              />
            </Field>
            <Field label="Working Hours Start" required>
              <input
                type="time"
                value={docForm.workingHoursStart}
                onChange={(e) => setDocForm({ ...docForm, workingHoursStart: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="Working Hours End" required>
              <input
                type="time"
                value={docForm.workingHoursEnd}
                onChange={(e) => setDocForm({ ...docForm, workingHoursEnd: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="Slot Duration (min)" required>
              <select
                value={docForm.appointmentDuration}
                onChange={(e) => setDocForm({ ...docForm, appointmentDuration: Number(e.target.value) })}
                className={inputClass}
              >
                <option value={15}>15 minutes</option>
                <option value={20}>20 minutes</option>
                <option value={30}>30 minutes</option>
                <option value={45}>45 minutes</option>
                <option value={60}>60 minutes</option>
              </select>
            </Field>
            <Field label="Active / Inactive Status" required>
              <select
                value={docForm.status}
                onChange={(e) => setDocForm({ ...docForm, status: e.target.value as Doctor['status'] })}
                className={inputClass}
              >
                <option value="Available">Available (Active)</option>
                <option value="In Clinic">In Clinic (Active)</option>
                <option value="On Leave">On Leave (Unavailable)</option>
                <option value="Inactive">Inactive</option>
              </select>
            </Field>
          </div>

          <Field label="Available Days" required>
            <div className="flex flex-wrap gap-2">
              {WEEKDAYS.map((day) => {
                const checked = docForm.availableDays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleDay(day)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all cursor-pointer ${
                      checked
                        ? 'bg-gradient-to-r from-[#1D4ED8] to-[#0891B2] border-transparent text-white shadow-sm'
                        : 'bg-white border-slate-200 text-slate-600 hover:border-[#38BDF8]'
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </Field>

          <Field label="Available Time Slots Preview">
            {doctorSlotPreview.length === 0 ? (
              <p className="text-[11px] text-amber-700 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2">
                Set an end time after the start time to preview generated appointment slots.
              </p>
            ) : (
              <div className="rounded-xl border border-slate-200/85 bg-slate-50/60 p-3">
                <div className="flex flex-wrap gap-1.5">
                  {doctorSlotPreview.map((slot) => (
                    <span
                      key={slot}
                      className="rounded-md border border-blue-200/70 bg-white px-2 py-1 font-mono text-[11px] text-[#0B1F3A] tabular-nums"
                    >
                      {slot}
                    </span>
                  ))}
                </div>
                <p className="mt-1.5 text-[10px] text-slate-500">
                  {doctorSlotPreview.length} bookable {docForm.appointmentDuration}-min slot{doctorSlotPreview.length === 1 ? '' : 's'} per active day (12:00–13:00 lunch break excluded automatically).
                </p>
              </div>
            )}
          </Field>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
            <SecondaryButton type="button" onClick={() => setDocModalOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit" disabled={savingDoc || departments.length === 0}>
              {savingDoc && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{editingDoc ? 'Save Doctor' : 'Register Doctor'}</span>
            </PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
