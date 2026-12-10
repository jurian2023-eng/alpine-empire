# Projektstatus – ALPINE EMPIRE

**Stand:** 2026-12-10 · **Version:** 0.1.0 · **Kontrollpunkt:** PHASE 01 abgeschlossen – wartet auf Auftrag für Phase 02

Legende: ✅ implementiert & automatisiert getestet · ☑️ implementiert, nur visuell/manuell geprüft · 🔜 geplant

## Phase-01-Anforderungen

| # | Anforderung | Status | Nachweis |
|---|---|---|---|
| 1 | Funktionierendes Webprojekt | ✅ | Build + E2E |
| 2 | Eigenständiges Design | ☑️ | Screenshots, eigenes Icon-Set/Wappen |
| 3 | Isometrische/perspektivische 3D-Berglandschaft | ✅ | E2E „renders the 3D world“, Screenshots |
| 4 | Sichtbare Skipiste | ☑️ | Screenshots |
| 5 | Sichtbarer Schlepplift (mit umlaufenden Bügeln) | ✅ | E2E prüft Bügelanzahl; Screenshots |
| 6 | Talstation | ☑️ | Screenshots |
| 7 | Automatisch generierte Besucher | ✅ | Unit + E2E (animierte Agenten) |
| 8 | Automatische Einnahmen | ✅ | Unit + E2E |
| 9 | Betriebskosten | ✅ | Unit, Finanzen-Panel |
| 10 | ≥ 3 Upgrades | ✅ | 7 Ausbauten |
| 11 | Sichtbare Auswirkungen auf Wirtschaft | ✅ | Vorher/Nachher-Vorschau, E2E Kapazität |
| 12 | Spielstandspeicherung | ✅ | Unit + E2E |
| 13 | Offline-Fortschritt | ✅ | Unit + E2E |
| 14 | Responsive (Smartphone/Tablet) | ✅ | E2E Layout-Test in 3 Profilen (Chromium-Emulation) |
| 15 | Startbildschirm/Einführung | ✅ | E2E |
| 16 | Grafik- und Spieleinstellungen | ✅ | E2E |
| 17 | Automatisierte Tests der Spiellogik | ✅ | 51 Unit-Tests |
| 18 | Production-Build | ✅ | `npm run build` |
| 19 | GitHub-Pages-Vorbereitung | ✅ | relative Basis, Test unter Unterverzeichnis, Workflow (manuell) |
| 20 | Dokumentation | ✅ | `docs/` |

## Zusätzlich umgesetzt
Spielstand-Backup & Corrupt-Aufbewahrung, Migrationen, Export/Import, Multi-Tab-Schutz, 2D-Fallback, Kontextverlust-Behandlung, Akkusparmodus, FPS-Anzeige, Kauf-Feedback in 3D, Schneefall gekoppelt an Schneehöhen-Trend, PWA-Manifest/Icons, CI-Workflow.

## Bekannte Einschränkungen
- Nicht auf echten Geräten getestet (Safari/WebKit, Android). Performance auf schwachen GPUs unbekannt.
- Kein Service Worker: Das Spiel braucht beim Start eine Verbindung zum Hosting (der *Spielfortschritt* hängt nicht davon ab).
- Inhalte reichen für einige Stunden; Vollausbau nach ≈ 6 Std. (Langzeitprogression ab Phase 07).
- Liftbügel können nach einem Lift-Ausbau für < 30 s leicht versetzt zu fahrenden Gästen erscheinen (rein kosmetisch).
- Plakatwand-Schrift wird je nach Blickwinkel von Bäumen verdeckt; Geländefärbung an steilen Hängen wirkt noch etwas „pixelig“ (Phase 02).
- Three.js-Chunk ≈ 598 kB (150 kB gzip); wird erst nach der UI nachgeladen.
- Kein Sound (Phase 08).

## Nicht vorhanden (bewusst, folgt mit den Systemen)
Personal, Fahrzeuge-Verwaltung, Forschung, eigene Statistik-Seite, Wetterereignisse, Tag-Nacht-Zyklus, weitere Lifte/Pisten.
