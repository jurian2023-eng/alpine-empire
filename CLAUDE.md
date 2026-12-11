# CLAUDE.md – Dauerhafte Projektregeln für ALPINE EMPIRE

## Projekt
ALPINE EMPIRE – Idle Ski Resort Manager. Deutsch (de-CH), Währung CHF, Singleplayer, statisch hostbar (GitHub Pages). Live (seit v0.2.0-alpha): https://jurian2023-eng.github.io/alpine-empire/ – jede neue Veröffentlichung nur nach Freigabe, Ablauf in `docs/RELEASE_PROCESS.md`. Externe Projektleitung/QS: ChatGPT; Aufträge kommen phasenweise vom Auftraggeber. **Nur die beauftragte Phase umsetzen**, danach am Kontrollpunkt stoppen und berichten.

## Harte Regeln
- Keine Werbung, keine Echtgeldkäufe, keine kostenpflichtigen Dienste/APIs, kein Pflicht-Backend.
- Keine fremden urheberrechtlich geschützten Assets. Grafiken prozedural oder selbst erstellt; externe freie Assets nur mit Eintrag in `docs/ASSETS_AND_LICENSES.md`.
- Keine Zugangsdaten, Schlüssel oder personenbezogenen Daten ins Repository.
- Nur im Repository `alpine-empire` arbeiten; vorgesehenen Arbeitsbranch verwenden; keine unkontrollierten Force-Pushes.
- Keine Veröffentlichung (GitHub Pages) ohne Freigabe der Projektleitung – der Deploy-Workflow ist absichtlich manuell.
- Keine bestandenen Tests behaupten, die nicht ausgeführt wurden. Implementiert / geplant / getestet klar trennen.

## Architektur-Regeln
- `src/game/**` bleibt **rein** (kein DOM, kein React, kein Three.js). Jede Spielregel ist dort und unit-getestet.
- Rendering (`src/render/**`) liest nur Snapshots und verändert nie den Spielzustand.
- Balancing-Werte nur in `src/game/config/`. Nach Änderungen `npm run balance` prüfen.
- Spielstand-Schema ändern ⇒ `SAVE_VERSION` erhöhen, Migration in `save/migrations.ts`, `normalizeState()` erweitern, Tests ergänzen.
- Offline-Fortschritt nur über Zeitstempel (`lastTickAt`), niemals über Hintergrund-Timer. Bauprojekte ebenso; eine Anlage verdient erst ab ihrer Fertigstellung.
- `computeEconomy()` läuft pro simulierter Sekunde: Stufenabhängige Werte gehören in `levelStatics()` (Cache an den Stufen-**Werten**). Optimierungen müssen bitgleiche Ergebnisse liefern (`DUMP_FILE` in `tests/unit/offline-perf.test.ts`).
- Neue Anlagen datengetrieben in `src/game/config/resort.ts`; Bauplätze in `src/render/layout.ts` (`layout.test.ts` prüft Überschneidungen).
- Neue UI muss per Touch bedienbar sein (kein Hover-Zwang), Hoch- und Querformat unterstützen und bei fehlendem WebGL funktionieren (2D-Fallback).
- Relative Pfade beibehalten (`base: './'`), damit Unterverzeichnis-Hosting funktioniert.
- 3D benötigt WebGL 2 (Three.js r187); ohne → 2D-Ansicht. Kein WebGPU. Mindestziel iOS/iPadOS 18 (Safari).
- Tageszeit ist rein optisch (`src/shared/timeOfDay.ts`); `src/game` kennt keine Tageszeit.
- Service Worker nur im Produktions-Build; neue Dateien in `public/` landen automatisch im Precache. Updates nie erzwingen – erst speichern, dann aktivieren.
- Das Spiel darf nicht von der Claude-Artifact-Laufzeit abhängen (Artifact = nur private Vorschau).

## Befehle
```
npm install          # Abhängigkeiten
npm run dev          # Entwicklungsserver
npm test             # Unit-Tests (Vitest)
npm run balance      # Balancing-Report
npm run bench:offline  # Offline-Berechnung 24 h (Median/Streuung); Unit-Grenzwert 500 ms nicht anheben
npm run build        # Typecheck + Production-Build nach dist/
npm run test:e2e     # Browser-Tests gegen dist/ unter /alpine-empire/ (vorher build)
LIVE_URL=https://jurian2023-eng.github.io/alpine-empire/ npx playwright test   # dieselben Tests gegen die veröffentlichte Version
node scripts/capture-screenshots.mjs <url> <ordner> <präfix>   # Screenshots (Server: node scripts/serve-dist.mjs)
PW_EXTRA=1 PLAYWRIGHT_BROWSERS_PATH=/home/user/.pw-extra npx playwright test --workers 1   # WebKit/Firefox (optional)
```
Cloud-Umgebung: Chromium/Playwright sind vorinstalliert – **nicht** `playwright install` für Chromium ausführen (WebKit/Firefox nur in ein separates `PLAYWRIGHT_BROWSERS_PATH`). WebGL headless via SwiftShader (Argumente in `playwright.config.ts`).

## Dokumentationspflicht (bei jeder Phase aktualisieren)
`docs/PROJECT_STATUS.md` (realer Stand), `docs/CHANGELOG.md`, `docs/TEST_REPORT.md` (echte Zahlen), `docs/HANDOVER.md` (Übergabe für neue Sitzung), bei Bedarf GDD/Architektur/Roadmap.

## Sprache & Stil
UI-Texte Deutsch mit Schweizer Schreibweise (ss statt ß), Zahlen `de-CH` (1'234), Beträge „CHF 1'234“. Design: dunkles Alpenblau, Eisblau, Schneeweiss, dezentes Gold; keine Emoji-Grafiken, keine generischen Dashboard-Layouts.
