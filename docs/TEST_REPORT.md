# Testbericht – Phase 02

**Datum:** 2026-12-10 · **Version:** 0.2.0

**Umgebung:** Cloud-Container (Linux, Node 22.23.5), Playwright 1.63.0.
- Chromium headless mit WebGL 2 über SwiftShader (Software-Rendering)
- Zusätzlich Playwright-WebKit 26.6 und Firefox 155 (Linux), in einem separaten Browser-Pfad

Alle genannten Ergebnisse stammen aus echten Läufen. Was nicht ausgeführt wurde, ist ausdrücklich gekennzeichnet.

## Engines klar unterschieden

| Bezeichnung | Was es ist | In Phase 02 getestet? |
|---|---|---|
| **Chromium** (desktop / iphone / ipad) | Chromium mit Geräte-Emulation (Viewport, Touch, Pixeldichte) | ✅ ja, vollständig |
| **WebKit** (webkit-iphone / webkit-ipad) | Playwright-WebKit 26.6 unter **Linux**: dieselbe Engine-Familie wie Safari, aber ein anderer Build, eine andere Grafikschicht und ein anderes Betriebssystem | ✅ ja, vollständig |
| **Firefox** (Linux, headless) | Gecko ohne WebGL 2 im Container | ✅ ja; 3D-Tests übersprungen |
| **Echtes Safari** (iPhone, iPad, Mac) | — | ❌ **nicht getestet**, kein Gerät verfügbar |

## 1. Zusammenfassung

| Prüfung | Befehl | Ergebnis |
|---|---|---|
| TypeScript (strict) + Build | `npm run build` | ✅ 0 Fehler, Build erfolgreich |
| Unit-Tests | `npm test` | ✅ **73 / 73** bestanden (9 Dateien) |
| Balancing | `npm run balance` | ✅ 8 / 8 |
| Browser-Tests Chromium | `npm run test:e2e` | ✅ **81 / 81** bestanden (27 Tests × 3 Profile), 12.1 Min. |
| Browser-Tests WebKit/Firefox | `PW_EXTRA=1 … --workers 1` | WebKit ✅ **54 / 54**; Firefox 20 bestanden, 6 übersprungen, 1 Testfehler (behoben, siehe Abschnitt 4) |

## 2. Unit-Tests (Vitest 5.1.2)

| Datei | Tests | Neu in Phase 02 |
|---|---|---|
| `economy.test.ts` | 9 | – |
| `simulation.test.ts` | 6 | – |
| `upgrades.test.ts` | 8 | angepasst an 9 Ausbauten |
| `offline.test.ts` | 9 | – |
| `save.test.ts` | 14 | Migration v1 → v2, neue Felder, Normalisierung |
| `format.test.ts` | 3 | – |
| `balance.test.ts` | 8 | Sesselbahn und blaue Piste im Spielerverlauf |
| `facilities.test.ts` | 11 | **neu:** Freischaltung, eigene Kapazität, keine Doppelzählung (Besucher ≤ min(Nachfrage, Kapazität)), kein unplausibler Einkommenssprung, blaue Piste, Anlagen-Info |
| `robustness.test.ts` | 5 | **neu:** Speicher voll (Quota) → Backup wird geopfert, verständliche Meldung, andere Speicherfehler, `src/game` ohne DOM/Three/React, Wirtschaft unabhängig von der Tageszeit |

**Balancing-Report** (simulierter effizienter Spieler):
- Kauf #2 nach 46 s, #10 nach 22 Min., #20 nach 49 Min., #30 nach 1:26 Std., #60 nach 3:54 Std.
- Sesselbahn-Stufen nach 1:21, 3:18, 4:30, 4:41 und 5:05 Std.; blaue Piste nach 1:31, 2:00 und 2:52 Std.
- Letzter Kauf nach 5:11 Std. (74 Käufe). Nach 10 Std. liegt der Nettoertrag bei CHF 528'367/Std.; der minimale Nettoertrag beträgt CHF 11'778/Std.

## 3. Browser-Tests Chromium (gegen Production-Build unter `/alpine-empire/`)

Profile: **desktop** 1366×820 · **iphone** (iPhone-13-Emulation, Touch) · **ipad** (iPad gen 7, Touch).

- **Phase-01-Regression:** 16 Tests × 3 = 48, alle grün.
- **Phase 02:** 10 neue Tests in `phase02.spec.ts` und 1 neuer Mehrtab-Test in `game.spec.ts`, also 11 × 3 = 33.

| Neuer Test (Phase 02) | Prüft |
|---|---|
| Sesselbahn | Freischaltung bei Schlepplift-Stufe 3, Bau, Kapazität steigt |
| Blaue Piste | erst nach der Sesselbahn verfügbar, Bau |
| Migration | Phase-01-Spielstand (v1) lädt und wird als v2 gespeichert |
| Kamera und Antippen | 4 Ansichten mit Kamerafahrt, Verschieben per Maus (nur Desktop), Antippen der Talstation öffnet das Info-Fenster |
| Kaufschutz | Kaufknopf im Info-Fenster ist 450 ms gesperrt (MutationObserver), Link ins Ausbau-Menü |
| 2D-Ansicht | neue Anlagen sichtbar, gleiches Info-Fenster |
| Tag-Nacht | „Immer Tag“ und Uhr verändern die Wirtschaft nicht (Toleranz 3 % wegen Reputation) |
| Nur WebGL 1 | automatische 2D-Ansicht mit Hinweis |
| Offline-Start | Erster Besuch, **Server wird real abgeschaltet**, Neustart: 3D-Spiel läuft aus dem Service-Worker-Cache |
| Update | neue SW-Version → Hinweis „Update verfügbar“ → Speichern → Wechsel, Spielstand bleibt erhalten |

| Mehrere Tabs (neu) | Ein Tab auf dem Startbildschirm wird durch Speichervorgänge anderer Tabs nicht pausiert und übernimmt erst mit «Weiterspielen» |

**Letzter vollständiger Chromium-Lauf** (Stand Commit 171eac7): **81 / 81 bestanden**, 12.1 Min.

**Gefundener Fehler:** Im vorletzten Lauf scheiterte «pauses a second tab» auf dem iPad-Profil, in Wiederholungen 3 von 6 Mal. Ursache war ein **echter Fehler im Spiel**, nicht im Test: Speicherte der aktive Tab, während der zweite Tab noch auf dem Startbildschirm stand, pausierte sich der zweite Tab selbst. Der Fehler ist behoben (siehe Changelog). Der neue Test schlägt ohne die Korrektur fehl und besteht mit ihr. Danach bestanden die Persistenz-Tests 60 / 60 Mal (4 Wiederholungen × 3 Profile).

## 4. Browser-Tests WebKit und Firefox

Profile: **webkit-iphone**, **webkit-ipad**, **firefox**. Ohne GPU-Argumente, mit 1 Worker.

Verlauf:
1. Erster Lauf (2 Worker): 60 bestanden, 14 fehlgeschlagen. Ursachen:
   - In WebKit blockieren `setOffline` und `route` auch den Service Worker („internal error“). Der Offline-Test schaltet deshalb jetzt einen eigenen Server tatsächlich ab.
   - Maus-Drag funktioniert in WebKit nicht bei Touch-Emulation.
   - Wettlauf im Update-Test.
   - Klickfläche der 2D-Ansicht zu klein.
   - Hochformat-Ausschnitt der 2D-Ansicht abgeschnitten.
2. Zweiter Lauf: 68 bestanden, 6 übersprungen, 4 fehlgeschlagen.
3. Dritter Lauf: 70 bestanden, 6 übersprungen, 2 fehlgeschlagen. Beide Fehler betrafen webkit-ipad: Timeout beim ersten Klick auf „Spiel starten“. Die Wiederholung mit `--repeat-each 3` bestand 6 / 6.
4. **Letzter vollständiger Lauf** (Stand Commit 171eac7): **74 bestanden, 6 übersprungen, 1 fehlgeschlagen**.
   - WebKit: alle **54 / 54** Tests bestanden.
   - Firefox: Der Layout-Test mass das Ausbau-Panel während seiner Einblend-Animation (1 px über dem Rand). Das war ein Fehler im Test. Er wartet jetzt das Ende der Animation ab. Danach bestand der Test in WebKit und Firefox 6 / 6 (2 Wiederholungen) und in Chromium 3 / 3.

Übersprungen sind 6 Tests in Firefox: Die 3D-Tests laufen nicht, weil Firefox im Container kein WebGL 2 hat; der Service-Worker-Test läuft dort nicht. **Das Spiel startet in Firefox automatisch in 2D, die übrigen Firefox-Tests sind grün.**

Nachgewiesen in WebKit (Linux):
- 3D-Welt mit WebGL 2
- Speichern und Laden
- Offline-Fortschritt
- Touch-Antippen
- Offline-Start über den Service Worker
- Update-Ablauf
- 2D-Fallback

## 5. Grafiklast (gemessen, `renderer.info`, Szene „Gesamtgebiet“, alle Anlagen gebaut)

| Qualität | Draw Calls | Dreiecke |
|---|---|---|
| Niedrig | 147 | 87'288 |
| Mittel | 253 | 291'072 |
| Hoch (inkl. Schattenpass) | 253 | 463'768 |

Auf „Niedrig“ fallen im Vergleich zu „Hoch“ rund 42 % weniger Draw Calls und rund 81 % weniger Dreiecke an. Ausserdem gibt es dort keine Schatten, weniger Bäume und Felsen und eine geringere Auflösung. Der 30-FPS-Modus bleibt erhalten.

**Bildraten:** Im Container liegen sie wegen des Software-Renderings bei etwa 10 FPS und sind **nicht aussagekräftig**. Werte von echter Hardware liegen nicht vor.

## 6. Visuelle Prüfung

- 13 Aufnahmen nach Phase 02 und 8 Vorher-Aufnahmen liegen in `docs/screenshots/phase-02/`, dazu die Collage `vorher-nachher.png`.
- Die Bilder habe ich selbst gesichtet. Daraufhin korrigiert:
  - Gipfelform (zuvor runde Buckel und Kegel)
  - zu viele Felsen
  - Kamerawinkel
  - zu hohes Phone-HUD
  - abgeschnittene Umlaut-Punkte in den KPI-Kacheln
  - Ansichtswahl, die durch das Info-Fenster schien
  - Beschriftung der Verbesserung im Info-Fenster

## 7. Nicht durchgeführt / Einschränkungen

- **Keine Tests auf echten Geräten:** weder iPhone, iPad, Mac noch Android. **Die Kompatibilität mit iOS/iPadOS 18 ist nicht nachgewiesen.** Abgesichert ist nur, was sich prüfen liess: Build-Ziel es2020, keine APIs jenseits von Safari 18 und die Testläufe mit Playwright-WebKit.
- PWA-Installation („Zum Home-Bildschirm“) und Offline-Start auf iOS sind nicht getestet.
- Echte GPU-Leistung und Akkuverbrauch sind nicht gemessen.
- Es gibt keine Langzeittests (> 1 Std.) auf Speicherlecks.
