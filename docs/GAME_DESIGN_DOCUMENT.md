# ALPINE EMPIRE – Game Design Document

**Untertitel:** Idle Ski Resort Manager · **Genre:** Idle Tycoon / Aufbau / Wirtschaftssimulation
**Sprache:** Deutsch (de-CH) · **Währung:** CHF · **Modus:** Singleplayer · **Stand:** Phase 04 (v0.4.0-alpha)

> Legende: ✅ implementiert · 🔜 geplant (spätere Phase)

## 1. Vision

Der Spieler übernimmt das kleine fiktive Skigebiet **Arvenalp** in den Schweizer Alpen und baut es schrittweise zu einem Wintersport-Imperium aus. Im Unterschied zu reinen Clicker-Spielen steht eine lebendige, sichtbare 3D-Welt im Zentrum: Gäste reisen an, stehen am Lift an, fahren Ski, Pistenraupen präparieren, Schneekanonen arbeiten. Der Spieler trifft Investitionsentscheidungen – die Betriebsabläufe laufen automatisch, auch während das Spiel geschlossen ist.

Grundsätze: keine Werbung, keine Echtgeldkäufe, keine erzwungenen Dauerklicks, keine Online-Pflicht nach dem Laden, keine kostenpflichtigen APIs.

## 2. Kern-Spielkreislauf (✅ Phase 01)

1. Gäste reisen automatisch an (Nachfrage hängt von Reputation, Marketing und Schnee ab).
2. Gäste kaufen Skipässe (und konsumieren am Kiosk).
3. Der Schlepplift transportiert Gäste – seine Förderleistung ist die erste Kapazitätsgrenze.
4. Gäste fahren auf der Anfängerpiste.
5. Das Gebiet erwirtschaftet Einnahmen.
6. Betriebskosten (Personal, Energie, Wartung, Marketing, Warenaufwand) werden laufend abgezogen.
7. Der Spieler investiert Gewinne in Ausbauten.
8. Neue Ausbauten werden durch Voraussetzungen freigeschaltet.
9. Kapazität, Attraktivität und Einnahmen steigen.
10. Der Kreislauf läuft automatisch weiter – online und offline.

## 3. Wirtschaftsmodell (✅ Phase 03)

Alle Raten gelten pro **realer Stunde**. Formeln: `src/game/economy.ts`; Konstanten: `src/game/config/balance.ts` und `config/guests.ts`. Die vollständige, nachvollziehbare Beschreibung steht in **`docs/ECONOMY.md`**.

Kurzfassung des Gästeflusses:

1. **Nachfrage** je Gästegruppe (Anfänger, Familien, Fortgeschrittene, Erfahrene, Touristen). Sie hängt ab von Ruf, Marketing, Schnee, Angebot (Sesselbahn, blaue Piste) und Ticketpreis (Elastizität je Gruppe).
2. **Wartezeit**: Lange Schlangen schrecken Gäste ab und senken die Zufriedenheit.
3. **Parkplatz**: Er begrenzt nur Autogäste.
4. **Liftkapazität** (Schlepplift + Sesselbahn).
5. **Beförderte Gäste** = was alle Stufen durchlässt. Die grösste Verluststelle ist der **Engpass**.

Weitere Grundregeln:
- **Einnahmen**: Tageskarte, Kiosk und Parkgebühr, jede erst mit ihrer Anlage.
- **Kosten**: Personal, Energie, Unterhalt, Beschneiung, Pistenpflege, Marketing und Waren, jeweils mit festem und gästeabhängigem Anteil.
- **Zufriedenheit** je Gruppe wird nach Gästen gewichtet. Der Ruf nähert sich ihr an (τ = 10 Min.).
- **Ticketpreis** ist einstellbar von 70–150 % des Richtpreises.

**Spannungsfelder, die Entscheidungen erzeugen**

- Marketing erhöht die Nachfrage, ohne Kapazität entsteht aber Stau → Zufriedenheit und Reputation sinken.
- Die Ticketkasse erhöht den Preis, senkt aber leicht die Zufriedenheit.
- Schneekanonen kosten viel Energie, sichern aber Pistenqualität in schneearmen Phasen.
- Der Engpass wechselt im Spielverlauf zwischen Lift, Parkplatz und Nachfrage.

## 4. Ausbauten und Anlagen (✅ Phase 01 + 02, erweitert in Phase 04)

| Ausbau | Wirkung pro Stufe | Max | Freischaltung | Sichtbar in der Welt |
|---|---|---|---|---|
| Schlepplift ausbauen | +40 % Förderleistung, schnelleres Seil | 10 | – | mehr Bügel, höhere Seilgeschwindigkeit |
| Pistenpräparation | +5 Pp. Zufriedenheit | 8 | – | Pistenraupe(n), deutlicheres Pistenmuster |
| Schneekanonen | +9 cm Ziel-Schneehöhe | 8 | Pistenpräparation 1 | Kanonen am Pistenrand mit Schneestrahl |
| Ticketkasse | +CHF 4 Ticketpreis | 10 | – | grösseres Kassenhaus, Drehkreuze, Glasdach |
| Kiosk an der Talstation | +CHF 6 Umsatz pro Gast, +1.5 Pp. Zufriedenheit | 10 | Schlepplift 2 | Kiosk, Sonnenschirme, Terrasse |
| Marketing | +22 % Nachfrage | 10 | Schlepplift 1 | Fahnen, Plakatwand |
| Parkplatz erweitern | +45 % Parkplatzkapazität | 10 | Marketing 1 | grösserer Parkplatz, mehr Autos |
| **4er-Sesselbahn Schwarzgrat** (Phase 02, Neubau) | Stufe 1: +1'100 P./Std, je weitere Stufe +380; +12 % Nachfrage (Attraktivität), +3 Pp. Zufriedenheit; Unterhalt CHF 210/Std je Stufe | 5 | Schlepplift 3 | Bauplatz → Stationen, Stützen, Seil, Sessel, Gäste; schnellere Fahrt je Stufe |
| **Blaue Piste Schwarzgrat** (Phase 02, Neubau, leicht) | +13 % Nachfrage, +CHF 3 Ticketpreis, +3.5 Pp. Zufriedenheit; Unterhalt CHF 140/Std je Stufe | 3 | Sesselbahn 1 | Pflöcke/Bauplatz → präparierte Piste mit blauen Markierungen, Flutlicht, Kanonen |

Kosten wachsen geometrisch (Faktor 1.55–1.7 pro Stufe; Sesselbahn 2.15, blaue Piste 2.6). Neubauten («Bauen» statt «Ausbauen») kosten CHF 9'500 bzw. 8'000. Jede Karte zeigt **vorher → nachher**, die Änderung der Betriebskosten und den **langfristigen Gewinn pro Stunde** (nach Einpendeln der Reputation). Badges markieren den aktuellen **Engpass** und den **besten Ertrag**.

### Phase 04 – Bauen und Resort-Ausbau (✅)
- **Zwei Menüs:** «Ausbau» enthält die 7 sofort wirksamen Verbesserungen. «Bauen» enthält alle Anlagen und Fahrzeuge als **Bauprojekte**.
- **Ablauf:**
  1. Bauplatz antippen oder Karte wählen: Kosten, Nutzen und Prognose, Bauzeit, offene Bedingungen.
  2. «Bauen» bzw. «Bestellen»: Der Preis wird sofort bezahlt, das Projekt startet oder wartet auf einen Bautrupp.
  3. In der Welt erscheint eine Baustelle mit Kran, Material und Fortschritt.
  4. Bei Fertigstellung kommt ein Hinweis, die Anlage geht in Betrieb und verdient ab diesem Moment.
- **Zustände eines Bauplatzes:** Gesperrt · Verfügbar · Geplant · Im Bau · Fertiggestellt · In Betrieb · Vollständig ausgebaut.
- **Bautrupps:** 2, ein dritter ab Werkstatt Stufe 2. Höchstens 8 Aufträge.
- **Anlagen:**
  - 4 Lifte: Sesselbahn Schwarzgrat, Sesselbahn Lärchenhang, 6er-Sesselbahn Arvenhorn-Express, Gondelbahn Gletscherhorn
  - 4 Pisten: blau Schwarzgrat, blau Lärchenhang, rot Arvenhorn, schwarz Gletscherhorn
  - 11 Gebäude
  - 4 Fahrzeugtypen
  - Kosten, Bauzeiten und Voraussetzungen stehen in `docs/BALANCING.md`.
- **Gebäude:** Gastronomie (Tal, Berg, Gipfel), Unterkunft (Gästehaus, Hotel), Service (Verleih, Skischule, Laden), Technik (Werkstatt, Fahrzeughalle, Parkhaus). Jedes Gebäude hat eine Kapazität; die Einnahmen sind begrenzt.
- **Fuhrpark:** Pistenraupen und Windenraupe decken den Präparationsbedarf der Pisten. Motorschlitten verbessern den Pistendienst, das Servicefahrzeug senkt Technikkosten. Die Fahrzeughalle bietet Stellplätze.
- **Ziele:** 16 Meilensteine, von 1'000 Gästen bis 10 Millionen Gäste, mit Fortschrittsbalken. Sie geben keine Geldbelohnung.

## 5. Spieltempo (Balancing-Ziele, automatisiert geprüft)

Gemessen mit simulierten Spielern, die die Empfehlung des Spiels kaufen (`tests/unit/balance.test.ts`, `tests/unit/longterm.test.ts`). Details in **`docs/BALANCING.md`**.

- 1. Ausbau sofort möglich; 2. Ausbau nach ≈ 1 Min.; 10 Ausbauten nach ≈ 22 Min.
- Sesselbahn nach ≈ 1 Std., blaue Piste nach ≈ 1 Std. 10 Min.
- Ab Stufe 4 kostet jede weitere Stufe zusätzlich ×2,2 (Spätspiel). Der Vollausbau (156 Stufen, Phase 04) dauert:
  - aktiv: 12 Tage 17 Std.
  - alle 8 Std. online: 13 Tage 16 Std.
  - einmal täglich: 17 Tage
  - einmal pro Woche: nicht innerhalb 30 Tagen (96 von 156 Stufen)
- Wichtige Etappen (aktiv): Sesselbahn ≈ 1 Std., Lärchenhang ≈ 2½ Std., Arvenhorn-Express ≈ 1 Tag, Hotel ≈ 2½ Tage, Gondelbahn ≈ 5½ Tage.
- Das Gebiet arbeitet nie mit Verlust, auch ohne einen einzigen Kauf.
- Grenze: Nach dem Vollausbau gibt es keine Verwendung für das Geld (Phase 05/07).

## 6. Offline-Fortschritt (✅)

- Beim Start wird die Zeit seit dem letzten simulierten Zeitpunkt (`lastTickAt`) mit derselben Simulation nachgerechnet (Schrittweite adaptiv, max. 20 000 Schritte).
- Limit: **24 Stunden** (konfigurierbar), Effizienz 100 % – keine Strafe für Abwesenheit.
- Zusammenfassung: vergangene Zeit, Besucher, Bruttoeinnahmen, Betriebskosten, Nettogewinn; ab Phase 04 auch fertiggestellte Anlagen, erreichte Meilensteine und laufende Projekte.
- Bauprojekte laufen über die ganze Abwesenheit, Einkommen nur für 24 Std. Eine Anlage verdient ab ihrer Fertigstellung.
- Schutz: ungültige/zukünftige Zeitstempel → kein Fortschritt; Uhr zurückgestellt → kein Fortschritt, keine Strafe; nach Gutschrift wird sofort gespeichert → kein Doppel-Gutschreiben beim Neuladen; zweiter Tab wird pausiert.
- Ein im Hintergrund pausierter Tab (> 5 Min.) erhält beim Zurückkehren ebenfalls einen Bericht.

## 7. Spielstände (✅)

Automatisches Speichern alle 10 s, nach jedem Kauf, beim Verlassen/Verstecken der Seite. Versioniertes Format mit Prüfsumme, Backup des letzten gültigen Stands, Migrationen, Export/Import als JSON-Datei, Zurücksetzen nur mit Bestätigung. Lokal auf dem Gerät (kein Cloud-Sync in V1).

## 8. Benutzeroberfläche (✅ Phase 01 + 02)

- Spielwelt füllt den Bildschirm; UI als schwebende Ebenen.
- HUD: Kontostand, Netto/Std, Besucher/Std, Kapazität/Std (mit Auslastung), Schneehöhe (mit Trend), Reputation.
- Navigation (Phase 04): Skigebiet · Bauen (Bauplätze, Projekte, Fuhrpark, Ziele) · Ausbau · Finanzen (Übersicht, Verlauf, Gäste, Preis, Anlagen) · Optionen. (🔜 Personal und Forschung folgen mit ihren Systemen – keine leeren Platzhalter.)
- Statuszeile erklärt den aktuellen Engpass.
- Startbildschirm, 3-stufige Einführung, Tutorial-Hinweis bis zum ersten Kauf.
- Vollständig per Touch bedienbar; kein Hover nötig. Hoch- und Querformat.
- Phase 02: Anlagen in der Welt (und in der 2D-Ansicht) antippen → Info-Fenster mit Kennzahlen und Kauf/Ausbau; Ansichtswahl (4 Kamerapositionen); Uhr mit Umschalter «Immer Tag»; Hinweis «Neue Version verfügbar»; Diagnosebereich in den Optionen.

## 9. Visuelle Identität (✅ Phase 02 «Alpine World»)

Stilisiertes Low-Poly-3D, prozedural erzeugt: Berglandschaft mit Fels/Schnee-Färbung, Fichtenwälder, Chalet-Talstation mit warm beleuchteten Fenstern, Schlepplift mit Masten, Seil und umlaufenden Bügeln, Bergstation mit Hütte, Pistenmarkierungen, Gäste mit farbigen Jacken, Pistenraupe, Schneekanonen mit Partikeln, Schneefall, Fahnen, Parkplatz mit Autos, Hintergrund-Gipfelkranz und Himmel. Phase 02: glaubwürdiges Schweizer Bergpanorama (Gletscherhorn, Arvenhorn, Schwarzgrat) mit Graten und Felswänden, Taldorf Arvenalp mit Kirche und Chalets, Zufahrtsstrasse, 4er-Sesselbahn, blaue Piste, Tag-Nacht-Zyklus (rein optisch, Einnahmen laufen weiter). UI-Farben: dunkles Alpenblau, Eisblau, Schneeweiss, dezentes Gold. Eigenes SVG-Icon-Set und Wappen-Logo.

## 10. Personal, Management und Autopilot (✅ Phase 05)

- **Grundgedanke:** Das Skigebiet läuft von selbst weiter. Es gibt keine täglichen Pflichtaufgaben und keine Strafen für Abwesenheit.
- **Personal:** 12 Gruppen (zum Beispiel Liftpersonal, Pistenpatrouille, Köche, Skilehrer) in 8 Abteilungen. Die Grundbesetzung ist immer da und bereits in den Betriebskosten enthalten. Zusatzpersonal kostet Lohn und bringt einen sichtbaren, abnehmenden Nutzen.
- **Manager:** 8 Abteilungsleitungen und ein CEO, je 3 Stufen. Jeder Manager verbessert seine Abteilung und darf bestimmte Entscheidungen übernehmen.
- **Weiterbildungen** verbessern Qualifikation und Leistung und laufen auch offline weiter.
- **Alpine Autopilot:** Der CEO führt das Skigebiet nach einer Strategie (Wachstum, Nettogewinn, Zufriedenheit, Ausgewogen). Er handelt nur über freigeschaltete Manager und erlaubte Bereiche. Das Budget ist begrenzt durch Reserve, Mindestbestand und Ausgabenlimits.
- **CEO-Bericht:** Nach einer Abwesenheit fasst er Einnahmen, Betriebskosten, Investitionen, neues Personal und die Gründe jeder Entscheidung zusammen.
- **Details:** `docs/STAFF_MANAGEMENT.md` und `docs/AUTOPILOT.md`.

## 11. Lebendige Welt: Wetter, Jahreszeiten und Ganzjahresbetrieb (✅ Phase 06, nicht veröffentlicht)

- **Grundgedanke:** Das Gebiet lebt im Jahreslauf. Das Wetter ist planbar (eine Prognose trifft immer ein), wirkt spürbar, aber gedeckelt, und verlangt keine Reaktion. Es gibt keine Pflichtaufgaben, keine Strafen und keine externe Wetter-API.
- **Kalender:** Ein Spieljahr dauert 42 Tage Echtzeit. Winter von Dezember bis März, Frühling April–Mai, Sommer Juni–September, Herbst Oktober–November.
- **Wetter:** 10 Arten (Sonne, leicht/stark bewölkt, leichter/starker Schneefall, Nebel, Wind, Schneesturm, Regen, Gewitter). Es wirkt auf Nachfrage, Liftbetrieb je Lifttyp, Pisten, Stimmung und Innenbereiche. Bei Sturm und Lawinengefahr gibt es automatische Sicherheitssperren, aber nie für das ganze Gebiet.
- **Schnee 2.0:** Tal, Berg und Gipfel haben eigene Schneehöhen. Neuschnee, Setzung, Schmelze, Regen und Beschneiung je nach Temperatur.
- **Sommer:** Wanderwege, Mountainbike-Strecken, Bike-Verleih, Aussichtsplattform, Sommerrodelbahn. Es kommen dieselben Gäste mit anderen Tätigkeiten. Ohne Sommerangebote droht kein Bankrott.
- **Sicherheit:** Wetterstation (längere Prognose), Speichersee, Hochleistungs-Beschneiung, Windschutz, Lawinenverbauung, Rettungsstation.
- **Veranstaltungen:** Skirennen, Weihnachtsmarkt, Bike-Rennen, Bergsommer-Fest, Wandertage. Sie sind freiwillig; der Autopilot plant sie nur mit Erlaubnis.
- **Autopilot 2.0:** Neue Erlaubnisse für Sommer, Sicherheit und Veranstaltungen (standardmässig aus) und die Strategie «Vollständiger Gebietsausbau».
- **Darstellung:** Jahreszeiten, Schneefall, Regen, Nebel und Sturm in 3D und 2D. Ein kompaktes Panel «Wetter und Saison» zeigt Prognose und Jahreslauf. Die Jahreszeiten-Optik ist abschaltbar.
- **Details:** `docs/WEATHER_SYSTEM.md`, `docs/SEASONS.md`, `docs/SUMMER_OPERATIONS.md`.

## 12. Langfristige Systeme (🔜)

Umgesetzt in Phase 04: weitere Sessellifte und Gondel, rote und schwarze Piste, Fahrzeuge, Gebäude, Meilensteine. Phase 05: Personal, Manager, Autopilot (Abschnitt 10). Phase 06: Wetter, Saisonalität, Sommerbetrieb, Veranstaltungen (Abschnitt 11).

Offen: Pendelbahn, Verbindungsbahnen, Freeride, Snowpark, Nachtpisten, Wellness, spielrelevante Tageszeit (optional), Forschung, Errungenschaften mit Belohnungen, weitere Berge und Regionen, Zusammenschluss von Gebieten (Konzept: `docs/EXPANSION_ARCHITECTURE.md`). Siehe `docs/ROADMAP.md`.
