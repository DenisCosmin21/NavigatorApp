# NavigatorApp — Implementation Status

Last updated: 2026-12-10 (Milestone 1 session). Branch `feature/eusebiu-map-location`, HEAD `a3396ea` + uncommitted work (nothing committed/pushed by Claude).

## Environment (verified)
- Repo/branch OK. Firebase CLI 15.39.0, project `navigatorapp-eu-7c42-ff547` is current. GitHub CLI is at `C:\Program Files\GitHub CLI\gh.exe` (not on PATH), logged in as Eusebiu12355, WRITE access to DenisCosmin21/NavigatorApp.
- Android SDK: `C:\Users\fediu\AppData\Local\Android\Sdk` (`android/local.properties` correct). adb + emulator present. AVD: `Medium_Phone_API_37.0`.
- JDK 23 + Gradle 9.4.1 wrapper: **works**, no JDK change needed. Set `ANDROID_HOME` to the SDK path before building.
- First cold Gradle build ~20 min (native CMake for 4 ABIs); later builds are incremental.
- Emulator: first launch hung "offline"; fixed by cold boot: `emulator -avd Medium_Phone_API_37.0 -no-snapshot -gpu swiftshader_indirect`.

## Build
- `npx tsc --noEmit`: passes (re-run after my edits).
- `gradlew.bat assembleDebug`: **BUILD SUCCESSFUL** (20m32s).
- APK: `android/app/build/outputs/apk/debug/app-debug.apk` (~167 MB, all ABIs).
- It is a **debug build: needs Metro**. Run `npx react-native start` and `adb reverse tcp:8081 tcp:8081`. First bundle takes ~70 s on a cold cache; start the app only after `http://localhost:8081/status` answers, otherwise "Unable to load script". A standalone APK needs `assembleRelease` (not attempted).

## Changes made this session
1. `babel.config.js`: loads `EXPO_PUBLIC_*` from `.env.local`/`.env`. The React Native CLI does not load env files, so the Firebase key was `undefined` and the app crashed at startup with `auth/invalid-api-key`. (Restart Metro with `--reset-cache` after changing env.)
2. `components/GoogleMap.tsx`: restored the in-app route preview that the merge had dropped (`fetchRoute` was imported but unused; "See Directions" jumped straight to Google Maps).
   - "See Directions" now gets the API key from `PlacesModule.getApiKey`, calls `fetchRoute`, draws the polyline, fits the camera and shows the km/min badge.
   - New **Start** button on the badge calls `openDirections` (Google Maps hand-off) and saves the destination to history; **✕** clears the route.
   - Route errors show an alert instead of silently failing.

## Verified on emulator (Android API 37, mocked GPS at Bucharest)
- App starts and renders after the env fix (no crash).
- Google Maps renders (dark style), blue current-location marker shows at the mocked position.
- Places autocomplete returns results; selecting one places a marker and shows the destination card.
- Tapping the map selects a point; destination card and details sheet open.
- Details sheet (See Directions / Save to Favorites / Close) appears.

## NOT working / blocker
- **Route calculation fails: `Permission denied on the service`** from the Routes API (`routes.googleapis.com`). The Google Cloud project behind the Maps key probably does not have **Routes API** enabled, or the key's API restrictions exclude it. Needs the Google Cloud console (enable Routes API on the key's project / allow it in the key restrictions). Not changed by Claude. Until fixed, the preview, badge and Start button are **untested at runtime**.

## Not yet tested
- Location permission prompt flow (permissions were granted via adb; the in-app request was not observed).
- Speed/compass/heading behaviour, route preview rendering, Start hand-off, favorites, history, auth screens, arrival alarms (Milestone 2), release build, real device.
- `gradlew` warning noise: only deprecation/C++ warnings; no errors.

## Housekeeping notes
- Untracked/odd files in repo root: `NavigatorApp-fix.zip`, `NavigatorApp-integration-review.zip`, `apk-build.log` — left untouched.
- Three overlapping geolocation libs (`expo-location`, `react-native-geolocation-service`, `@react-native-community/geolocation`) — consider consolidating.
- The Firebase web API key was echoed once into this session's tool output by a script error (web keys are client identifiers, but restrict it in Google Cloud by package name/SHA).

## Next steps
1. User/Cloud: enable Routes API for the Maps key (or tell me and I will check with `gcloud`, if installed, after approval).
2. Re-test See Directions → preview → Start on emulator.
3. Verify permission prompt (revoke permission via `adb shell pm revoke`, relaunch).
4. Milestone 2: arrival alarms (`components/Alarms.tsx`, `ArrivalService.kt`, Manifest).


---
# Milestone 2 — Arrival alarms (2026-12-10)

## Changes
1. `components/GoogleMap.tsx`: `Alarms.tsx` was never mounted. Added an alarm button (⏰, green dot while an alarm is active), the `Alarms` panel, and an amber radius `Circle` on the map for the active alarm or a saved alarm previewed with "Pe harta".
2. `android/.../ArrivalService.kt`: **crash fix.** When the alarm fired, the service called `stopForeground()` then `startForeground()`; on Android 14+ a `location` FGS cannot be (re)started from the background -> `SecurityException`, service crashed and the alarm never rang. Now the foreground notification is updated in place with `NotificationManager.notify` (new `inForeground` flag), and the arrival notification replaces the tracking one.
3. Debug APK rebuilt (1m17s incremental), BUILD SUCCESSFUL.

## Verified on emulator (API 37, mocked GPS)
- Alarm panel opens; default radius 5 km, presets 2/5/10/20, custom radius field; saved alarms listed and **persist across app restart**.
- Arm: foreground service starts (type location, ongoing notification), state text shows live distance (3160 m); no trigger while outside the 2 km radius.
- App sent to background, GPS moved to ~957 m from destination: **alarm fires**, notification "Te apropii de destinatie" with Opreste / Amana 2 min actions, alarm-stream ringtone starts, no crash.
- Opreste action: service stops, ringtone stops, active alarm cleared.
- Distance uses `Location.distanceBetween` (geodesic); fix must be fresh (<=20 s) and accuracy <= min(150 m, radius/2).
- Fires once per arming (location updates removed after ring; auto-stops after 90 s).

## Not verified
- Amana 2 min (snooze) behaviour, "Pe harta" preview circle on screen, delete alarm, replace-active-alarm dialog.
- In-app permission prompt flow (permissions were pre-granted by adb); denied/limited-permission paths.
- Real device, Doze/battery optimisation, OEM background kill, screen-off for long periods, GPS-disabled path.

## Known limitations (document for users)
- Android 14+: a location foreground service can only be started while the app is visible. If the OS kills the service in the background, it cannot restart itself; the user must reopen the app and re-arm. `START_STICKY` restart from background is expected to fail; the code then stops with a message instead of crashing.
- Foreground-only location permission is used (no ACCESS_BACKGROUND_LOCATION); this is sufficient while the foreground service runs but is not a guarantee against battery savers / force-stop.
- Distance is straight-line, not road distance.
- UI strings are Romanian only.

## Next
- Milestone 3: Firebase auth/favorites/history verification (needs Routes API fix separately for route preview).


---
# Milestone 3 — Firebase / favorites / history (2026-12-10)

## Changes
- `services/firebase.ts` `recentDestinations` now returns coordinates (validated); `components/auth/Account.tsx` history items are tappable and open the destination on the map (`onSelectDestination` wired through `AuthScreen` -> `App.tsx`). This was the missing "reuse destinations" requirement.

## Verified
- `tsc --noEmit` passes.
- Firebase rules: `firebase deploy --only firestore:rules,database --dry-run` -> both **valid/compile**. **Nothing was deployed**; whether the live rules equal the local files is unknown (deploy needs owner approval).
- Guest favorites on emulator: saved favorites list displays and **persists across app restart**.
- Code review of auth: email/password validation, Firebase error mapping, AsyncStorage persistence (`getReactNativePersistence`), sign-out, password reset present. API key comes from `EXPO_PUBLIC_FIREBASE_API_KEY` (.env.local, git-ignored).

## Not verified (needs a test account; Claude did not create accounts in the real Firebase project without approval)
- Register / sign in / sign out / session persistence at runtime; cloud favorites; history opt-in switch, list, delete, tap-to-open.
- Firebase Auth "Email/Password" provider must be enabled in the console and Realtime Database + rules deployed for cloud features to work.

## Known gaps / notes
- Guest (local) favorites are not migrated to the cloud on first sign-in; signed-in users see only cloud favorites.
- `components/RouteHistoryList.tsx` + `services/savedRoutes*.ts` (older local route-history / Denis API) are **not mounted anywhere** after the modularisation merge; only the Account history (cloud, opt-in) is live. Decide whether to restore it.
- Route preview still blocked by Routes API permission (see Milestone 1).

## Next (for Claude or Codex)
1. Enable Routes API for the Maps key, re-test See Directions -> preview -> Start.
2. Create a test account (approved by owner) and verify auth, cloud favorites, history end to end.
3. Deploy rules only with owner approval (`firebase deploy --only firestore:rules,database`).
4. Decide on RouteHistoryList restoration and guest->cloud favorites migration.
5. `assembleRelease` + standalone APK test; real-device checks (permissions prompt, alarm in Doze).
6. Milestone 5 (friends / live sharing, rules already drafted in firestore.rules).

---
# Milestone 4 — Stabilisation (2026-12-10)

## Results
- `npx tsc --noEmit`: pass. `npx eslint .`: **0 errors**, 26 warnings (style only). `npx jest`: **2/2 pass** (App smoke test with mocked Firebase/GoogleMap/AuthScreen; polyline round-trip test).
- Fixed lint errors: unused `setFocusSearch`, missing `setGpsToast` hook dependency, inline style in Account, intentional ref-counter cleanup in `usePlaceSearch` (documented with eslint-disable).
- Debug APK (built after the ArrivalService fix, native code unchanged since): `android/app/build/outputs/apk/debug/app-debug.apk` (~167 MB). Needs Metro (`npx react-native start`, `adb reverse tcp:8081 tcp:8081`).
- Smoke run after final edits: app launches, no FATAL / ReactNativeJS errors in logcat.

## Feature status summary
| Area | Status |
|---|---|
| Android debug build, startup | Verified (emulator) |
| Google Maps render, location marker (mock GPS) | Verified |
| Places search + destination selection (search & map tap) | Verified |
| Route preview / Start hand-off | Implemented, **blocked**: Routes API permission denied (Google Cloud) |
| Arrival alarm: arm, background trigger, notification, stop, radius | Verified (emulator) |
| Alarm snooze/delete/preview circle | Implemented, untested |
| Guest favorites persist | Verified |
| Firebase auth, cloud favorites, history | Code-reviewed + rules dry-run valid; **runtime unverified** (needs test account) |
| Speed (>=2 km/h), compass/heading | Implemented, untested at runtime |
| Release APK | Not built |
| Real device, Doze/battery | Not tested |

## Remaining for a true V1
1. Enable Routes API for the Maps key (Google Cloud console) and re-test route preview.
2. Owner-approved test account to verify auth/cloud favorites/history; enable Email/Password provider; deploy rules (owner approval).
3. `assembleRelease` and a release-APK smoke test; real-device alarm test (screen off, battery saver).
4. Restore or remove orphaned `RouteHistoryList` + `savedRoutes*` services; guest->cloud favorites migration.
5. V2 (friends / live sharing) only after the above.

---
# Feature inventory (what the app has)

**Pre-existing (before this session, from Denis/Eusebiu/Codex):** animated splash screen; dark-styled Google Map (`PROVIDER_GOOGLE`); live GPS via `useLiveLocation` with "locating" screen and GPS toast; speed badge (hidden below 2 km/h); compass button / map rotation from `expo-sensors` (`useMotionSensors`); destination search with Google Places autocomplete (native `PlacesModule`) and tap-on-map / POI selection; destination card + details sheet; favorites (local for guests, Realtime DB for signed-in users, deduplicated by 4-decimal coordinates); email/password auth screen (register, sign in, reset password, validation, Romanian error messages); account screen with opt-in cloud destination history; Firebase rules (RTDB + Firestore incl. friendships/live-sharing drafts for V2); `ArrivalService.kt` + `Alarms.tsx` (alarm code existed but was not reachable from the UI).

**Added/fixed in this session:** Android debug build verified; startup crash fixed (`.env.local` loading in `babel.config.js`); alarm button + panel + radius circle mounted on the map; arrival-alarm crash fixed on Android 14+; in-app route preview restored (polyline, km/min badge, Start -> Google Maps, clear); history items reuse destination on the map; lint/test cleanup (0 lint errors, 2 Jest tests); this status document; `.gitignore` for local artifacts.

## Update 2026-12-10 (session 2: remaining tasks)

**Routes API: STILL BLOCKED (external).** Direct call to `routes.googleapis.com/directions/v2:computeRoutes` with the Maps key returns `403 PERMISSION_DENIED / ACCESS_DENIED` (service `routes.googleapis.com`). The legacy Directions and Geocoding APIs return `REQUEST_DENIED` ("not activated"), so the key's project does not have Routes enabled yet (or the key's API restrictions exclude it, or the key belongs to a different project than the one where it was enabled). The app code is correct and shows the error alert. **Manual action:** in Google Cloud Console, pick the project that owns the key in `~/.gradle/gradle.properties` (`GOOGLE_MAPS_API_KEY`), enable "Routes API", and under Credentials -> key -> API restrictions add "Routes API". Then retry "See Directions".

**Alarm - verified on emulator:** snooze 2 min (state "Amanata 2 minute", ringtone stops, service stays foreground, rings again after ~2 min); delete saved alarm removes it from the list; "replace active alarm?" dialog appears when arming a second one.
**Alarm - fix made, built, NOT runtime-verified:** deleting the active alarm while it was ringing left the foreground service alive (the "active" pref is cleared on ring, so the UI did not know it was ringing). Added a `ringing` pref (set on ring, cleared in `onDestroy` / cancel) exposed through `status`, and `Alarms.tsx` falls back to it so the "Opreste alarma" card shows while ringing. Needs one manual check: let the alarm ring, open the panel, press "Opreste alarma".

**Not done (no usage left / needs manual action):** Firebase auth / cloud favorites / history runtime check (needs an approved test account); speed/compass runtime check; release APK (`assembleRelease` not attempted). Checks run: `tsc --noEmit` OK, `assembleDebug` BUILD SUCCESSFUL, installed on emulator.

## Update 2026-12-10 (session 2, later)
- **Verified on emulator:** stopping an alarm while it rings (panel shows "Opreste alarma" via the new `ringing` pref; service stops, prefs cleared, no crash).
- **Compass:** button renders on the map; no crash. Speed: not shown with emulator fixes (they carry no speed) - inconclusive, needs a real device or a GPX with speed.
- **Release APK:** not built. `android/app/build.gradle` signs `release` with the debug keystore, so an APK would be installable but not publishable. A real keystore is needed for distribution.
- **PR #2 has merge conflicts with `main`**; resolve before merging.

## Update 2026-12-10 (Firebase, tested on local emulators only)
Production Firebase was NOT touched (no account created, no rules deployed). Added a dev-only switch in `services/firebase.ts`: with `EXPO_PUBLIC_USE_EMULATOR=1` in `.env.local` (and `__DEV__`) the app uses the Auth emulator (9099) and Realtime Database emulator (9000). Run: `firebase emulators:start --only auth,database --project navigatorapp-eu-7c42-ff547` plus `adb reverse tcp:9099 tcp:9099` and `adb reverse tcp:9000 tcp:9000`, then restart Metro with `--reset-cache`.
- **Verified (emulator, rules from `database.rules.json` active):** sign-up from the app creates the account and `users/<uid>/profile/displayName`; cloud favorite saved from the details sheet is written to `users/<uid>/favorites/<id>` and the star badge shows 1.
- **Not verified in-app:** route history write (needs a route, blocked by Routes API; also opt-in per user in Account). The payload built in `rememberDestination` was checked by reading it against the history rules (fields match), not executed.
- **Not verified:** sign-in after sign-out, password reset, sign-out; production auth/rules (needs Email/Password provider enabled and an approved rules deploy).
- **Known gap confirmed:** guest favorites (5) are not shown/migrated after sign-in.

## Update 2026-12-10 (Routes API resolved)
- **Cause:** the Maps key used by the app (`GOOGLE_MAPS_API_KEY` in `~/.gradle/gradle.properties`) does not belong to project `navigatorapp-eu-7c42-ff547` (its Credentials page only lists the auto-created Firebase browser key), so Routes API enabled there never applied to it.
- **Fix:** `components/GoogleMap.tsx` now prefers `EXPO_PUBLIC_ROUTES_API_KEY` (from `.env.local`, gitignored) and falls back to the Maps key. The dedicated key is restricted to Routes API only, no application restriction (it is shipped inside the JS bundle: acceptable for V1, move calls behind a backend before production).
- **Verified:** direct `computeRoutes` call -> HTTP 200; on the emulator "See Directions" draws the route polyline and shows "1.2 km · 5 min" with the Start button. Metro must be restarted with `--reset-cache` after changing `.env.local`.
- **Still open:** route history write (now testable: needs an account + history opt-in), Firebase production setup, release keystore, PR #2 conflicts.

## Update 2026-12-10 (route history + auth cycle, Firebase emulators)
Verified in-app on the emulator against local Firebase emulators (production untouched):
- Sign-up, sign-out, sign-in again with the same account.
- With "Salveaza destinatiile" on, pressing Start on a route writes `users/<uid>/routes/<id>` (name, destination, travelMode DRIVE, createdAt) - accepted by `database.rules.json`.
- The entry shows in Account -> "Ultimele 20 de destinatii"; tapping it opens the destination on the map.
Not verified: password reset, deletion of a history item, production Firebase (Email/Password provider + approved rules deploy). Emulator data is not persisted between runs.

## Update 2026-12-10 (production Firebase, guest favorites)
- **Deployed (approved by the owner):** `firebase deploy --only firestore:rules,database,auth` to `navigatorapp-eu-7c42-ff547` - Realtime Database rules, Firestore rules, Email/Password provider enabled. No data touched. Not yet tested against production from the app (only against emulators).
- **Guest favorites -> account:** `services/favoritesService.ts` copies local guest favorites into the account on first load after sign-in (idempotent ids), then clears the local copy. Covered by `__tests__/favoritesMigration.test.ts` (jest 3/3); not yet exercised on an emulator/device. Note: on a shared device the next person to sign in inherits the guest list.
- **Release APK:** signed with the debug keystore (see `android/app/build.gradle`); installable, not publishable. A real keystore is required for distribution.

## V2 (local branch `v2-friends-live`, not pushed)
Friends + live location, built on Realtime Database. Rules are NOT deployed to production yet.
- **Data / rules:** `usernames/<name> -> uid` (unique, exact lookup only, immutable), `people/<uid>` (username, displayName), `requests/<to>/<from>`, `friends/<uid>/<friend>` (only via an existing request), `live/<uid>` (owner writes, friends read, `until` max 1h). `scripts/test-v2-rules.mjs` -> 24/24 on the emulator.
- **App:** `services/social.ts` (data layer), `components/social/Friends.tsx` (Account -> Prieteni: pick username, add by username, accept/decline, remove), `components/map/useLiveSharing.ts` + map button with people icon (share for 1h with confirmation, stop with remaining time, friends as violet markers with "@user · acum X min"; writes throttled to 10 s; stops on unmount and after 1h).
- **Verified on the Android emulator against Firebase emulators** (second user driven by `scripts/v2-friend-bot.mjs`): taken-username error, claim username, send request, friend accepted -> list updates live, friend marker on the map + count badge, start sharing writes `live/<uid>`, stop removes it. Guest favorites migration also confirmed at runtime (5 favorites copied into the account).
- **Completed V2 (sent requests):** new `sent/<from>/<to>` index (rules: only alongside a real request, readable only by the sender; rules test now 29 checks, all pass). Account shows "Cereri trimise" with "În așteptare" + "Anulează"; adding someone who already asked you accepts automatically; accept/decline/cancel clear both sides atomically. Red badge with the number of incoming requests on the map profile button. Verified on the emulator: badge appears live, sent list, cancel removes request + index, mutual add makes both friends and clears the badge.
- **Not done / limits:** foreground-only sharing (closing the app leaves the last point until `until` expires; clients hide expired points); no push notifications for requests; no username change; production deploy of the new rules pending approval.

## V3 stage 1 (local branch `v3`, not pushed; rules NOT deployed to production)
- **Choosable share duration:** 15 min / 1 h / „Până ajung” (when a destination is selected; stops automatically within 80 m of it, at most 4 h) or 4 h. Rules: `live/<uid>/until` max now + 4 h.
- **Navigate to a friend:** tapping a friend's violet marker selects them as destination ("Name (@user)") and opens details. Fix: Android map `onPress` no longer overrides marker taps (`action === 'marker-press'` ignored).
- **Where I parked:** P button saves the current location (AsyncStorage, survives restarts), blue P marker, "Du-mă la mașină" / "Parchez aici" / "Șterge".
- **Username change:** Account -> Prieteni -> "Schimbă"; atomic update of `usernames/<new>`, `usernames/<old>` (freed) and `people/<uid>/username`; friendships kept. Rules prevent keeping two names, freeing a name without switching, or deleting someone else's name.
- **Bug fix:** usernames with "." crashed (Firebase keys can't contain dots); "." removed from the allowed pattern in app and rules.
- **Verified:** rules test 35/35 on the emulator; tsc, eslint, jest pass; all four features exercised on the Android emulator against Firebase emulators (second user via `scripts/v2-friend-bot.mjs`).
- **Pending:** production deploy of the V3 rules (needs approval). Next stages: background sharing + "Sunt pe drum" + route alarm; groups + SOS; FCM notifications, route link, widget.

## V3 stage 2 (local branch `v3`, not pushed; rules NOT deployed to production)
- **Background sharing (Android):** new `LiveShareService` (location foreground service + `LiveShare` native module) writes `live/<uid>` via the RTDB REST API every 10 s, refreshes the Firebase ID token itself, keeps running with the app in the background or closed, shows an ongoing notification with a Stop button, and removes the entry when it stops (time over, arrival, Stop, sign-out). JS keeps the old foreground-only path as a fallback where the native module is missing.
- **„Sunt pe drum”:** with a destination selected, the share dialog offers „Sunt pe drum”: friends see `spre <dest> · ajunge ~HH:MM` on the marker; ETA comes from the remaining distance along the computed route and the route's planned speed; stops itself within 80 m of the destination (max 4 h). Rules: optional `live/<uid>/dest` (string ≤ 100) and `eta` (number ≤ now + 4 h).
- **Route alarm:** when a route to the alarm's place is computed, the GPS alarm measures the distance left along the road ("X km pe traseu"); off the route (> 250 m) or without a route it falls back to the straight line. Shared math in `RouteMath.kt`, route handed over by `components/map/routePoints.ts`.
- **Verified:** rules test 39/39 on the emulator; tsc, eslint, jest pass. On the Android emulator against Firebase emulators: ETA published and decreasing (8.2 -> 0.5 min) with the app in the background and with the activity closed; auto-stop on arrival; Stop from the notification removes the entry; alarm showed 2.4 km pe traseu while only ~0.8 km away in a straight line (did not ring with a 1 km radius), then 1.4 km, then rang at 870 m along the route.
- **Fixed during testing:** native `start` resolved a Java `Long` (unsupported by the RN bridge) -> now a double.
- **Pending:** production deploy of the stage 2 rules (needs approval); a new APK for real phones (native code changed).

## V3 stage 3 (local branch `v3`, not pushed; rules NOT deployed to production)
- **Groups:** the 👥 button opens a „Locație live” panel: share with all friends or with one group (15 min / 1 h / 4 h / „Sunt pe drum”), create a group from your friends, leave it, or delete it (owner). Members of a group see each other on the map (orange markers, "<group> · @user · acum X min") while sharing with the group, even if they aren't friends with each other. Data: `groups/<gid>` (name, owner, members, createdAt), `myGroups/<uid>/<gid>`, positions in `glive/<gid>/<uid>`. Rules: only the owner creates/edits/deletes a group and can only add their friends; members read the group and its positions; each member writes only their own position and can leave (the owner can't leave, only delete). Code: `services/groups.ts`, `components/social/LivePanel.tsx`; the native service now takes a list of paths and a notification title.
- **SOS:** red SOS button on the map. „Trimite SOS” shares live with all friends for 1 h with an `sos` flag (friends see a red „SOS · Name” marker) and opens the SMS app with a help message and a Google Maps link to up to 5 emergency contacts (kept only on the phone). The user presses Send; nothing is sent automatically. Also „Sună la 112” and „Oprește SOS”. Rules: optional boolean `live/<uid>/sos`. Code: `components/social/SosPanel.tsx`, `components/social/sos.ts` (tested in `__tests__/sos.test.ts`).
- **Verified:** rules test 59/59 on the emulator; tsc, eslint, jest 5/5. On the Android emulator against Firebase emulators: group created from the app, sharing with it wrote only `glive/<gid>/<uid>` (not `live/`), two members shown as orange markers with count badge 2, notification „Grupul „…” îți vede locația”; a member leaving disappeared from the list; deleting the group removed `groups`, `myGroups`, `glive` and stopped the service. SOS wrote `live/<uid>` with `sos: true`, notification „SOS activ…”, the SMS app opened pre-filled for the contact (not sent), „Oprește SOS” cleared it; a friend in SOS showed as a red marker.
- **Pending:** production deploy of the stage 3 rules (needs approval); a new APK. Next stage: FCM notifications, route link page, widget.

## V3 stage 4 (local branch `v3`, not pushed)
- **Home-screen widget (Android):** "Navigator" widget with up to four places: the parked car, favorites named "Acasă…", then other favorites. The app keeps it current (`Widget.update`, `NavigatorWidget.kt`); a tap opens the app at `navigator://place?lat=..&lng=..&name=..` and the map selects that place (`components/map/deepLink.ts`, tested in `__tests__/deepLink.test.ts`).
- **Tracking link:** while sharing, „Trimite link de urmărire” in Locație live creates `shared/<uid>/<random token>` (32+ chars from `SecureRandom`), which the native service updates with the same position/ETA/SOS plus the sender's name, and opens the system share sheet. The link `https://navigatorapp-eu-7c42-ff547.web.app/l/<uid>/<token>` shows a page (`hosting/index.html`, Firebase Hosting) with the name, last update, destination + ETA, SOS banner, an OpenStreetMap map and "Deschide în Google Maps"; it refreshes every 10 s and says the share ended when it stops. Rules: anyone can read one exact link, nobody can list them, only the owner writes. The page sends no Referer except the site origin to the map frame, and is `noindex`.
- **Push notifications (FCM):** Cloud Functions in `functions/` (Realtime Database triggers, region europe-west1) notify: a friend request (recipient), a friend starting to share (friends; not every move), SOS (friends), being added to a group, a group member sharing (other members). Devices register under `tokens/<uid>/<token>` (owner-only rules); invalid tokens are removed after sending; sign-out unregisters the device. The app shows them with `PushService.kt` (channels "Prieteni și grupuri" and "SOS de la prieteni", high importance), also when closed. Push is active only in builds that have `android/app/google-services.json` (not in git); without it the app builds and runs normally.
- **Verified:** rules test 73/73; tsc, eslint, jest 7/7, functions unit tests 3/3. Functions emulator: every trigger fired with the right recipients and texts (sending stubbed in the emulator). Link page on the Hosting emulator: name, ETA, map, auto-refresh and the "ended" state.
- **To go live (needs the owner):** register an Android app in the Firebase project and add its `google-services.json`; Blaze plan (required by Cloud Functions); deploy rules, functions and hosting.

