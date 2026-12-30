import type { CoachDialect, CoachPersona, VoiceCall } from '@/api/types';

export const PERSONA_LABELS: Record<CoachPersona, string> = {
  supportive: 'Supportive',
  drill_sergeant: 'Drill sergeant',
  sarcastic_friend: 'Sarcastic friend',
};

export const PERSONA_HINTS: Record<CoachPersona, string> = {
  supportive: 'Warm and encouraging. Celebrates small wins and ends with one next step.',
  drill_sergeant: 'Direct and demanding of follow-through. Critiques behaviour, never the person.',
  sarcastic_friend: 'Playful and a little cheeky, like a friend who knows you well.',
};

export const DIALECT_LABELS: Record<CoachDialect, string> = {
  egyptian: 'Egyptian Arabic',
  gulf: 'Gulf Arabic',
  msa: 'Modern Standard Arabic',
};

export const INTENSITY_LABELS = ['Off', 'Light', 'Playful', 'Spicy'] as const;

export const INTENSITY_HINTS = [
  'No teasing. The coach stays constructive.',
  'Light playful teasing, always followed by encouragement.',
  'Sharper teasing about missed logs or skipped sessions.',
  'Maximum permitted teasing about behaviour and follow-through.',
] as const;

export const CALL_STATUS_LABELS: Record<string, string> = {
  scheduled: 'Scheduled',
  ringing: 'Ringing',
  in_progress: 'In progress',
  completed: 'Completed',
  missed: 'Missed',
  declined: 'Declined',
  failed: 'Failed',
  cancelled: 'Cancelled',
};

export const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export function personaLabel(persona: CoachPersona | string | null | undefined) {
  return PERSONA_LABELS[persona as CoachPersona] ?? 'Supportive';
}

export function dialectLabel(dialect: CoachDialect | string | null | undefined) {
  return DIALECT_LABELS[dialect as CoachDialect] ?? 'Egyptian Arabic';
}

export function intensityLabel(intensity: number | null | undefined) {
  const value = Math.max(0, Math.min(3, Math.round(intensity ?? 0)));
  return INTENSITY_LABELS[value];
}

export function callStatusLabel(status: string | null | undefined) {
  return CALL_STATUS_LABELS[status ?? ''] ?? 'Call';
}

export function isLiveCall(status: string | null | undefined) {
  return status === 'scheduled' || status === 'ringing';
}

/** A scheduled call shows its planned time; a finished call shows when it started. */
export function callWhen(call: Pick<VoiceCall, 'scheduled_for' | 'started_at' | 'created_at'>) {
  const iso = call.started_at ?? call.scheduled_for ?? call.created_at;
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatDuration(seconds: number | null | undefined) {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return '';
  const whole = Math.floor(seconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const secs = whole % 60;
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return `${minutes}:${String(secs).padStart(2, '0')}`;
}

export function scheduleSummary(days: number[] | null | undefined, time: string | null | undefined, timezone?: string | null) {
  const picked = [...new Set(days ?? [])].sort((a, b) => a - b);
  if (!picked.length) return 'No reminder days set';
  const labels =
    picked.length === 7
      ? ['Every day']
      : picked.map((day) => WEEKDAY_LABELS[day - 1]).filter(Boolean);
  const at = time ? ` at ${time}` : '';
  const zone = timezone ? ` (${timezone})` : '';
  return `${labels.join(', ')}${at}${zone}`;
}

export function deviceTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/** Accept `H:MM` as well as `HH:MM`; the backend stores `HH:MM`. */
export function normalizeTime(value: string) {
  const trimmed = value.trim();
  return /^\d:\d{2}$/.test(trimmed) ? `0${trimmed}` : trimmed;
}

export function timeIsValid(value: string) {
  if (!value.trim()) return true;
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(normalizeTime(value));
}
