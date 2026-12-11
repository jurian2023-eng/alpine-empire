# Projektstatus – ALPINE EMPIRE

**Stand:** 2026-12-11 · **Version:** 0.6.0-alpha (Branch `claude/alpine-empire-phase-06`, PR #7 nach `main` offen, **nicht gemergt, nicht veröffentlicht**) · **Kontrollpunkt:** PHASE 06.

**Live:** 0.5.0-alpha unter https://jurian2023-eng.github.io/alpine-empire/ (Phase 05.1: Merge `589571d`, Deploy-Lauf 48822735575, `version.json` = `0.5.0-alpha-28147dd1b1`).

Legende:
- ✅ implementiert und automatisiert getestet
- ☑️ implementiert, nur visuell oder manuell im Container geprüft
- ⚠️ implementiert, aber nicht auf echter Hardware nachgewiesen
- ◐ teilweise umgesetzt (Begründung in der Zeile)
- 🔜 geplant

## Phase 06 – Living World, Wetter, Jahreszeiten & Ganzjahresbetrieb

| Bereich (Auftrag) | Anforderung | Status | Nachweis |
|---|---|---|---|
| §1 Release 0.5.0 | veröffentlichen, live prüfen | ✅ | Abschnitt «Phase 05.1» unten |
| §3 Überschuss | keine künstlichen Bremsen; Problem dokumentieren | ✅ | keine Preis- oder Kostentricks; Jahreslauf senkt das Jahresmittel auf 0,90; Analyse `docs/BALANCING.md` 7.4, Vorschlag Phase 07 |
| §5 Kalender | Jahr 28–56 Tage, Takt unverändert, Offline = Online, sinnvoller Start | ✅ | 42 Tage; Start ab 16. Dez. (`calendarStartDay`); Unit `world.test.ts` (Tagesgrenzen, «absence … earns what online play earns»), `season-look.test.ts` |
| §6 Wetter | deterministisch, 10 Arten, Prognose = echtes Wetter | ✅ | Unit «same seed and day …», «all ten kinds …», «shows exactly the planned weather», «does not change when the day arrives» |
| §7 Wirkung | gedeckelt, keine Doppelwirkung, Lifttypen unterschiedlich, nie unspielbar, automatische Sperren, keine Pflichtreaktion | ✅ | Unit «effects are capped», «wind slows the gondola more than the T-bar …», «never to an unplayable zero», «danger level 5 …» |
| §8 Schnee 2.0 | Zonen, Neuschnee, Schmelze, Beschneiung | ✅ | Unit «snow pack is solved exactly», «melts on warm days …», «snow cannons run only …» |
| §9 Jahreszeiten-Optik | 4 Saisons, optional abschaltbar | ☑️ / ✅ | Shader (`season.ts`), Unit `season-look.test.ts`; E2E «seasons toggle»; Screenshots `phase-06` |
| §10 Sommer | ≥ 4 Angebote inkl. Bike und Wandern; kein Bankrott ohne Sommer | ✅ | 5 Angebote; Unit «nobody counted twice», «never goes bankrupt», «summer offers raise the yearly result» |
| §11 Sicherheit | 6 Anlagen mit berechnetem Nutzen | ✅ | Unit `upgrades.test.ts` (Nutzen je Anlage im Jahresmittel), `world.test.ts` |
| §12 Veranstaltungen | ≥ 4 Arten, Manager nur mit Erlaubnis, keine Pflicht | ✅ | 5 Arten; Unit «can only be planned in season …», «credits its reputation exactly once», «nothing happens without the player»; E2E Weihnachtsmarkt |
| §13 Autopilot 2.0 | neue Erlaubnisse aus, alte nicht erweitert | ✅ | Unit `autopilot-phase06.test.ts`; E2E mit echtem 0.5.0-Spielstand |
| §14 5. Strategie | «Vollständiger Gebietsausbau» erreicht alle Stufen | ✅ | Unit «reaches every approved level …»; Langzeit 194 / 194 in jedem Besuchsrhythmus |
| §15 UI | kompakt, aufklappbar, mobil, 2D | ✅ / ☑️ | E2E `phase06.spec.ts` in der 2D-Ansicht (Panel, Prognose 9 Tage, Sommer-Gruppe, Weihnachtsmarkt, Einstellung) auf Desktop, iPhone und iPad; das Panel in der 3D-Ansicht nur visuell geprüft (Screenshots iPhone, iPad, Desktop) |
| §16 Offline | 24 Std., chronologisch, CEO-Bericht erweitert | ✅ | Unit «the 24 h limit also caps the weather days», «same result in one piece or in several»; Abschnitt «Wetter und Saison» im Bericht |
| §17 Leistung | < 500 ms; Median/p90/max kalt und warm; Draw Calls, Dreiecke, Bundle | ✅ / ⚠️ | Testbericht P6.4: Spätphase mit Autopilot kalt bis 487 ms (Grenze nicht angehoben); keine Messwerte echter Geräte |
| §18 Langzeit | 7/14/30/60/90 Tage und Jahre; Strategien; Ende der Ausgaben | ✅ | `docs/BALANCING.md` Abschnitt 7 (126 Tage = 3 Spieljahre) |
| §19 Erweiterungsarchitektur | nur Vorschlag | ✅ | `docs/EXPANSION_ARCHITECTURE.md` |
| §20 Spielstände | 0.2.1–0.5.0 laden, v6, Update von 0.5.0 | ✅ | `migration-050.test.ts` + ältere Migrationstests; E2E mit echtem 0.5.0-Spielstand; echter Update-Pfad mit Service Worker (Testbericht P6.6) |
| §21 Tests | Unit, E2E 3 Engines, Build, CI, 12 Screenshots | ✅ / ⚠️ | Unit 346 / 346 (5 bewusst übersprungen); Chromium 165 / 165; WebKit/Firefox 158 bestanden, **1 gelegentlicher Fehler** in WebKit (Service-Worker-Cache, P6.5); Update-Pfad 0.5.0 → 0.6.0 je 15 / 15; CI grün auf `129fd37` (2 bekannte flaky Tests, P6.1); Screenshots `docs/screenshots/phase-06/` |
| Geräte | echte Geräte | ⚠️ | nicht geprüft; Prüfpunkte in `docs/DEVICE_TESTS.md` |
| Git | PR nach `main`, kein Merge, keine Veröffentlichung | ✅ | Branch `claude/alpine-empire-phase-06`, PR #7 offen (https://github.com/jurian2023-eng/alpine-empire/pull/7), nicht gemergt |

## Phase 05.1 – Veröffentlichung 0.5.0-alpha

| Schritt | Status |
|---|---|
| PR #6 und CI geprüft (CI grün auf `41bfacf`) | ✅ |
| Sicherung des Live-Stands 0.4.0 (Archiv, byte-identisch mit der Live-Seite) | ✅ |
| Merge nach `main` | ✅ `589571d` (Squash) |
| Deploy-Workflow | ✅ Lauf 48822735575, `version.json` = `0.5.0-alpha-28147dd1b1` |
| Live-Tests Chromium | ✅ 146 bestanden, 6 übersprungen; 1 lastbedingter Fehlschlag, allein wiederholt 3 / 3 bestanden |
| Live-Tests WebKit iPhone / Firefox | ✅ 93 bestanden, 9 übersprungen |
| Echter Update-Pfad 0.4.0 → 0.5.0 (Live-Dateien) | ✅ Chromium und WebKit je 13 / 13 |
| Kritische Fehler | keine gefunden |
| Gerätetests auf echter Hardware | nicht durchgeführt (Auftraggeber) |

## Phase 05 – Personal, Management & Alpine Autopilot

| Bereich | Anforderung | Status | Nachweis |
|---|---|---|---|
| Release 0.4.0 | PR #5 prüfen, sichern, mergen, veröffentlichen, live prüfen | ✅ | Abschnitt «Phase 04.1» unten und im Testbericht |
| Grundsatz | läuft von selbst; keine Pflichtaufgaben, kein Dauerklicken, keine Strafe für Abwesenheit, keine bezahlte KI | ✅ | Grundbesetzung immer aktiv; Wartung mit Untergrenze 0,90; Autopilot regelbasiert (`docs/AUTOPILOT.md`) |
| Personal | 12 Gruppen mit Anzahl, Lohn, Qualifikation, Leistung, Abteilung, Nutzen | ✅ | `config/staff.ts`, Unit `management.test.ts`, E2E «hiring and dismissing extra staff» |
| Personal | aggregiert, keine Einzelagenten, keine Schichtplanung, keine Doppelkosten | ✅ | Grundbesetzung in den bisherigen Kosten; nur Zusätzliches kostet. Bitgleich mit 0.4.0 ohne Management (DUMP-Vergleich, `migration-040.test.ts`) |
| Personal | Zusatzpersonal mit belegbarem Nutzen | ✅ | Prognose «+1 Person» je Karte; abnehmender Nutzen (Unit) |
| Abteilungen | 8 Abteilungen | ✅ | Reiter «Abteilungen» |
| Manager | 8 Abteilungsleitungen + CEO mit Kosten, Lohn, Stufen, Bedingungen, Wirkungen, Befugnissen | ✅ | `docs/STAFF_MANAGEMENT.md`; E2E «a manager is hired once its condition is met» |
| Manager | Effekte begrenzt, multiplizieren sich nicht hoch | ✅ | 17 Kanäle, erst summiert, dann gedeckelt (Unit) |
| Weiterbildung | technisch, Management, Sicherheit, Effizienz; Geld + Zeit; läuft automatisch und offline | ✅ | 8 Programme × 3 Stufen + Manager-Seminare (Unit, E2E) |
| Autopilot | regelbasiert, im Menü schaltbar, nur über Manager und Berechtigungen | ✅ | `autopilot.test.ts` (26 Tests) |
| Autopilot | Strategien Wachstum, Nettogewinn, Zufriedenheit, Ausgewogen | ✅ | Unit «each strategy reaches its own goal better than the others» |
| Autopilot | nutzt vorhandene Prognosen, keine zweite Wirtschaft | ✅ | `estimateAt`/`steadyFor`, Aktionen über `purchaseUpgrade`/`hireStaff`/`startTraining` |
| Berechtigungen | 9 Berechtigungen; Investitionen standardmässig aus; Grundbetrieb läuft immer; nie umgangen, online wie offline | ✅ | Unit «never uses a permission that is switched off – online or offline», «buys nothing without permissions» |
| Finanzsicherheit | Reserve, Mindestguthaben, Höchstbetrag, Tageslimit; laufende Kosten und geplante Projekte | ✅ | Unit «never spends the reserve …», «buys nothing when the money is below the reserve» |
| Finanzsicherheit | keine Doppelkäufe, keine Schleifen, begrenzte Entscheidungsfrequenz | ✅ | Unit «never orders the same project twice …», Entscheidungen alle 30/20/15 Min. |
| Finanzsicherheit | nichts Sinnvolles → nichts kaufen; nie das ganze Geld | ✅ | Unit «stops buying when nothing pays off», Anteil ≤ 75 % |
| Finanzsicherheit | manuelle Entscheidungen haben Vorrang | ✅ | manueller Preis und Wartungsplan bleiben 24 Std. unangetastet (Unit) |
| Offline-Autopilot | nur mit Erlaubnis, 24-Std.-Grenze, chronologisch, deterministisch, keine Doppelausführung | ✅ | Unit «decides only with money earned up to the decision», «two short absences … as one long», «a reload does not repeat a decision»; E2E «offline without the offline permission» |
| Offline-Autopilot | performant | ✅ / ⚠️ | Unit-Grenze 500 ms besteht (Vollausbau, CEO Stufe 3). Spätphase im Container: Median 315–355 ms, kalter Lauf bis 447 ms (siehe Testbericht P5.4) |
| CEO-Bericht | Dauer, Brutto, Betriebskosten, Investitionen, Saldo, Personal, Projekte, Ausbauten, Gäste/Ruf, Gründe; Betrieb getrennt von Investitionen | ✅ | E2E «the CEO report separates operating result and investments» |
| CEO-Bericht | begrenztes Protokoll im Spiel | ✅ | 40 Einträge, Reiter «Berichte» |
| Wartung | einfach, keine drastischen Ausfälle, technischer Leiter verbessert sie, keine Doppelzählung | ✅ | Unit; `docs/STAFF_MANAGEMENT.md` |
| 3D | sichtbares Personal, effizient | ☑️ | 2 Draw Calls (Instancing); Screenshots `phase-05`. 2D-Ansicht ohne Figuren |
| UI | Personalübersicht, Abteilungen, Manager, Weiterbildungen, Autopilot, Geschäftsberichte; smartphonetauglich | ✅ | Menü «Betrieb»; E2E «six navigation tabs and all management sections fit without clipping» (iPhone, iPad, Desktop) |
| Langzeit | manuell, ausgewogen, Wachstum, Gewinn; Besuche alle 8 Std., täglich, selten; 1 bis 60 Tage; dominante Strategien; Manager-Kombinationen; Geld nach Vollausbau | ✅ | `docs/BALANCING.md` Abschnitt 6; Unit `longterm-autopilot.test.ts` |
| Spielstände | 0.2.1, 0.3.0, 0.4.0 → v5; keine neuen Kosten; Autopilot aus | ✅ | `migration-021/030/040.test.ts`, E2E; echter Update-Pfad 0.4.0 → 0.5.0 (Testbericht P5.6) |
| Tests | Chromium, WebKit, Firefox, Produktions-Build, GitHub-CI | ✅ | `docs/TEST_REPORT.md` |
| Geräte | echte Geräte | ⚠️ | nicht geprüft; eigener Abnahmepunkt des Auftraggebers |
| Git | eigener Branch, PR nach `main`, kein Merge, keine Veröffentlichung | ✅ | PR #6 offen (https://github.com/jurian2023-eng/alpine-empire/pull/6), nicht gemergt; CI auf `0e90068` grün |

## Phase 04.1 – Veröffentlichung 0.4.0-alpha

| Schritt | Status |
|---|---|
| PR #5 und CI geprüft (Commit `1dee3e3`, CI grün) | ✅ |
| Sicherung des Live-Stands 0.3.0 (Archiv, byte-identisch mit Neubau von `ae83f5e`) | ✅ |
| Merge nach `main` | ✅ `f3716656` |
| Deploy-Workflow | ✅ Lauf 48780872279, `version.json` = `0.4.0-alpha-202c3749e7` |
| Live-Tests Chromium | ✅ 123 bestanden, 6 übersprungen |
| Live-Tests WebKit/Firefox | ✅ 118 bestanden, 11 übersprungen |
| Echter Update-Pfad 0.3.0 → 0.4.0 (Live-Dateien) | ✅ Chromium und WebKit (Testbericht P5.6) |
| Bekannte Einschränkung dokumentiert | ✅ Offline-Bericht kann beim ersten Update von 0.3.0 fehlen; keine Einnahme geht verloren oder wird doppelt gutgeschrieben |

## Phase 04 – Infrastruktur, Bauen & Resort-Ausbau

| Bereich | Anforderung | Status | Nachweis |
|---|---|---|---|
| Bausystem | Zustände Gesperrt, Verfügbar, Geplant, Im Bau, Fertiggestellt, In Betrieb, Vollständig ausgebaut | ✅ | `siteStatus()` (rein) + «Fertiggestellt» aus den Spielereignissen der letzten 10 Min.; Unit `phase04-ui.test.ts`, E2E `phase04.spec.ts` |
| Bausystem | Bauplatz antippen: Kosten, Nutzen, Bedingungen | ✅ | E2E «plot sheet order», «locked plot» (3D) und 2D-Ansicht |
| Bausystem | Bauen offline über Zeitstempel, keine Doppelbelastung | ✅ | `construction.test.ts` («reloading never completes or credits a project twice»); E2E Offline-Fertigstellung (blaue Piste nach 20 Min. Abwesenheit) |
| Bausystem | Offline fertiggestellte Anlage verdient erst ab Fertigstellung | ✅ | Schrittteilung an Fertigstellungszeitpunkten (`stepMutable`), Unit-Tests; auch jenseits der 24-Std.-Grenze (`advanceConstructionOnly`) |
| Bausystem | Uhr-Anomalien | ✅ | zurückgestellte Uhr: keine Gutschrift, kein Baufortschritt (`construction.test.ts`); ungültige Zeitstempel: neu verankern (`offline.test.ts`) |
| Lifte | weitere 4er-Sesselbahn, 6er-Sesselbahn, Gondelbahn | ✅ | Lärchenhang, Arvenhorn-Express, Gondelbahn Gletscherhorn |
| Lifte | Stationen, Stützen, Seil, Fahrzeuge, Kapazität, Kosten, Betriebs- und Energiekosten, Stufen, Prognose, Pistenanbindung | ✅ / ☑️ | Wirtschaft: Unit (`phase04.test.ts`, `facilities.test.ts`); 3D: Screenshots `phase-04/03`, `09` |
| Lifte | Kapazität, Nachfrage und Nutzung getrennt | ✅ | Info-Fenster: «Befördert X von Y P./Std» bzw. «wartet auf Piste»; Gebäude «X von Y (Nachfrage Z)»; Unit «guests are counted once: lift usage adds up …» (`phase04.test.ts`), T-Bar-Tests (`phase04-ui.test.ts`) |
| Pisten | blau, rot, schwarz, natürliche Kurven | ✅ / ☑️ | drei neue Pisten; Screenshot `phase-04/04` |
| Gebäude | ≥ 6 datengetriebene Typen mit Stufen und begrenzten Einnahmen | ✅ | 11 Gebäude (`config/resort.ts`); Kapazität begrenzt jede Einnahme (Unit) |
| Fahrzeuge | Pistenraupen, Motorschlitten, Servicefahrzeug, Fahrzeughalle, Werkstatt | ✅ | Reiter «Fuhrpark»; Unit (Pistenpräparation nach Leistung und Bedarf) |
| Fahrzeuge | Schnittstelle für Personal (Phase 05) | ◐ | `EconomyModifiers` und getrennte Kostenposten «Personal»/«Fuhrpark»; keine Fahrer-Zuordnung, weil Personal erst Phase 05 ist |
| Wachstum | Platz → Baustelle → Gebäude, keine Überschneidungen | ✅ / ☑️ | `layout.test.ts` (Abstände aller Bauplätze, Lifte, Pisten); Screenshots `phase-04/09`, `10` |
| UI | Bereiche Skigebiet, Bauen, Ausbau, Fuhrpark, Finanzen, Optionen | ✅ | Fuhrpark und Ziele als Reiter in «Bauen» (Zusammenlegung auf Smartphones erlaubt) |
| UI | Fortschritt, Bedingungen, Prognosen, Fertigstellungshinweise | ✅ | E2E Bauablauf online und offline |
| UI | keine abgeschnittenen Texte, keine winzigen Knöpfe | ✅ | E2E «mobile fit» (Navigation ≥ 44 px hoch, ≥ 56 px breit); Screenshots 320 px bis Desktop |
| Balancing | Verlängerung über 5–7 Tage, Meilensteine | ✅ | 13–17 Tage, 16 Meilensteine (`docs/BALANCING.md`) |
| Balancing | Simulation 10 Min., 1 Std., 8 Std., 24 Std., 3, 7, 14, 30 Tage | ✅ | `longterm.test.ts` (7 Strategien) |
| Offline | 24-Std.-Grenze, Uhr-Anomalien, keine Doppel-Gutschrift | ✅ | `offline*.test.ts`, E2E |
| Offline | Berechnung schnell genug | ✅ | 24 Std. im Median ≈ 215 ms statt ≈ 560 ms, bitgleiche Ergebnisse (`offline-perf.test.ts`) |
| Spielstände | 0.2.1- und 0.3.0-Spielstände, Migrationstests | ✅ | echte Live-Spielstände in `tests/fixtures/`; `migration-021`, `migration-030`, E2E |
| Spielstände | Service-Worker-Versionierung, keine erzwungenen Neustarts | ✅ | E2E Update; echter Update-Pfad 0.3.0 → 0.4.0 in Chromium und WebKit |
| Spielstände | ungelesener Offline-Bericht übersteht ein Update | ✅ | Skript-Prüfung 0.4 → 0.4′ in Chromium und WebKit (siehe Testbericht) |
| Performance | Instancing / LOD | ◐ | Instancing (Bäume, Skifahrer, Sessel/Kabinen, Fahrzeuge), Zusammenführen statischer Modelle, Qualitätsstufen und dynamische Auflösung. **Kein geometrisches LOD** (Begründung im Testbericht) |
| Performance | Draw Calls, Dreiecke, Bundle vorher/nachher | ✅ | gemessen, `docs/TEST_REPORT.md` |
| Performance | 30-FPS-Modus, 2D-Fallback | ✅ | Akkusparmodus; E2E 2D-Ansicht |
| QA | Regression Chromium, WebKit, Firefox | ✅ | `docs/TEST_REPORT.md` |
| QA | echte Geräte | ⚠️ | 0.4.0 nicht auf echter Hardware geprüft |
| Screenshots | Dorf, Sesselbahn + Gondel, rote + schwarze Piste, Hotel + Restaurant, Fahrzeughalle, Baustelle, ausgebautes Gebiet, iPhone hoch, iPad quer, Bau-UI | ✅ | `docs/screenshots/phase-04/` (18 Bilder) |
| Git | PR nach `main`, kein Merge vor Freigabe | ✅ | PR #5 nach Freigabe in Phase 04.1 gemergt und veröffentlicht |

## Phase 03.1 – Veröffentlichung 0.3.0-alpha

| Schritt | Status |
|---|---|
| PR #4 nach `main` gemergt | ✅ `ae83f5e` |
| Deploy-Workflow | ✅ Lauf 48730189306 |
| Live-Tests Chromium | ✅ 97 bestanden, 6 übersprungen. 2 Fehlschläge durch CPU-Konkurrenz im Container; Wiederholung 3 / 3 grün |
| Live-Tests WebKit/Firefox | ✅ 94 bestanden, 11 übersprungen |
| Update-Pfad 0.2.1 → 0.3.0 (echter Service Worker, Spielstand) | ✅ Chromium und WebKit |
| Befund: Update-Hinweis auf dem Startbildschirm vom Titelbild verdeckt | behoben in 0.4.0 |

## Phase 02.2 – Absicherung und iPhone-Befunde

| Punkt | Status | Nachweis |
|---|---|---|
| iPhone-12-Test (iOS 18.7.8) dokumentiert | ✅ | `docs/DEVICE_TESTS.md` |
| Referenzstand 0.2.1-alpha gesichert | ✅ | Commit `965164f`; Tag in der Sitzung gesperrt |
| Echte 0.2.1-Spielstände als Testdaten | ✅ | `tests/fixtures/` |
| Befund 1: Gipfel zu spitz | ☑️ | Gipfel breiter, Spitze abgerundet, weniger Grat-Rauschen; Screenshots `phase-03/phone-world-*` |
| Befund 2: Pisten zu wenig abgehoben | ☑️ | kräftigeres Pistenmuster und farbiger Rand (grün/blau) |
| Befund 3: Gebäude/Lifte zu klein | ☑️ | Hochformat-Kamera näher (Faktor ≤ 1.45 statt 2.1) |
| Befund 4: Baumenü verdeckt die Welt | ✅ | Panel im Hochformat ≤ 50 % hoch und aufklappbar; die 3D-Ansicht rückt das Gebiet über das Panel (E2E prüft Höhe und Verschiebung) |
| Befund 5: Erklärtext abgeschnitten | ✅ | E2E «never clip text» |
| Befund 6: widersprüchliche Schlepplift-Erklärung | ✅ | Unit- und E2E-Test mit dem Fall 588 → 756 P/h; Text nennt die Nachfrage als Engpass |

## Phase 03 – Wirtschaft und Gästesimulation

| Bereich | Anforderung | Status | Nachweis |
|---|---|---|---|
| Gäste | 5 Gruppen, aggregiert, ohne Doppelzählung | ✅ | `guests.test.ts` (Summen = Gesamtwerte) |
| Gäste | 3D-Gäste repräsentieren die Simulation | ☑️ | Skifahrer-Mischung und Anreise folgen den Gruppen |
| Gäste | Engpass Nachfrage / Lift / Parkplatz, Wartezeit, Pistenkapazität | ✅ | `guests.test.ts` |
| Preis | einstellbar 70–150 %, Elastizität, Zufriedenheit, Ruf | ✅ | `guests.test.ts`, `analysis.test.ts` |
| Preis | Prognose vor dem Übernehmen; Extreme ohne unbegrenztes Einkommen; Standardpreis ohne Pflege gut | ✅ | Unit + E2E (Preis 130 % übernommen und gespeichert) |
| Einnahmen | Tageskarten, Kiosk, Parkgebühren – jeweils erst mit der Anlage | ✅ | `guests.test.ts` |
| Kosten | 7 Kategorien, fix + gästeabhängig, Zusammenhänge erklärt | ✅ | `guests.test.ts`; Finanzen → Übersicht |
| Investition | Preis, Fehlbetrag, Gäste, Mehreinnahmen, Kosten, Gewinn, Amortisation, Engpass, «lohnt sich nach» | ✅ | `analysis.test.ts`, E2E |
| Finanzen | Bilanz nach Kategorien, Verlauf, Auslastung, Zufriedenheit, Investitionen, Engpässe | ✅ | E2E «all tabs render» |
| Finanzen | Mobile Diagramme, begrenzte Datenmenge | ✅ | SVG ohne Bibliothek; 96 Proben + 14 Tage (`history.test.ts`) |
| Balancing | Progressionsarchitektur früh/mittel/spät | ✅ | `config/progression.ts`, Spätspiel-Kosten |
| Balancing | Strategien und Offline-Zeiträume 10 Min. bis 7 Tage simuliert | ✅ | `longterm.test.ts`, `offline-periods.test.ts`, `docs/BALANCING.md` |
| Balancing | Ziel «Wochen» | ⚠️ | Vollausbau nach 5–7 Tagen; mehr ist nur mit neuem Inhalt ehrlich erreichbar (`docs/BALANCING.md`) |
| Automatisierung | Abläufe bleiben automatisch; Schnittstelle für Manager/Personal | ✅ | `operations.ts`, `EconomyModifiers` (neutral, getestet) |
| Offline | 24 Std., konsistent mit Live-Spiel, keine Doppel-Gutschrift, kein Durchgehen | ✅ | `offline-periods.test.ts` (Abweichung < 1 %) |
| Spielstände | v2 → v3, alte Exporte laden, 0.2.1-Spielstand migriert | ✅ | `migration-021.test.ts`, E2E mit echten Dateien |
| Mobile | Panels, abgeschnittene Texte, Finanzmenü | ✅ | E2E «mobile menus»; Screenshots `docs/screenshots/phase-03/` |
| Mobile | FPS, Akku auf echtem iPhone | ⚠️ | nicht gemessen |

## Frühere Phasen

### Phase 02.1 – Alpha-Veröffentlichung

| Schritt | Status |
|---|---|
| CI auf GitHub grün (war seit Phase 01 rot) | ✅ 81 / 81 bei Push und PR |
| PR #1 nach `main` gemergt | ✅ Merge-Commit 99351a7 |
| Version `0.2.0-alpha` | ✅ in App und `package.json` |
| GitHub Pages (Source: GitHub Actions) | ✅ vom Auftraggeber aktiviert |
| Deploy-Workflow | ✅ erfolgreich (Run 48587587986, 2. Versuch) |
| Live-Qualitätskontrolle Chromium / WebKit / Firefox | ✅ 81 + 76 Tests gegen die Live-Seite grün, siehe `docs/TEST_REPORT.md`, Abschnitt 7 |
| Patch 0.2.1-alpha (ungewolltes Neuladen in WebKit beim Erstbesuch) | ✅ PR #2 gemergt, live (Deploy 48607027581) |
| Git-Tag und Release `v0.2.0-alpha` | ⏸ vom Auftraggeber zurückgestellt (in dieser Sitzung technisch gesperrt) |
| Test auf dem iPhone 12 (iOS 18.7.8) | ✅ durch den Auftraggeber, siehe `docs/DEVICE_TESTS.md` |

### Phase-02-Anforderungen

| Bereich | Anforderung | Status | Nachweis |
|---|---|---|---|
| Regression | Alle Phase-01-Funktionen bleiben erhalten | ✅ | 16 Phase-01-E2E-Tests × 3 Profile grün |
| Regression | Alte Spielstände (v1) laden | ✅ | Unit-Migration 1→2, E2E „phase-01 save … migrated“ |
| Terrain 2.0 | Gipfel mit Graten, Tal, Schnee, Felsen; kein Pixel-Look | ☑️ | Screenshots; Fels/Schnee per Neigungs-Shader |
| Terrain 2.0 | Wald mit unterschiedlicher Dichte, Waldgrenze | ☑️ | Screenshots |
| Terrain 2.0 | Erweiterbare Karte mit Bauflächen, künftigen Gebieten, Verbindungen | ☑️ | `layout.ts` (Plätze, Reservegebiete), Baustellen-Markierungen |
| Taldorf | Chalets, Kirche, Zufahrt, Parkplatz, Wege, Ticketkasse, Kiosk, Schneedächer, Licht, Schilder | ☑️ | Screenshots (Tag und Nacht) |
| Taldorf | Dekoration erzeugt kein Einkommen | ✅ | Wirtschaft kennt nur Ausbaustufen (Unit-Tests) |
| Kamera | Verschieben, Zoom, Pinch, Grenzen, Dämpfung, Standardansicht | ✅ | E2E Kamera (Drag nur Maus-Profil); Pinch nur Emulation |
| Kamera | Begrenzte Rotation, 4 Ansichten | ✅ | E2E Ansichtswechsel |
| Kamera | Antippen ohne versehentliche Käufe | ✅ | E2E Kaufsperre 450 ms im Info-Fenster |
| Lift 2.0 | Versatz Bügel/Gast behoben | ✅ | Gäste hängen am Träger (`RopeLoop`), E2E Liftbügel |
| Lift 2.0 | Vierersesselbahn mit Stationen, Stützen, Seil, Sesseln, Gästen | ✅ | E2E Bau + Kapazität; Nahaufnahme |
| Lift 2.0 | Eigene Kapazität, Preis, Betriebskosten, Freischaltung, Ausbau (5 Stufen) | ✅ | Unit `facilities.test.ts` |
| Lift 2.0 | Keine Doppelzählung | ✅ | Unit: Besucher ≤ min(Nachfrage, Gesamtkapazität), Umsatz = Besucher × Ausgaben |
| Lift 2.0 | Offen für Gondeln | ☑️ | `LiftRig`-Schnittstelle, Träger-Typ als Parameter |
| Pisten 2.0 | Blaue Piste, freischaltbar, an die Sesselbahn angebunden | ✅ | E2E + Unit |
| Pisten 2.0 | Kurven, Tempo, Kleidung, Abstände, Warteschlange, Liftfahrt, Instancing | ☑️ | Nahaufnahmen; Skifahrer als InstancedMesh |
| Fahrzeuge | Pistenraupen, animierte Kanonen mit Partikeln, Autos | ☑️ | Screenshots |
| Tag-Nacht | Sonnenaufgang bis Nacht, beleuchtete Gebäude, „Immer Tag“ | ✅ | E2E „always-day … purely visual“ |
| Anlagen-Info | Info-Fenster beim Antippen, Link ins Ausbau-Menü | ✅ | E2E (3D und 2D) |
| PWA | Manifest, Icons, Service Worker, App-Shell, Unterpfad | ✅ | E2E Offline-Start (Chromium + WebKit) |
| PWA | Versionierte Caches, alte werden gelöscht, keine Mischung | ✅ | E2E Update; Cache-Name mit Inhalts-Hash |
| PWA | Hinweis „Update verfügbar“, erst speichern, dann wechseln | ✅ | E2E „offers a new version …“ |
| PWA | Three.js lazy | ✅ | eigener Chunk, Laden erst nach Start |
| Mobile | „Niedrig“ deutlich leichter, 30-FPS-Modus | ☑️ | Draw Calls/Dreiecke gemessen (siehe Testbericht); keine FPS-Werte auf echter Hardware |
| Kompatibilität | Mindestziel iOS/iPadOS 18 | ⚠️ | Build-Ziel es2020 und nur Safari-18-APIs; **nicht auf echtem Gerät geprüft** |
| Kompatibilität | WebGL 2 sicher erkennen, sonst 2D | ✅ | E2E „WebGL 1 only“ und „no WebGL“ |
| Kompatibilität | Startfehler erfassen, Speicherfehler (Quota) behandeln | ✅ | Unit `robustness.test.ts`; Boot-Watchdog |
| Kompatibilität | WebKit-Tests zusätzlich zu Chromium | ✅ | Playwright-WebKit (Linux) – **nicht** gleichbedeutend mit iOS-Safari |
| Veröffentlichung | Eigenständige GitHub-Pages-Veröffentlichung vorbereitet | ✅ | Workflow nur manuell, **nicht ausgeführt** |
| Visuelle QA | Vorher-/Nachher-Screenshots, Collage | ✅ | `docs/screenshots/phase-02/` |

## Bekannte Einschränkungen
- **Echte Hardware:** Nur 0.2.1-alpha wurde auf einem iPhone 12 (iOS 18.7.8) grundsätzlich bestätigt. 0.3.0, 0.4.0 und 0.5.0 sind auf keinem echten Gerät geprüft; iPad, Mac und Android ebenfalls nicht.
- **Langzeitmotivation:** Der Vollausbau dauert 13–17 Tage. Danach gibt es weiterhin keine Verwendung für das Geld; Personal und Manager ändern daran wenig (`docs/BALANCING.md`, Abschnitt 6.4).
- **Autopilot und Vollausbau:** Der Autopilot baut 134–140 von 156 Stufen. Den Rest lehnt er ab, weil er sich nicht rechnet; wer den Vollausbau will, kauft selbst.
- **Rechenzeit Offline-Autopilot:** In der Spätphase mit allen Managern bis 447 ms im kalten Lauf (Container); die Unit-Grenze von 500 ms gilt für den Vollausbau und besteht. Mobilgeräte sind langsamer und wurden nicht gemessen.
- **Bildraten auf Mobilgeräten** sind unbekannt. Im Container rendert SwiftShader in Software; diese Werte sind nicht aussagekräftig.
- **Kein geometrisches LOD.** Die Last wird über Zusammenführen, Instancing, Qualitätsstufen und dynamische Auflösung begrenzt.
- **Firefox** (Linux, headless) hat im Container kein WebGL 2. Dort läuft automatisch die 2D-Ansicht; 3D-Tests werden übersprungen.
- **Update von 0.3.0 auf 0.4.0:** Wird das Update auf dem Startbildschirm angetippt, bevor der Spieler «Weiterspielen» drückt, kann 0.4.0 den Offline-Bericht dieser Abwesenheit einmalig nicht anzeigen (zeitabhängig; 1 von 3 WebKit-Läufen). Die Gutschrift selbst ist korrekt. Ursache ist der Code von 0.3.0, der nachträglich nicht änderbar ist; ab 0.4.0 bleibt der Bericht erhalten.
- Das Three.js-Chunk ist ≈ 600 kB gross (≈ 148 kB gzip) und wird erst nach dem Startbildschirm geladen.
- Kein Sound (Phase 08).

## Bewusst nicht enthalten (Abgrenzung Phase 05)
Forschung, Wetter, mehrere Regionen, umfangreicher Sound, Grafik-Überarbeitung, Monetarisierung, Multiplayer, Online-Speicher. Die Tageszeit bleibt rein optisch.
