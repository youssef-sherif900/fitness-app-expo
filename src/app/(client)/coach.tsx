import React, { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Screen, Txt, Card, Button, Input, Empty, ErrorState, Skeleton } from '@/components/ui';
import { Chip, ChipRow } from '@/components/Choice';
import {
  getCoachPreferences,
  getVoiceCallDetail,
  listMyTrainers,
  listVoiceCalls,
  setTrainerLink,
  startVoiceCallNow,
  updateTrainerScopes,
  type CoachLink,
} from '@/api/endpoints';
import type { VoiceCall } from '@/api/types';
import { ApiError } from '@/api/client';
import { ALL_SCOPES, SCOPE_LABELS, toggleScope } from '@/features/coaching/scopes';
import {
  callStatusLabel,
  callWhen,
  dialectLabel,
  formatDuration,
  intensityLabel,
  isLiveCall,
  personaLabel,
  scheduleSummary,
} from '@/features/voice-coach/labels';
import { useTheme } from '@/theme/tokens';

function RecentCall({ call }: { call: VoiceCall }) {
  const router = useRouter();
  const live = isLiveCall(call.status);
  const meta = [
    call.duration_s != null ? formatDuration(call.duration_s) : null,
    call.adherence_score != null ? `Adherence ${call.adherence_score}/100` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const content = (
    <View style={{ flex: 1, gap: 2 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <Txt style={{ fontWeight: '600' }}>{callStatusLabel(call.status)}</Txt>
        <Txt variant="muted">{callWhen(call)}</Txt>
      </View>
      <Txt variant="muted">{meta || 'No details yet'}</Txt>
    </View>
  );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        live
          ? `Resume ${callStatusLabel(call.status).toLowerCase()} call`
          : `View details for ${callStatusLabel(call.status).toLowerCase()} call`
      }
      onPress={() =>
        live
          ? router.push({ pathname: '/voice-coach/call/[id]', params: { id: call.id } })
          : router.push({ pathname: '/voice-coach/call/[id]/summary', params: { id: call.id } })
      }
      style={{ minHeight: 44, justifyContent: 'center', paddingVertical: 8 }}
    >
      {content}
    </Pressable>
  );
}

function VoiceCoachCard() {
  const router = useRouter();
  const qc = useQueryClient();
  const { spacing } = useTheme();

  const prefs = useQuery({ queryKey: ['coach', 'preferences'], queryFn: getCoachPreferences });
  const recent = useQuery({
    queryKey: ['voice-calls', 'recent'],
    queryFn: () => listVoiceCalls({ per_page: 3 }),
  });
  const recentItems = recent.data?.items ?? [];
  const lastCompleted = recentItems.find((call) => call.status === 'completed') ?? null;
  const lastDetail = useQuery({
    queryKey: ['voice-calls', 'detail', lastCompleted?.id ?? 'none'],
    queryFn: () => getVoiceCallDetail(lastCompleted!.id),
    enabled: !!lastCompleted,
  });

  const callNow = useMutation({
    mutationFn: startVoiceCallNow,
    onSuccess: (call) => {
      void qc.invalidateQueries({ queryKey: ['voice-calls', 'recent'] });
      void qc.invalidateQueries({ queryKey: ['voice-calls', 'history'] });
      void qc.invalidateQueries({ queryKey: ['voice-calls', 'detail'] });
      if (call.status === 'in_progress') {
        Alert.alert('A call is already in progress', 'Wait for it to finish, then call again.');
        return;
      }
      router.push({ pathname: '/voice-coach/call/[id]', params: { id: call.id } });
    },
    onError: (e: Error) => {
      if (e instanceof ApiError && e.status === 409) {
        Alert.alert('Voice coach is not ready', e.message, [
          { text: 'Not now', style: 'cancel' },
          { text: 'Open settings', onPress: () => router.push('/voice-coach/settings') },
        ]);
        return;
      }
      if (e instanceof ApiError && e.status === 429) {
        const wait = e.retryAfter ? ` Try again in ${e.retryAfter} seconds.` : '';
        Alert.alert('Call limit reached', `${e.message}${wait}`);
        return;
      }
      Alert.alert("Couldn't start the call", e.message);
    },
  });

  if (prefs.isLoading) return <Skeleton h={180} />;
  if (prefs.isError) {
    return <ErrorState message={(prefs.error as Error).message} onRetry={() => void prefs.refetch()} />;
  }

  const p = prefs.data;
  if (!p) return null;
  const lastPromises = lastDetail.data?.extracted?.promises ?? [];

  return (
    <>
      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Txt variant="label">Voice coach</Txt>
            <Txt variant="big" style={{ fontSize: 30 }}>
              {p.enabled ? 'On' : 'Off'}
            </Txt>
          </View>
          <Txt variant="label">{intensityLabel(p.roast_intensity)}</Txt>
        </View>

        <Txt variant="muted">
          {personaLabel(p.persona)} · {dialectLabel(p.dialect)}
        </Txt>
        <Txt variant="muted">{scheduleSummary(p.call_days, p.call_time, p.timezone)}</Txt>
        {!p.enabled ? (
          <Txt variant="muted">Turn on the voice coach in settings before starting a call.</Txt>
        ) : null}

        {lastCompleted ? (
          <View style={{ gap: 4 }}>
            {lastDetail.isLoading ? (
              <Txt variant="muted">Loading your last call…</Txt>
            ) : null}
            {lastDetail.isSuccess && lastPromises.length > 0 ? (
              <>
                <Txt variant="label">Last time you promised</Txt>
                {lastPromises.slice(0, 4).map((promise, index) => (
                  <Txt key={`${index}-${promise}`} variant="muted">
                    • {promise}
                  </Txt>
                ))}
              </>
            ) : null}
            {lastDetail.isSuccess && lastPromises.length === 0 && lastDetail.data?.summary ? (
              <>
                <Txt variant="label">Last call</Txt>
                <Txt variant="muted" numberOfLines={3}>
                  {lastDetail.data.summary}
                </Txt>
              </>
            ) : null}
            {lastDetail.isError ? (
              <Txt variant="muted">Last call details are unavailable right now.</Txt>
            ) : null}
          </View>
        ) : null}

        <Button
          title="Call me now"
          onPress={() => callNow.mutate()}
          loading={callNow.isPending}
          disabled={!p.enabled}
        />
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button
            title="Settings"
            variant="secondary"
            style={{ flex: 1 }}
            onPress={() => router.push('/voice-coach/settings')}
          />
          <Button
            title="History"
            variant="secondary"
            style={{ flex: 1 }}
            onPress={() => router.push('/voice-coach/history')}
          />
        </View>
      </Card>

      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Txt variant="label">Recent calls</Txt>
          {recentItems.length > 0 ? (
            <Button
              title="View all"
              variant="text"
              onPress={() => router.push('/voice-coach/history')}
            />
          ) : null}
        </View>
        {recent.isLoading ? <Skeleton h={64} /> : null}
        {recent.isError ? (
          <Txt variant="muted">Call history is unavailable right now.</Txt>
        ) : null}
        {recent.isSuccess && recentItems.length === 0 ? (
          <Txt variant="muted">No calls yet. Press “Call me now” to start your first one.</Txt>
        ) : null}
        {recentItems.map((call) => (
          <RecentCall key={call.id} call={call} />
        ))}
      </Card>
    </>
  );
}

function MyCoach({ link }: { link: CoachLink }) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ['me', 'trainers'] });
  const onError = (e: Error) => Alert.alert("Couldn't update coaching", e.message);
  const scopes = useMutation({ mutationFn: (s: typeof link.scopes) => updateTrainerScopes(link.id, s), onSuccess: refresh, onError });
  const action = useMutation({ mutationFn: (a: 'pause' | 'resume' | 'revoke') => setTrainerLink(link.id, a), onSuccess: refresh, onError });
  const paused = link.status === 'paused';

  const confirmEnd = () =>
    Alert.alert('End coaching?', `${link.trainer.name} will lose access to your data and chat. This can't be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'End coaching', style: 'destructive', onPress: () => action.mutate('revoke') },
    ]);

  return (
    <Card>
      <Txt variant="big">{link.trainer.name}</Txt>
      <Txt variant="muted">{paused ? 'Paused: your coach cannot see your data.' : 'Your coach'}</Txt>
      <Txt variant="label">What your coach can see</Txt>
      <ChipRow>
        {ALL_SCOPES.map((s) => (
          <Chip key={s} label={SCOPE_LABELS[s]} selected={link.scopes.includes(s)} onPress={() => scopes.mutate(toggleScope(link.scopes, s))} />
        ))}
      </ChipRow>
      <Button
        title={paused ? 'Resume coaching' : 'Pause coaching'}
        variant="secondary"
        loading={action.isPending && action.variables !== 'revoke'}
        onPress={() => action.mutate(paused ? 'resume' : 'pause')}
      />
      <Button title="End coaching" variant="text" loading={action.isPending && action.variables === 'revoke'} onPress={confirmEnd} />
    </Card>
  );
}

export default function Coach() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const links = useQuery({ queryKey: ['me', 'trainers'], queryFn: listMyTrainers });
  const trimmed = code.trim().toUpperCase();

  return (
    <Screen>
      <Txt variant="title">Coach</Txt>
      <VoiceCoachCard />

      <Txt variant="label">Your human coach</Txt>
      {links.isLoading ? (
        <Skeleton h={160} />
      ) : links.isError ? (
        <ErrorState message={(links.error as Error).message} onRetry={() => void links.refetch()} />
      ) : links.data?.length ? (
        links.data.map((l) => <MyCoach key={l.id} link={l} />)
      ) : (
        <>
          <Empty title="No human coach yet" hint="Ask your coach for an invite code or link." />
          <Card>
            <Input label="Invite code" value={code} onChangeText={setCode} autoCapitalize="characters" autoCorrect={false} placeholder="e.g. K7QM2XPA" />
            <Button title="Continue" disabled={trimmed.length < 4} onPress={() => router.push({ pathname: '/invite/[code]', params: { code: trimmed } })} />
          </Card>
        </>
      )}
    </Screen>
  );
}
