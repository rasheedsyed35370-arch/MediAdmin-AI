import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Eye,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Mic,
  Minus,
  Plus,
  Send,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { AICoreOrb } from '../ui/AICoreOrb';
import { useMediAdmin } from '../../context/MediAdminContext';
import { todayISO } from '../../data/seedData';
import { emitEnvEvent } from '../../lib/environmentEvents';
import { DOCK_CLASSES, FLOATING_Z } from '../../lib/floatingLayer';
import { useFloatingDockPosition } from '../../hooks/useFloatingDockPosition';
import { formatFileSize, generateId } from '../../lib/utils';
import { ASSETS, type AgentAttachment, type AgentMessage } from '../../types';

const MAX_FILES = 5;
const MAX_FILE_SIZE_BYTES = 6 * 1024 * 1024; // 6 MB per file

const ACCEPTED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);
const ACCEPTED_PDF_MIMES = new Set(['application/pdf']);
const ACCEPTED_TEXT_MIMES = new Set(['text/plain', 'text/csv']);

const SUGGESTED_PROMPTS = [
  "Show me today's appointments",
  'Find patients with pending insurance',
  'Show me unpaid bills',
  'What administrative tasks are pending?',
];

const ATTACHMENT_PROMPTS = [
  'Summarize this document',
  'Extract patient registration information',
  'Identify missing information in this document',
  'Explain the contents of this insurance document',
];

const INITIAL_MESSAGE: AgentMessage = {
  id: 'welcome-1',
  role: 'assistant',
  content:
    "Hello — I'm **MediAdmin Assistant**. Ask me to manage schedules, check insurance or bills, or tap **+** to attach images or PDFs for administrative analysis and extraction.",
  timestamp: new Date().toISOString(),
};

function classifyFile(file: File): 'image' | 'pdf' | 'text' | null {
  const mime = (file.type || '').toLowerCase();
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (ACCEPTED_IMAGE_MIMES.has(mime) || ['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
    return 'image';
  }
  if (ACCEPTED_PDF_MIMES.has(mime) || ext === 'pdf') {
    return 'pdf';
  }
  if (ACCEPTED_TEXT_MIMES.has(mime) || ['txt', 'csv'].includes(ext)) {
    return 'text';
  }
  return null;
}

function normalizeMime(file: File, kind: 'image' | 'pdf' | 'text'): string {
  const raw = (file.type || '').toLowerCase();
  if (raw === 'image/jpg') return 'image/jpeg';
  if (raw) return raw;
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (kind === 'pdf') return 'application/pdf';
  if (kind === 'text') return ext === 'csv' ? 'text/csv' : 'text/plain';
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  return 'image/jpeg';
}

export function FloatingAssistant() {
  const {
    currentUser,
    activeRole,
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
  const [minimized, setMinimized] = useState(false);
  const [messages, setMessages] = useState<AgentMessage[]>([INITIAL_MESSAGE]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  // Attachment state (in-memory only; never permanently stored without permission)
  const [attachments, setAttachments] = useState<AgentAttachment[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [attachmentNotice, setAttachmentNotice] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<{
    name: string;
    kind: 'image' | 'pdf' | 'text';
    url?: string;
    text?: string;
    sizeBytes?: number;
  } | null>(null);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);

  // Camera capture state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraSupported, setCameraSupported] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Hidden file input refs
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const browseInputRef = useRef<HTMLInputElement | null>(null);
  const cameraFallbackInputRef = useRef<HTMLInputElement | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setCameraSupported(
      typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia)
    );
  }, []);

  const [voicePanelOpen, setVoicePanelOpen] = useState(false);

  // Close chat cleanly when Voice Assistant opens so floating panels never overlap
  useEffect(() => {
    const onOtherOpen = (ev: Event) => {
      const detail = (ev as CustomEvent<string>).detail;
      if (detail === 'voice' || detail === 'voice-start') {
        setVoicePanelOpen(true);
        setOpen(false);
        setMinimized(false);
      } else if (detail === 'voice-closed' || detail === 'chat') {
        setVoicePanelOpen(false);
      }
    };
    window.addEventListener('mediadmin:assistant-open', onOtherOpen);
    return () => window.removeEventListener('mediadmin:assistant-open', onOtherOpen);
  }, []);

  useEffect(() => {
    emitEnvEvent({ type: 'assistant-open', source: 'chat', open: open && !minimized });
    if (!open) {
      window.dispatchEvent(new CustomEvent('mediadmin:assistant-open', { detail: 'chat-closed' }));
    }
  }, [open, minimized]);

  // Centralized bottom-right positioning & collision avoidance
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
    enabled: !open || minimized,
  });

  const panelDock = useFloatingDockPosition({
    desktopWidth: 412,
    mobileWidth: 360,
    desktopHeight: 590,
    mobileHeight: 500,
    desktopRight: 20,
    mobileRight: 12,
    desktopBottom: 20,
    mobileBottom: 12,
    isExpandedPanel: true,
    enabled: open && !minimized,
  });

  useEffect(() => {
    if (open && !minimized) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open, minimized, loading]);

  // Close attachment menu when clicking outside
  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [menuOpen]);

  // Clean up camera stream on unmount / close
  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
    setCameraError(null);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Create and revoke an ephemeral blob URL for PDF previews so sandboxed iframes render reliably
  useEffect(() => {
    if (!previewItem || previewItem.kind !== 'pdf' || !previewItem.url) {
      setPdfBlobUrl(null);
      return;
    }
    let revoked = false;
    let objectUrl: string | null = null;
    try {
      const base64Part = previewItem.url.includes(',')
        ? previewItem.url.split(',')[1]
        : previewItem.url;
      const binary = atob(base64Part);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const blob = new Blob([bytes], { type: 'application/pdf' });
      objectUrl = URL.createObjectURL(blob);
      if (!revoked) setPdfBlobUrl(objectUrl);
    } catch {
      setPdfBlobUrl(previewItem.url);
    }
    return () => {
      revoked = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [previewItem]);

  // Allow Escape key to close preview and camera modals
  useEffect(() => {
    if (!previewItem && !cameraOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (previewItem) setPreviewItem(null);
        if (cameraOpen) stopCamera();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewItem, cameraOpen]);

  const processFiles = (fileList: FileList | File[]) => {
    setAttachmentNotice(null);
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    const currentReadyOrLoading = attachments.filter((a) => a.status !== 'error').length;
    const availableSlots = Math.max(0, MAX_FILES - currentReadyOrLoading);
    if (availableSlots === 0) {
      setAttachmentNotice(`Maximum ${MAX_FILES} attachments per message. Remove a file to add another.`);
      return;
    }

    const batch = incoming.slice(0, availableSlots);
    if (incoming.length > availableSlots) {
      setAttachmentNotice(`Only the first ${availableSlots} file(s) were added (max ${MAX_FILES} per message).`);
    }

    for (const file of batch) {
      const id = generateId('ATT');
      const kind = classifyFile(file);

      if (!kind) {
        setAttachments((prev) => [
          ...prev,
          {
            id,
            name: file.name,
            mimeType: file.type || 'unknown',
            sizeBytes: file.size,
            kind: 'text',
            progress: 100,
            status: 'error',
            error: 'Unsupported format. Use PNG, JPG, JPEG, WEBP, PDF, TXT, or CSV.',
          },
        ]);
        continue;
      }

      if (file.size > MAX_FILE_SIZE_BYTES) {
        setAttachments((prev) => [
          ...prev,
          {
            id,
            name: file.name,
            mimeType: normalizeMime(file, kind),
            sizeBytes: file.size,
            kind,
            progress: 100,
            status: 'error',
            error: `Exceeds ${Math.round(MAX_FILE_SIZE_BYTES / (1024 * 1024))} MB limit.`,
          },
        ]);
        continue;
      }

      const mimeType = normalizeMime(file, kind);
      setAttachments((prev) => [
        ...prev,
        {
          id,
          name: file.name,
          mimeType,
          sizeBytes: file.size,
          kind,
          progress: 20,
          status: 'uploading',
        },
      ]);

      if (kind === 'text') {
        file
          .text()
          .then((text) => {
            setAttachments((prev) =>
              prev.map((a) =>
                a.id === id
                  ? { ...a, textContent: text.slice(0, 20000), progress: 100, status: 'ready' }
                  : a
              )
            );
          })
          .catch(() => {
            setAttachments((prev) =>
              prev.map((a) =>
                a.id === id ? { ...a, status: 'error', error: 'Could not read text file.' } : a
              )
            );
          });
        continue;
      }

      const reader = new FileReader();
      reader.onprogress = (ev) => {
        if (ev.lengthComputable) {
          const pct = Math.min(92, Math.max(25, Math.round((ev.loaded / ev.total) * 100)));
          setAttachments((prev) => prev.map((a) => (a.id === id ? { ...a, progress: pct } : a)));
        }
      };
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        const base64Data = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
        setAttachments((prev) =>
          prev.map((a) =>
            a.id === id
              ? {
                  ...a,
                  previewUrl: dataUrl,
                  base64Data,
                  progress: 100,
                  status: 'ready',
                }
              : a
          )
        );
      };
      reader.onerror = () => {
        setAttachments((prev) =>
          prev.map((a) =>
            a.id === id ? { ...a, progress: 100, status: 'error', error: 'Failed to read file.' } : a
          )
        );
      };
      reader.readAsDataURL(file);
    }
  };

  const removeAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
    setAttachmentNotice(null);
  };

  const clearAttachments = () => {
    setAttachments([]);
    setAttachmentNotice(null);
  };

  const openCamera = async () => {
    setMenuOpen(false);
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      cameraFallbackInputRef.current?.click();
      return;
    }
    setCameraOpen(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch {
      setCameraError('Camera access was denied or unavailable. You can upload an image instead.');
    }
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `camera_capture_${Date.now()}.jpg`, { type: 'image/jpeg' });
        processFiles([file]);
        stopCamera();
        notify('Photo attached to your message.', 'info');
      },
      'image/jpeg',
      0.88
    );
  };

  const readyAttachments = attachments.filter((a) => a.status === 'ready');
  const hasUploading = attachments.some((a) => a.status === 'uploading');

  const sendMessage = async (textOverride?: string) => {
    const defaultPrompt =
      readyAttachments.length > 0
        ? `Please analyze the attached ${readyAttachments.length === 1 ? 'document' : 'documents'} and summarize key administrative details and any missing information.`
        : '';
    const content = (textOverride ?? input).trim() || defaultPrompt;
    if (!content || loading || hasUploading) return;

    const sentAttachments = readyAttachments.map((a) => ({
      id: a.id,
      name: a.name,
      mimeType: a.mimeType,
      sizeBytes: a.sizeBytes,
      kind: a.kind,
      previewUrl: a.kind === 'image' || a.kind === 'pdf' ? a.previewUrl : undefined,
      textContent: a.kind === 'text' ? a.textContent : undefined,
    }));

    const userMsg: AgentMessage = {
      id: generateId('MSG'),
      role: 'user',
      content,
      timestamp: new Date().toISOString(),
      attachments: sentAttachments.length > 0 ? sentAttachments : undefined,
    };

    const payloadAttachments = readyAttachments.map((a) => ({
      name: a.name,
      mimeType: a.mimeType,
      sizeBytes: a.sizeBytes,
      base64Data: a.base64Data,
      textContent: a.textContent,
    }));

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setAttachments([]);
    setAttachmentNotice(null);
    setMenuOpen(false);
    setLoading(true);

    try {
      const payload = {
        messages: nextHistory
          .filter((m) => !m.isError)
          .slice(-14)
          .map((m) => ({ role: m.role, content: m.content })),
        attachments: payloadAttachments.length > 0 ? payloadAttachments : undefined,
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

      const res = await fetch('/api/agent/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Unable to reach MediAdmin Assistant.');
      }

      const actionsApplied =
        Array.isArray(data.pendingActions) && data.pendingActions.length > 0
          ? await applyAgentActions(data.pendingActions)
          : [];

      const assistantMsg: AgentMessage = {
        id: generateId('MSG'),
        role: 'assistant',
        content: String(data.reply || 'Done.'),
        timestamp: new Date().toISOString(),
        toolsCalled: Array.isArray(data.toolsCalled) ? data.toolsCalled : [],
        actionsApplied,
        pendingApprovalCreated: (data.pendingActions || []).some(
          (a: { type?: string }) => a.type === 'createApprovalRequest'
        ),
      };

      setMessages((prev) => [...prev, assistantMsg]);
      emitEnvEvent({ type: 'assistant-response' });
      await logAIConversationSummary(
        payloadAttachments.length > 0
          ? `[${payloadAttachments.length} attachment(s)] ${content.slice(0, 110)}`
          : content.slice(0, 140),
        nextHistory.length + 1,
        assistantMsg.toolsCalled || []
      );
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: generateId('MSG'),
          role: 'assistant',
          content: err instanceof Error ? err.message : 'MediAdmin Assistant encountered an error.',
          timestamp: new Date().toISOString(),
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const clearConversation = () => {
    setMessages([INITIAL_MESSAGE]);
    clearAttachments();
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer?.files?.length) {
      processFiles(e.dataTransfer.files);
    }
  };

  // Safe lightweight bold formatting without dangerouslySetInnerHTML
  const renderFormatted = (text: string) => {
    const lines = text.split('\n');
    return lines.map((line, li) => {
      const parts = line.split(/(\*\*[^*]+\*\*)/g);
      return (
        <p key={li} className={li > 0 ? 'mt-1' : ''}>
          {parts.map((part, pi) =>
            part.startsWith('**') && part.endsWith('**') ? (
              <strong key={pi} className="font-semibold">
                {part.slice(2, -2)}
              </strong>
            ) : (
              <React.Fragment key={pi}>{part}</React.Fragment>
            )
          )}
        </p>
      );
    });
  };

  // Closed floating trigger — sleek circular Team OmniX AI Intelligence Core orb launcher
  if (!open) {
    const hideLauncher = launcherDock.modalOpen || voicePanelOpen || launcherDock.constrained;
    const launcherHiddenSoft = !launcherDock.modalOpen && !voicePanelOpen && launcherDock.constrained;
    return (
      <motion.div
        initial={false}
        animate={{
          y: -launcherDock.liftPx,
          opacity: hideLauncher ? (launcherHiddenSoft ? 0.25 : 0) : 1,
          scale: launcherDock.modalOpen || voicePanelOpen ? 0.92 : launcherHiddenSoft ? 0.9 : 1,
        }}
        transition={{ type: 'spring', stiffness: 360, damping: 32, mass: 0.8 }}
        aria-hidden={launcherDock.modalOpen || voicePanelOpen}
        className={`${DOCK_CLASSES.chatLauncher} ${FLOATING_Z.floatingWidget} pointer-events-none no-print group`}
      >
        <span
          role="tooltip"
          className="pointer-events-none absolute bottom-full right-0 mb-2.5 px-2.5 py-1 rounded-lg glass-dark text-[11px] font-medium text-[#F4F9FF] whitespace-nowrap opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:translate-y-0 transition-all duration-200 border border-[#00D9FF]/35"
        >
          MediAdmin Assistant
        </span>
        <motion.button
          type="button"
          tabIndex={hideLauncher ? -1 : 0}
          whileHover={hideLauncher ? undefined : { scale: 1.06, y: -1 }}
          whileTap={hideLauncher ? undefined : { scale: 0.94 }}
          onClick={() => {
            window.dispatchEvent(new CustomEvent('mediadmin:assistant-open', { detail: 'chat' }));
            setOpen(true);
            setMinimized(false);
          }}
          aria-label="Open MediAdmin Assistant"
          className={`relative flex items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF] cursor-pointer scale-[0.86] sm:scale-100 origin-bottom-right ${
            hideLauncher ? 'pointer-events-none' : 'pointer-events-auto'
          }`}
        >
          <AICoreOrb state={loading ? 'thinking' : 'idle'} size="sm">
            <div className="w-8 h-8 rounded-full overflow-hidden bg-white ring-1 ring-[#8BEAFF]/70 shadow-sm shrink-0">
              <img
                src={ASSETS.avatarAI}
                alt="MediAdmin Assistant"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </AICoreOrb>
        </motion.button>
      </motion.div>
    );
  }

  // Minimized compact bar
  if (minimized) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.96 }}
        animate={{
          opacity: launcherDock.modalOpen ? 0 : 1,
          y: launcherDock.modalOpen ? 12 : -launcherDock.liftPx,
          scale: launcherDock.modalOpen ? 0.94 : 1,
        }}
        aria-hidden={launcherDock.modalOpen}
        className={`${DOCK_CLASSES.chatLauncher} ${FLOATING_Z.floatingWidget} flex items-center gap-3 rounded-xl glass-dark text-white px-3.5 py-2.5 no-print ${
          launcherDock.modalOpen ? 'pointer-events-none' : 'pointer-events-auto'
        }`}
      >
        <button
          type="button"
          onClick={() => setMinimized(false)}
          className="flex items-center gap-2.5 text-left cursor-pointer"
        >
          <div className="w-6 h-6 rounded-full overflow-hidden bg-white ring-1 ring-cyan-300/60 shrink-0">
            <img
              src={ASSETS.avatarAI}
              alt="MediAdmin Assistant"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <span className="text-[13px] font-medium whitespace-nowrap">MediAdmin Assistant</span>
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Close assistant"
          className="text-slate-300 hover:text-cyan-200 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </motion.div>
    );
  }

  const promptSuggestions = readyAttachments.length > 0 ? ATTACHMENT_PROMPTS : SUGGESTED_PROMPTS;

  return (
    <>
      <motion.section
        initial={{ opacity: 0, y: 18, scale: 0.97 }}
        animate={{
          opacity: panelDock.modalOpen ? 0 : 1,
          y: panelDock.modalOpen ? 16 : -panelDock.liftPx,
          scale: panelDock.modalOpen ? 0.96 : 1,
        }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        style={{ maxHeight: `${panelDock.panelMaxHeightPx}px` }}
        aria-label="MediAdmin Assistant chat"
        aria-hidden={panelDock.modalOpen}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`${DOCK_CLASSES.expandedPanel} ${FLOATING_Z.floatingPanel} w-[calc(100vw-1.5rem-env(safe-area-inset-left,0px)-env(safe-area-inset-right,0px))] sm:w-[412px] h-[590px] bg-white/92 backdrop-blur-xl rounded-2xl border border-white/85 shadow-[0_24px_64px_-12px_rgba(4,11,26,0.34),0_0_0_1px_rgba(56,189,248,0.25)] flex flex-col overflow-hidden no-print ${
          panelDock.modalOpen ? 'pointer-events-none' : 'pointer-events-auto'
        }`}
      >
        {/* Drag-and-drop overlay */}
        {isDragging && (
          <div className="absolute inset-0 z-30 bg-[#071530]/85 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center text-white border-2 border-dashed border-cyan-300 rounded-2xl pointer-events-none">
            <Upload className="w-8 h-8 text-cyan-300 mb-2.5 animate-bounce" />
            <div className="font-display text-sm font-semibold">Drop files to attach</div>
            <div className="text-xs text-slate-200 mt-1">
              PNG, JPG, WEBP, PDF, TXT, or CSV (max 6 MB each)
            </div>
          </div>
        )}

        {/* Header */}
        <div className="relative glass-dark border-x-0 border-t-0 border-b border-cyan-400/20 text-white px-4 py-3 flex items-center justify-between gap-3 shrink-0 overflow-hidden">
          <div className="absolute inset-0 bg-sidebar-grid opacity-55 pointer-events-none" aria-hidden="true" />
          <div className="relative flex items-center gap-2.5 min-w-0">
            <div className="relative w-8 h-8 rounded-full overflow-hidden bg-white ring-2 ring-cyan-300/60 shrink-0 shadow-[0_0_14px_rgba(34,211,238,0.4)]">
              <img
                src={ASSETS.avatarAI}
                alt="MediAdmin Assistant"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0 leading-tight">
              <div className="font-display text-sm font-semibold truncate">MediAdmin Assistant</div>
              <div className="flex items-center gap-1.5 text-[11px] text-cyan-200/90 truncate">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-300 shrink-0 animate-glow-breathe" aria-hidden="true" />
                <span className="truncate">{activeRole} · Gemini Tools</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={clearConversation}
              title="Clear conversation"
              aria-label="Clear conversation"
              className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setMinimized(true)}
              title="Minimize"
              aria-label="Minimize assistant"
              className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                stopCamera();
                setOpen(false);
              }}
              title="Close"
              aria-label="Close assistant"
              className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Messages area */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-gradient-to-b from-[#F4F8FF]/90 via-white/70 to-[#F1F0FF]/75">
          {messages.map((m) => (
            <motion.div
              key={m.id}
              initial={{ opacity: 0, y: 8, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              {/* Attached files rendered cleanly on user message */}
              {m.attachments && m.attachments.length > 0 && (
                <div className={`mb-1.5 flex flex-wrap gap-1.5 max-w-[88%] ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  {m.attachments.map((att) =>
                    att.kind === 'image' && att.previewUrl ? (
                      <button
                        key={att.id}
                        type="button"
                        onClick={() =>
                          setPreviewItem({
                            name: att.name,
                            kind: 'image',
                            url: att.previewUrl,
                            sizeBytes: att.sizeBytes,
                          })
                        }
                        className="w-16 h-16 rounded-lg overflow-hidden border border-white/90 bg-white shadow-sm hover:opacity-90 cursor-pointer ring-1 ring-slate-200/70"
                        title={`Preview ${att.name}`}
                      >
                        <img
                          src={att.previewUrl}
                          alt={att.name}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ) : (
                      <button
                        key={att.id}
                        type="button"
                        onClick={() =>
                          setPreviewItem({
                            name: att.name,
                            kind: att.kind,
                            url: att.previewUrl,
                            text: att.textContent,
                            sizeBytes: att.sizeBytes,
                          })
                        }
                        className="flex items-center gap-2 rounded-lg border border-sky-200/80 bg-white/90 backdrop-blur-sm px-2.5 py-1.5 text-left hover:border-[#2563EB] cursor-pointer max-w-[230px] shadow-sm"
                      >
                        <FileText
                          className={`w-4 h-4 shrink-0 ${
                            att.kind === 'pdf' ? 'text-rose-600' : 'text-[#0891B2]'
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-[#0B1F3A] truncate">{att.name}</div>
                          <div className="text-[10px] text-slate-400 font-mono tabular-nums">
                            {formatFileSize(att.sizeBytes)}
                          </div>
                        </div>
                      </button>
                    )
                  )}
                </div>
              )}

              <div
                className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-gradient-to-br from-[#1D4ED8] to-[#2563EB] text-white shadow-[0_8px_20px_-6px_rgba(29,78,216,0.45)]'
                    : m.isError
                    ? 'bg-rose-50/95 border border-rose-200 text-rose-800'
                    : 'bg-white/92 backdrop-blur-sm border border-white/90 text-[#0B1F3A] shadow-[0_4px_14px_-4px_rgba(15,38,92,0.08),0_0_0_1px_rgba(148,163,184,0.18)]'
                }`}
              >
                {renderFormatted(m.content)}

                {m.actionsApplied && m.actionsApplied.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-slate-100 text-[11px] text-emerald-700 space-y-0.5">
                    {m.actionsApplied.map((act, idx) => (
                      <div key={idx}>Applied: {act}</div>
                    ))}
                  </div>
                )}

                {m.toolsCalled && m.toolsCalled.length > 0 && (
                  <div className="mt-1.5 font-mono text-[10px] text-slate-400">
                    Tools: {m.toolsCalled.join(', ')}
                  </div>
                )}
              </div>
            </motion.div>
          ))}

          {loading && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-start"
            >
              <div className="bg-white/92 backdrop-blur-sm border border-sky-200/70 rounded-2xl px-3.5 py-2.5 shadow-[0_4px_14px_-4px_rgba(15,38,92,0.08)] flex items-center gap-2.5">
                <div className="flex items-center gap-1" aria-hidden="true">
                  <span className="w-2 h-2 rounded-full bg-[#1D4ED8] animate-typing-dot" />
                  <span
                    className="w-2 h-2 rounded-full bg-[#06B6D4] animate-typing-dot"
                    style={{ animationDelay: '0.15s' }}
                  />
                  <span
                    className="w-2 h-2 rounded-full bg-[#818CF8] animate-typing-dot"
                    style={{ animationDelay: '0.3s' }}
                  />
                </div>
                <span className="text-xs text-slate-500">Analyzing request…</span>
              </div>
            </motion.div>
          )}
          <div ref={endRef} />
        </div>

        {/* Inline Suggested Prompts */}
        {(messages.length <= 2 || readyAttachments.length > 0) && (
          <div className="px-3.5 py-2 border-t border-slate-200/60 bg-white/80 backdrop-blur-sm flex gap-1.5 overflow-x-auto shrink-0">
            {promptSuggestions.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => sendMessage(prompt)}
                className="text-[11px] font-medium text-[#1D4ED8] bg-gradient-to-r from-blue-50/90 to-cyan-50/70 border border-sky-200/60 hover:border-[#2563EB]/60 hover:from-blue-100/80 hover:to-cyan-100/70 rounded-lg px-2.5 py-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-all"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}

        {/* Composer Container with Attachment Previews Above Input */}
        <div className="border-t border-slate-200/70 bg-white/90 backdrop-blur-md px-3 pt-2.5 pb-2.5 shrink-0">
          {attachmentNotice && (
            <div className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-[11px] text-amber-800">
              <span className="flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {attachmentNotice}
              </span>
              <button
                type="button"
                onClick={() => setAttachmentNotice(null)}
                aria-label="Dismiss notice"
                className="cursor-pointer hover:text-amber-950"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          {/* Staged Attachment Previews */}
          {attachments.length > 0 && (
            <div className="mb-2.5">
              <div className="flex items-center justify-between mb-1.5 px-0.5">
                <span className="text-[11px] font-medium text-slate-500">
                  {attachments.length} file{attachments.length > 1 ? 's' : ''} attached
                  {readyAttachments.length > 0 && ' · ready to analyze'}
                </span>
                <button
                  type="button"
                  onClick={clearAttachments}
                  className="text-[11px] font-medium text-rose-600 hover:underline cursor-pointer"
                >
                  Clear all
                </button>
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className={`relative rounded-xl border shrink-0 transition-colors ${
                      att.status === 'error'
                        ? 'border-rose-300 bg-rose-50/70'
                        : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    {att.kind === 'image' && att.previewUrl ? (
                      <div className="w-[72px] h-[72px] relative rounded-xl overflow-hidden group">
                        <img
                          src={att.previewUrl}
                          alt={att.name}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewItem({
                              name: att.name,
                              kind: 'image',
                              url: att.previewUrl,
                              sizeBytes: att.sizeBytes,
                            })
                          }
                          aria-label={`Preview ${att.name}`}
                          className="absolute inset-0 bg-[#0B1F3A]/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="w-[186px] px-2.5 py-2 pr-6 flex items-start gap-2">
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                            att.status === 'error'
                              ? 'bg-rose-100 text-rose-700'
                              : att.kind === 'pdf'
                              ? 'bg-rose-50 text-rose-600 border border-rose-100'
                              : 'bg-sky-50 text-[#0891B2] border border-sky-100'
                          }`}
                        >
                          {att.status === 'error' ? (
                            <AlertCircle className="w-4 h-4" />
                          ) : (
                            <FileText className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[11px] font-medium text-[#0B1F3A] truncate">
                            {att.name}
                          </div>
                          <div className="text-[10px] font-mono text-slate-500 tabular-nums flex items-center gap-1">
                            <span>{formatFileSize(att.sizeBytes)}</span>
                            {att.status === 'ready' && (
                              <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                            )}
                          </div>
                          {att.status === 'error' && att.error && (
                            <div className="text-[10px] text-rose-700 leading-tight mt-0.5 line-clamp-2">
                              {att.error}
                            </div>
                          )}
                          {att.status === 'ready' && att.kind === 'pdf' && att.previewUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewItem({
                                  name: att.name,
                                  kind: 'pdf',
                                  url: att.previewUrl,
                                  sizeBytes: att.sizeBytes,
                                })
                              }
                              className="text-[10px] font-medium text-[#1D4ED8] hover:underline mt-0.5 cursor-pointer"
                            >
                              Preview PDF
                            </button>
                          )}
                          {att.status === 'ready' && att.kind === 'text' && att.textContent !== undefined && (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewItem({
                                  name: att.name,
                                  kind: 'text',
                                  text: att.textContent,
                                  sizeBytes: att.sizeBytes,
                                })
                              }
                              className="text-[10px] font-medium text-[#0891B2] hover:underline mt-0.5 cursor-pointer"
                            >
                              Preview Text
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Upload progress bar */}
                    {att.status === 'uploading' && (
                      <div className="absolute bottom-0 left-0 right-0 h-1 bg-slate-200 rounded-b-xl overflow-hidden">
                        <div
                          className="h-full bg-[#1D4ED8] transition-all duration-150"
                          style={{ width: `${att.progress}%` }}
                        />
                      </div>
                    )}

                    {/* Remove button */}
                    <button
                      type="button"
                      onClick={() => removeAttachment(att.id)}
                      aria-label={`Remove ${att.name}`}
                      className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#0B1F3A] text-white border border-white flex items-center justify-center shadow hover:bg-rose-600 transition-colors cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Hidden File Inputs */}
          <input
            ref={imageInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) processFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <input
            ref={pdfInputRef}
            type="file"
            accept="application/pdf,.pdf"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) processFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <input
            ref={browseInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,application/pdf,text/plain,text/csv,.png,.jpg,.jpeg,.webp,.pdf,.txt,.csv"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) processFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <input
            ref={cameraFallbackInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              if (e.target.files) processFiles(e.target.files);
              e.target.value = '';
            }}
          />

          {/* ChatGPT-style Composer Row: [ + ] [ Input ] [ Send ] */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="flex items-center gap-2"
          >
            <div ref={menuContainerRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                aria-label="Attach files"
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                className={`w-9 h-9 rounded-full border flex items-center justify-center transition-all duration-150 cursor-pointer ${
                  menuOpen
                    ? 'bg-[#0B1F3A] border-[#0B1F3A] text-white rotate-45'
                    : 'bg-slate-50 border-slate-300 text-[#0B1F3A] hover:bg-slate-100 hover:border-[#2563EB]'
                }`}
              >
                <Plus className="w-4 h-4" />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  aria-label="Attachment options"
                  className="absolute bottom-12 left-0 w-56 rounded-xl border border-sky-200/75 bg-white/95 backdrop-blur-xl shadow-[0_18px_40px_rgba(7,21,48,0.2)] py-1.5 z-50 animate-slide-up"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      imageInputRef.current?.click();
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left text-[13px] text-[#0B1F3A] hover:bg-slate-50 cursor-pointer"
                  >
                    <ImageIcon className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                    <div>
                      <div className="font-medium leading-tight">Upload Image</div>
                      <div className="text-[11px] text-slate-400">PNG, JPG, JPEG, WEBP</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      pdfInputRef.current?.click();
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left text-[13px] text-[#0B1F3A] hover:bg-slate-50 cursor-pointer"
                  >
                    <FileText className="w-4 h-4 text-rose-600 shrink-0" />
                    <div>
                      <div className="font-medium leading-tight">Upload PDF</div>
                      <div className="text-[11px] text-slate-400">Insurance, intake, bills</div>
                    </div>
                  </button>

                  {cameraSupported && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={openCamera}
                      className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left text-[13px] text-[#0B1F3A] hover:bg-slate-50 cursor-pointer"
                    >
                      <Camera className="w-4 h-4 text-[#0891B2] shrink-0" />
                      <div>
                        <div className="font-medium leading-tight">Take Photo</div>
                        <div className="text-[11px] text-slate-400">Capture via camera</div>
                      </div>
                    </button>
                  )}

                  <div className="my-1 border-t border-slate-100" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      browseInputRef.current?.click();
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left text-[13px] text-[#0B1F3A] hover:bg-slate-50 cursor-pointer"
                  >
                    <FolderOpen className="w-4 h-4 text-slate-600 shrink-0" />
                    <div>
                      <div className="font-medium leading-tight">Browse Files</div>
                      <div className="text-[11px] text-slate-400">Images, PDF, TXT, CSV</div>
                    </div>
                  </button>
                </div>
              )}
            </div>

            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                readyAttachments.length > 0
                  ? 'Ask a question about your attached file...'
                  : 'Type your administrative request here...'
              }
              className="flex-1 min-w-0 rounded-full border border-slate-200 bg-slate-50/80 px-3.5 py-2 text-[13px] text-[#08172E] placeholder:text-slate-400 focus:bg-white focus:border-[#1769FF] focus:outline-none"
            />

            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setMinimized(false);
                window.dispatchEvent(new CustomEvent('mediadmin:assistant-open', { detail: 'voice-start' }));
              }}
              aria-label="Switch to voice assistant"
              title="Switch to Voice Assistant"
              className="w-9 h-9 rounded-full border border-sky-200/80 bg-white text-[#1769FF] hover:bg-[#08172E] hover:text-[#00D9FF] hover:border-[#00D9FF]/60 flex items-center justify-center shrink-0 cursor-pointer transition-all"
            >
              <Mic className="w-4 h-4" />
            </button>

            <button
              type="submit"
              disabled={(!input.trim() && readyAttachments.length === 0) || loading || hasUploading}
              aria-label="Send message"
              className="w-9 h-9 rounded-full bg-gradient-to-br from-[#1769FF] to-[#00D9FF] text-white flex items-center justify-center shadow-[0_6px_16px_-4px_rgba(23,105,255,0.55)] hover:brightness-110 disabled:opacity-45 shrink-0 cursor-pointer transition-all"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>

          <p className="mt-1.5 text-[10px] text-center text-slate-400">
            Attachments are analyzed in memory only · Human confirmation required for record changes.
          </p>
        </div>
      </motion.section>

      {/* Live Camera Capture Modal */}
      {cameraOpen && (
        <div
          className={`fixed inset-0 ${FLOATING_Z.modalOverlay} flex items-center justify-center bg-[#061326]/65 backdrop-blur-[2px] p-4`}
          role="dialog"
          aria-modal="true"
          data-assistant-dialog="true"
          aria-label="Take photo"
          onClick={stopCamera}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <span className="font-display text-sm font-semibold text-[#0B1F3A]">Take Photo</span>
              <button
                type="button"
                onClick={stopCamera}
                aria-label="Close camera"
                className="p-1 text-slate-500 hover:text-[#0B1F3A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-[#061326] aspect-[4/3] flex items-center justify-center">
              {cameraError ? (
                <div className="p-6 text-center text-xs text-slate-200 space-y-3">
                  <p>{cameraError}</p>
                  <button
                    type="button"
                    onClick={() => {
                      stopCamera();
                      imageInputRef.current?.click();
                    }}
                    className="rounded-lg bg-[#1D4ED8] px-3.5 py-2 text-xs font-medium text-white cursor-pointer"
                  >
                    Choose Image Instead
                  </button>
                </div>
              ) : (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
              )}
            </div>
            {!cameraError && (
              <div className="p-3.5 flex items-center justify-end gap-2 bg-white border-t border-slate-200">
                <button
                  type="button"
                  onClick={stopCamera}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={capturePhoto}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E40AF] cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Capture & Attach</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Attachment Preview Modal (Image / PDF) */}
      {previewItem && (
        <div
          className={`fixed inset-0 ${FLOATING_Z.modalOverlay} flex items-center justify-center bg-[#061326]/65 backdrop-blur-[2px] p-4`}
          role="dialog"
          aria-modal="true"
          data-assistant-dialog="true"
          aria-label={`Preview ${previewItem.name}`}
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="w-full max-w-3xl max-h-[88vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="font-display text-sm font-semibold text-[#0B1F3A] truncate">
                  {previewItem.name}
                </div>
                {previewItem.sizeBytes !== undefined && (
                  <div className="text-[11px] font-mono text-slate-500">
                    {formatFileSize(previewItem.sizeBytes)} · Ephemeral preview
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                aria-label="Close preview"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[#0B1F3A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-auto bg-slate-100 flex items-center justify-center p-4 min-h-[300px]">
              {previewItem.kind === 'image' && previewItem.url ? (
                <img
                  src={previewItem.url}
                  alt={previewItem.name}
                  className="max-w-full max-h-[70vh] object-contain rounded-lg shadow"
                />
              ) : previewItem.kind === 'pdf' && pdfBlobUrl ? (
                <iframe
                  title={previewItem.name}
                  src={pdfBlobUrl}
                  className="w-full h-[68vh] rounded-lg border border-slate-200 bg-white"
                />
              ) : previewItem.kind === 'text' && previewItem.text !== undefined ? (
                <pre className="w-full max-h-[68vh] overflow-auto rounded-lg border border-slate-200 bg-white p-4 font-mono text-xs text-[#0B1F3A] whitespace-pre-wrap break-words self-start">
                  {previewItem.text || '(Empty file)'}
                </pre>
              ) : (
                <div className="text-xs text-slate-600 p-6 text-center">
                  Inline preview is unavailable for this file type. Send your message to let MediAdmin Assistant inspect it.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
