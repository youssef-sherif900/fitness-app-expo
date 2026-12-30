import React, { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, Empty, ErrorState, Screen, Skeleton, Txt } from '@/components/ui';
import {
  declineVoiceCall,
  getVoiceCallDetail,
  getVoiceCallSession,
} from '@/api/endpoints';
import { ApiError } from '@/api/client';
import { requestMicrophonePermission } from '@/features/voice-coach/permissions';
import { callStatusLabel, isLiveCall } from '@/features/voice-coach/labels';
import { useTheme } from '@/theme/tokens';

const RING_TIMEOUT_SECONDS = 45;

type Outcome = 'ringing' | 'accepted' | 'declined' | 'missed';

export default function IncomingVoiceCall() {
  const { id } = useLocalSearchParams<{ id: string | string[] }>();
  const callId = Array.isArray(id) ? id[0] ?? '' : id ?? '';
  const router = useRouter();
  const qc = useQueryClient();
  const { c, spacing } = useTheme();

  const [outcome, setOutcome] = useState<Outcome>('ringing');
  const [remaining, setRemaining] = useState(RING_TIMEOUT_SECONDS);
  const [error, setError] = useState<string | null>(null);
  const [micDenied, setMicDenied] = useState(false);

  const detail = useQuery({
    queryKey: ['voice-calls', 'detail', callId],
    queryFn: () => getVoiceCallDetail(callId),
    enabled: !!callId,
  });

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['voice-calls', 'recent'] });
    void qc.invalidateQueries({ queryKey: ['voice-calls', 'history'] });
    void qc.invalidateQueries({ queryKey: ['voice-calls', 'detail'] });
  };

  const accept = useMutation({
    mutationFn: async () => {
      const granted = await requestMicrophonePermission();
      if (!granted) {
        setMicDenied(true);
        throw new Error(
          'Microphone permission is required to answer the call. Allow it in device settings and try again.',
        );
      }
      setMicDenied(false);
      // Validate/mint the session first so an expired call shows a clear error
      // instead of opening the live screen and failing there.
      return getVoiceCallSession(callId);
    },
    onSuccess: () => {
      setError(null);
      setOutcome('accepted');
      invalidate();
      router.replace({ pathname: '/voice-coach/call/[id]', params: { id: callId } });
    },
    onError: (e: Error) => {
      setError(e.message);
      if (e instanceof ApiError) void detail.refetch();
    },
  });

  const decline = useMutation({
    mutationFn: () => declineVoiceCall(callId),
    onSuccess: () => {
      setError(null);
      setOutcome('declined');
      invalidate();
    },
    onError: (e: Error) => {
      setError(e.message);
      if (e instanceof ApiError) void detail.refetch();
    },
  });

  const call = detail.data;
  const actionable = !!call && isLiveCall(call.status);
  const ringing = actionable && outcome === 'ringing';

  useEffect(() => {
    if (!ringing || accept.isPending || decline.isPending || remaining <= 0) return;
    const timer = setTimeout(() => {
      if (remaining <= 1) {
        // Stop ringing/local UI as missed; close the backend call too so a stale
        // notification cannot be answered after the timeout.
        setRemaining(0);
        setOutcome('missed');
        void declineVoiceCall(callId)
          .catch(() => undefined)
          .finally(() => {
            void qc.invalidateQueries({ queryKey: ['voice-calls', 'recent'] });
            void qc.invalidateQueries({ queryKey: ['voice-calls', 'history'] });
            void qc.invalidateQueries({ queryKey: ['voice-calls', 'detail'] });
          });
        return;
      }
      setRemaining((value) => Math.max(0, value - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [ringing, remaining, accept.isPending, decline.isPending, callId, qc]);

  const backToCoach = () => router.replace('/(client)/coach');

  if (!callId) {
    return (
      <Screen>
        <Empty
          title="Call unavailable"
          hint="This notification has no call id."
          action={<Button title="Back to coach" variant="secondary" onPress={backToCoach} />}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <Txt variant="label">Voice coach</Txt>

      {detail.isLoading ? (
        <>
          <Skeleton h={140} />
          <Skeleton h={56} />
          <Skeleton h={56} />
        </>
      ) : null}

      {detail.isError ? (
        <>
          <ErrorState
            message={(detail.error as Error).message}
            onRetry={() => void detail.refetch()}
          />
          <Button title="Back to coach" variant="secondary" onPress={backToCoach} />
        </>
      ) : null}

      {call && !actionable && outcome === 'ringing' ? (
        <Card>
          <Txt variant="big">Call unavailable</Txt>
          <Txt variant="muted">
            This call is marked “{callStatusLabel(call.status).toLowerCase()}” and can no longer be
            answered.
          </Txt>
          <Button title="Back to coach" variant="secondary" onPress={backToCoach} />
        </Card>
      ) : null}

      {outcome === 'accepted' ? (
        <Card>
          <Txt variant="big">Connecting…</Txt>
          <Txt variant="muted">Opening your coach call.</Txt>
        </Card>
      ) : null}

      {outcome === 'declined' ? (
        <Card>
          <Txt variant="big">Call declined</Txt>
          <Txt variant="muted">Your coach will try again at the next scheduled time.</Txt>
          <Button title="Back to coach" variant="secondary" onPress={backToCoach} />
        </Card>
      ) : null}

      {outcome === 'missed' ? (
        <Card>
          <Txt variant="big">Missed call</Txt>
          <Txt variant="muted">You didn’t answer in time. You can start a call again from Coach.</Txt>
          <Button title="Back to coach" variant="secondary" onPress={backToCoach} />
        </Card>
      ) : null}

      {ringing ? (
        <>
          <Txt variant="title">Incoming call</Txt>
          <Txt variant="muted">Your AI voice coach is calling you.</Txt>

          <Card style={{ alignItems: 'center', paddingVertical: 28 }}>
            <View
              accessibilityLabel="AI coach avatar"
              style={{
                width: 120,
                height: 120,
                borderRadius: 60,
                backgroundColor: c.surface,
                borderWidth: 3,
                borderColor: c.primary,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Txt variant="big" style={{ fontSize: 40 }}>
                AI
              </Txt>
            </View>
            <Txt variant="label">Ringing… {remaining}s</Txt>
            <Txt variant="muted">Accept to talk with your coach.</Txt>
          </Card>

          {error ? (
            <Card>
              <Txt variant="muted">{error}</Txt>
            </Card>
          ) : null}

          {micDenied ? (
            <Button
              title="Open device settings"
              variant="secondary"
              onPress={() => void Linking.openSettings()}
            />
          ) : null}

          <Button
            title="Accept call"
            onPress={() => accept.mutate()}
            loading={accept.isPending}
            disabled={decline.isPending}
          />
          <Button
            title="Decline"
            variant="secondary"
            onPress={() => decline.mutate()}
            loading={decline.isPending}
            disabled={accept.isPending}
          />
          <Button title="Back to coach" variant="text" onPress={backToCoach} />
        </>
      ) : null}

      <View style={{ height: spacing.xs }} />
    </Screen>
  );
}
