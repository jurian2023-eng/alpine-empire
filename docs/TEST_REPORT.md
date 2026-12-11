# Testbericht – Phase 06 (0.6.0-alpha)

**Datum:** 2026-12-11 · **Version:** 0.6.0-alpha (Branch `claude/alpine-empire-phase-06`, nicht veröffentlicht) · **Live:** 0.5.0-alpha

**Umgebung:** Cloud-Container (Linux, Node 22, 4 Kerne), Playwright 1.63.0.
- Chromium headless mit WebGL 2 über SwiftShader (Software-Rendering)
- Playwright-WebKit und Firefox (Linux) in einem separaten Browser-Pfad

Alle Ergebnisse stammen aus echten Läufen. Was nicht ausgeführt wurde, ist gekennzeichnet. Es wurden **keine Tests auf echten Geräten** durchgeführt, und es gibt **keine Messwerte echter Mobilgeräte**. Die Berichte der Phasen 05 und früher folgen weiter unten.

## P6.1 Zusammenfassung

| Prüfung | Befehl | Ergebnis |
|---|---|---|
| TypeScript (strict) + Production-Build | `npm run build` | ✅ 0 Fehler, `version.json` = `0.6.0-alpha-24180c0f8c` |
| Unit-Tests | `npm test` | ✅ **346 bestanden** (33 Dateien), 5 bewusst übersprungen: Benchmarks (`BENCH`), Szenario-Export (`DUMP_FILE`), Langzeitmatrix (`LONGTERM_REPORT`, 2 Tests). Davon die 2 Dateien mit Zeittests (`offline.test.ts`, `autopilot-perf.test.ts`) im isolierten zweiten Durchlauf |
| Balancing (erste 10 Std.) | `npm run balance` | ✅ 8 / 8 |
| Langzeit 30 Tage ohne Autopilot | `BALANCE_REPORT=1 npx vitest run tests/unit/longterm.test.ts --silent=false` | ✅ 11 / 11, Tabellen in `docs/BALANCING.md` 7.2 |
| Langzeit 3 Spieljahre (126 Tage), 18 Spieler | `LONGTERM_REPORT=1 npx vitest run tests/unit/longterm-autopilot.test.ts -t "long-term report" --silent=false` | ✅ 2 / 2 in 197 s, Tabellen in `docs/BALANCING.md` 7.3–7.4 |
| Offline-Benchmark | `npm run bench:offline` (3 Durchgänge à 15 Läufe) | ✅ Tabellen in P6.4 |
| Ruhige Schritte gegen 1-s-Schritte | `quiet-step.test.ts` + Messung | ✅ Abweichung ≤ 0,006 %, nicht bitgleich (P6.4) |
| Draw Calls, Dreiecke, Bundle: 0.5.0 (live) gegen 0.6.0 | Playwright-Skript, `renderer.info` | ✅ P6.4 |
| Browser-Tests Chromium (desktop, iphone, ipad) | `npm run test:e2e` | ✅ **165 bestanden**, 6 übersprungen (Live-Tests), 0 fehlgeschlagen, 12,5 Min. (Build `24180c0f8c`) |
| Browser-Tests WebKit/Firefox | `PW_EXTRA=1 … --workers 1` | ⚠️ **158 bestanden**, 12 übersprungen, **1 fehlgeschlagen** (WebKit iPhone, Service-Worker-Update: alter Cache nach 10 s noch sichtbar). Gelegentlicher Fehler, in den Wiederholungen nicht dauerhaft nachgestellt, siehe P6.5. 11,2 Min. (Build `24180c0f8c`) |
| Echter Update-Pfad 0.5.0 → 0.6.0 mit Service Worker | Skript, siehe P6.6 | ✅ Chromium 15 / 15, WebKit 15 / 15 Prüfungen |
| 12 Screenshots | Skript, `docs/screenshots/phase-06/` | ✅ selbst gesichtet (P6.7) |
| GitHub-CI | Push | ✅ auf `d2e6268` (Typecheck, Unit-Tests, Build, Browser-Tests). Der Zwischenstand `32be59e` war rot: ältere E2E-Tests erwarteten den alten Kalenderstart, behoben in `d2e6268`. ✅ auf `129fd37` (Code-Stand dieses Berichts): Typecheck, 346 Unit-Tests inkl. beider Zeittests, Build, Browser-Tests 163 bestanden + 2 «flaky» (bei der Wiederholung bestanden), 6 übersprungen, 39,6 Min. Die beiden flaky Tests (`phase04` «tapping a free plot …»: Kaufknopf nach 10 s noch gesperrt; `phase05` «hiring and dismissing …»: Einnahmen zwischen zwei Ablesungen grösser als der Lohn) waren schon in der CI von Phase 05 gelegentlich flaky (`76a5193`) und sind zeitabhängig auf dem langsamen CI-Rechner |

## P6.2 Neue und geänderte Unit-Tests

**Neu:**

| Datei | Tests | Prüft |
|---|---|---|
| `world.test.ts` | 33 | Kalender (42 Tage = 360 Spieltage, Saisons, exakte Tagesgrenzen); Wetter deterministisch, alle 10 Arten in plausibler Saison, Wertebereiche; Prognose = geplantes Wetter, ändert sich nicht bei Eintreffen; Schnee exakt (ein langer = viele kurze Schritte), Schmelze, Neuschnee, Beschneiung nur in Kältemonaten, Speichersee/Hochleistung; Wind je Lifttyp, nie unspielbar; Lawinensperren und Verbauung; Rettungsstation; jeder Gast einmal (Winter/Sommer); Verleih und Skischule nur im Winter; kein Bankrott ohne Sommer; Sommerangebote erhöhen das Jahresergebnis; Wirkungen gedeckelt; Veranstaltungen (nur in Saison, einmal bezahlt, Ruf genau einmal, höchstens zwei, nichts ohne Spieler); Offline = Online über mehrere Spieltage; Schrittweite unabhängig vom Tag; 24-Std.-Grenze auch für Wettertage; neue Anlagen vollständig konfiguriert und bei alten Spielständen 0 |
| `season-look.test.ts` | 18 | Darstellung folgt Kalender, simuliertem Wetter und Schnee; Niederschlagsart; Nebel; Herbstfarben; Beschneiungsfahnen nur bei laufenden Kanonen; «immer Winter»; Darstellung ändert den Spielstand nie; Schneegrenze (tief, keine, Frühling, steigt monoton); 2D-Farben; Einstellung `seasonLook`; Kalenderstart (16.–30. Dez., deterministisch, kein Sturmtag; neue Spiele wieder liftgebunden) |
| `migration-050.test.ts` | 14 (7 × lokal/Export) | echte 0.5.0-Spielstände → v6: Werte unverändert, Autopilot-Einstellungen erhalten, neue Erlaubnisse aus, Kalenderstart, erster Winter verdient wie 0.5.0, Abwesenheit deterministisch, Backup, Re-Export |
| `autopilot-phase06.test.ts` | 11 | neue Erlaubnisse aus; keine stille Erweiterung; Sommer/Sicherheit brauchen eigene Erlaubnis; Vollausbau-Strategie (alle Stufen, Reserve, Erlaubnisse, mehr als Nettogewinn); ruhige Saison; Veranstaltungen nur mit Erlaubnis und Marketingleitung |
| `quiet-step.test.ts` | 3 | ruhige Schritte (60 s) gegen 1-s-Schritte: Einnahmen < 0,01 %, Ruf < 0,01, Schnee < 0,01 cm, gleiche Stufen |

**Geänderte bestehende Tests** (begründet, keine Lockerung, um Fehler zu verdecken):

| Datei | Änderung | Begründung |
|---|---|---|
| `longterm.test.ts` | «immer Gewinn» → «zahlungsfähig»: Kontostand nie < 0, tiefstes Netto > −10 % des besten, Wert wächst | In der Nebensaison kostet ein Gebiet ohne Angebot Stillstandskosten. Ein kurzer kleiner Verlust ist gewollt, ein Bankrott nicht (Auftrag §10). |
| `longterm.test.ts` | Höchstpreis 150 % läuft 50 statt 30 Tage, eigener Test «completes too, but only after its reputation recovers in the second winter» | Im ersten Sommer fehlt dem teuren Gebiet der Ruf für die letzte Gondelstufe; der Test prüft jetzt, dass der Ausbau im zweiten Winter fertig wird (gemessen 34 Tage 18 Std.). |
| `analysis.test.ts` | Ausbau ohne Nutzen: «0 Gäste mehr» → «< 0,5 % mehr Gäste und Mehreinnahmen < 50 % der Kosten» | Über das Jahr füllen einige Spitzentage den Schlepplift, die Jahresprognose sieht deshalb wenige Gäste mehr. Die Aussage «lohnt sich nicht» bleibt geprüft. |
| `autopilot.test.ts` | Ziel der Strategien am Jahresmittel (`steadyEconomyOf`); Gewinn-Strategie am tatsächlich verdienten Betriebsergebnis der Abwesenheit | Ohne diese Änderung würde das Wetter des letzten Tages den Vergleich bestimmen. |
| `economy.test.ts` | Engpass-Szenario mit 52 cm Schnee; Fixpunkt-Test: Jahresmittel unabhängig vom Startruf | Der Test prüft Andrang, nicht Schnee; das Jahresmittel konvergiert jetzt über vier Saisons. |
| `facilities.test.ts`, `management.test.ts`, `migration-040.test.ts` | Vergleich mit `computeEconomy` über dieselben Tagesbedingungen (`currentConditions`); neue Verlaufszeile «Veranstaltungen» = 0 bei alten Spielständen | Signatur von `computeEconomy` um die Tagesbedingungen erweitert. |
| `save.test.ts` | `SAVE_VERSION` 6; Schneezonen werden geklemmt; Kalenderstart | Schema v6. |
| `upgrades.test.ts` | Nutzen der 11 neuen Anlagen im Jahresmittel | neue Anlagen. |
| `longterm-autopilot.test.ts` | Bericht: fünfte Strategie, Horizont 126 Tage (3 Spieljahre), Zeitlimit für die Berichtstests | Auftrag §18. Die geprüften Grenzen (14 Tage) sind unverändert. |
| `migration-050.test.ts`, `save.test.ts`, `season-look.test.ts` | Kalenderstart ab 16. Dezember statt 1. Dezember | Am 1. Dezember steigt die Saison erst an (Nachfrage 0,78); neue Spiele waren dadurch nachfragegebunden und der E2E-Test «Schlepplift ist der erste Engpass» schlug in allen drei Chromium-Profilen fehl. Die Spielregel wurde korrigiert, nicht der E2E-Test. |

## P6.3 Neue Browser-Tests (`tests/e2e/phase06.spec.ts`, je Profil, in der 2D-Ansicht)

| Test | Prüft |
|---|---|
| Wetter-Panel | Chip öffnet Panel mit Datum, heute, Schnee je Zone, Prognose 3 Tage, Jahreslauf, Veranstaltungen; schliessen |
| Wetterstation | Prognose 9 Tage auf Stufe 3 |
| Sommer | Datum Juli, Saison «Sommer», Tal schneefrei, Gruppen «Sommer» und «Sicherheit» im Menü «Bauen» |
| Weihnachtsmarkt | im Dezember planbar, einmal bezahlt, als geplant angezeigt |
| Einstellung | «Jahreszeiten darstellen» standardmässig an, abschaltbar, gespeichert |
| 0.5.0-Spielstand | echter localStorage-Spielstand von 0.5.0 erhält Kalender, wird als v6 gespeichert; neue Erlaubnisse aus |
| Angepasst | `helpers.ts`: Spielstand-Version 6, 11 neue Anlagen in der Vollausbau-Liste, Einstellung `seasonLook` |

## P6.4 Leistung (gemessen im Container)

**Offline-Berechnung 24 Std. mit Autopilot** (`npm run bench:offline`, 3 Durchgänge à 15 Läufe, ms; «kalt» = erster Lauf eines frischen Prozesses):

| Szenario | Aktionen | kalt (3 Durchgänge) | Median (warm) | p90 | max | 0.5.0: kalt / Median |
|---|---|---|---|---|---|---|
| Vollausbau, Manager Stufe 1 | 52 | 235–270 | 103–108 | 149–173 | 235–270 | 332 / 264 |
| Vollausbau, Manager Stufe 3 | 54 | 93–112 | 91–98 | 106–109 | 107–112 | 281 / 280 |
| Spätphase, Manager Stufe 1 | 55 | 374–424 | 235–245 | 247–261 | 374–424 | 383 / 315 |
| Spätphase, Manager Stufe 3 | 97 | 452–487 | 358–378 | 388–395 | 452–487 | 447 / 340 |
| Spätphase, Stufe 3, Wachstum | 99 | 446–477 | 353–368 | 390–415 | 446–477 | 434 / 355 |

**Ohne Autopilot** (gleiche Läufe):

| Szenario | kalt | Median | p90 | max | 0.5.0: kalt / Median |
|---|---|---|---|---|---|
| Start | 111–133 | 56–68 | 93–99 | 111–133 | 433 / 224 |
| Mittelstand mit Projekten, Preis 120 % | 83–98 | 53–56 | 61–64 | 83–98 | 222 / 217 |
| Spätphase mit Projekten, Preis 80 % | 52–56 | 42–43 | 48–50 | 52–56 | 236 / 228 |

**Bewertung:**
- Die Unit-Grenze von 500 ms besteht in allen Szenarien und wurde **nicht** angehoben.
- **Ohne Autopilot und im Vollausbau** ist 0.6.0 deutlich schneller als 0.5.0 (ruhige Schritte, siehe unten).
- **Spätphase mit Autopilot, CEO Stufe 3:** Hier ist 0.6.0 etwas langsamer als 0.5.0. Der Median liegt bei 353–378 ms (0.5.0: 340–355 ms), der kalte erste Lauf bei 446–487 ms (0.5.0: bis 447 ms).
  - Grund: In 24 Std. fallen 97–99 statt 83–84 Entscheidungen an, weil es 11 neue Anlagen gibt. Jede Entscheidung bewertet mehr Kandidaten.
  - Der Abstand zur Grenze ist klein (13 ms im schlechtesten kalten Lauf). Das ist ein Risiko für weitere Inhalte (Phase 07), siehe `docs/ROADMAP.md`.
- Die Messwerte schwanken in diesem Container deutlich (kalte Läufe ± 50 ms). Auf echten Mobilgeräten wurde nichts gemessen.

**Ruhige Schritte – nicht bitgleich (Abweichung von `CLAUDE.md`):**
- Phase 06 rechnet in ruhigen Abschnitten in Schritten bis 60 s (`BALANCE.quietStep`). Das ist Teil des neuen Simulationsmodells, das sich gegenüber 0.5.0 ohnehin ändert (Wetter, Jahreslauf). Die Ergebnisse sind aber **nicht bitgleich** mit 1-s-Schritten, wie `CLAUDE.md` es für reine Optimierungen verlangt.
- Messung (gleicher Spielstand, 60-s- gegen 1-s-Schritte, je 6 und 24 Std. offline):

| Szenario | Einnahmen | Ruf | Schnee | Stufen | Autopilot-Einträge | Rechenzeit 24 Std. (ruhig / 1 s) |
|---|---|---|---|---|---|---|
| Neues Spiel | ≤ 0,0002 % | ≤ 0,0006 | 0 | gleich | – | 82 / 340 ms |
| Mittelstand | ≤ 0,0010 % | ≤ 0,0001 | 0 | gleich | – | 56 / 281 ms |
| Vollausbau | 0,0000 % | 0,0000 | 0 | gleich | – | 33 / 316 ms |
| Autopilot (CEO 3, Ausgewogen) | ≤ 0,0054 % | ≤ 0,0001 | 0 | gleich | 6 Std.: 21 / 23; 24 Std.: 24 / 24 | 134 / 578 ms |

- **Folge:** Ohne ruhige Schritte überschreitet der Autopilot-Fall die Grenze von 500 ms (578 ms). In seltenen Schwellenfällen trifft der Autopilot eine Entscheidung eine Runde (15–30 Min.) später. Die erreichten Stufen sind gleich.
- `quiet-step.test.ts` sichert ab: Einnahmen < 0,01 %, Ruf < 0,01, Schnee < 0,01 cm, gleiche Stufen.
- **Entscheidung der Projektleitung:** Die ruhigen Schritte werden als Teil des Modells akzeptiert, oder es braucht einen anderen Weg zur 500-ms-Grenze.

**Grafiklast** (`renderer.info`, Übersicht 1280 × 800, SwiftShader, Maximum aus 5 Proben; gleicher Spielstand in beiden Versionen):

| Version | Spielstand | Qualität | Draw Calls | Dreiecke |
|---|---|---|---|---|
| 0.5.0 (live) | neues Spiel | Hoch / Niedrig | 126 / 81 | 460k / 86k |
| 0.6.0 | neues Spiel | Hoch / Niedrig | 155 / 100 | 464k / 88k |
| 0.5.0 (live) | 0.5-Vollausbau | Hoch / Niedrig | 373 / 240 | 528k / 123k |
| 0.6.0 | 0.5-Vollausbau | Hoch / Niedrig | 402 / 259 | 531k / 125k |
| 0.6.0 | 0.6-Vollausbau, Winter | Hoch / Niedrig | 430 / 275 | 535k / 127k |
| 0.6.0 | 0.6-Vollausbau, Sommer | Hoch / Niedrig | 356 / 228 | 531k / 124k |

- **+29 Draw Calls (Hoch) bzw. +19 (Niedrig)** bei gleichem Ausbau: Das sind die 10 neuen Bauplätze (Absteckung, Schild). Die Jahreszeiten-Shader erzeugen keine zusätzlichen Draw Calls.
- Im 0.6-Vollausbau kommen die gebauten Anlagen dazu: 430 Draw Calls (+15 % gegenüber 0.5.0).
- Im Sommer sind es weniger, weil Pistenfahrzeuge, Schneefall und ein Teil der Skifahrer wegfallen.
- Bildraten im Container sind wegen Software-Rendering nicht aussagekräftig und werden nicht angegeben.

**Bundle** (gzip -9; `npm run build` meldet mit seiner Stufe leicht abweichende Werte):

| Datei | 0.5.0 roh | 0.5.0 gzip | 0.6.0 roh | 0.6.0 gzip | Änderung gzip |
|---|---|---|---|---|---|
| `index` (Spiel, UI) | 243.9 kB | 72.1 kB | 296.6 kB | 89.4 kB | +17.3 kB |
| `GameRenderer` (3D, nachgeladen) | 136.2 kB | 45.4 kB | 148.2 kB | 49.4 kB | +3.9 kB |
| CSS | 39.8 kB | 8.3 kB | 43.6 kB | 9.1 kB | +0.7 kB |
| `three` / `react` / Laufzeit | 600.1 / 218.3 / 0.6 kB | 147.5 / 67.3 / 0.4 kB | unverändert | unverändert | 0 |
| **Summe** | 1'238.8 kB | 341.0 kB | 1'307.4 kB | 362.9 kB | **+22.0 kB (+6,4 %)** |

## P6.5 Browser-Tests im Detail

| Lauf | Profile | Bestanden | Übersprungen | Fehlgeschlagen | Dauer |
|---|---|---|---|---|---|
| Chromium, 2 Worker | desktop, iphone, ipad | 165 | 6 | 0 | 12,5 Min. |
| WebKit + Firefox, 1 Worker | webkit-iphone, webkit-ipad, firefox | 158 | 12 | 1 | 11,2 Min. |

- **Neue Tests Phase 06** (`tests/e2e/phase06.spec.ts`, 6 Tests je Profil, also 18 in Chromium): Wetter-Panel, Wetterstation verlängert die Prognose, Sommer mit schneefreien Pisten und eigener Baugruppe, Weihnachtsmarkt einplanen, Einstellung «Jahreszeiten darstellen», echter 0.5.0-Spielstand wird zu v6.
- **Übersprungen:** `live.spec.ts`, 2 Tests je Profil, nur mit `LIVE_URL`. Firefox zusätzlich 6: 2 in `game.spec.ts` (WebGL 2) und 4 in `phase02.spec.ts` (WebGL 2, Service Worker). Diese Funktionen gibt es in Playwright-Firefox im Container nicht.
- **Fehlgeschlagen (1):** `phase02.spec.ts` «offers a new version and switches only after saving» in **webkit-iphone**.
  - Hinweis, Speichern und Wechsel auf die neue Version haben funktioniert. Fehlgeschlagen ist die letzte Prüfung: Nach 10 s waren noch beide Caches sichtbar (`…-rev2` und der alte).
  - Der Service Worker (`pwa/sw.template.js`) ist seit Phase 02 unverändert.
  - Während dieses Laufs lief parallel mein Update-Pfad-Skript für Chromium und belastete den Rechner.
  - **Wiederholungen ohne Last** (WebKit iPhone und iPad):
    - derselbe Test 10-mal: 9 bestanden, 1 fehlgeschlagen (webkit-ipad, gleiches Bild);
    - eine temporäre Messvariante mit bis zu 60 s Wartezeit 41-mal: 41 / 41, der alte Cache war jedes Mal nach höchstens etwa 1 s gelöscht. Die Messvariante ist nicht im Repository.
  - Der echte Update-Pfad (P6.6) prüft das Löschen des alten Caches ebenfalls und bestand in WebKit.
  - **Bewertung:** Es handelt sich um einen seltenen, zeitabhängigen Fehler in Playwright-WebKit unter Linux. Er ist auf Phase 06 nicht zurückzuführen, die Ursache ist aber nicht bewiesen. Test und Grenzwert habe ich nicht geändert.
  - Auf iOS ist das Verhalten nicht geprüft. Folge wäre im schlimmsten Fall ein alter Cache, der bis zum nächsten Update Speicher belegt; Spielstand und Spiel sind nicht betroffen.

## P6.6 Spielstände und echter Update-Pfad 0.5.0 → 0.6.0

- **Migration** 0.2.1 / 0.3.0 / 0.4.0 / 0.5.0 → v6: Unit-Tests mit echten Spielständen aller Live-Versionen (`migration-021/030/040/050.test.ts`). Der echte 0.5.0-Spielstand wird auch im Browser geladen (E2E P6.3).
- **Echter Update-Pfad mit Service Worker** (Skript `.tmp/update-050-060.mjs`, nicht im Repository; Vorgehen wie in P5.6):
  - Zwei Stände werden nacheinander unter derselben Adresse ausgeliefert: zuerst der gesicherte Live-Build 0.5.0 (`28147dd1b1`, byte-identisch mit der Live-Seite), danach der 0.6.0-Build.
  - Der Browser behält Service Worker und localStorage. Die Abwesenheit ist echt (75 s).

| Prüfung | Chromium | WebKit |
|---|---|---|
| 0.5.0 speichert einen v5-Spielstand ohne Welt | ✅ | ✅ |
| Update-Hinweis, solange die alte Version läuft; auf dem Titelbildschirm bedienbar | ✅ | ✅ |
| Danach läuft `0.6.0-alpha-24180c0f8c` | ✅ | ✅ |
| Offline-Bericht nach der Abwesenheit; der ungelesene Bericht übersteht das Update | ✅ | ✅ |
| Spielstand wird zu v6 | ✅ | ✅ |
| Management unverändert (nichts hinzugefügt), neue Autopilot-Erlaubnisse aus | ✅ | ✅ |
| Welt ergänzt: Kalendertag 15 (16. Dezember), Schnee 36 / 55 / 78 cm bzw. 34 / 52 / 74 cm, keine Veranstaltung | ✅ | ✅ |
| Die 11 neuen Anlagen beginnen bei Stufe 0; Liftstufe, Preis, Verlauf, Baustellen, Meilensteine erhalten | ✅ | ✅ |
| Geld während der Abwesenheit gewachsen | ✅ 195 → 542 | ✅ 185 → 451 |
| Alter Cache gelöscht | ✅ | ✅ |
| Keine doppelte Gutschrift beim Neuladen | ✅ 542 → 544 | ✅ 451 → 452 |

## P6.7 Visuelle Prüfung

12 Aufnahmen in `docs/screenshots/phase-06/` (Chromium, SwiftShader, Qualität Hoch). Die Spielstände sind aus der Spiellogik erzeugt, mit zum Datum passendem Schnee. Ich habe alle Aufnahmen selbst gesichtet.

| Datei | Inhalt |
|---|---|
| `01-winter-sonne.jpg` | Vollausbau, 11. Februar, Sonne, −13 °C, 123 cm |
| `02-schneesturm.jpg` | Schneesturm: Nebel, Sturmhimmel, Flocken; Statuszeile «Wind und Sturm: 15 % der Liftkapazität stehen still» |
| `03-fruehling.jpg` | 23. April: Tal grün, Schneegrenze am Berg, Statuszeile «Wenig Schnee – ein Teil der Pisten ist geschlossen» |
| `04-sommer.jpg` | 14. Juli: Wiesen, schneefreie Pistenschneisen, keine Pistenfahrzeuge |
| `05-herbst.jpg` | 13. Oktober: Herbstfarben, erster Schnee oben, Tal noch aper |
| `06-sommerangebote.jpg` | Menü «Bauen», Gruppe «Sommer», Karte Wanderwege mit Jahresprognose |
| `07-wetterstation-sicherheit.jpg` | Gruppe «Sicherheit», Karte Wetterstation |
| `08-wetterprognose.jpg` | Panel «Wetter und Saison»: heute, Zonen, Prognose 9 Tage (Wetterstation Stufe 3) |
| `09-saisonuebersicht.jpg` | Jahreslauf mit Markierung, Veranstaltungen («Nicht in dieser Jahreszeit») |
| `10-autopilot-gebietsausbau.jpg` | Autopilot mit Strategie «Vollständiger Gebietsausbau» nach 6 Std. Abwesenheit |
| `11-iphone-hochformat-sommer.jpg` | iPhone-Format 390 × 844: Wetter-Panel unter den Kennzahlen, Navigation frei |
| `12-ipad-querformat-herbst.jpg` | iPad quer 1080 × 810, Herbst |

**Befunde aus der Sichtung (behoben):**
- **Fehler im Spiel – Statuszeile «Lawinengefahr»:** Sie meldete alle geschlossenen Pisten als «vorsorglich gesperrt», also auch die schneefreien Talpisten im Frühling (Anzeige 80 %). Korrektur: Die Wirtschaft liefert jetzt den Anteil, der trotz Schnee aus Sicherheitsgründen geschlossen ist (`pisteSafetyClosed`). Nur dieser Anteil wird als Lawinensperre gemeldet. Unit-Test «the share closed for safety counts only pistes with snow».
- **Fehler im Spiel – Statuszeile «Wenig Schnee»:** Sie versprach «Schneekanonen sichern die Pistenqualität» auch im April und Oktober, obwohl die Kanonen nur von November bis März laufen. Ausserhalb dieser Monate steht jetzt «Wenig Schnee – ein Teil der Pisten ist geschlossen».
- Beide Korrekturen kamen nach dem ersten Browser-Testlauf. Die Browser-Tests (P6.5) und der Update-Pfad (P6.6) liefen danach vollständig neu auf dem finalen Build.
- Mein erster Spielstand für die Autopilot-Aufnahme hatte Schnee im Juli. Das war ein Fehler im Hilfsskript, nicht im Spiel: Die Schneezonen passten nicht zum Datum. Der Spielstand wird jetzt aus einem konsistenten Spielstand erzeugt.
- Die Aufnahmen der Sommer- und Sicherheitsgruppe zeigten zunächst nur gesperrte Karten (Startgebiet). Sie verwenden jetzt ein ausgebautes Gebiet.

**Beobachtungen (nicht geändert):**
- Der Wetter-Chip zeigt die **Bergtemperatur**, das Panel zusätzlich Tal und Gipfel. Der Chip zeigt also zum Beispiel 8 °C, das Tal 12 °C.
- Die Wetterstation zeigt im Jahresmittel nur einen kleinen Gewinn (+50 CHF/Std. bei CHF 85'000). Ihr Hauptnutzen ist die längere Prognose.

## P6.8 Nicht durchgeführt / Einschränkungen

- **Keine Tests auf echten Geräten**, keine Bildraten oder Akku-Messungen echter Hardware. Prüfpunkte für den Auftraggeber stehen in `docs/DEVICE_TESTS.md`.
- **WebKit** ist Playwrights Linux-WebKit, nicht Safari auf iOS. Der Jahreszeiten-Shader (`onBeforeCompile`) ist auf iOS 18 noch nicht gesehen worden.
- **Firefox** hat im Container kein WebGL 2. Die 3D-Tests laufen dort nicht, die 2D-Ansicht wird geprüft.
- Das Wetter-Panel ist in den Browser-Tests nur in der 2D-Ansicht automatisiert geprüft; in 3D nur visuell.
- **Bitgleichheit** mit 0.5.0 ist nicht gegeben und nicht beabsichtigt (neue Wirtschaft mit Wetter und Jahreslauf). Der `DUMP_FILE`-Vergleich wurde deshalb nicht gegen 0.5.0 ausgeführt. Zu den ruhigen Schritten siehe P6.4.
- `live.spec.ts` (2 Tests je Profil) läuft nur gegen die veröffentlichte Seite (`LIVE_URL`) und ist lokal übersprungen. 0.6.0 ist nicht veröffentlicht.

# Phase 05 (0.5.0-alpha)

## P5.1 Zusammenfassung

| Prüfung | Befehl | Ergebnis |
|---|---|---|
| TypeScript (strict) + Production-Build | `npm run build` | ✅ 0 Fehler, `version.json` = `0.5.0-alpha-28147dd1b1` |
| Unit-Tests | `npm test` | ✅ **265 bestanden** (28 Dateien), 5 bewusst übersprungen: Benchmarks (`BENCH`), Szenario-Export (`DUMP_FILE`), Langzeitmatrix (`LONGTERM_REPORT`, 2 Tests). Davon die Dateien mit den 2 Zeittests (`offline.test.ts`, `autopilot-perf.test.ts`) im isolierten zweiten Durchlauf |
| Balancing (erste 10 Std.) | `npm run balance` | ✅ 8 / 8, unverändert gegenüber 0.4.0 |
| Langzeit 60 Tage, manuell gegen Autopilot | `LONGTERM_REPORT=1 npx vitest run tests/unit/longterm-autopilot.test.ts …` | ✅ 6 / 6 in 506 s, Tabellen in `docs/BALANCING.md` Abschnitt 6 |
| Bitgleichheit ohne Management | `DUMP_FILE` (0.4.0 gegen 0.5.0) | ✅ identisch (alle Szenarien, 10 Min. bis 30 Std.) |
| Bitgleichheit der Optimierung `0e90068` mit Management | 27 Szenarien (Autopilot: 3 Ausbaustände × CEO 1/3 × 4 Strategien; Wartungspläne mit abweichendem Zustand), je 30 Std. offline + 3 Std. online, vorher gegen nachher | ✅ byte-identisch |
| Migration 0.2.1 / 0.3.0 / 0.4.0 → v5 | `migration-021/030/040.test.ts`, E2E | ✅ mit echten Live-Spielständen |
| Offline-Benchmark inkl. Autopilot | `npm run bench:offline` | ✅ Tabellen in P5.4 |
| Browser-Tests Chromium (desktop, iphone, ipad) | `npm run test:e2e` | ✅ **147 bestanden**, 6 übersprungen (Live-Tests), 0 fehlgeschlagen, 10,8 Min. (Build `28147dd1b1`) |
| Browser-Tests WebKit/Firefox | `PW_EXTRA=1 … --workers 1` | ✅ **141 bestanden**, 12 übersprungen (Live-Tests; Firefox ohne WebGL 2 und Service Worker), 0 fehlgeschlagen, 9,7 Min. (Build `28147dd1b1`) |
| Echte Update-Pfade mit Service Worker | Skripte, siehe P5.6 | ✅ 6 / 6 (0.4.0 → 0.5.0 auf zwei Builds und 0.3.0 → 0.4.0, je Chromium und WebKit) |
| GitHub-CI | Push | ✅ auf `0e90068` (Typecheck, 265 Unit-Tests inkl. beider Zeittests, Build, 147 Browser-Tests in 27 Min.) |

## P5.2 Neue Unit-Tests

| Datei | Tests | Prüft |
|---|---|---|
| `management.test.ts` | 21 | Konfiguration (12 Gruppen, 8 Abteilungen, 8 + 1 Manager, 8 Programme), Grundbesetzung ohne Zusatzkosten, Einstellen/Entlassen, abnehmender Nutzen, Obergrenzen aller Kanäle, Freischaltungen, CEO-Regeln, Bautempo, Weiterbildung (Kosten, Zeit, genau einmal, offline), Wartung (keine Ausfälle durch Abwesenheit), Normalisierung manipulierter Spielstände |
| `autopilot.test.ts` | 26 | aus bei neuen Spielen; CEO nötig; Berechtigungen nie umgangen (online und offline); nur Abteilungen mit Leitung; Reserve, Anteil, Tageslimit; keine Doppelaufträge; nichts Sinnloses kaufen; Regel für ungenutztes Kapital; jede Strategie erreicht ihr Ziel; deterministisch; nur mit bereits verdientem Geld; Neuladen wiederholt nichts; zwei kurze Abwesenheiten = eine lange; 24-Std.-Grenze; manuelle Entscheidungen haben 24 Std. Vorrang; Protokoll begrenzt |
| `migration-040.test.ts` | 5 | echte 0.4.0-Spielstände (lokal und Export) → v5, neutrales Management, keine neuen Kosten |
| `longterm-autopilot.test.ts` | 4 (+2 Bericht) | 14 Tage täglich: Autopilot innerhalb von 90–150 % des manuellen Netto, Wert höchstens doppelt, CEO nach 1–5 Tagen, nie Verlust |
| `autopilot-perf.test.ts` | 1 (+1 Benchmark) | 24 Std. offline, Vollausbau, CEO Stufe 3, alle Berechtigungen: Median aus 3 Läufen < 500 ms |

## P5.3 Neue Browser-Tests (`tests/e2e/phase05.spec.ts`, je Profil)

| Test | Prüft |
|---|---|
| Personal | Einstellen und Entlassen ändern Kopfzahl, Lohnsumme und Geld |
| Manager und Schulung | Manager erst mit erfüllter Bedingung, CEO gesperrt, Seminar startet |
| Autopilot aus | standardmässig aus; ohne CEO nicht einschaltbar |
| Autopilot an | mit CEO einschalten, Reserve und Budget sichtbar, Entscheidungen im Bericht, Einstellungen gespeichert |
| CEO-Bericht offline | 6 Std. Abwesenheit: Betriebsergebnis getrennt von Investitionen, Gründe aufgelistet |
| Offline ohne Erlaubnis | keine automatischen Entscheidungen während der Abwesenheit |
| 0.4.0-Spielstand | echter Live-Spielstand lädt mit neutralem Management, wird als v5 gespeichert |
| Mobile Darstellung | sechs Navigationsreiter ≥ 44 px; alle sechs Management-Bereiche ohne Überlauf und ohne abgeschnittene Werte; Kennzahlen höchstens zweizeilig |

## P5.4 Leistung (gemessen im Container)

**Offline-Berechnung 24 Std. mit Autopilot** (`npm run bench:offline`, 15 Läufe, ms):

| Szenario | Aktionen | erster (kalt) | Median | min | p90 | max |
|---|---|---|---|---|---|---|
| Vollausbau, Manager Stufe 1 | 49 | 332 | 264 | 213 | 292 | 332 |
| Vollausbau, Manager Stufe 3 | 52 | 281 | 280 | 221 | 291 | 296 |
| Spätphase, Manager Stufe 1 | 53 | 383 | 315 | 251 | 332 | 383 |
| Spätphase, Manager Stufe 3 | 83 | 447 | 340 | 267 | 365 | 447 |
| Spätphase, Stufe 3, Wachstum | 84 | 434 | 355 | 323 | 385 | 434 |

Vor der Optimierung `0e90068` (gleicher Container, früherer Lauf) lagen die Mediane bei 309 / 335 / 382 / 411 / 415 ms und die kalten Läufe bis 529 ms. Die Zahl der Aktionen ist gleich geblieben.

**Offline-Berechnung 24 Std. ohne Autopilot** (gleicher Lauf):

| Szenario | erster (kalt) | Median | min | p90 | max |
|---|---|---|---|---|---|
| Start | 433 | 224 | 178 | 242 | 433 |
| Mittelstand mit Projekten, Preis 120 % | 222 | 217 | 209 | 222 | 238 |
| Spätphase mit Projekten, Preis 80 % | 236 | 228 | 177 | 244 | 250 |

**Optimierung `0e90068`:** Wirtschaft und Wartung prüften bisher in jeder simulierten Sekunde je einmal den ganzen Management-Zustand (über 60 Werte). Der unveränderliche Teil wird jetzt nur noch einmal je Abschnitt zwischen zwei Ereignissen berechnet (Bauabschluss, Ende einer Weiterbildung, Autopilot-Entscheidung). Jede neue Berechnung beginnt leer, Änderungen des Spielers werden also immer übernommen. Ergebnisse byte-identisch (siehe P5.1).

**Vergleich Phase 04 gegen Phase 05** (gleiche Maschine, abwechselnd, frischer Prozess, 24 Std. ab neuem Spiel, 3 Durchgänge à 8 Läufe, ms):

| Stand | kalter erster Lauf | warmer Median |
|---|---|---|
| Phase 04 (`f371665`) | 340–395 | 184–202 |
| Phase 05 vor `0e90068` | 419–429 | 237–254 |
| Phase 05 mit `0e90068` | 367–448 | 177–222 |

- Ohne Vitest (reines Node, 20 Läufe) sind Phase 04 und Phase 05 nach der Optimierung gleich schnell: warm je ≈ 170–190 ms.
- Vollausbau, CEO Stufe 3, Autopilot (Median von 8 Läufen, zwei Durchgänge): vorher 359–369 ms, nachher 287–290 ms.

**Bewertung:**
- Die Unit-Grenze von 500 ms besteht für den Vollausbau mit Autopilot und für die Berechnung ohne Autopilot.
- Die Spätphase mit Autopilot liegt im Median bei 315–355 ms; der kalte erste Lauf erreichte bis 447 ms. Die Grenze des Unit-Tests gilt für den Vollausbau und wurde nicht angehoben.
- Die Messwerte schwanken in diesem Container deutlich (kalte Läufe ±60 ms zwischen Durchgängen).
- Auf echten Mobilgeräten wurde nichts gemessen.
- Optimierung der Autopilot-Entscheidung (Phase 05): Zwischenspeicher für Prognosen, bitgleich geprüft an 24 Szenarien; Vollausbau mit CEO Stufe 3 von ≈ 421–496 auf ≈ 334 ms.

## P5.5 GitHub-CI und Zeittests

- Die ersten fünf Pushes des Branches scheiterten in der CI:
  - an den Zeittests `offline.test.ts` «computes 24 hours quickly» (590–623 ms) und `autopilot-perf.test.ts` (970–1'115 ms), die neben den neuen Langzeit- und Autopilot-Simulationen liefen;
  - einmal an Phase-02/03/04-Browser-Tests (`bc3ec87`): Sie erwarteten die Spielstand-Version 4, gespeichert wurde 5. Die Tests prüfen seither die aktuelle Version (`CURRENT_SAVE_VERSION`);
  - einmal am Layout-Test des Management-Menüs auf dem Desktop (`cc87e3c`): zwei Knöpfe «100'000» waren mit den Schriften des CI-Runners abgeschnitten. Behoben in `5932f38` (früherer Umbruch der Auswahlknöpfe).
- **Massnahmen ohne Anheben einer Grenze:**
  - `npm test` führt die Dateien mit den Zeittests (`offline.test.ts`, `autopilot-perf.test.ts`) nach allen anderen Tests in einem eigenen Durchlauf aus, eine Datei nach der anderen. So misst der Test die Berechnung und nicht die Last der parallel laufenden Langzeit-Simulationen.
  - Ein Zwischenstand hatte den Phase-01-Test in eine eigene Datei verschoben. Dort fehlte ihm das Aufwärmen durch die vorangehenden Tests derselben Datei; in der CI scheiterte er damit zweimal knapp (517 ms bei `89767ae`, 593 ms bei `5f43f5b`; bei `d7ec85c` und `4bede8b` bestand er). Er steht seit `0e90068` wieder unverändert an seinem Platz in `offline.test.ts`; die Datei ist identisch mit 0.4.0.
  - Die Optimierung `0e90068` senkt die Rechenzeit mit Management um rund 15 % (P5.4). In der CI lag `autopilot-perf.test.ts` vorher bei 533 ms.
  - Die Grenzen bleiben 500 ms; der Testcode ist unverändert.
- Ergebnis: CI auf `0e90068` grün. Beide Zeittests bestanden im isolierten Durchlauf; die Browser-Tests (147 bestanden, 6 übersprungen) liefen 27 Min. Spätere Pushes enthalten nur Dokumentation.

## P5.6 Echte Update-Pfade mit Service Worker

Skripte in `.tmp/` (nicht im Repository). Zwei Stände werden nacheinander unter derselben Adresse ausgeliefert; der Browser behält Service Worker und localStorage. Die Abwesenheit ist echt (75 s).

| Pfad | Chromium | WebKit |
|---|---|---|
| Live 0.4.0 (`202c3749e7`) → 0.5.0 (`e802aa57e3`) | ✅ 13 / 13 Prüfungen: Hinweis erscheint, Update auf dem Startbildschirm bedienbar, ungelesener Bericht bleibt erhalten, v4 → v5, Management neutral (kein Personal, keine Manager, Plan Standard, Autopilot aus), Stufen, Preis, Verlauf, Bau und Meilensteine erhalten, Geld 193 → 527, alter Cache entfernt, kein zweiter Bericht, keine Doppelgutschrift | ✅ 13 / 13, Geld 185 → 448 |
| Live 0.4.0 (`202c3749e7`) → finaler 0.5.0-Build (`28147dd1b1`) | ✅ 13 / 13, Geld 193 → 531 | ✅ 13 / 13, Geld 188 → 453 |
| Gesicherter Live-Stand 0.3.0 → Live 0.4.0 (`202c3749e7`) | ✅ v3 → v4, Geld 192 → 538, alter Cache entfernt, keine Doppelgutschrift. Der Bericht wurde hier noch von 0.3.0 angezeigt (Hinweis vom Titelbild verdeckt, bekannte Einschränkung von 0.3.0) | ✅ Bericht nach dem Update angezeigt, Geld 185 → 447 |

Zwischen `e802aa57e3` und dem finalen Build `28147dd1b1` änderten sich CSS (Reiterleiste, Kopfzeile) und die Optimierung `0e90068` (byte-identische Ergebnisse). Der Update-Pfad 0.4.0 → 0.5.0 wurde auf dem finalen Build wiederholt.

## P5.7 Visuelle Prüfung

13 Bilder in `docs/screenshots/phase-05/` (Build `595f357e37`, Chromium mit SwiftShader; der finale Build unterscheidet sich davon nur in der Simulationsberechnung mit gleichen Ergebnissen, nicht in der Darstellung):

| Bild | Inhalt |
|---|---|
| 01 | Personalübersicht (Desktop) |
| 02 | Manager |
| 03 | Abteilungen |
| 04 | Autopilot-Einstellungen |
| 05 | automatische Investitionen (Berichte) |
| 06 | CEO-Bericht nach 3 Std. (Desktop) |
| 07 | entwickeltes Skigebiet |
| 08, 09 | sichtbares Personal in 3D (Skischule, Talstation, Werkstatt) |
| 10 | CEO-Bericht iPhone hochkant |
| 11 | Personal iPhone (2D-Ansicht) |
| 12 | Finanzsicherheit des Autopiloten, iPhone |
| 13 | Manager auf dem iPad quer |

**Befunde bei der Durchsicht, behoben:**
- iPhone: Der gescrollte Inhalt schien durch die angeheftete Reiterleiste. Die Leiste hat jetzt einen deckenden Hintergrund.
- Desktop: «+CHF 1.76 Mio.» wurde in der Kopfzeile gekürzt (bestand schon in 0.4.0 im Vollausbau). Die Netto-Kachel ist jetzt breiter.
- Doppelter Punkt nach Zeitangaben («24 Std..»).
- iPhone: Budget-Kacheln brachen Zahlen Buchstabe für Buchstabe um.

## P5.8 Nicht durchgeführt / Einschränkungen

- **Keine Tests auf echten Geräten** (iPhone, iPad, Mac, Android); keine FPS-, Akku- oder Rechenzeitmessungen auf Mobilgeräten.
- Playwright-WebKit unter Linux ist nicht gleichbedeutend mit iOS-Safari.
- Firefox hat im Container kein WebGL 2 und keinen Service Worker; die betroffenen Tests werden dort übersprungen.
- Die Langzeitmatrix (8,5 Min.) läuft nicht in der CI, sondern nur mit `LONGTERM_REPORT=1`. Die CI prüft die 14-Tage-Variante.
- Spätphase mit Autopilot: kalter Lauf bis 447 ms im Container (P5.4); Mobilgeräte sind langsamer und wurden nicht gemessen.

# Phase 04 (0.4.0-alpha)

## P4.1 Zusammenfassung

| Prüfung | Befehl | Ergebnis |
|---|---|---|
| TypeScript (strict) + Production-Build | `npm run build` | ✅ 0 Fehler, `version.json` = `0.4.0-alpha-202c3749e7` |
| Unit-Tests | `npm test` | ✅ **203 / 203** (23 Dateien), 2 bewusst übersprungen (Benchmark und Szenario-Export laufen nur mit `BENCH` bzw. `DUMP_FILE`) |
| Balancing (erste 10 Std.) | `npm run balance` | ✅ 8 / 8 |
| Langzeit 30 Tage, 7 Strategien, Offline-Zeiträume | `BALANCE_REPORT=1 npx vitest run tests/unit/{balance,longterm,offline-periods}.test.ts` | ✅ 26 / 26, Tabellen in `docs/BALANCING.md` |
| Migration 0.2.1 / 0.3.0 | `migration-021.test.ts`, `migration-030.test.ts` | ✅ mit echten Live-Spielständen |
| Offline-Benchmark | `npm run bench:offline` | ✅ Median ≈ 215 ms für 24 Std. (vorher ≈ 400 ms warm, ≈ 560 ms im Unit-Test) |
| Browser-Tests Chromium (desktop, iphone, ipad) | `npm run test:e2e` | ✅ 123 bestanden, 6 übersprungen (Live-Tests ohne `LIVE_URL`), 0 fehlgeschlagen, 10,8 Min. |
| Browser-Tests WebKit/Firefox | `PW_EXTRA=1 … --workers 1` | ✅ 117 bestanden, 12 übersprungen, 0 fehlgeschlagen, 9,2 Min. |
| Update-Pfade mit echtem Service Worker | Skripte, siehe P4.6 | ✅ 5 / 5 Läufe auf dem finalen Build (Chromium und WebKit) |
| GitHub-CI | Push und PR #5 | ✅ grün für `592684a`, `5d01da5`, `ed01adb` und `48442bc` (Push und Pull Request): Typecheck, 203 Unit-Tests, Build, 123 Browser-Tests. «computes 24 hours quickly» erscheint nicht mehr unter den langsamen Tests (> 300 ms); vorher 657–1'013 ms |

## P4.2 Performance der Offline-Berechnung

**Befund:** Der Unit-Test «computes 24 hours quickly» (Grenzwert 500 ms) schlug auf GitHub für vier der fünf Phase-04-Commits vor der Optimierung fehl. Gemessene Werte im CI:

| Commit | Dauer |
|---|---|
| `c37e641` | 717 ms |
| `63dd53b` | 1'013 ms |
| `e0bb5da` | 685 ms |
| `47fe851` | 453 ms (grün) |
| `5f2c84a` | 657 ms |

Im Container lag der Test bei 551–568 ms (5 Läufe).

**Ursache (CPU-Profil, `node --cpu-prof`):**
- `computeEconomy()` läuft einmal pro simulierter Sekunde, bei 24 Std. Abwesenheit 20'000-mal.
- Phase 04 hat diese Funktion stark erweitert: Netzwerk aus 4 Liften und 6 Pisten, 11 Gebäude, Fuhrpark, Liftnutzung nach Gästegruppen.
- Der grösste Teil davon hängt nur von den Ausbaustufen ab und wurde trotzdem in jedem Schritt neu berechnet (`networkAttraction`, `liftCapacities`, `pisteCapacity`, Fixkosten mit `upkeepOf`/`staffedLevels`).
- Dazu kamen pro Schritt neue Arrays und Closures in der Fixpunkt-Schleife der Wartezeit, wiederholte `find()`-Suchen in der Konfiguration und `Math.pow` auch ohne Überlast.

**Optimierung** (Commit `592684a`, nur `src/game/economy.ts`):
1. **Cache der stufenabhängigen Werte** (`levelStatics()`):
   - Ein Eintrag, Schlüssel = die Werte aller 30 Stufen. Ein Vergleich von 30 Zahlen ersetzt die Neuberechnung.
   - Der Cache wird bei jeder Stufenänderung neu berechnet, auch bei Änderungen im selben Objekt, wie sie bei der Fertigstellung von Bauprojekten passieren.
   - Kauf, Import, Migration und Neustart sind damit abgedeckt.
   - Preis, Ruf, Schnee und `EconomyModifiers` werden nie gecacht. Aufrufer erhalten Kopien.
2. **Fixpunkt-Schleife** auf zwei wiederverwendeten Arrays, gleiche Rechenreihenfolge.
3. **Vorberechnete Nachschlagetabellen** für Gebäude, Lifte und Segmentwerte; Abdeckung der Gebäude als Array statt `Map`.
4. `Math.pow` entfällt, wenn keine Überlast besteht (pow(0, 1,3) = 0).

**Messungen** (Container, 4 Kerne, keine Parallellast; je Szenario 15 Läufe, 3 Durchgänge; «erster» = kalter Lauf ohne JIT-Aufwärmung):

| Szenario (24 Std. offline) | vorher: erster | vorher: Median | vorher: p90 / max | nachher: erster | nachher: Median | nachher: p90 / max |
|---|---|---|---|---|---|---|
| Start (neues Spiel) | 565–641 ms | 398–401 ms | 423 / 641 ms | 417–428 ms | 220–225 ms | 258 / 428 ms |
| Mittelspiel, 4 Bauprojekte, Preis 120 % | 327–388 ms | 348–357 ms | 367 / 388 ms | 193–242 ms | 186–228 ms | 238 / 242 ms |
| Spätspiel, 3 lange Bauprojekte, Preis 80 % | 398–404 ms | 382–384 ms | 399 / 404 ms | 239–244 ms | 230–233 ms | 236 / 244 ms |

| Unit-Test «computes 24 hours quickly» (Container) | Läufe | Ergebnis |
|---|---|---|
| vorher (`5f2c84a`) | 5 | 551, 554, 560, 563, 568 ms – **rot** |
| nachher, Datei einzeln | 8 | 192–225 ms, Median ≈ 215 ms – grün |
| nachher, volle Suite parallel | 1 | 228 ms – grün |

- Der kalte erste Lauf eines frischen Prozesses (Szenario «Start») liegt nachher bei 417–428 ms; die übrigen Läufe bei ≈ 180–260 ms.
- Der Grenzwert 500 ms im Test ist **unverändert**.
- Zahlen für echte Smartphones gibt es nicht. Sie wurden nicht gemessen.

**Wirtschaftliche Korrektheit:**
- Dieselbe Testdatei (`tests/unit/offline-perf.test.ts`) lief mit dem alten Code (`5f2c84a`, per `git stash`) und mit dem neuen. Mit `DUMP_FILE` schreibt sie alle Ergebnisse als JSON:
  - Szenarien Start, Mittelspiel und Spätspiel × 10 Min., 1 Std., 8 Std., 24 Std. und 30 Std. (gekappt)
  - je Lauf: Kontostand, Einnahmen und Kosten nach Kategorien, Netto, Besucher, Ruf, Schnee, Zufriedenheit und Besucher je Gästegruppe, Liftnutzung, Gebäude, Bauprojekte und Fertigstellungen, Meilensteine, Verlauf
  - Online-Pfad: 3 Std. in 1-s-Schritten mit einem Bauauftrag dazwischen
  - abwechselnde Berechnung zweier Spielstände mit verschiedenen Stufen
- **Ergebnis: die beiden Dateien sind byte-identisch** (`cmp`, 286'927 Byte).
- Die Ausgaben von `balance`, `longterm` (30 Tage, 7 Strategien) und `offline-periods` sind vorher und nachher **zeilengleich** (145 Zeilen, `diff`).
- Neue dauerhafte Unit-Tests (4) prüfen den Cache gegen die ungecachten Hilfsfunktionen:
  - Stufenänderung im selben Objekt, wie bei einer Fertigstellung
  - ersetzter Spielstand (Import, Neustart)
  - jede einzelne Stufe um 1 gesenkt
  - Preis, Ruf, Schnee und Modifikatoren wirken weiter
  - veränderte Rückgabewerte beeinflussen den nächsten Aufruf nicht
- Doppelte Gutschriften und doppelte Fertigstellungen bleiben durch die bestehenden Tests ausgeschlossen (`construction.test.ts`: «multiple projects complete in order and each exactly once», «reloading never completes or credits a project twice»; `offline.test.ts`).

## P4.3 Neue und geänderte Unit-Tests (Phase 04)

| Datei | Tests | Prüft |
|---|---|---|
| `construction.test.ts` | 16 | Bauzeiten, Bezahlung bei Auftrag, Stufe erst bei Fertigstellung, Bautrupps und Warteschlange, Werkstatt-Trupp, Reihenfolge und einmalige Fertigstellung, Einkommen ab Fertigstellung (schrittweitenunabhängig), offline: Fertigstellung, kein Doppelabschluss beim Neuladen, Trupps über 24 Std. hinaus, Uhr zurückgestellt; Fahrzeug-Stellplätze; defekte Projekte im Spielstand |
| `phase04.test.ts` | 18 | Lift nur mit offener Piste, Gondel-Anbindung, jeder Gast einmal, rote/schwarze Pisten, Präparationsleistung, 0.3.0-Wirtschaft unverändert ohne neue Anlage, Gebäude begrenzt und plausibel, Mahlzeiten und Übernachtungen ohne Doppelzählung, Prognosen und Empfehlung mit geplanten Stufen, Meilensteine, Migration v3 → v4 |
| `phase04-ui.test.ts` | 5 | Schlepplift-Ausbau senkt nie die Einnahmen, Liftnutzung summiert sich, Anfänger am Schlepplift, Lebenszyklus der Bauplatz-Zustände |
| `layout.test.ts` | 8 | Bauplätze ohne Überschneidung mit Pisten, Lifttrassen, Strassen, Dorf und untereinander; Stützen nicht auf Pisten; Pisten kreuzen sich nicht; Pisten abwärts, Lifte aufwärts; Anbindungen |
| `merge.test.ts` | 2 | Zusammenführen statischer Modelle: gleiche Farben werden zu einem Mesh mit Vertex-Farben, leuchtende Teile bleiben getrennt, unterschiedliche Rauheit bleibt ein eigener Draw Call |
| `migration-030.test.ts` | 10 | echte 0.3.0-Spielstände (lokal und Export) behalten alle Werte, Meilensteine still eingetragen, Bauauftrag möglich, Rückschreiben als v4 mit v3-Backup, Neu-Export |
| `offline-perf.test.ts` | 4 (+2 optional) | Cache-Invalidierung und Kopien (siehe P4.2); Szenario-Export und Benchmark optional |
| `longterm.test.ts` | 10 | 30 Tage, 7 Strategien; aktiver Vollausbau > 9 Tage, täglicher > 12 Tage, Sesselbahn < 3 Std., Gondel und Hotel > 24 Std. |

## P4.4 Neue Browser-Tests (`tests/e2e/phase04.spec.ts`, angepasste Phase-02/03-Tests)

| Test | Prüft |
|---|---|
| Baumenü | Bauplätze nach Gruppe, Gebäude in Auftrag geben, Projektfortschritt, Fuhrpark und Ziele |
| Bautrupps und Fahrzeughalle | dritter Auftrag «wartet auf einen Bautrupp»; volle Fahrzeughalle sperrt weitere Fahrzeuge (`no_slot`) |
| Bauplatz antippen (3D) | Info-Fenster mit Kosten, Nutzen, Bauzeit, Auftrag aus dem Fenster |
| gesperrter Bauplatz | nennt die fehlende Voraussetzung, kein Kaufknopf |
| Mobile Darstellung | Navigation ≥ 44 px hoch und ≥ 56 px breit, keine abgeschnittenen Reiter |
| 0.3.0-Spielstände | localStorage-Eintrag und Export-Datei aus der Live-Version laden, als v4 speichern |
| Sesselbahn (Phase 02, angepasst) | Bau online bis zur Fertigstellung mit Hinweis und Stufe 1 |
| Offline-Fertigstellung | blaue Piste wird während 20 Min. Abwesenheit fertig; der Bericht nennt sie |

## P4.5 Browser-Tests im Detail

- **Chromium (desktop, iphone, ipad), finaler Build 202c3749e7:** 123 bestanden, 6 übersprungen, 0 fehlgeschlagen. Übersprungen sind nur die Live-Tests (`live.spec.ts`), die eine `LIVE_URL` brauchen.
- **WebKit (iPhone, iPad) und Firefox, finaler Build:** 117 bestanden, 12 übersprungen, 0 fehlgeschlagen. Übersprungen:
  - 6 Live-Tests ohne `LIVE_URL`, je 2 pro Projekt;
  - Firefox: 4 Tests, weil Playwright-Firefox headless kein WebGL 2 bietet (3D-Welt, Grafikqualität, Kameraansichten, «Immer Tag»; die 2D-Ansicht wird dort in den übrigen Tests geprüft);
  - Firefox: 2 Tests, weil Playwright-Firefox keine Service Worker unterstützt (Offline-Start, Update-Angebot).

## P4.6 Update-Pfade mit echtem Service Worker

Skripte in `.tmp/` (nicht im Repository). Ablauf:
1. Zwei Builds werden nacheinander über `scripts/serve-dist.mjs` unter derselben Adresse ausgeliefert.
2. Der Browser behält Service Worker und localStorage.
3. Die Abwesenheit wird über `lastTickAt` simuliert (vor dem App-Start per `addInitScript`) oder echt abgewartet.

Alle Läufe auf dem finalen Build `0.4.0-alpha-202c3749e7`. Für den Pfad 0.4 → 0.4′ wurde derselbe Build mit geänderter Versionskennung (`…202c3749e7x`) als «neue Version» ausgeliefert.

| Pfad | Chromium | WebKit |
|---|---|---|
| 0.4 → 0.4′, Update vom Titelbildschirm, 20 Min. Abwesenheit | ✅ Bericht «20 Min.» wird nach dem Update erneut angezeigt; Geld 4'442 → 4'457 (keine zweite Gutschrift); nach erneutem Laden kein Bericht mehr | ✅ gleich; Geld 4'372 → 4'384 |
| echtes 0.3.0 → 0.4.0 (Live-Build 0.3.0, 75 s echte Abwesenheit) | ✅ Spielstand v3 → v4, Liftstufe, Preis und Verlauf erhalten, Geld 188 → 533, alter Cache entfernt, keine Doppelgutschrift | ✅ Geld 186 → 451, sonst gleich |
| echtes 0.3.0 → 0.4.0, 370 s echte Abwesenheit | – | ✅ Bericht «6 Min.», Geld 185 → 1'462, keine Doppelgutschrift |

**Zeitweise Abweichung (nicht reproduziert):** Ein früherer Lauf mit 370 s Abwesenheit (WebKit, Build 3f6a30d7c4) zeigte nach dem Update von 0.3.0 keinen Offline-Bericht. Das Geld wurde trotzdem korrekt gutgeschrieben (184 → 1'462). Die Wiederholung auf dem finalen Build bestand.
- Vermutete Ursache: Version 0.3.0 speichert bereits auf dem Titelbildschirm, bevor neu geladen wird; je nach Zeitpunkt ist die Abwesenheit danach schon verbucht.
- Dieser Teil ist Code der Live-Version 0.3.0 und lässt sich nachträglich nicht ändern.
- Ab 0.4.0 sichert `installUpdate()` den ungelesenen Bericht (siehe Pfad 0.4 → 0.4′).
- Es kann keine Gutschrift verloren gehen oder doppelt erfolgen; im ungünstigen Fall fehlt einmalig nur die Anzeige.

## P4.7 Grafiklast und Bundle (gemessen)

**Draw Calls und Dreiecke** (`renderer.info`, Übersicht 1280 × 800, SwiftShader, Maximum aus 5 Proben):

| Version | Spielstand | Qualität | Draw Calls | Dreiecke |
|---|---|---|---|---|
| 0.3.0 | Start | Hoch | 150 | 452k |
| 0.3.0 | Start | Niedrig | 88 | 82k |
| 0.3.0 | 0.3 voll ausgebaut | Hoch | 306 | 470k |
| 0.3.0 | 0.3 voll ausgebaut | Niedrig | 175 | 91k |
| 0.4 vor dem Zusammenführen | 0.4 voll ausgebaut | Hoch | 932 | – |
| 0.4 vor dem Zusammenführen | 0.4 voll ausgebaut | Niedrig | 531 | – |
| 0.4.0 | Start | Hoch | 122 | 460k |
| 0.4.0 | Start | Niedrig | 79 | 86k |
| 0.4.0 | 0.3 voll ausgebaut | Hoch | 200 | 477k |
| 0.4.0 | 0.3 voll ausgebaut | Niedrig | 125 | 95k |
| 0.4.0 | 0.4 voll ausgebaut | Hoch | 369 | 519k |
| 0.4.0 | 0.4 voll ausgebaut | Niedrig | 238 | 122k |

- Durch das Zusammenführen statischer Modelle braucht 0.4.0 bei gleichem Ausbau **weniger** Draw Calls als 0.3.0 (Start 150 → 122, 0.3-Vollausbau 306 → 200).
- Das voll ausgebaute 0.4-Gebiet hat dreimal so viele Anlagen und braucht 369 Draw Calls.
- Bildraten im Container sind wegen Software-Rendering nicht aussagekräftig und werden nicht angegeben.

**Kein geometrisches LOD:**
- Begründung: Die Last entsteht vor allem durch die Zahl der Objekte (Draw Calls). Dagegen helfen Zusammenführen und Instancing.
- Die Dreiecke liegen bei «Niedrig» bei 122k im Vollausbau.
- Ein LOD-System lohnt sich erst, wenn Messungen auf echten Geräten es nahelegen (Phase 08/09).

**Bundle** (gzip -9; `npm run build` meldet mit seiner Stufe leicht abweichende Werte):

| Datei | 0.3.0 roh | 0.3.0 gzip | 0.4.0 roh | 0.4.0 gzip |
|---|---|---|---|---|
| `index` (Spiel, UI) | 120.6 kB | 37.5 kB | 177.4 kB | 53.3 kB |
| `GameRenderer` (3D, nachgeladen) | 93.1 kB | 31.6 kB | 131.3 kB | 43.9 kB |
| CSS | 29.3 kB | 6.5 kB | 36.3 kB | 7.7 kB |
| `three` (nachgeladen) | 600.1 kB | 147.5 kB | 600.1 kB | 147.5 kB |
| `react` | 218.3 kB | 67.3 kB | 218.3 kB | 67.3 kB |

Vor dem Startbildschirm werden `index`, `react` und CSS geladen: 0.3.0 ≈ 111 kB gzip, 0.4.0 ≈ 128 kB gzip.

## P4.8 Visuelle Prüfung

- 18 Screenshots in `docs/screenshots/phase-04/`:
  - Gesamtgebiet, Dorf, Sesselbahnen und Gondel, rote und schwarze Piste, Hotel, Restaurant
  - Fahrzeughalle und Werkstatt, Panorama-Restaurant, zwei Baustellen
  - Baumenü und Projekte (Desktop), iPhone (Welt, Baumenü, aufgeklappt, Ziele), iPad quer (Welt, Fuhrpark)
- Alle Seiten liefen ohne Konsolenfehler.
- Zusätzlich UI-Prüfungen in 2D bei 320 px (iPhone SE), 390 px, Querformat-Handy, iPad quer und Desktop: keine abgeschnittenen Elemente.
- **Flackern:** Bei einem früheren Lauf zeigten 2 von 18 Bildern nur den Himmel. Die Ursache war der Auflösungsschritt nach dem Zeichnen. Nach der Korrektur zeigten zwei vollständige Läufe in 18 von 18 Bildern die Welt; die Wiederholung auf dem finalen Build 202c3749e7 ebenfalls 18 von 18 (automatische Prüfung auf leere Weltbereiche: 0 verdächtig, Stichproben von Auge geprüft).

## P4.9 Nicht durchgeführt / Einschränkungen

- **Keine Tests auf echten Geräten** (iPhone, iPad, Mac, Android).
- Playwright-WebKit unter Linux ist nicht gleichbedeutend mit iOS-Safari.
- Firefox hat im Container kein WebGL 2; seine 3D-Tests werden übersprungen.
- Keine FPS- oder Akkumessungen.
- Kein geometrisches LOD.
- Beim echten Update 0.3.0 → 0.4.0 kann der Offline-Bericht dieser Abwesenheit einmalig fehlen, wenn das Update auf dem Startbildschirm angewendet wird (1 von 3 WebKit-Läufen, zeitabhängig). Die Ursache liegt in 0.3.0; die Gutschrift ist in allen Läufen korrekt.

## Phase 05.1 – Veröffentlichung und Live-Prüfung von 0.5.0-alpha (2026-12-11)

| Prüfung | Ergebnis |
|---|---|
| PR #6 vor dem Merge | CI grün auf `0e90068`, `76a5193` und `41bfacf` (Typecheck, 265 Unit-Tests inkl. Zeittests, Build, Browser-Tests). Diff `main..phase-05` ändert weder Workflows noch Vite-Konfiguration noch `public/` |
| Sicherung des Live-Stands 0.4.0 | alle 15 ausgelieferten Dateien als Archiv (lokal im Container), byte-identisch mit der Live-Seite vor dem Merge. Git-Tag weiterhin nicht möglich (Tag-API gesperrt) |
| Merge PR #6 → `main` (Squash) | `589571d` – Baum identisch mit dem geprüften PR-Stand |
| Deploy-Workflow | Lauf 48822735575 erfolgreich; live `version.json` = `0.5.0-alpha-28147dd1b1`. Alle 16 Live-Dateien byte-identisch mit dem getesteten Build |
| `LIVE_URL=… npx playwright test` (Chromium desktop, iphone, ipad) | 146 bestanden, 6 übersprungen, **1 fehlgeschlagen**, 9,2 Min. Fehlschlag: `game.spec.ts:174` (desktop) «renders the 3D world with animated skiers» – 10 Bilder statt > 10, während parallel die Update-Pfad-Skripte liefen. Allein wiederholt (`--repeat-each 3`): 3 / 3 bestanden. Bewertung: Lastproblem des Containers, keine Regression |
| `PW_EXTRA=1 LIVE_URL=…` (WebKit iPhone, Firefox) | ✅ 93 bestanden, 9 übersprungen, 0 fehlgeschlagen, 6,6 Min. |
| Echter Update-Pfad 0.4.0 → 0.5.0 (gesicherte Live-Dateien 0.4.0, danach veröffentlichte Dateien 0.5.0 unter derselben Adresse, echter Service Worker) | ✅ Chromium 13 / 13 Prüfungen (Geld 193 → 529 nach Offline-Abrechnung), ✅ WebKit 13 / 13 (189 → 455). Geprüft: Spielstand v4 → v5, Anlagen und Geld erhalten, neutrales Management ohne neue Kosten, Offline-Bericht, Backups, Export/Import, Service-Worker-Update erst nach Speichern |
| Live-Regression im Einzelnen | Personal, Manager, Autopilot (aus bei bestehenden Spielständen), Finanzsicherheit, Offline-Automatisierung, CEO-Bericht, Migration, Service Worker (Testdateien `phase05.spec.ts`, `live.spec.ts`, `game.spec.ts`) |

Kein Test auf echter Hardware (Gerätetests macht der Auftraggeber separat).

## Phase 04.1 – Veröffentlichung und Live-Prüfung von 0.4.0-alpha (2026-12-11)

| Prüfung | Ergebnis |
|---|---|
| PR #5 vor dem Merge | CI grün (Typecheck, 203 Unit-Tests, Build, 123 Browser-Tests); Commit `1dee3e3` wie freigegeben |
| Sicherung des Live-Stands 0.3.0 | alle Dateien der Live-Seite als Archiv (lokal im Container). Byte-identisch mit einem Neubau von `ae83f5e`. Das Pages-Artefakt liess sich nicht laden (Download-Host gesperrt); ein Git-Tag war nicht möglich (Tag-API gesperrt) |
| Merge PR #5 → `main` | `f3716656` |
| Deploy-Workflow | Lauf 48780872279 erfolgreich; live `version.json` = `0.4.0-alpha-202c3749e7`. Die Live-Dateien sind byte-identisch mit dem getesteten Build |
| `LIVE_URL=… npx playwright test` (Chromium desktop, iphone, ipad) | ✅ 123 bestanden, 6 übersprungen (Phase-02-Tests, die den lokalen Server brauchen), 0 fehlgeschlagen, 8,9 Min. |
| `PW_EXTRA=1 LIVE_URL=…` (WebKit iPhone/iPad, Firefox) | ✅ 118 bestanden, 11 übersprungen, 0 fehlgeschlagen, 10,5 Min. |
| Live-Regression im Einzelnen | Migration 0.3 → 0.4 (echte Spielstände), Bauen während der Abwesenheit, Service Worker, Offline-Bericht, Offline-Start mit gekapptem Netz (`live.spec.ts`), Zugriff ohne Anmeldung (frischer Browser-Kontext ohne Cookies und ohne Login: alle Ressourcen laden, das Spiel startet; `live.spec.ts` «loads every resource …») |
| Echter Update-Pfad 0.3.0 → 0.4.0 | gesicherter Live-Stand 0.3.0 und Live-Stand 0.4.0 nacheinander unter derselben Adresse, echter Service Worker: siehe P5.6 |
| Testdaten | echte 0.4.0-Spielstände aus der Live-Version → `tests/fixtures/*-0.4.0-alpha.json` |

**Bekannte Einschränkung (dokumentiert in CHANGELOG und Projektstatus):**
- Wird das Update von 0.3.0 auf dem Startbildschirm angewendet, kann der Offline-Bericht dieser einen Abwesenheit fehlen.
- Ursache ist Code der Version 0.3.0, der nachträglich nicht änderbar ist.
- Einnahmen gehen nicht verloren und werden nicht doppelt gutgeschrieben; die Gutschrift hängt am gespeicherten `lastTickAt`.
- Ab 0.4.0 bleibt ein ungelesener Bericht über ein Update erhalten (geprüft im Pfad 0.4.0 → 0.5.0).

## Phase 03.1 – Veröffentlichung und Live-Prüfung von 0.3.0-alpha (2026-12-11)

| Prüfung | Ergebnis |
|---|---|
| Merge PR #4 → `main` | `ae83f5e` |
| Deploy-Workflow | Lauf 48730189306 erfolgreich; live `version.json` = `0.3.0-alpha-0e583e2f5b` |
| `LIVE_URL=… npx playwright test` (Chromium) | 97 bestanden, 6 übersprungen, 2 fehlgeschlagen durch CPU-Konkurrenz im Container (zeitgleicher zweiter Lauf). Wiederholung der betroffenen Tests: 3 / 3 bestanden |
| `PW_EXTRA=1 LIVE_URL=…` (WebKit iPhone/iPad, Firefox) | 94 bestanden, 11 übersprungen, 0 fehlgeschlagen |
| Update 0.2.1 → 0.3.0 mit echtem Service Worker | ✅ Chromium und WebKit: Hinweis erscheint, Spielstand v2 → v3 migriert, Stufen erhalten, Abwesenheit gutgeschrieben, alter Cache gelöscht, keine Doppel-Gutschrift beim Neuladen |
| Befund | Der Update-Hinweis lag auf dem Startbildschirm unter dem Titelbild (z-index); in 0.4.0 behoben |
| Testdaten | echte 0.3.0-Spielstände aus der Live-Version → `tests/fixtures/*-0.3.0-alpha.json` |

# Phase 03 (0.3.0-alpha)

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
