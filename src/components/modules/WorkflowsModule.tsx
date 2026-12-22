import React from 'react';
import { Activity, Play, Pause } from 'lucide-react';
import { useMediAdmin } from '../../context/MediAdminContext';
import { formatDateTime } from '../../lib/utils';
import { ROLE_PERMISSIONS } from '../../types';
import { Card, EmptyState, PageHeader, PrimaryButton, SecondaryButton, StatusText } from '../ui/Primitives';

export function WorkflowsModule() {
  const { workflows, activeRole, toggleWorkflow, runWorkflowNow } = useMediAdmin();
  const canManage = ROLE_PERMISSIONS[activeRole].canManageWorkflows;

  const totalRuns = workflows.reduce((s, w) => s + w.successCount, 0);
  const totalFailed = workflows.reduce((s, w) => s + w.failureCount, 0);
  const enabledCount = workflows.filter((w) => w.enabled).length;

  return (
    <div>
      <PageHeader
        title="Workflow Automation"
        description="Coordinate repetitive intake, scheduling, insurance, billing, and document-review automations with manual override controls."
        actions={
          <div className="font-mono text-xs text-slate-600 tabular-nums">
            {enabledCount}/{workflows.length} enabled · {totalRuns} succeeded · {totalFailed} failed
          </div>
        }
      />

      {workflows.length === 0 ? (
        <Card>
          <EmptyState
            icon={Activity}
            title="No workflows configured"
            description="Load the sample dataset from Overview Dashboard to populate the 7 standard hospital workflows."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {workflows.map((wf) => (
            <Card key={wf.id} className="p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-sm font-semibold text-[#0B1F3A]">{wf.name}</h2>
                    <p className="text-xs text-slate-500 mt-0.5">Trigger: {wf.trigger}</p>
                  </div>
                  <StatusText status={wf.enabled ? wf.lastStatus : 'Paused'} />
                </div>
                {wf.description && (
                  <p className="mt-3 text-xs text-slate-600 leading-relaxed">{wf.description}</p>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-4 text-xs font-mono tabular-nums text-slate-600">
                  <span className="text-emerald-700">{wf.successCount} ok</span>
                  <span className={wf.failureCount > 0 ? 'text-rose-700' : 'text-slate-400'}>
                    {wf.failureCount} fail
                  </span>
                  <span className="text-slate-400 font-sans">
                    Last: {wf.lastRunAt ? formatDateTime(wf.lastRunAt) : 'Never'}
                  </span>
                </div>

                {canManage ? (
                  <div className="flex items-center gap-2">
                    <SecondaryButton onClick={() => toggleWorkflow(wf.id)} className="py-1.5 px-2.5 text-xs">
                      {wf.enabled ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      <span>{wf.enabled ? 'Disable' : 'Enable'}</span>
                    </SecondaryButton>
                    <PrimaryButton
                      onClick={() => runWorkflowNow(wf.id)}
                      disabled={!wf.enabled}
                      className="py-1.5 px-2.5 text-xs"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Run Now</span>
                    </PrimaryButton>
                  </div>
                ) : (
                  <span className="text-[11px] text-slate-400">Admin control required</span>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
