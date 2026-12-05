import React, { useState } from 'react';
import { Alert, Switch, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, ErrorState, Input, Screen, Skeleton, Txt } from '@/components/ui';
import { Chip, ChipRow } from '@/components/Choice';
import { getCoachPreferences, updateCoachPreferences } from '@/api/endpoints';
import type { CoachDialect, CoachPersona, CoachPreferences, CoachPreferencesInput } from '@/api/types';
import { ApiError } from '@/api/client';
import {
  DIALECT_LABELS,
  INTENSITY_HINTS,
  INTENSITY_LABELS,
  PERSONA_HINTS,
  PERSONA_LABELS,
  WEEKDAY_LABELS,
  deviceTimeZone,
  normalizeTime,
  timeIsValid,
} from '@/features/voice-coach/labels';
import { useTheme } from '@/theme/tokens';

type Draft = {
  enabled: boolean;
  persona: CoachPersona;
  intensity: number;
  consent: boolean;
  dialect: CoachDialect;
  days: number[];
  time: string;
  timezone: string;
  voiceId: string;
  topics: string;
};

function toDraft(p: CoachPreferences): Draft {
  return {
    enabled: p.enabled,
    persona: p.persona,
    intensity: Math.max(0, Math.min(3, p.roast_intensity)),
    consent: p.consent_roasting,
    dialect: p.dialect,
    days: p.call_days ?? [],
    time: p.call_time ?? '07:30',
    timezone: p.timezone || deviceTimeZone(),
    voiceId: p.voice_id ?? '',
    topics: (p.off_limits_topics ?? []).join(', '),
  };
}

export default function VoiceCoachSettings() {
  const router = useRouter();
  const qc = useQueryClient();
  const { c, spacing } = useTheme();
  const prefs = useQuery({ queryKey: ['coach', 'preferences'], queryFn: getCoachPreferences });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const save = useMutation({
    mutationFn: (body: CoachPreferencesInput) => updateCoachPreferences(body),
    onSuccess: (data) => {
      qc.setQueryData(['coach', 'preferences'], data);
      setDraft(toDraft(data));
      setFieldErrors({});
      setSaveError(null);
      setSaved(true);
    },
    onError: (e: Error) => {
      if (e instanceof ApiError) setFieldErrors(e.fields);
      setSaveError(e.message);
      setSaved(false);
    },
  });

  if (prefs.isLoading) {
    return (
      <Screen>
        <Button title="Back" variant="text" onPress={() => router.back()} style={{ alignSelf: 'flex-start' }} />
        <Txt variant="title">Voice coach settings</Txt>
        <Skeleton h={220} />
        <Skeleton h={160} />
      </Screen>
    );
  }

  if (prefs.isError) {
    return (
      <Screen>
        <Button title="Back" variant="text" onPress={() => router.back()} style={{ alignSelf: 'flex-start' }} />
        <Txt variant="title">Voice coach settings</Txt>
        <ErrorState message={(prefs.error as Error).message} onRetry={() => void prefs.refetch()} />
      </Screen>
    );
  }

  const d = draft ?? (prefs.data ? toDraft(prefs.data) : null);
  if (!d) return null;

  const update = (patch: Partial<Draft>) => {
    setSaved(false);
    setDraft({ ...d, ...patch });
  };

  const topics = [...new Set(d.topics.split(/[,\n]/).map((t) => t.trim()).filter(Boolean))];
  const topicsTooMany = topics.length > 20;
  const topicTooLong = topics.some((t) => t.length > 80);
  const voiceTooLong = d.voiceId.trim().length > 64;
  const timezoneMissing = d.timezone.trim().length === 0;
  const timeValid = timeIsValid(d.time);
  const canSave = timeValid && !topicsTooMany && !topicTooLong && !voiceTooLong && !timezoneMissing && !save.isPending;

  const chooseIntensity = (next: number) => {
    if (next <= 0) {
      update({ intensity: 0, consent: false });
      return;
    }
    if (d.consent || next <= d.intensity) {
      update({ intensity: next });
      return;
    }
    Alert.alert(
      'Allow playful roasting?',
      'The coach can tease you about missed logs or skipped sessions. It will never comment on your body, appearance, identity or mental health. You can turn this off at any time.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'I consent', onPress: () => update({ intensity: next, consent: true }) },
      ],
    );
  };

  const submit = () => {
    if (!canSave) return;
    setSaveError(null);
    setSaved(false);
    save.mutate({
      enabled: d.enabled,
      persona: d.persona,
      roast_intensity: d.intensity,
      dialect: d.dialect,
      call_days: [...new Set(d.days)].sort((a, b) => a - b),
      call_time: d.time.trim() ? normalizeTime(d.time) : null,
      timezone: d.timezone.trim(),
      voice_id: d.voiceId.trim() || null,
      off_limits_topics: topics,
      consent_roasting: d.intensity > 0 && d.consent,
    });
  };

  const fieldError = (key: string) =>
    fieldErrors[key]?.[0] ??
    Object.entries(fieldErrors).find(([name]) => name.startsWith(`${key}.`))?.[1]?.[0];

  return (
    <Screen>
      <Button title="Back" variant="text" onPress={() => router.back()} style={{ alignSelf: 'flex-start' }} />
      <Txt variant="title">Voice coach settings</Txt>
      <Txt variant="muted">Choose how your AI coach sounds, how hard it pushes, and when it is allowed to call.</Txt>

      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <Txt style={{ fontWeight: '600' }}>Voice coach</Txt>
            <Txt variant="muted">Allow the AI coach to call you and keep your settings.</Txt>
          </View>
          <Switch
            value={d.enabled}
            onValueChange={(enabled) => update({ enabled })}
            accessibilityLabel="Enable voice coach"
            trackColor={{ false: c.track, true: c.primary }}
            thumbColor={c.bg}
          />
        </View>

        <Txt variant="label">Persona</Txt>
        <ChipRow>
          {(Object.keys(PERSONA_LABELS) as CoachPersona[]).map((persona) => (
            <Chip
              key={persona}
              label={PERSONA_LABELS[persona]}
              selected={d.persona === persona}
              onPress={() => update({ persona })}
            />
          ))}
        </ChipRow>
        <Txt variant="muted">{PERSONA_HINTS[d.persona]}</Txt>

        <Txt variant="label">Dialect</Txt>
        <ChipRow>
          {(Object.keys(DIALECT_LABELS) as CoachDialect[]).map((dialect) => (
            <Chip
              key={dialect}
              label={DIALECT_LABELS[dialect]}
              selected={d.dialect === dialect}
              onPress={() => update({ dialect })}
            />
          ))}
        </ChipRow>
      </Card>

      <Card>
        <Txt variant="label">Tone</Txt>
        <Txt variant="muted">Roasting is off by default. Choosing anything above Off asks for your consent first.</Txt>
        <ChipRow>
          {INTENSITY_LABELS.map((label, level) => (
            <Chip
              key={label}
              label={`${level} · ${label}`}
              selected={d.intensity === level}
              onPress={() => chooseIntensity(level)}
            />
          ))}
        </ChipRow>
        <Txt variant="muted">{INTENSITY_HINTS[d.intensity]}</Txt>
        {d.consent ? (
          <Txt variant="muted">Roasting consent is on. Choosing Off and saving revokes it.</Txt>
        ) : null}
      </Card>

      <Card>
        <Txt variant="label">Call schedule</Txt>
        <Txt variant="muted">Used for reminders in a later update. You can still press “Call me now” at any time.</Txt>

        <Txt variant="label">Days</Txt>
        <ChipRow>
          {WEEKDAY_LABELS.map((label, index) => {
            const day = index + 1;
            const selected = d.days.includes(day);
            return (
              <Chip
                key={label}
                label={label}
                selected={selected}
                onPress={() =>
                  update({
                    days: selected ? d.days.filter((value) => value !== day) : [...d.days, day],
                  })
                }
              />
            );
          })}
        </ChipRow>
        {fieldError('call_days') ? <Txt variant="muted">{fieldError('call_days')}</Txt> : null}

        <Input
          label="Call time"
          value={d.time}
          onChangeText={(time) => update({ time })}
          placeholder="07:30"
          keyboardType="numbers-and-punctuation"
          maxLength={5}
          autoCorrect={false}
          error={!timeValid ? 'Use 24-hour time, for example 07:30.' : fieldError('call_time')}
        />

        <Input
          label="Timezone"
          value={d.timezone}
          onChangeText={(timezone) => update({ timezone })}
          placeholder="Africa/Cairo"
          autoCapitalize="none"
          autoCorrect={false}
          error={timezoneMissing ? 'Enter your timezone.' : fieldError('timezone')}
        />
        <Txt variant="muted">IANA name, for example Africa/Cairo or Asia/Riyadh.</Txt>
      </Card>

      <Card>
        <Txt variant="label">Voice</Txt>
        <Input
          label="Voice ID (optional)"
          value={d.voiceId}
          onChangeText={(voiceId) => update({ voiceId })}
          placeholder="Leave empty for the default voice"
          autoCapitalize="none"
          autoCorrect={false}
          error={voiceTooLong ? 'Voice ID must be 64 characters or fewer.' : fieldError('voice_id')}
        />

        <Txt variant="label">Off-limits topics</Txt>
        <Input
          label="Topics to avoid"
          value={d.topics}
          onChangeText={(topicsText) => update({ topics: topicsText })}
          placeholder="e.g. my job, my ex"
          multiline
          error={
            topicsTooMany
              ? 'Add at most 20 topics.'
              : topicTooLong
                ? 'Each topic must be 80 characters or fewer.'
                : fieldError('off_limits_topics')
          }
        />
        <Txt variant="muted">Separate topics with commas. The coach will acknowledge them briefly and move on.</Txt>
      </Card>

      {saveError ? <Txt variant="muted">{saveError}</Txt> : null}
      {saved ? <Txt variant="muted">Settings saved.</Txt> : null}

      <Button title="Save settings" onPress={submit} loading={save.isPending} disabled={!canSave} />
    </Screen>
  );
}
