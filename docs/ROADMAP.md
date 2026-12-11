# ALPINE EMPIRE – Roadmap

Orientierung gemäss Master Development Order V1.0. Anpassungen werden begründet.

| Phase | Titel | Status |
|---|---|---|
| 01 | Foundation und spielbarer Vertical Slice | ✅ abgeschlossen |
| 02 | Alpine World und lebendige 3D-Spielwelt | ✅ abgeschlossen (0.2.1-alpha) |
| 03 | Wirtschaft und Besuchersimulation | ✅ abgeschlossen, **live als 0.3.0-alpha** (Phase 03.1) |
| 04 | Infrastruktur, Fahrzeuge und Gebäude | ✅ abgeschlossen, **live als 0.4.0-alpha** (Phase 04.1) |
| 05 | Personal und Automatisierung | ✅ abgeschlossen, **live als 0.5.0-alpha** (Phase 05.1) |
| 06 | Dynamisches Wetter und Umwelt | ✅ entwickelt als 0.6.0-alpha (PR offen, **nicht veröffentlicht**) |
| 07 | Expansion und Langzeitprogression («Holding») | geplant (Konzept `docs/EXPANSION_ARCHITECTURE.md`) |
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

## Phase 05 – Ergebnis
- **Personal:** 12 Gruppen in 8 Abteilungen. Grundbesetzung ist in den Betriebskosten enthalten; Zusatzpersonal hat einen messbaren, abnehmenden Nutzen.
- **Manager:** 8 Abteilungsleitungen plus CEO, je 3 Stufen, mit Freischaltbedingungen und begrenzten Effekten über `EconomyModifiers`.
- **Weiterbildungen:** 8 Programme mit je 3 Stufen (Technik, Management, Sicherheit, Effizienz) plus Manager-Seminare. Sie kosten Geld und Zeit und laufen offline weiter.
- **Alpine Autopilot:**
  - regelbasiert, mit 4 Strategien und 9 Berechtigungen (Investitionen standardmässig aus)
  - Reserve, Mindestbestand, Einzel- und Tageslimit
  - offline chronologisch, nur mit eigener Erlaubnis
- **Berichte:** CEO-Bericht nach der Abwesenheit, begrenztes Protokoll (40 Einträge).
- **Wartung:** Anlagenzustand mit 3 Plänen; der technische Leiter verbessert ihn. Keine drastischen Ausfälle durch Abwesenheit.
- **Sichtbares Personal** in 3D (Instancing) und Menü «Betrieb» (Management) mit 6 Bereichen.
- **Spielstand v5:** 0.2.1-, 0.3.0- und 0.4.0-Spielstände migriert. Für bestehende Spieler entstehen keine neuen Kosten.
- **Langzeit:** manuell gegen Autopilot über 60 Tage, Check-in-Rhythmen und Manager-Kombinationen (`docs/BALANCING.md`).

## Phase 06 – Ergebnis (0.6.0-alpha, nicht veröffentlicht)
- **Kalender:** Ein Spieljahr dauert 42 Tage Echtzeit (360 Spieltage, 4 Jahreszeiten). Neue Spiele und alte Spielstände beginnen in der Hauptsaison ab dem 16. Dezember.
- **Wetter:** 10 Wetterarten, deterministisch aus Seed und Tag. Die Prognose zeigt 3 bis 9 Tage (Wetterstation) und trifft immer ein. Es gibt keine externe Wetter-API.
- **Wirkung:** Nachfrage, Liftkapazität je Lifttyp, Pistenöffnung, Stimmung, Innenbereiche. Die Wirkung ist gedeckelt und nie doppelt gezählt. Automatische Wind- und Lawinensperren, nie das ganze Gebiet.
- **Schnee 2.0:** 3 Höhenzonen, Neuschnee, Setzung, Schmelze, Regen, Beschneiung nach Temperatur und Saison.
- **Sommerbetrieb:** 5 Sommerangebote, dieselben Gästegruppen mit anderen Tätigkeiten. Ohne Sommerinvestition gibt es keinen Bankrott.
- **Sicherheit:** 6 Anlagen mit berechnetem Nutzen.
- **Veranstaltungen:** 5 Arten, freiwillig, ohne Strafe.
- **Autopilot 2.0:** 3 neue Erlaubnisse (aus) und die Strategie «Vollständiger Gebietsausbau», die alle 194 Stufen erreicht. Die Reserve wird vor ruhigen Saisons erhöht.
- **Darstellung:**
  - Jahreszeiten in 3D (Shader, ohne neue Draw Calls je Material) und in 2D;
  - Schneefall, Regen, Nebel, Sturm;
  - Wetter- und Saisonpanel;
  - Jahreszeiten-Optik abschaltbar.
- **Spielstand v6:** 0.2.1–0.5.0 migriert; echte 0.5.0-Spielstände als Testdaten.
- **Langzeit:** 3 Spieljahre simuliert (`docs/BALANCING.md` Abschnitt 7). Vollausbau 4–5 Tage später als in 0.5.0.

## Empfehlungen für Phase 07 und später
- **Holding / weitere Gebiete (Phase 07):** Nach dem Vollausbau wachsen alle Spieler um ≈ 1,2–1,4 Mrd. CHF pro Spieljahr ohne Verwendung. Vorschlag in `docs/EXPANSION_ARCHITECTURE.md` (nur Konzept, nicht umgesetzt).
- **Leistung des Autopiloten bei mehreren Gebieten:** Die Spätphase mit CEO Stufe 3 braucht im Container bereits 350–380 ms (Median) für 24 Std. offline. Mehrere Gebiete brauchen deshalb einen eigenen Rechenansatz (zum Beispiel Entscheidungen seltener oder nur für das aktive Gebiet), siehe Risiken in `docs/EXPANSION_ARCHITECTURE.md`.
- **Echte Gerätemessungen** auf iPhone 12, iPad und Android: FPS, Akku, Offline-Fortschritt, Update-Pfad, Jahreszeiten-Shader.

## Frühere Empfehlungen für Phase 06 (umgesetzt bzw. entschieden)
- **Geld nach dem Vollausbau:** Personal und Manager geben dem Geld nur begrenzt eine Verwendung. Die eigentliche Lösung bleibt Expansion (Phase 07).
- **Wetter (Phase 06):** Der Wartungsplan und die Abteilung Pistendienst sind die natürlichen Ansatzpunkte für Schneefall, Lawinengefahr und Beschneiung.
- **Autopilot-Feinschliff:** zum Beispiel ein Investitionsplan mit Vorschau («nächste 3 Käufe») und ein Strategie-Wechsel nach Tageszeit. Nur nach Rückmeldung echter Spieler.
- **Echte Gerätemessungen** auf iPhone 12, iPad und Android: FPS, Akku, Offline-Fortschritt, Update-Pfad.

## Frühere Empfehlungen für Phase 05 (umgesetzt bzw. entschieden)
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
