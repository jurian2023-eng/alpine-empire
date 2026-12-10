# Testbericht – Phase 03 (0.3.0-alpha)

**Datum:** 2026-12-10 · **Version:** 0.3.0-alpha (Branch, nicht veröffentlicht)

**Umgebung:** Cloud-Container (Linux, Node 22), Playwright 1.63.0.
- Chromium headless mit WebGL 2 über SwiftShader (Software-Rendering)
- Playwright-WebKit 26.6 und Firefox 155 (Linux) in einem separaten Browser-Pfad

Alle Ergebnisse stammen aus echten Läufen. Was nicht ausgeführt wurde, ist gekennzeichnet. Die Ergebnisse der früheren Phasen stehen weiter unten.

## P3.1 Zusammenfassung

| Prüfung | Befehl | Ergebnis |
|---|---|---|
| TypeScript (strict) + Build | `npm run build` | ✅ 0 Fehler |
| Unit-Tests | `npm test` | ✅ **138 / 138** (16 Dateien) |
| Balancing (erste Stunden) | `npm run balance` | ✅ 8 / 8 |
| Langzeit (28 Tage, 7 Strategien) | `BALANCE_REPORT=1 npx vitest run tests/unit/longterm.test.ts` | ✅ 8 / 8, Tabellen in `docs/BALANCING.md` |
| Browser-Tests Chromium (desktop, iphone, ipad) | `npm run test:e2e` | ✅ **99 bestanden**, 6 übersprungen (Live-Tests ohne `LIVE_URL`) |
| Browser-Tests WebKit/Firefox | `PW_EXTRA=1 … --workers 1` | ✅ **93 bestanden**, 12 übersprungen, 0 fehlgeschlagen (WebKit iPhone/iPad: alle 3D- und Service-Worker-Tests grün; Firefox: 3D und Service Worker übersprungen, da im Container nicht verfügbar; 6 Live-Tests ohne `LIVE_URL`). Nach der letzten UI-Korrektur Phase 03 erneut: Chromium 18 / 18, WebKit + Firefox 18 / 18 |
| GitHub-CI | Push/PR | ✅ grün für 8cb644b und 818df7f (Push + PR #4). Der Zwischenstand e611fb8 war rot: Ein alter E2E-Test erwartete noch Spielstand-Version 2; ab 3265721 behoben |

## P3.2 Neue Unit-Tests

| Datei | Tests | Prüft |
|---|---|---|
| `guests.test.ts` | 20 | Gästegruppen: Anteile, Parameter, **Summen = Gesamtwerte (keine Doppelzählung)**, Ruf/Marketing/Schnee; blaue Piste zieht Fortgeschrittene; Erfahrene bleiben klein. Engpässe Lift/Parkplatz/Nachfrage, Wartezeit begrenzt, volle Pisten. Preis: Wirkung = 1 beim Richtpreis, monoton, geklemmt, Extreme ohne unbegrenztes Einkommen, Standardpreis gut. Einnahmen/Kosten: alle Kategorien, Kiosk/Parkplatz erst mit Anlage, mehr Gäste ⇒ mehr variable Kosten; `EconomyModifiers` neutral |
| `analysis.test.ts` | 11 | Prognose konsistent (Preis, Fehlbetrag, Gewinn, Amortisation); **iPhone-Fall 588 → 756 P/h als Nachfrage-Problem**; Marketing bei vollem Lift als Lift-Problem; «lohnt sich nach»; Empfehlung immer mit positivem Gewinn; Preisprognose; bester Preis 90–115 %; Investitionsübersicht; Spätspiel-Kosten |
| `history.test.ts` | 5 | eine Probe je 15 Min., Summen = Lebenszeit-Statistik, **online = offline**, Begrenzung, Speichern/Laden, defekte Einträge verworfen |
| `migration-021.test.ts` | 8 | beide echten 0.2.1-Spielstände: alle Werte unverändert, Rückschreiben als v3 mit Backup, Neu-Export importierbar, Offline-Fortschritt ohne Auffälligkeiten |
| `offline-periods.test.ts` | 8 | 10 Min., 1 Std., 8 Std., 24 Std., 72 Std., 7 Tage: Offline = Online (< 1 % Abweichung, gekappt auf 24 Std.); 72 Std. und 7 Tage = 24 Std.; Neuladen ohne Doppel-Gutschrift; geteilte Abwesenheiten addieren sich |
| `longterm.test.ts` | 8 | 28 Tage, 7 Strategien mit echtem Offline-Code: endliche Werte, immer profitabel, Vollausbau aktiv nach mehreren Tagen, 8-Std./täglich ≈ eine Woche, Wochenspieler durch 24-Std.-Grenze gedeckelt, Extrempreise schlechter, Inhalt abschliessbar |
| `progression.test.ts` | 4 | Stufen früh/mittel/spät/geplant, Reihenfolge, automatische Abläufe |
| angepasst | – | `economy`, `facilities`, `save` (v1 → v3), `upgrades`, `balance` |

## P3.3 Neue Browser-Tests (`tests/e2e/phase03.spec.ts`, je Profil)

| Test | Prüft |
|---|---|
| echter localStorage-Spielstand 0.2.1-alpha | lädt mit allen Werten, wird als v3 gespeichert |
| echte Exportdatei 0.2.1-alpha | Import über die Oberfläche |
| iPhone-Befund 588 → 756 | Karte zeigt «unverändert», Gewinn negativ, Begründung «Die Nachfrage ist der Engpass» |
| Spielstart | Engpass Lift, Schlepplift-Karte empfohlen / hilft beim Engpass |
| Finanzen | alle 5 Reiter, Verlauf nach Abwesenheit gefüllt, Preisprognose vor dem Übernehmen, übernommener Preis wird gespeichert |
| Mobile Menüs | Panel im Hochformat ≤ 52 % Höhe, Aufklappen, **3D-Ansicht rückt das Gebiet über das Panel**, kein horizontaler Überlauf, Einleitung nicht abgeschnitten, Reiter passen |

## P3.4 Visuelle Prüfung

- 10 Aufnahmen im iPhone-12-Format (390 × 844, Pixeldichte 2) liegen in `docs/screenshots/phase-03/` (`node scripts/capture-ui-phase03.mjs`).
- Ich habe die Aufnahmen selbst gesichtet. Daraufhin korrigiert:
  - Gipfel weiterhin spitz → Spitze abgerundet
  - Baumenü verdeckte genau Dorf und Lifte → Ansicht wird über das Panel verschoben
  - Kennzahl-Kacheln brachen auf 390 px um → eine Zeile je Kennzahl
  - doppelte Zeile im Gästefluss ausgeblendet
  - Auslastung über 100 % (Rechenfehler bei Parkplatz-Engpass) behoben
  - Kartentexte und Engpass-Box widersprachen sich (aktuell vs. langfristig) → Texte sagen «Langfristig»
- Grafiklast (Draw Calls/Dreiecke) wurde **nicht neu gemessen**. Geändert haben sich nur Geländeform, Pistentextur und Kamera; Objektanzahl und Materialien sind gleich.

## P3.5 Nicht durchgeführt

- Kein Test von 0.3.0-alpha auf echter Hardware. FPS, Akku, PWA-Installation und Offline-Fortschritt auf dem iPhone sind weiter unbestätigt.
- Kein Live-Test: 0.3.0-alpha ist nicht veröffentlicht.

---

# Frühere Phasen: Testbericht Phase 02 und 02.1 (Live-Alpha)

## Engines klar unterschieden

| Bezeichnung | Was es ist | In Phase 02 getestet? |
|---|---|---|
| **Chromium** (desktop / iphone / ipad) | Chromium mit Geräte-Emulation (Viewport, Touch, Pixeldichte) | ✅ ja, vollständig |
| **WebKit** (webkit-iphone / webkit-ipad) | Playwright-WebKit 26.6 unter **Linux**: dieselbe Engine-Familie wie Safari, aber ein anderer Build, eine andere Grafikschicht und ein anderes Betriebssystem | ✅ ja, vollständig |
| **Firefox** (Linux, headless) | Gecko ohne WebGL 2 im Container | ✅ ja; 3D-Tests übersprungen |
| **Echtes Safari** (iPhone, iPad, Mac) | — | ❌ **nicht getestet**, kein Gerät verfügbar |

## 1. Zusammenfassung (Phase 02)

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

## 7. Phase 02.1 – CI und Live-Prüfung der veröffentlichten Version

### GitHub-CI
- Die CI war seit Phase 01 **rot**, was in den Berichten zu Phase 01 und 02 nicht erkannt wurde.
- Ursache: Zwei parallele Browser teilten sich auf dem GitHub-Runner die Software-Grafik; Seiten reagierten zeitweise nicht mehr.
- Korrektur: ein Worker, 2 Wiederholungen mit Trace, Artefakt-Upload bei Fehlern; Kamerafahrten laufen nach Echtzeit.
- Ergebnis: **81 / 81** bei Push und PR (Commits a7b4c60 und 7db1106), ohne dass Wiederholungen nötig waren.
- Ein Push-Lauf scheiterte einmal schon beim Installieren der Browser (Infrastruktur, vor jedem Test) und wurde neu gestartet.

### Veröffentlichung
- URL: https://jurian2023-eng.github.io/alpine-empire/
- Deploys: Run 48587587986 (v0.2.0-alpha) und Run 48607027581 (v0.2.1-alpha, Commit 965164f)
- Live-Version laut `version.json`: `0.2.1-alpha-aa3754e84d`

### HTTP-Prüfung (curl)
- `/`, `index.html`, `sw.js`, `version.json`, `manifest.webmanifest` und alle Icons liefern 200 mit korrekten MIME-Typen.
- `/alpine-empire` ohne Schrägstrich antwortet mit 301 auf `/alpine-empire/`.
- HTTPS mit HSTS, keine Anmeldung nötig.
- Alle **14 Dateien der Service-Worker-Precache-Liste** liefern 200.
- `index.html` enthält nur relative Pfade (`./`).

### Gefundener und behobener Fehler (Patch 0.2.1-alpha)
**WebKit: Die Seite lud beim ersten Besuch gelegentlich von selbst neu.**
- **Nachweis:** 2 / 12 und 2 / 16 Erstbesuche gegen die Live-Seite, belegt mit einem Ereignisprotokoll: `state installed ctrl=true` → `controllerchange` → `beforeunload`.
- **Ursache:** WebKit meldet `installed` des ersten Service Workers teils erst, wenn er die Seite schon steuert; die Erstinstallation galt dadurch als Update.
- **Nach dem Patch:** **0 / 30** Erstbesuche mit Neuladen.
- **Grenze des Nachweises:** Lokal liess sich der Wettlauf auch mit künstlicher Latenz nicht auslösen; der Nachweis stammt aus der Live-Umgebung.

### Komplette Testsuite gegen die Live-Seite (`LIVE_URL=… npx playwright test`, v0.2.1-alpha)

| Engine | Ergebnis |
|---|---|
| Chromium (desktop, iphone, ipad) | ✅ **81 bestanden**, 6 übersprungen, 0 fehlgeschlagen |
| WebKit 26.6 Linux (webkit-iphone, webkit-ipad) und Firefox 155 | ✅ **76 bestanden**, 11 übersprungen, 0 fehlgeschlagen |

**Übersprungene Tests:**
- 2 Tests pro Profil (Offline-Start mit eigenem Server, simuliertes neues Deployment) brauchen den lokalen Testserver. Für die Live-Seite ersetzt sie `live.spec.ts`: erster Besuch online, Browser-Neustart mit **vollständig gekapptem Netz** (toter Proxy, nachgeprüft). Ergebnis: Das Spiel startet aus dem Cache, der Spielstand ist da, die Einnahmen laufen weiter. Das gilt für Chromium in allen 3 Profilen und für WebKit in beiden Profilen.
- In Firefox: 3D-Tests (kein WebGL 2 im Container) und Service-Worker-Tests (in Playwright-Firefox nicht verfügbar).

**Live in allen Engines geprüft:**
- Erreichbarkeit und Laden aller Ressourcen ohne Fehler (keine fehlgeschlagenen Anfragen, keine JS-Fehler)
- Manifest (`start_url`/`scope` = `./`); kein Update-Hinweis und kein Neuladen beim Erstbesuch
- Spielstart, 3D-Welt (Chromium und WebKit) und 2D-Ersatzansicht
- Automatische Einnahmen, Ausbau-Käufe, Speichern, Neuladen, Offline-Fortschritt ohne Doppel-Gutschrift
- Mehrere Tabs, Export/Import, Migration v1 → v2
- Kamera und Antippen (Touch-Emulation), Info-Fenster mit Kaufschutz
- Tag-Nacht rein optisch, Layout im Hoch- und Querformat

**Hinweis zu Firefox im Container:** Playwright-Firefox vertraut dem TLS-Proxy des Cloud-Containers nicht (`SEC_ERROR_UNKNOWN_ISSUER`, eigener Zertifikatsspeicher). Für Live-Läufe in Firefox ist deshalb `ignoreHTTPSErrors` gesetzt. Für die Website selbst ist das nicht relevant; Chromium und WebKit prüfen das Zertifikat normal.

**Live-Screenshots:** `docs/screenshots/phase-02-1/live-*.jpg` (Desktop, iPad quer, Smartphone hoch, Info-Fenster).

## 8. Nicht durchgeführt / Einschränkungen

- **Kein Test auf dem iPhone 12 des Auftraggebers** (iOS 18.7.8) – er folgt durch den Auftraggeber.
- **Keine Tests auf echten Geräten:** weder iPhone, iPad, Mac noch Android. **Die Kompatibilität mit iOS/iPadOS 18 ist nicht nachgewiesen.** Abgesichert ist nur, was sich prüfen liess: Build-Ziel es2020, keine APIs jenseits von Safari 18 und die Testläufe mit Playwright-WebKit.
- PWA-Installation („Zum Home-Bildschirm“) und Offline-Start auf iOS sind nicht getestet.
- Echte GPU-Leistung und Akkuverbrauch sind nicht gemessen.
- Es gibt keine Langzeittests (> 1 Std.) auf Speicherlecks.
