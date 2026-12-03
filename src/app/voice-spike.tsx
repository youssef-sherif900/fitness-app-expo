import React, { useEffect, useState } from 'react';
import { PermissionsAndroid, Platform, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useConversation, type ConversationStatus } from '@elevenlabs/react-native';
import { Screen, Txt, Card, Button, ErrorState } from '@/components/ui';
import { useSession } from '@/auth/session';
import { createVoiceSpikeSession } from '@/api/endpoints';
import { useTheme } from '@/theme/tokens';

const STATUS_LABEL: Record<ConversationStatus, string> = {
  disconnected: 'Disconnected',
  connecting: 'Connecting',
  connected: 'Connected',
  error: 'Connection error',
};

function formatElapsed(seconds: number) {
  const mm = Math.floor(seconds / 60);
  const ss = seconds % 60;
  return `${mm}:${String(ss).padStart(2, '0')}`;
}

async function requestMicrophonePermission() {
  if (Platform.OS !== 'android') return true;
  const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, {
    title: 'Microphone permission',
    message: 'The voice coach needs your microphone so you can talk to your coach.',
    buttonPositive: 'Allow',
    buttonNegative: 'Not now',
  });
  return result === PermissionsAndroid.RESULTS.GRANTED;
}

/**
 * Temporary phase-0 spike. Delete this route and its `<Stack.Screen>` before
 * phase 1 merges.
 */
export default function VoiceSpike() {
  const router = useRouter();
  const { c, spacing } = useTheme();
  const userId = useSession((s) => s.user?.id);
  const [minting, setMinting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);

  const conversation = useConversation({
    onConnect: () => {
      setError(null);
      setElapsed(0);
    },
    onDisconnect: () => setElapsed(0),
    onError: (message) => setError(message),
  });

  const { status, isSpeaking, isListening, isMuted, setMuted, endSession } = conversation;
  const active = status === 'connecting' || status === 'connected';

  useEffect(() => {
    if (status !== 'connected') return;
    const id = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [status]);

  // The provider is app-wide, so this screen must hang up when it unmounts.
  useEffect(() => () => endSession(), [endSession]);

  const start = async () => {
    if (active || minting) return;
    setError(null);
    setElapsed(0);

    const permitted = await requestMicrophonePermission();
    if (!permitted) {
      setError('Microphone permission is required to start the call.');
      return;
    }

    setMinting(true);
    try {
      const session = await createVoiceSpikeSession();

      // The React Native SDK only supports WebRTC and rejects `signedUrl` at
      // runtime. Phase 0's endpoint must therefore include the WebRTC
      // conversation token as well as its WebSocket signed URL.
      if (!session.conversation_token) {
        setError(
          'The spike endpoint returned only a WebSocket signed_url. The React Native SDK needs conversation_token from GET /v1/convai/conversation/token.',
        );
        return;
      }

      conversation.startSession({
        conversationToken: session.conversation_token,
        connectionType: 'webrtc',
        userId: userId != null ? String(userId) : undefined,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not request a call session.');
    } finally {
      setMinting(false);
    }
  };

  const stop = () => {
    setError(null);
    setElapsed(0);
    endSession();
  };

  const statusColor =
    status === 'connected' ? c.primary : status === 'connecting' ? c.muted : c.border;

  return (
    <Screen>
      <Button
        title="Close"
        variant="text"
        onPress={() => router.back()}
        style={{ alignSelf: 'flex-start' }}
      />
      <Txt variant="title">Voice coach spike</Txt>
      <Txt variant="muted">
        Phase 0 harness. Start the call, speak Arabic for two minutes, then end it. This screen is
        temporary and is removed before phase 1.
      </Txt>

      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: statusColor }} />
          <Txt style={{ fontWeight: '600' }}>{STATUS_LABEL[status]}</Txt>
        </View>
        <Txt variant="muted">Call time {formatElapsed(elapsed)} · target 2:00</Txt>
        <Txt variant="muted">
          {status === 'connected'
            ? isSpeaking
              ? 'Coach is speaking'
              : isListening
                ? 'Coach is listening'
                : 'Connected'
            : 'The speaking indicator appears once the agent connects.'}
        </Txt>
        {isMuted ? <Txt variant="label">Microphone muted</Txt> : null}
      </Card>

      {error ? <ErrorState message={error} /> : null}

      <Button
        title={status === 'connecting' ? 'Connecting…' : 'Start call'}
        onPress={() => void start()}
        loading={minting}
        disabled={active}
      />
      <Button title="End call" variant="secondary" onPress={stop} disabled={!active} />
      <Button
        title={isMuted ? 'Unmute microphone' : 'Mute microphone'}
        variant="secondary"
        onPress={() => setMuted(!isMuted)}
        disabled={status !== 'connected'}
      />
    </Screen>
  );
}
