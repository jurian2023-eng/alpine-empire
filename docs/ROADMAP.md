# ALPINE EMPIRE – Roadmap

Orientierung gemäss Master Development Order V1.0. Anpassungen werden begründet.

| Phase | Titel | Status |
|---|---|---|
| 01 | Foundation und spielbarer Vertical Slice | ✅ abgeschlossen (Kontrollpunkt) |
| 02 | Alpine World und lebendige 3D-Spielwelt | ⏳ wartet auf Auftrag |
| 03 | Wirtschaft und Besuchersimulation | geplant |
| 04 | Infrastruktur, Fahrzeuge und Gebäude | geplant |
| 05 | Personal und Automatisierung | geplant |
| 06 | Dynamisches Wetter und Umwelt | geplant |
| 07 | Expansion und Langzeitprogression | geplant |
| 08 | Premium Graphics, Sound und Polish | geplant |
| 09 | Qualitätskontrolle, Balancing und Performance | geplant |
| 10 | Release und Veröffentlichung | geplant |

## Phase 01 – Ergebnis
Projektgrundlage, reine Simulation, 7 Ausbauten, Offline-Fortschritt (24 h), versionierte Spielstände mit Backup/Export/Import, prozedurale 3D-Welt mit animierten Gästen, 2D-Fallback, responsive UI, Unit- und Browser-Tests, GitHub-Pages-Vorbereitung.

## Empfehlungen / Vorschläge für die nächsten Phasen

**Phase 02 – Alpine World**
- Tag-Nacht-Zyklus mit warmem Abendlicht und beleuchteten Fenstern (Licht-Setup ist vorbereitet).
- Bessere Geländesilhouette: Grate, Felsbänder, Schneewechten; Talboden mit Dorf, Strasse, Bach.
- Mehrere Piste-/Lift-Slots im Layout (datengetrieben) als Bauplätze sichtbar machen.
- Detailliertere Gäste-Animationen (Stockeinsatz, Stürze, Skischule-Gruppen), Sessellift-Modell.
- Kamera-Fokus auf Objekte bei Antippen (Info-Popover pro Anlage).
- Performance-Messung auf echten Geräten (iPhone, iPad, Android-Mittelklasse).

**Phase 03 – Wirtschaft & Besucher**
- Besuchersegmente (Anfänger, Familien, Könner), Tageszeit-Kurve, Wochentage/Saison.
- Preisgestaltung als aktive Entscheidung (Schieberegler statt nur Upgrade).
- Finanzhistorie mit Verlaufsgrafik.

**Vorgezogen empfohlen:** Service Worker für echten Offline-Start (spätestens vor Phase 10; technisch klein).

## Bewusste Anpassungen gegenüber der Vorgabe
- R3F nicht verwendet (Begründung in TECHNICAL_ARCHITECTURE.md).
- Menübereiche Personal/Fahrzeuge/Forschung/Statistiken erscheinen erst mit ihren Systemen (keine funktionslosen Platzhalter). „Statistiken“ sind vorerst Teil von „Finanzen → Gesamtbilanz“.
- Service Worker/PWA-Offline-Start auf später verschoben, Manifest und Icons sind bereits vorhanden.
