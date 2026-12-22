import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Printer } from 'lucide-react';
import { useMediAdmin } from '../../context/MediAdminContext';
import { exportToCSV, formatCurrency } from '../../lib/utils';
import { Card, KpiCard, PageHeader, PrimaryButton, SecondaryButton } from '../ui/Primitives';

const INS_COLORS: Record<string, string> = {
  Verified: '#16A34A',
  'Under Review': '#2563EB',
  Pending: '#D97706',
  Rejected: '#DC2626',
};

export function AnalyticsModule() {
  const { patients, appointments, insuranceRecords, bills, workflows, aiTasksCount, notify } = useMediAdmin();
  const [range, setRange] = useState<'7d' | '30d' | '90d' | 'all'>('30d');

  const cutoffDate = useMemo(() => {
    if (range === 'all') return '';
    const days = range === '7d' ? 7 : range === '30d' ? 30 : 90;
    const d = new Date();
    d.setDate(d.getDate() - days);
    return d.toISOString().slice(0, 10);
  }, [range]);

  const scopedPatients = useMemo(
    () => (cutoffDate ? patients.filter((p) => p.registrationDate >= cutoffDate) : patients),
    [patients, cutoffDate]
  );

  const scopedApts = useMemo(
    () => (cutoffDate ? appointments.filter((a) => a.date >= cutoffDate) : appointments),
    [appointments, cutoffDate]
  );

  const deptBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of scopedApts) {
      map.set(a.department, (map.get(a.department) || 0) + 1);
    }
    return Array.from(map.entries()).map(([department, count]) => ({ department, count }));
  }, [scopedApts]);

  const insuranceBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const i of insuranceRecords) {
      map.set(i.status, (map.get(i.status) || 0) + 1);
    }
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [insuranceRecords]);

  const billingSummary = useMemo(() => {
    const gross = bills.reduce((s, b) => s + b.amount, 0);
    const insurance = bills.reduce((s, b) => s + (b.insuranceCovered || 0), 0);
    const collected = bills.reduce((s, b) => s + b.paidAmount, 0);
    const balance = bills.reduce((s, b) => s + b.balance, 0);
    return [
      { label: 'Gross Billed', value: gross },
      { label: 'Insurance', value: insurance },
      { label: 'Collected', value: collected },
      { label: 'Outstanding', value: balance },
    ];
  }, [bills]);

  const workflowRuns = workflows.reduce((s, w) => s + w.successCount, 0);
  const verifiedRate = insuranceRecords.length
    ? Math.round((insuranceRecords.filter((i) => i.status === 'Verified').length / insuranceRecords.length) * 100)
    : 0;

  const handleExportCSV = () => {
    exportToCSV(
      `mediadmin_report_${range}.csv`,
      ['Appointment ID', 'Patient', 'Patient ID', 'Department', 'Doctor', 'Date', 'Time', 'Type', 'Status'],
      scopedApts.map((a) => [a.id, a.patientName, a.patientId, a.department, a.doctorName, a.date, a.time, a.type, a.status])
    );
    notify('Exported appointment report CSV.');
  };

  return (
    <div>
      <PageHeader
        title="Analytics & Reports"
        description="Operational KPIs across patient intake, clinic utilization, payer verification, billing collections, and automation performance."
        actions={
          <>
            <div className="flex items-center gap-1 p-1 segmented-dark rounded-xl">
              {(['7d', '30d', '90d', 'all'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg uppercase cursor-pointer transition-all ${
                    range === r
                      ? 'bg-gradient-to-r from-[#1769FF] to-[#00D9FF] text-[#F4F9FF] shadow-[0_0_14px_rgba(0,217,255,0.35)]'
                      : 'text-[#8BEAFF]/75 hover:text-[#F4F9FF] hover:bg-white/5'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <SecondaryButton onClick={() => window.print()}>
              <Printer className="w-4 h-4" />
              <span>Print Report</span>
            </SecondaryButton>
            <PrimaryButton onClick={handleExportCSV}>
              <Download className="w-4 h-4" />
              <span>Export CSV</span>
            </PrimaryButton>
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <KpiCard label="Registrations in Range" value={scopedPatients.length} meta={`${patients.length} total directory`} tone="navy" />
        <KpiCard label="Appointments in Range" value={scopedApts.length} meta={`${scopedApts.filter((a) => a.status === 'Completed').length} completed`} tone="blue" />
        <KpiCard label="Insurance Verification Rate" value={`${verifiedRate}%`} meta={`${insuranceRecords.length} policies tracked`} tone="emerald" />
        <KpiCard label="Automation Runs" value={workflowRuns + aiTasksCount} meta={`${workflowRuns} workflow · ${aiTasksCount} AI tasks`} tone="cyan" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mb-6">
        <Card className="lg:col-span-7 p-5">
          <h2 className="font-display text-sm font-semibold text-[#0B1F3A]">Appointments by Department</h2>
          <p className="text-xs text-slate-500 mb-4">Distribution across active specialties</p>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={deptBreakdown}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="department" tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }} />
                <Bar dataKey="count" name="Appointments" fill="#1D4ED8" radius={[4, 4, 0, 0]} barSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="lg:col-span-5 p-5">
          <h2 className="font-display text-sm font-semibold text-[#0B1F3A]">Insurance Verification Breakdown</h2>
          <p className="text-xs text-slate-500 mb-4">Current policy review distribution</p>
          <div className="h-[260px] flex items-center gap-4">
            <div className="flex-1 h-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={insuranceBreakdown} dataKey="value" nameKey="name" innerRadius={52} outerRadius={84} paddingAngle={2}>
                    {insuranceBreakdown.map((e) => (
                      <Cell key={e.name} fill={INS_COLORS[e.name] || '#64748B'} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-2 shrink-0 pr-2">
              {insuranceBreakdown.map((e) => (
                <div key={e.name} className="flex items-center justify-between gap-4 text-xs">
                  <span className="flex items-center gap-2 text-slate-600">
                    <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: INS_COLORS[e.name] || '#64748B' }} />
                    {e.name}
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-[#0B1F3A]">{e.value}</span>
                </div>
              ))}
            </div>
          </div>
        </Card>
      </div>

      <Card className="p-5">
        <h2 className="font-display text-sm font-semibold text-[#0B1F3A]">Billing Summary (USD)</h2>
        <p className="text-xs text-slate-500 mb-4">Gross charges, estimated coverage, collections, and remaining balances</p>
        <div className="h-[240px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={billingSummary}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={(v) => `$${v}`} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
              <Tooltip formatter={(val) => formatCurrency(Number(val))} contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }} />
              <Bar dataKey="value" name="Amount" fill="#0B1F3A" radius={[4, 4, 0, 0]} barSize={44} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}
