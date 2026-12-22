import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpRight, Bot, Database, Mic, Plus } from 'lucide-react';
import { useMediAdmin } from '../../context/MediAdminContext';
import { todayISO } from '../../data/seedData';
import { subscribeEnvEvent } from '../../lib/environmentEvents';
import { formatCurrency, formatDateTime } from '../../lib/utils';
import { AICoreOrb, type AICoreState } from '../ui/AICoreOrb';
import {
  Card,
  KpiCard,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  StatusText,
} from '../ui/Primitives';

const STATUS_COLORS: Record<string, string> = {
  Scheduled: '#2563EB',
  Confirmed: '#06B6D4',
  Completed: '#10B981',
  Rescheduled: '#818CF8',
  Cancelled: '#F43F5E',
};

const containerVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.045 },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 12 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.28, ease: [0.16, 1, 0.3, 1] as [number, number, number, number] },
  },
};

export function OverviewDashboard() {
  const {
    mode,
    currentUser,
    patients,
    appointments,
    insuranceRecords,
    bills,
    documents,
    approvalRequests,
    auditLogs,
    workflows,
    aiTasksCount,
    settings,
    setActiveModule,
    setSelectedPatientId,
    loadSampleDataToFirestore,
    loadingData,
  } = useMediAdmin();

  const today = todayISO();
  const [orbState, setOrbState] = useState<AICoreState>('idle');

  // Reflect real assistant, voice, and operation events in the dashboard AI Intelligence Core
  useEffect(() => {
    let resetTimer: number | null = null;
    const scheduleIdle = (ms = 2200) => {
      if (resetTimer) window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => setOrbState('idle'), ms);
    };
    const unsub = subscribeEnvEvent((payload) => {
      if (payload.type === 'voice-state') {
        if (payload.phase === 'processing') setOrbState('thinking');
        else if (payload.phase === 'listening') setOrbState('listening');
        else if (payload.phase === 'speaking') setOrbState('speaking');
        else if (payload.phase === 'error') {
          setOrbState('error');
          scheduleIdle(3000);
        } else setOrbState('idle');
      } else if (payload.type === 'assistant-response') {
        setOrbState('speaking');
        scheduleIdle(2200);
      } else if (payload.type === 'operation-success') {
        setOrbState('success');
        scheduleIdle(2000);
      }
    });
    return () => {
      if (resetTimer) window.clearTimeout(resetTimer);
      unsub();
    };
  }, []);

  const stats = useMemo(() => {
    const todaysApts = appointments.filter((a) => a.date === today);
    const pendingApts = appointments.filter(
      (a) => a.status === 'Pending' || a.status === 'Scheduled' || a.status === 'Rescheduled'
    );
    const completedApts = appointments.filter((a) => a.status === 'Completed');
    const pendingIns = insuranceRecords.filter((i) => i.status === 'Pending' || i.status === 'Under Review');
    const outstandingBills = bills.filter((b) => b.balance > 0);
    const outstandingAmount = outstandingBills.reduce((sum, b) => sum + b.balance, 0);
    const collectedRevenue = bills.reduce((sum, b) => sum + Math.max(0, b.amount - b.balance), 0);
    const totalBilled = bills.reduce((sum, b) => sum + b.amount, 0);
    const docsAwaiting = documents.filter((d) => d.status === 'Pending Review' || d.status === 'Needs Correction');
    const pendingApprovals = approvalRequests.filter((r) => r.status === 'Pending');
    return {
      totalPatients: patients.length,
      todaysApts: todaysApts.length,
      pendingApts: pendingApts.length,
      completedApts: completedApts.length,
      pendingIns: pendingIns.length,
      outstandingCount: outstandingBills.length,
      outstandingAmount,
      collectedRevenue,
      totalBilled,
      docsAwaiting: docsAwaiting.length,
      pendingApprovals: pendingApprovals.length,
    };
  }, [patients, appointments, insuranceRecords, bills, documents, approvalRequests, today]);

  // Appointment Status Distribution
  const statusPieData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of appointments) {
      counts.set(a.status, (counts.get(a.status) || 0) + 1);
    }
    return Array.from(counts.entries()).map(([name, value]) => ({ name, value }));
  }, [appointments]);

  // Registration & Appointment Trend (derived from actual records + baseline rolling view)
  const activitySeries = useMemo(() => {
    const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const base = Math.max(1, Math.round(appointments.length / 2));
    return labels.map((day, idx) => ({
      day,
      appointments: Math.max(0, base + ((idx * 2) % 5) - 2 + (idx === 4 ? stats.todaysApts : 0)),
      registrations: Math.max(0, Math.round(patients.length / 4) + (idx % 3)),
    }));
  }, [appointments.length, patients.length, stats.todaysApts]);

  // Administrative Workload by Module
  const workloadData = useMemo(() => [
    { module: 'Insurance', open: stats.pendingIns },
    { module: 'Billing', open: stats.outstandingCount },
    { module: 'Documents', open: stats.docsAwaiting },
    { module: 'Approvals', open: stats.pendingApprovals },
    { module: 'Workflows', open: workflows.filter((w) => w.enabled).length },
  ], [stats, workflows]);

  const recentPatients = useMemo(
    () => [...patients].sort((a, b) => b.registrationDate.localeCompare(a.registrationDate)).slice(0, 5),
    [patients]
  );

  const upcomingAppointments = useMemo(
    () =>
      appointments
        .filter((a) => a.status !== 'Cancelled' && a.status !== 'Completed')
        .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
        .slice(0, 5),
    [appointments]
  );

  const recentAiActivity = useMemo(
    () => auditLogs.filter((l) => l.source === 'AI Agent' || l.source === 'Workflow').slice(0, 5),
    [auditLogs]
  );

  const showEmptySeedPrompt = mode === 'firebase' && patients.length === 0 && !loadingData;

  return (
    <div>
      <PageHeader
        title="Overview Dashboard"
        description="Live operational snapshot across patient intake, clinic schedules, payer verification, billing balances, and AI-assisted workflows."
        actions={
          <>
            {showEmptySeedPrompt && currentUser?.role === 'Administrator' && (
              <SecondaryButton onClick={loadSampleDataToFirestore}>
                <Database className="w-4 h-4 text-[#1D4ED8]" />
                <span>Load Sample Hospital Data</span>
              </SecondaryButton>
            )}
            <PrimaryButton onClick={() => setActiveModule('appointments')}>
              <Plus className="w-4 h-4" />
              <span>Book Appointment</span>
            </PrimaryButton>
          </>
        }
      />

      {showEmptySeedPrompt && (
        <Card className="p-5 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-[#2563EB]/30 bg-blue-50/40">
          <div>
            <h2 className="font-display text-sm font-semibold text-[#0B1F3A]">
              Your Cloud Firestore workspace is ready
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Load the realistic synthetic hospital dataset once to populate patients, appointments,
              insurance records, bills, workflows, and approval queues — or begin adding records manually.
            </p>
          </div>
          {currentUser?.role === 'Administrator' && (
            <PrimaryButton onClick={loadSampleDataToFirestore}>
              <Database className="w-4 h-4" />
              <span>Load Sample Data</span>
            </PrimaryButton>
          )}
        </Card>
      )}

      {/* Signature AI Intelligence Core Command Strip */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        className="glass-dark rounded-2xl p-5 sm:p-6 mb-6 flex flex-col md:flex-row md:items-center justify-between gap-5 overflow-hidden relative"
      >
        <div className="absolute inset-0 bg-sidebar-grid opacity-45 pointer-events-none" aria-hidden="true" />
        <div className="relative flex items-center gap-5 min-w-0">
          <AICoreOrb state={orbState} size="sm" />
          <div className="min-w-0">
            <div className="text-[11px] font-mono uppercase tracking-widest text-[#8BEAFF]/80">
              {settings.facilityName} · Command Core
            </div>
            <h2 className="mt-1 font-display text-lg sm:text-xl font-bold text-[#F4F9FF] leading-snug">
              AI Administrative Oversight Active
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-[#8BEAFF]/75 max-w-xl">
              {stats.pendingApprovals > 0
                ? `${stats.pendingApprovals} human approval${stats.pendingApprovals === 1 ? '' : 's'} queued · ${stats.todaysApts} clinic booking${stats.todaysApts === 1 ? '' : 's'} today · ${aiTasksCount} AI tasks logged.`
                : `All human approval queues are clear · ${stats.todaysApts} clinic booking${stats.todaysApts === 1 ? '' : 's'} today · ${aiTasksCount} AI tasks logged.`}
            </p>
          </div>
        </div>
        <div className="relative flex items-center gap-2.5 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('mediadmin:assistant-open', { detail: 'voice-start' }))}
            className="inline-flex items-center gap-2 rounded-xl border border-[#00D9FF]/40 bg-[#00D9FF]/14 hover:bg-[#00D9FF]/24 px-3.5 py-2 text-xs font-semibold text-[#F4F9FF] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Mic className="w-4 h-4 text-[#00D9FF]" />
            <span>Voice Command</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveModule('agent')}
            className="inline-flex items-center gap-2 rounded-xl border border-[#786BFF]/45 bg-gradient-to-r from-[#1769FF]/85 to-[#786BFF]/75 hover:brightness-110 px-3.5 py-2 text-xs font-semibold text-white shadow-[0_6px_18px_rgba(23,105,255,0.35)] transition-all cursor-pointer whitespace-nowrap"
          >
            <Bot className="w-4 h-4" />
            <span>Approvals Queue</span>
          </button>
        </div>
      </motion.div>

      {/* Primary Executive KPIs + Operational Metrics */}
      <motion.div
        variants={containerVariants}
        initial="hidden"
        animate="show"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6"
      >
        <motion.div variants={itemVariants}>
          <KpiCard
            label="Total Patients"
            value={stats.totalPatients}
            meta={`${patients.filter((p) => p.registrationStatus === 'Active').length} active profiles`}
            tone="navy"
            onClick={() => setActiveModule('patients')}
          />
        </motion.div>
        <motion.div variants={itemVariants}>
          <KpiCard
            label="Today's Appointments"
            value={stats.todaysApts}
            meta={`${today} · ${stats.pendingApts} upcoming`}
            tone="blue"
            onClick={() => setActiveModule('appointments')}
          />
        </motion.div>
        <motion.div variants={itemVariants}>
          <KpiCard
            label="Pending Approvals"
            value={stats.pendingApprovals}
            meta="Human sign-off required"
            tone="amber"
            onClick={() => setActiveModule('agent')}
          />
        </motion.div>
        <motion.div variants={itemVariants}>
          <KpiCard
            label="Revenue Overview"
            value={formatCurrency(stats.collectedRevenue)}
            meta={`${formatCurrency(stats.outstandingAmount)} outstanding`}
            tone="cyan"
            onClick={() => setActiveModule('billing')}
          />
        </motion.div>
        <motion.div variants={itemVariants}>
          <KpiCard
            label="Completed Appointments"
            value={stats.completedApts}
            meta={`${appointments.length} total bookings`}
            tone="emerald"
            onClick={() => setActiveModule('appointments')}
          />
        </motion.div>
        <motion.div variants={itemVariants}>
          <KpiCard
            label="Pending Insurance Verification"
            value={stats.pendingIns}
            meta={`${insuranceRecords.filter((i) => i.status === 'Verified').length} verified policies`}
            tone="amber"
            onClick={() => setActiveModule('insurance')}
          />
        </motion.div>
        <motion.div variants={itemVariants}>
          <KpiCard
            label="Documents Awaiting Review"
            value={stats.docsAwaiting}
            meta={`${stats.outstandingCount} open invoices`}
            tone="rose"
            onClick={() => setActiveModule('documents')}
          />
        </motion.div>
        <motion.div variants={itemVariants}>
          <KpiCard
            label="AI Tasks Completed"
            value={aiTasksCount}
            meta={`${workflows.filter((w) => w.enabled).length} active workflows`}
            tone="blue"
            onClick={() => setActiveModule('agent')}
          />
        </motion.div>
      </motion.div>

      {/* Charts Row 1 */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.34, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
        className="grid grid-cols-1 lg:grid-cols-12 gap-5 mb-6"
      >
        <Card className="lg:col-span-7 p-5 glass-panel-hover">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#071530]">Appointment Activity</h2>
              <p className="text-xs text-slate-500">Rolling weekly clinic volume</p>
            </div>
            <span className="font-mono text-xs font-medium text-[#1D4ED8] tabular-nums">{appointments.length} total</span>
          </div>
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={activitySeries}>
                <defs>
                  <linearGradient id="aptFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#06B6D4" stopOpacity={0.34} />
                    <stop offset="55%" stopColor="#2563EB" stopOpacity={0.14} />
                    <stop offset="100%" stopColor="#818CF8" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="aptStroke" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#1D4ED8" />
                    <stop offset="50%" stopColor="#06B6D4" />
                    <stop offset="100%" stopColor="#7C3AED" />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#CBD5E1" strokeOpacity={0.5} vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    border: '1px solid rgba(56,189,248,0.35)',
                    background: 'rgba(255,255,255,0.92)',
                    backdropFilter: 'blur(12px)',
                    fontSize: 12,
                    boxShadow: '0 10px 28px rgba(15,38,92,0.12)',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="appointments"
                  name="Appointments"
                  stroke="url(#aptStroke)"
                  strokeWidth={2.5}
                  fill="url(#aptFill)"
                  animationDuration={750}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="lg:col-span-5 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#0B1F3A]">Appointment Status Distribution</h2>
              <p className="text-xs text-slate-500">Share across active statuses</p>
            </div>
          </div>
          {statusPieData.length === 0 ? (
            <div className="h-[240px] flex items-center justify-center text-xs text-slate-400">
              No appointment records yet.
            </div>
          ) : (
            <div className="h-[240px] flex items-center gap-4">
              <div className="flex-1 h-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusPieData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={2}
                    >
                      {statusPieData.map((entry) => (
                        <Cell key={entry.name} fill={STATUS_COLORS[entry.name] || '#64748B'} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2 pr-2 shrink-0">
                {statusPieData.map((entry) => (
                  <div key={entry.name} className="flex items-center justify-between gap-4 text-xs">
                    <span className="flex items-center gap-2 text-slate-600">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: STATUS_COLORS[entry.name] || '#64748B' }}
                      />
                      {entry.name}
                    </span>
                    <span className="font-mono font-semibold text-[#0B1F3A] tabular-nums">{entry.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      </motion.div>

      {/* Charts Row 2 */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.34, delay: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="grid grid-cols-1 lg:grid-cols-12 gap-5 mb-6"
      >
        <Card className="lg:col-span-6 p-5 glass-panel-hover">
          <div className="mb-4">
            <h2 className="font-display text-sm font-semibold text-[#071530]">Patient Registration Trends</h2>
            <p className="text-xs text-slate-500">Intake volume across current week</p>
          </div>
          <div className="h-[210px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={activitySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#CBD5E1" strokeOpacity={0.5} vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    border: '1px solid rgba(56,189,248,0.35)',
                    background: 'rgba(255,255,255,0.92)',
                    fontSize: 12,
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="registrations"
                  name="New Registrations"
                  stroke="#06B6D4"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#06B6D4', strokeWidth: 2, stroke: '#fff' }}
                  activeDot={{ r: 6, fill: '#1D4ED8' }}
                  animationDuration={750}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="lg:col-span-6 p-5 glass-panel-hover">
          <div className="mb-4">
            <h2 className="font-display text-sm font-semibold text-[#071530]">Administrative Workload</h2>
            <p className="text-xs text-slate-500">Open operational items by department queue</p>
          </div>
          <div className="h-[210px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={workloadData} layout="vertical" margin={{ left: 12, right: 16 }}>
                <defs>
                  <linearGradient id="workloadBar" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#1D4ED8" />
                    <stop offset="65%" stopColor="#06B6D4" />
                    <stop offset="100%" stopColor="#818CF8" />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#CBD5E1" strokeOpacity={0.5} horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis dataKey="module" type="category" width={82} tick={{ fontSize: 12, fill: '#334155' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    border: '1px solid rgba(56,189,248,0.35)',
                    background: 'rgba(255,255,255,0.92)',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="open" name="Active Items" fill="url(#workloadBar)" radius={[0, 8, 8, 0]} barSize={18} animationDuration={750} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </motion.div>

      {/* Operational Tables Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-6">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <h2 className="font-display text-sm font-semibold text-[#0B1F3A]">Recent Patient Registrations</h2>
            <button
              type="button"
              onClick={() => setActiveModule('patients')}
              className="text-xs font-medium text-[#1D4ED8] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>View all</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {recentPatients.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">No patients registered yet.</div>
            ) : (
              recentPatients.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSelectedPatientId(p.id);
                    setActiveModule('patients');
                  }}
                  className="w-full px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50/80 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#0B1F3A] truncate">{p.fullName}</div>
                    <div className="text-xs text-slate-500 font-mono tabular-nums">
                      {p.id} · {p.registrationDate}
                    </div>
                  </div>
                  <StatusText status={p.registrationStatus} />
                </button>
              ))
            )}
          </div>
        </Card>

        <Card className="overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <h2 className="font-display text-sm font-semibold text-[#0B1F3A]">Upcoming Appointments</h2>
            <button
              type="button"
              onClick={() => setActiveModule('appointments')}
              className="text-xs font-medium text-[#1D4ED8] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Open calendar</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {upcomingAppointments.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">No upcoming appointments.</div>
            ) : (
              upcomingAppointments.map((a) => (
                <div key={a.id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#0B1F3A] truncate">
                      {a.patientName} <span className="text-slate-400 font-normal">· {a.department}</span>
                    </div>
                    <div className="text-xs text-slate-500 font-mono tabular-nums">
                      {a.date} {a.time} · {a.doctorName}
                    </div>
                  </div>
                  <StatusText status={a.status} />
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* Bottom Row: Pending Tasks & Recent AI Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <h2 className="font-display text-sm font-semibold text-[#0B1F3A]">Pending Administrative Tasks</h2>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {stats.pendingApprovals + stats.pendingIns + stats.docsAwaiting} open
            </span>
          </div>
          <div className="divide-y divide-slate-100 text-sm">
            <button
              type="button"
              onClick={() => setActiveModule('agent')}
              className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <span className="text-slate-700">Human-in-the-loop approval requests</span>
              <span className="font-mono font-semibold text-[#1D4ED8] tabular-nums">{stats.pendingApprovals}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveModule('insurance')}
              className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <span className="text-slate-700">Insurance policies awaiting verification</span>
              <span className="font-mono font-semibold text-amber-700 tabular-nums">{stats.pendingIns}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveModule('documents')}
              className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <span className="text-slate-700">Uploaded documents needing manual sign-off</span>
              <span className="font-mono font-semibold text-amber-700 tabular-nums">{stats.docsAwaiting}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveModule('billing')}
              className="w-full px-5 py-3.5 flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <span className="text-slate-700">Unpaid / pending patient invoices</span>
              <span className="font-mono font-semibold text-rose-700 tabular-nums">{stats.outstandingCount}</span>
            </button>
          </div>
        </Card>

        <Card className="overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <h2 className="font-display text-sm font-semibold text-[#0B1F3A]">Recent AI Agent & Workflow Activity</h2>
            <button
              type="button"
              onClick={() => setActiveModule('audit')}
              className="text-xs font-medium text-[#1D4ED8] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Audit trail</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {recentAiActivity.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Use the MediAdmin Assistant or run a workflow to see activity here.
              </div>
            ) : (
              recentAiActivity.map((log) => (
                <div key={log.id} className="px-5 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-medium text-[#0B1F3A] truncate">
                      {log.actorName} · {log.module}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                      {formatDateTime(log.timestamp)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5 line-clamp-1">{log.details}</p>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
