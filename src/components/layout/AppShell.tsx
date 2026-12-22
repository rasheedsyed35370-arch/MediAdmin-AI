import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  BarChart3,
  Bell,
  Bot,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  CreditCard,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  Shield,
  Sparkles,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useMediAdmin } from '../../context/MediAdminContext';
import { useMotionPreference } from '../../context/MotionContext';
import { emitEnvEvent } from '../../lib/environmentEvents';
import { cn } from '../../lib/utils';
import { DOCK_CLASSES, FLOATING_Z } from '../../lib/floatingLayer';
import { ASSETS, ROLE_PERMISSIONS, type ModuleKey, type StaffRole } from '../../types';
import { AmbientBackdrop } from '../ui/AmbientBackdrop';

interface NavItem {
  key: ModuleKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { key: 'overview', label: 'Overview Dashboard', icon: LayoutDashboard },
  { key: 'patients', label: 'Patients', icon: Users },
  { key: 'appointments', label: 'Appointments', icon: CalendarDays },
  { key: 'agent', label: 'AI Agent & Approvals', icon: Bot },
  { key: 'insurance', label: 'Insurance Management', icon: Shield },
  { key: 'billing', label: 'Billing & Payments', icon: CreditCard },
  { key: 'documents', label: 'Document Center', icon: FileText },
  { key: 'workflows', label: 'Workflow Automation', icon: Activity },
  { key: 'notifications', label: 'Notifications', icon: Bell },
  { key: 'analytics', label: 'Analytics & Reports', icon: BarChart3 },
  { key: 'staff', label: 'Staff Management', icon: UserCheck },
  { key: 'audit', label: 'Audit Logs', icon: ClipboardList },
  { key: 'settings', label: 'Settings', icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    mode,
    currentUser,
    activeRole,
    setPreviewRole,
    activeModule,
    setActiveModule,
    globalSearch,
    setGlobalSearch,
    notifications,
    approvalRequests,
    signOutUser,
    toasts,
    dismissToast,
    settings,
  } = useMediAdmin();
  const { animationsEnabled, toggleAnimations } = useMotionPreference();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [clockText, setClockText] = useState('');

  useEffect(() => {
    const updateClock = () => {
      setClockText(
        new Date().toLocaleString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
        })
      );
    };
    updateClock();
    const timer = window.setInterval(updateClock, 30000);
    return () => window.clearInterval(timer);
  }, []);

  // Broadcast active module to the intelligent digital environment
  useEffect(() => {
    emitEnvEvent({ type: 'page-change', module: activeModule });
  }, [activeModule]);

  // Trigger a subtle cyan sweep wave when a new success operation toast appears
  const lastSuccessToastIdRef = React.useRef<string | null>(null);
  useEffect(() => {
    const latestSuccess = [...toasts].reverse().find((t) => !t.tone || t.tone === 'success');
    if (latestSuccess && latestSuccess.id !== lastSuccessToastIdRef.current) {
      lastSuccessToastIdRef.current = latestSuccess.id;
      emitEnvEvent({ type: 'operation-success' });
    }
  }, [toasts]);

  const allowedModules = ROLE_PERMISSIONS[activeRole].modules;
  const visibleNav = NAV_ITEMS.filter((item) => allowedModules.includes(item.key));
  const unreadCount = notifications.filter((n) => !n.read).length;
  const pendingApprovals = approvalRequests.filter((r) => r.status === 'Pending').length;
  const canSwitchRole = mode === 'demo' || currentUser?.role === 'Administrator';

  const handleSelectNav = (key: ModuleKey) => {
    setActiveModule(key);
    setMobileOpen(false);
  };

  const renderSidebarContent = (isMobile = false) => (
    <div className="relative flex flex-col h-full bg-gradient-to-b from-[#050B18] via-[#08172E] to-[#0B1638] text-[#F4F9FF] select-none overflow-hidden border-r border-[#00D9FF]/18">
      {/* Subtle Sidebar Neural Grid & Volumetric Glow */}
      <div className="absolute inset-0 bg-sidebar-grid opacity-55 pointer-events-none" aria-hidden="true" />
      <div
        className="absolute -top-20 -left-16 w-52 h-52 rounded-full blur-3xl opacity-25 pointer-events-none"
        style={{ background: 'radial-gradient(circle, #00D9FF 0%, transparent 70%)' }}
        aria-hidden="true"
      />
      <div
        className="absolute bottom-8 -right-12 w-48 h-48 rounded-full blur-3xl opacity-22 pointer-events-none"
        style={{ background: 'radial-gradient(circle, #786BFF 0%, transparent 70%)' }}
        aria-hidden="true"
      />

      {/* Brand Header */}
      <div
        className={cn(
          'relative h-16 flex items-center border-b border-[#8BEAFF]/12 shrink-0',
          collapsed && !isMobile ? 'justify-center px-2' : 'justify-between px-4'
        )}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="relative w-9 h-9 shrink-0">
            <span
              className={cn(
                'absolute -inset-0.5 rounded-xl bg-gradient-to-tr from-[#00D9FF] via-[#1769FF] to-[#786BFF] opacity-75 blur-[3px]',
                animationsEnabled && 'animate-glow-breathe'
              )}
              aria-hidden="true"
            />
            <div className="relative w-9 h-9 rounded-xl overflow-hidden bg-white ring-1 ring-white/50">
              <img
                src={ASSETS.avatarAI}
                alt="MediAdmin AI"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0 leading-tight">
              <div className="font-display text-[15px] font-bold tracking-tight bg-gradient-to-r from-[#F4F9FF] via-[#8BEAFF] to-[#00D9FF] bg-clip-text text-transparent truncate whitespace-nowrap">
                MediAdmin AI
              </div>
              <div className="text-[10px] font-mono tracking-widest text-[#8BEAFF]/65 uppercase truncate">
                Team OmniX AI
              </div>
            </div>
          )}
        </div>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer transition-colors"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-cyan-300 transition-colors cursor-pointer"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* Navigation Items with Glowing Active Layout Transition */}
      <nav className="relative flex-1 overflow-y-auto py-3 px-2.5 space-y-1" aria-label="Primary navigation">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active = activeModule === item.key;
          const badge =
            item.key === 'notifications' && unreadCount > 0
              ? unreadCount
              : item.key === 'agent' && pendingApprovals > 0
              ? pendingApprovals
              : 0;

          return (
            <button
              key={item.key}
              type="button"
              onClick={() => handleSelectNav(item.key)}
              title={collapsed && !isMobile ? item.label : undefined}
              className={cn(
                'group relative w-full flex items-center gap-3 rounded-xl text-[13px] font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap',
                collapsed && !isMobile ? 'justify-center px-2 py-2.5' : 'px-3 py-2.5',
                active ? 'text-white' : 'text-slate-300 hover:text-white'
              )}
            >
              {active && (
                <motion.span
                  layoutId={isMobile ? 'sidebar-mobile-active' : 'sidebar-desktop-active'}
                  transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                  className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#1769FF]/90 via-[#1769FF]/75 to-[#00D9FF]/45 border border-[#00D9FF]/45 shadow-[0_8px_22px_rgba(0,217,255,0.28)]"
                  aria-hidden="true"
                >
                  <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#8BEAFF] shadow-[0_0_10px_#00D9FF]" />
                </motion.span>
              )}
              {!active && (
                <span
                  className="absolute inset-0 rounded-xl bg-white/0 group-hover:bg-white/8 transition-colors duration-150"
                  aria-hidden="true"
                />
              )}
              <Icon
                className={cn(
                  'relative w-4 h-4 shrink-0 transition-transform duration-150 group-hover:scale-110',
                  active ? 'text-cyan-200' : 'text-slate-400 group-hover:text-cyan-300'
                )}
              />
              {(!collapsed || isMobile) && (
                <>
                  <span className="relative truncate flex-1 text-left">{item.label}</span>
                  {badge > 0 && (
                    <span
                      className={cn(
                        'relative font-mono text-[11px] tabular-nums font-semibold px-1.5 py-0.5 rounded-md',
                        active
                          ? 'bg-white/25 text-white'
                          : 'bg-cyan-400/20 text-cyan-200 border border-cyan-300/20'
                      )}
                    >
                      {badge}
                    </span>
                  )}
                </>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom Account Section */}
      <div className="relative border-t border-white/10 p-3 shrink-0">
        {(!collapsed || isMobile) && (
          <div className="mb-2 px-2.5 py-1.5 rounded-xl bg-white/6 border border-white/10 text-[11px] text-cyan-100/90 truncate">
            {mode === 'demo' ? 'Local Demo Sandbox' : 'Cloud Firestore Connected'}
          </div>
        )}
        <button
          type="button"
          onClick={signOutUser}
          title={collapsed && !isMobile ? 'Sign out' : undefined}
          className={cn(
            'w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer',
            collapsed && !isMobile && 'justify-center'
          )}
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {(!collapsed || isMobile) && <span>{mode === 'demo' ? 'Exit Sandbox' : 'Sign Out'}</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="relative min-h-screen flex">
      {/* Futuristic Subtle Animated Ambient Backdrop */}
      <AmbientBackdrop />

      {/* Desktop Sidebar */}
      <motion.aside
        initial={false}
        animate={{ width: collapsed ? 76 : 260 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        className="hidden lg:block shrink-0 sticky top-0 h-screen z-30 shadow-[4px_0_30px_rgba(4,11,26,0.18)]"
      >
        {renderSidebarContent(false)}
      </motion.aside>

      {/* Mobile Slide-Over Sidebar */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            data-modal-overlay="true"
            className={`fixed inset-0 ${FLOATING_Z.modal} lg:hidden flex bg-[#040B1A]/60 backdrop-blur-sm`}
            onClick={() => setMobileOpen(false)}
          >
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="w-[268px] h-full shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {renderSidebarContent(true)}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="relative z-10 flex-1 min-w-0 flex flex-col">
        {/* Frosted Midnight Command Bar */}
        <header className="sticky top-0 z-20 h-16 bg-[#050B18]/72 backdrop-blur-2xl border-b border-[#00D9FF]/20 shadow-[inset_0_1px_0_rgba(139,234,255,0.12),0_10px_30px_rgba(5,11,24,0.5)] px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0 flex-1 max-w-xl">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="lg:hidden rounded-xl p-2 text-[#F4F9FF] hover:bg-white/10 hover:text-[#00D9FF] cursor-pointer transition-colors"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="relative flex-1 min-w-0 max-w-sm">
              <Search className="w-4 h-4 text-[#00D9FF]/80 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search patients, IDs, bills..."
                aria-label="Global search"
                className="w-full rounded-xl border border-[#8BEAFF]/22 bg-[#08172E]/70 pl-9 pr-3 py-1.5 text-sm text-[#F4F9FF] placeholder:text-[#8BEAFF]/45 focus:bg-[#08172E] focus:border-[#00D9FF]/70 focus:outline-none focus:ring-2 focus:ring-[#00D9FF]/25 transition-all"
              />
            </div>
            <div className="hidden xl:flex items-center gap-2 min-w-0 pl-2 border-l border-[#8BEAFF]/18">
              <span className="w-1.5 h-1.5 rounded-full bg-[#00D9FF] shadow-[0_0_8px_#00D9FF] shrink-0" aria-hidden="true" />
              <span className="text-xs font-medium text-[#8BEAFF]/80 truncate max-w-[210px]">
                {settings.facilityName}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3.5 shrink-0">
            <span className="hidden md:inline font-mono text-xs text-sky-200/70 tabular-nums whitespace-nowrap">
              {clockText}
            </span>

            {/* In-App Animation / Reduced Motion Toggle */}
            <button
              type="button"
              onClick={toggleAnimations}
              title={animationsEnabled ? 'Reduce animations' : 'Enable animations'}
              aria-label={animationsEnabled ? 'Reduce animations' : 'Enable animations'}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-all cursor-pointer whitespace-nowrap',
                animationsEnabled
                  ? 'border-cyan-300/40 bg-cyan-400/14 text-cyan-200 hover:bg-cyan-400/22 shadow-[0_0_16px_-4px_rgba(34,211,238,0.4)]'
                  : 'border-white/18 bg-white/8 text-slate-300 hover:text-white'
              )}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">{animationsEnabled ? 'Motion On' : 'Calm Mode'}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveModule('notifications')}
              aria-label="Notifications"
              className="relative rounded-xl p-2 text-sky-100 hover:bg-white/10 hover:text-cyan-300 transition-colors cursor-pointer"
            >
              <Bell className="w-[18px] h-[18px]" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-gradient-to-r from-[#1D4ED8] to-[#06B6D4] text-[10px] font-mono font-semibold text-white flex items-center justify-center tabular-nums shadow-[0_0_12px_rgba(34,211,238,0.55)]">
                  {unreadCount}
                </span>
              )}
            </button>

            <div className="h-6 w-px bg-cyan-300/20 hidden sm:block" aria-hidden="true" />

            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full overflow-hidden ring-2 ring-cyan-300/55 bg-slate-800 shrink-0 shadow-[0_0_12px_rgba(34,211,238,0.3)]">
                <img
                  src={currentUser?.avatarUrl || ASSETS.avatarAdmin}
                  alt={currentUser?.displayName || 'Staff User'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="hidden sm:block min-w-0 leading-tight">
                <div className="text-[13px] font-semibold text-white truncate max-w-[140px]">
                  {currentUser?.displayName || 'Staff User'}
                </div>
                {canSwitchRole ? (
                  <select
                    aria-label="Switch active role view"
                    value={activeRole}
                    onChange={(e) => setPreviewRole(e.target.value as StaffRole)}
                    className="text-[11px] font-semibold text-cyan-300 bg-transparent focus:outline-none cursor-pointer -ml-0.5 [&>option]:bg-[#071530] [&>option]:text-white"
                  >
                    <option value="Administrator">Administrator</option>
                    <option value="Receptionist">Receptionist</option>
                    <option value="Doctor">Doctor</option>
                    <option value="Billing Staff">Billing Staff</option>
                    <option value="Insurance Staff">Insurance Staff</option>
                  </select>
                ) : (
                  <div className="text-[11px] font-semibold text-cyan-300 whitespace-nowrap">{activeRole}</div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Scrollable Module Viewport — generous bottom clearance so inline form Submit buttons scroll clear of floating widgets */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))] sm:pb-32">
          {children}
        </main>
      </div>

      {/* Animated Frosted Toast Notifications */}
      <div className={`${DOCK_CLASSES.toastStack} ${FLOATING_Z.toast} flex flex-col gap-2 max-w-[calc(100vw-8.5rem)] sm:max-w-sm pointer-events-none no-print`}>
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className={cn(
                'pointer-events-auto flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-sm shadow-xl backdrop-blur-xl',
                toast.tone === 'error'
                  ? 'bg-rose-50/95 border-rose-200 text-rose-800'
                  : toast.tone === 'info'
                  ? 'bg-white/92 border-cyan-200 text-[#071530]'
                  : 'bg-white/92 border-emerald-200 text-emerald-900'
              )}
            >
              <span>{toast.text}</span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
