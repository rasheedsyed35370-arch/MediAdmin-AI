import { AnimatePresence, motion } from 'framer-motion';
import { MediAdminProvider, useMediAdmin } from './context/MediAdminContext';
import { MotionPreferenceProvider } from './context/MotionContext';
import { ErrorBoundary } from './components/ui/Primitives';
import { AmbientBackdrop } from './components/ui/AmbientBackdrop';
import { SignInView } from './components/auth/SignInView';
import { AppShell } from './components/layout/AppShell';
import { FloatingAssistant } from './components/assistant/FloatingAssistant';
import { VoiceAssistant } from './components/assistant/VoiceAssistant';
import { OverviewDashboard } from './components/modules/OverviewDashboard';
import { PatientsModule } from './components/modules/PatientsModule';
import { AppointmentsModule } from './components/modules/AppointmentsModule';
import { AIAgentCenterModule } from './components/modules/AIAgentCenterModule';
import { InsuranceModule } from './components/modules/InsuranceModule';
import { BillingModule } from './components/modules/BillingModule';
import { DocumentsModule } from './components/modules/DocumentsModule';
import { WorkflowsModule } from './components/modules/WorkflowsModule';
import { NotificationsModule } from './components/modules/NotificationsModule';
import { AnalyticsModule } from './components/modules/AnalyticsModule';
import { StaffModule } from './components/modules/StaffModule';
import { AuditLogsModule } from './components/modules/AuditLogsModule';
import { SettingsModule } from './components/modules/SettingsModule';
import { ROLE_PERMISSIONS } from './types';

function WorkspaceRouter() {
  const { mode, authReady, activeModule, activeRole, loadingData } = useMediAdmin();

  if (!authReady) {
    return (
      <div className="relative min-h-screen flex items-center justify-center overflow-hidden">
        <AmbientBackdrop variant="voice" />
        <div className="relative z-10 text-center glass-dark rounded-2xl px-10 py-8">
          <div className="mx-auto w-12 h-12 rounded-full border-2 border-cyan-400/25 border-t-cyan-300 animate-spin mb-4 shadow-[0_0_20px_rgba(34,211,238,0.35)]" />
          <div className="font-display text-lg font-bold bg-gradient-to-r from-white via-sky-100 to-cyan-300 bg-clip-text text-transparent">
            MediAdmin AI
          </div>
          <p className="text-xs text-sky-200/75 mt-1">Initializing secure workspace...</p>
        </div>
      </div>
    );
  }

  if (mode === 'unauthenticated') {
    return <SignInView />;
  }

  const allowed = ROLE_PERMISSIONS[activeRole].modules;
  const resolvedModule = allowed.includes(activeModule) ? activeModule : 'overview';

  const renderModule = () => {
    if (loadingData) {
      return (
        <div className="space-y-4">
          <div className="h-9 w-64 bg-white/15 border border-cyan-300/25 rounded-xl animate-pulse" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-28 glass-panel opacity-75 rounded-2xl animate-pulse" />
            ))}
          </div>
          <div className="h-72 glass-panel opacity-75 rounded-2xl animate-pulse" />
        </div>
      );
    }

    switch (resolvedModule) {
      case 'overview':
        return <OverviewDashboard />;
      case 'patients':
        return <PatientsModule />;
      case 'appointments':
        return <AppointmentsModule />;
      case 'agent':
        return <AIAgentCenterModule />;
      case 'insurance':
        return <InsuranceModule />;
      case 'billing':
        return <BillingModule />;
      case 'documents':
        return <DocumentsModule />;
      case 'workflows':
        return <WorkflowsModule />;
      case 'notifications':
        return <NotificationsModule />;
      case 'analytics':
        return <AnalyticsModule />;
      case 'staff':
        return <StaffModule />;
      case 'audit':
        return <AuditLogsModule />;
      case 'settings':
        return <SettingsModule />;
      default:
        return <OverviewDashboard />;
    }
  };

  return (
    <>
      <AppShell>
        <AnimatePresence mode="wait">
          <motion.div
            key={resolvedModule}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          >
            {renderModule()}
          </motion.div>
        </AnimatePresence>
      </AppShell>
      <VoiceAssistant />
      <FloatingAssistant />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MotionPreferenceProvider>
        <MediAdminProvider>
          <WorkspaceRouter />
        </MediAdminProvider>
      </MotionPreferenceProvider>
    </ErrorBoundary>
  );
}
