# NavigatorApp V4: cum e făcută

Versiunea finală, din 14 decembrie 2026. Codul e pe branch-ul `v4`, iar APK-ul e `NavigatorApp-V4-release.apk`.

## 1. Tehnologii folosite

| Ce | Pentru ce |
|---|---|
| React Native 0.88 + TypeScript | Toată aplicația (ecrane, logică) |
| Kotlin (Android nativ) | Ce trebuie să meargă cu aplicația închisă: partajare locație, alarme, widget, notificări |
| Google Maps (`react-native-maps`) | Harta, traseele, marcajele |
| Google Places + Routes API | Căutarea adreselor și calculul traseului |
| Firebase Authentication | Cont cu email și parolă |
| Firebase Realtime Database | Prieteni, grupuri, poziții live, favorite și istoric în cont |
| Cloudflare Worker (`worker/`) | Trimite notificările push (gratuit, fără plan Blaze) |
| Firebase Cloud Messaging | Livrează notificările pe telefon |
| Firebase Hosting (`hosting/`) | Pagina web a linkului de urmărire |
| AsyncStorage | Ce rămâne doar pe telefon: parcare, statistici, locurile mele, setări |
| Expo Sensors | Busola și detectarea accidentului (accelerometru) |
| Jest + node:test | Teste automate |

## 2. Unde e codul fiecărei funcții

### Harta și locația

| Funcție | Fișiere | Când rulează |
|---|---|---|
| Ecranul principal (harta, butoanele) | `components/GoogleMap.tsx` | Mereu |
| Locația ta (punctul albastru) | `components/map/useLiveLocation.ts`, `services/locationService.tsx` | GPS la 1–2 s; pozițiile imprecise care vin imediat după una precisă sunt ignorate |
| Centrare pe tine la pornire și la revenire | `GoogleMap.tsx` (AppState) | La deschiderea aplicației și la fiecare revenire în ea |
| Căutare destinație | `components/search/`, `services/placesService.tsx`, `android/.../PlacesModule.kt` | Când scrii în bara de sus |
| Traseu + navigare în aplicație | `services/directionsService.tsx` (traseu + pași în română), `components/map/navMath.ts`, `components/map/useNavigation.ts`, `components/NavigationOverlay.tsx`, `ScreenModule.kt` (ecran aprins) | „Vezi traseul”, apoi „Start” |
| Busolă, viteză | `components/map/useMotionSensors.ts` | Viteza apare de la 2 km/h |
| Tema luminoasă / întunecată | `components/theme.ts`, `components/map/darkMapStyle.ts` | Urmează setarea telefonului |

### Meniu, ecrane, mesaje

| Funcție | Fișiere |
|---|---|
| Bila din colț cu meniul | `components/ui/RadialMenu.tsx` |
| Panouri de jos (glisează în jos ca să închizi) | `components/Panel.tsx` |
| Dialoguri și mesaje scurte (toast) | `components/ui/Dialog.tsx` |
| Pagina Funcții | `components/FeaturesPanel.tsx` |
| Prezentarea de la prima pornire | `components/Onboarding.tsx` |
| Login, cont | `components/auth/AuthScreen.tsx`, `components/auth/Account.tsx` |

### Parcare, favorite, statistici, alarme

| Funcție | Fișiere | Unde se salvează |
|---|---|---|
| Parcare + timer „Plătit până la” | `components/ParkingPanel.tsx`, `components/map/useParking.ts`, `android/.../ParkingReminder.kt` | Telefon; notificarea vine cu 10 min înainte, prin AlarmManager |
| Favorite, „Setează Acasă” | `components/map/useFavoriteLocations.ts`, `services/favoritesService.ts` | Telefon (fără cont) sau Firebase (cu cont) |
| Istoric destinații | `services/firebase.ts`, `components/RouteHistoryList.tsx` | Firebase, doar dacă îl pornești |
| Statistici călătorii | `components/StatsPanel.tsx`, `components/map/useTripStats.ts`, `tripMath.ts` | Telefon (de la 15 km/h în sus) |
| Alarmă GPS („trezește-mă la stație”) | `components/Alarms.tsx`, `android/.../ArrivalService.kt`, `RouteMath.kt` | Telefon; merge și cu aplicația închisă |
| Widget pe ecranul principal | `android/.../NavigatorWidget.kt`, `components/map/deepLink.ts` | Telefon |

### Prieteni și siguranță

| Funcție | Fișiere | Când rulează |
|---|---|---|
| Prieteni (username, cereri) | `services/social.ts`, `components/social/Friends.tsx` | Cont → Prieteni |
| Locație live (15 min / 1 h / 4 h) | `components/social/LivePanel.tsx`, `components/map/useLiveSharing.ts`, `android/.../LiveShareService.kt` | Trimite poziția la 10 s, și cu aplicația închisă |
| „Sunt pe drum” + ora sosirii | Aceleași fișiere + `RouteMath.kt` | Se oprește singur la 80 m de destinație |
| Traseul prietenului pe hartă | `components/map/pathMath.ts`, `useFriendTrails.ts` | Linie plină = drumul rămas; linie punctată = pe unde a trecut |
| Grupuri | `services/groups.ts` | Pozițiile se scriu în `glive/<grup>` |
| Link de urmărire (pentru oricine) | `hosting/index.html` | Pagina se actualizează la 10 s |
| SOS | `components/social/SosPanel.tsx`, `sos.ts` | SMS-ul îl trimiți tu, nimic nu pleacă automat |
| Detectare accident | `components/social/crash.ts`, `CrashAlert.tsx` | Impact de peste 4 g la peste 20 km/h → „Ești bine?” 30 s → SOS |
| „Am ajuns” | `LiveShareService.kt`, `worker/src/core.js` | La sosire, dacă e pornit în Funcții |
| Alertă de zonă (Locurile mele) | `components/ZonesPanel.tsx`, `components/map/zoneMath.ts`, `useZones.ts`, `LiveShareService.kt` | Doar cât partajezi; marjă de 40 m contra tremuratului GPS |
| Notificări push | `services/push.ts`, `android/.../PushService.kt`, `worker/` | Cereri de prietenie, partajare, SOS, grupuri, „Am ajuns”, zone |

## 3. Datele din Firebase (Realtime Database)

| Cale | Ce conține | Cine poate citi |
|---|---|---|
| `users/<uid>` | Profil, favorite, istoric | Doar tu |
| `usernames/`, `people/` | Username-uri și nume | Oricine logat (doar căutare exactă) |
| `requests/`, `sent/`, `friends/` | Cereri și prietenii | Cei implicați |
| `live/<uid>` | Poziția ta live (+ destinație, ETA, SOS, traseu) | Prietenii tăi |
| `groups/`, `myGroups/`, `glive/` | Grupuri și pozițiile din grup | Membrii grupului |
| `shared/<uid>/<token>` | Linkul de urmărire | Cine are linkul exact |
| `tokens/<uid>` | Dispozitivele pentru notificări | Doar tu |

Regulile sunt în `database.rules.json` și sunt publicate. Testul lor este `scripts/test-v2-rules.mjs`: 77 de verificări, toate trec.

## 4. Servicii externe

| Serviciu | Adresă / proiect | Ce face |
|---|---|---|
| Firebase | proiectul `navigatorapp-eu-7c42-ff547` | Cont, bază de date, hosting |
| Cloudflare Worker | `https://navigator-push.navigator-push.workers.dev` | Primește evenimentul de la aplicație, verifică login-ul și relația, trimite notificarea; limitează repetările (de ex. aceeași zonă, cel mult o dată la 10 min) |
| Google Cloud | cheile Maps și Routes | Harta, căutarea, traseele |

Cheile secrete nu sunt în git: `.env.local`, `android/app/google-services.json` și `worker/service-account.json` sunt ignorate.

## 5. Build și teste

```powershell
npx tsc --noEmit
```

```powershell
npx jest
```

```powershell
cd worker; npm test
```

APK-ul release se face din folderul `android`, cu `ANDROID_HOME` setat:

```powershell
.\gradlew.bat assembleRelease
```

Rezultatul e în `android\app\build\outputs\apk\release\app-release.apk`. Primul build durează în jur de 20–30 de minute, următoarele sunt mai rapide.

Starea testelor la versiunea finală:
- TypeScript: fără erori;
- teste aplicație: 27/27;
- teste worker: 9/9;
- reguli Firebase: 77/77.
