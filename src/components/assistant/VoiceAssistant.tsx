import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Globe,
  Headphones,
  Keyboard,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Send,
  Square,
  Turtle,
  Volume2,
  X,
} from 'lucide-react';
import { AICoreOrb, type AICoreState } from '../ui/AICoreOrb';
import { AmbientBackdrop } from '../ui/AmbientBackdrop';
import { useMediAdmin } from '../../context/MediAdminContext';
import { todayISO } from '../../data/seedData';
import { emitEnvEvent } from '../../lib/environmentEvents';
import { DOCK_CLASSES, FLOATING_Z } from '../../lib/floatingLayer';
import { useFloatingDockPosition } from '../../hooks/useFloatingDockPosition';
import {
  getVoiceLanguage,
  VOICE_LANGUAGES,
  type VoiceLangCode,
} from '../../data/voiceLanguages';
import {
  ROLE_PERMISSIONS,
  type AgentPendingAction,
  type ModuleKey,
} from '../../types';

type VoicePhase = 'idle' | 'listening' | 'processing' | 'speaking' | 'error';

interface VoiceTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  language: VoiceLangCode;
  audioBase64?: string;
  audioMimeType?: string;
  timestamp: string;
}

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: any) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

const VALID_MODULES: ModuleKey[] = [
  'overview',
  'patients',
  'appointments',
  'agent',
  'insurance',
  'billing',
  'documents',
  'workflows',
  'notifications',
  'analytics',
  'staff',
  'audit',
  'settings',
];

const WAVE_BAR_COUNT = 11;

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c)) return c;
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const str = String(reader.result || '');
      resolve(str.includes(',') ? str.split(',')[1] : str);
    };
    reader.onerror = () => reject(new Error('Failed to read audio recording.'));
    reader.readAsDataURL(blob);
  });
}

function base64ToAudioBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || 'audio/wav' });
}

export function VoiceAssistant() {
  const {
    currentUser,
    activeRole,
    activeModule,
    setActiveModule,
    settings,
    patients,
    appointments,
    doctors,
    insuranceRecords,
    bills,
    documents,
    approvalRequests,
    applyAgentActions,
    logAIConversationSummary,
    notify,
  } = useMediAdmin();

  const [open, setOpen] = useState(false);
  const [fullScreen, setFullScreen] = useState(false);
  const [langGridOpen, setLangGridOpen] = useState(false);
  const [selectedLang, setSelectedLang] = useState<VoiceLangCode>('auto');
  const [activeLang, setActiveLang] = useState<VoiceLangCode>('en');
  const [slowMode, setSlowMode] = useState(false);
  const [phase, setPhase] = useState<VoicePhase>('idle');
  const [isPaused, setIsPaused] = useState(false);
  const [successPulse, setSuccessPulse] = useState(false);
  const [liveCaption, setLiveCaption] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [ttsNotice, setTtsNotice] = useState<string | null>(null);
  const [showTextFallback, setShowTextFallback] = useState(false);
  const [typedInput, setTypedInput] = useState('');
  const [turns, setTurns] = useState<VoiceTurn[]>([]);
  const [lastActionsApplied, setLastActionsApplied] = useState<string[]>([]);
  const [lastNavLabel, setLastNavLabel] = useState<string | null>(null);
  const [waveLevels, setWaveLevels] = useState<number[]>(() =>
    Array.from({ length: WAVE_BAR_COUNT }, () => 0.14)
  );
  const [chatPanelOpen, setChatPanelOpen] = useState(false);

  // Track when the sibling text chat panel is expanded so closed voice launcher stays tucked away
  useEffect(() => {
    const onAssistantOpen = (ev: Event) => {
      const detail = (ev as CustomEvent<string>).detail;
      if (detail === 'chat') setChatPanelOpen(true);
      else if (detail === 'chat-closed' || detail === 'voice' || detail === 'voice-start') {
        setChatPanelOpen(false);
      }
    };
    window.addEventListener('mediadmin:assistant-open', onAssistantOpen);
    return () => window.removeEventListener('mediadmin:assistant-open', onAssistantOpen);
  }, []);

  // Centralized bottom-right positioning & collision avoidance
  // Closed launcher uses shared dock rect so Voice + AI Core orb lift smoothly together above Submit/Save buttons.
  const launcherDock = useFloatingDockPosition({
    desktopWidth: 236,
    mobileWidth: 112,
    desktopHeight: 56,
    mobileHeight: 48,
    desktopRight: 20,
    mobileRight: 14,
    desktopBottom: 20,
    mobileBottom: 16,
    isExpandedPanel: false,
    enabled: !open,
  });

  const panelDock = useFloatingDockPosition({
    desktopWidth: 404,
    mobileWidth: 360,
    desktopHeight: 540,
    mobileHeight: 480,
    desktopRight: 20,
    mobileRight: 12,
    desktopBottom: 20,
    mobileBottom: 12,
    isExpandedPanel: true,
    enabled: open && !fullScreen,
  });

  // Refs for microphone, analyser, audio playback, and navigation history
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const speechRecRef = useRef<SpeechRecognitionLike | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioBlobUrlRef = useRef<string | null>(null);
  const cancelledRef = useRef(false);
  const silenceTimerRef = useRef<number | null>(null);
  const maxDurationTimerRef = useRef<number | null>(null);
  const speechDetectedRef = useRef(false);
  const moduleHistoryRef = useRef<ModuleKey[]>(['overview']);
  const waveTickRef = useRef<number | null>(null);

  const uiLangMeta = getVoiceLanguage(selectedLang === 'auto' ? activeLang : selectedLang);
  const selectedLangMeta = getVoiceLanguage(selectedLang);
  const isRtl = Boolean(uiLangMeta.rtl);
  const lastAssistantTurn = [...turns].reverse().find((t) => t.role === 'assistant');
  const lastUserTurn = [...turns].reverse().find((t) => t.role === 'user');

  // Track module history so voice command "Go back" works reliably
  useEffect(() => {
    const stack = moduleHistoryRef.current;
    if (stack[stack.length - 1] !== activeModule) {
      stack.push(activeModule);
      if (stack.length > 20) stack.shift();
    }
  }, [activeModule]);

  const stopAllRef = useRef<() => void>(() => {});
  const startListeningRef = useRef<() => void>(() => {});

  // Keep Voice and Text Chat panels mutually exclusive; support instant voice-start handoff
  useEffect(() => {
    const onOtherOpen = (ev: Event) => {
      const detail = (ev as CustomEvent<string>).detail;
      if (detail === 'chat') {
        stopAllRef.current();
        setOpen(false);
        setFullScreen(false);
      } else if (detail === 'voice-start') {
        setOpen(true);
        setErrorMessage(null);
        window.setTimeout(() => {
          startListeningRef.current();
        }, 80);
      }
    };
    window.addEventListener('mediadmin:assistant-open', onOtherOpen);
    return () => window.removeEventListener('mediadmin:assistant-open', onOtherOpen);
  }, []);

  // Synchronize real Voice Assistant open & phase states with the digital environment and sibling chat launcher
  useEffect(() => {
    emitEnvEvent({ type: 'assistant-open', source: 'voice', open });
    if (!open) {
      window.dispatchEvent(new CustomEvent('mediadmin:assistant-open', { detail: 'voice-closed' }));
    }
  }, [open]);

  useEffect(() => {
    emitEnvEvent({ type: 'voice-state', phase });
  }, [phase]);

  // Brief real success pulse on the AI Core orb after confirmed actions commit
  useEffect(() => {
    if (lastActionsApplied.length === 0) return;
    setSuccessPulse(true);
    const t = window.setTimeout(() => setSuccessPulse(false), 2200);
    return () => window.clearTimeout(t);
  }, [lastActionsApplied]);

  // Stop wave animation when idle
  const resetWave = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (waveTickRef.current) {
      window.clearInterval(waveTickRef.current);
      waveTickRef.current = null;
    }
    setWaveLevels(Array.from({ length: WAVE_BAR_COUNT }, () => 0.14));
  }, []);

  // Stop browser + HTML5 audio playback cleanly
  const stopSpeaking = useCallback(() => {
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.currentTime = 0;
      audioElRef.current = null;
    }
    if (audioBlobUrlRef.current) {
      URL.revokeObjectURL(audioBlobUrlRef.current);
      audioBlobUrlRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    resetWave();
    setIsPaused(false);
    setPhase((prev) => (prev === 'speaking' ? 'idle' : prev));
  }, [resetWave]);

  // Stop mic recording, timers, speech preview, and audio context
  const stopRecordingHardware = useCallback(() => {
    if (silenceTimerRef.current) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (maxDurationTimerRef.current) {
      window.clearTimeout(maxDurationTimerRef.current);
      maxDurationTimerRef.current = null;
    }
    if (speechRecRef.current) {
      try {
        speechRecRef.current.abort();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    resetWave();
  }, [resetWave]);

  const stopAllAudioAndMic = useCallback(() => {
    cancelledRef.current = true;
    stopSpeaking();
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;
    stopRecordingHardware();
    setIsPaused(false);
    setPhase('idle');
  }, [stopSpeaking, stopRecordingHardware]);

  useEffect(() => {
    stopAllRef.current = stopAllAudioAndMic;
  }, [stopAllAudioAndMic]);

  useEffect(() => {
    return () => {
      stopAllAudioAndMic();
    };
  }, [stopAllAudioAndMic]);

  // Close Full-Screen on Escape
  useEffect(() => {
    if (!fullScreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullScreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullScreen]);

  // Gentle speaking animation synced to actual playback phase
  const startSpeakingWave = useCallback(() => {
    if (waveTickRef.current) window.clearInterval(waveTickRef.current);
    waveTickRef.current = window.setInterval(() => {
      setWaveLevels(
        Array.from({ length: WAVE_BAR_COUNT }, (_, i) => {
          const centerWeight = 1 - Math.abs(i - Math.floor(WAVE_BAR_COUNT / 2)) / (WAVE_BAR_COUNT * 0.85);
          return Math.min(0.95, Math.max(0.18, centerWeight * (0.35 + Math.random() * 0.6)));
        })
      );
    }, 130);
  }, []);

  // Fallback to Web Speech API synthesis if cloud TTS is unavailable
  const speakWithBrowserFallback = useCallback(
    (text: string, langCode: VoiceLangCode, slow: boolean, note?: string) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setTtsNotice('Audio playback is unavailable in this browser. Read the response on screen.');
        setPhase('idle');
        return;
      }
      const meta = getVoiceLanguage(langCode === 'auto' ? 'en' : langCode);
      setTtsNotice(note || meta.errors.ttsFallback);
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = meta.bcp47;
      utterance.rate = slow ? 0.78 : 0.96;
      utterance.pitch = 1.0;

      const voices = window.speechSynthesis.getVoices();
      const baseLang = meta.bcp47.split('-')[0].toLowerCase();
      const matchingVoice =
        voices.find((v) => v.lang.toLowerCase() === meta.bcp47.toLowerCase()) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(baseLang));
      if (matchingVoice) {
        utterance.voice = matchingVoice;
      }

      utterance.onstart = () => {
        setPhase('speaking');
        startSpeakingWave();
      };
      utterance.onend = () => {
        resetWave();
        setPhase('idle');
      };
      utterance.onerror = () => {
        resetWave();
        setPhase('idle');
        setTtsNotice(`Voice "${meta.label}" is not installed on this device. Please read the response below.`);
      };
      window.speechSynthesis.speak(utterance);
    },
    [resetWave, startSpeakingWave]
  );

  // Play WAV audio returned by Gemini 3.8 Flash-Lite TTS (or fall back gracefully)
  const playReplyAudio = useCallback(
    (
      text: string,
      langCode: VoiceLangCode,
      audioBase64?: string,
      audioMimeType?: string,
      ttsNote?: string
    ) => {
      stopSpeaking();
      if (audioBase64) {
        try {
          const blob = base64ToAudioBlob(audioBase64, audioMimeType || 'audio/wav');
          const url = URL.createObjectURL(blob);
          audioBlobUrlRef.current = url;
          const audio = new Audio(url);
          audioElRef.current = audio;
          audio.onplay = () => {
            setTtsNotice(null);
            setPhase('speaking');
            startSpeakingWave();
          };
          audio.onended = () => {
            if (audioBlobUrlRef.current) {
              URL.revokeObjectURL(audioBlobUrlRef.current);
              audioBlobUrlRef.current = null;
            }
            audioElRef.current = null;
            resetWave();
            setPhase('idle');
          };
          audio.onerror = () => {
            if (audioBlobUrlRef.current) {
              URL.revokeObjectURL(audioBlobUrlRef.current);
              audioBlobUrlRef.current = null;
            }
            audioElRef.current = null;
            speakWithBrowserFallback(text, langCode, slowMode, ttsNote);
          };
          audio.play().catch(() => {
            speakWithBrowserFallback(text, langCode, slowMode, ttsNote);
          });
          return;
        } catch {
          // fall through to browser fallback
        }
      }
      speakWithBrowserFallback(text, langCode, slowMode, ttsNote);
    },
    [resetWave, slowMode, speakWithBrowserFallback, startSpeakingWave, stopSpeaking]
  );

  // Repeat or replay last assistant response (uses Gemini TTS if we need slow speed refresh)
  const handleRepeat = useCallback(
    async (overrideSlow?: boolean) => {
      const target = lastAssistantTurn;
      const text = target?.text || selectedLangMeta.welcome;
      const lang = target?.language || (selectedLang === 'auto' ? activeLang : selectedLang);
      const useSlow = overrideSlow ?? slowMode;

      if (target?.audioBase64 && overrideSlow === undefined) {
        playReplyAudio(text, lang, target.audioBase64, target.audioMimeType);
        return;
      }

      setPhase('processing');
      try {
        const res = await fetch('/api/voice/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, language: lang, slowMode: useSlow }),
        });
        const data = await res.json();
        playReplyAudio(text, lang, data.audioBase64, data.audioMimeType, data.ttsNote);
      } catch {
        speakWithBrowserFallback(text, lang, useSlow);
      }
    },
    [activeLang, lastAssistantTurn, playReplyAudio, selectedLang, selectedLangMeta.welcome, slowMode, speakWithBrowserFallback]
  );

  // Send captured audio OR typed fallback text to /api/voice/interact
  const sendToVoiceBackend = useCallback(
    async (opts: { audioBlob?: Blob; text?: string }) => {
      setPhase('processing');
      setErrorMessage(null);
      setTtsNotice(null);
      setLastActionsApplied([]);
      setLastNavLabel(null);

      try {
        let audioBase64: string | undefined;
        let audioMimeType: string | undefined;
        if (opts.audioBlob) {
          audioBase64 = await blobToBase64(opts.audioBlob);
          audioMimeType = opts.audioBlob.type || 'audio/webm';
        }

        const payload = {
          audioBase64,
          audioMimeType,
          transcript: opts.text,
          language: selectedLang,
          slowMode,
          speakReply: true,
          history: turns.slice(-10).map((t) => ({ role: t.role, content: t.text })),
          user: {
            name: currentUser?.displayName || 'Hospital Staff',
            role: activeRole,
          },
          settings: {
            facilityName: settings.facilityName,
            approvalBillThreshold: settings.approvalBillThreshold,
            requireApprovalForConflicts: settings.requireApprovalForConflicts,
            requireApprovalForCancellations: settings.requireApprovalForCancellations,
          },
          context: {
            today: todayISO(),
            patients,
            appointments,
            doctors,
            insuranceRecords,
            bills,
            documents,
            approvalRequests,
          },
        };

        const res = await fetch('/api/voice/interact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error || uiLangMeta.errors.generic);
        }

        if (data.emptySpeech) {
          setLiveCaption('');
          setErrorMessage(uiLangMeta.errors.noSpeech);
          setPhase('error');
          return;
        }

        const detected = (data.detectedLanguage || 'en') as VoiceLangCode;
        setActiveLang(detected);

        // Apply any voice-requested UI preference changes
        let nextSlow = slowMode;
        if (Array.isArray(data.uiCommands)) {
          for (const cmd of data.uiCommands) {
            if (cmd.type === 'language' && typeof cmd.value === 'string') {
              setSelectedLang(cmd.value as VoiceLangCode);
              setActiveLang(cmd.value as VoiceLangCode);
            }
            if (cmd.type === 'slowMode' && typeof cmd.value === 'boolean') {
              nextSlow = cmd.value;
              setSlowMode(cmd.value);
            }
          }
        }

        // Execute and verify administrative actions against Firestore / Demo state
        const pendingActions: AgentPendingAction[] = Array.isArray(data.pendingActions)
          ? data.pendingActions
          : [];
        let applied: string[] = [];
        let commitError = false;
        if (pendingActions.length > 0) {
          try {
            applied = await applyAgentActions(pendingActions);
            setLastActionsApplied(applied);
          } catch (err) {
            commitError = true;
            const msg =
              err instanceof Error
                ? err.message
                : 'Unable to save that change right now. Please ask hospital staff.';
            setErrorMessage(msg);
          }
        }

        // Voice-based navigation honoring RBAC module permissions
        if (data.navigationTarget) {
          const target = String(data.navigationTarget).toLowerCase();
          if (target === 'back') {
            const stack = moduleHistoryRef.current;
            if (stack.length > 1) {
              stack.pop();
              const prev = stack[stack.length - 1];
              setActiveModule(prev);
              setLastNavLabel(`Returned to ${prev}`);
            }
          } else if (VALID_MODULES.includes(target as ModuleKey)) {
            const allowed = ROLE_PERMISSIONS[activeRole].modules;
            if (allowed.includes(target as ModuleKey)) {
              setActiveModule(target as ModuleKey);
              setLastNavLabel(`Opened ${target}`);
            } else {
              setTtsNotice(`The ${target} section requires different staff permissions.`);
            }
          }
        }

        const userTurn: VoiceTurn = {
          id: `vu-${Date.now()}`,
          role: 'user',
          text: String(data.transcript || opts.text || ''),
          language: detected,
          timestamp: new Date().toISOString(),
        };

        const replyText = commitError
          ? `${String(data.reply || '')} Note: I could not save that change yet. Please ask hospital staff to confirm it.`
          : String(data.reply || 'Done.');

        const assistantTurn: VoiceTurn = {
          id: `va-${Date.now() + 1}`,
          role: 'assistant',
          text: replyText,
          language: detected,
          audioBase64: commitError ? undefined : data.audioBase64,
          audioMimeType: data.audioMimeType,
          timestamp: new Date().toISOString(),
        };

        setTurns((prev) => [...prev.slice(-14), userTurn, assistantTurn]);
        setLiveCaption('');
        emitEnvEvent({ type: 'assistant-response' });

        if (data.staffHelpRequested) {
          notify('Hospital staff have been notified for assistance.', 'info');
        }

        if (Array.isArray(data.toolsCalled) && data.toolsCalled.length > 0) {
          await logAIConversationSummary(
            `[Voice · ${getVoiceLanguage(detected).label}] ${userTurn.text.slice(0, 100)}`,
            turns.length + 2,
            data.toolsCalled
          );
        }

        if (commitError) {
          speakWithBrowserFallback(replyText, detected, nextSlow);
        } else {
          playReplyAudio(
            replyText,
            detected,
            data.audioBase64,
            data.audioMimeType,
            data.ttsNote
          );
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : uiLangMeta.errors.network;
        setErrorMessage(message);
        setPhase('error');
        setLiveCaption('');
      }
    },
    [
      activeRole,
      applyAgentActions,
      appointments,
      approvalRequests,
      bills,
      currentUser?.displayName,
      doctors,
      documents,
      insuranceRecords,
      logAIConversationSummary,
      notify,
      patients,
      playReplyAudio,
      selectedLang,
      setActiveModule,
      settings.approvalBillThreshold,
      settings.facilityName,
      settings.requireApprovalForCancellations,
      settings.requireApprovalForConflicts,
      slowMode,
      speakWithBrowserFallback,
      turns,
      uiLangMeta.errors.generic,
      uiLangMeta.errors.network,
      uiLangMeta.errors.noSpeech,
    ]
  );

  // Stop recording and send captured audio to backend
  const stopAndProcessRecording = useCallback(() => {
    if (silenceTimerRef.current) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (maxDurationTimerRef.current) {
      window.clearTimeout(maxDurationTimerRef.current);
      maxDurationTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    } else {
      stopRecordingHardware();
      setPhase('idle');
    }
  }, [stopRecordingHardware]);

  // Start capturing microphone audio with real waveform analysis
  const startListening = useCallback(async () => {
    stopSpeaking();
    setErrorMessage(null);
    setTtsNotice(null);
    setLiveCaption('');
    cancelledRef.current = false;
    speechDetectedRef.current = false;

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorMessage(uiLangMeta.errors.micDenied);
      setShowTextFallback(true);
      setPhase('error');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;

      const preferredMime = pickSupportedAudioMime();
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        const wasCancelled = cancelledRef.current;
        const mimeType = recorder.mimeType || preferredMime || 'audio/webm';
        const audioBlob = new Blob(chunksRef.current, { type: mimeType });
        chunksRef.current = [];
        mediaRecorderRef.current = null;
        stopRecordingHardware();

        if (wasCancelled) {
          setPhase('idle');
          return;
        }
        if (audioBlob.size < 400) {
          setErrorMessage(uiLangMeta.errors.noSpeech);
          setPhase('error');
          return;
        }
        sendToVoiceBackend({ audioBlob });
      };

      recorder.start(250);
      setPhase('listening');

      // Real-time live microphone amplitude waveform via AnalyserNode
      const AudioContextCtor = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioContextCtor) {
        const ctx: AudioContext = new AudioContextCtor();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        const dataArray = new Uint8Array(analyser.frequencyBinCount);

        const updateMeter = () => {
          if (!mediaStreamRef.current) return;
          analyser.getByteFrequencyData(dataArray);
          let sumSq = 0;
          for (let i = 0; i < dataArray.length; i++) {
            const norm = dataArray[i] / 255;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / dataArray.length);

          const bars: number[] = [];
          for (let i = 0; i < WAVE_BAR_COUNT; i++) {
            const binIdx = Math.min(dataArray.length - 1, i * 2 + 1);
            const val = dataArray[binIdx] / 255;
            bars.push(Math.max(0.14, Math.min(1, val * 1.15 + rms * 0.35)));
          }
          setWaveLevels(bars);

          // Friendly automatic pause detection once the user has started speaking
          if (rms > 0.065) {
            speechDetectedRef.current = true;
            if (silenceTimerRef.current) {
              window.clearTimeout(silenceTimerRef.current);
              silenceTimerRef.current = null;
            }
          } else if (speechDetectedRef.current && !silenceTimerRef.current) {
            silenceTimerRef.current = window.setTimeout(() => {
              stopAndProcessRecording();
            }, 2400);
          }

          rafRef.current = requestAnimationFrame(updateMeter);
        };
        rafRef.current = requestAnimationFrame(updateMeter);
      }

      // Parallel browser SpeechRecognition strictly for instant live transcription preview
      const SpeechRecCtor =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecCtor) {
        try {
          const rec: SpeechRecognitionLike = new SpeechRecCtor();
          rec.lang = selectedLangMeta.bcp47;
          rec.continuous = true;
          rec.interimResults = true;
          rec.onresult = (ev: any) => {
            let text = '';
            for (let i = 0; i < ev.results.length; i++) {
              text += ev.results[i][0].transcript + ' ';
            }
            if (text.trim()) {
              speechDetectedRef.current = true;
              setLiveCaption(text.trim());
            }
          };
          rec.onerror = () => {};
          rec.onend = () => {};
          rec.start();
          speechRecRef.current = rec;
        } catch {
          // Live caption preview is optional; Gemini STT handles final transcription
        }
      }

      // Hard safety ceiling (30s) so mic is never left recording indefinitely
      maxDurationTimerRef.current = window.setTimeout(() => {
        stopAndProcessRecording();
      }, 30000);
    } catch {
      stopRecordingHardware();
      setErrorMessage(uiLangMeta.errors.micDenied);
      setShowTextFallback(true);
      setPhase('error');
    }
  }, [
    selectedLangMeta.bcp47,
    sendToVoiceBackend,
    stopAndProcessRecording,
    stopRecordingHardware,
    stopSpeaking,
    uiLangMeta.errors.micDenied,
    uiLangMeta.errors.noSpeech,
  ]);

  useEffect(() => {
    startListeningRef.current = startListening;
  }, [startListening]);

  // Real Pause / Resume operating on active HTML5 Audio or Web Speech synthesis
  const handleTogglePause = useCallback(() => {
    if (phase !== 'speaking') return;
    if (audioElRef.current) {
      if (audioElRef.current.paused) {
        audioElRef.current.play().catch(() => {});
        setIsPaused(false);
        startSpeakingWave();
      } else {
        audioElRef.current.pause();
        setIsPaused(true);
        resetWave();
      }
      return;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
        setIsPaused(false);
        startSpeakingWave();
      } else {
        window.speechSynthesis.pause();
        setIsPaused(true);
        resetWave();
      }
    }
  }, [phase, resetWave, startSpeakingWave]);

  const orbState: AICoreState =
    phase === 'processing'
      ? 'thinking'
      : phase === 'listening'
      ? 'listening'
      : phase === 'speaking'
      ? isPaused
        ? 'idle'
        : 'speaking'
      : phase === 'error'
      ? 'error'
      : successPulse
      ? 'success'
      : 'idle';

  const handleMicButton = () => {
    if (phase === 'listening') {
      stopAndProcessRecording();
      return;
    }
    if (phase === 'speaking') {
      stopSpeaking();
      return;
    }
    if (phase === 'processing') return;
    startListening();
  };

  const handleCancelOperation = () => {
    stopAllAudioAndMic();
    setLiveCaption('');
    setErrorMessage(null);
    setTtsNotice(null);
    setTurns([]);
    setLastActionsApplied([]);
    setLastNavLabel(null);
  };

  const handleStaffHelp = () => {
    stopSpeaking();
    sendToVoiceBackend({
      text: 'I need help from hospital staff please.',
    });
  };

  const handleOpenVoice = () => {
    window.dispatchEvent(new CustomEvent('mediadmin:assistant-open', { detail: 'voice' }));
    setOpen(true);
    setErrorMessage(null);
  };

  const handleCloseVoice = () => {
    stopAllAudioAndMic();
    setFullScreen(false);
    setOpen(false);
  };

  const handleTypedSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = typedInput.trim();
    if (!text || phase === 'processing') return;
    setTypedInput('');
    sendToVoiceBackend({ text });
  };

  const phaseLabel =
    phase === 'listening'
      ? uiLangMeta.listening
      : phase === 'processing'
      ? uiLangMeta.thinking
      : phase === 'speaking'
      ? uiLangMeta.speaking
      : phase === 'error'
      ? uiLangMeta.tapToSpeak
      : uiLangMeta.tapToSpeak;

  // Closed Floating Trigger — sleek OmniX Voice launcher anchored bottom-right alongside AI Core orb
  if (!open) {
    const hideLauncher = launcherDock.modalOpen || chatPanelOpen || launcherDock.constrained;
    const launcherHiddenSoft = !launcherDock.modalOpen && !chatPanelOpen && launcherDock.constrained;
    return (
      <motion.div
        initial={false}
        animate={{
          y: -launcherDock.liftPx,
          opacity: hideLauncher ? (launcherHiddenSoft ? 0.25 : 0) : 1,
          scale: launcherDock.modalOpen || chatPanelOpen ? 0.92 : launcherHiddenSoft ? 0.9 : 1,
        }}
        transition={{ type: 'spring', stiffness: 360, damping: 32, mass: 0.8 }}
        aria-hidden={launcherDock.modalOpen || chatPanelOpen}
        className={`${DOCK_CLASSES.voiceLauncher} ${FLOATING_Z.floatingWidget} pointer-events-none no-print`}
      >
        <div className="relative">
          <span
            aria-hidden="true"
            className="absolute -inset-1 rounded-full bg-gradient-to-r from-[#1769FF]/45 via-[#00D9FF]/50 to-[#786BFF]/40 blur-md animate-glow-breathe pointer-events-none"
          />
          <motion.button
            type="button"
            tabIndex={hideLauncher ? -1 : 0}
            whileHover={hideLauncher ? undefined : { scale: 1.03, y: -1 }}
            whileTap={hideLauncher ? undefined : { scale: 0.97 }}
            onClick={handleOpenVoice}
            aria-label="Open MediAdmin Voice Assistant"
            title="MediAdmin Voice Assistant"
            className={`relative flex items-center justify-center sm:justify-start gap-2 rounded-full bg-gradient-to-r from-[#1769FF] via-[#0B59E5] to-[#00A8CC] w-11 h-11 sm:w-auto sm:h-auto sm:min-h-[48px] sm:pl-2.5 sm:pr-4 sm:py-2 text-[#F4F9FF] shadow-[0_12px_28px_rgba(23,105,255,0.42)] border border-[#8BEAFF]/50 hover:border-[#F4F9FF]/80 transition-colors duration-200 cursor-pointer ${
              hideLauncher ? 'pointer-events-none' : 'pointer-events-auto'
            }`}
          >
            <div className="w-8 h-8 rounded-full bg-white/18 ring-1 ring-[#8BEAFF]/50 flex items-center justify-center shrink-0">
              <Mic className="w-4 h-4 text-white" />
            </div>
            <span className="hidden sm:inline text-[13px] font-semibold tracking-tight whitespace-nowrap">
              Voice Assistant
            </span>
          </motion.button>
        </div>
      </motion.div>
    );
  }

  const waveBars = (large: boolean) => (
    <div
      className={`flex items-center justify-center ${large ? 'gap-2 h-16' : 'gap-1.5 h-10'}`}
      aria-hidden="true"
    >
      {waveLevels.map((lvl, idx) => (
        <div
          key={idx}
          className={`rounded-full transition-all duration-100 ${
            phase === 'listening'
              ? 'bg-gradient-to-t from-[#1D4ED8] via-[#06B6D4] to-[#22D3EE] shadow-[0_0_10px_rgba(34,211,238,0.45)]'
              : phase === 'speaking'
              ? 'bg-gradient-to-t from-[#0891B2] via-[#3B82F6] to-[#818CF8] shadow-[0_0_10px_rgba(129,140,248,0.42)]'
              : phase === 'processing'
              ? 'bg-gradient-to-t from-[#2563EB]/60 to-[#818CF8]/80 animate-pulse'
              : phase === 'error'
              ? 'bg-rose-300/80'
              : 'bg-slate-300/70'
          } ${large ? 'w-2' : 'w-1.5'}`}
          style={{
            height: `${Math.round(
              (phase === 'processing'
                ? 0.35 + ((idx + 1) % 3) * 0.22
                : phase === 'speaking'
                ? Math.max(lvl, 0.22 + Math.abs(Math.sin(idx * 0.9)) * 0.36)
                : lvl) * 100
            )}%`,
          }}
        />
      ))}
    </div>
  );

  // Distinct animated microphone ring stage shared by Full-Screen and Compact modes
  const renderMicStage = (large: boolean) => {
    const sizeClass = large ? 'w-36 h-36 sm:w-44 sm:h-44' : 'w-24 h-24';
    const stageSize = large ? 'w-52 h-52 sm:w-60 sm:h-60' : 'w-32 h-32';
    const ringInset = large ? '-inset-3' : '-inset-2';

    return (
      <div className={`relative ${stageSize} flex items-center justify-center shrink-0`}>
        {/* IDLE: soft breathing cyan/electric-blue aura */}
        {phase === 'idle' && (
          <span
            aria-hidden="true"
            className="absolute inset-3 rounded-full bg-gradient-to-tr from-[#2563EB]/25 via-[#22D3EE]/30 to-[#818CF8]/25 blur-xl animate-glow-breathe pointer-events-none"
          />
        )}

        {/* LISTENING: dual expanding concentric sonar pulse rings */}
        {phase === 'listening' && (
          <>
            <span
              aria-hidden="true"
              className="absolute inset-4 rounded-full border-2 border-[#22D3EE]/70 animate-sonar pointer-events-none"
            />
            <span
              aria-hidden="true"
              className="absolute inset-4 rounded-full border-2 border-rose-400/65 animate-sonar pointer-events-none"
              style={{ animationDelay: '0.85s' }}
            />
            <span
              aria-hidden="true"
              className="absolute inset-5 rounded-full bg-gradient-to-tr from-rose-500/20 to-cyan-400/25 blur-lg animate-glow-breathe pointer-events-none"
            />
          </>
        )}

        {/* PROCESSING: smooth rotating neon cyan-to-lavender conic gradient ring */}
        {phase === 'processing' && (
          <span
            aria-hidden="true"
            className={`absolute ${large ? 'inset-4 sm:inset-5' : 'inset-2'} rounded-full p-[3px] animate-spin-slow pointer-events-none`}
            style={{
              background:
                'conic-gradient(from 0deg, #22D3EE, #2563EB, #818CF8, rgba(34,211,238,0.08), #22D3EE)',
              WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
              WebkitMaskComposite: 'xor',
              maskComposite: 'exclude',
            }}
          />
        )}

        {/* SPEAKING: cyan-to-lavender pulsing harmonic aura */}
        {phase === 'speaking' && (
          <>
            <span
              aria-hidden="true"
              className="absolute inset-4 rounded-full border border-cyan-400/55 animate-sonar pointer-events-none"
            />
            <span
              aria-hidden="true"
              className="absolute inset-3 rounded-full bg-gradient-to-tr from-[#06B6D4]/30 via-[#3B82F6]/25 to-[#818CF8]/30 blur-xl animate-glow-breathe pointer-events-none"
            />
          </>
        )}

        {/* ERROR: amber/rose warning halo */}
        {phase === 'error' && (
          <span
            aria-hidden="true"
            className={`absolute ${large ? 'inset-4 sm:inset-5' : 'inset-2'} rounded-full border-2 border-rose-400/75 bg-rose-500/10 blur-[1px] pointer-events-none`}
          />
        )}

        <motion.button
          type="button"
          whileHover={phase === 'processing' ? undefined : { scale: 1.04 }}
          whileTap={phase === 'processing' ? undefined : { scale: 0.94 }}
          onClick={handleMicButton}
          disabled={phase === 'processing'}
          aria-label={phase === 'listening' ? 'Stop listening and send' : 'Tap to speak'}
          className={`relative z-10 ${sizeClass} rounded-full flex flex-col items-center justify-center ${
            large ? 'gap-2' : ''
          } text-white transition-colors duration-200 cursor-pointer disabled:opacity-80 disabled:cursor-wait border border-white/30 ${
            phase === 'listening'
              ? 'bg-gradient-to-br from-rose-500 via-rose-600 to-pink-600 shadow-[0_20px_50px_-8px_rgba(225,29,72,0.55)]'
              : phase === 'speaking'
              ? 'bg-gradient-to-br from-[#00D9FF] via-[#1769FF] to-[#786BFF] shadow-[0_20px_50px_-8px_rgba(0,217,255,0.52)]'
              : phase === 'processing'
              ? 'bg-gradient-to-br from-[#08172E] via-[#1769FF] to-[#786BFF] shadow-[0_20px_50px_-8px_rgba(120,107,255,0.48)]'
              : phase === 'error'
              ? 'bg-gradient-to-br from-rose-600 to-amber-600 shadow-[0_18px_40px_-8px_rgba(217,119,6,0.45)]'
              : 'bg-gradient-to-br from-[#1769FF] via-[#0B59E5] to-[#00D9FF] shadow-[0_20px_50px_-8px_rgba(23,105,255,0.52)]'
          }`}
        >
          {/* Subtle inner frosted highlight ring */}
          <span
            aria-hidden="true"
            className={`absolute ${ringInset} rounded-full border border-white/25 pointer-events-none opacity-60`}
          />
          {phase === 'listening' ? (
            <Square className={large ? 'w-12 h-12 fill-white' : 'w-8 h-8 fill-white'} />
          ) : phase === 'speaking' ? (
            <Volume2 className={large ? 'w-14 h-14' : 'w-9 h-9'} />
          ) : (
            <Mic className={large ? 'w-14 h-14' : 'w-9 h-9'} />
          )}
          {large && (
            <span className="text-xs sm:text-sm font-semibold px-3 leading-tight">
              {phase === 'listening'
                ? uiLangMeta.stopLabel
                : phase === 'speaking'
                ? uiLangMeta.stopLabel
                : uiLangMeta.tapToSpeak}
            </span>
          )}
        </motion.button>
      </div>
    );
  };

  // Animated multilingual language card selector (Auto-Detect + 9 languages)
  const renderLanguageCards = (compact: boolean) => (
    <motion.div
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className={
        compact
          ? 'grid grid-cols-2 gap-1.5 pt-2'
          : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 w-full'
      }
      role="listbox"
      aria-label="Choose voice language"
    >
      {VOICE_LANGUAGES.map((l) => {
        const isSelected = selectedLang === l.code;
        return (
          <motion.button
            key={l.code}
            type="button"
            role="option"
            aria-selected={isSelected}
            whileHover={{ y: -2, scale: 1.015 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => {
              setSelectedLang(l.code);
              if (l.code !== 'auto') setActiveLang(l.code);
              if (compact) setLangGridOpen(false);
            }}
            className={`relative rounded-xl text-left transition-all cursor-pointer border ${
              compact ? 'px-2.5 py-2' : 'px-3.5 py-2.5'
            } ${
              isSelected
                ? 'bg-gradient-to-br from-[#1D4ED8] to-[#0891B2] text-white border-cyan-300/70 shadow-[0_10px_22px_-8px_rgba(29,78,216,0.52)]'
                : 'bg-white/82 backdrop-blur-md text-[#0B1F3A] border-white/85 shadow-[0_4px_14px_-6px_rgba(15,38,92,0.1),0_0_0_1px_rgba(148,163,184,0.2)] hover:border-sky-300/80 hover:bg-white'
            }`}
          >
            <div className="flex items-start justify-between gap-1.5">
              <div className="min-w-0">
                <div className={`font-semibold truncate ${compact ? 'text-xs' : 'text-sm'}`}>
                  {l.nativeName}
                </div>
                <div
                  className={`truncate ${compact ? 'text-[10px]' : 'text-[11px]'} ${
                    isSelected ? 'text-cyan-100' : 'text-slate-500'
                  }`}
                >
                  {l.code === 'auto' ? 'Auto Detect' : l.label}
                </div>
              </div>
              {isSelected && (
                <span className="w-4 h-4 rounded-full bg-white/25 flex items-center justify-center shrink-0 mt-0.5">
                  <Check className="w-3 h-3 text-white" />
                </span>
              )}
            </div>
          </motion.button>
        );
      })}
    </motion.div>
  );

  // MODE B: Full-Screen Accessible Voice Mode
  if (fullScreen) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        data-assistant-dialog="true"
        aria-label="MediAdmin Voice Assistant Full Screen"
        dir={isRtl ? 'rtl' : 'ltr'}
        className={`fixed inset-0 ${FLOATING_Z.voiceFullScreen} flex flex-col justify-between p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:p-8 no-print overflow-y-auto`}
      >
        <AmbientBackdrop variant="voice" />
        <div className="relative z-10 flex-1 flex flex-col justify-between max-w-4xl w-full mx-auto">
          {/* Top Accessible Controls Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 w-full">
            <div className="flex items-center gap-3">
              <AICoreOrb state={orbState} size="xs">
                <Volume2 className="w-3.5 h-3.5 text-[#F4F9FF]" />
              </AICoreOrb>
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold bg-gradient-to-r from-white via-sky-100 to-cyan-300 bg-clip-text text-transparent">
                  MediAdmin Voice Assistant
                </h2>
                <p className="text-xs sm:text-sm text-sky-100/78">{uiLangMeta.helperHint}</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <label className="sr-only" htmlFor="voice-lang-fullscreen">
                Select Language
              </label>
              <button
                type="button"
                onClick={() => setLangGridOpen((prev) => !prev)}
                aria-expanded={langGridOpen}
                className="inline-flex items-center gap-2 glass-panel rounded-xl px-3.5 py-2.5 text-sm font-semibold text-[#0B1F3A] hover:border-sky-300 cursor-pointer min-h-[44px]"
              >
                <Globe className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                <span>{getVoiceLanguage(selectedLang).nativeName}</span>
                <ChevronDown
                  className={`w-4 h-4 text-slate-500 transition-transform ${
                    langGridOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              <button
                type="button"
                onClick={() => setFullScreen(false)}
                className="inline-flex items-center gap-2 rounded-xl glass-panel px-3.5 py-2.5 text-sm font-medium text-[#0B1F3A] hover:border-sky-300 cursor-pointer min-h-[44px]"
              >
                <Minimize2 className="w-4 h-4" />
                <span className="whitespace-nowrap">{uiLangMeta.exitFullScreenLabel}</span>
              </button>

              <button
                type="button"
                onClick={handleCloseVoice}
                aria-label="Close voice assistant"
                className="inline-flex items-center justify-center rounded-xl glass-panel w-11 h-11 text-slate-600 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Expandable Animated Language Cards in Full-Screen */}
          <AnimatePresence>
            {(langGridOpen || turns.length === 0) && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden mt-4"
              >
                <div className="glass-panel rounded-2xl p-3 sm:p-4">
                  <div className="flex items-center justify-between mb-2.5 px-0.5">
                    <span className="text-xs font-semibold text-[#0B1F3A] flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-[#1D4ED8]" />
                      Select Your Language
                    </span>
                    <span className="text-[11px] text-slate-500">9 Regional Languages + Auto-Detect</span>
                  </div>
                  {renderLanguageCards(false)}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Center Voice Stage */}
          <div className="flex-1 flex flex-col items-center justify-center gap-5 max-w-3xl w-full mx-auto py-6 text-center">
            {/* Active Language & Status */}
            <div className="text-sm sm:text-base font-medium text-[#0891B2] glass-panel rounded-full px-4 py-1.5">
              {getVoiceLanguage(selectedLang === 'auto' ? activeLang : selectedLang).nativeName} ·{' '}
              <span className="text-[#0B1F3A] font-semibold">{phaseLabel}</span>
            </div>

            {/* Distinct Animated Microphone Ring Stage */}
            {renderMicStage(true)}

            {/* Real-time Sound-Wave Visualization */}
            {waveBars(true)}

            {/* Live Speech / Last Spoken Caption */}
            {(liveCaption || lastUserTurn) && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="w-full rounded-2xl glass-panel px-6 py-4 text-left"
              >
                <div className="text-xs font-medium text-slate-500 mb-1">
                  {phase === 'listening' ? uiLangMeta.listening : 'You said:'}
                </div>
                <p className="text-lg sm:text-xl font-medium text-[#0B1F3A]">
                  {phase === 'listening' ? liveCaption || '…' : lastUserTurn?.text}
                </p>
              </motion.div>
            )}

            {/* Assistant Spoken Reply */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="w-full rounded-2xl glass-dark text-white px-6 py-5 text-left"
            >
              <div className="flex items-center gap-1.5 text-xs text-cyan-300 mb-1.5 font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-300 animate-glow-breathe" aria-hidden="true" />
                MediAdmin Voice Assistant
              </div>
              <p className="text-lg sm:text-2xl leading-relaxed font-medium">
                {lastAssistantTurn?.text || uiLangMeta.welcome}
              </p>
              {lastActionsApplied.length > 0 && (
                <div className="mt-3 pt-3 border-t border-white/15 text-sm text-emerald-300 space-y-1">
                  {lastActionsApplied.map((a, i) => (
                    <div key={i}>Confirmed: {a}</div>
                  ))}
                </div>
              )}
              {lastNavLabel && (
                <div className="mt-2 text-sm text-cyan-300">{lastNavLabel}</div>
              )}
            </motion.div>

            {errorMessage && (
              <div className="w-full rounded-2xl bg-rose-50/95 backdrop-blur-md border border-rose-200 px-5 py-4 text-sm sm:text-base text-rose-800 flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 text-left">
                  <AlertCircle className="w-5 h-5 shrink-0" />
                  {errorMessage}
                </span>
                <button
                  type="button"
                  onClick={startListening}
                  className="rounded-xl bg-rose-600 text-white px-4 py-2 text-sm font-semibold whitespace-nowrap cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            {ttsNotice && (
              <p className="text-xs sm:text-sm text-amber-800 bg-amber-50/90 backdrop-blur-sm border border-amber-200 rounded-xl px-4 py-2">
                {ttsNotice}
              </p>
            )}

            {/* Quick Example Buttons for Easy Tapping */}
            {turns.length === 0 && (
              <div className="w-full">
                <p className="text-xs sm:text-sm text-sky-100/80 mb-2.5">{uiLangMeta.trySaying}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {uiLangMeta.examples.map((ex) => (
                    <motion.button
                      key={ex}
                      type="button"
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.99 }}
                      onClick={() => sendToVoiceBackend({ text: ex })}
                      className="rounded-xl glass-panel hover:border-sky-300 hover:bg-white/95 px-4 py-3 text-sm sm:text-base font-medium text-[#0B1F3A] text-left cursor-pointer min-h-[50px] transition-colors"
                    >
                      {ex}
                    </motion.button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Large Bottom Accessibility Action Row */}
          <div className="w-full flex flex-wrap items-center justify-center gap-3 pt-4 border-t border-slate-200/70">
            <button
              type="button"
              onClick={() => handleRepeat()}
              className="inline-flex items-center gap-2 rounded-xl glass-panel px-5 py-3 text-sm sm:text-base font-semibold text-[#0B1F3A] hover:border-sky-300 cursor-pointer min-h-[52px]"
            >
              <RotateCcw className="w-5 h-5 text-[#1D4ED8]" />
              <span>{uiLangMeta.repeatLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !slowMode;
                setSlowMode(next);
                if (lastAssistantTurn) handleRepeat(next);
              }}
              className={`inline-flex items-center gap-2 rounded-xl border px-5 py-3 text-sm sm:text-base font-semibold cursor-pointer min-h-[52px] transition-all ${
                slowMode
                  ? 'bg-gradient-to-r from-[#0891B2] to-[#06B6D4] border-cyan-300 text-white shadow-[0_8px_20px_-6px_rgba(8,145,178,0.5)]'
                  : 'glass-panel text-[#0B1F3A] hover:border-sky-300'
              }`}
            >
              <Turtle className="w-5 h-5" />
              <span>{uiLangMeta.slowLabel}</span>
            </button>

            <button
              type="button"
              onClick={handleTogglePause}
              disabled={phase !== 'speaking'}
              className="inline-flex items-center gap-2 rounded-xl glass-panel px-5 py-3 text-sm sm:text-base font-semibold text-[#08172E] hover:border-[#00D9FF] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer min-h-[52px]"
            >
              {isPaused ? (
                <Play className="w-5 h-5 text-[#1769FF]" />
              ) : (
                <Pause className="w-5 h-5 text-[#1769FF]" />
              )}
              <span>{isPaused ? 'Resume' : 'Pause'}</span>
            </button>

            <button
              type="button"
              onClick={stopAllAudioAndMic}
              className="inline-flex items-center gap-2 rounded-xl glass-panel px-5 py-3 text-sm sm:text-base font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer min-h-[52px]"
            >
              <Square className="w-4 h-4" />
              <span>{uiLangMeta.stopLabel}</span>
            </button>

            <button
              type="button"
              onClick={handleCancelOperation}
              className="inline-flex items-center gap-2 rounded-xl glass-panel px-5 py-3 text-sm sm:text-base font-semibold text-slate-700 hover:bg-white cursor-pointer min-h-[52px]"
            >
              <MicOff className="w-5 h-5" />
              <span>{uiLangMeta.cancelLabel}</span>
            </button>

            <button
              type="button"
              onClick={handleStaffHelp}
              className="inline-flex items-center gap-2 rounded-xl glass-dark text-white px-5 py-3 text-sm sm:text-base font-semibold hover:brightness-110 cursor-pointer min-h-[52px]"
            >
              <Headphones className="w-5 h-5 text-cyan-300" />
              <span>{uiLangMeta.helpLabel}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // MODE A: Compact Floating Voice Assistant Panel — safe-area aware, stays below modals & clears form actions
  return (
    <motion.section
      initial={{ opacity: 0, y: 18, scale: 0.97 }}
      animate={{
        opacity: panelDock.modalOpen ? 0 : 1,
        y: panelDock.modalOpen ? 16 : -panelDock.liftPx,
        scale: panelDock.modalOpen ? 0.96 : 1,
      }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      style={{ maxHeight: `${panelDock.panelMaxHeightPx}px` }}
      aria-label="MediAdmin Voice Assistant panel"
      aria-hidden={panelDock.modalOpen}
      dir={isRtl ? 'rtl' : 'ltr'}
      className={`${DOCK_CLASSES.expandedPanel} ${FLOATING_Z.floatingPanel} w-[calc(100vw-1.5rem-env(safe-area-inset-left,0px)-env(safe-area-inset-right,0px))] sm:w-[404px] bg-white/92 backdrop-blur-xl rounded-2xl border border-white/85 shadow-[0_24px_64px_-12px_rgba(4,11,26,0.34),0_0_0_1px_rgba(56,189,248,0.25)] flex flex-col overflow-hidden no-print ${
        panelDock.modalOpen ? 'pointer-events-none' : 'pointer-events-auto'
      }`}
    >
      {/* Header */}
      <div className="relative glass-dark border-x-0 border-t-0 border-b border-cyan-400/20 text-white px-4 py-3 flex items-center justify-between gap-2 shrink-0 overflow-hidden">
        <div className="absolute inset-0 bg-sidebar-grid opacity-55 pointer-events-none" aria-hidden="true" />
        <div className="relative flex items-center gap-2.5 min-w-0">
          <AICoreOrb state={orbState} size="xs">
            <Mic className="w-3.5 h-3.5 text-[#F4F9FF]" />
          </AICoreOrb>
          <div className="min-w-0 leading-tight">
            <div className="font-display text-sm font-semibold truncate">
              MediAdmin Voice Assistant
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-cyan-200/90 truncate">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-300 shrink-0 animate-glow-breathe" aria-hidden="true" />
              <span className="truncate">
                {getVoiceLanguage(selectedLang === 'auto' ? activeLang : selectedLang).nativeName} · 9 Languages
              </span>
            </div>
          </div>
        </div>
        <div className="relative flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setFullScreen(true)}
            title={uiLangMeta.fullScreenLabel}
            aria-label="Open full-screen voice mode"
            className="p-2 rounded-lg text-slate-200 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleCloseVoice}
            title="Close"
            aria-label="Close voice assistant"
            className="p-2 rounded-lg text-slate-200 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Animated Language Picker Row + Expandable Card Grid */}
      <div className="px-4 py-2.5 bg-gradient-to-r from-[#F4F8FF]/95 to-[#F1F0FF]/90 border-b border-slate-200/70 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="voice-lang-select"
            className="flex items-center gap-1.5 text-xs font-medium text-slate-600 shrink-0"
          >
            <Globe className="w-3.5 h-3.5 text-[#1D4ED8]" />
            Language
          </label>
          <button
            type="button"
            onClick={() => setLangGridOpen((prev) => !prev)}
            aria-expanded={langGridOpen}
            className="flex-1 min-w-0 flex items-center justify-between gap-2 rounded-lg border border-sky-200/80 bg-white/90 hover:border-[#2563EB] px-2.5 py-1.5 text-xs font-semibold text-[#0B1F3A] transition-colors cursor-pointer"
          >
            <span className="truncate">
              {getVoiceLanguage(selectedLang).nativeName}
              {selectedLang !== 'auto' && selectedLang !== 'en'
                ? ` · ${getVoiceLanguage(selectedLang).label}`
                : ''}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-500 shrink-0 transition-transform ${
                langGridOpen ? 'rotate-180' : ''
              }`}
            />
          </button>
          <select
            id="voice-lang-select"
            value={selectedLang}
            onChange={(e) => {
              const code = e.target.value as VoiceLangCode;
              setSelectedLang(code);
              if (code !== 'auto') setActiveLang(code);
            }}
            className="sr-only"
          >
            {VOICE_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.nativeName} {l.code !== 'auto' && l.code !== 'en' ? `· ${l.label}` : ''}
              </option>
            ))}
          </select>
        </div>
        <AnimatePresence>{langGridOpen && renderLanguageCards(true)}</AnimatePresence>
      </div>

      {/* Main Accessible Voice Area */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-gradient-to-b from-[#F4F8FF]/85 via-white/70 to-[#F1F0FF]/75">
        {/* Animated Mic Stage + Real Waveform */}
        <div className="flex flex-col items-center justify-center py-1 text-center gap-2">
          {renderMicStage(false)}

          <div className="text-sm font-semibold text-[#0B1F3A]">{phaseLabel}</div>
          <p className="text-[11px] text-slate-500 max-w-[300px]">{uiLangMeta.helperHint}</p>
          {waveBars(false)}
        </div>

        {/* Live Transcription Box */}
        {(liveCaption || lastUserTurn) && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-xl bg-white/90 backdrop-blur-sm border border-white/90 shadow-sm px-3.5 py-2.5 text-left"
          >
            <div className="text-[10px] font-medium text-slate-400 mb-0.5">
              {phase === 'listening' ? 'Hearing now…' : 'You said:'}
            </div>
            <p className="text-[13px] font-medium text-[#0B1F3A]">
              {phase === 'listening' ? liveCaption || '…' : lastUserTurn?.text}
            </p>
          </motion.div>
        )}

        {/* Latest Assistant Response */}
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-xl glass-dark text-white px-3.5 py-3 text-left"
        >
          <div className="flex items-center gap-1.5 text-[10px] text-cyan-300 font-medium mb-1">
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-300 animate-glow-breathe" aria-hidden="true" />
            MediAdmin Voice Assistant
          </div>
          <p className="text-[13px] leading-relaxed">
            {lastAssistantTurn?.text || uiLangMeta.welcome}
          </p>
          {lastActionsApplied.length > 0 && (
            <div className="mt-2 pt-2 border-t border-white/15 text-[11px] text-emerald-300 space-y-0.5">
              {lastActionsApplied.map((a, i) => (
                <div key={i}>Confirmed: {a}</div>
              ))}
            </div>
          )}
          {lastNavLabel && (
            <div className="mt-1.5 text-[11px] text-cyan-300">{lastNavLabel}</div>
          )}
        </motion.div>

        {/* Error & Retry */}
        {errorMessage && (
          <div className="rounded-xl bg-rose-50/95 border border-rose-200 px-3 py-2.5 text-xs text-rose-800 space-y-2">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={startListening}
                className="rounded-lg bg-rose-600 text-white px-3 py-1.5 text-[11px] font-semibold cursor-pointer"
              >
                Retry Mic
              </button>
              <button
                type="button"
                onClick={() => setShowTextFallback(true)}
                className="rounded-lg bg-white border border-rose-200 text-rose-800 px-3 py-1.5 text-[11px] font-semibold cursor-pointer"
              >
                Type Instead
              </button>
            </div>
          </div>
        )}

        {ttsNotice && (
          <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
            {ttsNotice}
          </p>
        )}

        {/* Quick Example Voice Commands */}
        {turns.length === 0 && (
          <div className="space-y-1.5">
            <div className="text-[11px] text-slate-500 font-medium">{uiLangMeta.trySaying}</div>
            <div className="grid grid-cols-1 gap-1.5">
              {uiLangMeta.examples.slice(0, 3).map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => sendToVoiceBackend({ text: ex })}
                  className="rounded-lg bg-white/88 border border-sky-200/70 hover:border-[#1D4ED8] hover:bg-blue-50/50 px-3 py-2 text-left text-xs font-medium text-[#0B1F3A] cursor-pointer transition-colors"
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Touch-Friendly Controls */}
      <div className="border-t border-slate-200/70 bg-white/90 backdrop-blur-md px-3 py-2.5 space-y-2 shrink-0">
        <div className="grid grid-cols-5 gap-1.5">
          <button
            type="button"
            onClick={() => handleRepeat()}
            className="flex flex-col items-center justify-center gap-1 rounded-xl border border-slate-200/80 bg-slate-50/90 hover:bg-blue-50/70 hover:border-sky-300 py-2 text-[10px] font-semibold text-[#08172E] cursor-pointer min-h-[48px] transition-colors"
          >
            <RotateCcw className="w-4 h-4 text-[#1769FF]" />
            <span className="truncate max-w-full px-0.5">{uiLangMeta.repeatLabel}</span>
          </button>

          <button
            type="button"
            onClick={handleTogglePause}
            disabled={phase !== 'speaking'}
            className="flex flex-col items-center justify-center gap-1 rounded-xl border border-slate-200/80 bg-slate-50/90 hover:bg-blue-50/70 hover:border-sky-300 disabled:opacity-45 disabled:cursor-not-allowed py-2 text-[10px] font-semibold text-[#08172E] cursor-pointer min-h-[48px] transition-colors"
          >
            {isPaused ? (
              <Play className="w-4 h-4 text-[#1769FF]" />
            ) : (
              <Pause className="w-4 h-4 text-[#1769FF]" />
            )}
            <span className="truncate max-w-full px-0.5">{isPaused ? 'Resume' : 'Pause'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !slowMode;
              setSlowMode(next);
              if (lastAssistantTurn) handleRepeat(next);
            }}
            className={`flex flex-col items-center justify-center gap-1 rounded-xl border py-2 text-[10px] font-semibold cursor-pointer min-h-[48px] transition-all ${
              slowMode
                ? 'bg-gradient-to-br from-[#00A8CC] to-[#00D9FF] border-[#8BEAFF] text-white shadow-sm'
                : 'border-slate-200/80 bg-slate-50/90 hover:bg-blue-50/70 text-[#08172E]'
            }`}
          >
            <Turtle className="w-4 h-4" />
            <span className="truncate max-w-full px-0.5">{uiLangMeta.slowLabel}</span>
          </button>

          <button
            type="button"
            onClick={stopSpeaking}
            className="flex flex-col items-center justify-center gap-1 rounded-xl border border-slate-200/80 bg-slate-50/90 hover:bg-rose-50 hover:border-rose-200 py-2 text-[10px] font-semibold text-rose-700 cursor-pointer min-h-[48px] transition-colors"
          >
            <Square className="w-3.5 h-3.5" />
            <span className="truncate max-w-full px-0.5">{uiLangMeta.stopLabel}</span>
          </button>

          <button
            type="button"
            onClick={handleStaffHelp}
            className="flex flex-col items-center justify-center gap-1 rounded-xl border border-[#00D9FF]/30 glass-dark hover:brightness-110 py-2 text-[10px] font-semibold text-[#F4F9FF] cursor-pointer min-h-[48px] transition-all"
          >
            <Headphones className="w-4 h-4 text-[#00D9FF]" />
            <span className="truncate max-w-full px-0.5">{uiLangMeta.helpLabel}</span>
          </button>
        </div>

        {/* Optional Text Fallback Toggle / Input */}
        {showTextFallback ? (
          <form onSubmit={handleTypedSubmit} className="flex items-center gap-1.5">
            <input
              type="text"
              value={typedInput}
              onChange={(e) => setTypedInput(e.target.value)}
              placeholder="Type your request here..."
              className="flex-1 min-w-0 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-[#0B1F3A] focus:bg-white focus:border-[#1D4ED8] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!typedInput.trim() || phase === 'processing'}
              aria-label="Send text request"
              className="w-9 h-9 rounded-full bg-gradient-to-br from-[#1D4ED8] to-[#0891B2] text-white flex items-center justify-center shadow-[0_6px_14px_-4px_rgba(29,78,216,0.5)] disabled:opacity-45 cursor-pointer shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        ) : (
          <div className="flex items-center justify-between text-[10px] text-slate-400 px-1">
            <button
              type="button"
              onClick={() => setShowTextFallback(true)}
              className="inline-flex items-center gap-1 text-slate-500 hover:text-[#1D4ED8] cursor-pointer"
            >
              <Keyboard className="w-3 h-3" />
              <span>Type instead</span>
            </button>
            <button
              type="button"
              onClick={handleCancelOperation}
              className="text-slate-500 hover:text-rose-600 cursor-pointer"
            >
              Reset
            </button>
          </div>
        )}
      </div>
    </motion.section>
  );
}
