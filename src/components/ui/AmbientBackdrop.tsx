import React, { useEffect, useRef } from 'react';
import { useMotionPreference } from '../../context/MotionContext';
import { subscribeEnvEvent, type EnvEventPayload } from '../../lib/environmentEvents';
import type { ModuleKey } from '../../types';

interface NeuralNode {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  z: number; // depth 0.35..1
  vx: number;
  vy: number;
  radius: number;
  pulsePhase: number;
  pulseSpeed: number;
  hue: 'cyan' | 'blue' | 'lavender';
}

interface FloatingParticle {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  z: number; // depth 0.25..1
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  twinklePhase: number;
  twinkleSpeed: number;
  color: string;
}

interface Impulse {
  fromIdx: number;
  toIdx: number;
  progress: number;
  speed: number;
  hue: 'cyan' | 'blue' | 'lavender';
}

interface WaveRipple {
  x: number; // normalized
  y: number; // normalized
  radius: number; // px
  maxRadius: number;
  alpha: number;
  color: string;
  speed: number;
  lineWidth: number;
}

interface HubNodeDef {
  id: string;
  label: string;
  nx: number;
  ny: number;
  glyph: 'patient' | 'hospital' | 'doctor' | 'admin' | 'ai' | 'records' | 'calendar';
}

interface SpherePoint {
  x: number;
  y: number;
  z: number;
}

const HUB_NODES: HubNodeDef[] = [
  { id: 'patients', label: 'PATIENTS', nx: 0.14, ny: 0.24, glyph: 'patient' },
  { id: 'hospitals', label: 'HOSPITALS', nx: 0.11, ny: 0.72, glyph: 'hospital' },
  { id: 'doctors', label: 'DOCTORS', nx: 0.36, ny: 0.87, glyph: 'doctor' },
  { id: 'admin', label: 'ADMINISTRATION', nx: 0.54, ny: 0.12, glyph: 'admin' },
  { id: 'records', label: 'DIGITAL RECORDS', nx: 0.88, ny: 0.78, glyph: 'records' },
  { id: 'appointments', label: 'APPOINTMENTS', nx: 0.65, ny: 0.86, glyph: 'calendar' },
  { id: 'ai', label: 'AI INTELLIGENCE', nx: 0.84, ny: 0.24, glyph: 'ai' },
];

const HUB_LINKS: Array<[number, number]> = [
  [0, 6], // Patients -> AI
  [1, 0], // Hospitals -> Patients
  [1, 2], // Hospitals -> Doctors
  [2, 5], // Doctors -> Appointments
  [3, 6], // Admin -> AI
  [3, 0], // Admin -> Patients
  [5, 6], // Appointments -> AI
  [4, 6], // Records -> AI
  [4, 5], // Records -> Appointments
  [2, 6], // Doctors -> AI
];

const MODULE_ACCENTS: Record<ModuleKey, { r: number; g: number; b: number; boost: number }> = {
  overview: { r: 34, g: 211, b: 238, boost: 1.16 },
  patients: { r: 56, g: 189, b: 248, boost: 1.0 },
  appointments: { r: 6, g: 182, b: 212, boost: 1.05 },
  agent: { r: 129, g: 140, b: 248, boost: 1.24 },
  insurance: { r: 59, g: 130, b: 246, boost: 1.0 },
  billing: { r: 14, g: 165, b: 233, boost: 0.98 },
  documents: { r: 96, g: 165, b: 250, boost: 1.02 },
  workflows: { r: 34, g: 211, b: 238, boost: 1.12 },
  notifications: { r: 56, g: 189, b: 248, boost: 1.06 },
  analytics: { r: 129, g: 140, b: 248, boost: 1.1 },
  staff: { r: 59, g: 130, b: 246, boost: 0.96 },
  audit: { r: 99, g: 102, b: 241, boost: 0.96 },
  settings: { r: 56, g: 189, b: 248, boost: 0.94 },
};

// Fibonacci lattice for the 3D AI Intelligence Core neural sphere
function createSpherePoints(count: number): SpherePoint[] {
  const pts: SpherePoint[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    pts.push({
      x: Math.cos(theta) * r,
      y,
      z: Math.sin(theta) * r,
    });
  }
  return pts;
}

function drawHubGlyph(
  ctx: CanvasRenderingContext2D,
  glyph: HubNodeDef['glyph'],
  cx: number,
  cy: number,
  size: number
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineWidth = 1.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (glyph) {
    case 'patient':
      ctx.beginPath();
      ctx.arc(0, -size * 0.28, size * 0.24, 0, Math.PI * 2);
      ctx.moveTo(-size * 0.42, size * 0.42);
      ctx.quadraticCurveTo(0, 0, size * 0.42, size * 0.42);
      ctx.stroke();
      break;
    case 'hospital':
      ctx.beginPath();
      ctx.moveTo(0, -size * 0.42);
      ctx.lineTo(0, size * 0.42);
      ctx.moveTo(-size * 0.42, 0);
      ctx.lineTo(size * 0.42, 0);
      ctx.stroke();
      break;
    case 'doctor':
      ctx.beginPath();
      ctx.arc(-size * 0.22, -size * 0.16, size * 0.14, Math.PI, 0);
      ctx.moveTo(-size * 0.36, -size * 0.16);
      ctx.lineTo(-size * 0.36, size * 0.08);
      ctx.quadraticCurveTo(-size * 0.36, size * 0.36, 0, size * 0.36);
      ctx.quadraticCurveTo(size * 0.36, size * 0.36, size * 0.36, size * 0.08);
      ctx.lineTo(size * 0.36, -size * 0.1);
      ctx.moveTo(size * 0.36, -size * 0.2);
      ctx.arc(size * 0.36, -size * 0.22, size * 0.1, 0, Math.PI * 2);
      ctx.stroke();
      break;
    case 'admin':
      ctx.beginPath();
      ctx.rect(-size * 0.38, -size * 0.36, size * 0.76, size * 0.72);
      ctx.moveTo(-size * 0.2, -size * 0.12);
      ctx.lineTo(size * 0.2, -size * 0.12);
      ctx.moveTo(-size * 0.2, size * 0.12);
      ctx.lineTo(size * 0.12, size * 0.12);
      ctx.stroke();
      break;
    case 'records':
      ctx.beginPath();
      ctx.moveTo(-size * 0.3, -size * 0.42);
      ctx.lineTo(size * 0.14, -size * 0.42);
      ctx.lineTo(size * 0.32, -size * 0.24);
      ctx.lineTo(size * 0.32, size * 0.42);
      ctx.lineTo(-size * 0.3, size * 0.42);
      ctx.closePath();
      ctx.moveTo(-size * 0.14, 0);
      ctx.lineTo(size * 0.16, 0);
      ctx.moveTo(-size * 0.14, size * 0.2);
      ctx.lineTo(size * 0.12, size * 0.2);
      ctx.stroke();
      break;
    case 'calendar':
      ctx.beginPath();
      ctx.rect(-size * 0.38, -size * 0.28, size * 0.76, size * 0.66);
      ctx.moveTo(-size * 0.38, -size * 0.08);
      ctx.lineTo(size * 0.38, -size * 0.08);
      ctx.moveTo(-size * 0.18, -size * 0.4);
      ctx.lineTo(-size * 0.18, -size * 0.18);
      ctx.moveTo(size * 0.18, -size * 0.4);
      ctx.lineTo(size * 0.18, -size * 0.18);
      ctx.stroke();
      break;
    case 'ai':
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.22, 0, Math.PI * 2);
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        ctx.moveTo(Math.cos(a) * size * 0.24, Math.sin(a) * size * 0.24);
        ctx.lineTo(Math.cos(a) * size * 0.46, Math.sin(a) * size * 0.46);
      }
      ctx.stroke();
      break;
  }
  ctx.restore();
}

export function AmbientBackdrop({
  variant = 'workspace',
}: {
  variant?: 'workspace' | 'voice' | 'signin';
}) {
  const { animationsEnabled } = useMotionPreference();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sweepRef = useRef<HTMLDivElement | null>(null);

  // Live reactive environment state held in a ref to avoid React re-renders during animation
  const envRef = useRef({
    accentR: 34,
    accentG: 211,
    accentB: 238,
    targetR: 34,
    targetG: 211,
    targetB: 238,
    activity: 1,
    targetActivity: 1,
    assistantOpen: false,
    assistantGlow: 0,
    voicePhase: 'idle' as 'idle' | 'listening' | 'processing' | 'speaking' | 'error',
    voicePulseTimer: 0,
    mouseX: 0.5,
    mouseY: 0.5,
    smoothMouseX: 0.5,
    smoothMouseY: 0.5,
    ripples: [] as WaveRipple[],
    successSweep: 0,
  });

  useEffect(() => {
    const corePos =
      variant === 'voice'
        ? { x: 0.5, y: 0.45 }
        : variant === 'signin'
        ? { x: 0.72, y: 0.36 }
        : { x: 0.82, y: 0.25 };

    const triggerRipple = (
      x: number,
      y: number,
      color: string,
      maxRadius: number,
      speed: number,
      lineWidth = 1.6
    ) => {
      if (envRef.current.ripples.length > 10) {
        envRef.current.ripples.shift();
      }
      envRef.current.ripples.push({
        x,
        y,
        radius: 26,
        maxRadius,
        alpha: 0.55,
        color,
        speed,
        lineWidth,
      });
    };

    const unsub = subscribeEnvEvent((payload: EnvEventPayload) => {
      const env = envRef.current;
      switch (payload.type) {
        case 'page-change': {
          const accent = MODULE_ACCENTS[payload.module] || MODULE_ACCENTS.overview;
          env.targetR = accent.r;
          env.targetG = accent.g;
          env.targetB = accent.b;
          env.targetActivity = accent.boost;
          // Subtle ambient wave on navigation
          triggerRipple(
            corePos.x,
            corePos.y,
            `rgb(${accent.r}, ${accent.g}, ${accent.b})`,
            520,
            260,
            1.4
          );
          break;
        }
        case 'assistant-open': {
          env.assistantOpen = payload.open;
          if (payload.open) {
            triggerRipple(corePos.x, corePos.y, 'rgb(34, 211, 238)', 440, 220, 1.8);
          }
          break;
        }
        case 'voice-state': {
          env.voicePhase = payload.phase;
          if (payload.phase === 'listening') {
            triggerRipple(corePos.x, corePos.y, 'rgb(34, 211, 238)', 480, 200, 2.0);
          } else if (payload.phase === 'speaking') {
            triggerRipple(corePos.x, corePos.y, 'rgb(129, 140, 248)', 460, 190, 1.8);
          }
          break;
        }
        case 'assistant-response': {
          triggerRipple(corePos.x, corePos.y, 'rgb(56, 189, 248)', 640, 310, 2.0);
          env.activity = Math.min(1.6, env.activity + 0.35);
          break;
        }
        case 'operation-success': {
          env.successSweep = 1;
          triggerRipple(0.5, 0.5, 'rgb(34, 211, 238)', 820, 420, 1.8);
          if (sweepRef.current) {
            sweepRef.current.animate(
              [
                { transform: 'translate3d(-110%, 0, 0)', opacity: 0 },
                { transform: 'translate3d(0%, 0, 0)', opacity: 0.28, offset: 0.45 },
                { transform: 'translate3d(110%, 0, 0)', opacity: 0 },
              ],
              { duration: 1150, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
            );
          }
          break;
        }
      }
    });

    return unsub;
  }, [variant]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const coreAnchor =
      variant === 'voice'
        ? { nx: 0.5, ny: 0.45 }
        : variant === 'signin'
        ? { nx: 0.72, ny: 0.36 }
        : { nx: 0.84, ny: 0.24 };

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const isMobile = width < 768;
    const isTablet = width >= 768 && width < 1180;
    const nodeCount = isMobile ? 34 : isTablet ? 58 : 96;
    const particleCount = isMobile ? 36 : isTablet ? 64 : 108;
    const maxConnDist = isMobile ? 115 : isTablet ? 132 : 148;
    const maxImpulses = isMobile ? 6 : 16;

    // Seed neural network nodes
    const nodes: NeuralNode[] = Array.from({ length: nodeCount }, (_, i) => {
      const hueList: NeuralNode['hue'][] = ['cyan', 'blue', 'lavender'];
      const z = 0.35 + Math.random() * 0.65;
      return {
        x: Math.random(),
        y: Math.random(),
        z,
        vx: (Math.random() - 0.5) * 0.00018 * (0.6 + z * 0.7),
        vy: (Math.random() - 0.5) * 0.00014 * (0.6 + z * 0.7),
        radius: 1.2 + z * 1.9,
        pulsePhase: Math.random() * Math.PI * 2,
        pulseSpeed: 0.7 + Math.random() * 1.4,
        hue: hueList[i % 5 === 0 ? 2 : i % 2 === 0 ? 0 : 1],
      };
    });

    // Seed 3D-inspired floating digital particles
    const particleColors = [
      'rgba(34, 211, 238, ',
      'rgba(56, 189, 248, ',
      'rgba(96, 165, 250, ',
      'rgba(165, 180, 252, ',
    ];
    const particles: FloatingParticle[] = Array.from({ length: particleCount }, (_, i) => {
      const z = 0.25 + Math.random() * 0.75;
      return {
        x: Math.random(),
        y: Math.random(),
        z,
        vx: (Math.random() - 0.5) * 0.00009 * z,
        vy: -(0.00003 + Math.random() * 0.00008) * z,
        size: 0.7 + z * 1.8,
        alpha: 0.14 + z * 0.36,
        twinklePhase: Math.random() * Math.PI * 2,
        twinkleSpeed: 0.6 + Math.random() * 1.8,
        color: particleColors[i % particleColors.length],
      };
    });

    const impulses: Impulse[] = [];
    const spherePoints = createSpherePoints(isMobile ? 28 : 44);
    const hubBeadProgress = HUB_LINKS.map((_, i) => (i * 0.27) % 1);

    // Subtle pointer parallax (desktop only)
    const onPointerMove = (e: PointerEvent) => {
      envRef.current.mouseX = e.clientX / Math.max(1, width);
      envRef.current.mouseY = e.clientY / Math.max(1, height);
    };
    if (!isMobile) {
      window.addEventListener('pointermove', onPointerMove, { passive: true });
    }
    window.addEventListener('resize', resize, { passive: true });

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const getHueRGB = (hue: NeuralNode['hue'], env: typeof envRef.current) => {
      if (hue === 'cyan') return [Math.round(env.accentR), Math.round(env.accentG), Math.round(env.accentB)];
      if (hue === 'lavender') return [129, 140, 248];
      return [59, 130, 246];
    };

    const drawFrame = (dt: number) => {
      const env = envRef.current;
      elapsed += dt;

      // Smoothly interpolate environmental accents & state reactivity
      const lerp = Math.min(1, dt * 2.5);
      env.accentR += (env.targetR - env.accentR) * lerp;
      env.accentG += (env.targetG - env.accentG) * lerp;
      env.accentB += (env.targetB - env.accentB) * lerp;
      env.activity += (env.targetActivity - env.activity) * lerp;
      env.assistantGlow += ((env.assistantOpen ? 1 : 0) - env.assistantGlow) * Math.min(1, dt * 3);
      env.smoothMouseX += (env.mouseX - env.smoothMouseX) * Math.min(1, dt * 3.5);
      env.smoothMouseY += (env.mouseY - env.smoothMouseY) * Math.min(1, dt * 3.5);
      env.successSweep = Math.max(0, env.successSweep - dt * 0.9);

      const speedBoost =
        (env.voicePhase === 'processing' ? 1.85 : env.voicePhase === 'listening' ? 1.35 : 1) *
        (1 + env.assistantGlow * 0.25) *
        env.activity;

      // Continuous subtle sound-wave ripples during live voice listening or speaking
      if (animationsEnabled && (env.voicePhase === 'listening' || env.voicePhase === 'speaking')) {
        env.voicePulseTimer += dt;
        const interval = env.voicePhase === 'listening' ? 1.15 : 1.5;
        if (env.voicePulseTimer >= interval) {
          env.voicePulseTimer = 0;
          env.ripples.push({
            x: coreAnchor.nx,
            y: coreAnchor.ny,
            radius: 34,
            maxRadius: isMobile ? 220 : 380,
            alpha: env.voicePhase === 'listening' ? 0.5 : 0.38,
            color:
              env.voicePhase === 'listening'
                ? 'rgb(34, 211, 238)'
                : 'rgb(129, 140, 248)',
            speed: env.voicePhase === 'listening' ? 150 : 120,
            lineWidth: 1.6,
          });
        }
      } else {
        env.voicePulseTimer = 0;
      }

      ctx.clearRect(0, 0, width, height);

      const pxOffset = (env.smoothMouseX - 0.5) * 18;
      const pyOffset = (env.smoothMouseY - 0.5) * 14;

      const coreX = coreAnchor.nx * width + pxOffset * 0.7;
      const coreY = coreAnchor.ny * height + pyOffset * 0.7 + Math.sin(elapsed * 0.48) * 9;
      const coreBaseRadius = isMobile
        ? Math.min(width, height) * 0.14
        : variant === 'voice'
        ? Math.min(width, height) * 0.19
        : Math.min(width, height) * 0.135;

      // ─── 1. LIVING NEURAL NETWORK NODES & CONNECTIONS ───
      const projectedNodes: Array<{ x: number; y: number; z: number }> = new Array(nodes.length);
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (animationsEnabled) {
          n.x += n.vx * (dt * 60) * (0.85 + speedBoost * 0.15);
          n.y += n.vy * (dt * 60) * (0.85 + speedBoost * 0.15);
          if (n.x < -0.04) n.x = 1.04;
          if (n.x > 1.04) n.x = -0.04;
          if (n.y < -0.04) n.y = 1.04;
          if (n.y > 1.04) n.y = -0.04;
        }
        const sx = n.x * width + pxOffset * n.z;
        const sy = n.y * height + pyOffset * n.z;
        projectedNodes[i] = { x: sx, y: sy, z: n.z };
      }

      // Thin luminous connection lines
      const mousePxX = env.smoothMouseX * width;
      const mousePxY = env.smoothMouseY * height;

      ctx.lineWidth = 0.85;
      for (let i = 0; i < nodes.length; i++) {
        const a = projectedNodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = projectedNodes[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const distSq = dx * dx + dy * dy;
          const maxSq = maxConnDist * maxConnDist;
          if (distSq > maxSq) continue;

          const dist = Math.sqrt(distSq);
          const fade = 1 - dist / maxConnDist;

          // Subtle illumination near AI Intelligence Core and mouse pointer
          const midX = (a.x + b.x) * 0.5;
          const midY = (a.y + b.y) * 0.5;
          const coreDist = Math.hypot(midX - coreX, midY - coreY);
          const coreBoost =
            coreDist < coreBaseRadius * 2.8
              ? (1 - coreDist / (coreBaseRadius * 2.8)) * (0.28 + env.assistantGlow * 0.35)
              : 0;
          const ptrDist = Math.hypot(midX - mousePxX, midY - mousePxY);
          const ptrBoost = !isMobile && ptrDist < 190 ? (1 - ptrDist / 190) * 0.18 : 0;

          const alpha = Math.min(0.62, fade * (0.14 + (a.z + b.z) * 0.08 + coreBoost + ptrBoost));
          const [r, g, bl] = getHueRGB(nodes[i].hue, env);
          ctx.strokeStyle = `rgba(${r}, ${g}, ${bl}, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();

          // Occasionally spawn a flowing light impulse along live edges
          if (
            animationsEnabled &&
            impulses.length < maxImpulses &&
            fade > 0.3 &&
            Math.random() < 0.00055 * speedBoost
          ) {
            impulses.push({
              fromIdx: i,
              toIdx: j,
              progress: 0,
              speed: 0.36 + Math.random() * 0.45,
              hue: nodes[i].hue,
            });
          }
        }
      }

      // Travelling light particles along neural edges
      for (let k = impulses.length - 1; k >= 0; k--) {
        const imp = impulses[k];
        if (animationsEnabled) {
          imp.progress += imp.speed * dt * speedBoost;
        }
        if (imp.progress >= 1) {
          impulses.splice(k, 1);
          continue;
        }
        const a = projectedNodes[imp.fromIdx];
        const b = projectedNodes[imp.toIdx];
        if (!a || !b) continue;
        const x = a.x + (b.x - a.x) * imp.progress;
        const y = a.y + (b.y - a.y) * imp.progress;
        const tTail = Math.max(0, imp.progress - 0.16);
        const tx = a.x + (b.x - a.x) * tTail;
        const ty = a.y + (b.y - a.y) * tTail;

        const [r, g, bl] = getHueRGB(imp.hue, env);
        const grad = ctx.createLinearGradient(tx, ty, x, y);
        grad.addColorStop(0, `rgba(${r}, ${g}, ${bl}, 0)`);
        grad.addColorStop(1, `rgba(224, 242, 254, 0.92)`);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(x, y);
        ctx.stroke();

        ctx.fillStyle = `rgba(224, 242, 254, 0.95)`;
        ctx.beginPath();
        ctx.arc(x, y, 2.0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Neural node cores with soft pulses
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const p = projectedNodes[i];
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * n.pulseSpeed + n.pulsePhase);
        const coreDist = Math.hypot(p.x - coreX, p.y - coreY);
        const nearCore = coreDist < coreBaseRadius * 2.5 ? (1 - coreDist / (coreBaseRadius * 2.5)) : 0;
        const glowAlpha = (0.28 + pulse * 0.36 + nearCore * env.assistantGlow * 0.35) * n.z;
        const [r, g, bl] = getHueRGB(n.hue, env);

        ctx.fillStyle = `rgba(${r}, ${g}, ${bl}, ${(glowAlpha * 0.35).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, n.radius * (2.4 + pulse * 0.6), 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(224, 242, 254, ${Math.min(0.95, glowAlpha * 1.15).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, n.radius * 0.85, 0, Math.PI * 2);
        ctx.fill();
      }

      // ─── 2. ABSTRACT DIGITAL HEALTHCARE ECOSYSTEM (Hubs + Curved Data Streams) ───
      if (variant !== 'voice') {
        const hubScreen = HUB_NODES.map((h, idx) => {
          const isAI = h.id === 'ai';
          const baseX = isAI ? coreAnchor.nx * width : h.nx * width;
          const baseY = isAI ? coreAnchor.ny * height : h.ny * height;
          const driftX = isAI ? 0 : Math.sin(elapsed * 0.32 + idx * 1.7) * 8;
          const driftY = isAI ? 0 : Math.cos(elapsed * 0.28 + idx * 1.3) * 6;
          return {
            ...h,
            x: baseX + pxOffset * 0.42 + driftX,
            y: baseY + pyOffset * 0.42 + driftY,
          };
        });

        // Curved animated data-flow connections between ecosystem hubs
        for (let i = 0; i < HUB_LINKS.length; i++) {
          const [aIdx, bIdx] = HUB_LINKS[i];
          const a = hubScreen[aIdx];
          const b = hubScreen[bIdx];
          const mx = (a.x + b.x) * 0.5;
          const my = (a.y + b.y) * 0.5 - (i % 2 === 0 ? 48 : -44);

          ctx.strokeStyle = `rgba(${Math.round(env.accentR)}, ${Math.round(env.accentG)}, ${Math.round(env.accentB)}, ${(
            0.11 +
            env.assistantGlow * 0.08
          ).toFixed(3)})`;
          ctx.lineWidth = 1.0;
          ctx.setLineDash([4, 7]);
          ctx.lineDashOffset = animationsEnabled ? -elapsed * (14 + (i % 3) * 4) : 0;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.quadraticCurveTo(mx, my, b.x, b.y);
          ctx.stroke();
          ctx.setLineDash([]);

          // Smooth flowing data bead along quadratic curve
          if (animationsEnabled) {
            hubBeadProgress[i] = (hubBeadProgress[i] + dt * (0.1 + (i % 3) * 0.03) * speedBoost) % 1;
          }
          const t = hubBeadProgress[i];
          const inv = 1 - t;
          const bx = inv * inv * a.x + 2 * inv * t * mx + t * t * b.x;
          const by = inv * inv * a.y + 2 * inv * t * my + t * t * b.y;
          ctx.fillStyle = 'rgba(186, 230, 253, 0.85)';
          ctx.beginPath();
          ctx.arc(bx, by, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }

        // Draw abstract glowing ecosystem hub nodes (skip AI glyph since AI Core renders there)
        if (!isMobile) {
          for (let i = 0; i < hubScreen.length; i++) {
            const h = hubScreen[i];
            if (h.id === 'ai') continue;
            const pulse = 0.5 + 0.5 * Math.sin(elapsed * 1.1 + i * 1.3);
            const rOuter = 20 + pulse * 3;

            const aura = ctx.createRadialGradient(h.x, h.y, 4, h.x, h.y, rOuter * 1.6);
            aura.addColorStop(
              0,
              `rgba(${Math.round(env.accentR)}, ${Math.round(env.accentG)}, ${Math.round(env.accentB)}, ${(
                0.18 +
                pulse * 0.08
              ).toFixed(3)})`
            );
            aura.addColorStop(1, 'rgba(6, 182, 212, 0)');
            ctx.fillStyle = aura;
            ctx.beginPath();
            ctx.arc(h.x, h.y, rOuter * 1.6, 0, Math.PI * 2);
            ctx.fill();

            // Outer hairline ring
            ctx.strokeStyle = `rgba(125, 211, 252, ${(0.24 + pulse * 0.14).toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(h.x, h.y, rOuter, 0, Math.PI * 2);
            ctx.stroke();

            // Inner frosted circle
            ctx.fillStyle = 'rgba(7, 21, 48, 0.62)';
            ctx.beginPath();
            ctx.arc(h.x, h.y, 14, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = 'rgba(186, 230, 253, 0.65)';
            drawHubGlyph(ctx, h.glyph, h.x, h.y, 11.5);

            // Micro ecosystem label
            ctx.font = '600 9px "JetBrains Mono", ui-monospace, monospace';
            ctx.textAlign = 'center';
            ctx.fillStyle = 'rgba(186, 230, 253, 0.42)';
            ctx.fillText(h.label, h.x, h.y + rOuter + 13);
          }
        }
      }

      // ─── 3. 3D-INSPIRED FLOATING DIGITAL PARTICLES ───
      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i];
        if (animationsEnabled) {
          pt.x += (pt.vx + Math.sin(elapsed * 0.35 + pt.twinklePhase) * 0.000018) * (dt * 60);
          pt.y += pt.vy * (dt * 60);
          if (pt.y < -0.02) {
            pt.y = 1.02;
            pt.x = Math.random();
          }
          if (pt.x < -0.02) pt.x = 1.02;
          if (pt.x > 1.02) pt.x = -0.02;
        }
        const sx = pt.x * width + pxOffset * pt.z * 1.4;
        const sy = pt.y * height + pyOffset * pt.z * 1.4;
        const twinkle = 0.6 + 0.4 * Math.sin(elapsed * pt.twinkleSpeed + pt.twinklePhase);
        const coreDist = Math.hypot(sx - coreX, sy - coreY);
        const coreLift =
          coreDist < coreBaseRadius * 2.2 ? (1 - coreDist / (coreBaseRadius * 2.2)) * env.assistantGlow * 0.35 : 0;

        ctx.fillStyle = `${pt.color}${Math.min(0.85, pt.alpha * twinkle + coreLift).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, pt.size * (0.9 + coreLift), 0, Math.PI * 2);
        ctx.fill();
      }

      // ─── 4. AI INTELLIGENCE CORE (Signature Holographic Sphere) ───
      const coreGlowBoost = 1 + env.assistantGlow * 0.45 + (env.voicePhase === 'listening' ? 0.32 : 0);
      const breath = 1 + Math.sin(elapsed * 1.15) * 0.04;
      const coreR = coreBaseRadius * breath;

      // Internal atmospheric illumination halo
      const halo = ctx.createRadialGradient(coreX, coreY, coreR * 0.1, coreX, coreY, coreR * 2.4);
      halo.addColorStop(
        0,
        `rgba(${Math.round(env.accentR)}, ${Math.round(env.accentG)}, ${Math.round(env.accentB)}, ${(
          0.28 * coreGlowBoost
        ).toFixed(3)})`
      );
      halo.addColorStop(0.35, `rgba(37, 99, 235, ${(0.16 * coreGlowBoost).toFixed(3)})`);
      halo.addColorStop(0.7, 'rgba(124, 58, 237, 0.06)');
      halo.addColorStop(1, 'rgba(4, 11, 26, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(coreX, coreY, coreR * 2.4, 0, Math.PI * 2);
      ctx.fill();

      // Rotating translucent 3D orbital rings
      const rings = [
        { rx: coreR * 1.48, ry: coreR * 0.42, tilt: 0.34, speed: 0.24, color: 'rgba(56, 189, 248, 0.42)', dash: [18, 12] },
        { rx: coreR * 1.32, ry: coreR * 0.36, tilt: -0.58, speed: -0.32, color: 'rgba(129, 140, 248, 0.38)', dash: [24, 16] },
        { rx: coreR * 1.16, ry: coreR * 0.56, tilt: 1.05, speed: 0.18, color: 'rgba(34, 211, 238, 0.34)', dash: [12, 10] },
      ];
      for (let i = 0; i < rings.length; i++) {
        const ring = rings[i];
        ctx.save();
        ctx.translate(coreX, coreY);
        ctx.rotate(ring.tilt + elapsed * 0.06 * (i % 2 === 0 ? 1 : -1) * speedBoost);
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = i === 0 ? 1.35 : 1.0;
        ctx.setLineDash(ring.dash);
        ctx.lineDashOffset = elapsed * 24 * ring.speed * speedBoost;
        ctx.beginPath();
        ctx.ellipse(0, 0, ring.rx, ring.ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Orbiting luminous satellite particle on each ring
        const orbAngle = elapsed * (0.62 + i * 0.24) * speedBoost * (i % 2 === 0 ? 1 : -1) + i * 2.1;
        const ox = Math.cos(orbAngle) * ring.rx;
        const oy = Math.sin(orbAngle) * ring.ry;
        ctx.fillStyle = 'rgba(224, 242, 254, 0.92)';
        ctx.beginPath();
        ctx.arc(ox, oy, 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 3D-projected neural lattice sphere inside the core
      const rotY = elapsed * 0.26 * speedBoost;
      const rotX = 0.28 + Math.sin(elapsed * 0.2) * 0.1;
      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);

      const projectedSphere = spherePoints.map((pt) => {
        const x1 = pt.x * cosY - pt.z * sinY;
        const z1 = pt.z * cosY + pt.x * sinY;
        const y2 = pt.y * cosX - z1 * sinX;
        const z2 = z1 * cosX + pt.y * sinX;
        const scale = 0.72 + (z2 + 1) * 0.14;
        return {
          sx: coreX + x1 * coreR * 0.86,
          sy: coreY + y2 * coreR * 0.86,
          z: z2,
          scale,
        };
      });

      // Connect nearby lattice vertices on the front hemisphere
      ctx.lineWidth = 0.75;
      for (let i = 0; i < projectedSphere.length; i++) {
        const a = projectedSphere[i];
        if (a.z < -0.25) continue;
        for (let j = i + 1; j < projectedSphere.length; j++) {
          const b = projectedSphere[j];
          if (b.z < -0.25) continue;
          const d = Math.hypot(a.sx - b.sx, a.sy - b.sy);
          if (d < coreR * 0.56) {
            const alpha = (1 - d / (coreR * 0.56)) * 0.34 * ((a.z + b.z) * 0.25 + 0.5);
            ctx.strokeStyle = `rgba(125, 211, 252, ${Math.max(0.03, alpha).toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.sx, a.sy);
            ctx.lineTo(b.sx, b.sy);
            ctx.stroke();
          }
        }
      }

      // Draw sphere neural points
      for (let i = 0; i < projectedSphere.length; i++) {
        const p = projectedSphere[i];
        const depthAlpha = Math.max(0.12, (p.z + 1) * 0.44) * Math.min(1.2, coreGlowBoost);
        ctx.fillStyle = `rgba(224, 242, 254, ${Math.min(0.95, depthAlpha).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, (1.1 + (p.z + 1) * 0.9) * p.scale, 0, Math.PI * 2);
        ctx.fill();
      }

      // Subtle inner core orb highlight
      const innerCore = ctx.createRadialGradient(coreX, coreY, 2, coreX, coreY, coreR * 0.5);
      innerCore.addColorStop(0, `rgba(224, 242, 254, ${(0.42 * coreGlowBoost).toFixed(3)})`);
      innerCore.addColorStop(0.5, `rgba(${Math.round(env.accentR)}, ${Math.round(env.accentG)}, ${Math.round(env.accentB)}, 0.2)`);
      innerCore.addColorStop(1, 'rgba(37, 99, 235, 0)');
      ctx.fillStyle = innerCore;
      ctx.beginPath();
      ctx.arc(coreX, coreY, coreR * 0.5, 0, Math.PI * 2);
      ctx.fill();

      // Micro label below AI Intelligence Core (desktop)
      if (!isMobile && variant === 'workspace') {
        ctx.font = '600 9px "JetBrains Mono", ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = `rgba(125, 211, 252, ${(0.48 + env.assistantGlow * 0.3).toFixed(3)})`;
        ctx.fillText('AI INTELLIGENCE', coreX, coreY + coreR * 1.18 + 14);
      }

      // ─── 5. DYNAMIC EVENT-DRIVEN RIPPLES (Voice, Response, Navigation, Success) ───
      for (let i = env.ripples.length - 1; i >= 0; i--) {
        const rp = env.ripples[i];
        if (animationsEnabled) {
          rp.radius += rp.speed * dt;
          rp.alpha = Math.max(0, 0.55 * (1 - rp.radius / rp.maxRadius));
        }
        if (rp.radius >= rp.maxRadius || rp.alpha <= 0.01) {
          env.ripples.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = rp.alpha;
        ctx.strokeStyle = rp.color;
        ctx.lineWidth = rp.lineWidth;
        ctx.beginPath();
        ctx.arc(rp.x * width, rp.y * height, rp.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    };

    const tick = (now: number) => {
      if (document.hidden) {
        lastTime = now;
        rafId = requestAnimationFrame(tick);
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      drawFrame(dt);
      rafId = requestAnimationFrame(tick);
    };

    if (animationsEnabled) {
      rafId = requestAnimationFrame(tick);
    } else {
      // Calm Mode / prefers-reduced-motion: render one crisp static frame at 0% idle CPU
      drawFrame(0.016);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      if (!isMobile) window.removeEventListener('pointermove', onPointerMove);
    };
  }, [animationsEnabled, variant]);

  return (
    <div
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden no-print"
      aria-hidden="true"
    >
      {/* LAYER 1: Deep Midnight-Blue Atmospheric Base */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 85% 65% at 82% 18%, rgba(14, 52, 118, 0.72) 0%, rgba(5, 19, 45, 0.96) 52%, #020816 100%)',
        }}
      />

      {/* LAYER 2: Slowly Moving Volumetric Nebulae & Perspective Digital Grid */}
      <div
        className={`absolute -top-40 -left-32 w-[620px] h-[620px] rounded-full blur-[120px] opacity-35 ${
          animationsEnabled ? 'animate-orb-1' : ''
        }`}
        style={{
          background:
            'radial-gradient(circle, rgba(37, 99, 235, 0.55) 0%, rgba(6, 182, 212, 0.22) 48%, transparent 74%)',
        }}
      />
      <div
        className={`absolute top-[28%] -right-40 w-[680px] h-[680px] rounded-full blur-[130px] opacity-30 ${
          animationsEnabled ? 'animate-orb-2' : ''
        }`}
        style={{
          background:
            'radial-gradient(circle, rgba(6, 182, 212, 0.45) 0%, rgba(79, 70, 229, 0.22) 52%, transparent 75%)',
        }}
      />
      <div
        className={`absolute -bottom-44 left-[25%] w-[640px] h-[640px] rounded-full blur-[125px] opacity-28 ${
          animationsEnabled ? 'animate-orb-3' : ''
        }`}
        style={{
          background:
            'radial-gradient(circle, rgba(124, 58, 237, 0.36) 0%, rgba(29, 78, 216, 0.16) 55%, transparent 76%)',
        }}
      />
      <div className="absolute inset-0 bg-digital-grid opacity-75" />

      {/* LAYERS 3, 4 & 5A: Living Neural Network + Ecosystem + 3D Particles + AI Core Canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />

      {/* LAYER 5B: Holographic Volumetric Light Beams */}
      <div
        className={`absolute -top-1/3 left-[18%] w-[34vw] h-[160vh] opacity-[0.14] ${
          animationsEnabled ? 'animate-beam-1' : ''
        }`}
        style={{
          background:
            'linear-gradient(108deg, transparent 0%, rgba(56, 189, 248, 0.45) 45%, rgba(37, 99, 235, 0.28) 55%, transparent 100%)',
          filter: 'blur(36px)',
          transform: 'rotate(-16deg)',
        }}
      />
      <div
        className={`absolute -top-1/3 right-[8%] w-[26vw] h-[160vh] opacity-[0.11] ${
          animationsEnabled ? 'animate-beam-2' : ''
        }`}
        style={{
          background:
            'linear-gradient(108deg, transparent 0%, rgba(129, 140, 248, 0.42) 48%, rgba(34, 211, 238, 0.22) 60%, transparent 100%)',
          filter: 'blur(42px)',
          transform: 'rotate(14deg)',
        }}
      />

      {/* Event-driven Cyan Success Light Sweep */}
      <div
        ref={sweepRef}
        className="absolute inset-0 opacity-0"
        style={{
          background:
            'linear-gradient(105deg, transparent 25%, rgba(34, 211, 238, 0.32) 50%, transparent 75%)',
          transform: 'translate3d(-110%, 0, 0)',
        }}
      />

      {/* Subtle Atmospheric Edge Vignette for Depth Framing */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 90% 85% at 50% 45%, transparent 45%, rgba(2, 6, 18, 0.56) 100%)',
        }}
      />
    </div>
  );
}
