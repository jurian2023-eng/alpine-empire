# ALPINE EMPIRE – Roadmap

Orientierung gemäss Master Development Order V1.0. Anpassungen werden begründet.

| Phase | Titel | Status |
|---|---|---|
| 01 | Foundation und spielbarer Vertical Slice | ✅ abgeschlossen |
| 02 | Alpine World und lebendige 3D-Spielwelt | ✅ abgeschlossen, live als 0.2.1-alpha |
| 03 | Wirtschaft und Besuchersimulation | ✅ umgesetzt (0.3.0-alpha, Kontrollpunkt, nicht veröffentlicht) |
| 04 | Infrastruktur, Fahrzeuge und Gebäude | geplant |
| 05 | Personal und Automatisierung | geplant |
| 06 | Dynamisches Wetter und Umwelt | geplant |
| 07 | Expansion und Langzeitprogression | geplant |
| 08 | Premium Graphics, Sound und Polish | geplant |
| 09 | Qualitätskontrolle, Balancing und Performance | geplant |
| 10 | Release und Veröffentlichung | geplant |

## Phase 01 – Ergebnis
Projektgrundlage, reine Simulation, 7 Ausbauten, Offline-Fortschritt (24 h), versionierte Spielstände mit Backup/Export/Import, prozedurale 3D-Welt mit animierten Gästen, 2D-Fallback, responsive UI, Unit- und Browser-Tests, GitHub-Pages-Vorbereitung.

## Phase 02 – Ergebnis
Gelände 2.0, Taldorf, Seilbahn-Architektur mit 4er-Sesselbahn, blaue Piste, Tag-Nacht-Zyklus, Kamera mit Ansichten, Anlagen-Info per Antippen, Offline-Start (Service Worker) mit Update-Hinweis, WebGL-2-Erkennung, Fehlerprotokoll, WebKit-/Firefox-Tests.

## Phase 03 – Ergebnis
- Gästesimulation mit 5 Gruppen und Gästefluss mit Engpass.
- Einstellbarer Ticketpreis mit Prognose.
- Einnahmen und Kosten nach Kategorien.
- Investitionsanalyse auf jeder Karte.
- Finanzen & Statistik mit Verlauf.
- Spätspiel-Kosten.
- Langzeitsimulation über 7 Strategien (`docs/BALANCING.md`).
- iPhone-Befunde der Phase 02.2 behoben.

Die Tageszeit bleibt rein optisch: keine Tageskurve der Nachfrage, weil dafür eine Entscheidung der Projektleitung nötig wäre.

## Empfehlungen für Phase 04
- **Neuer Inhalt ist der einzige ehrliche Weg zu wochenlanger Progression.** Heute ist das Gebiet nach 5–7 Tagen voll ausgebaut. Sinnvoll sind:
  - rote und schwarze Pisten, damit die Gruppe «Erfahrene» wächst
  - ein zweiter Sessel- oder Gondellift
  - Restaurant/Hütte als zweite Ausgabenquelle
- **Verwendung für Geld nach dem Vollausbau**, z. B. Erweiterungsgebiet oder Prestige-Investitionen.
- Personal/Manager über die vorbereitete `EconomyModifiers`-Schnittstelle (Phase 05).
- Echte Gerätemessungen: FPS, Akku, Offline-Fortschritt und PWA auf dem iPhone 12; dazu iPad und Android.

## Frühere Empfehlungen für Phase 03 (umgesetzt bzw. entschieden)
- Besuchersegmente (Anfänger, Familien, Könner) mit Pistenpräferenz (grün/blau, später rot/schwarz) – die Pisten- und Liftwahl der Agenten ist dafür vorbereitet.
- Tageskurve der Nachfrage (Vormittag stark, Abend Nachtskifahren) – dafür müsste die Tageszeit spielrelevant werden; **Entscheidung der Projektleitung nötig**, weil Phase 02 sie ausdrücklich rein optisch hält.
- Preisgestaltung als aktive Entscheidung, Finanzhistorie mit Verlaufsgrafik.
- Warteschlangen-Statistik pro Lift im Info-Fenster.
- Echte Geräte-Messungen (iPhone 12, iPad, Android-Mittelklasse) vor der öffentlichen Alpha.

## Bewusste Anpassungen gegenüber der Vorgabe
- R3F nicht verwendet (Begründung in TECHNICAL_ARCHITECTURE.md).
- Menübereiche Personal/Fahrzeuge/Forschung/Statistiken erscheinen erst mit ihren Systemen (keine funktionslosen Platzhalter). „Statistiken“ sind vorerst Teil von „Finanzen → Gesamtbilanz“.
- Service Worker/PWA-Offline-Start: in Phase 02 umgesetzt (Zusatzauftrag Apple-/Browser-Kompatibilität).
