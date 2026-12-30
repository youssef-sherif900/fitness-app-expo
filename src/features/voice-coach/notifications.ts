import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { useRouter, type Href } from 'expo-router';
import * as endpoints from '@/api/endpoints';

/**
 * VOICE-COACH-2: push registration and notification deep links.
 *
 * The backend sends a data-only `coach_call` push (call_id, caller_name,
 * expires_at) on the high-importance Android channel `coach_calls`. Tapping it
 * opens the incoming-call screen; the call itself only starts after the user
 * accepts and the app mints a session token.
 */

export const COACH_CALL_CHANNEL = 'coach_calls';
const REGISTRATION_KEY = 'fitness-push-device';

type StoredRegistration = {
  deviceId: string;
  token: string;
  platform: string;
  tokenType: 'expo' | 'fcm';
};

// Show banners in the foreground too, otherwise an app-open push is silent.
if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

let channelPromise: Promise<void> | null = null;
let inflightSync: Promise<void> | null = null;
let rerunSync = false;
let registered = false;

/** High-importance Android channel used by the backend's `coach_calls` pushes. */
export function ensureCoachCallChannel(): Promise<void> {
  if (Platform.OS !== 'android') return Promise.resolve();
  if (!channelPromise) {
    channelPromise = Notifications.setNotificationChannelAsync(COACH_CALL_CHANNEL, {
      name: 'Coach calls',
      description: 'Incoming calls from your AI voice coach.',
      importance: AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#222222',
      sound: 'default',
      lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
      enableVibrate: true,
      enableLights: true,
      showBadge: true,
    })
      .then(() => undefined)
      .catch(() => {
        channelPromise = null;
      });
  }
  return channelPromise;
}

async function readStoredRegistration(): Promise<StoredRegistration | null> {
  if (Platform.OS === 'web') return null;
  try {
    const raw = await SecureStore.getItemAsync(REGISTRATION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredRegistration> | null;
    if (parsed && typeof parsed.deviceId === 'string' && typeof parsed.token === 'string') {
      return {
        deviceId: parsed.deviceId,
        token: parsed.token,
        platform: typeof parsed.platform === 'string' ? parsed.platform : Platform.OS,
        tokenType: parsed.tokenType === 'fcm' ? 'fcm' : 'expo',
      };
    }
  } catch {
    // A corrupt/missing store is treated as not registered.
  }
  return null;
}

async function writeStoredRegistration(registration: StoredRegistration): Promise<void> {
  if (Platform.OS === 'web') return;
  await SecureStore.setItemAsync(REGISTRATION_KEY, JSON.stringify(registration)).catch(() => undefined);
}

function projectId(): string | undefined {
  const fromConfig = Constants.expoConfig?.extra?.eas?.projectId;
  if (typeof fromConfig === 'string' && fromConfig) return fromConfig;
  const fromEas = (Constants as unknown as { easConfig?: { projectId?: string } }).easConfig?.projectId;
  if (typeof fromEas === 'string' && fromEas) return fromEas;
  const fromEnv = process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
  return typeof fromEnv === 'string' && fromEnv ? fromEnv : undefined;
}

/**
 * Prefer an Expo push token because the backend pushes Expo tokens through
 * Expo's service without needing FCM credentials. On Android we fall back to
 * the native FCM token if Expo's token service is unavailable. The iOS APNs
 * token is not used because the backend sends native tokens through FCM.
 */
async function currentPushToken(): Promise<{ token: string; tokenType: 'expo' | 'fcm' } | null> {
  const id = projectId();
  try {
    const expo = await Notifications.getExpoPushTokenAsync(id ? { projectId: id } : undefined);
    if (expo?.data) return { token: expo.data, tokenType: 'expo' };
  } catch {
    // Expo Go / offline / missing project config: try the native token below.
  }

  if (Platform.OS === 'android') {
    try {
      const native = await Notifications.getDevicePushTokenAsync();
      if (typeof native?.data === 'string' && native.data) {
        return { token: native.data, tokenType: 'fcm' };
      }
    } catch {
      // No FCM / Google services on this build.
    }
  }
  return null;
}

async function performPushSync(requestPermission: boolean): Promise<void> {
  if (Platform.OS === 'web' || !Device.isDevice) return;

  await ensureCoachCallChannel();

  const existing = await Notifications.getPermissionsAsync();
  let status = existing.status;
  if (status !== 'granted' && requestPermission) {
    const requested = await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowBadge: false, allowSound: true },
    });
    status = requested.status;
  }
  if (status !== 'granted') return;

  const token = await currentPushToken();
  if (!token) return;

  const previous = await readStoredRegistration();
  const device = await endpoints.registerDevice({
    push_token: token.token,
    platform: Platform.OS,
    token_type: token.tokenType,
  });

  const next: StoredRegistration = {
    deviceId: device.id,
    token: token.token,
    platform: Platform.OS,
    tokenType: token.tokenType,
  };
  await writeStoredRegistration(next);
  registered = true;

  // A rolled token creates a new row on the backend; drop the stale one so a
  // single install does not receive two copies of the same call push.
  if (previous?.deviceId && previous.deviceId !== device.id) {
    await endpoints.unregisterDevice(previous.deviceId).catch(() => undefined);
  }
}

/**
 * Registers the current push token with `POST /devices`. Safe to call often:
 * concurrent calls coalesce and a token refresh queues one follow-up run.
 */
export function syncPushRegistration(requestPermission = false): Promise<void> {
  if (inflightSync) {
    rerunSync = true;
    return inflightSync;
  }
  inflightSync = performPushSync(requestPermission)
    .catch(() => {
      // Offline/Expo Go/no permission: retry on the next foreground or token roll.
    })
    .finally(() => {
      inflightSync = null;
      if (rerunSync) {
        rerunSync = false;
        void syncPushRegistration(false);
      }
    });
  return inflightSync;
}

/** Unregisters this install before sign-out and clears local push state. */
export async function unregisterPushDevice(): Promise<void> {
  if (Platform.OS === 'web') return;
  const stored = await readStoredRegistration();
  await SecureStore.deleteItemAsync(REGISTRATION_KEY).catch(() => undefined);
  registered = false;
  if (!stored?.deviceId) return;
  await endpoints.unregisterDevice(stored.deviceId).catch(() => undefined);
}

/**
 * Call after sign-in/onboarding: asks for notification permission once, creates
 * the Android channel, registers the device, and follows token rotations.
 */
export function usePushRegistration(enabled: boolean) {
  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return;
    let active = true;

    void syncPushRegistration(true);

    const tokenSub = Notifications.addPushTokenListener(() => {
      if (active) void syncPushRegistration(false);
    });

    const appSub = AppState.addEventListener('change', (state) => {
      if (active && state === 'active' && !registered) {
        void syncPushRegistration(false);
      }
    });

    return () => {
      active = false;
      tokenSub.remove();
      appSub.remove();
    };
  }, [enabled]);
}

function notificationHref(response: Notifications.NotificationResponse): Href | null {
  const data = response.notification.request.content.data as Record<string, unknown> | null | undefined;
  if (!data) return null;

  if (data.type === 'coach_call' && data.call_id != null) {
    return { pathname: '/voice-coach/incoming/[id]', params: { id: String(data.call_id) } };
  }

  if (typeof data.url === 'string' && data.url.startsWith('fitness://')) {
    const path = data.url.replace(/^fitness:\/\//, '').replace(/^\/+/, '');
    const match = path.match(/^voice-coach\/(?:incoming|call)\/([^/?#]+)/);
    if (match) {
      return { pathname: '/voice-coach/incoming/[id]', params: { id: decodeURIComponent(match[1]) } };
    }
    return `/${path}` as Href;
  }

  return null;
}

/**
 * Expo Router notification observer: handles cold-start (`getLastNotificationResponse`)
 * as well as foreground/background taps and routes to the incoming-call screen once
 * the signed-in guard can accept the route.
 */
export function useCoachNotificationObserver(ready: boolean) {
  const router = useRouter();

  useEffect(() => {
    if (!ready || Platform.OS === 'web') return;
    let active = true;

    const open = (response: Notifications.NotificationResponse | null) => {
      if (!active || !response) return;
      const href = notificationHref(response);
      if (!href) return;
      Notifications.clearLastNotificationResponse();
      router.push(href);
    };

    open(Notifications.getLastNotificationResponse());
    const subscription = Notifications.addNotificationResponseReceivedListener(open);

    return () => {
      active = false;
      subscription.remove();
    };
  }, [ready, router]);
}
