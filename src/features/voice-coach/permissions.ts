import { PermissionsAndroid, Platform } from 'react-native';

/**
 * Android needs an explicit runtime permission before LiveKit opens the mic.
 * iOS is handled by the WebRTC audio session when the SDK starts; the usage
 * string lives in `app.json`.
 */
export async function requestMicrophonePermission() {
  if (Platform.OS !== 'android') return true;
  const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, {
    title: 'Microphone permission',
    message: 'The voice coach needs your microphone so you can talk to your coach.',
    buttonPositive: 'Allow',
    buttonNegative: 'Not now',
  });
  return result === PermissionsAndroid.RESULTS.GRANTED;
}
