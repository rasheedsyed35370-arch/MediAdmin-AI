import React from 'react';
import { motion } from 'framer-motion';
import { cn } from '../../lib/utils';

export type AICoreState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'success' | 'error';

interface AICoreOrbProps {
  state?: AICoreState;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
  children?: React.ReactNode;
}

const SIZE_MAP = {
  xs: { box: 'w-9 h-9', core: 'w-6 h-6', ring1: '-inset-0.5', ring2: '-inset-1.5' },
  sm: { box: 'w-14 h-14', core: 'w-10 h-10', ring1: '-inset-1', ring2: '-inset-2.5' },
  md: { box: 'w-24 h-24', core: 'w-16 h-16', ring1: '-inset-1.5', ring2: '-inset-3.5' },
  lg: { box: 'w-40 h-40 sm:w-48 sm:h-48', core: 'w-28 h-28 sm:w-36 sm:h-36', ring1: '-inset-2', ring2: '-inset-5' },
};

const STATE_STYLES: Record<
  AICoreState,
  {
    aura: string;
    sphere: string;
    ringBorder: string;
    conic: string;
    dotColor: string;
    label: string;
  }
> = {
  idle: {
    aura: 'from-[#1769FF]/40 via-[#00D9FF]/35 to-[#786BFF]/30',
    sphere: 'from-[#08172E] via-[#1769FF] to-[#00D9FF]',
    ringBorder: 'border-[#8BEAFF]/45',
    conic: 'conic-gradient(from 0deg, #00D9FF, transparent 35%, #1769FF 62%, transparent 82%, #786BFF)',
    dotColor: 'bg-[#8BEAFF]',
    label: 'Idle',
  },
  listening: {
    aura: 'from-[#00D9FF]/60 via-[#8BEAFF]/45 to-[#1769FF]/45',
    sphere: 'from-[#05233E] via-[#00D9FF] to-[#1769FF]',
    ringBorder: 'border-[#00D9FF]/80',
    conic: 'conic-gradient(from 0deg, #00D9FF, #8BEAFF 28%, transparent 55%, #00D9FF 82%, #1769FF)',
    dotColor: 'bg-white',
    label: 'Listening',
  },
  thinking: {
    aura: 'from-[#1769FF]/55 via-[#786BFF]/50 to-[#00D9FF]/45',
    sphere: 'from-[#08172E] via-[#786BFF] to-[#00D9FF]',
    ringBorder: 'border-[#786BFF]/75',
    conic: 'conic-gradient(from 0deg, #00D9FF, #1769FF 32%, #786BFF 65%, transparent 88%, #00D9FF)',
    dotColor: 'bg-[#8BEAFF]',
    label: 'Thinking',
  },
  speaking: {
    aura: 'from-[#00D9FF]/50 via-[#786BFF]/45 to-[#8BEAFF]/45',
    sphere: 'from-[#0891B2] via-[#1769FF] to-[#786BFF]',
    ringBorder: 'border-[#8BEAFF]/70',
    conic: 'conic-gradient(from 0deg, #8BEAFF, #00D9FF 35%, #786BFF 70%, transparent 90%, #8BEAFF)',
    dotColor: 'bg-white',
    label: 'Speaking',
  },
  success: {
    aura: 'from-emerald-400/55 via-[#00D9FF]/45 to-emerald-300/35',
    sphere: 'from-[#064E3B] via-emerald-500 to-[#00D9FF]',
    ringBorder: 'border-emerald-300/80',
    conic: 'conic-gradient(from 0deg, #34D399, #00D9FF 45%, transparent 78%, #34D399)',
    dotColor: 'bg-emerald-200',
    label: 'Success',
  },
  error: {
    aura: 'from-rose-500/55 via-amber-400/40 to-rose-500/35',
    sphere: 'from-[#4C0519] via-rose-600 to-amber-500',
    ringBorder: 'border-rose-300/80',
    conic: 'conic-gradient(from 0deg, #FB7185, #FBBF24 45%, transparent 75%, #FB7185)',
    dotColor: 'bg-rose-200',
    label: 'Error',
  },
};

export function AICoreOrb({ state = 'idle', size = 'md', className, children }: AICoreOrbProps) {
  const s = SIZE_MAP[size];
  const st = STATE_STYLES[state];
  const isWave = state === 'listening' || state === 'speaking';
  const isFast = state === 'thinking';

  return (
    <div
      className={cn('relative inline-flex items-center justify-center shrink-0 select-none', s.box, className)}
      aria-label={`AI Intelligence Core: ${st.label}`}
    >
      {/* Volumetric outer glow halo */}
      <span
        aria-hidden="true"
        className={cn(
          'absolute inset-0 rounded-full bg-gradient-to-tr blur-xl opacity-75 animate-glow-breathe pointer-events-none transition-colors duration-300',
          st.aura
        )}
      />

      {/* Expanding energy waves for Listening / Speaking / Success */}
      {(isWave || state === 'success') && (
        <>
          <span
            aria-hidden="true"
            className={cn('absolute inset-1 rounded-full border-2 animate-sonar pointer-events-none', st.ringBorder)}
          />
          {isWave && (
            <span
              aria-hidden="true"
              className={cn('absolute inset-1 rounded-full border animate-sonar pointer-events-none', st.ringBorder)}
              style={{ animationDelay: '0.85s' }}
            />
          )}
        </>
      )}

      {/* Outer tilted luminous orbital ring */}
      <span
        aria-hidden="true"
        className={cn('absolute rounded-full p-[1.5px] pointer-events-none', s.ring2, isFast ? 'animate-spin-slow' : 'animate-spin-ultra-slow')}
        style={{
          background: st.conic,
          WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
          WebkitMaskComposite: 'xor',
          maskComposite: 'exclude',
          animationDuration: isFast ? '1.8s' : '9s',
        }}
      />

      {/* Inner subtle crisp ring */}
      <span
        aria-hidden="true"
        className={cn('absolute rounded-full border pointer-events-none transition-colors duration-300', s.ring1, st.ringBorder)}
      />

      {/* Orbiting neural micro-particles (md/lg/sm) */}
      {size !== 'xs' && (
        <span
          aria-hidden="true"
          className="absolute inset-0 animate-spin-ultra-slow pointer-events-none"
          style={{ animationDuration: isFast ? '3.2s' : '11s' }}
        >
          <span className={cn('absolute top-0 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full shadow-[0_0_8px_#00D9FF]', st.dotColor)} />
          <span className={cn('absolute bottom-1 right-1/4 w-1 h-1 rounded-full opacity-80', st.dotColor)} />
        </span>
      )}

      {/* Layered 3D-inspired core sphere */}
      <motion.div
        animate={
          state === 'thinking'
            ? { scale: [0.96, 1.04, 0.96] }
            : isWave
            ? { scale: [0.97, 1.05, 0.97] }
            : { scale: [1, 1.025, 1] }
        }
        transition={{ duration: isFast ? 1.4 : isWave ? 1.6 : 3.4, repeat: Infinity, ease: 'easeInOut' }}
        className={cn(
          'relative z-10 rounded-full flex items-center justify-center overflow-hidden border border-white/35 bg-gradient-to-br shadow-[0_12px_32px_rgba(0,217,255,0.32),inset_0_2px_10px_rgba(244,249,255,0.35)] transition-colors duration-300',
          s.core,
          st.sphere
        )}
      >
        {/* Top specular glass reflection (Apple-level sphere depth) */}
        <span
          aria-hidden="true"
          className="absolute top-[8%] left-[16%] w-[52%] h-[36%] rounded-full bg-gradient-to-b from-white/55 to-transparent blur-[2px] pointer-events-none"
        />
        {/* Subtle bottom rim caustic */}
        <span
          aria-hidden="true"
          className="absolute bottom-[4%] right-[14%] w-[48%] h-[22%] rounded-full bg-[#8BEAFF]/35 blur-[4px] pointer-events-none"
        />
        <div className="relative z-10 flex items-center justify-center">{children}</div>
      </motion.div>
    </div>
  );
}
