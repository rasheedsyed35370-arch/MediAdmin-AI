import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Clock, ShieldAlert, X, XCircle } from 'lucide-react';
import { cn } from '../../lib/utils';
import { FLOATING_Z } from '../../lib/floatingLayer';

// Smooth GPU-friendly counting number for KPI cards
export function AnimatedNumber({ value }: { value: string | number }) {
  const [display, setDisplay] = useState<string>(String(value));
  const prevNumRef = useRef<number>(0);

  useEffect(() => {
    const rawStr = String(value);
    const match = rawStr.match(/^([^0-9-]*)([0-9,]+(?:\.[0-9]+)?)(.*)$/);
    if (!match) {
      setDisplay(rawStr);
      return;
    }
    const [, prefix, numPart, suffix] = match;
    const target = parseFloat(numPart.replace(/,/g, ''));
    if (!Number.isFinite(target)) {
      setDisplay(rawStr);
      return;
    }
    const decimals = numPart.includes('.') ? numPart.split('.')[1].length : 0;
    const start = prevNumRef.current;
    prevNumRef.current = target;
    if (start === target) {
      setDisplay(rawStr);
      return;
    }
    const duration = 560;
    const t0 = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = start + (target - start) * eased;
      const formatted = current.toLocaleString('en-US', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      });
      setDisplay(`${prefix}${formatted}${suffix}`);
      if (progress < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        setDisplay(rawStr);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return <>{display}</>;
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: React.ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      className="relative flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between pb-5 mb-6"
    >
      <div className="min-w-0">
        <h1 className="font-display text-[24px] sm:text-[28px] font-bold tracking-tight bg-gradient-to-r from-white via-sky-100 to-cyan-300 bg-clip-text text-transparent text-balance drop-shadow-[0_2px_12px_rgba(34,211,238,0.22)]">
          {title}
        </h1>
        <p className="mt-1 text-sm text-sky-100/78 max-w-2xl">{description}</p>
      </div>
      {actions && <div className="flex items-center gap-2.5 flex-wrap shrink-0">{actions}</div>}
      <div
        className="absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-cyan-400/55 via-[#3B82F6]/35 to-indigo-400/15"
        aria-hidden="true"
      />
    </motion.div>
  );
}

export function Card({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('glass-panel rounded-2xl', className)}>
      {children}
    </div>
  );
}

export function KpiCard({
  label,
  value,
  meta,
  tone = 'navy',
  onClick,
}: {
  label: string;
  value: string | number;
  meta: string;
  tone?: 'navy' | 'blue' | 'cyan' | 'emerald' | 'amber' | 'rose';
  onClick?: () => void;
}) {
  const accentText: Record<string, string> = {
    navy: 'text-[#071530]',
    blue: 'text-[#1D4ED8]',
    cyan: 'text-[#0891B2]',
    emerald: 'text-emerald-700',
    amber: 'text-amber-700',
    rose: 'text-rose-700',
  };
  const topLine: Record<string, string> = {
    navy: 'from-[#071530]/60 via-[#2563EB]/40 to-transparent',
    blue: 'from-[#1D4ED8] via-[#38BDF8]/70 to-transparent',
    cyan: 'from-[#06B6D4] via-[#818CF8]/50 to-transparent',
    emerald: 'from-emerald-500 via-cyan-400/50 to-transparent',
    amber: 'from-amber-500 via-amber-300/50 to-transparent',
    rose: 'from-rose-500 via-pink-400/40 to-transparent',
  };
  const glowDot: Record<string, string> = {
    navy: 'bg-[#071530]/20',
    blue: 'bg-[#2563EB]/20',
    cyan: 'bg-[#06B6D4]/25',
    emerald: 'bg-emerald-400/25',
    amber: 'bg-amber-400/25',
    rose: 'bg-rose-400/25',
  };

  const inner = (
    <>
      <div
        className={cn('absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r', topLine[tone])}
        aria-hidden="true"
      />
      <div
        className={cn(
          'absolute -top-6 -right-6 w-20 h-20 rounded-full blur-2xl pointer-events-none transition-opacity duration-200 opacity-50 group-hover:opacity-90',
          glowDot[tone]
        )}
        aria-hidden="true"
      />
      <div className="relative text-[13px] font-medium text-slate-600 truncate">{label}</div>
      <div
        className={cn(
          'relative mt-2.5 font-mono text-[28px] font-semibold tracking-tight tabular-nums leading-none',
          accentText[tone]
        )}
      >
        <AnimatedNumber value={value} />
      </div>
      <div className="relative mt-2.5 text-xs text-slate-500 truncate">{meta}</div>
    </>
  );

  if (onClick) {
    return (
      <motion.button
        type="button"
        onClick={onClick}
        whileHover={{ y: -3 }}
        whileTap={{ scale: 0.99 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        className="group relative w-full overflow-hidden text-left glass-panel glass-panel-hover rounded-2xl p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/45 cursor-pointer"
      >
        {inner}
      </motion.button>
    );
  }

  return (
    <div className="group relative w-full overflow-hidden text-left glass-panel rounded-2xl p-5">
      {inner}
    </div>
  );
}

// Refined high-contrast status badge with icon + explicit label
export function StatusText({ status }: { status: string }) {
  const normalized = status.toLowerCase();
  let colorClass = 'text-slate-700 bg-slate-100/80 border-slate-200/80';
  let Icon = Clock;

  if (
    ['active', 'completed', 'confirmed', 'verified', 'paid', 'approved', 'succeeded', 'available'].includes(normalized)
  ) {
    colorClass = 'text-emerald-800 bg-emerald-50/85 border-emerald-200/80';
    Icon = CheckCircle2;
  } else if (
    ['rejected', 'cancelled', 'unpaid', 'failed', 'critical', 'suspended'].includes(normalized)
  ) {
    colorClass = 'text-rose-800 bg-rose-50/85 border-rose-200/80';
    Icon = XCircle;
  } else if (
    ['pending', 'pending review', 'under review', 'partially paid', 'incomplete', 'needs correction', 'rescheduled', 'warning', 'in clinic'].includes(normalized)
  ) {
    colorClass = 'text-amber-800 bg-amber-50/85 border-amber-200/80';
    Icon = AlertCircle;
  } else if (['scheduled', 'idle', 'info', 'on leave', 'paused', 'inactive'].includes(normalized)) {
    colorClass = 'text-[#1D4ED8] bg-blue-50/85 border-blue-200/80';
    Icon = Clock;
  }

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] font-medium whitespace-nowrap transition-colors duration-150',
        colorClass
      )}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}

export function PrimaryButton({
  children,
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1D4ED8] via-[#2563EB] to-[#0891B2] px-4 py-2 text-sm font-medium text-white shadow-[0_6px_18px_rgba(29,78,216,0.28)] hover:shadow-[0_10px_24px_rgba(6,182,212,0.36)] hover:brightness-105 active:scale-[0.98] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#06B6D4]/60 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer',
        className
      )}
    >
      {children}
    </button>
  );
}

export function SecondaryButton({
  children,
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200/90 bg-white/80 backdrop-blur-sm px-3.5 py-2 text-sm font-medium text-[#0B1F3A] shadow-[0_1px_2px_rgba(11,31,58,0.04)] hover:bg-white hover:border-[#38BDF8]/60 hover:text-[#1D4ED8] active:scale-[0.98] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer',
        className
      )}
    >
      {children}
    </button>
  );
}

export function DangerButton({
  children,
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200/90 bg-white/85 px-3.5 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50 hover:border-rose-300 active:scale-[0.98] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer',
        className
      )}
    >
      {children}
    </button>
  );
}

export function Field({
  label,
  error,
  required,
  children,
}: {
  label: string;
  error?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="block text-[13px] font-medium text-slate-700 mb-1.5">
        {label}
        {required && <span className="text-rose-600 ml-0.5">*</span>}
      </span>
      {children}
      {error && <span className="mt-1 block text-xs text-rose-600">{error}</span>}
    </label>
  );
}

export const inputClass =
  'w-full rounded-xl border border-slate-200/90 bg-white/85 backdrop-blur-sm px-3.5 py-2 text-sm text-[#0B1F3A] placeholder:text-slate-400 focus:bg-white focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#38BDF8]/25 transition-all';

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  maxWidth = 'max-w-xl',
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className={`fixed inset-0 ${FLOATING_Z.modal} flex items-center justify-center bg-[#040B1A]/55 backdrop-blur-sm p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]`}
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className={cn(
              'w-full bg-white/95 backdrop-blur-xl rounded-2xl border border-white/80 shadow-[0_24px_64px_rgba(4,11,26,0.32)] max-h-[90vh] flex flex-col overflow-hidden',
              maxWidth
            )}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200/80 px-6 py-4 bg-gradient-to-r from-[#F4F8FF] to-white shrink-0">
              <div className="min-w-0">
                <h2 className="font-display text-lg font-semibold text-[#071530]">{title}</h2>
                {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#071530] hover:rotate-90 transition-all duration-150 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto px-6 py-5 flex-1">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className={`fixed inset-0 ${FLOATING_Z.modal} flex justify-end bg-[#040B1A]/50 backdrop-blur-sm`}
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onClick={onClose}
        >
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-2xl bg-white/95 backdrop-blur-xl h-full border-l border-white/80 shadow-[0_0_50px_rgba(4,11,26,0.28)] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200/80 px-6 py-4 bg-gradient-to-r from-[#F4F8FF] to-white shrink-0">
              <div className="min-w-0">
                <h2 className="font-display text-lg font-semibold text-[#071530] truncate">{title}</h2>
                {subtitle && <p className="text-xs text-slate-500 mt-0.5 truncate">{subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close drawer"
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#071530] hover:rotate-90 transition-all duration-150 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto px-6 py-5 flex-1">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6">
      <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-50 to-cyan-50 border border-blue-100 text-[#1D4ED8] flex items-center justify-center mb-3.5 shadow-sm">
        <Icon className="w-5 h-5" />
      </div>
      <h3 className="font-display text-sm font-semibold text-[#071530]">{title}</h3>
      <p className="mt-1 text-xs text-slate-500 max-w-sm">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBanner({ message, onDismiss }: { message: string; onDismiss?: () => void }) {
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-rose-200/90 bg-rose-50/85 backdrop-blur-sm px-3.5 py-2.5 text-sm text-rose-800">
      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
      <span className="flex-1">{message}</span>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="text-rose-500 hover:text-rose-800 cursor-pointer"
          aria-label="Dismiss error"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorText: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorText: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, errorText: error.message };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F2F6FC] p-6">
          <div className="max-w-md w-full glass-panel rounded-2xl p-6">
            <div className="flex items-center gap-2 text-rose-700 font-display font-semibold text-base">
              <ShieldAlert className="w-5 h-5" />
              <span>Unexpected Interface Error</span>
            </div>
            <p className="mt-2 text-sm text-slate-600">
              Something interrupted rendering. Your stored records remain safe. Reload the workspace to continue.
            </p>
            <pre className="mt-3 rounded-xl bg-slate-50 border border-slate-200 p-3 text-[11px] font-mono text-slate-600 overflow-x-auto max-h-32">
              {this.state.errorText}
            </pre>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 w-full rounded-xl bg-gradient-to-r from-[#1D4ED8] to-[#0891B2] px-4 py-2 text-sm font-medium text-white cursor-pointer"
            >
              Reload MediAdmin AI
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
