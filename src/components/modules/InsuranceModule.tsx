import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Shield, Trash2 } from 'lucide-react';
import { useMediAdmin } from '../../context/MediAdminContext';
import { formatCurrency } from '../../lib/utils';
import { ROLE_PERMISSIONS, type InsuranceRecord, type InsuranceStatus } from '../../types';
import {
  Card,
  EmptyState,
  Field,
  inputClass,
  KpiCard,
  Modal,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  StatusText,
} from '../ui/Primitives';

export function InsuranceModule() {
  const {
    patients,
    insuranceRecords,
    activeRole,
    addInsurance,
    updateInsurance,
    deleteInsurance,
    createApprovalRequest,
    notify,
  } = useMediAdmin();

  const canManage = ROLE_PERMISSIONS[activeRole].canManageInsurance;
  const isAdmin = activeRole === 'Administrator';

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<InsuranceRecord | null>(null);
  const [formError, setFormError] = useState('');

  const [form, setForm] = useState({
    patientId: '',
    provider: '',
    policyNumber: '',
    planType: 'PPO Standard',
    validFrom: '2026-01-01',
    validUntil: '2026-12-31',
    coverageLimit: 200000,
    copay: 35,
    status: 'Pending' as InsuranceStatus,
    pendingDocs: '',
    reviewerNotes: '',
  });

  const stats = useMemo(() => ({
    total: insuranceRecords.length,
    verified: insuranceRecords.filter((i) => i.status === 'Verified').length,
    pending: insuranceRecords.filter((i) => i.status === 'Pending' || i.status === 'Under Review').length,
    rejected: insuranceRecords.filter((i) => i.status === 'Rejected').length,
  }), [insuranceRecords]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return insuranceRecords.filter((i) => {
      if (statusFilter !== 'All' && i.status !== statusFilter) return false;
      if (!q) return true;
      return (
        i.patientName.toLowerCase().includes(q) ||
        i.patientId.toLowerCase().includes(q) ||
        i.provider.toLowerCase().includes(q) ||
        i.policyNumber.toLowerCase().includes(q)
      );
    });
  }, [insuranceRecords, search, statusFilter]);

  const openAdd = () => {
    setEditing(null);
    setFormError('');
    setForm({
      patientId: patients[0]?.id || '',
      provider: '',
      policyNumber: '',
      planType: 'PPO Standard',
      validFrom: '2026-01-01',
      validUntil: '2026-12-31',
      coverageLimit: 200000,
      copay: 35,
      status: 'Pending',
      pendingDocs: '',
      reviewerNotes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (rec: InsuranceRecord) => {
    setEditing(rec);
    setFormError('');
    setForm({
      patientId: rec.patientId,
      provider: rec.provider,
      policyNumber: rec.policyNumber,
      planType: rec.planType || 'PPO Standard',
      validFrom: rec.validFrom,
      validUntil: rec.validUntil,
      coverageLimit: rec.coverageLimit || 0,
      copay: rec.copay || 0,
      status: rec.status,
      pendingDocs: rec.pendingDocs || '',
      reviewerNotes: rec.reviewerNotes || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const patient = patients.find((p) => p.id === form.patientId);
    if (!patient) return setFormError('Please select a patient.');
    if (!form.provider.trim() || !form.policyNumber.trim()) {
      return setFormError('Provider and policy number are required.');
    }

    if (editing) {
      await updateInsurance(editing.id, {
        ...form,
        patientName: patient.fullName,
      });
      notify(`Updated insurance record ${editing.policyNumber}.`);
    } else {
      await addInsurance({
        ...form,
        patientName: patient.fullName,
      });
      notify(`Added ${form.provider} policy for ${patient.fullName}.`);
    }
    setModalOpen(false);
  };

  const handleRequestReview = async (rec: InsuranceRecord) => {
    await createApprovalRequest({
      requestedAction: 'Verify Insurance Policy Exception',
      module: 'insurance',
      entityId: rec.id,
      reason: `Manual review requested for ${rec.provider} (${rec.policyNumber}) — status: ${rec.status}.`,
      aiExplanation: `Policy belongs to ${rec.patientName} (${rec.patientId}). Pending docs: ${rec.pendingDocs || 'None listed'}.`,
      payloadSummary: `${rec.provider} · ${rec.policyNumber} · Valid until ${rec.validUntil}`,
    });
    notify('Escalated to Human Approval Center.', 'info');
  };

  return (
    <div>
      <PageHeader
        title="Insurance Management"
        description="Track payer policies, validity windows, outstanding verification documents, and eligibility statuses."
        actions={
          canManage && (
            <PrimaryButton onClick={openAdd}>
              <Plus className="w-4 h-4" />
              <span>Add Insurance Policy</span>
            </PrimaryButton>
          )
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <KpiCard label="Total Policies" value={stats.total} meta="Registered payers" tone="navy" />
        <KpiCard label="Verified" value={stats.verified} meta="Active eligibility" tone="emerald" />
        <KpiCard label="Pending / Under Review" value={stats.pending} meta="Awaiting verification" tone="amber" />
        <KpiCard label="Rejected / Expired" value={stats.rejected} meta="Requires patient follow-up" tone="rose" />
      </div>

      <Card className="p-4 mb-5 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search patient, provider, or policy number..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50/60 pl-9 pr-3 py-2 text-sm focus:bg-white focus:border-[#2563EB] focus:outline-none"
          />
        </div>
        <select
          aria-label="Filter by verification status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
        >
          <option value="All">All Statuses</option>
          <option value="Pending">Pending</option>
          <option value="Under Review">Under Review</option>
          <option value="Verified">Verified</option>
          <option value="Rejected">Rejected</option>
        </select>
      </Card>

      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState
            icon={Shield}
            title="No insurance records found"
            description="Add a policy to begin payer verification tracking."
            action={canManage && <PrimaryButton onClick={openAdd}><Plus className="w-4 h-4" /><span>Add Policy</span></PrimaryButton>}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-semibold text-slate-600">
                  <th className="py-3 px-4 whitespace-nowrap">Patient</th>
                  <th className="py-3 px-4 whitespace-nowrap">Provider & Plan</th>
                  <th className="py-3 px-4 whitespace-nowrap">Policy Number</th>
                  <th className="py-3 px-4 whitespace-nowrap">Validity</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Copay</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#0B1F3A]">{r.patientName}</div>
                      <div className="font-mono text-xs text-slate-400">{r.patientId}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-[#0B1F3A] font-medium">{r.provider}</div>
                      <div className="text-xs text-slate-500">
                        {r.planType || 'Standard'}
                        {r.pendingDocs ? ` · Missing: ${r.pendingDocs}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#1D4ED8] whitespace-nowrap">{r.policyNumber}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {r.validFrom} → {r.validUntil}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-right text-[#0B1F3A] tabular-nums whitespace-nowrap">
                      {formatCurrency(r.copay || 0)}
                    </td>
                    <td className="py-3 px-4"><StatusText status={r.status} /></td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {canManage && r.status !== 'Verified' && (
                          <SecondaryButton
                            onClick={() => updateInsurance(r.id, { status: 'Verified', pendingDocs: '' })}
                            className="py-1 px-2 text-xs"
                          >
                            Verify
                          </SecondaryButton>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRequestReview(r)}
                          className="text-xs font-medium text-[#1D4ED8] hover:underline px-1.5 cursor-pointer"
                        >
                          Escalate
                        </button>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => openEdit(r)}
                            aria-label={`Edit ${r.policyNumber}`}
                            className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => deleteInsurance(r.id)}
                            aria-label={`Delete ${r.policyNumber}`}
                            className="p-1.5 text-slate-400 hover:text-rose-700 cursor-pointer"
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

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Policy · ${editing.policyNumber}` : 'Add Insurance Policy'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && <div className="rounded-lg bg-rose-50 border border-rose-200 p-2.5 text-xs text-rose-700">{formError}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Patient" required>
              <select
                value={form.patientId}
                onChange={(e) => setForm({ ...form, patientId: e.target.value })}
                className={inputClass}
              >
                <option value="">Select patient...</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>{p.id} — {p.fullName}</option>
                ))}
              </select>
            </Field>
            <Field label="Verification Status" required>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as InsuranceStatus })}
                className={inputClass}
              >
                <option value="Pending">Pending</option>
                <option value="Under Review">Under Review</option>
                <option value="Verified">Verified</option>
                <option value="Rejected">Rejected</option>
              </select>
            </Field>
            <Field label="Insurance Provider" required>
              <input
                type="text"
                value={form.provider}
                onChange={(e) => setForm({ ...form, provider: e.target.value })}
                placeholder="e.g. BlueCross Horizon"
                className={inputClass}
              />
            </Field>
            <Field label="Policy Number" required>
              <input
                type="text"
                value={form.policyNumber}
                onChange={(e) => setForm({ ...form, policyNumber: e.target.value })}
                placeholder="e.g. BCH-9920141"
                className={inputClass}
              />
            </Field>
            <Field label="Plan Type">
              <input
                type="text"
                value={form.planType}
                onChange={(e) => setForm({ ...form, planType: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="Copay (USD)">
              <input
                type="number"
                min={0}
                value={form.copay}
                onChange={(e) => setForm({ ...form, copay: Number(e.target.value) })}
                className={inputClass}
              />
            </Field>
            <Field label="Valid From" required>
              <input
                type="date"
                value={form.validFrom}
                onChange={(e) => setForm({ ...form, validFrom: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field label="Valid Until" required>
              <input
                type="date"
                value={form.validUntil}
                onChange={(e) => setForm({ ...form, validUntil: e.target.value })}
                className={inputClass}
              />
            </Field>
          </div>
          <Field label="Pending Documentation">
            <input
              type="text"
              value={form.pendingDocs}
              onChange={(e) => setForm({ ...form, pendingDocs: e.target.value })}
              placeholder="e.g. Back of insurance card, pre-auth form"
              className={inputClass}
            />
          </Field>
          <Field label="Reviewer Notes">
            <textarea
              rows={2}
              value={form.reviewerNotes}
              onChange={(e) => setForm({ ...form, reviewerNotes: e.target.value })}
              className={inputClass}
            />
          </Field>
          <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
            <SecondaryButton type="button" onClick={() => setModalOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit">{editing ? 'Save Policy' : 'Add Policy'}</PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
