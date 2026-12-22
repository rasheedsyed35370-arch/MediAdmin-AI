import React, { useMemo, useState } from 'react';
import { Bot, CheckCircle2, ShieldAlert, XCircle } from 'lucide-react';
import { useMediAdmin } from '../../context/MediAdminContext';
import { formatDateTime } from '../../lib/utils';
import { ROLE_PERMISSIONS, type ApprovalRequest } from '../../types';
import {
  Card,
  DangerButton,
  EmptyState,
  KpiCard,
  Modal,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  StatusText,
} from '../ui/Primitives';

const TOOL_CATALOG = [
  { name: 'registerPatient()', desc: 'Registers a new synthetic patient with auto-generated ID and validation.' },
  { name: 'getPatient()', desc: 'Retrieves patient profile alongside appointments, insurance, and bills.' },
  { name: 'updatePatient()', desc: 'Updates contact details and registration status.' },
  { name: 'createAppointment()', desc: 'Books clinic slots with automatic conflict detection.' },
  { name: 'rescheduleAppointment()', desc: 'Moves existing bookings to open dates and times.' },
  { name: 'cancelAppointment()', desc: 'Cancels bookings or queues an approval request per policy.' },
  { name: 'getAppointments()', desc: 'Filters appointments by date, doctor, department, or status.' },
  { name: 'searchInsuranceRecords()', desc: 'Finds pending, under-review, verified, or rejected policies.' },
  { name: 'createBill()', desc: 'Drafts invoices and routes high-value charges for human approval.' },
  { name: 'getPendingTasks()', desc: 'Summarizes cross-module administrative backlogs.' },
  { name: 'createApprovalRequest()', desc: 'Escalates uncertain or restricted requests to the Approval Center.' },
  { name: 'generateAdministrativeReport()', desc: 'Compiles operational metrics across hospital queues.' },
];

export function AIAgentCenterModule() {
  const {
    approvalRequests,
    aiConversations,
    activeRole,
    aiTasksCount,
    decideApprovalRequest,
    notify,
  } = useMediAdmin();

  const canDecide = ROLE_PERMISSIONS[activeRole].canDecideApprovals;
  const [tab, setTab] = useState<'approvals' | 'tools' | 'history'>('approvals');
  const [statusFilter, setStatusFilter] = useState('Pending');
  const [decisionTarget, setDecisionTarget] = useState<{
    req: ApprovalRequest;
    nextStatus: ApprovalRequest['status'];
  } | null>(null);
  const [decisionNote, setDecisionNote] = useState('');

  const filteredApprovals = useMemo(
    () => approvalRequests.filter((r) => statusFilter === 'All' || r.status === statusFilter),
    [approvalRequests, statusFilter]
  );

  const pendingCount = approvalRequests.filter((r) => r.status === 'Pending').length;
  const approvedCount = approvalRequests.filter((r) => r.status === 'Approved').length;

  const confirmDecision = async () => {
    if (!decisionTarget) return;
    await decideApprovalRequest(
      decisionTarget.req.id,
      decisionTarget.nextStatus,
      decisionNote.trim() || `Marked ${decisionTarget.nextStatus} by ${activeRole}.`
    );
    setDecisionTarget(null);
    setDecisionNote('');
  };

  return (
    <div>
      <PageHeader
        title="AI Agent & Human Approvals"
        description="Supervise sensitive actions flagged by MediAdmin Assistant, review tool authorization, and inspect recent assistant sessions."
        actions={
          <div className="flex items-center gap-1 p-1 segmented-dark rounded-xl">
            {([
              { id: 'approvals', label: 'Approval Center' },
              { id: 'tools', label: 'Tool Registry' },
              { id: 'history', label: 'Chat History' },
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

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <KpiCard label="Pending Human Approvals" value={pendingCount} meta="Awaiting administrator decision" tone="amber" />
        <KpiCard label="Approved Requests" value={approvedCount} meta="Cleared & logged" tone="emerald" />
        <KpiCard label="AI Tasks Completed" value={aiTasksCount} meta="Executed via Gemini tools" tone="blue" />
        <KpiCard label="Saved Sessions" value={aiConversations.length} meta="MediAdmin Assistant logs" tone="navy" />
      </div>

      {tab === 'approvals' && (
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-4">
            {['Pending', 'Approved', 'Rejected', 'Needs Correction', 'All'].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer whitespace-nowrap transition-all ${
                  statusFilter === s
                    ? 'border-[#00D9FF]/70 bg-gradient-to-r from-[#1769FF]/90 to-[#00D9FF]/80 text-[#F4F9FF] shadow-[0_0_12px_rgba(0,217,255,0.32)]'
                    : 'segmented-dark border-[#00D9FF]/20 text-[#8BEAFF]/80 hover:text-[#F4F9FF] hover:border-[#00D9FF]/45'
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          <Card className="overflow-hidden">
            {filteredApprovals.length === 0 ? (
              <EmptyState
                icon={ShieldAlert}
                title={`No ${statusFilter === 'All' ? '' : statusFilter.toLowerCase()} approval requests`}
                description="Sensitive actions like appointment conflicts, high-value invoices, and low-confidence scans appear here automatically."
              />
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredApprovals.map((req) => (
                  <div key={req.id} className="p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="font-mono text-xs font-semibold text-[#1D4ED8]">{req.id}</span>
                        <span className="font-display text-sm font-semibold text-[#0B1F3A]">{req.requestedAction}</span>
                        <span className="text-xs text-slate-400">·</span>
                        <StatusText status={req.status} />
                      </div>
                      <div className="text-xs text-slate-500">
                        Submitted by <strong className="text-slate-700 font-medium">{req.submittedBy}</strong> ({req.submittedByRole || 'Staff'})
                        {' · '}Module: <span className="capitalize">{req.module}</span>
                        {' · '}<span className="font-mono">{formatDateTime(req.date)}</span>
                      </div>
                      <p className="text-sm text-slate-800">{req.reason}</p>
                      <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-3.5 py-2.5 text-xs text-slate-700">
                        <span className="font-semibold text-[#0B1F3A]">AI Explanation: </span>
                        {req.aiExplanation}
                      </div>
                      {req.payloadSummary && (
                        <div className="font-mono text-[11px] text-slate-500">{req.payloadSummary}</div>
                      )}
                      {req.decisionNote && (
                        <div className="text-xs text-emerald-700 pt-1">
                          Decision ({req.decidedBy}): {req.decisionNote}
                        </div>
                      )}
                    </div>

                    {req.status === 'Pending' && (
                      <div className="flex items-center gap-2 flex-wrap shrink-0">
                        {canDecide ? (
                          <>
                            <PrimaryButton
                              onClick={() => {
                                setDecisionTarget({ req, nextStatus: 'Approved' });
                                setDecisionNote('');
                              }}
                              className="py-1.5 px-3 text-xs"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Approve</span>
                            </PrimaryButton>
                            <SecondaryButton
                              onClick={() => {
                                setDecisionTarget({ req, nextStatus: 'Needs Correction' });
                                setDecisionNote('');
                              }}
                              className="py-1.5 px-3 text-xs"
                            >
                              Request Correction
                            </SecondaryButton>
                            <DangerButton
                              onClick={() => {
                                setDecisionTarget({ req, nextStatus: 'Rejected' });
                                setDecisionNote('');
                              }}
                              className="py-1.5 px-3 text-xs"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Reject</span>
                            </DangerButton>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => notify('Only Administrators can approve or reject escalated requests.', 'info')}
                            className="text-xs text-slate-400 cursor-pointer"
                          >
                            Administrator sign-off required
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'tools' && (
        <Card className="p-5">
          <div className="mb-4">
            <h2 className="font-display text-sm font-semibold text-[#0B1F3A]">
              Structured Gemini Function-Calling Registry
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Open the floating <strong>MediAdmin Assistant</strong> at the bottom-right corner from any page to invoke these tools with natural language.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {TOOL_CATALOG.map((tool) => (
              <div key={tool.name} className="rounded-lg border border-slate-200/80 bg-slate-50/40 p-3.5">
                <div className="font-mono text-xs font-semibold text-[#1D4ED8]">{tool.name}</div>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">{tool.desc}</p>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === 'history' && (
        <Card className="overflow-hidden">
          {aiConversations.length === 0 ? (
            <EmptyState
              icon={Bot}
              title="No saved conversations yet"
              description="Messages exchanged with the floating MediAdmin Assistant are summarized here."
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {aiConversations.map((c) => (
                <div key={c.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-medium text-[#0B1F3A]">{c.summary}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {c.userName} ({c.userRole}) · {c.messageCount} messages
                      {c.toolsUsed ? ` · Tools: ${c.toolsUsed}` : ''}
                    </div>
                  </div>
                  <span className="font-mono text-xs text-slate-400 tabular-nums shrink-0">
                    {formatDateTime(c.updatedAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      <Modal
        open={Boolean(decisionTarget)}
        onClose={() => setDecisionTarget(null)}
        title={decisionTarget ? `Mark ${decisionTarget.req.id} as ${decisionTarget.nextStatus}` : 'Confirm Decision'}
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            This decision will be permanently recorded in the Audit Logs with your administrator identity and timestamp.
          </p>
          <textarea
            rows={3}
            value={decisionNote}
            onChange={(e) => setDecisionNote(e.target.value)}
            placeholder="Optional decision note or correction instructions..."
            className="w-full rounded-lg border border-slate-200 p-3 text-sm focus:border-[#2563EB] focus:outline-none"
          />
          <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
            <SecondaryButton onClick={() => setDecisionTarget(null)}>Cancel</SecondaryButton>
            <PrimaryButton onClick={confirmDecision}>Record Decision</PrimaryButton>
          </div>
        </div>
      </Modal>
    </div>
  );
}
