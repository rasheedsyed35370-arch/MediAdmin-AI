import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);

const app = express();
app.use(express.json({ limit: '25mb' }));

const MAX_ATTACHMENT_MB = Math.max(1, Number(process.env.MAX_ATTACHMENT_MB || 6));
const MAX_ATTACHMENT_BYTES = MAX_ATTACHMENT_MB * 1024 * 1024;
const ALLOWED_ATTACHMENT_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'application/pdf',
  'text/plain',
  'text/csv',
]);

// Shared server-side Gemini client with required telemetry User-Agent header
const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
};

// Dedicated module-scope audio client (v1beta required for gemini-3.5-transcribe & gemini-3.8-flash-lite-tts)
let cachedAudioAiKey: string | undefined;
let cachedAudioAi: GoogleGenAI | null = null;
const getAudioGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  if (!cachedAudioAi || cachedAudioAiKey !== apiKey) {
    cachedAudioAiKey = apiKey;
    cachedAudioAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAudioAi;
};

const MAX_AUDIO_BYTES = 10 * 1024 * 1024;
const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/wav',
  'audio/wave',
  'audio/x-wav',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/mpeg',
  'audio/mp3',
  'audio/aac',
]);

const VOICE_LANG_MAP: Record<string, { name: string; bcp47: string }> = {
  te: { name: 'Telugu (తెలుగు)', bcp47: 'te-IN' },
  hi: { name: 'Hindi (हिन्दी)', bcp47: 'hi-IN' },
  en: { name: 'English', bcp47: 'en-IN' },
  ta: { name: 'Tamil (தமிழ்)', bcp47: 'ta-IN' },
  kn: { name: 'Kannada (ಕನ್ನಡ)', bcp47: 'kn-IN' },
  ml: { name: 'Malayalam (മലയാളം)', bcp47: 'ml-IN' },
  ur: { name: 'Urdu (اردو)', bcp47: 'ur-PK' },
  bn: { name: 'Bengali (বাংলা)', bcp47: 'bn-IN' },
  mr: { name: 'Marathi (मराठी)', bcp47: 'mr-IN' },
};

const STANDARD_SLOTS = [
  '08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
  '13:00', '13:30', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30',
];

function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/\*\*/g, '')
    .replace(/[*_`#]+/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s*\n+\s*/g, '. ')
    .replace(/\.\s*\./g, '.')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function normalizeAudioMime(rawMime: string): string {
  const base = rawMime.split(';')[0].trim().toLowerCase();
  if (base === 'audio/wave' || base === 'audio/x-wav') return 'audio/wav';
  if (base === 'audio/x-m4a' || base === 'audio/m4a') return 'audio/mp4';
  if (base === 'audio/mp3') return 'audio/mpeg';
  return base;
}

const VOICE_TOOL_ACCESS: Record<string, string[]> = {
  Administrator: [
    'checkAvailableSlots', 'getDoctors', 'getPatient', 'registerPatient',
    'createAppointment', 'rescheduleAppointment', 'cancelAppointment', 'getAppointments',
    'searchInsuranceRecords', 'getPendingBills', 'getPendingTasks',
    'navigateApp', 'setVoicePreference', 'requestStaffHelp', 'createApprovalRequest',
  ],
  Receptionist: [
    'checkAvailableSlots', 'getDoctors', 'getPatient', 'registerPatient',
    'createAppointment', 'rescheduleAppointment', 'cancelAppointment', 'getAppointments',
    'getPendingTasks', 'navigateApp', 'setVoicePreference', 'requestStaffHelp', 'createApprovalRequest',
  ],
  Doctor: [
    'checkAvailableSlots', 'getDoctors', 'getPatient', 'getAppointments',
    'getPendingTasks', 'navigateApp', 'setVoicePreference', 'requestStaffHelp', 'createApprovalRequest',
  ],
  'Billing Staff': [
    'getDoctors', 'getPatient', 'getPendingBills', 'getPendingTasks',
    'navigateApp', 'setVoicePreference', 'requestStaffHelp', 'createApprovalRequest',
  ],
  'Insurance Staff': [
    'getDoctors', 'getPatient', 'searchInsuranceRecords', 'getPendingTasks',
    'navigateApp', 'setVoicePreference', 'requestStaffHelp', 'createApprovalRequest',
  ],
};

const VOICE_TOOLS = [
  {
    type: 'function' as const,
    name: 'checkAvailableSlots',
    description: 'Check actual available appointment time slots for a department or doctor on a given date (YYYY-MM-DD, "today", or "tomorrow"). ALWAYS call this before offering or booking a time slot.',
    parameters: {
      type: 'object',
      properties: {
        date: { type: 'string', description: 'YYYY-MM-DD, "today", or "tomorrow".' },
        department: { type: 'string', description: 'Department or specialty (e.g. Internal Medicine, General Physician, Cardiology, Pediatrics, Orthopedics).' },
        doctorName: { type: 'string', description: 'Optional doctor name.' },
      },
      required: ['date'],
    },
  },
  {
    type: 'function' as const,
    name: 'getDoctors',
    description: 'List hospital doctors and their departments, specialties, and availability.',
    parameters: {
      type: 'object',
      properties: {
        department: { type: 'string' },
        query: { type: 'string' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'getPatient',
    description: 'Look up a patient by Patient ID (e.g. P1001), name, or phone number.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string' },
      },
      required: ['query'],
    },
  },
  {
    type: 'function' as const,
    name: 'registerPatient',
    description: 'Register a new patient ONLY AFTER asking for details one question at a time, repeating key details aloud, and receiving clear confirmation from the user.',
    parameters: {
      type: 'object',
      properties: {
        fullName: { type: 'string' },
        dateOfBirth: { type: 'string', description: 'YYYY-MM-DD date of birth.' },
        gender: { type: 'string', description: 'Female, Male, Non-Binary, or Prefer Not to Say.' },
        phone: { type: 'string' },
        email: { type: 'string' },
        address: { type: 'string' },
        emergencyContact: { type: 'string' },
        confirmedByUser: { type: 'boolean', description: 'Must be true only after the user verbally confirmed the details.' },
      },
      required: ['fullName', 'confirmedByUser'],
    },
  },
  {
    type: 'function' as const,
    name: 'createAppointment',
    description: 'Book an appointment ONLY AFTER checking real availability with checkAvailableSlots AND receiving explicit confirmation from the user (e.g., Yes / అవును / हाँ).',
    parameters: {
      type: 'object',
      properties: {
        patientId: { type: 'string', description: 'Existing Patient ID (e.g. P1001).' },
        patientName: { type: 'string', description: 'Patient name if ID is not yet known.' },
        department: { type: 'string' },
        doctorName: { type: 'string' },
        date: { type: 'string', description: 'YYYY-MM-DD, "today", or "tomorrow".' },
        time: { type: 'string', description: 'HH:MM 24-hour slot returned by checkAvailableSlots.' },
        type: { type: 'string' },
        reason: { type: 'string' },
        confirmedByUser: { type: 'boolean', description: 'Must be true only after user explicitly confirmed booking.' },
      },
      required: ['date', 'time', 'confirmedByUser'],
    },
  },
  {
    type: 'function' as const,
    name: 'rescheduleAppointment',
    description: 'Reschedule an existing appointment after checking availability and getting user confirmation.',
    parameters: {
      type: 'object',
      properties: {
        appointmentId: { type: 'string' },
        patientId: { type: 'string' },
        patientName: { type: 'string' },
        newDate: { type: 'string' },
        newTime: { type: 'string' },
        confirmedByUser: { type: 'boolean' },
      },
      required: ['newDate', 'confirmedByUser'],
    },
  },
  {
    type: 'function' as const,
    name: 'cancelAppointment',
    description: 'Cancel an appointment or queue an approval request after explicit user confirmation.',
    parameters: {
      type: 'object',
      properties: {
        appointmentId: { type: 'string' },
        patientName: { type: 'string' },
        reason: { type: 'string' },
        confirmedByUser: { type: 'boolean' },
      },
      required: ['confirmedByUser'],
    },
  },
  {
    type: 'function' as const,
    name: 'getAppointments',
    description: 'Look up appointments filtered by date ("today", "tomorrow", YYYY-MM-DD), patientName, patientId, doctorName, or status.',
    parameters: {
      type: 'object',
      properties: {
        date: { type: 'string' },
        patientId: { type: 'string' },
        patientName: { type: 'string' },
        doctorName: { type: 'string' },
        status: { type: 'string' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'searchInsuranceRecords',
    description: 'Look up insurance verification records by status, provider, or patient name/ID.',
    parameters: {
      type: 'object',
      properties: {
        status: { type: 'string' },
        provider: { type: 'string' },
        patientId: { type: 'string' },
        patientName: { type: 'string' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'getPendingBills',
    description: 'Look up unpaid or pending billing invoices, optionally filtered by patient ID or name.',
    parameters: {
      type: 'object',
      properties: {
        patientId: { type: 'string' },
        patientName: { type: 'string' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'getPendingTasks',
    description: 'Summarize pending administrative tasks (appointments, insurance, bills, documents, approvals).',
    parameters: { type: 'object', properties: {} },
  },
  {
    type: 'function' as const,
    name: 'navigateApp',
    description: 'Navigate the user to a section of MediAdmin AI when they ask to open a page, go back, or return home.',
    parameters: {
      type: 'object',
      properties: {
        target: {
          type: 'string',
          description: 'One of: overview, home, back, patients, appointments, agent, insurance, billing, documents, workflows, notifications, analytics, staff, audit, settings',
        },
      },
      required: ['target'],
    },
  },
  {
    type: 'function' as const,
    name: 'setVoicePreference',
    description: 'Switch the voice assistant language or speaking speed when the user asks (e.g., "Speak in Telugu", "Speak slowly", "Normal speed").',
    parameters: {
      type: 'object',
      properties: {
        language: { type: 'string', description: 'Optional code: te, hi, en, ta, kn, ml, ur, bn, mr.' },
        slowMode: { type: 'boolean', description: 'True to speak slowly, false for normal speed.' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'requestStaffHelp',
    description: 'Escalate to hospital front-desk staff when the user asks to speak to a human or needs extra help.',
    parameters: {
      type: 'object',
      properties: {
        reason: { type: 'string' },
        patientName: { type: 'string' },
      },
      required: ['reason'],
    },
  },
  {
    type: 'function' as const,
    name: 'createApprovalRequest',
    description: 'Create a human-in-the-loop approval request for sensitive or restricted administrative operations.',
    parameters: {
      type: 'object',
      properties: {
        requestedAction: { type: 'string' },
        module: { type: 'string' },
        entityId: { type: 'string' },
        reason: { type: 'string' },
        aiExplanation: { type: 'string' },
      },
      required: ['requestedAction', 'module', 'reason', 'aiExplanation'],
    },
  },
];

const voiceInteractSchema = z.object({
  audioBase64: z.string().max(15000000).optional(),
  audioMimeType: z.string().max(100).optional(),
  transcript: z.string().max(2500).optional(),
  language: z.enum(['auto', 'en', 'te', 'hi', 'ta', 'kn', 'ml', 'ur', 'bn', 'mr']).default('auto'),
  slowMode: z.boolean().optional(),
  speakReply: z.boolean().optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().min(1).max(2000),
      })
    )
    .max(20)
    .optional(),
  user: z.object({
    name: z.string().max(120),
    role: z.enum(['Administrator', 'Receptionist', 'Doctor', 'Billing Staff', 'Insurance Staff']),
  }),
  settings: z
    .object({
      facilityName: z.string().max(140).optional(),
      approvalBillThreshold: z.number().min(0).max(1000000).optional(),
      requireApprovalForConflicts: z.boolean().optional(),
      requireApprovalForCancellations: z.boolean().optional(),
    })
    .optional(),
  context: z.object({
    today: z.string().max(20),
    patients: z.array(z.any()).max(200),
    appointments: z.array(z.any()).max(300),
    doctors: z.array(z.any()).max(100),
    insuranceRecords: z.array(z.any()).max(200),
    bills: z.array(z.any()).max(200),
    documents: z.array(z.any()).max(200),
    approvalRequests: z.array(z.any()).max(100),
  }),
});

const voiceTtsSchema = z.object({
  text: z.string().min(1).max(1500),
  language: z.enum(['auto', 'en', 'te', 'hi', 'ta', 'kn', 'ml', 'ur', 'bn', 'mr']).default('en'),
  slowMode: z.boolean().optional(),
});

async function synthesizeSpeech(
  audioAi: GoogleGenAI,
  rawText: string,
  langCode: string,
  slowMode: boolean
): Promise<{ audioBase64?: string; audioMimeType?: string; ttsFallback: boolean; ttsNote?: string }> {
  const speakText = stripMarkdownForSpeech(rawText).slice(0, 1200);
  if (!speakText) return { ttsFallback: true };
  const langMeta = VOICE_LANG_MAP[langCode] || VOICE_LANG_MAP.en;
  const style = slowMode
    ? 'Warm, gentle, calm hospital receptionist speaking clearly and slowly so any listener can easily understand every word.'
    : 'Warm, friendly, clear hospital receptionist speaking at a comfortable, natural, reassuring pace.';

  try {
    const ttsInteraction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text: speakText,
          annotations: [{ type: 'speech_metadata', style }],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: langMeta.bcp47,
            voice: 'Kore',
          },
        ],
      },
      store: false,
    });
    const audio = ttsInteraction.output_audio;
    if (audio?.data) {
      return {
        audioBase64: audio.data,
        audioMimeType: audio.mime_type || 'audio/wav',
        ttsFallback: false,
      };
    }
    return {
      ttsFallback: true,
      ttsNote: `Cloud voice audio was unavailable for ${langMeta.name}. Playing via device voice instead.`,
    };
  } catch (err: any) {
    console.warn('Gemini TTS fallback:', err?.message || err);
    return {
      ttsFallback: true,
      ttsNote: `Using device voice for ${langMeta.name} playback.`,
    };
  }
}

// Role authorization matrix for AI agent mutations
const ROLE_TOOL_ACCESS: Record<string, string[]> = {
  Administrator: [
    'registerPatient', 'getPatient', 'updatePatient',
    'createAppointment', 'rescheduleAppointment', 'cancelAppointment', 'getAppointments',
    'searchInsuranceRecords', 'createBill', 'getPendingTasks',
    'createApprovalRequest', 'generateAdministrativeReport',
  ],
  Receptionist: [
    'registerPatient', 'getPatient', 'updatePatient',
    'createAppointment', 'rescheduleAppointment', 'cancelAppointment', 'getAppointments',
    'getPendingTasks', 'createApprovalRequest',
  ],
  Doctor: [
    'getPatient', 'getAppointments', 'getPendingTasks', 'createApprovalRequest',
    'generateAdministrativeReport',
  ],
  'Billing Staff': [
    'getPatient', 'createBill', 'getPendingTasks', 'createApprovalRequest',
    'generateAdministrativeReport',
  ],
  'Insurance Staff': [
    'getPatient', 'searchInsuranceRecords', 'getPendingTasks', 'createApprovalRequest',
    'generateAdministrativeReport',
  ],
};

// Input schemas
const attachmentSchema = z.object({
  name: z.string().min(1).max(180),
  mimeType: z.string().min(1).max(100),
  sizeBytes: z.number().min(0).max(MAX_ATTACHMENT_BYTES),
  base64Data: z.string().max(12000000).optional(),
  textContent: z.string().max(40000).optional(),
});

const chatRequestSchema = z.object({
  messages: z.array(
    z.object({
      role: z.enum(['user', 'assistant']),
      content: z.string().min(1).max(4000),
    })
  ).min(1).max(30),
  attachments: z.array(attachmentSchema).max(5).optional(),
  user: z.object({
    name: z.string().max(120),
    role: z.enum(['Administrator', 'Receptionist', 'Doctor', 'Billing Staff', 'Insurance Staff']),
  }),
  settings: z.object({
    facilityName: z.string().max(140).optional(),
    approvalBillThreshold: z.number().min(0).max(1000000).optional(),
    requireApprovalForConflicts: z.boolean().optional(),
    requireApprovalForCancellations: z.boolean().optional(),
  }).optional(),
  context: z.object({
    today: z.string().max(20),
    patients: z.array(z.any()).max(200),
    appointments: z.array(z.any()).max(300),
    doctors: z.array(z.any()).max(100),
    insuranceRecords: z.array(z.any()).max(200),
    bills: z.array(z.any()).max(200),
    documents: z.array(z.any()).max(200),
    approvalRequests: z.array(z.any()).max(100),
  }),
});

const extractDocSchema = z.object({
  fileName: z.string().min(1).max(180),
  mimeType: z.string().min(1).max(100),
  textContent: z.string().max(30000).optional(),
  base64Data: z.string().max(10000000).optional(),
});

// Gemini tool declarations (Interactions API JSON Schema lowercase types)
const AGENT_TOOLS = [
  {
    type: 'function' as const,
    name: 'registerPatient',
    description: 'Register a new patient administrative record. Ask the user for full name if missing; optional fields may use placeholders clearly noted for follow-up.',
    parameters: {
      type: 'object',
      properties: {
        fullName: { type: 'string', description: 'Patient full name.' },
        dateOfBirth: { type: 'string', description: 'YYYY-MM-DD date of birth if provided.' },
        gender: { type: 'string', description: 'Female, Male, Non-Binary, or Prefer Not to Say.' },
        phone: { type: 'string', description: 'Contact phone number.' },
        email: { type: 'string', description: 'Email address.' },
        address: { type: 'string', description: 'Mailing address.' },
        emergencyContact: { type: 'string', description: 'Emergency contact name and phone.' },
      },
      required: ['fullName'],
    },
  },
  {
    type: 'function' as const,
    name: 'getPatient',
    description: 'Look up a patient by Patient ID (e.g. P1001) or partial full name, returning profile, appointments, insurance, and bills.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Patient ID or name fragment.' },
      },
      required: ['query'],
    },
  },
  {
    type: 'function' as const,
    name: 'updatePatient',
    description: 'Update administrative contact details or registration status of an existing patient.',
    parameters: {
      type: 'object',
      properties: {
        patientId: { type: 'string', description: 'Patient ID such as P1001.' },
        phone: { type: 'string' },
        email: { type: 'string' },
        address: { type: 'string' },
        emergencyContact: { type: 'string' },
        registrationStatus: { type: 'string', description: 'Active, Pending Review, Incomplete, or Inactive.' },
      },
      required: ['patientId'],
    },
  },
  {
    type: 'function' as const,
    name: 'createAppointment',
    description: 'Schedule a new appointment. Automatically checks for doctor/date/time conflicts and routes conflicts to human approval.',
    parameters: {
      type: 'object',
      properties: {
        patientId: { type: 'string', description: 'Patient ID (e.g. P1001).' },
        department: { type: 'string', description: 'Department name such as Cardiology or Internal Medicine.' },
        doctorName: { type: 'string', description: 'Doctor full name (optional; picks matching department doctor if omitted).' },
        date: { type: 'string', description: 'YYYY-MM-DD appointment date.' },
        time: { type: 'string', description: 'HH:MM 24-hour slot such as 10:30 or 14:00.' },
        type: { type: 'string', description: 'Consultation, Follow-Up, Procedure, Screening, or Telehealth.' },
        reason: { type: 'string', description: 'Administrative reason for visit.' },
      },
      required: ['patientId', 'date', 'time'],
    },
  },
  {
    type: 'function' as const,
    name: 'rescheduleAppointment',
    description: 'Reschedule an existing appointment (by appointmentId or patientId) to a new date/time. Checks conflicts.',
    parameters: {
      type: 'object',
      properties: {
        appointmentId: { type: 'string', description: 'Appointment ID like APT-2002.' },
        patientId: { type: 'string', description: 'Patient ID if appointment ID is not known.' },
        newDate: { type: 'string', description: 'New date YYYY-MM-DD.' },
        newTime: { type: 'string', description: 'New time HH:MM.' },
      },
      required: ['newDate'],
    },
  },
  {
    type: 'function' as const,
    name: 'cancelAppointment',
    description: 'Cancel an appointment or submit a cancellation approval request if policy requires human approval.',
    parameters: {
      type: 'object',
      properties: {
        appointmentId: { type: 'string', description: 'Appointment ID.' },
        reason: { type: 'string', description: 'Reason for cancellation.' },
      },
      required: ['appointmentId'],
    },
  },
  {
    type: 'function' as const,
    name: 'getAppointments',
    description: 'Retrieve appointments filtered by date (YYYY-MM-DD or "today" or "tomorrow"), patientId, doctorName, department, or status.',
    parameters: {
      type: 'object',
      properties: {
        date: { type: 'string' },
        patientId: { type: 'string' },
        doctorName: { type: 'string' },
        department: { type: 'string' },
        status: { type: 'string' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'searchInsuranceRecords',
    description: 'Search insurance records by status (Pending, Under Review, Verified, Rejected), provider, or patientId.',
    parameters: {
      type: 'object',
      properties: {
        status: { type: 'string' },
        provider: { type: 'string' },
        patientId: { type: 'string' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'createBill',
    description: 'Create a billing invoice for a patient. Bills above the facility approval threshold trigger a human approval request instead.',
    parameters: {
      type: 'object',
      properties: {
        patientId: { type: 'string', description: 'Patient ID.' },
        serviceName: { type: 'string', description: 'Administrative or clinical service description.' },
        department: { type: 'string' },
        amount: { type: 'number', description: 'Gross invoice amount in USD.' },
        insuranceCovered: { type: 'number', description: 'Estimated insurance coverage amount in USD.' },
      },
      required: ['patientId', 'serviceName', 'amount'],
    },
  },
  {
    type: 'function' as const,
    name: 'getPendingTasks',
    description: 'Summarize pending administrative items: pending approvals, unverified insurance, unpaid/pending bills, documents awaiting review, and incomplete registrations.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    type: 'function' as const,
    name: 'createApprovalRequest',
    description: 'Create a human-in-the-loop approval request for sensitive, uncertain, or role-restricted administrative actions.',
    parameters: {
      type: 'object',
      properties: {
        requestedAction: { type: 'string' },
        module: { type: 'string', description: 'patients, appointments, insurance, billing, or documents.' },
        entityId: { type: 'string' },
        reason: { type: 'string' },
        aiExplanation: { type: 'string' },
      },
      required: ['requestedAction', 'module', 'reason', 'aiExplanation'],
    },
  },
  {
    type: 'function' as const,
    name: 'generateAdministrativeReport',
    description: 'Generate a concise administrative activity summary or report covering appointments, registrations, billing, insurance, and documents.',
    parameters: {
      type: 'object',
      properties: {
        scope: { type: 'string', description: 'today, month, billing, insurance, or overall.' },
      },
    },
  },
];

function getTomorrowISO(today: string): string {
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    aiConfigured: Boolean(process.env.GEMINI_API_KEY),
    timestamp: new Date().toISOString(),
  });
});

app.post('/api/agent/chat', async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to enable MediAdmin Assistant.',
    });
    return;
  }

  const parsed = chatRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid chat request payload.', details: parsed.error.flatten() });
    return;
  }

  const { messages, attachments = [], user, settings, context } = parsed.data;

  // Validate attachment MIME types and actual byte sizes explicitly before calling Gemini
  for (const att of attachments) {
    const normalizedMime = att.mimeType.toLowerCase();
    if (!ALLOWED_ATTACHMENT_MIMES.has(normalizedMime)) {
      res.status(400).json({
        error: `Unsupported attachment type "${att.mimeType}" for "${att.name}". Allowed types: PNG, JPG, JPEG, WEBP, PDF, TXT, CSV.`,
      });
      return;
    }
    const base64Bytes = att.base64Data
      ? Buffer.byteLength(att.base64Data.replace(/\s+/g, ''), 'base64')
      : 0;
    const textBytes = att.textContent ? Buffer.byteLength(att.textContent, 'utf8') : 0;
    const effectiveBytes = Math.max(att.sizeBytes, base64Bytes, textBytes);
    if (effectiveBytes > MAX_ATTACHMENT_BYTES) {
      res.status(400).json({
        error: `File "${att.name}" exceeds the ${MAX_ATTACHMENT_MB} MB limit.`,
      });
      return;
    }
  }
  const allowedTools = new Set(ROLE_TOOL_ACCESS[user.role] ?? []);
  const pendingActions: Array<{ type: string; payload: Record<string, unknown> }> = [];
  const toolsCalled: string[] = [];
  const tomorrow = getTomorrowISO(context.today);
  const approvalThreshold = settings?.approvalBillThreshold ?? 1000;
  const requireConflictApproval = settings?.requireApprovalForConflicts ?? true;
  const requireCancelApproval = settings?.requireApprovalForCancellations ?? true;

  const systemInstruction = `You are MediAdmin Assistant, an intelligent healthcare administrative automation agent for ${settings?.facilityName || 'Northstar Regional Medical Center'}.
Current date: ${context.today}. Tomorrow: ${tomorrow}.
Current staff user: ${user.name} (Role: ${user.role}).
Authorized tools for this role: ${Array.from(allowedTools).join(', ')}.

CRITICAL RULES:
- You assist strictly with healthcare ADMINISTRATION (registration, scheduling, insurance, billing, documents, workflows, approvals, reports).
- NEVER give medical diagnoses, clinical triage, or treatment advice. If asked, politely explain you only handle administrative operations.
- Always invoke the declared tools to read data or execute authorized operations — never fabricate patient IDs, bills, or appointment records.
- If a requested operation needs missing required details (like patient ID or date/time), ask concise follow-up questions.
- When analyzing attached images, PDFs, or text documents: extract relevant administrative fields accurately, produce structured summaries, flag any missing or illegible fields, and ask clarifying questions where uncertain.
- NEVER automatically register, modify, submit, or approve sensitive patient records solely from an attached document. Present extracted information clearly and ask for explicit authorized human confirmation (or queue a createApprovalRequest for review).
- If a tool reports requiresApproval=true or unauthorized, clearly explain that a Human-in-the-Loop approval request was queued or is required, and summarize the next step.
- Keep responses crisp, structured, executive-ready, and easy to scan inside a compact floating chat window.`;

  const executeTool = (name: string, rawArgs: unknown) => {
    const args = (rawArgs && typeof rawArgs === 'object' ? rawArgs : {}) as Record<string, any>;
    toolsCalled.push(name);

    if (!allowedTools.has(name)) {
      return {
        ok: false,
        unauthorized: true,
        error: `Role '${user.role}' is not authorized to execute '${name}'. Offer to create an approval request for an Administrator instead.`,
      };
    }

    switch (name) {
      case 'getPatient': {
        const q = String(args.query || '').trim().toLowerCase();
        const matches = context.patients.filter(
          (p: any) =>
            String(p.id || '').toLowerCase().includes(q) ||
            String(p.fullName || '').toLowerCase().includes(q) ||
            String(p.email || '').toLowerCase().includes(q)
        );
        if (matches.length === 0) return { ok: true, found: 0, message: `No patient matched '${args.query}'.` };
        return {
          ok: true,
          found: matches.length,
          patients: matches.slice(0, 5).map((p: any) => ({
            ...p,
            appointments: context.appointments.filter((a: any) => a.patientId === p.id),
            insurance: context.insuranceRecords.filter((i: any) => i.patientId === p.id),
            bills: context.bills.filter((b: any) => b.patientId === p.id),
          })),
        };
      }

      case 'registerPatient': {
        const fullName = String(args.fullName || '').trim();
        if (fullName.length < 2) {
          return { ok: false, error: 'Patient full name must be at least 2 characters.' };
        }
        const existingNums = context.patients
          .map((p: any) => Number(String(p.id || '').replace(/\D/g, '')))
          .filter((n: number) => Number.isFinite(n) && n >= 1000);
        const nextNum = existingNums.length > 0 ? Math.max(...existingNums) + 1 : 1009;
        const newId = `P${nextNum}`;
        const missingFields: string[] = [];
        if (!args.phone) missingFields.push('phone');
        if (!args.email) missingFields.push('email');
        if (!args.dateOfBirth) missingFields.push('dateOfBirth');

        const patientPayload = {
          id: newId,
          fullName,
          dateOfBirth: String(args.dateOfBirth || '1990-01-01'),
          gender: ['Female', 'Male', 'Non-Binary', 'Prefer Not to Say'].includes(args.gender) ? args.gender : 'Prefer Not to Say',
          phone: String(args.phone || 'Pending intake'),
          email: String(args.email || 'pending@example.com'),
          address: String(args.address || 'Pending intake address'),
          emergencyContact: String(args.emergencyContact || 'Pending emergency contact'),
          registrationDate: context.today,
          registrationStatus: missingFields.length > 0 ? 'Incomplete' : 'Active',
        };
        pendingActions.push({ type: 'registerPatient', payload: patientPayload });
        return {
          ok: true,
          queuedForCommit: true,
          patient: patientPayload,
          note: missingFields.length > 0
            ? `Registered as Incomplete because ${missingFields.join(', ')} were not provided.`
            : 'Registered with Active status.',
        };
      }

      case 'updatePatient': {
        const patient = context.patients.find((p: any) => p.id === args.patientId);
        if (!patient) return { ok: false, error: `Patient ${args.patientId} not found.` };
        pendingActions.push({ type: 'updatePatient', payload: { ...args } });
        return { ok: true, queuedForCommit: true, patientId: args.patientId, updatedFields: Object.keys(args).filter((k) => k !== 'patientId') };
      }

      case 'getAppointments': {
        let items = [...context.appointments];
        if (args.date) {
          const dVal = String(args.date).toLowerCase() === 'today'
            ? context.today
            : String(args.date).toLowerCase() === 'tomorrow'
            ? tomorrow
            : String(args.date);
          items = items.filter((a: any) => a.date === dVal);
        }
        if (args.patientId) items = items.filter((a: any) => String(a.patientId).toLowerCase() === String(args.patientId).toLowerCase());
        if (args.doctorName) items = items.filter((a: any) => String(a.doctorName).toLowerCase().includes(String(args.doctorName).toLowerCase()));
        if (args.department) items = items.filter((a: any) => String(a.department).toLowerCase().includes(String(args.department).toLowerCase()));
        if (args.status) items = items.filter((a: any) => String(a.status).toLowerCase() === String(args.status).toLowerCase());
        return { ok: true, count: items.length, appointments: items.slice(0, 15) };
      }

      case 'createAppointment': {
        const patient = context.patients.find((p: any) => String(p.id).toLowerCase() === String(args.patientId || '').toLowerCase());
        if (!patient) return { ok: false, error: `Patient ID '${args.patientId}' was not found. Ask for a valid Patient ID or register them first.` };
        const dept = String(args.department || 'Internal Medicine');
        const matchedDoc = context.doctors.find((d: any) =>
          (args.doctorName && String(d.name).toLowerCase().includes(String(args.doctorName).toLowerCase())) ||
          (!args.doctorName && String(d.department).toLowerCase() === dept.toLowerCase())
        ) || context.doctors[0];
        const date = String(args.date).toLowerCase() === 'tomorrow' ? tomorrow : String(args.date).toLowerCase() === 'today' ? context.today : String(args.date);
        const time = String(args.time || '10:00');
        const conflict = context.appointments.find((a: any) =>
          a.doctorName === matchedDoc?.name && a.date === date && a.time === time && a.status !== 'Cancelled'
        );
        if (conflict && requireConflictApproval) {
          const approvalPayload = {
            requestedAction: 'Override Appointment Conflict',
            module: 'appointments',
            entityId: conflict.id,
            reason: `Requested slot ${date} ${time} conflicts with ${conflict.id} (${conflict.patientName}).`,
            aiExplanation: `${matchedDoc.name} is already booked at ${time} on ${date}. Created human approval request for administrator review before double-booking.`,
            payloadSummary: `Patient: ${patient.id} (${patient.fullName}) | Doctor: ${matchedDoc.name} | Slot: ${date} ${time}`,
          };
          pendingActions.push({ type: 'createApprovalRequest', payload: approvalPayload });
          return { ok: true, requiresApproval: true, conflictWith: conflict.id, approvalRequest: approvalPayload };
        }
        const existingNums = context.appointments
          .map((a: any) => Number(String(a.id || '').replace(/\D/g, '')))
          .filter((n: number) => Number.isFinite(n) && n >= 2000);
        const aptPayload = {
          id: `APT-${existingNums.length ? Math.max(...existingNums) + 1 : 2011}`,
          patientId: patient.id,
          patientName: patient.fullName,
          department: matchedDoc?.department || dept,
          doctorId: matchedDoc?.id || 'DOC-103',
          doctorName: matchedDoc?.name || 'Dr. Marcus Chen',
          date,
          time,
          type: ['Consultation', 'Follow-Up', 'Procedure', 'Screening', 'Telehealth'].includes(args.type) ? args.type : 'Consultation',
          reason: String(args.reason || 'Administrative booking via MediAdmin Assistant'),
          status: 'Scheduled',
          notes: 'Scheduled by MediAdmin Assistant.',
        };
        pendingActions.push({ type: 'createAppointment', payload: aptPayload });
        return { ok: true, queuedForCommit: true, appointment: aptPayload };
      }

      case 'rescheduleAppointment': {
        const apt = context.appointments.find((a: any) =>
          (args.appointmentId && String(a.id).toLowerCase() === String(args.appointmentId).toLowerCase()) ||
          (!args.appointmentId && args.patientId && String(a.patientId).toLowerCase() === String(args.patientId).toLowerCase() && a.status !== 'Cancelled' && a.status !== 'Completed')
        );
        if (!apt) return { ok: false, error: 'Could not locate an active appointment to reschedule.' };
        const newDate = String(args.newDate).toLowerCase() === 'tomorrow' ? tomorrow : String(args.newDate).toLowerCase() === 'today' ? context.today : String(args.newDate);
        const newTime = String(args.newTime || apt.time);
        const conflict = context.appointments.find((a: any) =>
          a.id !== apt.id && a.doctorName === apt.doctorName && a.date === newDate && a.time === newTime && a.status !== 'Cancelled'
        );
        if (conflict && requireConflictApproval) {
          const approvalPayload = {
            requestedAction: 'Override Reschedule Conflict',
            module: 'appointments',
            entityId: apt.id,
            reason: `Rescheduling ${apt.id} to ${newDate} ${newTime} conflicts with ${conflict.id}.`,
            aiExplanation: `${apt.doctorName} already holds a booking at ${newTime} on ${newDate}. Routed to Human Approval Center.`,
            payloadSummary: `Move ${apt.id} (${apt.patientName}) to ${newDate} ${newTime}`,
          };
          pendingActions.push({ type: 'createApprovalRequest', payload: approvalPayload });
          return { ok: true, requiresApproval: true, conflictWith: conflict.id, approvalRequest: approvalPayload };
        }
        pendingActions.push({ type: 'rescheduleAppointment', payload: { appointmentId: apt.id, date: newDate, time: newTime } });
        return { ok: true, queuedForCommit: true, appointmentId: apt.id, patientName: apt.patientName, newDate, newTime };
      }

      case 'cancelAppointment': {
        const apt = context.appointments.find((a: any) => String(a.id).toLowerCase() === String(args.appointmentId || '').toLowerCase());
        if (!apt) return { ok: false, error: `Appointment '${args.appointmentId}' not found.` };
        if (requireCancelApproval && user.role !== 'Administrator') {
          const approvalPayload = {
            requestedAction: 'Approve Appointment Cancellation',
            module: 'appointments',
            entityId: apt.id,
            reason: String(args.reason || 'Patient requested cancellation'),
            aiExplanation: `Facility policy requires Administrator sign-off before cancelling confirmed appointments requested by ${user.role}.`,
            payloadSummary: `Cancel ${apt.id} (${apt.patientName} · ${apt.date} ${apt.time})`,
          };
          pendingActions.push({ type: 'createApprovalRequest', payload: approvalPayload });
          return { ok: true, requiresApproval: true, approvalRequest: approvalPayload };
        }
        pendingActions.push({ type: 'cancelAppointment', payload: { appointmentId: apt.id, reason: String(args.reason || 'Cancelled via MediAdmin Assistant') } });
        return { ok: true, queuedForCommit: true, appointmentId: apt.id, status: 'Cancelled' };
      }

      case 'searchInsuranceRecords': {
        let items = [...context.insuranceRecords];
        if (args.status) items = items.filter((i: any) => String(i.status).toLowerCase() === String(args.status).toLowerCase());
        if (args.provider) items = items.filter((i: any) => String(i.provider).toLowerCase().includes(String(args.provider).toLowerCase()));
        if (args.patientId) items = items.filter((i: any) => String(i.patientId).toLowerCase() === String(args.patientId).toLowerCase());
        return { ok: true, count: items.length, records: items.slice(0, 15) };
      }

      case 'createBill': {
        const patient = context.patients.find((p: any) => String(p.id).toLowerCase() === String(args.patientId || '').toLowerCase());
        if (!patient) return { ok: false, error: `Patient '${args.patientId}' not found.` };
        const amount = Number(args.amount || 0);
        const insuranceCovered = Math.min(amount, Number(args.insuranceCovered || 0));
        if (amount <= 0) return { ok: false, error: 'Bill amount must be greater than zero.' };
        if (amount > approvalThreshold) {
          const approvalPayload = {
            requestedAction: 'Approve High-Value Billing Invoice',
            module: 'billing',
            entityId: patient.id,
            reason: `Proposed bill ($${amount}) exceeds automated approval threshold ($${approvalThreshold}).`,
            aiExplanation: `Held invoice for ${patient.fullName} (${args.serviceName}) pending Administrator review before finalizing.`,
            payloadSummary: `Patient: ${patient.id} | Service: ${args.serviceName} | Gross: $${amount}`,
          };
          pendingActions.push({ type: 'createApprovalRequest', payload: approvalPayload });
          return { ok: true, requiresApproval: true, approvalRequest: approvalPayload };
        }
        const billPayload = {
          patientId: patient.id,
          patientName: patient.fullName,
          serviceName: String(args.serviceName),
          department: String(args.department || 'Internal Medicine'),
          amount,
          insuranceCovered,
          paidAmount: 0,
          balance: Math.max(0, amount - insuranceCovered),
          status: 'Unpaid',
        };
        pendingActions.push({ type: 'createBill', payload: billPayload });
        return { ok: true, queuedForCommit: true, bill: billPayload };
      }

      case 'getPendingTasks': {
        const pendingApprovals = context.approvalRequests.filter((r: any) => r.status === 'Pending');
        const pendingInsurance = context.insuranceRecords.filter((i: any) => i.status === 'Pending' || i.status === 'Under Review');
        const unpaidBills = context.bills.filter((b: any) => b.status === 'Unpaid' || b.status === 'Partially Paid' || b.status === 'Pending');
        const docsToReview = context.documents.filter((d: any) => d.status === 'Pending Review' || d.status === 'Needs Correction');
        const incompletePatients = context.patients.filter((p: any) => p.registrationStatus === 'Incomplete' || p.registrationStatus === 'Pending Review');
        return {
          ok: true,
          summary: {
            pendingApprovals: pendingApprovals.length,
            pendingInsurance: pendingInsurance.length,
            unpaidBills: unpaidBills.length,
            unpaidTotalBalance: unpaidBills.reduce((s: number, b: any) => s + Number(b.balance || 0), 0),
            documentsAwaitingReview: docsToReview.length,
            incompleteRegistrations: incompletePatients.length,
          },
          items: {
            approvals: pendingApprovals.slice(0, 5),
            insurance: pendingInsurance.slice(0, 5).map((i: any) => ({ id: i.id, patientName: i.patientName, provider: i.provider, status: i.status, pendingDocs: i.pendingDocs })),
            bills: unpaidBills.slice(0, 5).map((b: any) => ({ invoiceNumber: b.invoiceNumber, patientName: b.patientName, balance: b.balance, status: b.status })),
            documents: docsToReview.slice(0, 5).map((d: any) => ({ fileName: d.fileName, patientName: d.patientName, status: d.status })),
          },
        };
      }

      case 'createApprovalRequest': {
        const approvalPayload = {
          requestedAction: String(args.requestedAction),
          module: String(args.module || 'operations'),
          entityId: args.entityId ? String(args.entityId) : '',
          reason: String(args.reason),
          aiExplanation: String(args.aiExplanation),
          payloadSummary: `Submitted by ${user.name} (${user.role}) via MediAdmin Assistant`,
        };
        pendingActions.push({ type: 'createApprovalRequest', payload: approvalPayload });
        return { ok: true, queuedForCommit: true, approvalRequest: approvalPayload };
      }

      case 'generateAdministrativeReport': {
        const todayApts = context.appointments.filter((a: any) => a.date === context.today);
        const totalBilled = context.bills.reduce((s: number, b: any) => s + Number(b.amount || 0), 0);
        const totalOutstanding = context.bills.reduce((s: number, b: any) => s + Number(b.balance || 0), 0);
        const statusCounts: Record<string, number> = {};
        for (const a of context.appointments) {
          statusCounts[a.status] = (statusCounts[a.status] || 0) + 1;
        }
        return {
          ok: true,
          generatedOn: context.today,
          scope: args.scope || 'overall',
          metrics: {
            totalPatients: context.patients.length,
            totalAppointments: context.appointments.length,
            todaysAppointments: todayApts.length,
            appointmentStatusBreakdown: statusCounts,
            verifiedInsuranceCount: context.insuranceRecords.filter((i: any) => i.status === 'Verified').length,
            pendingInsuranceCount: context.insuranceRecords.filter((i: any) => i.status === 'Pending' || i.status === 'Under Review').length,
            totalBilledUSD: totalBilled,
            outstandingBalanceUSD: totalOutstanding,
            documentsAwaitingReview: context.documents.filter((d: any) => d.status === 'Pending Review').length,
            pendingApprovals: context.approvalRequests.filter((r: any) => r.status === 'Pending').length,
          },
        };
      }

      default:
        return { ok: false, error: `Unknown tool: ${name}` };
    }
  };

  try {
    // Convert client conversation history to Interactions API stateless user/model step format
    const turnHistory: any[] = messages.slice(0, -1).map((m) =>
      m.role === 'user'
        ? { type: 'user_input', content: [{ type: 'text', text: m.content }] }
        : { type: 'model_output', content: [{ type: 'text', text: m.content }] }
    );
    const latestUserText = messages[messages.length - 1].content;
    const latestContentBlocks: any[] = [];

    for (const att of attachments) {
      const mime = att.mimeType.toLowerCase() === 'image/jpg' ? 'image/jpeg' : att.mimeType.toLowerCase();
      if (att.base64Data && mime.startsWith('image/')) {
        latestContentBlocks.push({
          type: 'image',
          mime_type: mime,
          data: att.base64Data,
        });
      } else if (att.base64Data && mime === 'application/pdf') {
        latestContentBlocks.push({
          type: 'document',
          mime_type: 'application/pdf',
          data: att.base64Data,
        });
      } else if (att.textContent) {
        latestContentBlocks.push({
          type: 'text',
          text: `[Attached file: ${att.name}]\n${att.textContent.slice(0, 12000)}`,
        });
      }
    }

    const attachmentReminder =
      attachments.length > 0
        ? `\n\n[Attachments provided: ${attachments.map((a) => `${a.name} (${a.mimeType})`).join(', ')}. Do NOT auto-commit patient changes extracted from attachments without explicit human confirmation.]`
        : '';

    latestContentBlocks.push({
      type: 'text',
      text: `${latestUserText}${attachmentReminder}`,
    });

    const conversationInput: any[] = [
      ...turnHistory,
      { type: 'user_input', content: latestContentBlocks },
    ];

    let response = await ai.interactions.create({
      model: 'gemini-helium',
      input: conversationInput,
      system_instruction: systemInstruction,
      tools: AGENT_TOOLS,
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    // Replay steps statelessly across up to 4 function-calling rounds
    for (let round = 0; round < 4; round++) {
      const steps = response.steps ?? [];
      const functionCalls = steps.filter(
        (s: any) => s.type === 'function_call'
      ) as Array<{ id: string; name: string; arguments: Record<string, unknown> }>;

      if (functionCalls.length === 0) break;

      const resultSteps = functionCalls.map((call) => {
        const result = executeTool(call.name, call.arguments);
        return {
          type: 'function_result' as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify(result),
        };
      });

      conversationInput.push(...steps, ...resultSteps);
      response = await ai.interactions.create({
        model: 'gemini-helium',
        input: conversationInput,
        system_instruction: systemInstruction,
        tools: AGENT_TOOLS,
        generation_config: { thinking_level: 'low' },
        store: false,
      });
    }

    res.json({
      reply: response.output_text?.trim() || 'Completed the requested administrative check.',
      toolsCalled: Array.from(new Set(toolsCalled)),
      pendingActions,
    });
  } catch (err: any) {
    console.error('Gemini agent error:', err);
    const message = err?.message || 'Unable to reach Gemini API.';
    const status = message.includes('429') || message.includes('RESOURCE_EXHAUSTED') ? 429 : 502;
    res.status(status).json({
      error: `MediAdmin Assistant encountered an AI service error: ${message}`,
    });
  }
});

app.post('/api/documents/extract', async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured. Document extraction requires the server Gemini API key.',
    });
    return;
  }

  const parsed = extractDocSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid document extraction payload.' });
    return;
  }

  const { fileName, mimeType, textContent, base64Data } = parsed.data;
  const contentBlocks: any[] = [];
  if (base64Data && (mimeType.startsWith('image/') || mimeType === 'application/pdf')) {
    contentBlocks.push({
      type: mimeType.startsWith('image/') ? 'image' : 'document',
      mime_type: mimeType,
      data: base64Data,
    });
  }
  contentBlocks.push({
    type: 'text',
    text: `Analyze this hospital administrative document (fileName: "${fileName}", mimeType: "${mimeType}"). Classify it and extract key administrative metadata. Never auto-approve documents; always flag needsHumanReview as true.\n\n${
      textContent ? `Document text excerpt:\n${textContent.slice(0, 10000)}` : 'Inspect the attached file visually.'
    }`,
  });

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: contentBlocks,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            category: {
              type: 'string',
              description: 'Must be one of: Insurance, Registration, Billing, Consent, Identity, Other',
            },
            summary: { type: 'string', description: 'Short 1-2 sentence administrative summary.' },
            extractedFields: { type: 'string', description: 'Pipe-separated key:value pairs extracted from the document.' },
            confidence: { type: 'number', description: 'Confidence score between 0.0 and 1.0' },
            suggestedPatientName: { type: 'string', description: 'Patient name if visible, else empty string.' },
          },
          required: ['category', 'summary', 'extractedFields', 'confidence'],
        },
      },
    });

    const jsonText = interaction.output_text?.trim() || '{}';
    const data = JSON.parse(jsonText);
    const validCategories = ['Insurance', 'Registration', 'Billing', 'Consent', 'Identity', 'Other'];
    res.json({
      category: validCategories.includes(data.category) ? data.category : 'Other',
      summary: String(data.summary || 'Uploaded administrative document awaiting staff verification.'),
      extractedFields: String(data.extractedFields || 'No structured fields extracted'),
      confidence: Math.max(0, Math.min(1, Number(data.confidence ?? 0.65))),
      suggestedPatientName: String(data.suggestedPatientName || ''),
      needsHumanReview: true,
    });
  } catch (err: any) {
    console.error('Document extraction error:', err);
    res.status(502).json({ error: `Document analysis failed: ${err?.message || 'Upstream AI error.'}` });
  }
});

// Multilingual Voice Assistant: Speech-to-Text + Intent/Tools + Text-to-Speech
app.post('/api/voice/interact', async (req, res) => {
  const ai = getGeminiClient();
  const audioAi = getAudioGeminiClient();
  if (!ai || !audioAi) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to enable MediAdmin Voice Assistant.',
    });
    return;
  }

  const parsed = voiceInteractSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid voice request payload.', details: parsed.error.flatten() });
    return;
  }

  const {
    audioBase64,
    audioMimeType,
    transcript: inputTranscript,
    language,
    slowMode = false,
    speakReply = true,
    history = [],
    user,
    settings,
    context,
  } = parsed.data;

  let recognizedText = (inputTranscript || '').trim();
  let detectedLanguage = language !== 'auto' ? language : 'en';

  // STEP 1: Transcribe recorded audio with gemini-3.5-transcribe (never stored permanently)
  if (audioBase64) {
    const normalizedMime = normalizeAudioMime(audioMimeType || 'audio/webm');
    if (!ALLOWED_AUDIO_MIMES.has(normalizedMime)) {
      res.status(400).json({
        error: `Unsupported audio format "${audioMimeType || 'unknown'}".`,
      });
      return;
    }
    const cleanBase64 = audioBase64.replace(/\s+/g, '');
    const decodedBytes = Buffer.byteLength(cleanBase64, 'base64');
    if (decodedBytes < 100) {
      res.json({
        emptySpeech: true,
        transcript: '',
        detectedLanguage,
        reply: '',
        ttsFallback: true,
      });
      return;
    }
    if (decodedBytes > MAX_AUDIO_BYTES) {
      res.status(400).json({ error: 'Audio recording is too large (max 10 MB). Please speak a shorter message.' });
      return;
    }

    try {
      const hintLine =
        language !== 'auto' && VOICE_LANG_MAP[language]
          ? `The speaker prefers ${VOICE_LANG_MAP[language].name}, though they may mix English words (code-switching).`
          : 'Auto-detect among Telugu, Hindi, English, Tamil, Kannada, Malayalam, Urdu, Bengali, and Marathi (including natural code-switching with English).';

      const sttRes = await audioAi.interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          {
            type: 'audio',
            data: cleanBase64,
            mime_type: normalizedMime,
          },
          {
            type: 'text',
            text: `Transcribe the spoken audio accurately in its original language script. ${hintLine} If there is only silence or background noise with no clear words, respond with exactly: [SILENCE]. Return only the transcription text without commentary.`,
          },
        ],
        store: false,
      });

      const rawTranscript = (sttRes.output_text || '').trim();
      if (!rawTranscript || rawTranscript === '[SILENCE]' || /^\[.*silence.*\]$/i.test(rawTranscript)) {
        res.json({
          emptySpeech: true,
          transcript: '',
          detectedLanguage,
          reply: '',
          ttsFallback: true,
        });
        return;
      }
      recognizedText = rawTranscript;
    } catch (err: any) {
      console.error('Gemini STT error:', err);
      res.status(502).json({
        error: `Speech recognition error: ${err?.message || 'Unable to transcribe audio.'}`,
      });
      return;
    }
  }

  if (!recognizedText) {
    res.json({
      emptySpeech: true,
      transcript: '',
      detectedLanguage,
      reply: '',
      ttsFallback: true,
    });
    return;
  }

  // Detect script locally as a fast, deterministic baseline when set to auto
  if (language === 'auto') {
    if (/[\u0C00-\u0C7F]/.test(recognizedText)) detectedLanguage = 'te';
    else if (/[\u0B80-\u0BFF]/.test(recognizedText)) detectedLanguage = 'ta';
    else if (/[\u0C80-\u0CFF]/.test(recognizedText)) detectedLanguage = 'kn';
    else if (/[\u0D00-\u0D7F]/.test(recognizedText)) detectedLanguage = 'ml';
    else if (/[\u0600-\u06FF]/.test(recognizedText)) detectedLanguage = 'ur';
    else if (/[\u0980-\u09FF]/.test(recognizedText)) detectedLanguage = 'bn';
    else if (/[\u0900-\u097F]/.test(recognizedText)) {
      detectedLanguage = /\b(मला|आहे|पाहिजे|नाही|माझे|तुम्ही|कृपया|करायचे|नोंदणी|हवी)\b/.test(recognizedText)
        ? 'mr'
        : 'hi';
    } else {
      detectedLanguage = 'en';
    }
  }

  const allowedTools = new Set(VOICE_TOOL_ACCESS[user.role] ?? []);
  const pendingActions: Array<{ type: string; payload: Record<string, unknown> }> = [];
  const toolsCalled: string[] = [];
  const uiCommands: Array<{ type: 'language' | 'slowMode'; value: string | boolean }> = [];
  let navigationTarget: string | null = null;
  let staffHelpRequested = false;

  const tomorrow = getTomorrowISO(context.today);
  const approvalThreshold = settings?.approvalBillThreshold ?? 1000;
  const requireConflictApproval = settings?.requireApprovalForConflicts ?? true;
  const requireCancelApproval = settings?.requireApprovalForCancellations ?? true;

  const langInfo = VOICE_LANG_MAP[detectedLanguage] || VOICE_LANG_MAP.en;

  const normalizeDate = (val?: string) => {
    const raw = String(val || context.today).trim().toLowerCase();
    if (raw === 'today' || raw === 'ఈరోజు' || raw === 'आज' || raw === 'இன்று' || raw === 'ಇಂದು' || raw === 'ഇന്ന്' || raw === 'آج' || raw === 'আজ') {
      return context.today;
    }
    if (raw === 'tomorrow' || raw === 'రేపు' || raw === 'कल' || raw === 'நாளை' || raw === 'ನಾಳೆ' || raw === 'നാളെ' || raw === 'کل' || raw === 'কাল' || raw === 'उद्या') {
      return tomorrow;
    }
    return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : tomorrow;
  };

  const findDoctorForDept = (deptRaw?: string, doctorNameRaw?: string) => {
    const dept = String(deptRaw || '').toLowerCase();
    const docQ = String(doctorNameRaw || '').toLowerCase();
    if (docQ) {
      const exact = context.doctors.find((d: any) => String(d.name || '').toLowerCase().includes(docQ));
      if (exact) return exact;
    }
    if (dept) {
      const mapped =
        dept.includes('general') || dept.includes('physician') || dept.includes('జనరల్') || dept.includes('सामान्य')
          ? 'internal medicine'
          : dept.includes('heart') || dept.includes('గుండె') || dept.includes('दिल')
          ? 'cardiology'
          : dept.includes('child') || dept.includes('kid') || dept.includes('పిల్ల') || dept.includes('बच्च')
          ? 'pediatrics'
          : dept.includes('bone') || dept.includes('ortho') || dept.includes('ఎముక')
          ? 'orthopedics'
          : dept;
      const match = context.doctors.find(
        (d: any) =>
          String(d.department || '').toLowerCase().includes(mapped) ||
          String(d.specialty || '').toLowerCase().includes(mapped) ||
          mapped.includes(String(d.department || '').toLowerCase())
      );
      if (match) return match;
    }
    return context.doctors[0];
  };

  const executeVoiceTool = (name: string, rawArgs: unknown) => {
    const args = (rawArgs && typeof rawArgs === 'object' ? rawArgs : {}) as Record<string, any>;
    toolsCalled.push(name);

    if (!allowedTools.has(name)) {
      return {
        ok: false,
        unauthorized: true,
        error: `Current staff role '${user.role}' cannot execute '${name}'. Offer to ask hospital staff or create an approval request.`,
      };
    }

    switch (name) {
      case 'getDoctors': {
        let items = [...context.doctors];
        if (args.department) {
          const d = String(args.department).toLowerCase();
          items = items.filter(
            (doc: any) =>
              String(doc.department || '').toLowerCase().includes(d) ||
              String(doc.specialty || '').toLowerCase().includes(d)
          );
        }
        if (args.query) {
          const q = String(args.query).toLowerCase();
          items = items.filter(
            (doc: any) =>
              String(doc.name || '').toLowerCase().includes(q) ||
              String(doc.department || '').toLowerCase().includes(q) ||
              String(doc.specialty || '').toLowerCase().includes(q)
          );
        }
        return {
          ok: true,
          doctors: items.slice(0, 8).map((doc: any) => ({
            name: doc.name,
            department: doc.department,
            specialty: doc.specialty,
            status: doc.status,
            availability: doc.availability,
          })),
        };
      }

      case 'checkAvailableSlots': {
        const date = normalizeDate(args.date);
        const doc = findDoctorForDept(args.department, args.doctorName);
        if (!doc) return { ok: false, error: 'No matching doctor found.' };
        const booked = new Set(
          context.appointments
            .filter((a: any) => a.doctorName === doc.name && a.date === date && a.status !== 'Cancelled')
            .map((a: any) => a.time)
        );
        const available = STANDARD_SLOTS.filter((slot) => !booked.has(slot));
        return {
          ok: true,
          date,
          doctorName: doc.name,
          department: doc.department,
          availableCount: available.length,
          availableSlots: available.slice(0, 6),
          nextSuggestedSlot: available[0] || null,
        };
      }

      case 'getPatient': {
        const q = String(args.query || '').trim().toLowerCase();
        const matches = context.patients.filter(
          (p: any) =>
            String(p.id || '').toLowerCase().includes(q) ||
            String(p.fullName || '').toLowerCase().includes(q) ||
            String(p.phone || '').toLowerCase().includes(q)
        );
        if (matches.length === 0) return { ok: true, found: 0 };
        return {
          ok: true,
          found: matches.length,
          patients: matches.slice(0, 3).map((p: any) => ({
            id: p.id,
            fullName: p.fullName,
            phone: p.phone,
            registrationStatus: p.registrationStatus,
            upcomingAppointments: context.appointments
              .filter((a: any) => a.patientId === p.id && a.status !== 'Cancelled')
              .slice(0, 3)
              .map((a: any) => ({ id: a.id, doctorName: a.doctorName, date: a.date, time: a.time, status: a.status })),
          })),
        };
      }

      case 'registerPatient': {
        if (!args.confirmedByUser) {
          return {
            ok: false,
            requiresConfirmation: true,
            message: 'Repeat the patient name and phone number back to the user and ask for confirmation before registering.',
          };
        }
        const fullName = String(args.fullName || '').trim();
        if (fullName.length < 2) {
          return { ok: false, error: 'Ask the user for their full name.' };
        }
        const existingNums = context.patients
          .map((p: any) => Number(String(p.id || '').replace(/\D/g, '')))
          .filter((n: number) => Number.isFinite(n) && n >= 1000);
        const nextNum = existingNums.length > 0 ? Math.max(...existingNums) + 1 : 1009;
        const newId = `P${nextNum}`;
        const missing = !args.phone || !args.dateOfBirth;
        const payload = {
          id: newId,
          fullName,
          dateOfBirth: String(args.dateOfBirth || '1990-01-01'),
          gender: ['Female', 'Male', 'Non-Binary', 'Prefer Not to Say'].includes(args.gender) ? args.gender : 'Prefer Not to Say',
          phone: String(args.phone || 'Pending intake'),
          email: String(args.email || 'pending@example.com'),
          address: String(args.address || 'Provided at front desk'),
          emergencyContact: String(args.emergencyContact || 'Pending emergency contact'),
          registrationDate: context.today,
          registrationStatus: missing ? 'Incomplete' : 'Active',
        };
        pendingActions.push({ type: 'registerPatient', payload });
        return { ok: true, queuedForCommit: true, patient: payload };
      }

      case 'createAppointment': {
        if (!args.confirmedByUser) {
          return {
            ok: false,
            requiresConfirmation: true,
            message: 'Ask the user to confirm the doctor, date, and time before booking.',
          };
        }
        const date = normalizeDate(args.date);
        const time = String(args.time || '10:00');
        const matchedDoc = findDoctorForDept(args.department, args.doctorName);

        // Locate patient by ID or name (never silently fabricate a random existing patient)
        let patient = args.patientId
          ? context.patients.find((p: any) => String(p.id).toLowerCase() === String(args.patientId).toLowerCase())
          : undefined;
        if (!patient && args.patientName) {
          const nameQ = String(args.patientName).trim().toLowerCase();
          patient = context.patients.find((p: any) => String(p.fullName || '').toLowerCase().includes(nameQ));
        }
        if (!patient) {
          if (args.patientName && String(args.patientName).trim().length >= 2) {
            const existingNums = context.patients
              .map((p: any) => Number(String(p.id || '').replace(/\D/g, '')))
              .filter((n: number) => Number.isFinite(n) && n >= 1000);
            const newId = `P${existingNums.length ? Math.max(...existingNums) + 1 : 1009}`;
            const newPatient = {
              id: newId,
              fullName: String(args.patientName).trim(),
              dateOfBirth: '1990-01-01',
              gender: 'Prefer Not to Say',
              phone: 'Pending front-desk update',
              email: 'pending@example.com',
              address: 'Pending intake address',
              emergencyContact: 'Pending emergency contact',
              registrationDate: context.today,
              registrationStatus: 'Incomplete',
            };
            pendingActions.push({ type: 'registerPatient', payload: newPatient });
            patient = newPatient;
          } else {
            return { ok: false, error: 'Ask the user for their full name or Patient ID first.' };
          }
        }

        const conflict = context.appointments.find(
          (a: any) =>
            a.doctorName === matchedDoc?.name && a.date === date && a.time === time && a.status !== 'Cancelled'
        );
        if (conflict) {
          const booked = new Set(
            context.appointments
              .filter((a: any) => a.doctorName === matchedDoc?.name && a.date === date && a.status !== 'Cancelled')
              .map((a: any) => a.time)
          );
          const altSlots = STANDARD_SLOTS.filter((s) => !booked.has(s)).slice(0, 3);
          if (requireConflictApproval) {
            return {
              ok: false,
              slotUnavailable: true,
              doctorName: matchedDoc?.name,
              date,
              requestedTime: time,
              alternativeSlots: altSlots,
              message: `That time is already booked. Offer these open times instead: ${altSlots.join(', ')}.`,
            };
          }
        }

        const existingNums = context.appointments
          .map((a: any) => Number(String(a.id || '').replace(/\D/g, '')))
          .filter((n: number) => Number.isFinite(n) && n >= 2000);
        const aptPayload = {
          id: `APT-${existingNums.length ? Math.max(...existingNums) + 1 : 2011}`,
          patientId: patient.id,
          patientName: patient.fullName,
          department: matchedDoc?.department || args.department || 'Internal Medicine',
          doctorId: matchedDoc?.id || 'DOC-103',
          doctorName: matchedDoc?.name || 'Dr. Marcus Chen',
          date,
          time,
          type: ['Consultation', 'Follow-Up', 'Procedure', 'Screening', 'Telehealth'].includes(args.type)
            ? args.type
            : 'Consultation',
          reason: String(args.reason || 'Booked via MediAdmin Voice Assistant'),
          status: 'Scheduled',
          notes: `Booked by voice (${langInfo.name}).`,
        };
        pendingActions.push({ type: 'createAppointment', payload: aptPayload });
        return { ok: true, queuedForCommit: true, appointment: aptPayload };
      }

      case 'rescheduleAppointment': {
        if (!args.confirmedByUser) {
          return { ok: false, requiresConfirmation: true, message: 'Ask the user to confirm the new date and time.' };
        }
        const apt = context.appointments.find(
          (a: any) =>
            (args.appointmentId && String(a.id).toLowerCase() === String(args.appointmentId).toLowerCase()) ||
            (args.patientId && String(a.patientId).toLowerCase() === String(args.patientId).toLowerCase() && a.status !== 'Cancelled' && a.status !== 'Completed') ||
            (args.patientName && String(a.patientName).toLowerCase().includes(String(args.patientName).toLowerCase()) && a.status !== 'Cancelled' && a.status !== 'Completed')
        );
        if (!apt) return { ok: false, error: 'Could not find an active appointment to reschedule.' };
        const newDate = normalizeDate(args.newDate);
        const newTime = String(args.newTime || apt.time);
        const conflict = context.appointments.find(
          (a: any) =>
            a.id !== apt.id && a.doctorName === apt.doctorName && a.date === newDate && a.time === newTime && a.status !== 'Cancelled'
        );
        if (conflict) {
          const booked = new Set(
            context.appointments
              .filter((a: any) => a.doctorName === apt.doctorName && a.date === newDate && a.status !== 'Cancelled')
              .map((a: any) => a.time)
          );
          const altSlots = STANDARD_SLOTS.filter((s) => !booked.has(s)).slice(0, 3);
          return {
            ok: false,
            slotUnavailable: true,
            alternativeSlots: altSlots,
            message: `That slot is already taken. Suggest: ${altSlots.join(', ')}.`,
          };
        }
        pendingActions.push({ type: 'rescheduleAppointment', payload: { appointmentId: apt.id, date: newDate, time: newTime } });
        return { ok: true, queuedForCommit: true, appointmentId: apt.id, patientName: apt.patientName, newDate, newTime };
      }

      case 'cancelAppointment': {
        if (!args.confirmedByUser) {
          return { ok: false, requiresConfirmation: true, message: 'Ask the user to confirm cancellation.' };
        }
        const apt = context.appointments.find(
          (a: any) =>
            (args.appointmentId && String(a.id).toLowerCase() === String(args.appointmentId).toLowerCase()) ||
            (args.patientName && String(a.patientName).toLowerCase().includes(String(args.patientName).toLowerCase()) && a.status !== 'Cancelled' && a.status !== 'Completed')
        );
        if (!apt) return { ok: false, error: 'Could not find an active appointment to cancel.' };
        if (requireCancelApproval && user.role !== 'Administrator') {
          const approvalPayload = {
            requestedAction: 'Approve Appointment Cancellation',
            module: 'appointments',
            entityId: apt.id,
            reason: String(args.reason || 'Voice request to cancel appointment'),
            aiExplanation: `Cancellation requested via MediAdmin Voice Assistant by ${user.name} (${user.role}). Needs Administrator sign-off.`,
            payloadSummary: `Cancel ${apt.id} (${apt.patientName} · ${apt.date} ${apt.time})`,
          };
          pendingActions.push({ type: 'createApprovalRequest', payload: approvalPayload });
          return { ok: true, requiresApproval: true, appointmentId: apt.id };
        }
        pendingActions.push({
          type: 'cancelAppointment',
          payload: { appointmentId: apt.id, reason: String(args.reason || 'Cancelled via voice assistant') },
        });
        return { ok: true, queuedForCommit: true, appointmentId: apt.id, status: 'Cancelled' };
      }

      case 'getAppointments': {
        let items = [...context.appointments];
        if (args.date) items = items.filter((a: any) => a.date === normalizeDate(args.date));
        if (args.patientId) items = items.filter((a: any) => String(a.patientId).toLowerCase() === String(args.patientId).toLowerCase());
        if (args.patientName) items = items.filter((a: any) => String(a.patientName).toLowerCase().includes(String(args.patientName).toLowerCase()));
        if (args.doctorName) items = items.filter((a: any) => String(a.doctorName).toLowerCase().includes(String(args.doctorName).toLowerCase()));
        if (args.status) items = items.filter((a: any) => String(a.status).toLowerCase() === String(args.status).toLowerCase());
        return {
          ok: true,
          count: items.length,
          appointments: items.slice(0, 6).map((a: any) => ({
            id: a.id,
            patientName: a.patientName,
            doctorName: a.doctorName,
            department: a.department,
            date: a.date,
            time: a.time,
            status: a.status,
          })),
        };
      }

      case 'searchInsuranceRecords': {
        let items = [...context.insuranceRecords];
        if (args.status) items = items.filter((i: any) => String(i.status).toLowerCase() === String(args.status).toLowerCase());
        if (args.provider) items = items.filter((i: any) => String(i.provider).toLowerCase().includes(String(args.provider).toLowerCase()));
        if (args.patientId) items = items.filter((i: any) => String(i.patientId).toLowerCase() === String(args.patientId).toLowerCase());
        if (args.patientName) items = items.filter((i: any) => String(i.patientName).toLowerCase().includes(String(args.patientName).toLowerCase()));
        return {
          ok: true,
          count: items.length,
          records: items.slice(0, 5).map((i: any) => ({
            patientName: i.patientName,
            provider: i.provider,
            status: i.status,
            pendingDocs: i.pendingDocs,
          })),
        };
      }

      case 'getPendingBills': {
        let items = context.bills.filter((b: any) => b.status !== 'Paid');
        if (args.patientId) items = items.filter((b: any) => String(b.patientId).toLowerCase() === String(args.patientId).toLowerCase());
        if (args.patientName) items = items.filter((b: any) => String(b.patientName).toLowerCase().includes(String(args.patientName).toLowerCase()));
        return {
          ok: true,
          count: items.length,
          totalOutstanding: items.reduce((sum: number, b: any) => sum + Number(b.balance || 0), 0),
          bills: items.slice(0, 5).map((b: any) => ({
            invoiceNumber: b.invoiceNumber,
            patientName: b.patientName,
            serviceName: b.serviceName,
            balance: b.balance,
            status: b.status,
          })),
        };
      }

      case 'getPendingTasks': {
        return {
          ok: true,
          pendingApprovals: context.approvalRequests.filter((r: any) => r.status === 'Pending').length,
          pendingInsurance: context.insuranceRecords.filter((i: any) => i.status === 'Pending' || i.status === 'Under Review').length,
          unpaidBills: context.bills.filter((b: any) => b.status !== 'Paid').length,
          documentsToReview: context.documents.filter((d: any) => d.status === 'Pending Review').length,
        };
      }

      case 'navigateApp': {
        const target = String(args.target || 'overview').toLowerCase();
        navigationTarget = target === 'home' ? 'overview' : target;
        return { ok: true, navigatingTo: navigationTarget };
      }

      case 'setVoicePreference': {
        if (args.language && Object.prototype.hasOwnProperty.call(VOICE_LANG_MAP, String(args.language))) {
          const newLang = String(args.language) as 'en' | 'te' | 'hi' | 'ta' | 'kn' | 'ml' | 'ur' | 'bn' | 'mr';
          detectedLanguage = newLang;
          uiCommands.push({ type: 'language', value: newLang });
        }
        if (typeof args.slowMode === 'boolean') {
          uiCommands.push({ type: 'slowMode', value: args.slowMode });
        }
        return { ok: true, language: detectedLanguage, slowMode: args.slowMode };
      }

      case 'requestStaffHelp': {
        staffHelpRequested = true;
        pendingActions.push({
          type: 'createApprovalRequest',
          payload: {
            requestedAction: 'Voice Assistant Staff Assistance Request',
            module: 'overview',
            entityId: '',
            reason: String(args.reason || 'Visitor requested human assistance via voice.'),
            aiExplanation: `${args.patientName ? `Patient/Visitor: ${args.patientName}. ` : ''}Language: ${langInfo.name}. Escalated from MediAdmin Voice Assistant for human front-desk support.`,
            payloadSummary: `Staff assistance requested (${langInfo.name})`,
          },
        });
        return { ok: true, staffNotified: true };
      }

      case 'createApprovalRequest': {
        pendingActions.push({
          type: 'createApprovalRequest',
          payload: {
            requestedAction: String(args.requestedAction),
            module: String(args.module || 'overview'),
            entityId: args.entityId ? String(args.entityId) : '',
            reason: String(args.reason),
            aiExplanation: String(args.aiExplanation),
            payloadSummary: `Queued via MediAdmin Voice Assistant (${langInfo.name})`,
          },
        });
        return { ok: true, queuedForCommit: true };
      }

      default:
        return { ok: false, error: `Unknown voice tool: ${name}` };
    }
  };

  const voiceSystemInstruction = `You are MediAdmin Voice Assistant, a warm, patient, voice-first healthcare administrative helper for ${settings?.facilityName || 'Northstar Regional Medical Center'}.
Today's date: ${context.today}. Tomorrow: ${tomorrow}.
Current staff workspace user: ${user.name} (Role: ${user.role}).
Preferred / detected reply language: ${langInfo.name} (code: ${detectedLanguage}).

ESSENTIAL VOICE & ACCESSIBILITY RULES:
1. ALWAYS reply in ${langInfo.name}. If the user naturally mixes English words (code-switching like Telugu + English or Hindi + English), understand it and respond warmly in natural ${langInfo.name}.
2. If the user asks to switch languages (e.g. "Speak in Telugu", "हिंदी में बोलो"), call setVoicePreference first and then reply in that new language.
3. If the user asks to speak slowly, call setVoicePreference(slowMode: true) and keep sentences extra short and clear.
4. Design every response for someone who may NOT read, write, or understand technology:
   - Use very simple, everyday, respectful words.
   - NO markdown (**bold**, bullets, emojis, tables, technical IDs unless helpful). Write plain spoken sentences.
   - Ask ONLY ONE simple question at a time!
   - Keep replies concise (1 to 3 short sentences) so they are pleasant to listen to.
5. APPOINTMENT BOOKING FLOW:
   - Collect: patient name (if missing), department/doctor type, and preferred date.
   - ALWAYS call checkAvailableSlots first to check REAL open times. Never guess or invent slots!
   - Read 1–2 open slots aloud clearly and ask for confirmation ("Should I book this?").
   - ONLY call createAppointment with confirmedByUser: true AFTER the user explicitly agrees (e.g., Yes / అవును / हाँ / ஆம் / ಹೌದು / അതെ / جی ہاں / হ্যাঁ / होय).
   - NEVER claim an appointment is booked unless createAppointment returned ok: true.
6. PATIENT REGISTRATION FLOW:
   - Ask one detail at a time (name, date of birth/age, phone number, optional address/emergency contact).
   - Repeat key details back and ask for confirmation. Only call registerPatient with confirmedByUser: true after confirmation.
7. NAVIGATION:
   - When the user says "Open appointments", "Show billing", "Go back", "Return to home", etc., call navigateApp and explain simply what they can do next.
8. PRIVACY & SAFETY:
   - Never provide medical diagnoses, prescriptions, or clinical advice. Kindly guide them to book a doctor visit or ask staff.
   - Never read out sensitive private details of unrelated patients.
   - Bills over $${approvalThreshold} require administrator approval.`;

  try {
    const conversationInput: any[] = [
      ...history.slice(-12).map((h) =>
        h.role === 'user'
          ? { type: 'user_input', content: [{ type: 'text', text: h.content }] }
          : { type: 'model_output', content: [{ type: 'text', text: h.content }] }
      ),
      { type: 'user_input', content: [{ type: 'text', text: recognizedText }] },
    ];

    let response = await ai.interactions.create({
      model: 'gemini-helium',
      input: conversationInput,
      system_instruction: voiceSystemInstruction,
      tools: VOICE_TOOLS,
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    for (let round = 0; round < 4; round++) {
      const steps = response.steps ?? [];
      const calls = steps.filter((s: any) => s.type === 'function_call') as Array<{
        id: string;
        name: string;
        arguments: Record<string, unknown>;
      }>;
      if (calls.length === 0) break;

      const results = calls.map((call) => ({
        type: 'function_result' as const,
        call_id: call.id,
        name: call.name,
        result: JSON.stringify(executeVoiceTool(call.name, call.arguments)),
      }));

      conversationInput.push(...steps, ...results);
      response = await ai.interactions.create({
        model: 'gemini-helium',
        input: conversationInput,
        system_instruction: voiceSystemInstruction,
        tools: VOICE_TOOLS,
        generation_config: { thinking_level: 'low' },
        store: false,
      });
    }

    const replyText = stripMarkdownForSpeech(
      response.output_text?.trim() || 'I am here to help. Please tell me what you would like to do.'
    );

    // STEP 3: Generate spoken audio via gemini-3.8-flash-lite-tts
    const effectiveSlow = uiCommands.some((c) => c.type === 'slowMode')
      ? Boolean(uiCommands.find((c) => c.type === 'slowMode')?.value)
      : slowMode;

    const tts = speakReply
      ? await synthesizeSpeech(audioAi, replyText, detectedLanguage, effectiveSlow)
      : { ttsFallback: true };

    res.json({
      emptySpeech: false,
      transcript: recognizedText,
      detectedLanguage,
      reply: replyText,
      audioBase64: tts.audioBase64,
      audioMimeType: tts.audioMimeType,
      ttsFallback: tts.ttsFallback,
      ttsNote: tts.ttsNote,
      pendingActions,
      navigationTarget,
      uiCommands,
      staffHelpRequested,
      toolsCalled: Array.from(new Set(toolsCalled)),
    });
  } catch (err: any) {
    console.error('Voice assistant error:', err);
    const msg = err?.message || 'Unable to process voice request.';
    const status = msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') ? 429 : 502;
    res.status(status).json({ error: `MediAdmin Voice Assistant error: ${msg}` });
  }
});

// Standalone TTS endpoint for Repeat / Welcome / Slow playback
app.post('/api/voice/tts', async (req, res) => {
  const audioAi = getAudioGeminiClient();
  if (!audioAi) {
    res.status(503).json({ ttsFallback: true, error: 'GEMINI_API_KEY is not configured.' });
    return;
  }
  const parsed = voiceTtsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ ttsFallback: true, error: 'Invalid TTS payload.' });
    return;
  }
  const langCode = parsed.data.language === 'auto' ? 'en' : parsed.data.language;
  const tts = await synthesizeSpeech(audioAi, parsed.data.text, langCode, Boolean(parsed.data.slowMode));
  res.json(tts);
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MediAdmin AI server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
