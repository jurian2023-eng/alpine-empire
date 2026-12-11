# Übergabe – ALPINE EMPIRE

Dieses Dokument ermöglicht die nahtlose Fortsetzung in einer neuen Claude-Sitzung.

## Aktueller Kontrollpunkt
**PHASE 06 abgeschlossen – Kontrollpunkt PHASE 06** (Living World, Wetter, Jahreszeiten & Ganzjahresbetrieb, Version **0.6.0-alpha**) auf dem Branch `claude/alpine-empire-phase-06`, abgezweigt von `main` (`589571d`). Pull Request #7 nach `main` ist offen (https://github.com/jurian2023-eng/alpine-empire/pull/7) und **nicht gemergt**.
- **Live ist weiterhin 0.5.0-alpha** (Phase 05.1: Merge PR #6 `589571d`, Deploy-Lauf 48822735575, `version.json` = `0.5.0-alpha-28147dd1b1`) unter https://jurian2023-eng.github.io/alpine-empire/.
- Phase 06 wird **nicht** gemergt und **nicht** veröffentlicht ohne ausdrückliche Freigabe. Ablauf einer Veröffentlichung wie in Phase 05.1: Sicherung des Live-Stands, Merge, Deploy, Live-Tests, echter Update-Pfad 0.5.0 → 0.6.0 mit Service Worker (in Phase 06 nur mit dem echten 0.5.0-Spielstand getestet, nicht mit dem echten 0.5.0-Service-Worker, siehe Testbericht P6.6).
- Nächste geplante Phase: 07 «Holding» (weitere Gebiete). Konzept in `docs/EXPANSION_ARCHITECTURE.md`, nicht umgesetzt.
- Branch-Verlauf: Phase 01–03 auf `claude/alpine-empire-phase-01-49n1xz` (PR #4), Phase 04 auf `claude/alpine-empire-phase-04` (PR #5), Phase 05 auf `claude/alpine-empire-phase-05` (PR #6), Phase 06 auf `claude/alpine-empire-phase-06` (PR #7), jeweils ab dem aktuellen `main`.

## Schnellstart für die nächste Sitzung
1. `CLAUDE.md` lesen (verbindliche Regeln), dann `docs/PROJECT_STATUS.md` und `docs/ROADMAP.md`.
2. `npm install` → `npm test` → `npm run build` → `npm run test:e2e` (≈ 12,5 Min. in der Cloud, WebGL über SwiftShader).
   - Zusätzlich `npm run balance` und `npm run bench:offline`. Die Offline-Berechnung für 24 Std. braucht ohne Autopilot im Median ≈ 40–70 ms, mit Autopilot in der Spätphase (CEO Stufe 3) ≈ 350–380 ms (kalt bis 487 ms). Der Unit-Test erlaubt 500 ms.
   - `npm test` führt den Autopilot-Leistungstest (`autopilot-perf.test.ts`) **nach** den übrigen Tests allein aus, damit die Zeitmessung nicht mit parallelen Tests um die CPU konkurriert. Grenze ebenfalls 500 ms.
   - Langzeitsimulation mit Autopilot über 3 Spieljahre (≈ 3–4 Min.): `LONGTERM_REPORT=1 npx vitest run tests/unit/longterm-autopilot.test.ts --silent=false`. Spieler ohne Autopilot (30 Tage): `BALANCE_REPORT=1 npx vitest run tests/unit/longterm.test.ts --silent=false`.
3. Visuelle Prüfung: `node scripts/serve-dist.mjs` (Port 4174, Pfad `/alpine-empire/`), dann `node scripts/capture-screenshots.mjs http://localhost:4174/alpine-empire/ <ordner> <präfix>` (einzelne Bilder: `ONLY=desktop-night,...`).
4. Optional WebKit/Firefox: Browser einmalig nach `PLAYWRIGHT_BROWSERS_PATH=/home/user/.pw-extra npx playwright install webkit firefox` (+ `npx playwright install-deps webkit`) holen – die Hosts `cdn.playwright.dev` und `playwright.download.prss.microsoft.com` müssen in der Umgebung erlaubt sein. **Chromium nie neu installieren.** Lauf: `PW_EXTRA=1 PLAYWRIGHT_BROWSERS_PATH=/home/user/.pw-extra npx playwright test --workers 1`.

## Wo ist was?
| Thema | Datei |
|---|---|
| Wirtschaftsmodell (Beschreibung) / Langzeit-Balancing | `docs/ECONOMY.md` / `docs/BALANCING.md` |
| Balancing-Konstanten | `src/game/config/balance.ts` |
| Gästegruppen | `src/game/config/guests.ts` |
| Prognosen, Empfehlung, Investitionsübersicht, Preisprognose | `src/game/analysis.ts` |
| Finanzverlauf | `src/game/history.ts` |
| Progressionsstufen / automatische Abläufe | `src/game/progression.ts`, `config/progression.ts` / `src/game/operations.ts` |
| Erklärtexte (Engpass, Prognosen) | `src/ui/explain.ts` |
| Ausbau-Menü / Finanzen & Statistik / Diagramm | `src/ui/panels/BuildPanel.tsx` / `FinancePanel.tsx` / `src/ui/components/Chart.tsx` |
| Ausbauten (Kosten, Wirkung, Freischaltung, Bauzeit, Texte) | `src/game/config/upgrades.ts` |
| Lifte, Pisten, Gebäude, Fuhrpark (Phase 04, datengetrieben) | `src/game/config/resort.ts` |
| Bauprojekte, Bautrupps, Fertigstellung | `src/game/construction.ts` (Zustände der Bauplätze: `siteStatus()` in `upgrades.ts`) |
| Meilensteine | `src/game/config/milestones.ts`, `src/game/milestones.ts` |
| Menü «Bauen» (Bauplätze, Projekte, Fuhrpark, Ziele) / Karten | `src/ui/panels/ConstructPanel.tsx` / `src/ui/components/UpgradeCard.tsx` |
| 3D: neue Lifte, Pisten, Gebäude, Baustellen, Auswahlflächen | `src/render/expansion.ts`, `buildings.ts`, `structures.ts`, `GameRenderer.updateSiteProxies()` |
| Zusammenführen statischer Modelle (Vertex-Farben) | `src/render/merge.ts`, `materials.ts` (`vertexColorMat`) |
| Personal, Abteilungen, Manager, Weiterbildung, Wartung (Phase 05) | `src/game/config/staff.ts`, `src/game/management.ts`, Texte `managementText.ts` |
| Alpine Autopilot, CEO-Bericht | `src/game/autopilot.ts` (Konfiguration `AUTOPILOT` in `config/staff.ts`) |
| Menü «Betrieb» (Management) | `src/ui/panels/ManagementPanel.tsx`; CEO-Bericht in `src/ui/components/Screens.tsx` |
| Sichtbares Personal in 3D | `src/render/staff.ts` (`StaffCrowd`, Instancing) |
| Kalender, Wetter, Prognose, Schnee 2.0, Tagesbedingungen, Veranstaltungen (Phase 06) | `src/game/world.ts`, Werte in `src/game/config/world.ts` |
| Sommer- und Sicherheitsanlagen | `config/upgrades.ts` (Gruppen `summer`, `safety`), Wirkung in `config/world.ts` |
| Jahreszeiten-Darstellung (Shader-Uniforms, `seasonize`) | `src/render/season.ts`; Wettereffekte `src/render/effects.ts`; Ansicht `WorldLook` aus `worldLook()` |
| Wetter-Chip und Panel «Wetter und Saison» (3D und 2D) | `src/ui/components/WeatherPanel.tsx` |
| Abschnitt «Wetter und Saison» im Offline-Bericht | `src/ui/components/Screens.tsx` (`WorldSection`) |
| Wirtschaftsformeln | `src/game/economy.ts` (Cache der stufenabhängigen Werte: `levelStatics()`) |
| Zeitschritt / Offline | `src/game/simulation.ts`, `src/game/offline.ts` |
| Spielstände & Migration | `src/game/save/` |
| Spieluhr, Autosave, Aktionen, Multi-Tab-Schutz | `src/app/gameController.ts` |
| 3D-Szene, Sync von Ausbaustufen → Objekte, Antippen | `src/render/GameRenderer.ts` |
| Weltlayout (Gipfel, Pisten, Lifte, Dorf, Zonen) + Höhenfunktion | `src/render/layout.ts` |
| Seilbahnen (RopeLoop, Schlepplift, Sesselbahn) | `src/render/ropeway.ts`, `src/render/lifts.ts` |
| Kamera / Ansichten | `src/render/camera.ts` |
| Tageslicht / Tageszeit | `src/render/daylight.ts`, `src/shared/timeOfDay.ts` |
| Anlagen-Info (rein) / Info-Fenster (UI) | `src/game/facilities.ts`, `src/ui/components/FacilitySheet.tsx` |
| Service Worker / Update / Diagnose | `pwa/sw.template.js`, `vite.config.ts`, `src/app/pwa.ts`, `src/app/diagnostics.ts` |
| Qualitätsstufen | `src/render/quality.ts` |
| UI-Panels | `src/ui/panels/` · Styles: `src/ui/styles/app.css` |

## Typische Erweiterung: neue Anlage (Phase 04)
1. ID in `UPGRADE_IDS` (`types.ts`), Definition in `config/upgrades.ts` mit `kind: 'facility'` (oder `'vehicle'`), `buildMinutes`, `requires`/`unlock`, Reihenfolge `UPGRADE_ORDER`.
2. Wirtschaft datengetrieben in `config/resort.ts`:
   - Lift: `LIFTS` (Kapazität, Komfort, Pisten an der Bergstation)
   - Piste: `PISTES` (Schwierigkeit, Kapazität, Vielfalt)
   - Gebäude: `BUILDINGS` (Kapazität, Nutzung je Gästegruppe, Preis, Zufriedenheit)
   - Neue Formeln in `computeEconomy()`. **Stufenabhängige Werte gehören in `levelStatics()`**; sie werden pro Stufenkombination nur einmal berechnet.
3. Bauplatz in `src/render/layout.ts`. `layout.test.ts` prüft Abstände zu Pisten, Liften, Strassen und anderen Plätzen.
4. Darstellung in `src/render/expansion.ts` (3D) und `src/ui/world/FallbackView.tsx` (2D); Info-Zeile in `FacilitySheet.tsx`; Gruppe im Menü «Bauen».
5. Tests ergänzen (`phase04.test.ts`, `construction.test.ts`), dann:
   - `npm run balance`
   - `BALANCE_REPORT=1 npx vitest run tests/unit/longterm.test.ts --silent=false`
   - `npm run bench:offline`
   - `docs/BALANCING.md` nachführen
6. Neue Upgrade-IDs: `SAVE_VERSION` erhöhen und eine Migration ergänzen, auch wenn `normalizeState()` fehlende Stufen als 0 ergänzt.

## Bekannte Stolpersteine
- Playwright nicht neu installieren (vorinstalliert, Version 1.63.0 fixiert).
- Headless-WebGL ist langsam: E2E-Timeouts nicht zu knapp wählen.
- WebKit (Linux) zeigt gelegentlich, etwa in 1 von 10 Läufen, nach einem Service-Worker-Update den alten Cache länger als 10 s (`phase02.spec.ts` «offers a new version …»). Der Service Worker ist seit Phase 02 unverändert. Testbericht P6.5; nicht durch Anheben der Wartezeit kaschieren, sondern auf echtem iOS prüfen.
- Beim Testen mit injizierten Spielständen: Der laufende Tab speichert beim Verlassen (`pagehide`) – Spielstände per `addInitScript` **vor** dem App-Start setzen (siehe `tests/e2e/helpers.ts`).
- `src/game` muss DOM-frei bleiben (Unit-Tests laufen in Node; `robustness.test.ts` prüft das).
- Service Worker ist nur im Produktions-Build aktiv. In Tests: Offline über abgeschalteten Server testen – Playwrights Offline-Emulation blockiert in WebKit auch den Service Worker.
- Testhook: Cookie `ae_sw_rev=N` lässt `serve-dist.mjs` eine neue SW-Version ausliefern.
- Mehrere Tabs: Ein Tab auf dem Startbildschirm übernimmt fremde Spielstände (`adoptStoredSave`) und beansprucht den Spielstand erst mit `save(true)` bei «Weiterspielen»/«Neues Spiel».
- Messungen von Panels in Tests erst nach Ende der Einblend-Animation (`getAnimations()`), sonst Sub-Pixel-Überstand in Firefox.
- Prognosen rechnen im eingeschwungenen Zustand (Ruf am Fixpunkt, Durchschnittsschnee); UI-Texte sagen deshalb «langfristig». Aktuelle Werte (HUD, Engpass-Box) und Prognosen nicht vermischen.
- Langzeit-Strategien (`tests/support/strategies.ts`) rechnen jede Abwesenheit mit **einem** Aufruf von `computeOfflineProgress` (sonst wird die 24-Std.-Grenze umgangen).
- Panels auf Smartphones: `panelExpanded` im Store; der Renderer verschiebt die Ansicht per `setBottomInset` (WorldView misst das Panel).
- Debug: `window.__alpine.info()` / `breakdown(depth?)` liefern Draw Calls, Dreiecke, Kamera usw.; `focus(id, abstand)` fährt eine Anlage an.
- Spielstände von Hand ändern (Tests): die Hülle hat eine Prüfsumme. Wer `state` ändert, muss `checksum` entfernen, sonst lädt das Spiel das Backup.
- Ein Tab der App, der eine beliebige URL unter `/alpine-empire/` öffnet (auch `version.json` per Navigation), startet über den Service Worker das Spiel und speichert. Spielstände in Tests daher per `addInitScript` setzen.
- Update-Tests mit echtem Service Worker: zwei Kopien von `dist/`, in der zweiten die Version in `sw.js` und `version.json` ändern, nacheinander über `scripts/serve-dist.mjs` (`DIST_DIR`, `PORT`) ausliefern. Das Vorgehen steht im Testbericht.
- Management-Effekte nur als Kanal in `EconomyModifiers` mit Obergrenze (`config/staff.ts`). Ohne Management muss `economyModifiers()` `NO_MODIFIERS` liefern, sonst ändern sich alte Spielstände. Der DUMP-Vergleich in `offline-perf.test.ts` prüft das. Ändert ein neues Ereignis im Simulationsschritt Stufen oder Management, muss `stepMutable` den `StepCache` leeren (siehe `TECHNICAL_ARCHITECTURE.md`).
- Der Autopilot darf nur über Spieleraktionen handeln (`purchaseUpgrade`, `hireStaff`, `startTraining`) und muss jede Berechtigung prüfen. Neue Entscheidungsarten brauchen eine Berechtigung, einen Fall im Unit-Test «never uses a permission that is switched off – online or offline» und einen Eintrag in `docs/AUTOPILOT.md`.
- E2E mit Autopilot: zuerst die Berechtigungen setzen, dann den Autopilot einschalten. Sonst kann die erste Entscheidung schon mit den alten Berechtigungen fallen.
- **Phase 06 – Kalender:** Datum nie aus `simTime` selbst rechnen, immer über `dayIndex(world, simTime)` / `calendarOfDay()`. `world.epoch` ist die Simulationszeit des 1. Dezember; neue Spiele und migrierte Spielstände starten am Tag `calendarStartDay(seed)`.
- **Phase 06 – Wetter:** Das Wetter ist eine reine Funktion `weatherOn(seed, day)`. Keine Zufallsquelle verwenden, sonst trifft die Prognose nicht mehr ein und Offline weicht von Online ab.
- **Phase 06 – Prognosen:** Karten und Autopilot rechnen mit dem Jahresmittel (`computeSteadyEconomy`, vier Saison-Stützpunkte). Die Kopfzeile zeigt den aktuellen Tag. Unit-Tests, die eine Prognose mit `computeEconomy` vergleichen, brauchen dieselben Tagesbedingungen (`currentConditions`).
- **Phase 06 – Simulationsschritt:** `stepMutable` teilt an Tagesgrenzen. In ruhigen Phasen rechnet `advance()` bis 60-s-Schritte (`BALANCE.quietStep`). Neue Ereignisse, die mitten im Tag etwas ändern, müssen `invalidate(cache)` aufrufen.
- **Phase 06 – Screenshots mit Spielständen:** In Hilfsskripten den rohen `state` (ohne Hülle) oder eine Hülle mit neu berechneter Prüfsumme speichern; Schnee (`world.snow`) muss zum Datum passen, sonst zeigt die Welt Schnee im Juli.
- Der Cache in `economy.ts` ist an die **Werte** der Stufen gebunden, nicht an das Objekt: Stufen werden während der Simulation im selben Objekt geändert. Nie auf Objektidentität umstellen.

## Veröffentlichung
- **Live seit Phase 02.1 (v0.2.0-alpha), aktuell 0.5.0-alpha (Phase 05.1); 0.6.0-alpha ist entwickelt, aber nicht veröffentlicht:** https://jurian2023-eng.github.io/alpine-empire/
- GitHub Pages ist aktiv (Source: GitHub Actions). Ein neuer Stand wird so veröffentlicht: nach Freigabe nach `main` mergen, dann Actions → „Deploy to GitHub Pages“ → *Run workflow*. Details: `docs/RELEASE_PROCESS.md`.
- Live-Prüfung: `LIVE_URL=https://jurian2023-eng.github.io/alpine-empire/ npx playwright test` (plus `PW_EXTRA=1 …` für WebKit/Firefox). `tests/e2e/live.spec.ts` prüft Ressourcen und den Offline-Start mit komplett gekapptem Netz.
- Die Cloud-Umgebung braucht dafür den Host `jurian2023-eng.github.io` in der Netzwerk-Freigabe (ist eingetragen).
- In dieser Sitzungsart nicht möglich: Pages-Einstellungen, Git-Tags und Releases (GitHub-Proxy). Diese Schritte erledigt der Auftraggeber in der GitHub-Weboberfläche. Der Tag `v0.2.0-alpha` ist vorerst zurückgestellt.
- Die CI läuft mit 1 Worker und 2 Wiederholungen, weil der Runner in Software rendert; bei Fehlern werden Traces als Artefakt hochgeladen.

## Private Vorschau
Die Claude-Artifact-Vorschau wird laut Projektleitung nicht mehr benötigt (Phase 03) und nicht mehr aktualisiert. Abnahmen laufen über GitHub Pages.
