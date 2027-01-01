import React, { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, ErrorState, Screen, Skeleton, Txt } from '@/components/ui';
import {
  getVoiceCallDetail,
  startVoiceCallNow,
} from '@/api/endpoints';
import { ApiError } from '@/api/client';
import {
  callStatusLabel,
  callWhen,
  formatDuration,
  intensityLabel,
} from '@/features/voice-coach/labels';
import { useTheme } from '@/theme/tokens';

function roleLabel(role: string) {
  const normalized = role.toLowerCase();
  if (normalized === 'agent' || normalized === 'assistant' || normalized === 'ai') return 'Coach';
  if (normalized === 'user' || normalized === 'human' || normalized === 'client') return 'You';
  return role ? role.charAt(0).toUpperCase() + role.slice(1) : 'Speaker';
}

function SectionList({ items }: { items: string[] }) {
  return (
    <View style={{ gap: 4 }}>
      {items.map((item, index) => (
        <Txt key={`${index}-${item}`}>• {item}</Txt>
      ))}
    </View>
  );
}

export default function VoiceCallSummary() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const { c, spacing } = useTheme();
  const [showTranscript, setShowTranscript] = useState(false);
  const callId = id ?? '';

  const detail = useQuery({
    queryKey: ['voice-calls', 'detail', callId],
    queryFn: () => getVoiceCallDetail(callId),
    enabled: !!callId,
    // A just-finished call may still be waiting for the post-call webhook.
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status && ['scheduled', 'ringing', 'in_progress'].includes(String(status))
        ? 5000
        : false;
    },
  });

  const callAgain = useMutation({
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

  const error = detail.isError ? (detail.error as Error) : null;
  const call = detail.data;
  const prompts = call?.extracted?.promises ?? [];
  const excuses = call?.extracted?.excuses ?? [];
  const transcript = call?.transcript ?? [];
  const meta = call
    ? [
        callWhen(call),
        call.duration_s != null ? formatDuration(call.duration_s) : null,
        call.adherence_score != null ? `Adherence ${call.adherence_score}/100` : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : '';

  return (
    <Screen>
      <Button
        title="Back"
        variant="text"
        onPress={() => router.back()}
        style={{ alignSelf: 'flex-start' }}
      />

      {!callId || detail.isLoading ? (
        <>
          <Skeleton h={32} />
          <Skeleton h={120} />
          <Skeleton h={140} />
        </>
      ) : null}

      {error ? (
        <>
          {error instanceof ApiError && error.isOffline ? (
            <Txt variant="muted">
              You appear to be offline. This call summary will load when you reconnect.
            </Txt>
          ) : null}
          <ErrorState message={error.message} onRetry={() => void detail.refetch()} />
        </>
      ) : null}

      {call ? (
        <>
          <Txt variant="title">Call summary</Txt>
          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <Txt style={{ fontWeight: '600' }}>{callStatusLabel(call.status)}</Txt>
              {call.safety_flag ? <Txt variant="muted">Safety flag</Txt> : null}
            </View>
            <Txt variant="muted">{meta || 'No timing details yet'}</Txt>
            {call.roast_level != null ? (
              <Txt variant="muted">Roast level: {intensityLabel(call.roast_level)}</Txt>
            ) : null}
          </Card>

          {call.safety_flag ? (
            <Card style={{ borderWidth: 1, borderColor: c.primary }}>
              <Txt variant="label">Safety support</Txt>
              <Txt>
                This call was flagged for review. If you are going through a difficult time, please
                contact local emergency services or a qualified professional.
              </Txt>
            </Card>
          ) : null}

          <Card>
            <Txt variant="label">Summary</Txt>
            {call.summary ? (
              <Txt>{call.summary}</Txt>
            ) : call.status === 'completed' ? (
              <>
                <Txt variant="muted">
                  No summary has been saved yet. It can take a few moments after a call ends.
                </Txt>
                <Button
                  title={detail.isFetching ? 'Refreshing…' : 'Refresh summary'}
                  variant="secondary"
                  loading={detail.isFetching}
                  onPress={() => void detail.refetch()}
                />
              </>
            ) : (
              <Txt variant="muted">A summary is only available after a call completes.</Txt>
            )}
          </Card>

          {prompts.length || excuses.length || call.extracted?.mood || call.extracted?.next_goal ? (
            <Card>
              {prompts.length ? (
                <View style={{ gap: 4 }}>
                  <Txt variant="label">Promises</Txt>
                  <SectionList items={prompts} />
                </View>
              ) : null}
              {excuses.length ? (
                <View style={{ gap: 4 }}>
                  <Txt variant="label">Excuses</Txt>
                  <SectionList items={excuses} />
                </View>
              ) : null}
              {call.extracted?.mood ? (
                <View style={{ gap: 4 }}>
                  <Txt variant="label">Mood</Txt>
                  <Txt>{call.extracted.mood}</Txt>
                </View>
              ) : null}
              {call.extracted?.next_goal ? (
                <View style={{ gap: 4 }}>
                  <Txt variant="label">Next goal</Txt>
                  <Txt>{call.extracted.next_goal}</Txt>
                </View>
              ) : null}
            </Card>
          ) : null}

          <Card>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: showTranscript }}
              accessibilityLabel={showTranscript ? 'Hide transcript' : 'Show transcript'}
              onPress={() => setShowTranscript((value) => !value)}
              style={{ minHeight: 44, justifyContent: 'center' }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Txt variant="label">
                  Transcript ({transcript.length} {transcript.length === 1 ? 'turn' : 'turns'})
                </Txt>
                <Txt variant="muted">{showTranscript ? 'Hide' : 'Show'}</Txt>
              </View>
            </Pressable>

            {showTranscript ? (
              transcript.length ? (
                <View style={{ gap: spacing.sm }}>
                  {transcript.map((turn, index) => (
                    <View key={index} style={{ gap: 2 }}>
                      <Txt variant="muted">
                        {roleLabel(turn.role)}
                        {turn.time_in_call_secs != null
                          ? ` · ${formatDuration(turn.time_in_call_secs)}`
                          : ''}
                      </Txt>
                      <Txt>{turn.text}</Txt>
                    </View>
                  ))}
                </View>
              ) : (
                <Txt variant="muted">No transcript was stored for this call.</Txt>
              )
            ) : null}
          </Card>

          <Button
            title="Call again"
            onPress={() => callAgain.mutate()}
            loading={callAgain.isPending}
          />
          <Button title="Back to coach" variant="secondary" onPress={() => router.replace('/(client)/coach')} />
        </>
      ) : null}

      <View style={{ height: spacing.xs }} />
    </Screen>
  );
}
