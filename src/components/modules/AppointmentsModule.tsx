import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { useMediAdmin } from '../../context/MediAdminContext';
import { offsetDateISO, todayISO } from '../../data/seedData';
import {
  APPOINTMENT_STATUS_FILTER_OPTIONS,
  doctorMatchesDepartment,
  filterAppointments,
  formatDoctorOptionLabel,
  generateDoctorSlotsForDate,
  getWeekdayForDate,
  isDepartmentActive,
  isDoctorActive,
  isDoctorAvailableOnDate,
} from '../../lib/scheduling';
import {
  APPOINTMENT_SLOTS,
  ROLE_PERMISSIONS,
  type Appointment,
  type AppointmentStatus,
  type AppointmentType,
} from '../../types';
import {
  Card,
  EmptyState,
  Field,
  inputClass,
  Modal,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  StatusText,
} from '../ui/Primitives';

export function AppointmentsModule() {
  const {
    patients,
    doctors,
    departments,
    appointments,
    activeRole,
    settings,
    loadingDirectory,
    directoryError,
    refreshDirectory,
    navigateToDoctorsAndDepts,
    addAppointment,
    updateAppointment,
    deleteAppointment,
    createApprovalRequest,
    notify,
  } = useMediAdmin();

  const canManage = ROLE_PERMISSIONS[activeRole].canManageAppointments;
  const isAdmin = activeRole === 'Administrator';
  const today = todayISO();

  const [viewMode, setViewMode] = useState<'table' | 'day' | 'week' | 'month'>('table');
  const [selectedDate, setSelectedDate] = useState(today);
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('All');
  const [doctorFilter, setDoctorFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  // Auto-refresh live departments, doctors, and appointments on mount so newly registered records appear immediately
  useEffect(() => {
    refreshDirectory().catch(() => undefined);
  }, [refreshDirectory]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Appointment | null>(null);
  const [conflictApt, setConflictApt] = useState<Appointment | null>(null);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    patientId: '',
    departmentId: '',
    department: '',
    doctorId: '',
    doctorName: '',
    date: today,
    time: '',
    type: 'Consultation' as AppointmentType,
    reason: '',
    status: 'Scheduled' as AppointmentStatus,
    notes: '',
  });

  // Active departments directly from database (no hardcoded fallback records)
  const activeDepartments = useMemo(() => {
    const active = departments.filter((d) => isDepartmentActive(d));
    if (
      editing &&
      editing.department &&
      !active.some(
        (d) =>
          (editing.departmentId && d.id === editing.departmentId) ||
          d.name.trim().toLowerCase() === editing.department.trim().toLowerCase()
      )
    ) {
      const legacyMatch = departments.find(
        (d) =>
          (editing.departmentId && d.id === editing.departmentId) ||
          d.name.trim().toLowerCase() === editing.department.trim().toLowerCase()
      );
      if (legacyMatch) return [...active, legacyMatch];
    }
    return active;
  }, [departments, editing]);

  // Currently selected Department record
  const selectedDepartmentObj = useMemo(() => {
    if (!form.departmentId && !form.department) return null;
    return (
      departments.find(
        (d) =>
          (form.departmentId && d.id === form.departmentId) ||
          (form.department && d.name.trim().toLowerCase() === form.department.trim().toLowerCase())
      ) || null
    );
  }, [departments, form.departmentId, form.department]);

  // All doctors assigned to selected department (for informative empty/unavailable notices)
  const doctorsInDepartment = useMemo(() => {
    if (!form.departmentId && !form.department) return [];
    return doctors.filter((doc) =>
      doctorMatchesDepartment(doc, selectedDepartmentObj, form.departmentId, form.department)
    );
  }, [doctors, selectedDepartmentObj, form.departmentId, form.department]);

  // Only active doctors assigned to the selected department AND available on the selected date
  const selectableDoctors = useMemo(() => {
    if (!form.departmentId && !form.department) return [];
    return doctorsInDepartment.filter((doc) => {
      if (!isDoctorActive(doc)) return false;
      const avail = isDoctorAvailableOnDate(doc, form.date);
      return avail.available;
    });
  }, [doctorsInDepartment, form.departmentId, form.department, form.date]);

  // Helpful context when doctors exist in the department but are inactive or off on selected date
  const unavailableDoctorSummary = useMemo(() => {
    if (!form.departmentId && !form.department) return '';
    if (doctorsInDepartment.length === 0) return '';
    const inactiveCount = doctorsInDepartment.filter((d) => !isDoctorActive(d)).length;
    const offDayDocs = doctorsInDepartment.filter(
      (d) => isDoctorActive(d) && !isDoctorAvailableOnDate(d, form.date).available
    );
    const weekday = getWeekdayForDate(form.date);
    const parts: string[] = [];
    if (offDayDocs.length > 0 && weekday) {
      parts.push(
        `${offDayDocs.length} active doctor${offDayDocs.length === 1 ? '' : 's'} not scheduled on ${weekday}`
      );
    }
    if (inactiveCount > 0) {
      parts.push(`${inactiveCount} inactive/on leave hidden`);
    }
    return parts.join(' · ');
  }, [doctorsInDepartment, form.departmentId, form.department, form.date]);

  // Selected doctor object resolved from live DB list
  const selectedDoctorObj = useMemo(() => {
    if (!form.doctorId && !form.doctorName) return null;
    return (
      doctors.find(
        (d) =>
          (form.doctorId && d.id === form.doctorId) ||
          (form.doctorName && d.name === form.doctorName)
      ) || null
    );
  }, [doctors, form.doctorId, form.doctorName]);

  // Compute dynamic available & booked slots from selected doctor's schedule & existing bookings
  const slotInfo = useMemo(
    () => generateDoctorSlotsForDate(selectedDoctorObj, form.date, appointments, editing?.id),
    [selectedDoctorObj, form.date, appointments, editing?.id]
  );

  // Sorted live departments from database (contains all 24 standard departments + any custom admin departments)
  const sortedDepartments = useMemo(
    () => [...departments].sort((a, b) => a.name.localeCompare(b.name)),
    [departments]
  );

  // Selected department object for the filter toolbar
  const filterDepartmentObj = useMemo(() => {
    if (deptFilter === 'All') return null;
    return departments.find((d) => d.id === deptFilter) || null;
  }, [departments, deptFilter]);

  // Filter toolbar doctor options: all registered doctors when All Departments selected, else doctors in that department
  const toolbarDoctors = useMemo(() => {
    const scoped =
      deptFilter === 'All'
        ? doctors
        : doctors.filter((doc) =>
            doctorMatchesDepartment(doc, filterDepartmentObj, deptFilter, filterDepartmentObj?.name)
          );
    return [...scoped].sort((a, b) => a.name.localeCompare(b.name));
  }, [doctors, deptFilter, filterDepartmentObj]);

  // Reset department filter if the selected department is deleted from the database
  useEffect(() => {
    if (deptFilter === 'All' || loadingDirectory) return;
    if (!departments.some((d) => d.id === deptFilter)) {
      setDeptFilter('All');
    }
  }, [deptFilter, departments, loadingDirectory]);

  // Reset doctor filter if the selected doctor is deleted or no longer matches the selected department
  useEffect(() => {
    if (doctorFilter === 'All' || loadingDirectory) return;
    if (!toolbarDoctors.some((d) => d.id === doctorFilter)) {
      setDoctorFilter('All');
    }
  }, [doctorFilter, toolbarDoctors, loadingDirectory]);

  // Keep selected doctor valid if date or department changes invalidate the doctor
  useEffect(() => {
    if (!modalOpen || editing) return;
    if (!form.doctorId && !form.doctorName) return;
    const stillValid = selectableDoctors.some(
      (d) => (form.doctorId && d.id === form.doctorId) || d.name === form.doctorName
    );
    if (!stillValid) {
      setForm((prev) => ({ ...prev, doctorId: '', doctorName: '', time: '' }));
      setConflictApt(null);
    }
  }, [modalOpen, editing, selectableDoctors, form.doctorId, form.doctorName]);

  // Clear previously selected time slot if doctor changes or slot no longer exists on that date
  useEffect(() => {
    if (!modalOpen) return;
    if (!form.time) return;
    if (!selectedDoctorObj || !slotInfo.available || !slotInfo.slots.includes(form.time)) {
      setForm((prev) => (prev.time ? { ...prev, time: '' } : prev));
    }
  }, [modalOpen, selectedDoctorObj, slotInfo.available, slotInfo.slots, form.time]);

  const hasActiveFilters =
    search.trim().length > 0 || deptFilter !== 'All' || doctorFilter !== 'All' || statusFilter !== 'All';

  const clearFilters = () => {
    setSearch('');
    setDeptFilter('All');
    setDoctorFilter('All');
    setStatusFilter('All');
  };

  const filtered = useMemo(
    () =>
      filterAppointments(appointments, departments, doctors, {
        search,
        deptFilter,
        doctorFilter,
        statusFilter,
      }),
    [appointments, departments, doctors, search, deptFilter, doctorFilter, statusFilter]
  );

  const weekDates = useMemo(() => Array.from({ length: 7 }, (_, i) => offsetDateISO(i)), []);

  const monthDates = useMemo(() => {
    const ref = new Date(`${selectedDate}T12:00:00Z`);
    const year = ref.getUTCFullYear();
    const month = ref.getUTCMonth();
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    return Array.from({ length: daysInMonth }, (_, i) => {
      const d = new Date(Date.UTC(year, month, i + 1));
      return d.toISOString().slice(0, 10);
    });
  }, [selectedDate]);

  const monthLabel = useMemo(() => {
    const ref = new Date(`${selectedDate}T12:00:00Z`);
    return ref.toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  }, [selectedDate]);

  const shiftMonth = (delta: number) => {
    const ref = new Date(`${selectedDate}T12:00:00Z`);
    ref.setUTCMonth(ref.getUTCMonth() + delta);
    setSelectedDate(ref.toISOString().slice(0, 10));
  };

  const openBook = (prefillDate?: string, prefillTime?: string) => {
    setEditing(null);
    setConflictApt(null);
    setFormError('');
    setForm({
      patientId: patients[0]?.id || '',
      departmentId: '',
      department: '',
      doctorId: '',
      doctorName: '',
      date: prefillDate || selectedDate,
      time: prefillTime || '',
      type: 'Consultation',
      reason: '',
      status: 'Scheduled',
      notes: '',
    });
    setModalOpen(true);
    refreshDirectory().catch(() => undefined);
  };

  const openReschedule = (apt: Appointment) => {
    const matchedDept = departments.find(
      (d) =>
        (apt.departmentId && d.id === apt.departmentId) ||
        d.name.trim().toLowerCase() === apt.department.trim().toLowerCase()
    );
    const matchedDoc = doctors.find(
      (d) => (apt.doctorId && d.id === apt.doctorId) || d.name === apt.doctorName
    );
    setEditing(apt);
    setConflictApt(null);
    setFormError('');
    setForm({
      patientId: apt.patientId,
      departmentId: matchedDept?.id || apt.departmentId || '',
      department: matchedDept?.name || apt.department,
      doctorId: matchedDoc?.id || apt.doctorId || '',
      doctorName: matchedDoc?.name || apt.doctorName,
      date: apt.date,
      time: apt.time,
      type: apt.type,
      reason: apt.reason,
      status: apt.status === 'Scheduled' || apt.status === 'Confirmed' ? 'Rescheduled' : apt.status,
      notes: apt.notes || '',
    });
    setModalOpen(true);
    refreshDirectory().catch(() => undefined);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const patient = patients.find((p) => p.id === form.patientId);
    if (!patient) {
      setFormError('Please select a registered patient.');
      return;
    }
    if (!selectedDepartmentObj) {
      setFormError('Please select an active department from the database.');
      return;
    }
    if (!editing && !isDepartmentActive(selectedDepartmentObj)) {
      setFormError('The selected department is inactive. Choose an active department.');
      return;
    }
    if (!selectedDoctorObj) {
      setFormError('Please select an available doctor for the chosen department.');
      return;
    }
    if (!isDoctorActive(selectedDoctorObj)) {
      setFormError(`${selectedDoctorObj.name} is currently inactive or on leave and cannot be booked.`);
      return;
    }
    if (!form.date) {
      setFormError('Please choose an appointment date.');
      return;
    }
    const availCheck = isDoctorAvailableOnDate(selectedDoctorObj, form.date);
    if (!availCheck.available) {
      setFormError(availCheck.reason || `${selectedDoctorObj.name} is unavailable on ${form.date}.`);
      return;
    }
    if (!form.time || !slotInfo.slots.includes(form.time)) {
      setFormError('Please select an available time slot.');
      return;
    }
    if (form.reason.trim().length < 3) {
      setFormError('Please enter a brief reason for the visit.');
      return;
    }

    const existingConflict = appointments.find((a) => {
      if (a.id === editing?.id) return false;
      if (a.date !== form.date || a.time !== form.time || a.status === 'Cancelled') return false;
      if (a.doctorId && selectedDoctorObj.id) return a.doctorId === selectedDoctorObj.id;
      return a.doctorName === selectedDoctorObj.name;
    });
    if (existingConflict) {
      setConflictApt(existingConflict);
      return;
    }

    setSubmitting(true);
    try {
      if (editing) {
        await updateAppointment(editing.id, {
          departmentId: selectedDepartmentObj.id,
          department: selectedDepartmentObj.name,
          doctorId: selectedDoctorObj.id,
          doctorName: selectedDoctorObj.name,
          date: form.date,
          time: form.time,
          type: form.type,
          reason: form.reason.trim(),
          status: form.status,
          notes: form.notes.trim(),
        });
        notify(`Appointment ${editing.id} updated.`);
      } else {
        const created = await addAppointment({
          patientId: patient.id,
          patientName: patient.fullName,
          departmentId: selectedDepartmentObj.id,
          department: selectedDepartmentObj.name,
          doctorId: selectedDoctorObj.id,
          doctorName: selectedDoctorObj.name,
          date: form.date,
          time: form.time,
          type: form.type,
          reason: form.reason.trim(),
          status: form.status,
          notes: form.notes.trim(),
        });
        notify(`Booked ${created.id} for ${patient.fullName} with ${selectedDoctorObj.name}.`);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save appointment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEscalateConflict = async () => {
    if (!conflictApt) return;
    await createApprovalRequest({
      requestedAction: 'Override Appointment Conflict',
      module: 'appointments',
      entityId: conflictApt.id,
      reason: `Requested ${form.date} at ${form.time} with ${form.doctorName} overlaps ${conflictApt.id}.`,
      aiExplanation: `Double-booking conflict detected for ${form.doctorName} (${form.date} ${form.time}). Sent to Administrator review per facility policy.`,
      payloadSummary: `Patient: ${form.patientId} | Doctor: ${form.doctorName} | Slot: ${form.date} ${form.time}`,
    });
    notify('Conflict override request submitted to Approval Center.', 'info');
    setModalOpen(false);
  };

  const handleCancel = async (apt: Appointment) => {
    if (settings.requireApprovalForCancellations && !isAdmin) {
      await createApprovalRequest({
        requestedAction: 'Approve Appointment Cancellation',
        module: 'appointments',
        entityId: apt.id,
        reason: `Cancellation requested by ${activeRole} for ${apt.patientName}.`,
        aiExplanation: 'Policy requires Administrator sign-off before cancelling scheduled appointments.',
        payloadSummary: `${apt.id} · ${apt.patientName} · ${apt.date} ${apt.time}`,
      });
      notify('Cancellation request routed for Administrator approval.', 'info');
      return;
    }
    await updateAppointment(apt.id, { status: 'Cancelled' });
    notify(`Appointment ${apt.id} cancelled.`);
  };

  const canConfirmBooking =
    Boolean(form.patientId) &&
    Boolean(selectedDepartmentObj) &&
    Boolean(selectedDoctorObj) &&
    slotInfo.available &&
    Boolean(form.time) &&
    !loadingDirectory &&
    !submitting;

  return (
    <div>
      <PageHeader
        title="Appointment Management"
        description="Schedule, reschedule, and track appointments across departments with live slot availability and automated conflict detection."
        actions={
          <>
            <div className="flex items-center gap-1 p-1 glass-panel rounded-xl">
              {(['table', 'day', 'week', 'month'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setViewMode(m)}
                  className={`relative px-3.5 py-1.5 text-xs font-semibold rounded-lg capitalize transition-colors cursor-pointer whitespace-nowrap ${
                    viewMode === m ? 'text-white' : 'text-slate-600 hover:text-[#1D4ED8]'
                  }`}
                >
                  {viewMode === m && (
                    <motion.span
                      layoutId="apt-view-pill"
                      transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-gradient-to-r from-[#1D4ED8] to-[#0891B2] shadow-sm"
                    />
                  )}
                  <span className="relative">{m}</span>
                </button>
              ))}
            </div>
            {canManage && (
              <PrimaryButton onClick={() => openBook()}>
                <Plus className="w-4 h-4" />
                <span>Book Appointment</span>
              </PrimaryButton>
            )}
          </>
        }
      />

      {/* Filter Toolbar */}
      <Card className="p-4 mb-5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search appointment ID, patient, doctor, or department..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/60 pl-9 pr-3 py-2 text-sm focus:bg-white focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
            />
          </div>
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
            <select
              aria-label="Filter by department"
              value={deptFilter}
              onChange={(e) => {
                setDeptFilter(e.target.value);
                setDoctorFilter('All');
              }}
              className="min-w-[170px] max-w-full sm:max-w-[230px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#0B1F3A] truncate"
            >
              <option value="All">
                {loadingDirectory && sortedDepartments.length === 0
                  ? 'Loading departments...'
                  : 'All Departments'}
              </option>
              {sortedDepartments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by doctor"
              value={doctorFilter}
              onChange={(e) => setDoctorFilter(e.target.value)}
              className="min-w-[170px] max-w-full sm:max-w-[280px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#0B1F3A] truncate"
            >
              <option value="All">
                {loadingDirectory && toolbarDoctors.length === 0
                  ? 'Loading doctors...'
                  : 'All Doctors'}
              </option>
              {toolbarDoctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {formatDoctorOptionLabel(d)}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-w-[140px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#0B1F3A]"
            >
              <option value="All">All Statuses</option>
              {APPOINTMENT_STATUS_FILTER_OPTIONS.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={loadingDirectory}
              onClick={() => refreshDirectory()}
              title="Refresh departments, doctors, and appointments"
              aria-label="Refresh departments, doctors, and appointments"
              className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:border-[#2563EB] hover:text-[#1D4ED8] disabled:opacity-50 transition-colors cursor-pointer shrink-0"
            >
              <RefreshCw className={`w-4 h-4 ${loadingDirectory ? 'animate-spin' : ''}`} />
            </button>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="text-xs font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap cursor-pointer shrink-0 px-1"
              >
                Clear
              </button>
            )}
          </div>
        </div>
        {directoryError && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {directoryError}
          </div>
        )}
      </Card>

      {/* Views */}
      {viewMode === 'table' && (
        <Card className="overflow-hidden">
          {filtered.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="No appointments found"
              description="Appointments will appear here when patients book consultations."
              action={
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  {hasActiveFilters && (
                    <SecondaryButton onClick={clearFilters}>Clear Filters</SecondaryButton>
                  )}
                  {canManage && (
                    <PrimaryButton onClick={() => openBook()}>
                      <Plus className="w-4 h-4" />
                      <span>Book Appointment</span>
                    </PrimaryButton>
                  )}
                </div>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-semibold text-slate-600">
                    <th className="py-3 px-4 whitespace-nowrap">ID</th>
                    <th className="py-3 px-4 whitespace-nowrap">Patient</th>
                    <th className="py-3 px-4 whitespace-nowrap">Doctor / Department</th>
                    <th className="py-3 px-4 whitespace-nowrap">Date & Time</th>
                    <th className="py-3 px-4 whitespace-nowrap">Type</th>
                    <th className="py-3 px-4 whitespace-nowrap">Status</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filtered.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono text-xs font-medium text-[#1D4ED8] whitespace-nowrap">{a.id}</td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#0B1F3A]">{a.patientName}</div>
                        <div className="font-mono text-xs text-slate-400">{a.patientId}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-[#0B1F3A]">{a.doctorName}</div>
                        <div className="text-xs text-slate-500">{a.department}</div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs tabular-nums whitespace-nowrap text-[#0B1F3A]">
                        <div>{a.date}</div>
                        <div className="text-slate-500">{a.time}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">{a.type}</td>
                      <td className="py-3 px-4"><StatusText status={a.status} /></td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {(canManage || activeRole === 'Doctor') && a.status !== 'Completed' && a.status !== 'Cancelled' && a.status !== 'Rejected' && (
                            <SecondaryButton
                              onClick={() => updateAppointment(a.id, { status: 'Completed' })}
                              className="py-1 px-2 text-xs"
                            >
                              Complete
                            </SecondaryButton>
                          )}
                          {canManage && a.status !== 'Completed' && (
                            <SecondaryButton onClick={() => openReschedule(a)} className="py-1 px-2 text-xs">
                              Reschedule
                            </SecondaryButton>
                          )}
                          {canManage && a.status !== 'Cancelled' && a.status !== 'Completed' && a.status !== 'Rejected' && (
                            <button
                              type="button"
                              onClick={() => handleCancel(a)}
                              className="text-xs font-medium text-rose-700 hover:underline px-1.5 cursor-pointer"
                            >
                              Cancel
                            </button>
                          )}
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => deleteAppointment(a.id)}
                              aria-label={`Delete ${a.id}`}
                              className="p-1 text-slate-400 hover:text-rose-700 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {viewMode === 'day' && (
        <Card className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="font-display text-sm font-semibold text-[#0B1F3A]">Daily Slot Board</h2>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-mono"
            />
          </div>
          <div className="divide-y divide-slate-100">
            {APPOINTMENT_SLOTS.map((slot) => {
              const slotApts = filtered.filter((a) => a.date === selectedDate && a.time === slot);
              return (
                <div key={slot} className="py-2.5 flex items-start gap-4">
                  <div className="w-16 font-mono text-xs font-semibold text-slate-500 pt-1 shrink-0 tabular-nums">
                    {slot}
                  </div>
                  <div className="flex-1 flex flex-wrap items-center gap-2.5">
                    {slotApts.length === 0 ? (
                      canManage ? (
                        <button
                          type="button"
                          onClick={() => openBook(selectedDate, slot)}
                          className="text-xs text-slate-400 hover:text-[#1D4ED8] hover:underline cursor-pointer"
                        >
                          Available · Click to book
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">Open slot</span>
                      )
                    ) : (
                      slotApts.map((a) => (
                        <div
                          key={a.id}
                          className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs min-w-[260px]"
                        >
                          <div>
                            <div className="font-semibold text-[#0B1F3A]">{a.patientName}</div>
                            <div className="text-slate-500">{a.doctorName} · {a.department}</div>
                          </div>
                          <StatusText status={a.status} />
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {viewMode === 'week' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-7 gap-3">
          {weekDates.map((d) => {
            const dayApts = filtered.filter((a) => a.date === d);
            const isToday = d === today;
            return (
              <Card key={d} className={`p-3.5 ${isToday ? 'border-[#2563EB]' : ''}`}>
                <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-2.5">
                  <span className={`font-mono text-xs font-semibold tabular-nums ${isToday ? 'text-[#1D4ED8]' : 'text-[#0B1F3A]'}`}>
                    {d.slice(5)}
                  </span>
                  <span className="text-[11px] text-slate-400">{dayApts.length}</span>
                </div>
                <div className="space-y-2">
                  {dayApts.length === 0 ? (
                    <div className="text-[11px] text-slate-400 py-3">No bookings</div>
                  ) : (
                    dayApts.map((a) => (
                      <div key={a.id} className="rounded-md bg-slate-50 border border-slate-100 p-2 text-[11px]">
                        <div className="font-mono font-semibold text-[#1D4ED8]">{a.time}</div>
                        <div className="font-medium text-[#0B1F3A] truncate">{a.patientName}</div>
                        <div className="text-slate-500 truncate">{a.department}</div>
                      </div>
                    ))
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {viewMode === 'month' && (
        <Card className="p-5 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="Previous month"
                className="rounded-xl border border-slate-200 bg-white/80 p-2 text-[#071530] hover:border-[#38BDF8] hover:text-[#1D4ED8] transition-all cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <h2 className="font-display text-base font-semibold text-[#071530] min-w-[160px] text-center">
                {monthLabel}
              </h2>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="Next month"
                className="rounded-xl border border-slate-200 bg-white/80 p-2 text-[#071530] hover:border-[#38BDF8] hover:text-[#1D4ED8] transition-all cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white/85 px-3 py-1.5 text-xs font-mono focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <AnimatePresence mode="wait">
            <motion.div
              key={monthLabel}
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2.5"
            >
              {monthDates.map((d) => {
                const count = filtered.filter((a) => a.date === d).length;
                const isToday = d === today;
                const isSelected = d === selectedDate;
                return (
                  <motion.button
                    key={d}
                    type="button"
                    whileHover={{ y: -2, scale: 1.02 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => {
                      setSelectedDate(d);
                      setViewMode('day');
                    }}
                    className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${
                      isToday
                        ? 'border-[#06B6D4] bg-gradient-to-br from-blue-50/90 to-cyan-50/80 shadow-[0_6px_18px_rgba(6,182,212,0.18)]'
                        : isSelected
                        ? 'border-[#2563EB] bg-blue-50/60'
                        : 'border-slate-200/75 bg-white/70 hover:bg-white hover:border-[#38BDF8]/60 hover:shadow-md'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-semibold text-[#071530] tabular-nums">
                        {d.slice(8)}
                      </span>
                      {isToday && (
                        <span className="w-2 h-2 rounded-full bg-gradient-to-r from-[#1D4ED8] to-[#06B6D4]" />
                      )}
                    </div>
                    <div
                      className={`mt-2 text-[11px] font-medium ${
                        count > 0 ? 'text-[#1D4ED8]' : 'text-slate-400'
                      }`}
                    >
                      {count > 0 ? `${count} booked` : 'Open'}
                    </div>
                  </motion.button>
                );
              })}
            </motion.div>
          </AnimatePresence>
        </Card>
      )}

      {/* Book / Reschedule Modal — existing UI, layout, styling & colors preserved */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Reschedule ${editing.id}` : 'Book Appointment'}
        subtitle="Conflicts are checked automatically against the selected doctor's existing slots."
      >
        <form onSubmit={handleSave} className="space-y-4">
          {directoryError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {directoryError}
            </div>
          )}

          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {formError}
            </div>
          )}

          {conflictApt && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 space-y-2">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Schedule Conflict Detected</span>
              </div>
              <p>
                {form.doctorName} already has <strong>{conflictApt.id}</strong> ({conflictApt.patientName}) at{' '}
                {form.date} {form.time}. Choose another open slot or escalate for Administrator approval.
              </p>
              <button
                type="button"
                onClick={handleEscalateConflict}
                className="font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
              >
                Submit Human Approval Request for Override →
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Patient" required>
              <select
                value={form.patientId}
                disabled={Boolean(editing)}
                onChange={(e) => setForm({ ...form, patientId: e.target.value })}
                className={inputClass}
              >
                <option value="">Select patient...</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.id} — {p.fullName}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Department" required>
              <div className="relative">
                <select
                  value={form.departmentId}
                  disabled={loadingDirectory}
                  onChange={(e) => {
                    const deptId = e.target.value;
                    const deptObj = departments.find((d) => d.id === deptId);
                    setForm({
                      ...form,
                      departmentId: deptId,
                      department: deptObj?.name || '',
                      doctorId: '',
                      doctorName: '',
                      time: '',
                    });
                    setConflictApt(null);
                    setFormError('');
                  }}
                  className={inputClass}
                >
                  {loadingDirectory ? (
                    <option value="">Loading departments...</option>
                  ) : activeDepartments.length === 0 ? (
                    <option value="">
                      {departments.length === 0
                        ? 'No departments available'
                        : 'No active departments available'}
                    </option>
                  ) : (
                    <>
                      <option value="">Select department...</option>
                      {activeDepartments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </>
                  )}
                </select>
                {loadingDirectory && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1D4ED8] absolute right-8 top-1/2 -translate-y-1/2 pointer-events-none" />
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                {!loadingDirectory && activeDepartments.length === 0 ? (
                  <div className="text-[11px] text-amber-700 space-y-1">
                    <p>
                      {departments.length === 0
                        ? 'No departments exist in the database yet.'
                        : `${departments.length} department${departments.length === 1 ? '' : 's'} exist, but all are currently Inactive.`}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setModalOpen(false);
                        navigateToDoctorsAndDepts(isAdmin && departments.length === 0);
                      }}
                      className="inline-flex items-center gap-1 font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>
                        {departments.length === 0
                          ? 'Add Department (Staff & Roles → Doctors & Depts)'
                          : 'Manage Departments (Staff & Roles → Doctors & Depts)'}
                      </span>
                    </button>
                  </div>
                ) : (
                  <span className="text-[11px] text-slate-400">
                    {activeDepartments.length} active department{activeDepartments.length === 1 ? '' : 's'} loaded
                  </span>
                )}
                <button
                  type="button"
                  disabled={loadingDirectory}
                  onClick={() => refreshDirectory()}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1D4ED8] hover:underline disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <RefreshCw className={`w-3 h-3 ${loadingDirectory ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>
            </Field>
            <Field label="Doctor" required>
              <select
                value={form.doctorId}
                disabled={loadingDirectory || !form.departmentId || selectableDoctors.length === 0}
                onChange={(e) => {
                  const docId = e.target.value;
                  const docObj = doctors.find((d) => d.id === docId);
                  setForm({
                    ...form,
                    doctorId: docId,
                    doctorName: docObj?.name || '',
                    time: '',
                  });
                  setConflictApt(null);
                  setFormError('');
                }}
                className={inputClass}
              >
                {loadingDirectory ? (
                  <option value="">Loading doctors...</option>
                ) : !form.departmentId ? (
                  <option value="">Select a department first...</option>
                ) : selectableDoctors.length === 0 ? (
                  <option value="">No doctors available for this date</option>
                ) : (
                  <>
                    <option value="">Select doctor...</option>
                    {selectableDoctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} — {d.specialty}
                      </option>
                    ))}
                  </>
                )}
              </select>
              {!loadingDirectory && form.departmentId && selectableDoctors.length === 0 && (
                <div className="mt-1 text-[11px] text-amber-700 space-y-1">
                  <p>
                    {doctorsInDepartment.length === 0
                      ? `No doctors are assigned to ${selectedDepartmentObj?.name || 'this department'} yet.`
                      : `No doctors available on ${form.date}. ${unavailableDoctorSummary}.`}
                  </p>
                  {doctorsInDepartment.length === 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setModalOpen(false);
                        navigateToDoctorsAndDepts(false);
                      }}
                      className="inline-flex items-center gap-1 font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                    >
                      <span>Assign Doctor under Doctors & Depts →</span>
                    </button>
                  )}
                </div>
              )}
              {!loadingDirectory && form.departmentId && selectableDoctors.length > 0 && unavailableDoctorSummary && (
                <p className="mt-1 text-[11px] text-slate-500">{unavailableDoctorSummary}.</p>
              )}
            </Field>
            <Field label="Appointment Type" required>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as AppointmentType })}
                className={inputClass}
              >
                <option value="Consultation">Consultation</option>
                <option value="Follow-Up">Follow-Up</option>
                <option value="Procedure">Procedure</option>
                <option value="Screening">Screening</option>
                <option value="Telehealth">Telehealth</option>
              </select>
            </Field>
            <Field label="Date" required>
              <input
                type="date"
                value={form.date}
                onChange={(e) => {
                  setForm({ ...form, date: e.target.value });
                  setConflictApt(null);
                  setFormError('');
                }}
                className={inputClass}
              />
            </Field>
            <Field label="Status" required>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as AppointmentStatus })}
                className={inputClass}
              >
                <option value="Pending">Pending</option>
                <option value="Scheduled">Scheduled</option>
                <option value="Confirmed">Confirmed</option>
                <option value="Rescheduled">Rescheduled</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
                <option value="Rejected">Rejected</option>
              </select>
            </Field>
          </div>

          <Field label="Available Time Slot" required>
            {!selectedDoctorObj ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3 text-xs text-slate-500">
                Select a department and doctor to load available time slots for {form.date}.
              </div>
            ) : !slotInfo.available ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-3 text-xs text-amber-800">
                {slotInfo.unavailableReason || `${selectedDoctorObj.name} is not available on ${form.date}.`}
              </div>
            ) : slotInfo.slots.length === 0 ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-3 text-xs text-amber-800">
                No time slots are configured within {selectedDoctorObj.name}&apos;s working hours.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-5 gap-1.5">
                  {slotInfo.slots.map((slot) => {
                    const taken = slotInfo.bookedSlots.has(slot);
                    const selected = form.time === slot;
                    return (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => {
                          setForm({ ...form, time: slot });
                          setConflictApt(null);
                          setFormError('');
                        }}
                        className={`rounded-xl py-2 text-xs font-mono tabular-nums border transition-all duration-150 cursor-pointer ${
                          selected
                            ? 'bg-gradient-to-r from-[#1D4ED8] to-[#0891B2] border-transparent text-white shadow-[0_6px_16px_rgba(29,78,216,0.3)] scale-[1.03]'
                            : taken
                            ? 'bg-rose-50/90 border-rose-200 text-rose-700'
                            : 'bg-white/90 border-slate-200 text-[#071530] hover:border-[#06B6D4] hover:bg-cyan-50/50 hover:shadow-sm'
                        }`}
                      >
                        {slot}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  {slotInfo.openSlots.length} of {slotInfo.slots.length} open ({slotInfo.durationMinutes}-min slots · {slotInfo.workingHoursLabel}). Highlighted slots indicate existing bookings for {selectedDoctorObj.name}.
                </p>
              </>
            )}
          </Field>

          <Field label="Reason for Visit" required>
            <input
              type="text"
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder="e.g. Follow-up administrative review"
              className={inputClass}
            />
          </Field>
          <Field label="Administrative Notes">
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Optional check-in or pre-auth notes"
              className={inputClass}
            />
          </Field>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
            <SecondaryButton type="button" onClick={() => setModalOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit" disabled={!canConfirmBooking}>
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{editing ? 'Save Reschedule' : 'Confirm Booking'}</span>
            </PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
