# Screens and Routes

Complete route inventory for the Expo Router tree, with the guard that makes each
screen reachable, what it does, and the states it handles.

> Source of truth: `src/app/`. Every file under `src/app/` is a route; `_layout.tsx`
> files define navigators. `typedRoutes` is disabled in `app.json`, so route strings are
> not type-checked.

## 1. Navigation model

`src/app/_layout.tsx` mounts a single root `<Stack>` and gates groups with
`Stack.Protected`:

| Guard | Group / route | Meaning |
|---|---|---|
| `status === 'out'` | `(auth)` | No access token |
| `status === 'in' && !onboarded` | `(onboarding)` | Signed in but setup incomplete |
| `status === 'in' && onboarded` | `(client)`, `(trainer)`, food modals, `program`, `settings`, `voice-coach` | Normal app |

`src/app/index.tsx` is the launcher: it waits for bootstrap, then redirects to
`/(auth)/sign-in`, `/(onboarding)/goal`, `/(trainer)` (trainer mode for a trainer
account), or `/(client)`.

Session bootstrap (`src/auth/session.ts`) reads the access token, calls `GET /me`, and
chooses trainer mode only when the saved mode and `user.is_trainer` both allow it.
Offline at launch keeps the session and falls back to the local onboarding flag.

## 2. Auth routes (`(auth)`)

| Route | File | Purpose | Notes |
|---|---|---|---|
| `/sign-in` | `(auth)/sign-in.tsx` | Email + password | Zod validation; 422 field errors attach to inputs; link to register |
| `/register` | `(auth)/register.tsx` | Name, email, password (≥8) | On success stores tokens and continues to onboarding |

Not implemented as screens, although API helpers exist: Sign in with Apple/Google
(`socialLogin`), email verification/resend, forgot password, reset password, session
list/revoke. The auth group has no “forgot password” link.

## 3. Onboarding routes (`(onboarding)`)

Anchor: `/goal`. Shared `OnbShell` provides progress, title, subtitle, Back/Continue.
Step count is 6 for lose/gain, 5 for maintain.

| Route | File | Purpose |
|---|---|---|
| `/goal` | `goal.tsx` | Lose / maintain / gain; seeds weekly rate |
| `/body` | `body.tsx` | Sex, birth date, height, current weight, optional target |
| `/activity` | `activity.tsx` | Five activity levels |
| `/rate` | `rate.tsx` | Weekly pace (skipped for maintain) |
| `/diet` | `diet.tsx` | Diet preferences and allergies; submits profile + recalculate |
| `/targets` | `targets.tsx` | Calorie/macro result, server notices, “Start tracking” |

`/rate` is skipped by navigating from `/activity` directly to `/diet` when the goal is
maintain. `/targets` can be opened directly; it falls back to
`GET /nutrition/targets/current`.

## 4. Client tabs (`(client)`)

Bottom tabs: **Today**, **Nutrition**, **Training**, **Progress**, **Coach**.

| Route | File | Purpose | Key states |
|---|---|---|---|
| `/(client)` | `index.tsx` | Today dashboard: remaining kcal, macro bars, workout card, quick weigh-in, meals, copy/save actions | skeleton, target error, diary error, empty, pending rows, undo toast |
| `/(client)/nutrition` | `nutrition.tsx` | Target + source, weekly deficit chart, target history, recalculate | skeleton, error, no history, coach-managed |
| `/(client)/training` | `training.tsx` | Current program, days, exercise preview | skeleton, error, 404/empty, program |
| `/(client)/progress` | `progress.tsx` | Smoothed weight trend, weekly slope, weigh-in list, edit/delete | skeleton, error, empty, delete confirm, undo |
| `/(client)/coach` | `coach.tsx` | Voice coach card: settings summary, Call me now, recent calls, links to settings/history. Human coach: enter an invite code, or see name, shared scopes (toggle), pause/resume, end coaching (confirm) | skeleton, error, empty, coach disabled, call limit, offline |

## 5. Food routes (root modals)

Declared in the root stack with `presentation: 'modal'` (except custom, which is pushed
inside the same protected stack).

| Route | File | Purpose |
|---|---|---|
| `/food/search` | `food/search.tsx` | Debounced search, recents, frequent, popular, pagination, serving sheet, scan |
| `/food/scan` | `food/scan.tsx` | Camera permission rationale, barcode scan, not-found → custom food |
| `/food/details` | `food/details.tsx` | Food detail, servings, add, report wrong data, edit custom |
| `/food/custom` | `food/custom.tsx` | Create/edit custom food (barcode prefill, log on create) |
| `/food/saved` | `food/saved.tsx` | Saved meals list, one-tap relog into a meal, delete |

Query params:

- `meal` — `breakfast|lunch|dinner|snack`, carried through search/scan/details.
- `id` — food id for details/custom edit.
- `barcode` — prefill for custom food after a failed scan.

## 6. Program routes (`program`)

Stack with hidden headers. Reachable only when signed in and onboarded.

| Route | File | Purpose |
|---|---|---|
| `/program/create` | `create.tsx` | Choose guided setup, manual builder, or template |
| `/program/wizard` | `wizard.tsx` | 5-step guided generator with editable preview |
| `/program/builder` | `builder.tsx` | Manual program editor from scratch |
| `/program/[id]` | `[id].tsx` | Program detail; publish/start; exercise previews |

There is no `/program` index route; `/program/:id` is the only way to view a program,
and it is reached after create/publish or from the Training tab.

## 7. Settings (root)

| Route | File | Purpose |
|---|---|---|
| `/settings` | `settings.tsx` | Account identity, client/trainer mode switch (dual-role only), sync badge, reset local data, sign out, RepDB attribution, delete account (type DELETE) |

Settings does **not** include profile editing, units, language, notification/quiet
hours, connected health data, or data export UI. `exportMyData` exists in the API
client but is unused.

## 8. Voice coach routes (`voice-coach`)

Stack with hidden headers, declared inside the signed-in/onboarded guard. The
Coach tab is the entry point; the stack owns settings, history, the incoming-call
screen, the live call and the post-call summary.

| Route | File | Purpose | Key states |
|---|---|---|---|
| `/voice-coach/settings` | `voice-coach/settings.tsx` | Enable toggle, persona, roast intensity (consent dialog above 0), dialect, call days/time/timezone, voice ID, off-limits topics; saves with `PUT /coach/preferences` | loading, error, offline, field errors, saved |
| `/voice-coach/history` | `voice-coach/history.tsx` | Cursor-paginated `GET /voice-calls`; rows show status/date/duration/adherence/roast/safety, live rows open the call, other rows open `/voice-coach/call/[id]/summary` | loading, error, empty, pagination |
| `/voice-coach/incoming/[id]` | `voice-coach/incoming/[id].tsx` | Push/deep-link target for a scheduled/ringing call: Accept requests mic permission and mints `POST /voice-calls/{id}/session` before opening the live call; Decline calls `POST /voice-calls/{id}/decline`; a 45s ring timeout stops the UI and closes the call | ringing countdown, accepted, declined, missed, unavailable, mic denied, error |
| `/voice-coach/call/[id]` | `voice-coach/call/[id]/index.tsx` | Requests mic permission, mints `POST /voice-calls/{id}/session`, starts the ElevenLabs WebRTC session with `conversation_token`, dynamic variables and overrides, and binds the conversation with `POST /voice-calls/{id}/conversation`. Shows avatar, speaking/listening state, elapsed time, mute, Tone it down and End call | connecting, connected, muted, error, permission denied, offline |
| `/voice-coach/call/[id]/summary` | `voice-coach/call/[id]/summary.tsx` | Reads `GET /voice-calls/{id}` and shows status/meta, roast level, safety banner, summary, promises, excuses, mood, next goal and collapsible transcript; polls while scheduled/ringing/in_progress, then stops. Offers Call again and Back to coach | loading, error, offline, pending (incoming webhook), completed |

The live call screen uses `useConversation` for state and
`useConversationControls` for `startSession`/`endSession`. The app never holds the
ElevenLabs API key. Ending a call releases the SDK session, binds/invalidates the
recent, history and detail queries, and returns to `/(client)/coach`; completed calls
open the summary. Coach home also shows the last completed call's promises or summary.

`Tone it down` lowers `roast_intensity` through `PUT /coach/preferences` and sends a
contextual update to the live agent. The dedicated phase 4 endpoint can replace the
PUT when it ships.

### Push notifications (`expo-notifications`)

- `src/features/voice-coach/notifications.ts` asks for permission after sign-in when
  the user is onboarded, creates the Android high-importance channel `coach_calls`,
  registers the token with `POST /devices` (`EXPO_PUBLIC_EAS_PROJECT_ID` /
  `extra.eas.projectId`, with Android native FCM fallback), and follows token rotation
  via `addPushTokenListener`. Sign-out calls `DELETE /devices/{id}` before logging out.
- Tapping a `coach_call` notification (foreground, background or cold start) routes to
  `/voice-coach/incoming/[id]` once the signed-in guard is ready; payload fields are
  only `type`, `call_id`, `caller_name` and `expires_at`.
- `app.json` configures the `expo-notifications` plugin (monochrome icon, `#222222`
  tint, default channel `coach_calls`) and `extra.eas.projectId`.

## 9. Trainer tabs (`(trainer)`)

Bottom tabs: **Clients**, **Inbox**, **Templates**, **Alerts**, **Profile**.

| Route | File | State |
|---|---|---|
| `/(trainer)` | `index.tsx` | Read-only roster from `GET /trainer/clients`; 11 KB |
| `/(trainer)/inbox` | `inbox.tsx` | **0 bytes** |
| `/(trainer)/templates` | `templates.tsx` | **0 bytes** |
| `/(trainer)/alerts` | `alerts.tsx` | **0 bytes** |
| `/(trainer)/profile` | `profile.tsx` | **0 bytes** |

Stack routes for coaching: `/invites` (trainer: pick scopes, create and share an invite via the share sheet,
list and cancel open invites; opened from “Invite a client” on the roster) and `/invite/[code]` (client: preview,
choose scopes, accept or decline; also the target of `fitness://invite/<code>`).

There is no client-detail route, plan editor, target editor, or chat.

## 10. Unreachable / dead routes

| Route | File | Issue |
|---|---|---|
| `/explore` | `explore.tsx` | Leftover Expo starter screen (“This starter app includes example code…”). Not declared in the root stack and not linked from the app. References starter assets and `@/hooks/use-theme`. Safe to delete. |

## 11. Route-level behaviours worth knowing

- **Modal transitions** — food search/scan/details/saved are modals; closing returns to
  the screen that opened them. `router.back()` is used throughout, so deep links directly
  into a modal may land with no back stack.
- **Deep links** — scheme `fitness`. `fitness://invite/<code>` opens `/invite/[code]`.
  `coach_call` push taps (and `fitness://voice-coach/incoming/<id>` payloads) open
  `/voice-coach/incoming/[id]`. No route handlers exist yet for chat or check-in reminders.
- **Back behaviour** — onboarding and program flows override back inside their headers;
  Android hardware back follows the stack.
- **Guards are group-level** - `settings`, `program`, `voice-coach`, and food routes are all
  inside the signed-in/onboarded guard, so a signed-out deep link cannot open them.
- **Voice calls are app-wide** - `ConversationProvider` wraps the root stack. The call
  screen must call `endSession()` on unmount so leaving the route releases the
  microphone; the call record itself is finalized by the backend/ElevenLabs webhook.
- **Push registration is session-scoped** - the root `Gate` starts notification
  registration and the notification-response observer only when signed in and
  onboarded; `signOut()` unregisters the device before revoking the session.
- **No not-found screen** - Expo Router's default unmatched-route behaviour applies.

## 12. Adding a screen

1. Put route files only under `src/app/`; keep components/hooks in `src/features`,
   `src/components`, or `src/lib`.
2. Add the route to the correct `Stack.Protected` group in `src/app/_layout.tsx`, or to
   the relevant `_layout.tsx`.
3. Use `Screen`/`Txt`/`Card`/`Button` and theme tokens so light/dark both work.
4. Provide loading, empty, error and offline states; give destructive actions undo or a
   confirmation.
5. Add accessibility labels/roles and ≥44 pt touch targets.
6. Update this page and [CHANGELOG.md](CHANGELOG.md) in the same MR.
