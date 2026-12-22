import { APPOINTMENT_SLOTS, type Appointment, type Department, type Doctor } from '../types';

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export type WeekdayShort = (typeof WEEKDAYS)[number];

const JS_DAY_TO_SHORT: WeekdayShort[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_INDEX: Record<WeekdayShort, number> = {
  Mon: 0,
  Tue: 1,
  Wed: 2,
  Thu: 3,
  Fri: 4,
  Sat: 5,
  Sun: 6,
};

export function isDepartmentActive(dept: Department): boolean {
  return String(dept.status ?? 'Active').trim().toLowerCase() !== 'inactive';
}

export function isDoctorActive(doc: Doctor): boolean {
  if (doc.isActive === false) return false;
  if (doc.status === 'Inactive' || doc.status === 'On Leave') return false;
  return true;
}

export function doctorMatchesDepartment(
  doc: Doctor,
  department: Department | null | undefined,
  fallbackDeptId?: string,
  fallbackDeptName?: string
): boolean {
  if (department) {
    if (doc.departmentId && doc.departmentId.trim()) {
      return doc.departmentId.trim() === department.id.trim();
    }
    return doc.department.trim().toLowerCase() === department.name.trim().toLowerCase();
  }
  if (fallbackDeptId && doc.departmentId && doc.departmentId.trim()) {
    return doc.departmentId.trim() === fallbackDeptId.trim();
  }
  if (fallbackDeptName && !doc.departmentId) {
    return doc.department.trim().toLowerCase() === fallbackDeptName.trim().toLowerCase();
  }
  return false;
}

export function getWeekdayForDate(dateISO: string): WeekdayShort | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) return null;
  const d = new Date(`${dateISO}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  return JS_DAY_TO_SHORT[d.getUTCDay()] || null;
}

/**
 * Parses legacy human-readable availability strings like "Mon–Fri · 08:30–16:30"
 * or "Mon, Wed, Fri · 09:30–16:30" when structured fields aren't yet populated.
 */
export function parseLegacyAvailability(availability?: string): {
  days: WeekdayShort[];
  start: string;
  end: string;
} {
  const defaultResult = {
    days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] as WeekdayShort[],
    start: '08:30',
    end: '16:30',
  };
  if (!availability) return defaultResult;

  const days = new Set<WeekdayShort>();
  const normalized = availability.replace(/–|—/g, '-');

  const rangeMatch = normalized.match(/\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s*-\s*(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b/i);
  if (rangeMatch) {
    const startIdx = DAY_INDEX[capitalizeDay(rangeMatch[1])];
    const endIdx = DAY_INDEX[capitalizeDay(rangeMatch[2])];
    if (startIdx <= endIdx) {
      for (let i = startIdx; i <= endIdx; i++) days.add(WEEKDAYS[i]);
    } else {
      for (let i = startIdx; i < 7; i++) days.add(WEEKDAYS[i]);
      for (let i = 0; i <= endIdx; i++) days.add(WEEKDAYS[i]);
    }
  } else {
    const singles = normalized.match(/\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b/gi);
    if (singles) singles.forEach((s) => days.add(capitalizeDay(s)));
  }

  const timeMatch = normalized.match(/(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/);
  const start = timeMatch ? padTime(timeMatch[1]) : defaultResult.start;
  const end = timeMatch ? padTime(timeMatch[2]) : defaultResult.end;

  return {
    days: days.size > 0 ? WEEKDAYS.filter((d) => days.has(d)) : defaultResult.days,
    start,
    end,
  };
}

function capitalizeDay(raw: string): WeekdayShort {
  const lower = raw.slice(0, 3).toLowerCase();
  const map: Record<string, WeekdayShort> = {
    mon: 'Mon',
    tue: 'Tue',
    wed: 'Wed',
    thu: 'Thu',
    fri: 'Fri',
    sat: 'Sat',
    sun: 'Sun',
  };
  return map[lower] || 'Mon';
}

function padTime(t: string): string {
  const [h, m] = t.split(':');
  return `${String(Number(h) || 0).padStart(2, '0')}:${String(Number(m) || 0).padStart(2, '0')}`;
}

export function getDoctorSchedule(doc: Doctor): {
  days: WeekdayShort[];
  start: string;
  end: string;
  durationMinutes: number;
} {
  const legacy = parseLegacyAvailability(doc.availability);
  const days =
    doc.availableDays && doc.availableDays.length > 0
      ? WEEKDAYS.filter((d) => doc.availableDays!.includes(d))
      : legacy.days;
  const start = doc.workingHoursStart && /^\d{2}:\d{2}$/.test(doc.workingHoursStart)
    ? doc.workingHoursStart
    : legacy.start;
  const end = doc.workingHoursEnd && /^\d{2}:\d{2}$/.test(doc.workingHoursEnd)
    ? doc.workingHoursEnd
    : legacy.end;
  const durationMinutes =
    doc.appointmentDuration && doc.appointmentDuration >= 10 && doc.appointmentDuration <= 120
      ? Math.round(doc.appointmentDuration)
      : 30;
  return { days, start, end, durationMinutes };
}

export function formatAvailabilitySummary(
  availableDays: string[],
  start: string,
  end: string
): string {
  const ordered = WEEKDAYS.filter((d) => availableDays.includes(d));
  if (ordered.length === 0) return 'No active days';
  const indices = ordered.map((d) => DAY_INDEX[d]);
  const isContiguous =
    ordered.length >= 3 &&
    indices.every((val, idx) => idx === 0 || val === indices[idx - 1] + 1);
  const dayLabel = isContiguous
    ? `${ordered[0]}–${ordered[ordered.length - 1]}`
    : ordered.join(', ');
  return `${dayLabel} · ${start}–${end}`;
}

export function isDoctorAvailableOnDate(
  doc: Doctor,
  dateISO: string
): { available: boolean; reason?: string } {
  if (doc.isActive === false || doc.status === 'Inactive') {
    return { available: false, reason: 'Doctor account is inactive.' };
  }
  if (doc.status === 'On Leave') {
    return { available: false, reason: 'Doctor is currently on leave.' };
  }
  const day = getWeekdayForDate(dateISO);
  if (!day) {
    return { available: true };
  }
  const schedule = getDoctorSchedule(doc);
  if (schedule.days.length === 0) {
    return { available: false, reason: 'Doctor has no working days configured.' };
  }
  if (!schedule.days.includes(day)) {
    return {
      available: false,
      reason: `Not scheduled on ${day}. Available days: ${schedule.days.join(', ')}.`,
    };
  }
  return { available: true };
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

function fromMinutes(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function generateDoctorSlotsForDate(
  doc: Doctor | null | undefined,
  dateISO: string,
  appointments: Appointment[],
  excludeAppointmentId?: string
): {
  available: boolean;
  unavailableReason?: string;
  slots: string[];
  bookedSlots: Set<string>;
  openSlots: string[];
  durationMinutes: number;
  workingHoursLabel: string;
} {
  if (!doc) {
    return {
      available: false,
      unavailableReason: 'Select a department and doctor to view available time slots.',
      slots: [],
      bookedSlots: new Set<string>(),
      openSlots: [],
      durationMinutes: 30,
      workingHoursLabel: '',
    };
  }

  const availCheck = isDoctorAvailableOnDate(doc, dateISO);
  const schedule = getDoctorSchedule(doc);
  const workingHoursLabel = formatAvailabilitySummary(schedule.days, schedule.start, schedule.end);

  const bookedSlots = new Set<string>(
    appointments
      .filter((a) => {
        if (a.id === excludeAppointmentId) return false;
        if (a.date !== dateISO) return false;
        if (a.status === 'Cancelled') return false;
        if (a.doctorId && doc.id) return a.doctorId === doc.id;
        return a.doctorName === doc.name;
      })
      .map((a) => a.time)
  );

  if (!availCheck.available) {
    return {
      available: false,
      unavailableReason: availCheck.reason,
      slots: [],
      bookedSlots,
      openSlots: [],
      durationMinutes: schedule.durationMinutes,
      workingHoursLabel,
    };
  }

  const startMin = toMinutes(schedule.start);
  const endMin = toMinutes(schedule.end);
  const slots: string[] = [];

  if (endMin > startMin && schedule.durationMinutes > 0) {
    for (let t = startMin; t + schedule.durationMinutes <= endMin; t += schedule.durationMinutes) {
      // Standard midday break between 12:00 and 13:00 unless doctor only works inside noon window
      if (t >= 12 * 60 && t < 13 * 60 && endMin > 13 * 60 && startMin < 12 * 60) continue;
      slots.push(fromMinutes(t));
    }
  } else {
    slots.push(...APPOINTMENT_SLOTS);
  }

  const openSlots = slots.filter((s) => !bookedSlots.has(s));

  return {
    available: true,
    slots,
    bookedSlots,
    openSlots,
    durationMinutes: schedule.durationMinutes,
    workingHoursLabel,
  };
}

export const APPOINTMENT_STATUS_FILTER_OPTIONS = [
  'Pending',
  'Confirmed',
  'Completed',
  'Cancelled',
  'Rejected',
] as const;

export type AppointmentStatusFilter = 'All' | (typeof APPOINTMENT_STATUS_FILTER_OPTIONS)[number];

export function formatDoctorOptionLabel(doc: Pick<Doctor, 'name' | 'department' | 'specialty'>): string {
  const name = doc.name.trim();
  const dept = (doc.department || '').trim();
  const spec = (doc.specialty || '').trim();
  if (dept && spec) return `${name} – ${dept} · ${spec}`;
  if (dept) return `${name} – ${dept}`;
  if (spec) return `${name} · ${spec}`;
  return name;
}

export function appointmentMatchesDepartment(
  apt: Appointment,
  deptObj: Department | null | undefined,
  deptFilter: string
): boolean {
  if (!deptFilter || deptFilter === 'All') return true;
  if (deptObj) {
    if (apt.departmentId && apt.departmentId.trim()) {
      return apt.departmentId.trim() === deptObj.id.trim();
    }
    const aptDept = (apt.department || '').trim().toLowerCase();
    const targetName = deptObj.name.trim().toLowerCase();
    if (aptDept === targetName) return true;
    if (deptObj.id === 'DEPT-ENT' && aptDept === 'ent') return true;
    return false;
  }
  return (apt.departmentId || '') === deptFilter || (apt.department || '').trim().toLowerCase() === deptFilter.trim().toLowerCase();
}

export function appointmentMatchesDoctor(
  apt: Appointment,
  doctorObj: Doctor | null | undefined,
  doctorFilter: string
): boolean {
  if (!doctorFilter || doctorFilter === 'All') return true;
  if (doctorObj) {
    if (apt.doctorId && apt.doctorId.trim()) {
      return apt.doctorId.trim() === doctorObj.id.trim();
    }
    return apt.doctorName.trim().toLowerCase() === doctorObj.name.trim().toLowerCase();
  }
  return (apt.doctorId || '') === doctorFilter || apt.doctorName.trim().toLowerCase() === doctorFilter.trim().toLowerCase();
}

export function appointmentMatchesStatus(apt: Appointment, statusFilter: string): boolean {
  if (!statusFilter || statusFilter === 'All') return true;
  if (statusFilter === 'Pending') {
    return apt.status === 'Pending' || apt.status === 'Scheduled' || apt.status === 'Rescheduled';
  }
  return apt.status === statusFilter;
}

export function filterAppointments(
  appointments: Appointment[],
  departments: Department[],
  doctors: Doctor[],
  filters: {
    search?: string;
    deptFilter?: string;
    doctorFilter?: string;
    statusFilter?: string;
  }
): Appointment[] {
  const deptFilter = filters.deptFilter || 'All';
  const doctorFilter = filters.doctorFilter || 'All';
  const statusFilter = filters.statusFilter || 'All';
  const q = (filters.search || '').trim().toLowerCase();

  const deptObj =
    deptFilter !== 'All'
      ? departments.find(
          (d) =>
            d.id === deptFilter ||
            d.name.trim().toLowerCase() === deptFilter.trim().toLowerCase()
        ) || null
      : null;

  const doctorObj =
    doctorFilter !== 'All'
      ? doctors.find((d) => d.id === doctorFilter || d.name === doctorFilter) || null
      : null;

  return appointments
    .filter((a) => {
      if (!appointmentMatchesDepartment(a, deptObj, deptFilter)) return false;
      if (!appointmentMatchesDoctor(a, doctorObj, doctorFilter)) return false;
      if (!appointmentMatchesStatus(a, statusFilter)) return false;
      if (!q) return true;
      return (
        a.id.toLowerCase().includes(q) ||
        a.patientName.toLowerCase().includes(q) ||
        a.patientId.toLowerCase().includes(q) ||
        a.doctorName.toLowerCase().includes(q) ||
        a.department.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
}

