import React, { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Stack } from 'expo-router';
import { QueryClientProvider } from '@tanstack/react-query';
import { ConversationProvider } from '@elevenlabs/react-native';
import { queryClient } from '@/api/queryClient';
import { useSession } from '@/auth/session';
import { useSyncTriggers } from '@/sync';
import {
  useCoachNotificationObserver,
  usePushRegistration,
} from '@/features/voice-coach/notifications';

function Gate() {
  const status = useSession((s) => s.status);
  const onboarded = useSession((s) => s.onboarded);
  const ready = status === 'in' && onboarded;
  useSyncTriggers(ready);
  usePushRegistration(ready);
  useCoachNotificationObserver(ready);

  if (status === 'loading') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator />
      </View>
    );
  }
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={status === 'in' && !onboarded}>
        <Stack.Screen name="(onboarding)" />
      </Stack.Protected>
      <Stack.Protected guard={status === 'in' && onboarded}>
        <Stack.Screen name="(client)" />
        <Stack.Screen name="(trainer)" />
        <Stack.Screen name="food/search" options={{ presentation: 'modal' }} />
        <Stack.Screen name="food/scan" options={{ presentation: 'modal' }} />
        <Stack.Screen name="food/details" options={{ presentation: 'modal' }} />
        <Stack.Screen name="food/saved" options={{ presentation: 'modal' }} />
        <Stack.Screen name="food/custom" options={{ presentation: 'modal' }} />
        <Stack.Screen name="program" />
        <Stack.Screen name="settings" />
        <Stack.Screen name="invites" />
        <Stack.Screen name="invite/[code]" />
        <Stack.Screen name="voice-coach" />
      </Stack.Protected>
      <Stack.Protected guard={status === 'out'}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
    </Stack>
  );
}

export default function Root() {
  useEffect(() => {
    void useSession.getState().bootstrap();
  }, []);
  return (
    <QueryClientProvider client={queryClient}>
      <ConversationProvider>
        <Gate />
      </ConversationProvider>
    </QueryClientProvider>
  );
}