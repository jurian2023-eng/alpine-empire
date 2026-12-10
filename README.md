# ALPINE EMPIRE – Idle Ski Resort Manager

Ein Idle-Tycoon-Spiel im Browser: Übernimm das kleine Schweizer Skigebiet **Arvenalp** und baue es zu einem Wintersport-Imperium aus. Gäste reisen automatisch an, fahren Schlepplift und Ski, die Kasse klingelt – auch während das Spiel geschlossen ist.

**Stand:** Phase 01 – spielbarer Vertical Slice (v0.1.0) · Deutsch · CHF · Singleplayer
Keine Werbung · Keine Echtgeldkäufe · Kein Konto nötig · Spielstand lokal auf dem Gerät

## Features (Phase 01)
- Prozedurale Low-Poly-3D-Alpenwelt (Three.js) mit Piste, Schlepplift, Talstation, Wald, animierten Gästen, Pistenraupe, Schneekanonen und Schneefall
- Automatische Wirtschaft: Nachfrage, Kapazität, Zufriedenheit, Reputation, Schneehöhe, Betriebskosten
- 7 Ausbauten mit sichtbarer Wirkung in Wirtschaft *und* Spielwelt
- Offline-Fortschritt bis 24 h mit Zusammenfassung, Schutz vor Doppel-Gutschriften
- Automatisches Speichern, Backup, Export/Import, Versionsmigration
- Responsive für Smartphone, Tablet und Desktop (Touch-Steuerung), 2D-Ansicht als Fallback ohne WebGL
- Grafikqualität Niedrig/Mittel/Hoch, Akkusparmodus

## Entwicklung
Voraussetzung: Node.js 22+

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # Unit-Tests
npm run build        # Production-Build → dist/
npm run test:e2e     # Browser-Tests gegen dist/ (vorher build)
npm run balance      # Balancing-Report
```

## Veröffentlichung (vorbereitet, noch nicht aktiv)
Der Build ist rein statisch und läuft in jedem Unterverzeichnis. GitHub Pages: *Settings → Pages → Source: GitHub Actions*, danach Workflow **„Deploy to GitHub Pages“** manuell starten. Details: `docs/HANDOVER.md`.

## Dokumentation
- [Game Design Document](docs/GAME_DESIGN_DOCUMENT.md)
- [Technische Architektur](docs/TECHNICAL_ARCHITECTURE.md)
- [Roadmap](docs/ROADMAP.md) · [Projektstatus](docs/PROJECT_STATUS.md) · [Changelog](docs/CHANGELOG.md)
- [Testbericht](docs/TEST_REPORT.md) · [Übergabe](docs/HANDOVER.md) · [Assets & Lizenzen](docs/ASSETS_AND_LICENSES.md)
- Projektregeln für Claude: [CLAUDE.md](CLAUDE.md)
