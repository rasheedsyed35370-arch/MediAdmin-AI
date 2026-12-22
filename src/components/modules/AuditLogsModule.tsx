import React, { useMemo, useState } from 'react';
import { ClipboardList, Download, Search } from 'lucide-react';
import { useMediAdmin } from '../../context/MediAdminContext';
import { exportToCSV, formatDateTime } from '../../lib/utils';
import { Card, EmptyState, PageHeader, SecondaryButton } from '../ui/Primitives';

export function AuditLogsModule() {
  const { auditLogs, notify } = useMediAdmin();
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState('All');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return auditLogs.filter((l) => {
      if (sourceFilter !== 'All' && l.source !== sourceFilter) return false;
      if (!q) return true;
      return (
        l.action.toLowerCase().includes(q) ||
        l.actorName.toLowerCase().includes(q) ||
        l.module.toLowerCase().includes(q) ||
        l.details.toLowerCase().includes(q)
      );
    });
  }, [auditLogs, search, sourceFilter]);

  const handleExport = () => {
    exportToCSV(
      'mediadmin_audit_logs.csv',
      ['Log ID', 'Timestamp', 'Actor', 'Role', 'Source', 'Module', 'Action', 'Target', 'Details'],
      filtered.map((l) => [l.id, l.timestamp, l.actorName, l.actorRole, l.source, l.module, l.action, l.targetId, l.details])
    );
    notify('Audit log CSV exported.');
  };

  return (
    <div>
      <PageHeader
        title="Audit Logs"
        description="Immutable chronological record of staff actions, AI agent tool calls, workflow executions, and human approval decisions."
        actions={
          <SecondaryButton onClick={handleExport}>
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </SecondaryButton>
        }
      />

      <Card className="p-4 mb-5 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search actor, action, module, or details..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50/60 pl-9 pr-3 py-2 text-sm focus:bg-white focus:border-[#2563EB] focus:outline-none"
          />
        </div>
        <select
          aria-label="Filter by source"
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
        >
          <option value="All">All Sources</option>
          <option value="Staff UI">Staff UI</option>
          <option value="AI Agent">AI Agent</option>
          <option value="Workflow">Workflow</option>
          <option value="System">System</option>
        </select>
      </Card>

      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState icon={ClipboardList} title="No audit events match" description="Actions taken across MediAdmin AI will appear here chronologically." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-semibold text-slate-600">
                  <th className="py-3 px-4 whitespace-nowrap">Timestamp</th>
                  <th className="py-3 px-4 whitespace-nowrap">Actor / Role</th>
                  <th className="py-3 px-4 whitespace-nowrap">Source</th>
                  <th className="py-3 px-4 whitespace-nowrap">Action</th>
                  <th className="py-3 px-4 whitespace-nowrap">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filtered.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap tabular-nums">
                      {formatDateTime(l.timestamp)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-medium text-[#0B1F3A]">{l.actorName}</div>
                      <div className="text-slate-400">{l.actorRole}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-[#0891B2] font-medium">{l.source}</td>
                    <td className="py-3 px-4 font-mono text-[#1D4ED8] whitespace-nowrap">{l.action}</td>
                    <td className="py-3 px-4 text-slate-600 max-w-md">{l.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
