import React, { useEffect, useRef, useState } from 'react';
import { Linking, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useConversation, useConversationControls } from '@elevenlabs/react-native';
import { Button, Card, ErrorState, Screen, Txt } from '@/components/ui';
import {
  bindVoiceCallConversation,
  getCoachPreferences,
  getVoiceCallSession,
  updateCoachPreferences,
} from '@/api/endpoints';
import { useSession } from '@/auth/session';
import { requestMicrophonePermission } from '@/features/voice-coach/permissions';
import { formatDuration, intensityLabel } from '@/features/voice-coach/labels';
import { useTheme } from '@/theme/tokens';

type MicState = 'checking' | 'granted' | 'denied';

export default function VoiceCall() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const userId = useSession((s) => s.user?.id);
  const { c, spacing } = useTheme();

  const [mic, setMic] = useState<MicState>('checking');
  const [starting, setStarting] = useState(true);
  const [startError, setStartError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const startedRef = useRef(false);
  const endedRef = useRef(false);

  const controls = useConversationControls();
  const controlsRef = useRef(controls);
  useEffect(() => {
    controlsRef.current = controls;
  }, [controls]);

  const conversation = useConversation({
    onConnect: () => {
      setStarting(false);
      setStartError(null);
      setElapsed(0);

      // VOICE-COACH-3: bind the ElevenLabs conversation to this call as soon as
      // it connects, so live server tools can resolve the owning user before
      // the post-call webhook arrives.
      try {
        const conversationId = controlsRef.current?.getId?.();
        if (id && conversationId) {
          void bindVoiceCallConversation(String(id), conversationId).catch(() => undefined);
        }
      } catch {
        // Binding is best-effort; the call itself must continue.
      }
    },
    onDisconnect: () => setStarting(false),
    onError: (message) => {
      setStarting(false);
      setStartError(message);
    },
  });
  const { status, isSpeaking, isListening, isMuted, setMuted, message, sendContextualUpdate } = conversation;

  const session = useQuery({
    queryKey: ['voice-calls', 'session', id],
    queryFn: () => getVoiceCallSession(id),
    enabled: !!id && mic === 'granted',
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  const prefs = useQuery({ queryKey: ['coach', 'preferences'], queryFn: getCoachPreferences });

  const toneDown = useMutation({
    mutationFn: (next: number) => updateCoachPreferences({ roast_intensity: next }),
    onSuccess: (data) => {
      qc.setQueryData(['coach', 'preferences'], data);
      setNotice(
        data.roast_intensity > 0
          ? `Tone lowered to ${intensityLabel(data.roast_intensity)}.`
          : 'Tone is now Off.',
      );
      try {
        sendContextualUpdate(
          'The user asked you to tone it down. Be gentler for the rest of this call and stop teasing.',
        );
      } catch {
        // The call may have dropped between the tap and the update.
      }
    },
    onError: (e: Error) => setNotice(e.message),
  });

  useEffect(() => {
    let active = true;
    void requestMicrophonePermission().then((granted) => {
      if (!active) return;
      setMic(granted ? 'granted' : 'denied');
      if (!granted) {
        setStarting(false);
        setStartError('Microphone permission is required to talk to your coach.');
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!session.data || session.isFetching || startedRef.current || endedRef.current) return;

    const token = session.data.conversation_token;
    if (!token) return;

    startedRef.current = true;
    controls.startSession({
      conversationToken: token,
      connectionType: 'webrtc',
      userId: userId != null ? String(userId) : undefined,
      dynamicVariables: session.data.dynamic_variables,
      overrides: session.data.overrides,
    });
  }, [session.data, session.isFetching, controls, userId]);

  useEffect(() => {
    if (status !== 'connected') return;
    const timer = setInterval(() => setElapsed((seconds) => seconds + 1), 1000);
    return () => clearInterval(timer);
  }, [status]);

  // The provider is app-wide, so leaving this screen must release the audio session.
  useEffect(
    () => () => {
      if (!endedRef.current) {
        endedRef.current = true;
        controls.endSession();
      }
      void qc.invalidateQueries({ queryKey: ['voice-calls', 'recent'] });
      void qc.invalidateQueries({ queryKey: ['voice-calls', 'history'] });
      void qc.invalidateQueries({ queryKey: ['voice-calls', 'detail'] });
    },
    [controls, qc],
  );

  const finish = () => {
    if (endedRef.current) return;
    endedRef.current = true;
    controls.endSession();
    void qc.invalidateQueries({ queryKey: ['voice-calls', 'recent'] });
    void qc.invalidateQueries({ queryKey: ['voice-calls', 'history'] });
    void qc.invalidateQueries({ queryKey: ['voice-calls', 'detail'] });
    router.replace('/(client)/coach');
  };

  const retry = async () => {
    if (mic === 'denied') {
      const granted = await requestMicrophonePermission();
      if (!granted) {
        setStartError('Microphone permission is still off. Open device settings to allow it.');
        return;
      }
      setMic('granted');
      startedRef.current = false;
      endedRef.current = false;
      setStartError(null);
      setStarting(true);
      setElapsed(0);
      return;
    }

    startedRef.current = false;
    endedRef.current = false;
    setStartError(null);
    setStarting(true);
    setElapsed(0);
    void session.refetch();
  };

  const connected = status === 'connected';
  const sessionError = session.isError ? (session.error as Error).message : null;
  const tokenMissing = session.isSuccess && !!session.data && !session.data.conversation_token;
  const error =
    startError ??
    sessionError ??
    (tokenMissing
      ? 'The server returned a WebSocket signed URL but no conversation token. The React Native SDK needs conversation_token for WebRTC.'
      : null) ??
    (status === 'error' ? message ?? 'The call failed.' : null);
  const intensity = prefs.data?.roast_intensity ?? 0;
  const canToneDown = prefs.isSuccess && intensity > 0 && !toneDown.isPending;
  const statusLabel = connected
    ? isSpeaking
      ? 'Coach is speaking'
      : isListening
        ? 'Coach is listening'
        : 'Connected'
    : starting
      ? 'Connecting…'
      : 'Not connected';

  return (
    <Screen>
      <Button
        title="Back"
        variant="text"
        onPress={finish}
        style={{ alignSelf: 'flex-start' }}
      />
      <Txt variant="title">Voice coach</Txt>
      <Txt variant="muted">
        {connected ? 'Your coach is on the call.' : 'Keep this screen open while your coach connects.'}
      </Txt>

      <Card style={{ alignItems: 'center', paddingVertical: 28 }}>
        <View
          accessibilityLabel="AI coach avatar"
          style={{
            width: 96,
            height: 96,
            borderRadius: 48,
            backgroundColor: c.surface,
            borderWidth: 3,
            borderColor: connected ? c.primary : c.border,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Txt variant="big" style={{ fontSize: 32 }}>
            AI
          </Txt>
        </View>
        <Txt variant="big" style={{ fontSize: 30 }}>
          {formatDuration(elapsed)}
        </Txt>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View
            style={{
              width: 10,
              height: 10,
              borderRadius: 5,
              backgroundColor: connected ? (isSpeaking || isListening ? c.primary : c.muted) : c.border,
            }}
          />
          <Txt variant="label">{statusLabel}</Txt>
        </View>
        <Txt variant="muted">
          {isMuted ? 'Your microphone is muted.' : 'Your microphone is on.'}
        </Txt>
      </Card>

      {error ? <ErrorState message={error} onRetry={() => void retry()} /> : null}
      {mic === 'denied' ? (
        <Button
          title="Open device settings"
          variant="secondary"
          onPress={() => void Linking.openSettings()}
        />
      ) : null}
      {notice ? <Txt variant="muted">{notice}</Txt> : null}

      {connected ? (
        <>
          <Button
            title={isMuted ? 'Unmute microphone' : 'Mute microphone'}
            variant="secondary"
            onPress={() => setMuted(!isMuted)}
          />
          <Button
            title="Tone it down"
            variant="secondary"
            onPress={() => toneDown.mutate(Math.max(0, intensity - 1))}
            loading={toneDown.isPending}
            disabled={!canToneDown}
          />
          <Txt variant="muted">
            {prefs.isLoading
              ? 'Loading tone controls…'
              : prefs.isError
                ? 'Tone controls are unavailable right now.'
                : intensity > 0
                  ? `Roast level ${intensity}. The coach will ease off for the rest of this call.`
                  : 'Already at the gentlest tone.'}
          </Txt>
          <Button title="End call" onPress={finish} />
        </>
      ) : (
        <>
          {starting && !error ? (
            <Button title="Connecting…" onPress={() => {}} loading disabled />
          ) : null}
          {!starting && !error ? (
            <Button title="Try again" onPress={() => void retry()} />
          ) : null}
          <Button title="Back to coach" variant="secondary" onPress={finish} />
        </>
      )}

      <View style={{ height: spacing.xs }} />
    </Screen>
  );
}
