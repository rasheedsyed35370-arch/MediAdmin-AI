import React, { useMemo, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { useMediAdmin } from '../../context/MediAdminContext';
import { formatDateTime } from '../../lib/utils';
import { Card, EmptyState, PageHeader, SecondaryButton, StatusText } from '../ui/Primitives';

export function NotificationsModule() {
  const { notifications, markNotificationRead, markAllNotificationsRead, setActiveModule } = useMediAdmin();
  const [filter, setFilter] = useState<'All' | 'Unread'>('All');
  const [typeFilter, setTypeFilter] = useState('All');

  const filtered = useMemo(
    () =>
      notifications.filter((n) => {
        if (filter === 'Unread' && n.read) return false;
        if (typeFilter !== 'All' && n.type !== typeFilter) return false;
        return true;
      }),
    [notifications, filter, typeFilter]
  );

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div>
      <PageHeader
        title="Notifications"
        description="Operational alerts for appointments, payer verification delays, unpaid invoices, document reviews, and workflow runs."
        actions={
          <SecondaryButton onClick={markAllNotificationsRead} disabled={unreadCount === 0}>
            <CheckCheck className="w-4 h-4" />
            <span>Mark all read ({unreadCount})</span>
          </SecondaryButton>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-1 p-1 segmented-dark rounded-xl">
          {(['All', 'Unread'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer transition-all ${
                filter === f
                  ? 'bg-gradient-to-r from-[#1769FF] to-[#00D9FF] text-[#F4F9FF] shadow-[0_0_14px_rgba(0,217,255,0.35)]'
                  : 'text-[#8BEAFF]/75 hover:text-[#F4F9FF] hover:bg-white/5'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
        <select
          aria-label="Filter notification type"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="rounded-xl segmented-dark px-3 py-1.5 text-sm text-[#F4F9FF] focus:outline-none focus:border-[#00D9FF]/60 [&>option]:bg-[#08172E] [&>option]:text-[#F4F9FF]"
        >
          <option value="All">All Types</option>
          <option value="Appointment">Appointment</option>
          <option value="Insurance">Insurance</option>
          <option value="Billing">Billing</option>
          <option value="Document">Document</option>
          <option value="Workflow">Workflow</option>
          <option value="Approval">Approval</option>
          <option value="System">System</option>
        </select>
      </div>

      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState
            icon={Bell}
            title="You're all caught up"
            description="No notifications match the current filter."
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((n) => (
              <div
                key={n.id}
                className={`p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                  n.read ? 'bg-white' : 'bg-blue-50/35'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span className={`font-display text-sm ${n.read ? 'font-medium text-slate-800' : 'font-semibold text-[#0B1F3A]'}`}>
                      {n.title}
                    </span>
                    <span className="text-xs text-slate-400">·</span>
                    <span className="text-xs font-medium text-[#0891B2]">{n.type}</span>
                    <span className="text-xs text-slate-400">·</span>
                    <StatusText status={n.severity} />
                  </div>
                  <p className="text-xs text-slate-600 mt-1">{n.message}</p>
                  <div className="font-mono text-[11px] text-slate-400 mt-1">{formatDateTime(n.createdAt)}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {n.targetModule && (
                    <SecondaryButton
                      onClick={() => {
                        markNotificationRead(n.id, true);
                        setActiveModule(n.targetModule!);
                      }}
                      className="py-1.5 px-2.5 text-xs"
                    >
                      Open
                    </SecondaryButton>
                  )}
                  <button
                    type="button"
                    onClick={() => markNotificationRead(n.id, !n.read)}
                    className="text-xs font-medium text-[#1D4ED8] hover:underline px-2 cursor-pointer"
                  >
                    {n.read ? 'Mark unread' : 'Mark read'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
