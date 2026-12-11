# Changelog

Format angelehnt an „Keep a Changelog“. Versionen folgen SemVer (0.x = Entwicklungsphase).

## [0.6.0-alpha] – 2026-12-11 – Phase 06: Living World, Wetter, Jahreszeiten & Ganzjahresbetrieb
Entwickelt in Phase 06 auf `claude/alpine-empire-phase-06`. **Nicht veröffentlicht**: Pull Request nach `main` offen, kein Merge ohne Freigabe.

### Hinzugefügt
- **Kalender:** Ein Spieljahr dauert 42 Tage Echtzeit (360 Spieltage, 2 Std. 48 Min. je Spieltag), mit vier Jahreszeiten.
  - Neue Spiele und bestehende Spielstände beginnen am ersten ruhigen Tag ab dem 16. Dezember, also in der Hauptsaison.
  - Der Takt von Einnahmen, Bauzeiten und Echtzeit bleibt unverändert.
- **Wetter:** 10 Wetterarten (Sonne, leicht und stark bewölkt, leichter und starker Schneefall, Nebel, Wind, Schneesturm, Regen, Gewitter).
  - Deterministisch aus Seed und Spieltag, ohne Internet und ohne Wetter-API.
  - Die Prognose ist das tatsächlich geplante Wetter: 3 Tage, mit Wetterstation bis 9 Tage.
- **Wirkung des Wetters:**
  - auf Nachfrage, Liftbetrieb je Lifttyp (Gondel windempfindlicher als Schlepplift), Pistenöffnung, Stimmung und Innenbereiche;
  - gedeckelt und ohne Doppelzählung mit Manager-Effekten;
  - automatische Wind- und Lawinensperren, nie das ganze Gebiet.
- **Schnee 2.0:** Tal, Berg und Gipfel mit eigener Schneehöhe; Neuschnee, Setzung, Schmelze, Regen. Beschneiung nur von November bis März und nur bei Kälte. Exakte Lösung, unabhängig von der Schrittweite.
- **Sommerbetrieb mit 5 Angeboten:** Wanderwege, Mountainbike-Strecken, Bike-Verleih & Werkstatt, Aussichtsplattform Gletscherblick, Sommerrodelbahn.
  - Es kommen dieselben Gästegruppen mit anderen Tätigkeiten; niemand wird doppelt gezählt.
  - Ohne Sommerinvestition droht kein Bankrott.
- **6 Sicherheits- und Wetteranlagen** mit berechnetem Nutzen: Wetterstation, Speichersee, Hochleistungs-Beschneiung, Windschutz Bergbahnen, Lawinenverbauung, Rettungsstation.
- **5 Veranstaltungen:** Skirennen, Weihnachtsmarkt, Mountainbike-Rennen, Bergsommer-Fest, Wandertage. Freiwillig, ohne Strafe; der Ruf wird genau einmal gutgeschrieben.
- **Autopilot 2.0:**
  - Neue Erlaubnisse «Sommerangebote», «Sicherheit» und «Veranstaltungen», standardmässig aus. Bestehende Erlaubnisse werden nicht erweitert.
  - Fünfte Strategie «Vollständiger Gebietsausbau», die alle 194 Stufen erreicht.
  - Der Finanzmanager erhöht die Reserve vor ruhigen Saisons.
- **Darstellung:**
  - Jahreszeiten in 3D: Schneegrenze aus der simulierten Schneehöhe, grüne und trockene Wiesen, Herbstfarben, aperne Pisten. Umgesetzt über Shader, ohne zusätzliche Geometrie.
  - Wetter in 3D: Schneefall, Regen, Nebel, Sturmhimmel. Beschneiungsfahnen nur, wenn die Kanonen laufen.
  - Dasselbe in der 2D-Ansicht.
  - 10 neue Bauplätze mit prozeduralen Modellen.
- **Bedienung:**
  - Wetter-Chip und aufklappbares Panel «Wetter und Saison»: heute, Zonen, Prognose, Jahreslauf, Veranstaltungen. Smartphone-tauglich.
  - Einstellung «Jahreszeiten darstellen».
  - Bauen: neue Gruppen «Sommer» und «Sicherheit».
  - Offline-Bericht: neuer Abschnitt «Wetter und Saison».
- **Spielstand v6** mit Migration. Echte 0.5.0-alpha-Spielstände liegen als Testdaten bei.
- **Dokumentation:** `docs/WEATHER_SYSTEM.md`, `docs/SEASONS.md`, `docs/SUMMER_OPERATIONS.md`, `docs/EXPANSION_ARCHITECTURE.md` (Konzept Phase 07, nicht umgesetzt).

### Geändert
- **Wirtschaft im Jahreslauf:** Das Jahresmittel liegt im Vollausbau bei 0,90 von 0.5.0 (mit Sommerangeboten). Ohne Sommerangebote sind es 0,67.
  - Es gibt keine künstlichen Verteuerungen, Strafkosten, Steuern oder Pflichtaufgaben.
  - Der Vollausbau dauert 4–5 Tage länger (17–22 statt 13–17 Tage).
- **Prognosen** auf Karten und im Autopilot zeigen das Jahresmittel («Ø Jahr»), die Kopfzeile den aktuellen Tag.
- **Offline-Berechnung:** In ruhigen Phasen rechnet sie in Schritten bis 60 s.
  - Ohne Autopilot ist sie ≈ 3–4-mal schneller (Median 42–68 ms für 24 Std.).
  - Mit Autopilot liegt die Spätphase bei 353–378 ms (vorher 340–355 ms).
- Ausgewählte Unit-Tests wurden an den Jahreslauf angepasst (z. B. «zahlungsfähig» statt «immer Gewinn»), begründet im Testbericht P6.2.

### Korrigiert (aus der eigenen Sichtprüfung)
- Die Statuszeile «Lawinengefahr» zählt nur noch Pisten, die trotz Schnee gesperrt sind; schneefreie Pisten wurden vorher der Lawinengefahr zugeschrieben.
- Die Statuszeile «Wenig Schnee» verspricht Schneekanonen nur noch von November bis März.

### Nicht enthalten / bewusst nicht umgesetzt
- Keine externe Wetter-API, keine Online-Pflicht.
- Keine Holding und kein zweites Gebiet (Phase 07).
- Keine Messwerte echter Mobilgeräte.

## [0.5.0-alpha] – veröffentlicht am 2026-12-11 (Phase 05.1)
- PR #6 per Squash gemergt (`589571d`), Deploy-Lauf 48822735575 erfolgreich; live `version.json` = `0.5.0-alpha-28147dd1b1`. Die Live-Dateien sind byte-identisch mit dem getesteten Build.
- Sicherung des vorherigen Live-Stands 0.4.0 als Archiv (byte-identisch mit der Live-Seite).
- Live-Prüfung:
  - Chromium: 146 bestanden, 6 übersprungen, 1 lastbedingter Fehlschlag (Bildrate während paralleler Skripte); allein wiederholt 3 / 3 bestanden.
  - WebKit iPhone / Firefox: 93 bestanden, 9 übersprungen, 0 fehlgeschlagen.
  - Echter Update-Pfad 0.4.0 → 0.5.0 mit Service Worker: Chromium und WebKit je 13 / 13.
  - Details: `docs/TEST_REPORT.md`, Abschnitt «Phase 05.1».
- Keine kritischen Fehler gefunden, keine Korrektur nötig.

## [0.5.0-alpha] – 2026-12-11 – Phase 05: Personal, Automatisierung & Alpine Autopilot
Entwickelt in Phase 05, veröffentlicht in Phase 05.1 (siehe oben).

### Hinzugefügt
- **Menü «Betrieb»** (6. Reiter der Navigation) mit sechs Bereichen: Personal, Abteilungen, Manager, Schulung, Autopilot, Berichte. Per Touch bedienbar, Hoch- und Querformat, auch in der 2D-Ansicht.
- **12 Personalgruppen**, aggregiert und ohne Einzelpersonen: Liftpersonal, Seilbahntechniker, Pistenraupenfahrer, Schneemeister, Wartungspersonal, Gastronomie, Hotel, Skilehrer, Verwaltung, Marketing, Rettung, Baupersonal.
  - Je Gruppe: Grundbesetzung, Zusatzpersonal, Lohn, Qualifikation, Stärke und Wirkung.
  - Jede Karte zeigt die Prognose für «+1 Person».
  - Die Grundbesetzung ist schon in den bisherigen Kosten enthalten. Bestehende Spielstände zahlen nichts mehr.
- **8 Abteilungen** und **9 Manager** (8 Abteilungsleitungen + Geschäftsführer).
  - Jeder Manager hat Einstellungskosten, Lohn, drei Erfahrungsstufen über Seminare, Freischaltbedingungen, Wirkungen und Befugnisse.
  - Alle Wirkungen laufen über 17 gedeckelte Wirkungskanäle in `EconomyModifiers`. Sie werden summiert, nie multipliziert.
- **Weiterbildungen:** 8 Programme × 3 Stufen (technisch, Sicherheit, Effizienz, Service) und Manager-Seminare.
  - Höchstens 2 laufen gleichzeitig.
  - Sie laufen offline weiter, nur über Zeitstempel.
- **Wartung:**
  - Zustand mit drei Plänen; die Werkstatt hilft nur mit technischem Leiter.
  - Untergrenze 0,90 für Standard und Intensiv, also keine Ausfälle durch Abwesenheit.
  - Exakte Exponentialformel, online und offline gleich.
- **Alpine Autopilot:** regelbasiert, ohne externe KI.
  - Aktiv nur mit Geschäftsführer; offline nur mit eigener Erlaubnis.
  - Vier Strategien: Wachstum, Nettogewinn, Zufriedenheit, Ausgewogen.
  - Neun Erlaubnisse; alle Investitionen sind standardmässig aus.
  - Reserve, Mindestguthaben, Anteil und Höchstbetrag pro Investition, Tageslimit.
  - Manuelle Preise und Wartungspläne haben 24 Std. Vorrang.
  - Chronologisch und deterministisch, auch offline.
  - Details: `docs/AUTOPILOT.md`.
- **CEO-Bericht** im Offline-Bericht:
  - Betriebsergebnis getrennt von den Investitionen, Veränderung des Guthabens.
  - Vorher/Nachher von Gästen, Ruf, Zufriedenheit, Personal und Managern.
  - Entscheidungen mit Begründung, abgeschlossene Weiterbildungen.
  - Protokoll der letzten 40 Entscheidungen im Spiel.
- **Sichtbares Personal in 3D:** Liftpersonal, Techniker, Service, Skilehrer, Bau- und Rettungspersonal an ihren Anlagen. Zwei InstancedMeshes; die Anzahl ist je Qualitätsstufe begrenzt.
- Punkt am Reiter «Betrieb», solange der Autopilot aktiv ist.
- Tests:
  - Unit: `management.test.ts`, `autopilot.test.ts`, `migration-040.test.ts` (echte 0.4.0-Spielstände aus der Live-Version), `autopilot-perf.test.ts`, `longterm-autopilot.test.ts`.
  - E2E: `phase05.spec.ts`.
- Dokumente: `docs/STAFF_MANAGEMENT.md`, `docs/AUTOPILOT.md`.

### Geändert
- **Spielstand-Version 5:**
  - Migration 4 → 5 legt den Management-Block mit neutralen Standardwerten an.
  - Ein Spielstand ohne Management rechnet bitgleich wie 0.4.0 (Vergleich aller Offline-Szenarien).
- **Offline-Bericht:** bei Autopilot-Investitionen heisst die Netto-Zeile «Betriebsergebnis».
- `npm test`: Die Dateien mit den Zeittests (`offline.test.ts`, `autopilot-perf.test.ts`) laufen nach den übrigen Tests in einem eigenen Durchlauf, eine Datei nach der anderen. Testcode und Grenzwerte (500 ms) sind unverändert.
- Simulation: Der unveränderliche Teil des Managements (Modifikatoren, Wartungsbonus) wird nur noch einmal je Abschnitt zwischen zwei Ereignissen berechnet statt jede simulierte Sekunde zweimal. Ergebnisse byte-identisch; Offline-Berechnung mit Autopilot rund 15 % schneller.
- `npm run bench:offline` misst zusätzlich fünf Autopilot-Szenarien und hat eine eigene Zeitgrenze für die Messläufe.
- Strategien nach der Langzeitsimulation korrigiert: Regel für ungenutztes Kapital (bis 20-fache Amortisationsdauer), «Nettogewinn» mit 120 Std. Amortisation, «Zufriedenheit» mit höchstens 5 Prozentpunkten Rückgang pro Schritt (Details in `docs/AUTOPILOT.md`).
- Angeheftete Reiterleisten in den Menüs haben einen deckenden Hintergrund.
- Desktop: Die Kachel «Netto / Std» ist breiter, damit Millionenbeträge nicht gekürzt werden.
- Optionen zeigen «Phase 05» statt «Phase 03».

### Behoben
- Doppelter Punkt nach Zeitangaben («24 Std..») im Offline-Bericht und im Autopilot-Menü.
- iPhone: Zahlen in den Budget-Kacheln brachen Buchstabe für Buchstabe um.
- Desktop-Seitenpanel: Auswahlknöpfe «100'000» waren mit manchen Schriften abgeschnitten.
- iPhone: Gescrollter Inhalt schien durch die angeheftete Reiterleiste.
- Desktop: «+CHF 1.76 Mio.» wurde in der Kopfzeile gekürzt (bestand seit 0.4.0 im Vollausbau).

## [0.4.0-alpha] – veröffentlicht am 2026-12-11 (Phase 04.1)
- PR #5 gemergt (`f3716656`), Deploy-Lauf 48780872279 erfolgreich; live `version.json` = `0.4.0-alpha-202c3749e7`. Die Live-Dateien sind byte-identisch mit dem getesteten Build.
- Sicherung des vorherigen Live-Stands 0.3.0 als Archiv; byte-identisch mit einem Neubau von `ae83f5e`. Ein Git-Tag war in der Umgebung nicht möglich (Tag-API gesperrt).
- Live-Prüfung:
  - Chromium: 123 bestanden, 6 übersprungen, 0 fehlgeschlagen.
  - WebKit/Firefox: 118 bestanden, 11 übersprungen, 0 fehlgeschlagen.
  - Details: `docs/TEST_REPORT.md`, Abschnitt «Phase 04.1».
- **Bekannte Einschränkung:**
  - Wer direkt von 0.3.0 aktualisiert, sieht einen noch ungelesenen Offline-Bericht unter Umständen nicht, weil beim Update noch der alte Code läuft.
  - Einnahmen gehen dabei nicht verloren und werden nicht doppelt gutgeschrieben: Die Gutschrift hängt am gespeicherten `lastTickAt`.

## [0.4.0-alpha] – 2026-12-11 – Phase 04: Infrastruktur, Bauen & Resort-Ausbau
Entwickelt in Phase 04, veröffentlicht in Phase 04.1 (siehe oben).

### Hinzugefügt
- **Bausystem mit Bauprojekten:**
  - Anlagen und Fahrzeuge werden bei Auftrag bezahlt und dann gebaut bzw. geliefert (3 Min. bis 5,8 Std. je nach Anlage und Stufe).
  - 2 Bautrupps, ein dritter ab Werkstatt Stufe 2; bis zu 8 Aufträge in der Warteschlange.
  - Bauen läuft auch bei geschlossenem Spiel weiter, nur über Zeitstempel.
  - Eine offline fertiggestellte Anlage verdient erst ab ihrem Fertigstellungszeitpunkt (auch jenseits der 24-Std.-Grenze, siehe `docs/ECONOMY.md`). Keine Doppelbelastung, kein doppelter Abschluss.
- **Bauplatz-Zustände:** Gesperrt, Verfügbar, Geplant, Im Bau, Fertiggestellt, In Betrieb, Vollständig ausgebaut.
  - Antippen eines Bauplatzes zeigt Kosten, Nutzen, Bauzeit und offene Bedingungen.
  - Sichtbares Wachstum in 3D und 2D: abgesteckter Platz → Baustelle mit Kran, Material und Fortschritt → fertige Anlage.
- **Neue Lifte:**
  - 4er-Sesselbahn Lärchenhang
  - 6er-Sesselbahn Arvenhorn-Express
  - Gondelbahn Gletscherhorn
  - Jeweils mit Stationen, Stützen, Seil, bewegten Sesseln bzw. Kabinen, Kapazität, Betriebs- und Energiekosten, Ausbaustufen und Prognose.
  - Ein Lift befördert erst, wenn an seiner Bergstation eine offene Piste beginnt.
- **Neue Pisten:** blaue Piste Lärchenhang, rote Piste Arvenhorn, schwarze Piste Gletscherhorn. Kurvige Linienführung, Pistenfarbe nach Schweizer Norm.
- **11 Gebäude mit Stufen und begrenzten Einnahmen:**
  - Gastronomie: Restaurant Talstation, Berghütte Schwarzgrat, Panorama-Restaurant
  - Unterkunft: Gästehaus Arvenblick, Hotel Edelweiss
  - Service: Skiverleih, Skischule, Souvenirladen
  - Technik: Werkstatt, Fahrzeughalle, Parkhaus
  - Jedes Gebäude hat eine Kapazität; jeder Gast nutzt es höchstens einmal.
- **Fuhrpark:** Pistenraupe kompakt, Windenraupe, Motorschlitten, Servicefahrzeug, dazu Fahrzeughalle (Stellplätze) und Werkstatt (Technikkosten, 3. Bautrupp). Pistenpräparation hängt von Fahrzeugleistung und Pistenbedarf ab.
- **16 Meilensteine** mit Fortschrittsanzeige (Reiter «Ziele»).
- **Menü «Bauen»** mit vier Reitern:
  - Bauplätze (Filter nach Gruppe)
  - Projekte (Fortschritt, Restzeit, zuletzt fertiggestellt)
  - Fuhrpark
  - Ziele
- «Ausbau» enthält weiterhin die sofort wirksamen Verbesserungen.
- Navigation: Skigebiet · Bauen · Ausbau · Finanzen · Optionen.
- Offline-Bericht listet fertiggestellte Anlagen, erreichte Meilensteine und laufende Projekte.
- Fertigstellungs-Hinweis im Spiel.
- `npm run bench:offline` misst die Offline-Berechnung (Median, Streuung).

### Geändert
- **Spielstand-Version 4:** neue Stufen, Bauprojekte, Meilensteine.
  - Migration 3 → 4.
  - Echte Spielstände aus der Live-Version 0.3.0-alpha (lokal und Export) liegen als Testdaten vor.
  - Bereits erfüllte Meilensteine werden beim Migrieren still eingetragen.
- **Liftnutzung nach Gästegruppen:**
  - Anfänger und ein Teil der Familien bleiben am Schlepplift im Tal, die übrigen Gäste fahren die Bergbahnen.
  - Ein Ausbau des Schlepplifts zieht keine Gäste mehr von der Sesselbahn ab.
- **Balancing:** Vollausbau dauert bei regelmässigem Spielen jetzt 13–17 Tage statt 5–7 Tage (Simulation über 30 Tage, `docs/BALANCING.md`).
- **Rendering:**
  - Statische Modelle werden in eingefärbte Sammel-Meshes zusammengeführt.
  - Draw Calls im voll ausgebauten 0.4-Gebiet: 932 → 369 (Hoch) bzw. 531 → 238 (Niedrig).
- **2D-Ansicht im Hochformat:** seitlich verschiebbar; die ganze Karte bleibt erreichbar.

### Behoben
- **Offline-Berechnung zu langsam:** 24 Std. dauerten im Unit-Test 551–641 ms, der Grenzwert ist 500 ms; GitHub-CI war deshalb rot. Jetzt im Median ≈ 215 ms. Die Ergebnisse sind bitgleich zur vorherigen Rechnung. Details in `docs/TEST_REPORT.md`.
- **Flackern bei dynamischer Auflösung:** Ein Auflösungsschritt leerte die Zeichenfläche bis zum nächsten Bild. Auf langsamen Geräten flackerte das kurz; Screenshots zeigten nur den Himmel.
- **Update vom Startbildschirm aus:** Ein noch nicht gelesener Offline-Bericht ging beim Neuladen verloren. Er wird jetzt in der neuen Version angezeigt. Das betrifft künftige Updates ab 0.4.0; beim Update von 0.3.0 greift noch der alte Code.
- **Update-Hinweis auf dem Startbildschirm** war in 0.3.0 vom Titelbild verdeckt (Befund aus der Live-Prüfung 03.1).
- **Antippen der Talstation** traf den unsichtbaren Auswahlkörper eines freien Bauplatzes; freie Plätze haben jetzt flache Auswahlflächen.
- **Hotel-Bauplatz** lag in der 2D-Ansicht auf iPhone und iPad ausserhalb des sichtbaren Bereichs.

## [0.3.0-alpha] – veröffentlicht am 2026-12-11 (Phase 03.1)
- Merge von PR #4 (`ae83f5e`), Deploy-Lauf 48730189306 erfolgreich; live `version.json` = `0.3.0-alpha-0e583e2f5b`.
- Live-Prüfung und Update-Pfad 0.2.1 → 0.3.0: siehe `docs/TEST_REPORT.md`, Abschnitt «Phase 03.1».

## [0.3.0-alpha] – 2026-12-10 – Phase 02.2 & 03: Resort-Wirtschaft & Gästesimulation
Entwickelt in Phase 03, veröffentlicht in Phase 03.1 (siehe oben).

### Hinzugefügt
- **Gästesimulation 2.0:** fünf Gästegruppen – Anfänger, Familien, Fortgeschrittene, Erfahrene, Touristen.
  - Jede Gruppe hat eigene Anlagen-Vorlieben, Preisempfindlichkeit, Schnee- und Wartezeit-Empfindlichkeit, Anreise mit dem Auto und Kiosk-Ausgaben.
  - Die Simulation rechnet aggregiert und ohne Doppelzählung.
  - Die 3D-Skifahrer folgen der Gruppenmischung.
- **Gästefluss:** Nachfrage → Abschreckung durch Wartezeit → Parkplatz (nur Autogäste) → Liftkapazität → beförderte Gäste. Der Engpass wird jeweils benannt (Nachfrage, Lift, Parkplatz).
- **Ticketpreis einstellbar** von 70 % bis 150 % des Richtpreises.
  - Wirkt über Preiselastizität je Gruppe, Zufriedenheit und Ruf.
  - Vor dem Übernehmen zeigt eine Prognose Gäste, Einnahmen und Gewinn.
  - Extreme Preise bringen kein unbegrenztes Einkommen. Der Standardpreis funktioniert ohne Pflege.
- **Einnahmen** aus Tageskarten, Kiosk und Parkgebühren, jeweils erst mit der Anlage.
- **Kosten** nach Personal, Energie, Unterhalt, Beschneiung, Pistenpflege, Marketing und Waren, jeweils mit festem und gästeabhängigem Anteil.
- **Investitionsanalyse auf jeder Ausbaukarte:**
  - beförderte Gäste, Mehreinnahmen, Zusatzkosten, Gewinn und Amortisation
  - Begründung in Alltagssprache
  - Hinweis «Lohnt sich nach: …» bei Ausbauten, die erst nach anderen wirken
  - Engpass-Box oben, Abzeichen «Empfohlen», «Hilft beim Engpass» und «Lohnt sich später»
- **Finanzen & Statistik** mit fünf Reitern:
  - Übersicht (Bilanz nach Kategorien, Zusammenhänge, Engpass, Ausbaustufe)
  - Verlauf (24 Std. in 15-Min.-Schritten und 14 Tage)
  - Gäste (Gästefluss, Gruppen)
  - Preis
  - Anlagen (Investitionen und Amortisation)
- Diagramme als leichtes SVG, per Touch ablesbar.
- Verlauf ist begrenzt (96 + 14 Einträge) und wird online wie offline gleich aufgezeichnet.
- Progressionsstufen (Dorflift bis Komplettausbau) und vorbereitete Schnittstelle `EconomyModifiers` für spätere Manager und Personal.
- Baumenü und Finanzen lassen sich auf Smartphones aufklappen. Im Hochformat belegen sie zunächst höchstens die halbe Bildschirmhöhe.
- Dokumentation: `docs/ECONOMY.md` (Modell) und `docs/BALANCING.md` (Langzeitsimulation).

### Geändert
- Spielstand-Version 3: Ticketpreis und Verlauf. Migration 2 → 3 und Laden echter 0.2.1-alpha-Spielstände (lokal und Export) sind getestet.
- Spätspiel-Kosten ab Ausbaustufe 4 (×2,2 je Stufe). Vollausbau dauert jetzt bei regelmässigem Spielen 5–7 Tage statt rund 5 Stunden.
- Auslastung bedeutet jetzt «beförderte Gäste ÷ nutzbare Kapazität».
- Kennzahlen umbenannt: «Tageskarte», «Schneequalität (Ø)», «Parkplatz (Autogäste)».
- Optik (iPhone-Befunde):
  - Gipfel breiter, runder und flacher
  - Pisten mit kräftigerem Pistenmuster und farbigem Rand
  - Hochformat-Kamera näher an der Anlage, damit Gebäude und Lifte grösser wirken

### Behoben
- Widersprüchliche Erklärung beim Schlepplift-Ausbau (iPhone-Befund 588 → 756 P/h, Gewinn −132 CHF/h). Die Karte nennt jetzt den echten Engpass, die Nachfrage: «Kein zusätzlicher Gast: Langfristig möchten nur … Gäste/Std kommen, die Lifte schaffen schon … Die Nachfrage ist der Engpass …».
- Abgeschnittener Einleitungstext im Baumenü auf Smartphones.
- Auslastung konnte über 100 % liegen, wenn der Parkplatz die Kapazität begrenzte.

## [0.2.1-alpha] – 2026-12-10 – Phase 02.1: Patch nach Live-Prüfung

### Behoben
- **WebKit/Safari: Seite lud beim ersten Besuch gelegentlich von selbst neu.** Die Live-Prüfung hat das in 2 von 12 bzw. 2 von 16 Erstbesuchen nachgewiesen. Ursache: WebKit meldet den Zustand `installed` des allerersten Service Workers manchmal erst, wenn dieser die Seite schon steuert. Die Erstinstallation galt dadurch als «Update», und der Update-Neustart wurde ausgelöst. Jetzt gilt eine Installation nur als Update, wenn die Seite beim Auffinden des neuen Workers bereits gesteuert war, und die Seite lädt nur neu, wenn der Spieler auf «Aktualisieren» getippt hat.

### Tests
- `tests/e2e/live.spec.ts`: Prüfung der veröffentlichten Version (Ressourcen, Manifest, kein Neuladen beim Erstbesuch, Offline-Start bei komplett gekapptem Netz). Aufruf: `LIVE_URL=… npx playwright test`.
- `scripts/serve-dist.mjs`: Test-Hook `DELAY_MS` für langsame Netze.

## [0.2.0-alpha] – 2026-12-10 – Phase 02.1: Alpha-Veröffentlichung
Erste öffentliche Test-Alpha auf GitHub Pages: https://jurian2023-eng.github.io/alpine-empire/

### Geändert
- Kamerafahrten laufen nach Echtzeit (max. 0.5 s pro Bild) und enden auch auf sehr langsamen Geräten rasch.
- Versionsbezeichnung `0.2.0-alpha`.

### Behoben
- GitHub-CI war seit Phase 01 rot. Ursache: zwei parallele Browser teilten sich auf dem Runner die Software-Grafik (SwiftShader), Seiten reagierten zeitweise nicht mehr. Die CI läuft jetzt mit einem Worker, Wiederholungen mit Trace und Upload der Testergebnisse bei Fehlern.
- Tests: Tab-Koordination in der 2D-Ansicht, längere Wartezeiten beim Szenen-Neuaufbau, Diagnose-Screenshots ohne Abbruch.

### Dokumentation
- Neu: `docs/RELEASE_PROCESS.md` (Veröffentlichung, Updates, Spielstand-Erhalt).

## [0.2.0] – 2026-12-10 – Phase 02: Alpine World & Living Resort

### Hinzugefügt
- **4er-Sesselbahn Schwarzgrat** (neue Anlage): Tal- und Bergstation, automatisch gesetzte Stützen, Seil, animierte Sessel, sichtbare Gäste mit Ein- und Ausstieg; eigene Kapazität (1'100 P./Std + 380 je Stufe), Kaufpreis CHF 9'500, Betriebskosten, Freischaltung ab Schlepplift Stufe 3, 5 Stufen.
- **Blaue Piste Schwarzgrat** (leicht, Schweizer Norm): freischaltbar mit der Sesselbahn, mehr Nachfrage, höherer Ticketpreis, Zufriedenheit; 3 Stufen. Übungspiste grün markiert.
- **Gelände 2.0:** benannte Gipfel mit Graten, Talboden, ferne Ketten, Fels per Shader (keine pixeligen Steilhänge), Horizontring, Wald mit Dichteverteilung und Baumgrenze, Felsblöcke nur an steilen Hängen; Bauplätze und künftige Erschliessungsgebiete im Layout.
- **Taldorf Arvenalp:** Chalets, Kirche, Garage, Zufahrtsstrasse, Fusswege, Parkplatz mit Lichtmasten, Ticketkasse, Kiosk, Wegweiser, Strassenlampen; Dekoration erzeugt kein Einkommen.
- **Tag-Nacht-Zyklus** (24 Min.): Sonnenaufgang, Tag, goldene Stunde, Dämmerung, Nacht mit beleuchteten Fenstern, Stationen, Lampen, Flutlicht, Sternen und Pistenraupen-Scheinwerfern. Option «Immer Tag». Rein optisch.
- **Kamera:** Verschieben, Pinch-Zoom, begrenzte Drehung, Grenzen, weiche Kamerafahrten, 4 Ansichten (Gesamtgebiet, Talstation & Dorf, Schlepplift & Piste, Sesselbahn).
- **Anlagen antippen:** Info-Fenster mit Name, Typ, Stufe, Kapazität, Betriebskosten, Nutzen, Ausbaukosten, Verbesserung und Kaufknopf (Schutz gegen versehentlichen Kauf), Verknüpfung mit dem Ausbau-Menü und umgekehrt («In der Welt zeigen»).
- **Offline-Start / PWA:** Service Worker mit versioniertem Precache, Update-Hinweis «Neue Version verfügbar» (erst speichern, dann wechseln), Aufräumen alter Caches, Manifest mit `id`, maskierbarem Icon und Apple-Touch-Icon.
- **Robustheit:** WebGL-2-Erkennung (sonst 2D), Boot-Watchdog mit Hinweis statt leerem Bildschirm, Fehlerprotokoll und Diagnosebereich, Behandlung von vollem Speicher, `storage.persist()`.
- Dynamische Auflösung bei niedriger Bildrate; Draw-Call-Reduktion durch Zusammenführen statischer Geometrie.
- 2D-Ansicht: Sesselbahn, blaue Piste, antippbare Anlagen, im Hochformat vollständig sichtbar.
- Kompaktes HUD auf Smartphones (2 statt 3 Zeilen).
- Tests: `phase02.spec.ts`, Unit-Tests für Anlagen, Migration und Robustheit; optionale WebKit-/Firefox-Projekte.
- Werkzeuge: `scripts/capture-screenshots.mjs`, Testhook für Service-Worker-Updates in `serve-dist.mjs`.

### Geändert
- Spielstand-Version 2 (Migration 1 → 2, Phase-01-Spielstände laden weiter).
- Schlepplift-Darstellung auf neue Seilbahn-Architektur umgestellt.

### Behoben
- Bügel und Gäste waren nach einem Lift-Upgrade kurzzeitig versetzt (Gäste hängen jetzt fest am Bügel).
- «Weisse Pyramiden» und pixelige Fels-Schachbrettmuster an Steilhängen.
- Smooth-Maximum im Gelände erzeugte runde Buckel im Talboden.
- Smartphone-HUD: Umlaut-Punkte in den Kennzahl-Kacheln wurden abgeschnitten; kurze Beschriftungen statt «…».
- Info-Fenster im Hochformat: Uhr und Ansichtswahl scheinen nicht mehr durch; Verbesserung nennt die Kennzahl.
- Mehrere Tabs: Ein zweiter Tab, der noch auf dem Startbildschirm steht, wurde gelegentlich selbst pausiert (Wettlauf beim Speichern). Er folgt jetzt dem aktiven Tab und übernimmt den Spielstand erst mit «Weiterspielen» bzw. «Neues Spiel».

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
