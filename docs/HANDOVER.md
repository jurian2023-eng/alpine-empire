# Übergabe – ALPINE EMPIRE

Dieses Dokument ermöglicht die nahtlose Fortsetzung in einer neuen Claude-Sitzung.

## Aktueller Kontrollpunkt
**PHASE 02.1 abgeschlossen** – v0.2.1-alpha ist auf `main` gemergt (PR #1 und Patch-PR #2) und öffentlich live: https://jurian2023-eng.github.io/alpine-empire/. Arbeitsbranch: `claude/alpine-empire-phase-01-49n1xz`. Phase 03 erst nach ausdrücklicher Freigabe beginnen. Kein weiterer Merge, keine Veröffentlichung ohne Freigabe.

## Schnellstart für die nächste Sitzung
1. `CLAUDE.md` lesen (verbindliche Regeln), dann `docs/PROJECT_STATUS.md` und `docs/ROADMAP.md`.
2. `npm install` → `npm test` → `npm run build` → `npm run test:e2e` (≈ 10 Min. in der Cloud, WebGL über SwiftShader).
3. Visuelle Prüfung: `node scripts/serve-dist.mjs` (Port 4174, Pfad `/alpine-empire/`), dann `node scripts/capture-screenshots.mjs http://localhost:4174/alpine-empire/ <ordner> <präfix>` (einzelne Bilder: `ONLY=desktop-night,...`).
4. Optional WebKit/Firefox: Browser einmalig nach `PLAYWRIGHT_BROWSERS_PATH=/home/user/.pw-extra npx playwright install webkit firefox` (+ `npx playwright install-deps webkit`) holen – die Hosts `cdn.playwright.dev` und `playwright.download.prss.microsoft.com` müssen in der Umgebung erlaubt sein. **Chromium nie neu installieren.** Lauf: `PW_EXTRA=1 PLAYWRIGHT_BROWSERS_PATH=/home/user/.pw-extra npx playwright test --workers 1`.

## Wo ist was?
| Thema | Datei |
|---|---|
| Balancing-Konstanten | `src/game/config/balance.ts` |
| Ausbauten (Kosten, Wirkung, Freischaltung, Texte) | `src/game/config/upgrades.ts` |
| Wirtschaftsformeln | `src/game/economy.ts` |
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

## Typische Erweiterung: neuer Ausbau
1. ID in `UPGRADE_IDS` (`types.ts`) + Definition in `config/upgrades.ts` + Reihenfolge `UPGRADE_ORDER`.
2. Wirkung in `computeEconomy()`.
3. Primärkennzahl in `PRIMARY` (`src/ui/metrics.ts`); bei einer sichtbaren Anlage zusätzlich `game/facilities.ts`.
4. Optional Darstellung in `GameRenderer.sync()` und `FallbackView.tsx`.
5. Tests: `upgrades.test.ts` („every upgrade has a visible economic effect“) ergänzen, `npm run balance` prüfen.
Neue Upgrade-IDs: `SAVE_VERSION` erhöhen und Migration ergänzen (so in Phase 02 für Sesselbahn/blaue Piste), auch wenn `normalizeState()` fehlende Stufen als 0 ergänzt.

## Bekannte Stolpersteine
- Playwright nicht neu installieren (vorinstalliert, Version 1.63.0 fixiert).
- Headless-WebGL ist langsam: E2E-Timeouts nicht zu knapp wählen.
- Beim Testen mit injizierten Spielständen: Der laufende Tab speichert beim Verlassen (`pagehide`) – Spielstände per `addInitScript` **vor** dem App-Start setzen (siehe `tests/e2e/helpers.ts`).
- `src/game` muss DOM-frei bleiben (Unit-Tests laufen in Node; `robustness.test.ts` prüft das).
- Service Worker ist nur im Produktions-Build aktiv. In Tests: Offline über abgeschalteten Server testen – Playwrights Offline-Emulation blockiert in WebKit auch den Service Worker.
- Testhook: Cookie `ae_sw_rev=N` lässt `serve-dist.mjs` eine neue SW-Version ausliefern.
- Mehrere Tabs: Ein Tab auf dem Startbildschirm übernimmt fremde Spielstände (`adoptStoredSave`) und beansprucht den Spielstand erst mit `save(true)` bei «Weiterspielen»/«Neues Spiel».
- Messungen von Panels in Tests erst nach Ende der Einblend-Animation (`getAnimations()`), sonst Sub-Pixel-Überstand in Firefox.
- Debug: `window.__alpine.info()` / `breakdown()` liefern Draw Calls, Dreiecke, Kamera usw.

## Veröffentlichung
- **Live seit Phase 02.1 (v0.2.0-alpha):** https://jurian2023-eng.github.io/alpine-empire/
- GitHub Pages ist aktiv (Source: GitHub Actions). Ein neuer Stand wird so veröffentlicht: nach Freigabe nach `main` mergen, dann Actions → „Deploy to GitHub Pages“ → *Run workflow*. Details: `docs/RELEASE_PROCESS.md`.
- Live-Prüfung: `LIVE_URL=https://jurian2023-eng.github.io/alpine-empire/ npx playwright test` (plus `PW_EXTRA=1 …` für WebKit/Firefox). `tests/e2e/live.spec.ts` prüft Ressourcen und den Offline-Start mit komplett gekapptem Netz.
- Die Cloud-Umgebung braucht dafür den Host `jurian2023-eng.github.io` in der Netzwerk-Freigabe (ist eingetragen).
- In dieser Sitzungsart nicht möglich: Pages-Einstellungen, Git-Tags und Releases (GitHub-Proxy). Diese Schritte erledigt der Auftraggeber in der GitHub-Weboberfläche. Der Tag `v0.2.0-alpha` ist vorerst zurückgestellt.
- Die CI läuft mit 1 Worker und 2 Wiederholungen, weil der Runner in Software rendert; bei Fehlern werden Traces als Artefakt hochgeladen.

## Private Vorschau
Der Production-Build (zuletzt Phase 02) wurde zusätzlich als **private** Claude-Artifact-Vorschau hochgeladen (nur für das Konto des Auftraggebers sichtbar, keine öffentliche Veröffentlichung): https://claude.ai/artifact/9qXgyB6ZxethVuQCgyVn9m
Einschränkungen in dieser Vorschau-Umgebung (Sandbox): Spielstand-Export (Datei-Download) funktioniert dort nicht; lokale Speicherung kann je nach App eingeschränkt sein. Die Darstellung in der Vorschau-Umgebung wurde nicht automatisiert geprüft.
