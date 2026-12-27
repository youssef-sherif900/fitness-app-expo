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

- Branch: `main` at `d39d677` (includes merged exercise-previews PR #17 and
  voice-coach phase 1 PR #16).
- Voice coach screens live in `src/app/voice-coach/` and the Coach tab is
  `src/app/(client)/coach.tsx`.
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
