import { num } from '@/lib/util';

export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export const MEALS: { key: Meal; label: string }[] = [
  { key: 'breakfast', label: 'Breakfast' },
  { key: 'lunch', label: 'Lunch' },
  { key: 'dinner', label: 'Dinner' },
  { key: 'snack', label: 'Snacks' },
];

export type User = { id: number | string; name?: string; email: string; [k: string]: any };

export type FoodServing = {
  id: string;
  label: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  grams?: number | null;
  isDefault?: boolean;
};

export type Food = {
  id: string | number;
  name: string;
  brand?: string;
  serving: string;
  servingId?: string;
  servings?: FoodServing[];
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  verified: boolean;
  barcode?: string;
  isCustom?: boolean;
};

/** Map the API food shape. Nutrients live on each serving, not on the food row. */
export function toFood(r: any): Food {
  const servings: FoodServing[] = (r.servings ?? []).map((s: any) => ({
    id: String(s.id),
    label: s.label ?? '1 serving',
    kcal: num(s, ['kcal', 'calories']) ?? 0,
    protein: num(s, ['protein_g', 'protein']) ?? 0,
    carbs: num(s, ['carbs_g', 'carbs']) ?? 0,
    fat: num(s, ['fat_g', 'fat']) ?? 0,
    grams: num(s, ['grams']) ?? null,
    isDefault: Boolean(s.is_default),
  }));

  const defaultServing = servings.find((s) => s.isDefault) ?? servings[0];

  return {
    id: r.id,
    name: r.name ?? r.title ?? 'Food',
    brand: r.brand ?? undefined,
    serving:
      defaultServing?.label ??
      r.serving_label ??
      r.serving ??
      (r.serving_size ? `${r.serving_size} ${r.serving_unit ?? 'g'}` : '1 serving'),
    servingId: defaultServing?.id,
    servings,
    kcal: defaultServing?.kcal ?? num(r, ['calories', 'kcal', 'energy_kcal']) ?? 0,
    protein: defaultServing?.protein ?? num(r, ['protein', 'protein_g']) ?? 0,
    carbs: defaultServing?.carbs ?? num(r, ['carbs', 'carbs_g', 'carbohydrates']) ?? 0,
    fat: defaultServing?.fat ?? num(r, ['fat', 'fat_g']) ?? 0,
    verified: Boolean(r.is_verified ?? r.verified ?? false),
    barcode: r.barcode ?? undefined,
    isCustom: Boolean(r.is_custom ?? (r.owner_id != null && r.source === 'custom')),
  };
}

/** The same food with one serving selected; used by the serving picker. */
export function withServing(food: Food, serving: FoodServing): Food {
  return {
    ...food,
    serving: serving.label,
    servingId: serving.id,
    kcal: serving.kcal,
    protein: serving.protein,
    carbs: serving.carbs,
    fat: serving.fat,
  };
}

// ---------- Voice coach (VOICE-COACH-1) ----------
export type CoachPersona = 'supportive' | 'drill_sergeant' | 'sarcastic_friend';
export type CoachDialect = 'egyptian' | 'gulf' | 'msa';

/** `GET/PUT /coach/preferences`. `consent_roasting` is write-only. */
export type CoachPreferences = {
  id: string;
  enabled: boolean;
  persona: CoachPersona;
  roast_intensity: number;
  dialect: CoachDialect;
  call_days: number[];
  call_time: string | null;
  timezone: string;
  voice_id: string | null;
  off_limits_topics: string[];
  consent_roasting: boolean;
  consent_roasting_at: string | null;
  updated_at: string | null;
};

export type CoachPreferencesInput = {
  enabled?: boolean;
  persona?: CoachPersona;
  roast_intensity?: number;
  dialect?: CoachDialect;
  call_days?: number[];
  call_time?: string | null;
  timezone?: string;
  voice_id?: string | null;
  off_limits_topics?: string[];
  consent_roasting?: boolean;
};

export type VoiceCallStatus =
  | 'scheduled'
  | 'ringing'
  | 'in_progress'
  | 'completed'
  | 'missed'
  | 'declined'
  | 'failed'
  | 'cancelled';

/** One row from `GET /voice-calls` (transcripts are intentionally omitted). */
export type VoiceCall = {
  id: string;
  status: VoiceCallStatus | string;
  scheduled_for: string | null;
  started_at: string | null;
  ended_at: string | null;
  duration_s: number | null;
  el_conversation_id: string | null;
  adherence_score: number | null;
  roast_level: number | null;
  summary?: string | null;
  safety_flag: boolean;
  created_at: string;
  reused?: boolean;
};

/** One speaker turn stored by the post-call webhook. */
export type VoiceCallTranscriptTurn = {
  role: string;
  text: string;
  time_in_call_secs?: number;
};

/** Post-call memory extracted by ElevenLabs (VOICE-COACH-3). */
export type VoiceCallExtracted = {
  promises: string[];
  excuses: string[];
  mood: string | null;
  next_goal: string | null;
};

/** Full result of `GET /voice-calls/{id}` (summary screen). */
export type VoiceCallDetail = VoiceCall & {
  transcript: VoiceCallTranscriptTurn[];
  extracted: VoiceCallExtracted;
};

export type PushTokenType = 'fcm' | 'apns' | 'expo';

/** `POST /devices` response (VOICE-COACH-2 push destination). */
export type RegisteredDevice = {
  id: string;
  push_token: string;
  platform: string;
  token_type: PushTokenType;
  voip_token: string | null;
  reminders: Record<string, unknown>;
  created_at: string | null;
  updated_at: string | null;
};

/** The ElevenLabs bootstrap from `POST /voice-calls/{id}/session`. */
export type VoiceCallSession = {
  call_id: string;
  status: string;
  signed_url: string;
  conversation_token: string | null;
  dynamic_variables: Record<string, string>;
  overrides: {
    agent?: {
      prompt?: { prompt?: string };
      firstMessage?: string;
      language?: 'ar';
    };
    tts?: { voiceId?: string };
  };
  expires_at: string;
};
