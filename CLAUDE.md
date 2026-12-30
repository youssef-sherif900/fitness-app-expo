# CLAUDE.md - Fitness App (Frontend)

> **Standing rule:** record every change made to this project in the Change log
> below before finishing a task (date, area, files, verification). Never record
> secret values (API keys, tokens, passwords); only env variable names and safe
> metadata such as a key suffix.

## Project overview

- Expo / React Native app using Expo Router and TypeScript.
- Read `AGENTS.md` before touching Expo / React Native APIs (versioned Expo docs,
  `npx expo install`, lint and typecheck before declaring work done).
- Feature-level documentation lives in `docs/CHANGELOG.md` and the other files in
  `docs/`; this file is the running change log for agent-assisted work.
- Backend API base URL comes from `EXPO_PUBLIC_API_URL` in `.env`.
- Voice coach uses `@elevenlabs/react-native@1.3.1` (WebRTC only) plus
  `@elevenlabs/client`. The app never holds an ElevenLabs API key: the backend mints
  a short-lived `conversation_token`, `overrides`, and `dynamic_variables` via
  `POST /api/v1/voice-calls/{id}/session`.
- Do not commit `.env`, `.metro.log`, or `build-log.txt`.

## Current state

- Branch: `feat/voice-coach-phase-2-3` (created from `main` at `fba3a49`) for
  voice-coach phase 2 push/incoming calls and phase 3 detail/summary work.
- Voice coach screens live in `src/app/voice-coach/` and the Coach tab is
  `src/app/(client)/coach.tsx`.
- Push notifications use `expo-notifications`; `app.json` now includes the
  `expo-notifications` plugin config and `extra.eas.projectId` on this branch.
- Local Oppo F9 test device uses `adb reverse tcp:8080 tcp:8080` and
  `adb reverse tcp:8081 tcp:8081`; Metro runs on port 8081. Local `.env` uses
  `EXPO_PUBLIC_API_URL=http://127.0.0.1:8080` for USB testing.
- Uncommitted local config present in the working tree (do not lose it):
  - `.env`: local `EXPO_PUBLIC_API_URL` value.
  - `app.json`: iOS `bitcode: false`; Android permissions `CAMERA`,
    `SYSTEM_ALERT_WINDOW`, `WAKE_LOCK`, `BLUETOOTH`; Expo Router web
    `asyncRoutes`; EAS `projectId`.
  - `package.json`: `android` / `ios` scripts use `expo run:*`.

## Change log

### 2026-12-31 - voice coach phases 2 and 3

- Branch `feat/voice-coach-phase-2-3` created from `main` (`fba3a49`).
- Phase 2 push/incoming calls:
  - Added `src/features/voice-coach/notifications.ts`: foreground notification
    handler, Android high-importance `coach_calls` channel, post-sign-in
    permission flow, Expo push token with Android native FCM fallback, SecureStore
    dedupe/rotation sync via `POST /devices`, `DELETE /devices/{id}` unregister,
    and a cold-start/foreground notification-response observer mapping
    `coach_call` payloads to `/voice-coach/incoming/[id]`.
  - Added `src/app/voice-coach/incoming/[id].tsx`: incoming-call UI with Accept
    (mic permission + session mint), Decline (`POST /voice-calls/{id}/decline`),
    45s timeout (local missed state + close call), unavailable/declined/missed
    states, and back-to-coach fallback.
  - Wired push registration and notification observer into `src/app/_layout.tsx`
    (`Gate`, only when signed in + onboarded) and device unregister into
    `signOut()` in `src/auth/session.ts` before logout/token clear.
  - Added `registerDevice`, `unregisterDevice`, `declineVoiceCall` helpers and
    `RegisteredDevice`/`PushTokenType` types; added `declined` to
    `VoiceCallStatus` and `CALL_STATUS_LABELS`.
  - Installed `expo-notifications` (~58.1.12) in `package.json`/`package-lock.json`
    and added its app.json config plugin (icon `android-icon-monochrome.png`,
    color `#222222`, default channel `coach_calls`, remote notifications) plus
    `extra.eas.projectId` for Expo push tokens.
- Phase 3 detail/summary:
  - Moved live call route to `src/app/voice-coach/call/[id]/index.tsx` (same URL)
    and bound the ElevenLabs conversation with `POST /voice-calls/{id}/conversation`
    on connect.
  - Added `src/app/voice-coach/call/[id]/summary.tsx`: call detail with status,
    meta, roast level, safety banner, summary, promises/excuses/mood/next goal,
    collapsible transcript, Call again/Back to coach, loading/error/offline
    states; polls only while `scheduled`/`ringing`/`in_progress`.
  - Updated `src/app/voice-coach/history.tsx` and `src/app/(client)/coach.tsx` to
    open live calls in the call screen and other rows in the summary; Coach home
    now shows the last completed call's promises (or summary snippet).
  - Added detail/bind helpers and `VoiceCallDetail`/`VoiceCallExtracted`/
    `VoiceCallTranscriptTurn` types.
- Docs updated: `docs/screens-and-routes.md`, `docs/CHANGELOG.md`, this file and
  the workspace `CLAUDE.md`.
- Verification: `npx tsc --noEmit --ignoreDeprecations 6.0` has no errors in
  changed voice-coach/api/coach/notifications files (19 pre-existing errors
  remain elsewhere); `npx expo lint` has no errors in changed files (pre-existing
  errors remain in `(client)/_layout.tsx`, `(trainer)/_layout.tsx`,
  `(trainer)/index.tsx`); `npx expo config --type introspect --json` succeeds and
  contains `coach_calls`, notification icon/color and default channel metadata.
- Local config preserved uncommitted: `.env`, `.metro.log`, `build-log.txt`,
  other local `app.json` hunks (iOS bitcode, Android CAMERA/SYSTEM_ALERT_WINDOW/
  WAKE_LOCK/BLUETOOTH permissions, Expo Router web `asyncRoutes`) and the
  `package.json` local `android`/`ios` `expo run:*` scripts. Only the
  `expo-notifications` plugin/projectId and dependency/lockfile changes are
  staged for this branch.
- Next: build/install a dev build with native notification config, configure
  push credentials (FCM/APNs or Expo) for the backend, test device registration
  and a scheduled push tap on the Oppo, then verify live call bind + summary
  after the backend phase 3 branch is deployed. No secrets were added to tracked
  files.

### 2026-12-28 - pushed CLAUDE.md change tracking to main

- Committed `CLAUDE.md` on `main` and pushed it to
  `origin/main` (`youssef-sherif900/fitness-app-expo`).
- Left machine-specific local changes (`.env`, `app.json`, `package.json`) and
  logs (`.metro.log`, `build-log.txt`) uncommitted, as documented in PR #17.
- Checked open frontend issues: none correspond to this documentation change;
  voice-coach phase 1 issue #9 is already closed.

### 2026-12-27 - voice coach verified with new ElevenLabs account

- No frontend credential or source change was needed for the new ElevenLabs key
  and agent: the call screen (`src/app/voice-coach/call/[id].tsx`) already starts
  the session from the backend response.
- Verified end-to-end on the Oppo phone: Coach tab -> Call me now -> call screen,
  live Egyptian Arabic conversation with the new backend agent, then End call.
- Backend-only fix on the same day: `first_message` override is no longer sent to
  ElevenLabs on the Free plan; the agent's default first message uses
  `{{user_name}}` for personalisation (see backend repo `CLAUDE.md`).

### 2026-12-27 - added CLAUDE.md change tracking

- Created this `CLAUDE.md` so every frontend change is recorded here.
