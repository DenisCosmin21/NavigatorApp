# NavigatorApp V4: funcții, unde le găsești, cum le testezi

APK: `NavigatorApp-V4-release.apk`. Instalează-l pe telefon și permite locația precisă și notificările.

## Harta pe scurt

```
┌──────────────────────────────────────────┐
│ [🔍 Unde vrei să ajungi?]         (👤)   │ ← căutare · cont
│ (Acasă) (Mașina) (★ favorite…)           │ ← scurtături
│                                          │
│                  ● tu                    │
│                                          │
│                                   (N)    │ ← busolă
│                                   (◎)    │ ← centrează pe mine
│ (SOS)                             (+)    │ ← SOS · meniul cu toate funcțiile
└──────────────────────────────────────────┘
```

**Meniul `+`** din colț deschide: Prieteni · Parcare · Favorite · Alarme · Statistici · Funcții.

**Funcții** are:
- comutatoare: Detectare accident, Timer parcare, Am ajuns, Alertă de zonă, Istoric destinații;
- butoane: Locurile mele, Contacte SOS, Alarme, Widget, Cont și prieteni, Prezentarea.

> Pentru funcțiile cu prieteni ai nevoie de **2 telefoane și 2 conturi** care sunt prieteni (Cont → Prieteni → Adaugă după username).

## Funcții de bază

| Funcție | Unde o găsești | Cum testezi |
|---|---|---|
| Locația ta exactă | Se deschide direct pe tine | Deschide aplicația: harta pornește pe punctul albastru. Ieși din aplicație, mergi puțin, revino: harta te urmează. |
| Căutare + traseu | Bara de sus | Caută o adresă → **Vezi traseul** → apare linia albastră și „km · min” → **Start** → navigarea pornește în aplicație: sus următorul viraj („100 m · Virează la dreapta pe …”), jos minute, km, ora sosirii și **Oprește**. Pe emulator: `adb emu geo fix <lng> <lat>` pe traseu. Ieși de pe traseu → „Recalculez traseul…”; la destinație → „Ai ajuns”. Fără voce, fără Google Maps. |
| Alege un loc pe hartă | Atinge oriunde pe hartă | Apare fișa locului, cu traseu și favorite. |
| Temă luminoasă / întunecată | Automat | Schimbă modul întunecat din setările telefonului; aplicația și harta se schimbă. |
| Prezentarea de start | Funcții → Prezentarea | Se reiau cele 4 ecrane de început. |
| Indiciu meniu | Lângă bila `+` | La primele porniri apare „Toate funcțiile sunt aici”; dispare după prima apăsare. |

## Locuri și parcare

| Funcție | Unde o găsești | Cum testezi |
|---|---|---|
| Setează Acasă | Scurtătura „Setează Acasă” | Alegi „Unde sunt acum” sau locul ales pe hartă; scurtătura devine **Acasă**, iar o atingere te duce acolo. |
| Favorite | Fișa locului → Salvează la favorite; meniul `+` → Favorite | Salvează un loc; apare în listă și ca scurtătură sus. |
| Am parcat | Scurtătura „Am parcat” sau meniul `+` → Parcare | O atingere salvează locul; apare „P” pe hartă și mesajul „Am salvat locul mașinii” cu **Anulează**. |
| Du-mă la mașină | Scurtătura „Mașina” sau Parcare | Selectează mașina ca destinație. |
| Timer „Plătit până la” | Parcare → 30 min / 1 h / 2 h | Pune 30 min; notificarea „Plătit până la…” vine cu 10 minute înainte, și cu aplicația închisă. Se oprește din Funcții → Timer parcare. |
| Statistici | Meniul `+` → Statistici | Pornește un traseu cu Start și condu; apar călătoriile, km, viteza medie și grafic pe 7 zile. Totul rămâne pe telefon. |
| Alarmă GPS | Meniul `+` → Alarme | Alege o destinație, pune 1 km, **Salvează și activează**; telefonul sună când ajungi la 1 km, și cu aplicația închisă. |
| Widget | Funcții → Widget | Se adaugă pe ecranul telefonului; atingi un loc și aplicația se deschide pe el. |
| Istoric destinații | Funcții → Istoric destinații (cu cont) | Pornit: destinațiile cu Start apar în Cont. |

## Prieteni (2 telefoane)

| Funcție | Unde o găsești | Cum testezi |
|---|---|---|
| Prieteni | Cont (👤) → Prieteni | Alegi un username → Adaugă după username → celălalt acceptă. Apare bulina roșie pe 👤 la cereri noi. |
| Locație live | Meniul `+` → Prieteni → 15 min / 1 oră / 4 ore | Telefonul B vede pe A pe hartă (marcaj mov), și cu aplicația lui A închisă. B primește notificare. |
| Sunt pe drum + traseul prietenului | Alege destinația → **Vezi traseul** → Prieteni → „Sunt pe drum spre…” | B vede la A ora estimată de sosire și **drumul lui** (linie mov plină), plus pe unde a trecut (linie punctată). Se oprește singur la sosire. |
| Am ajuns | Funcții → Am ajuns (pornit) | La final de „Sunt pe drum”, B primește „A a ajuns”. |
| Alertă de zonă | Funcții → Locurile mele → Acasă / Birou, rază 200 m | A salvează un loc și pornește locația live. Când A iese din zonă și apoi intră, B primește „A a plecat de la…” și apoi „A a ajuns la…” (cel mult o dată la 10 min). |
| Grupuri | Prieteni → Grup nou | Creezi un grup din prieteni și partajezi „cu grupul”; membrii se văd cu marcaje portocalii. |
| Link de urmărire | Prieteni (în timp ce partajezi) → Trimite link de urmărire | Deschide linkul pe orice telefon sau PC: vezi poziția pe hartă, actualizată la 10 s. |

## Siguranță

| Funcție | Unde o găsești | Cum testezi |
|---|---|---|
| SOS | Butonul roșu SOS | **Trimite SOS** pornește partajarea cu toți prietenii (marcaj roșu la ei, notificare) și deschide SMS-ul către contactele SOS. Mesajul îl trimiți tu. Există și **Sună la 112** și **Oprește SOS**. |
| Contacte SOS | Funcții → Contacte SOS | Adaugi numere de telefon; rămân doar pe telefon. |
| Detectare accident | SOS → Detectare accident (sau comutatorul din Funcții) | **Testează (simulează un impact)** → apare „Ești bine?” cu 30 s; dacă nu răspunzi, pornește SOS. |

## Dacă ceva nu merge

| Problemă | Ce verifici |
|---|---|
| Nu apare locația | Locația precisă e permisă? GPS-ul e pornit? |
| Nu vin notificări | Notificările aplicației sunt permise? Ești logat? |
| Prietenul nu te vede | Sunteți prieteni (Cont → Prieteni)? Partajarea e pornită (notificarea „Prietenii îți văd locația”)? |
| Nu apare traseul prietenului | Prietenul a pornit „Sunt pe drum” **după** ce a apăsat „Vezi traseul”. |
| Timerul de parcare nu sună | Funcții → Timer parcare e pornit? Optimizarea bateriei permite aplicația? |
