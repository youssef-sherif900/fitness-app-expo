# Voice coach phase 0 spike

Temporary harness for proving the app can hold a two-minute Arabic call with an
ElevenLabs agent. Delete `src/app/voice-spike.tsx`, its `<Stack.Screen>` in
`src/app/_layout.tsx`, and this document before phase 1.

## Why a development build

`@elevenlabs/react-native` uses `@livekit/react-native-webrtc`, which contains
native code. Expo Go only ships Expo's bundled modules, so the spike needs a
development build.

Native configuration lives in `app.json`; do not edit generated `ios/` or
`android/` folders.

## EAS development profile

`eas.json` defines a `development` profile with:

- `developmentClient: true` (installs `expo-dev-client`)
- `distribution: "internal"` (ad hoc / internal APK, not a store build)
- `android.buildType: "apk"`

First-time setup:

```bash
npx eas-cli@latest login
npx eas-cli@latest init                 # links the project and writes extra.eas.projectId
npx eas-cli@latest device:create        # register an iOS device for ad hoc builds
```

The bundle identifiers in `app.json` (`com.fitnessapp.mobile`) are provisional.
Change them to the identifiers owned by the project before a store submission.

Build the development client:

```bash
npx eas-cli@latest build --profile development --platform ios
npx eas-cli@latest build --profile development --platform android
```

Start Metro with `npx expo start --dev-client`, open the build on the device, and
sign in. Open the spike with the `fitness://voice-spike` deep link (or
`npx uri-scheme open fitness://voice-spike --ios` / `--android`).

## Backend contract

Phase 0 documents `POST /api/v1/voice-calls/spike-session` as returning:

```json
{ "data": { "signed_url": "wss://...", "expires_at": "..." } }
```

`@elevenlabs/react-native@1.3.x` only supports WebRTC and rejects `signedUrl`
at runtime. WebRTC sessions require `conversation_token`, minted from
`GET https://api.elevenlabs.io/v1/convai/conversation/token?agent_id=...`.
The spike therefore reads `conversation_token` from the response and shows an
actionable error if the API only sends `signed_url`. The backend spike route
must return both credentials (as the phase 1 `POST /voice-calls/{id}/session`
already does).

## Device test matrix

Run this on a physical iOS device and a physical Android device. Simulators do
not publish microphone audio reliably.

- [ ] Microphone permission prompt appears; denying it shows an error.
- [ ] Call connects and the status changes to Connected.
- [ ] Arabic conversation works both ways for at least two minutes.
- [ ] Speaking indicator follows the agent; mute stops input and unmute resumes.
- [ ] Lock the screen / background the app for ~30 seconds, then return.
      iOS has the `audio` background mode; Android may suspend without a
      foreground service, which is out of phase-0 scope.
- [ ] Ending the call releases the audio session; a second call connects.
- [ ] No ElevenLabs API key appears in the app bundle or logs.
