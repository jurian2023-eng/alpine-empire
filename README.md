# ALPINE EMPIRE – Idle Ski Resort Manager

Ein Idle-Tycoon-Spiel im Browser: Übernimm das kleine Schweizer Skigebiet **Arvenalp** und baue es zu einem Wintersport-Imperium aus. Gäste reisen automatisch an, fahren Schlepplift, Sesselbahn und Ski, die Kasse klingelt – auch während das Spiel geschlossen ist.

## ▶ Jetzt spielen: https://jurian2023-eng.github.io/alpine-empire/

**Stand:** live v0.3.0-alpha (öffentliche Test-Alpha) · in Entwicklung: v0.4.0-alpha (Phase 04, noch nicht veröffentlicht) · Deutsch · CHF · Singleplayer
Keine Werbung · Keine Echtgeldkäufe · Kein Konto nötig · Spielstand lokal auf dem Gerät

## Features
- Prozedurale Low-Poly-3D-Alpenwelt (Three.js) mit Schweizer Bergpanorama, Taldorf, Schlepplift, 4er-Sesselbahn, zwei Pisten, animierten Gästen, Pistenraupen, Schneekanonen, Verkehr und Schneefall
- Tag-Nacht-Zyklus (rein optisch, Option «Immer Tag»), Kamera mit Pinch-Zoom und 4 Ansichten, Anlagen antippen für Details
- Offline-Start als installierbare Web-App (Service Worker) mit Update-Hinweis
- Automatische Wirtschaft: Nachfrage, Kapazität, Zufriedenheit, Reputation, Schneehöhe, Betriebskosten
- Ab 0.3.0-alpha:
  - fünf Gästegruppen
  - Gästefluss mit benanntem Engpass (Nachfrage, Lift, Parkplatz)
  - einstellbarer Ticketpreis mit Prognose
  - Einnahmen und Kosten nach Kategorien
  - Investitionsanalyse mit Amortisation auf jeder Karte
  - Finanzen & Statistik mit Verlaufsdiagrammen
- Ab 0.4.0-alpha:
  - Bausystem mit Bauprojekten, Bautrupps und Baustellen in der Welt; Bauen läuft auch offline weiter
  - 4 Lifte, darunter 6er-Sesselbahn und Gondelbahn
  - blaue, rote und schwarze Pisten
  - 11 Gebäude
  - Fuhrpark
  - 16 Meilensteine
- 30 Ausbauten/Anlagen mit 156 Stufen und sichtbarer Wirkung in Wirtschaft *und* Spielwelt
- Offline-Fortschritt bis 24 h mit Zusammenfassung, Schutz vor Doppel-Gutschriften
- Automatisches Speichern, Backup, Export/Import, Versionsmigration
- Responsive für Smartphone, Tablet und Desktop (Touch-Steuerung), 2D-Ansicht als Fallback ohne WebGL 2
- Grafikqualität Niedrig/Mittel/Hoch, Akkusparmodus

## Entwicklung
Voraussetzung: Node.js 22+

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # Unit-Tests
npm run build        # Production-Build → dist/
npm run test:e2e     # Browser-Tests gegen dist/ (vorher build)
npm run balance      # Balancing-Report (erste Stunden)
npm run bench:offline  # Dauer der Offline-Berechnung (24 Std.)
BALANCE_REPORT=1 npx vitest run tests/unit/longterm.test.ts --silent=false   # Langzeit (30 Tage)
```

## Installation als App
- **iPhone/iPad (Safari):** Link öffnen → Teilen-Symbol (Quadrat mit Pfeil) → «Zum Home-Bildschirm» → «Hinzufügen».
- **Android (Chrome):** Link öffnen → Menü ⋮ → «App installieren» bzw. «Zum Startbildschirm hinzufügen».
- **Desktop (Chrome/Edge):** Installations-Symbol in der Adressleiste.
Nach dem ersten Start funktioniert das Spiel auch ohne Internet.

## Veröffentlichung
Statischer Build auf GitHub Pages, Veröffentlichung nur manuell über den Workflow **„Deploy to GitHub Pages“** nach Freigabe. Ablauf, Updates und Spielstand-Erhalt: [docs/RELEASE_PROCESS.md](docs/RELEASE_PROCESS.md).
Live-Prüfung einer veröffentlichten Version: `LIVE_URL=https://jurian2023-eng.github.io/alpine-empire/ npx playwright test`.

## Dokumentation
- [Game Design Document](docs/GAME_DESIGN_DOCUMENT.md)
- [Technische Architektur](docs/TECHNICAL_ARCHITECTURE.md)
- [Roadmap](docs/ROADMAP.md) · [Projektstatus](docs/PROJECT_STATUS.md) · [Changelog](docs/CHANGELOG.md)
- [Testbericht](docs/TEST_REPORT.md) · [Veröffentlichung & Updates](docs/RELEASE_PROCESS.md) · [Übergabe](docs/HANDOVER.md) · [Assets & Lizenzen](docs/ASSETS_AND_LICENSES.md)
- Projektregeln für Claude: [CLAUDE.md](CLAUDE.md)
