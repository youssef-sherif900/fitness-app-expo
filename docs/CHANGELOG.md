# Documentation Changelog

All changes to the frontend handbook. Behaviour changes must add an entry here in the
same merge request.

## 2026-12-31 - voice coach phases 2 and 3

### Added

- Push notifications for incoming coach calls (`expo-notifications`): Android
  `coach_calls` high-importance channel, permission flow after sign-in, `POST /devices`
  token registration with refresh/rotation tracking and `DELETE /devices/{id}` on
  sign-out, and a notification-response observer that routes `coach_call` taps (including
  cold start) to `/voice-coach/incoming/[id]`.
- `/voice-coach/incoming/[id]`: incoming-call screen with Accept (mic permission +
  session validation), Decline (`POST /voice-calls/{id}/decline`), 45-second ring
  timeout, and declined/missed/unavailable states.
- `/voice-coach/call/[id]/summary`: detail screen using `GET /voice-calls/{id}` with
  summary, promises, excuses, mood, next goal, safety banner, collapsible transcript,
  Call again/Back to coach, and polling only while `scheduled`/`ringing`/`in_progress`.
- API helpers/types: `getVoiceCallDetail`, `bindVoiceCallConversation`,
  `declineVoiceCall`, `registerDevice`, `unregisterDevice`, `VoiceCallDetail`,
  `VoiceCallExtracted`, `VoiceCallTranscriptTurn`, `RegisteredDevice`, `PushTokenType`,
  and the `declined` call status/label.
- App config: `expo-notifications` plugin (icon, `#222222` tint, default channel
  `coach_calls`) and `extra.eas.projectId` for Expo push tokens.

### Changed

- Live call route moved to `call/[id]/index.tsx` (same `/voice-coach/call/[id]` URL)
  and binds the ElevenLabs conversation id with `POST /voice-calls/{id}/conversation`
  as soon as the SDK connects.
- History rows now show status/date/duration/adherence/roast/safety and open live calls
  to the call screen and other rows to the summary; Coach home shows the last completed
  call's promises or summary snippet.

## 2026-12-05 - voice coach phase 1

### Added

- `(client)/coach` now has a Voice coach card: enabled state, persona, dialect, tone,
  schedule summary, **Call me now**, recent calls, and links to settings/history.
- `voice-coach` stack with `settings.tsx`, `history.tsx`, and `call/[id].tsx`.
  - Settings covers the enable toggle, persona, roast intensity 0-3 with a consent
    dialog above 0, dialect, call days/time/timezone, optional voice ID, and
    off-limits topics. Saves with `PUT /coach/preferences` and surfaces field errors.
  - History reads cursor-paginated `GET /voice-calls` and can resume a scheduled or
    ringing call. Completed rows stay read-only until the phase 3 detail screen.
  - The live call screen requests microphone permission, mints
    `POST /voice-calls/{id}/session`, starts the ElevenLabs WebRTC session with
    `conversation_token`, `dynamicVariables` and `overrides`, and shows avatar,
    speaking/listening state, elapsed time, mute, **Tone it down**, and **End call**.
- API helpers/types for coach preferences, call history, call-now, and session.

### Changed

- Ending a call releases the SDK session, invalidates the recent/history queries, and
  returns to `/(client)/coach`.
- **Tone it down** lowers `roast_intensity` through `PUT /coach/preferences` and sends a
  contextual update to the live agent until the phase 4 endpoint exists.

### Removed

- The temporary phase 0 `voice-spike` route, its API helper, and `docs/voice-spike.md`.
  Phase 1's live call screen replaces the spike.

### Contract note

- `@elevenlabs/react-native@1.3.1` only supports WebRTC and rejects `signedUrl`. The app
  therefore starts sessions with the backend's `conversation_token`; the returned
  `signed_url` is kept for the WebSocket transport but is not passed to the RN SDK.

## 2026-11-21 - v1.0 initial handbook

Verified against `docs/nutrition-training-systems` @ `e2a3bb1`.

### Added

- `README.md` — stack, run commands, repository map, current status, working agreement.
- `nutrition-system.md` — onboarding/targets, food search/scan/custom foods, serving
  picker, diary, saved meals, weekly deficit, weight trend, SQLite schema and sync
  queue, nutrition defects `FE-N01…FE-N10`.
- `workout-system.md` — program lifecycle, guided generator rules, manual builder,
  editor, templates, exercise media/guides, workout execution gap, defects
  `FE-W01…FE-W16`.
- `screens-and-routes.md` — full route inventory, guards, params, dead `/explore` route.
- `api-integration.md` — request wrapper, token lifecycle, endpoint usage table, error
  mapping, idempotency, pull/merge contract, drift `FE-D01…FE-D08`.
- `prd-alignment.md` — requirement matrix for all client/trainer IDs and PRD sections.
- `prd-addendum-v1.1.md` — corrections, new requirement IDs, definition of done, open
  decisions.
- `CHANGELOG.md` — this file.

### Findings recorded (not fixed here)

- `FE-D01` refresh posts the token in the body without a bearer header; the backend
  authenticates the refresh token as a bearer token, so refresh always fails and the
  session is cleared on the first 401.
- `FE-D02` social login sends `token`; backend expects `id_token`.
- `FE-D03` `logsSummary` permits omitted dates; backend requires `from` and `to`.
- `FE-D04` every non-401/429 4xx queue failure is marked permanent.
- `FE-N01` barcode scan does not surface non-404 errors and can leave the camera busy.
- `FE-N04` quick-add repository function is unreachable from any screen.
- `FE-W01`/`FE-W02` no workout player, history, PRs or volume UI.
- `FE-W14`/`FE-W15` trainer status hardcoded and four trainer tabs are 0-byte files.
- README still claims Expo SDK 57; installed package is SDK 58.

### Verified

- No automated tests or E2E flows exist; only `expo lint` is scripted.
- Local persistence covers food logs, weights and the sync queue only.
- Program payloads match the backend `ProgramService::dayRules()` shape
  (`rep_range.min/max`), despite the backend’s other training defects.

### Clarified

- `README.md` and `workout-system.md` now state that this docs-only branch is based on
  `main` @ `089daea`, while the exercise image/guide assets and components described in
  the workout page are committed on `docs/nutrition-training-systems` @ `e2a3bb1` and
  are therefore not part of this MR’s diff.

### Not changed

- No application code, assets, or configuration was modified.
- The pre-existing exercise media/guide work was already committed in `e2a3bb1`; this
  branch only adds `docs/`.
