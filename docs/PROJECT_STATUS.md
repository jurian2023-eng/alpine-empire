# Projektstatus – ALPINE EMPIRE

**Stand:** 2026-12-10 · **Version:** 0.2.1-alpha · **Kontrollpunkt:** PHASE 02.1 abgeschlossen (öffentliche Test-Alpha). Phase 03 startet erst nach ausdrücklicher Freigabe.

**Live:** https://jurian2023-eng.github.io/alpine-empire/ (GitHub Pages, ohne Anmeldung erreichbar)

## Phase 02.1 – Alpha-Veröffentlichung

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
| Test auf dem iPhone 12 (iOS 18.7.8) | ⏳ durch den Auftraggeber |

Legende:
- ✅ implementiert und automatisiert getestet
- ☑️ implementiert, nur visuell oder manuell im Container geprüft
- ⚠️ implementiert, aber nicht auf echter Hardware nachgewiesen
- 🔜 geplant

## Phase-02-Anforderungen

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
- **Kein Test auf echter Apple-Hardware.** iPhone, iPad und Mac Safari sind nicht nachgewiesen. Geprüft wurden nur Playwright-WebKit 26.6 unter Linux und Chromium-Emulationen.
- Die Meldung „This browser isn't supported“ auf dem iPhone 12 (iOS 18.7.8) kam aus der Claude-Artifact-Vorschau, nicht aus dem Spiel. Das Spiel selbst ist auf iOS 18 ausgelegt, braucht keine Artifact-Laufzeit und wird für die Abnahme über GitHub Pages empfohlen.
- In der Artifact-Vorschau registriert sich kein Service Worker (Sandbox). Offline und Updates lassen sich dort nicht prüfen.
- Echte Bildraten auf Mobilgeräten sind unbekannt. Im Container rendert SwiftShader in Software (≈ 10 FPS); dieser Wert ist nicht aussagekräftig.
- WebKit-Tests im Container waren in einem früheren Lauf gelegentlich instabil (Timeout beim ersten Klick auf dem iPad-Profil). Im letzten vollständigen Lauf bestanden alle 54 WebKit-Tests.
- Firefox (Linux, headless) hat im Container kein WebGL 2. Dort läuft automatisch die 2D-Ansicht, 3D-Tests werden übersprungen.
- Das Three.js-Chunk ist ≈ 600 kB gross (150 kB gzip) und wird erst nach dem Startbildschirm geladen.
- Kein Sound (Phase 08).

## Bewusst nicht enthalten (Abgrenzung Phase 02)
Personal, Hotel, Forschung, mehrere Regionen, Jahreszeiten, Monetarisierung, Multiplayer, Online-Speicher.
