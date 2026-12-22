import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Pencil, Plus, Search, Trash2, Users } from 'lucide-react';
import { useMediAdmin } from '../../context/MediAdminContext';
import { formatCurrency, formatDate } from '../../lib/utils';
import { ROLE_PERMISSIONS, type Gender, type Patient, type RegistrationStatus } from '../../types';
import {
  Card,
  DangerButton,
  Drawer,
  EmptyState,
  Field,
  inputClass,
  Modal,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  StatusText,
} from '../ui/Primitives';

interface PatientFormState {
  fullName: string;
  dateOfBirth: string;
  gender: Gender;
  phone: string;
  email: string;
  address: string;
  emergencyContact: string;
  registrationStatus: RegistrationStatus;
  insuranceSummary: string;
}

const emptyForm: PatientFormState = {
  fullName: '',
  dateOfBirth: '1992-01-15',
  gender: 'Female',
  phone: '',
  email: '',
  address: '',
  emergencyContact: '',
  registrationStatus: 'Active',
  insuranceSummary: 'Pending Verification',
};

export function PatientsModule() {
  const {
    patients,
    appointments,
    insuranceRecords,
    bills,
    documents,
    activeRole,
    globalSearch,
    selectedPatientId,
    setSelectedPatientId,
    addPatient,
    updatePatient,
    deletePatient,
    notify,
  } = useMediAdmin();

  const canManage = ROLE_PERMISSIONS[activeRole].canManagePatients;
  const isAdmin = activeRole === 'Administrator';

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [genderFilter, setGenderFilter] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Patient | null>(null);
  const [form, setForm] = useState<PatientFormState>(emptyForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [detailTab, setDetailTab] = useState<'personal' | 'appointments' | 'insurance' | 'billing'>('personal');

  useEffect(() => {
    if (globalSearch && !search) setSearch(globalSearch);
  }, [globalSearch, search]);

  const filtered = useMemo(() => {
    const q = (search || globalSearch).trim().toLowerCase();
    return patients.filter((p) => {
      if (statusFilter !== 'All' && p.registrationStatus !== statusFilter) return false;
      if (genderFilter !== 'All' && p.gender !== genderFilter) return false;
      if (!q) return true;
      return (
        p.id.toLowerCase().includes(q) ||
        p.fullName.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q)
      );
    });
  }, [patients, search, globalSearch, statusFilter, genderFilter]);

  const activePatient = useMemo(
    () => patients.find((p) => p.id === selectedPatientId) || null,
    [patients, selectedPatientId]
  );

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setErrors({});
    setModalOpen(true);
  };

  const openEdit = (p: Patient) => {
    setEditing(p);
    setForm({
      fullName: p.fullName,
      dateOfBirth: p.dateOfBirth,
      gender: p.gender,
      phone: p.phone,
      email: p.email,
      address: p.address,
      emergencyContact: p.emergencyContact,
      registrationStatus: p.registrationStatus,
      insuranceSummary: p.insuranceSummary || '',
    });
    setErrors({});
    setModalOpen(true);
  };

  const validate = (): boolean => {
    const next: Record<string, string> = {};
    if (form.fullName.trim().length < 2) next.fullName = 'Full name is required (min 2 characters).';
    if (!form.dateOfBirth) next.dateOfBirth = 'Date of birth is required.';
    if (form.phone.trim().length < 7) next.phone = 'Valid phone number is required.';
    if (!form.email.includes('@')) next.email = 'Valid email address is required.';
    if (form.address.trim().length < 5) next.address = 'Mailing address is required.';
    if (form.emergencyContact.trim().length < 4) next.emergencyContact = 'Emergency contact is required.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setSubmitting(true);
    try {
      if (editing) {
        await updatePatient(editing.id, form);
        notify(`Updated patient ${editing.id} (${form.fullName}).`);
      } else {
        const created = await addPatient(form);
        notify(`Registered patient ${created.id} (${created.fullName}).`);
      }
      setModalOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save patient.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Patient Management"
        description="Register new patients, maintain administrative contact profiles, and review linked appointments, insurance, and billing records."
        actions={
          canManage && (
            <PrimaryButton onClick={openCreate}>
              <Plus className="w-4 h-4" />
              <span>Register Patient</span>
            </PrimaryButton>
          )
        }
      />

      {/* Search & Filters */}
      <Card className="p-4 mb-5 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by patient ID, name, phone, or email..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50/60 pl-9 pr-3 py-2 text-sm focus:bg-white focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
          />
        </div>
        <select
          aria-label="Filter by registration status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#0B1F3A]"
        >
          <option value="All">All Statuses</option>
          <option value="Active">Active</option>
          <option value="Pending Review">Pending Review</option>
          <option value="Incomplete">Incomplete</option>
          <option value="Inactive">Inactive</option>
        </select>
        <select
          aria-label="Filter by gender"
          value={genderFilter}
          onChange={(e) => setGenderFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#0B1F3A]"
        >
          <option value="All">All Genders</option>
          <option value="Female">Female</option>
          <option value="Male">Male</option>
          <option value="Non-Binary">Non-Binary</option>
          <option value="Prefer Not to Say">Prefer Not to Say</option>
        </select>
      </Card>

      {/* Patient Directory Table */}
      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No matching patients"
            description="Adjust your search or register a new synthetic patient record."
            action={
              canManage && (
                <PrimaryButton onClick={openCreate}>
                  <Plus className="w-4 h-4" />
                  <span>Register First Patient</span>
                </PrimaryButton>
              )
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/80 bg-gradient-to-r from-[#F4F8FF]/90 to-[#EEF2FF]/70 text-[12px] font-semibold text-slate-600">
                  <th className="py-3 px-4 whitespace-nowrap">Patient ID</th>
                  <th className="py-3 px-4 whitespace-nowrap">Full Name</th>
                  <th className="py-3 px-4 whitespace-nowrap">Contact</th>
                  <th className="py-3 px-4 whitespace-nowrap">DOB / Gender</th>
                  <th className="py-3 px-4 whitespace-nowrap">Registered</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100/80 text-sm">
                {filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-sky-50/55 transition-colors">
                    <td className="py-3 px-4 font-mono text-[13px] font-medium text-[#1D4ED8] tabular-nums whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPatientId(p.id);
                          setDetailTab('personal');
                        }}
                        className="hover:underline cursor-pointer"
                      >
                        {p.id}
                      </button>
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPatientId(p.id);
                          setDetailTab('personal');
                        }}
                        className="font-medium text-[#0B1F3A] hover:text-[#1D4ED8] text-left cursor-pointer"
                      >
                        {p.fullName}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      <div>{p.phone}</div>
                      <div className="text-slate-400">{p.email}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap font-mono tabular-nums">
                      {p.dateOfBirth} <span className="font-sans text-slate-400">· {p.gender}</span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 font-mono tabular-nums whitespace-nowrap">
                      {p.registrationDate}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={p.registrationStatus} />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <SecondaryButton
                          onClick={() => {
                            setSelectedPatientId(p.id);
                            setDetailTab('personal');
                          }}
                          className="py-1 px-2.5 text-xs"
                        >
                          Profile
                        </SecondaryButton>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            aria-label={`Edit ${p.fullName}`}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#0B1F3A] cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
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

      {/* Register / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Patient · ${editing.id}` : 'Register New Patient'}
        subtitle="Patient ID is generated automatically for new records. Synthetic demonstration data only."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Full Name" required error={errors.fullName}>
              <input
                type="text"
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                placeholder="e.g. Rahul Kumar"
                className={inputClass}
              />
            </Field>
            <Field label="Date of Birth" required error={errors.dateOfBirth}>
              <input
                type="date"
                value={form.dateOfBirth}
                onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="Gender" required>
              <select
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value as Gender })}
                className={inputClass}
              >
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Non-Binary">Non-Binary</option>
                <option value="Prefer Not to Say">Prefer Not to Say</option>
              </select>
            </Field>
            <Field label="Registration Status" required>
              <select
                value={form.registrationStatus}
                onChange={(e) => setForm({ ...form, registrationStatus: e.target.value as RegistrationStatus })}
                className={inputClass}
              >
                <option value="Active">Active</option>
                <option value="Pending Review">Pending Review</option>
                <option value="Incomplete">Incomplete</option>
                <option value="Inactive">Inactive</option>
              </select>
            </Field>
            <Field label="Phone Number" required error={errors.phone}>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+1 (555) 201-4400"
                className={inputClass}
              />
            </Field>
            <Field label="Email Address" required error={errors.email}>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="patient@example.com"
                className={inputClass}
              />
            </Field>
          </div>
          <Field label="Address" required error={errors.address}>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="Street, City, State, ZIP"
              className={inputClass}
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Emergency Contact" required error={errors.emergencyContact}>
              <input
                type="text"
                value={form.emergencyContact}
                onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })}
                placeholder="Name · Phone"
                className={inputClass}
              />
            </Field>
            <Field label="Insurance Summary">
              <input
                type="text"
                value={form.insuranceSummary}
                onChange={(e) => setForm({ ...form, insuranceSummary: e.target.value })}
                placeholder="Provider · Status"
                className={inputClass}
              />
            </Field>
          </div>
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
            <SecondaryButton type="button" onClick={() => setModalOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit" disabled={submitting}>
              {submitting ? 'Saving...' : editing ? 'Save Changes' : 'Register Patient'}
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Patient Details Drawer */}
      <Drawer
        open={Boolean(activePatient)}
        onClose={() => setSelectedPatientId(null)}
        title={activePatient ? `${activePatient.fullName} · ${activePatient.id}` : 'Patient Profile'}
        subtitle={activePatient ? `Registered ${formatDate(activePatient.registrationDate)} · ${activePatient.registrationStatus}` : ''}
      >
        {activePatient && (
          <div>
            {/* Segmented tabs with animated sliding indicator */}
            <div className="flex items-center gap-1 p-1 bg-slate-100/90 border border-slate-200/70 rounded-xl mb-5 overflow-x-auto">
              {(['personal', 'appointments', 'insurance', 'billing'] as const).map((tab) => {
                const active = detailTab === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setDetailTab(tab)}
                    className={`relative flex-1 px-3 py-1.5 text-xs font-medium rounded-lg capitalize transition-colors whitespace-nowrap cursor-pointer ${
                      active ? 'text-white' : 'text-slate-600 hover:text-[#0B1F3A]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="patient-drawer-tab"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-lg bg-gradient-to-r from-[#1D4ED8] to-[#0891B2] shadow-[0_6px_14px_-4px_rgba(29,78,216,0.45)]"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">{tab}</span>
                  </button>
                );
              })}
            </div>

            {detailTab === 'personal' && (
              <div className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div className="border-b border-slate-100 pb-3">
                    <div className="text-xs text-slate-500">Patient ID</div>
                    <div className="font-mono font-semibold text-[#1D4ED8] mt-0.5">{activePatient.id}</div>
                  </div>
                  <div className="border-b border-slate-100 pb-3">
                    <div className="text-xs text-slate-500">Registration Status</div>
                    <div className="mt-0.5"><StatusText status={activePatient.registrationStatus} /></div>
                  </div>
                  <div className="border-b border-slate-100 pb-3">
                    <div className="text-xs text-slate-500">Date of Birth</div>
                    <div className="font-mono text-[#0B1F3A] mt-0.5">{activePatient.dateOfBirth}</div>
                  </div>
                  <div className="border-b border-slate-100 pb-3">
                    <div className="text-xs text-slate-500">Gender</div>
                    <div className="text-[#0B1F3A] mt-0.5">{activePatient.gender}</div>
                  </div>
                  <div className="border-b border-slate-100 pb-3">
                    <div className="text-xs text-slate-500">Phone</div>
                    <div className="text-[#0B1F3A] mt-0.5">{activePatient.phone}</div>
                  </div>
                  <div className="border-b border-slate-100 pb-3">
                    <div className="text-xs text-slate-500">Email</div>
                    <div className="text-[#0B1F3A] mt-0.5">{activePatient.email}</div>
                  </div>
                  <div className="sm:col-span-2 border-b border-slate-100 pb-3">
                    <div className="text-xs text-slate-500">Address</div>
                    <div className="text-[#0B1F3A] mt-0.5">{activePatient.address}</div>
                  </div>
                  <div className="sm:col-span-2 border-b border-slate-100 pb-3">
                    <div className="text-xs text-slate-500">Emergency Contact</div>
                    <div className="text-[#0B1F3A] mt-0.5">{activePatient.emergencyContact}</div>
                  </div>
                  <div className="sm:col-span-2 pb-1">
                    <div className="text-xs text-slate-500">Linked Documents</div>
                    <div className="text-[#0B1F3A] mt-0.5 font-mono text-xs">
                      {documents.filter((d) => d.patientId === activePatient.id).length} files uploaded
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-4 border-t border-slate-200">
                  {canManage ? (
                    <SecondaryButton onClick={() => openEdit(activePatient)}>
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit Record</span>
                    </SecondaryButton>
                  ) : (
                    <span className="text-xs text-slate-400">Read-only under {activeRole} role</span>
                  )}
                  {isAdmin && (
                    <DangerButton
                      onClick={async () => {
                        await deletePatient(activePatient.id);
                        setSelectedPatientId(null);
                      }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Patient</span>
                    </DangerButton>
                  )}
                </div>
              </div>
            )}

            {detailTab === 'appointments' && (
              <div className="divide-y divide-slate-100">
                {appointments.filter((a) => a.patientId === activePatient.id).length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-500">No appointments recorded for this patient.</p>
                ) : (
                  appointments
                    .filter((a) => a.patientId === activePatient.id)
                    .map((a) => (
                      <div key={a.id} className="py-3 flex items-start justify-between gap-4">
                        <div>
                          <div className="text-sm font-medium text-[#0B1F3A]">
                            {a.department} · {a.doctorName}
                          </div>
                          <div className="text-xs text-slate-500 font-mono mt-0.5">
                            {a.id} · {a.date} at {a.time} · {a.type}
                          </div>
                          <p className="text-xs text-slate-600 mt-1">{a.reason}</p>
                        </div>
                        <StatusText status={a.status} />
                      </div>
                    ))
                )}
              </div>
            )}

            {detailTab === 'insurance' && (
              <div className="divide-y divide-slate-100">
                {insuranceRecords.filter((i) => i.patientId === activePatient.id).length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-500">No insurance records on file.</p>
                ) : (
                  insuranceRecords
                    .filter((i) => i.patientId === activePatient.id)
                    .map((i) => (
                      <div key={i.id} className="py-3 flex items-start justify-between gap-4">
                        <div>
                          <div className="text-sm font-medium text-[#0B1F3A]">
                            {i.provider} · {i.planType || 'Standard Plan'}
                          </div>
                          <div className="text-xs text-slate-500 font-mono mt-0.5">
                            Policy {i.policyNumber} · Valid {i.validFrom} to {i.validUntil}
                          </div>
                          {i.pendingDocs && (
                            <p className="text-xs text-amber-700 mt-1">Pending: {i.pendingDocs}</p>
                          )}
                        </div>
                        <StatusText status={i.status} />
                      </div>
                    ))
                )}
              </div>
            )}

            {detailTab === 'billing' && (
              <div className="divide-y divide-slate-100">
                {bills.filter((b) => b.patientId === activePatient.id).length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-500">No billing invoices issued.</p>
                ) : (
                  bills
                    .filter((b) => b.patientId === activePatient.id)
                    .map((b) => (
                      <div key={b.id} className="py-3 flex items-start justify-between gap-4">
                        <div>
                          <div className="text-sm font-medium text-[#0B1F3A]">{b.serviceName}</div>
                          <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                            {b.invoiceNumber} · Total {formatCurrency(b.amount)} · Balance {formatCurrency(b.balance)}
                          </div>
                        </div>
                        <StatusText status={b.status} />
                      </div>
                    ))
                )}
              </div>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
}
