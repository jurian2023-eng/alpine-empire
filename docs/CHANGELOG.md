# Changelog

Format angelehnt an „Keep a Changelog“. Versionen folgen SemVer (0.x = Entwicklungsphase).

## [0.1.0] – 2026-12-10 – Phase 01: Foundation & Vertical Slice

### Hinzugefügt
- Projektgrundlage: Vite 8, React 19, TypeScript 5.9 (strict), Three.js r187, Zustand 5, Vitest 5, Playwright 1.63.
- Reine Spielsimulation (`src/game`): Wirtschaftsmodell (Nachfrage, Kapazität, Engpass, Zufriedenheit, Reputation, Schneehöhe mit deterministischem Naturschnee, Ausgabenfaktor), Zeitschritt mit exakter Relaxation.
- 7 Ausbauten mit Freischaltbedingungen: Schlepplift, Pistenpräparation, Schneekanonen, Ticketkasse, Kiosk, Marketing, Parkplatz.
- Upgrade-Vorschau „vorher → nachher“ inkl. langfristigem Gewinn, Badges „Engpass“ und „Bester Ertrag“.
- Offline-Fortschritt bis 24 h mit Bericht; Schutz gegen ungültige/zukünftige Zeitstempel, Doppel-Gutschriften und Mehrfach-Tabs.
- Versioniertes Spielstandformat mit Prüfsumme, Backup, Corrupt-Aufbewahrung, Migrationen, Export/Import, Zurücksetzen mit Bestätigung; Autosave (10 s, nach Kauf, beim Verlassen).
- Prozedurale Low-Poly-3D-Welt: Gelände, Wald, Chalet-Talstation, Schlepplift mit umlaufenden Bügeln, Bergstation, Piste mit Markierungen, animierte Gäste (Anreise, Warteschlange, Liftfahrt, Carving, Abreise), Pistenraupe, Schneekanonen mit Partikeln, Schneefall, Fahnen, Plakatwand, Parkplatz mit Autos, Hintergrundgipfel, Himmel; Kauf-Feedback-Effekt.
- 2D-Fallback-Ansicht (SVG) bei fehlendem WebGL, Kontextverlust oder auf Wunsch.
- UI: Startbildschirm, 3-stufige Einführung, Tutorial-Hinweis, HUD mit 6 Kennzahlen, Statuszeile, Panels Ausbau/Finanzen/Optionen, Toasts, Dialoge; eigenes SVG-Icon-Set und Wappen.
- Einstellungen: Grafikqualität (3 Stufen, automatische Vorauswahl), 3D an/aus, Schneefall, Akkusparmodus (30 FPS), FPS-Anzeige.
- Responsive Layouts für Smartphone (hoch/quer), Tablet, Desktop; Safe-Area-Unterstützung.
- PWA-Manifest und App-Icons.
- Unit-Tests, Balancing-Test, Browser-Tests gegen Production-Build unter Unterverzeichnis.
- GitHub Actions: CI-Workflow und manueller GitHub-Pages-Deploy-Workflow.
- Dokumentation: README, CLAUDE.md, GDD, Architektur, Roadmap, Status, Changelog, Testbericht, Übergabe, Assets & Lizenzen.
