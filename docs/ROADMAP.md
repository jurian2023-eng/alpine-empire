# ALPINE EMPIRE – Roadmap

Orientierung gemäss Master Development Order V1.0. Anpassungen werden begründet.

| Phase | Titel | Status |
|---|---|---|
| 01 | Foundation und spielbarer Vertical Slice | ✅ abgeschlossen |
| 02 | Alpine World und lebendige 3D-Spielwelt | ✅ abgeschlossen (0.2.1-alpha) |
| 03 | Wirtschaft und Besuchersimulation | ✅ abgeschlossen, **live als 0.3.0-alpha** (Phase 03.1) |
| 04 | Infrastruktur, Fahrzeuge und Gebäude | ✅ umgesetzt (0.4.0-alpha, Kontrollpunkt, nicht veröffentlicht) |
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

## Phase 04 – Ergebnis
- **Bausystem:** Aufträge, Bautrupps, Warteschlange und Bauplatz-Zustände. Bauen läuft offline über Zeitstempel weiter.
- **Neue Anlagen:**
  - 3 neue Lifte: 4er- und 6er-Sesselbahn, Gondelbahn
  - 3 neue Pisten: blau, rot, schwarz
  - 11 Gebäude mit begrenzten Einnahmen
  - Fuhrpark mit 4 Fahrzeugtypen, Fahrzeughalle und Werkstatt
- **Progression:** 16 Meilensteine; Menü «Bauen» mit Bauplätzen, Projekten, Fuhrpark und Zielen.
- **Spielstand v4:** Migration getestet mit echten 0.3.0-Spielständen.
- **Langzeit:** Vollausbau nach 13–17 Tagen statt 5–7 Tagen, über 30 Tage simuliert.
- **Leistung:**
  - Draw Calls im Vollausbau 932 → 369 durch das Zusammenführen statischer Modelle.
  - Offline-Berechnung für 24 Std. im Median ≈ 215 ms statt ≈ 560 ms, mit bitgleichen Ergebnissen.

## Empfehlungen für Phase 05 und später
- **Verwendung für Geld nach dem Vollausbau** bleibt die wichtigste Lücke:
  - Personal und Manager, die über `EconomyModifiers` Kosten senken oder Kapazität erhöhen (Phase 05)
  - Expansion in ein zweites Tal oder Gebiet (Phase 07)
- **Personal (Phase 05):** Die Kostenposten «Personal» und «Fuhrpark» sind getrennt; Fahrzeuge und Gebäude können Fahrer bzw. Teams erhalten.
- **Meilensteine mit Belohnungen** wären möglich, verändern aber das Balancing. Das ist eine Entscheidung der Projektleitung.
- **Geometrisches LOD** für ferne Gebäude, falls Gerätemessungen das nahelegen (Phase 08/09).
- **Echte Gerätemessungen** auf iPhone 12, iPad und Android: FPS, Akku, Offline-Fortschritt, Update-Pfad.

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
