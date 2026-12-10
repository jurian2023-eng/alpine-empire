# Übergabe – ALPINE EMPIRE

Dieses Dokument ermöglicht die nahtlose Fortsetzung in einer neuen Claude-Sitzung.

## Aktueller Kontrollpunkt
**PHASE 01 abgeschlossen** (v0.1.0). Phase 02 erst nach ausdrücklichem neuen Auftrag beginnen.

## Schnellstart für die nächste Sitzung
1. `CLAUDE.md` lesen (verbindliche Regeln), dann `docs/PROJECT_STATUS.md` und `docs/ROADMAP.md`.
2. `npm install` → `npm test` → `npm run build` → `npm run test:e2e` (≈ 5–7 Min. in der Cloud, WebGL über SwiftShader).
3. Visuelle Prüfung: `node scripts/serve-dist.mjs` (Port 4174, Pfad `/alpine-empire/`) und Screenshots per Playwright (`deviceScaleFactor: 1`, Chromium-Argumente aus `playwright.config.ts`).

## Wo ist was?
| Thema | Datei |
|---|---|
| Balancing-Konstanten | `src/game/config/balance.ts` |
| Ausbauten (Kosten, Wirkung, Freischaltung, Texte) | `src/game/config/upgrades.ts` |
| Wirtschaftsformeln | `src/game/economy.ts` |
| Zeitschritt / Offline | `src/game/simulation.ts`, `src/game/offline.ts` |
| Spielstände & Migration | `src/game/save/` |
| Spieluhr, Autosave, Aktionen, Multi-Tab-Schutz | `src/app/gameController.ts` |
| 3D-Szene, Sync von Ausbaustufen → Objekte | `src/render/GameRenderer.ts` |
| Weltlayout (Pistenpunkte, Lift, Bauplätze) | `src/render/layout.ts` |
| Qualitätsstufen | `src/render/quality.ts` |
| UI-Panels | `src/ui/panels/` · Styles: `src/ui/styles/app.css` |

## Typische Erweiterung: neuer Ausbau
1. ID in `UPGRADE_IDS` (`types.ts`) + Definition in `config/upgrades.ts` + Reihenfolge `UPGRADE_ORDER`.
2. Wirkung in `computeEconomy()`.
3. Primärkennzahl in `PRIMARY` (`BuildPanel.tsx`).
4. Optional Darstellung in `GameRenderer.sync()` und `FallbackView.tsx`.
5. Tests: `upgrades.test.ts` („every upgrade has a visible economic effect“) ergänzen, `npm run balance` prüfen.
Neue Upgrade-IDs brauchen keine Save-Migration (fehlende Stufen werden als 0 normalisiert).

## Bekannte Stolpersteine
- Playwright nicht neu installieren (vorinstalliert, Version 1.63.0 fixiert).
- Headless-WebGL ist langsam: E2E-Timeouts nicht zu knapp wählen.
- Beim Testen mit injizierten Spielständen: Der laufende Tab speichert beim Verlassen (`pagehide`) – Spielstände per `addInitScript` **vor** dem App-Start setzen (siehe `tests/e2e/helpers.ts`).
- `src/game` muss DOM-frei bleiben (Unit-Tests laufen in Node).

## Veröffentlichung (wenn von der Projektleitung freigegeben)
1. Branch nach `main` mergen (Pull Request).
2. GitHub → Settings → Pages → Source: **GitHub Actions**.
3. Actions → „Deploy to GitHub Pages“ → *Run workflow*.
4. URL: `https://<github-benutzer>.github.io/alpine-empire/`.
Spieler benötigen danach nur diesen Link – kein Konto, kein Abo.

## Private Vorschau (Phase 01)
Der Production-Build von Phase 01 wurde als **private** Claude-Artifact-Vorschau hochgeladen (nur für das Konto des Auftraggebers sichtbar, keine öffentliche Veröffentlichung): https://claude.ai/artifact/9qXgyB6ZxethVuQCgyVn9m
Einschränkungen in dieser Vorschau-Umgebung (Sandbox): Spielstand-Export (Datei-Download) funktioniert dort nicht; lokale Speicherung kann je nach App eingeschränkt sein. Die Darstellung in der Vorschau-Umgebung wurde nicht automatisiert geprüft.
