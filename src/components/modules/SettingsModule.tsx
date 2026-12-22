import React, { useState } from 'react';
import { Database, Download, RotateCcw, ShieldCheck } from 'lucide-react';
import { useMediAdmin } from '../../context/MediAdminContext';
import { firebaseProjectMeta } from '../../lib/firebase';
import { downloadTextFile } from '../../lib/utils';
import { Card, Field, inputClass, PageHeader, PrimaryButton, SecondaryButton } from '../ui/Primitives';

export function SettingsModule() {
  const {
    mode,
    activeRole,
    settings,
    saveSettings,
    patients,
    appointments,
    insuranceRecords,
    bills,
    loadSampleDataToFirestore,
    resetDemoSandbox,
    notify,
  } = useMediAdmin();

  const isAdmin = activeRole === 'Administrator';
  const [facilityName, setFacilityName] = useState(settings.facilityName);
  const [threshold, setThreshold] = useState(settings.approvalBillThreshold);
  const [reqConflict, setReqConflict] = useState(settings.requireApprovalForConflicts);
  const [reqCancel, setReqCancel] = useState(settings.requireApprovalForCancellations);
  const [reqDoc, setReqDoc] = useState(settings.requireApprovalForDocVerify);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveSettings({
      facilityName: facilityName.trim() || settings.facilityName,
      approvalBillThreshold: Number(threshold) || 1000,
      requireApprovalForConflicts: reqConflict,
      requireApprovalForCancellations: reqCancel,
      requireApprovalForDocVerify: reqDoc,
    });
  };

  const handleExportBackup = () => {
    downloadTextFile(
      'mediadmin_backup.json',
      JSON.stringify({ exportedAt: new Date().toISOString(), mode, patients, appointments, insuranceRecords, bills }, null, 2),
      'application/json'
    );
    notify('Exported JSON administrative snapshot.');
  };

  return (
    <div>
      <PageHeader
        title="Settings & Governance"
        description="Configure facility identity, human-in-the-loop approval thresholds, workspace data controls, and compliance notices."
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7 p-6">
          <h2 className="font-display text-base font-semibold text-[#0B1F3A] mb-4">
            Facility & AI Approval Policies
          </h2>
          <form onSubmit={handleSave} className="space-y-4">
            <Field label="Facility Name">
              <input
                type="text"
                value={facilityName}
                disabled={!isAdmin}
                onChange={(e) => setFacilityName(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Auto-Approval Billing Threshold (USD)">
              <input
                type="number"
                min={0}
                value={threshold}
                disabled={!isAdmin}
                onChange={(e) => setThreshold(Number(e.target.value))}
                className={inputClass}
              />
              <span className="mt-1 block text-xs text-slate-500">
                Invoices created by MediAdmin Assistant above this value route to the Approval Center.
              </span>
            </Field>

            <div className="space-y-3 pt-2 border-t border-slate-100 text-sm">
              <label className="flex items-center justify-between gap-4 cursor-pointer">
                <div>
                  <div className="font-medium text-[#0B1F3A]">Require approval for scheduling conflicts</div>
                  <div className="text-xs text-slate-500">Prevent double-booking doctors without Administrator review.</div>
                </div>
                <input
                  type="checkbox"
                  checked={reqConflict}
                  disabled={!isAdmin}
                  onChange={(e) => setReqConflict(e.target.checked)}
                  className="w-4 h-4 accent-[#1D4ED8]"
                />
              </label>

              <label className="flex items-center justify-between gap-4 cursor-pointer">
                <div>
                  <div className="font-medium text-[#0B1F3A]">Require approval for appointment cancellations</div>
                  <div className="text-xs text-slate-500">Non-admin cancellations submit a review request first.</div>
                </div>
                <input
                  type="checkbox"
                  checked={reqCancel}
                  disabled={!isAdmin}
                  onChange={(e) => setReqCancel(e.target.checked)}
                  className="w-4 h-4 accent-[#1D4ED8]"
                />
              </label>

              <label className="flex items-center justify-between gap-4 cursor-pointer">
                <div>
                  <div className="font-medium text-[#0B1F3A]">Require human sign-off on all documents</div>
                  <div className="text-xs text-slate-500">AI extraction never marks uploaded documents Verified automatically.</div>
                </div>
                <input
                  type="checkbox"
                  checked={reqDoc}
                  disabled={!isAdmin}
                  onChange={(e) => setReqDoc(e.target.checked)}
                  className="w-4 h-4 accent-[#1D4ED8]"
                />
              </label>
            </div>

            <div className="pt-4 border-t border-slate-100 flex justify-end">
              <PrimaryButton type="submit" disabled={!isAdmin}>
                Save Policy Changes
              </PrimaryButton>
            </div>
          </form>
        </Card>

        <div className="lg:col-span-5 space-y-5">
          <Card className="p-6 space-y-3">
            <h2 className="font-display text-base font-semibold text-[#0B1F3A]">Data & Workspace Mode</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Current mode: <strong className="text-[#0B1F3A]">{mode === 'demo' ? 'Interactive Demo Sandbox (Local)' : 'Cloud Firestore (Authenticated)'}</strong>.
              {mode === 'firebase' && ` Connected to project ${firebaseProjectMeta.projectId}.`}
            </p>
            <div className="flex flex-col gap-2 pt-2">
              {mode === 'firebase' && isAdmin && (
                <SecondaryButton onClick={loadSampleDataToFirestore}>
                  <Database className="w-4 h-4 text-[#1D4ED8]" />
                  <span>Load Sample Hospital Dataset</span>
                </SecondaryButton>
              )}
              {mode === 'demo' && (
                <SecondaryButton onClick={resetDemoSandbox}>
                  <RotateCcw className="w-4 h-4" />
                  <span>Reset Demo Sandbox Data</span>
                </SecondaryButton>
              )}
              <SecondaryButton onClick={handleExportBackup}>
                <Download className="w-4 h-4" />
                <span>Export Administrative JSON Snapshot</span>
              </SecondaryButton>
            </div>
          </Card>

          <Card className="p-6 space-y-2.5">
            <div className="flex items-center gap-2 font-display text-sm font-semibold text-[#0B1F3A]">
              <ShieldCheck className="w-4 h-4 text-[#0891B2]" />
              <span>Privacy & Intended Use Notice</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              MediAdmin AI is designed strictly for <strong>healthcare administrative workflows</strong> —
              it does not provide medical diagnoses, triage, or clinical treatment recommendations.
            </p>
            <p className="text-xs text-slate-600 leading-relaxed">
              All pre-loaded records are synthetic demonstration data. Do not deploy with real
              protected health information without independent security, privacy, and regulatory
              assessment (e.g., HIPAA / regional compliance controls).
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}
