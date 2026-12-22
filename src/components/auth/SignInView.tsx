import React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, ShieldCheck, Layers, CalendarClock, FileSearch } from 'lucide-react';
import { useMediAdmin } from '../../context/MediAdminContext';
import { ASSETS } from '../../types';
import { ErrorBanner } from '../ui/Primitives';
import { AmbientBackdrop } from '../ui/AmbientBackdrop';

export function SignInView() {
  const { signInWithGoogle, enterDemoMode, dataError, clearDataError } = useMediAdmin();

  return (
    <div className="relative min-h-screen grid lg:grid-cols-12 items-stretch overflow-hidden">
      <AmbientBackdrop variant="signin" />

      {/* Left Frosted Glass Authentication Column */}
      <div className="relative z-10 lg:col-span-5 flex flex-col justify-between bg-white/92 backdrop-blur-2xl px-8 py-10 sm:px-14 lg:px-16 border-r border-cyan-200/40 shadow-[8px_0_48px_rgba(2,8,23,0.45)]">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className="flex items-center gap-3">
            <div className="relative w-10 h-10 shrink-0">
              <span
                className="absolute -inset-0.5 rounded-xl bg-gradient-to-tr from-[#06B6D4] via-[#2563EB] to-[#818CF8] opacity-70 blur-[3px] animate-glow-breathe"
                aria-hidden="true"
              />
              <div className="relative w-10 h-10 rounded-xl overflow-hidden bg-white ring-1 ring-white">
                <img
                  src={ASSETS.avatarAI}
                  alt="MediAdmin AI emblem"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <span className="font-display text-lg font-bold tracking-tight bg-gradient-to-r from-[#071530] via-[#1D4ED8] to-[#0891B2] bg-clip-text text-transparent whitespace-nowrap">
              MediAdmin AI
            </span>
          </div>

          <div className="mt-12 lg:mt-16 max-w-md">
            <p className="text-xs font-semibold text-[#0891B2] tracking-wide">
              Healthcare Administrative Platform
            </p>
            <h1 className="mt-3 font-display text-3xl sm:text-[36px] font-bold tracking-tight text-[#071530] leading-[1.12] text-balance">
              Coordinated hospital operations,{' '}
              <span className="bg-gradient-to-r from-[#1D4ED8] via-[#06B6D4] to-[#7C3AED] bg-clip-text text-transparent">
                overseen by staff.
              </span>
            </h1>
            <p className="mt-4 text-[15px] text-slate-600 leading-relaxed">
              Manage patient registration, scheduling, insurance verification, billing, document
              extraction, multilingual voice assistance, and human approvals inside one futuristic
              workspace.
            </p>

            {dataError && (
              <div className="mt-6">
                <ErrorBanner message={dataError} onDismiss={clearDataError} />
              </div>
            )}

            <div className="mt-8 space-y-3">
              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.99 }}
                onClick={signInWithGoogle}
                className="w-full inline-flex items-center justify-center gap-3 rounded-xl bg-gradient-to-r from-[#071530] via-[#0E244D] to-[#1D4ED8] px-5 py-3.5 text-sm font-semibold text-white shadow-[0_10px_28px_rgba(7,21,48,0.28)] hover:shadow-[0_14px_34px_rgba(29,78,216,0.34)] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#06B6D4]/60 cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12S6.8 21.5 12 21.5c6.9 0 9.1-4.8 9.1-7.3 0-.5-.1-.9-.1-1.3H12z"
                  />
                </svg>
                <span>Sign in with Google (Cloud Firestore)</span>
              </motion.button>

              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.99 }}
                onClick={enterDemoMode}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200/90 bg-white/85 backdrop-blur-sm px-5 py-3.5 text-sm font-semibold text-[#071530] hover:bg-white hover:border-[#38BDF8]/70 hover:shadow-[0_8px_22px_rgba(6,182,212,0.14)] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40 cursor-pointer"
              >
                <span>Open Interactive Demo Sandbox</span>
                <ArrowRight className="w-4 h-4 text-[#1D4ED8]" />
              </motion.button>
            </div>

            <div className="mt-8 pt-6 border-t border-slate-200/70 grid grid-cols-1 gap-3.5 text-[13px] text-slate-600">
              <div className="flex items-start gap-2.5">
                <CalendarClock className="w-4 h-4 text-[#1D4ED8] mt-0.5 shrink-0" />
                <span>Real-time conflict checking across doctors, departments, and clinic slots.</span>
              </div>
              <div className="flex items-start gap-2.5">
                <FileSearch className="w-4 h-4 text-[#0891B2] mt-0.5 shrink-0" />
                <span>Multilingual voice & multimodal document AI with human confirmation gates.</span>
              </div>
              <div className="flex items-start gap-2.5">
                <Layers className="w-4 h-4 text-[#7C3AED] mt-0.5 shrink-0" />
                <span>Five role-based staff views with complete audit logging and controls.</span>
              </div>
            </div>
          </div>
        </motion.div>

        <div className="mt-10 pt-5 border-t border-slate-200/70 flex items-start gap-2 text-xs text-slate-500">
          <ShieldCheck className="w-4 h-4 text-[#0891B2] shrink-0 mt-0.5" />
          <p>
            Demonstration workspace using synthetic records only. Designed for healthcare
            administration — not medical diagnosis or treatment advice. Not certified for HIPAA
            production workloads without independent assessment.
          </p>
        </div>
      </div>

      {/* Right Living Digital Environment & Architectural Showcase */}
      <div className="hidden lg:block lg:col-span-7 relative z-10 overflow-hidden">
        <img
          src={ASSETS.heroLobby}
          alt="Modern hospital administrative atrium"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-22 mix-blend-luminosity"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#020816]/88 via-[#040E26]/28 to-transparent" />

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
          className="relative h-full flex flex-col justify-end p-14 text-white"
        >
          <p className="text-xs font-semibold tracking-wider text-cyan-300 uppercase">
            Northstar Regional Medical Center
          </p>
          <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight max-w-xl leading-snug text-balance">
            Built for front-desk clarity, faster payer verification, and accessible multilingual AI.
          </h2>
          <div className="mt-8 grid grid-cols-3 gap-5 max-w-xl glass-dark rounded-2xl p-6">
            <div>
              <div className="font-mono text-2xl font-semibold tabular-nums text-cyan-300">9+</div>
              <div className="mt-1 text-xs text-slate-200">Voice Languages</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-semibold tabular-nums text-white">5</div>
              <div className="mt-1 text-xs text-slate-200">Staff Access Roles</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-semibold tabular-nums text-indigo-300">100%</div>
              <div className="mt-1 text-xs text-slate-200">Human Review Gates</div>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
