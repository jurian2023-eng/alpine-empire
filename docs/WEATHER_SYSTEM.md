# Wettersystem, Schnee 2.0 & Sicherheit (Phase 06)

Stand 0.6.0-alpha. Alle Regeln liegen rein in `src/game/world.ts`, alle Zahlen in `src/game/config/world.ts`. Das Rendering liest nur das Ergebnis (`worldLook()`), es verändert nichts.

## 1. Kalender

| Grösse | Wert | Quelle |
|---|---|---|
| Spieljahr | 42 Tage Echtzeit (Auftrag: 28–56) | `YEAR_SECONDS` |
| Spieltage pro Jahr | 360 (12 × 30) | `DAYS_PER_YEAR` |
| Ein Spieltag | 10 080 simulierte Sekunden = 2 h 48 min | `DAY_SECONDS` |
| Tag 0 | 1. Dezember, Jahr 1 | `MONTHS` |
| Kalenderstart | erster ruhiger Tag ab 16. Dezember (Skinachfrage-Faktor ≥ 0,97, sonst 16. Dezember) | `CALENDAR_START`, `calendarStartDay()` |

- Der Kalender ist ein reiner Zeitstempel-Versatz: `world.epoch` ist die simulierte Zeit des 1. Dezembers. Der Spieltag ist `floor((simTime − epoch) / DAY_SECONDS)`. Online und offline ergeben deshalb denselben Tag.
- Das Verhältnis Echtzeit : Einnahmen : Bauzeit ist unverändert: eine simulierte Sekunde ist weiterhin eine echte Sekunde, Bauzeiten sind unverändert.
- **Kalenderstart:** Neue Spiele und Spielstände bis 0.5.0 beginnen am ersten ruhigen Tag ab dem 16. Dezember. Grund: Am 1. Dezember steigt die Skisaison erst an (Nachfrage ≈ 0,78 der Hauptsaison). Ein Spielstand aus 0.5.0 (dauernder Winter) wäre sonst mit einem Nachfrageeinbruch gestartet, und das erste Engpass-Lernziel (Schlepplift) hätte vom Zufallswetter abgehangen. Gemessen: Vorher war der Schlepplift bei 13 von 300 neuen Spielen der Engpass, danach bei mindestens 36 von 40 (Unit-Test `season-look.test.ts`).

## 2. Wetter

**Deterministisch:** `weatherOn(seed, day)` ist eine reine Funktion. Jeder Spielstand hat einen eigenen `seed` (aus dem Erstellungsdatum). Dasselbe Spiel hat online, offline, nach dem Neuladen und auf jedem Gerät dasselbe Wetter. Es gibt keinen Zufall zur Laufzeit und keine externe Wetter-API.

Bausteine pro Tag:
- Temperatur: Jahresgang (kältester Tag 45 = Mitte Januar, Mittel 4 °C, Amplitude 10 °C) plus korrelierte Abweichung ±4,5 °C (Länge 5 Tage). Zonen: Tal 0, Berg −4, Gipfel −8 °C.
- Druck-Rauschen (Länge 3,5 Tage) → Niederschlag ab Schwelle 0,56, maximal 32 mm. Im Sommer gibt es zusätzliche Gewitterneigung.
- Schnee fällt bis 0,5 °C Zonentemperatur, darüber Regen.
- Wind 4–96 km/h, Sturm ab 55 km/h.

**10 Wetterarten** (`WEATHER_KINDS`):

| Wetter | Ski-Nachfrage | Sommer-Nachfrage | Stimmung | Innenbereiche | Lifte |
|---|---|---|---|---|---|
| Sonnenschein | 1,08 | 1,12 | +0,02 | – | 1 |
| Leicht bewölkt | 1,03 | 1,04 | +0,01 | – | 1 |
| Stark bewölkt | 0,97 | 0,92 | 0 | 0,05 | 1 |
| Leichter Schneefall | 0,98 | 0,60 | +0,01 | 0,05 | 1 |
| Starker Schneefall | 0,86 | 0,40 | −0,01 | 0,12 | 0,95 |
| Nebel | 0,88 | 0,80 | −0,02 | 0,08 | 1 |
| Wind | 0,93 | 0,90 | −0,01 | 0,05 | 1 |
| Schneesturm | 0,60 | 0,30 | −0,03 | 0,25 | 0,75 |
| Regen | 0,72 | 0,62 | −0,03 | 0,20 | 1 |
| Gewitter | 0,70 | 0,55 | −0,03 | 0,22 | 0,85 |

**Prognose:** `forecast()` zeigt das tatsächlich geplante Wetter, also genau das, was eintreten wird. Ohne Wetterstation reicht sie 3 Tage weit, mit jeder Stufe der Wetterstation 2 Tage mehr (maximal 9). Es wird nichts erfunden, und am Tag selbst ändert sich nichts.

## 3. Wirtschaftliche Wirkung (gedeckelt, ohne Doppelzählung)

Pro Spieltag entstehen einmal die `Conditions` (`conditionsFor()`). `computeEconomy()` liest sie pro simulierter Sekunde nur noch als fertige Zahlen. Es wird nichts doppelt angewendet:
- Skinachfrage = Saisoninteresse (`SKI_INTEREST`, monatlich interpoliert) × Wetterfaktor × Sicherheitsentlastung. Die Schneequalität wirkt wie bisher getrennt über die Schneehöhe.
- Sommernachfrage = `SUMMER_INTEREST` × Wetterfaktor.
- Lifte: Windverlust je Lift nach `LIFT_WIND` (Schlepplift 0,3 … Gondel 1,0) zwischen 45 und 85 km/h, gemindert durch Windschutz und Wetterstation (Untergrenze 25 % der Empfindlichkeit). Dazu der Sturmfaktor der Wetterart.
- **Automatische Sicherheitssperren:** Lawinengefahr (Stufe 1–5 aus Neuschnee, Wind und Erwärmung) schliesst bei Stufe 4 die Gipfelpisten und bei Stufe 5 zusätzlich die Hälfte der Bergpisten. Das geschieht automatisch, der Spieler muss nicht reagieren.
- Nie unspielbar: Auch am schlechtesten Tag bleiben die Tal-Lifte (Wind 0,3) und die Talpisten offen. Die Grundkosten laufen gedämpft weiter (Stillstandskosten 45 %, Beschneiung im Stillstand 35 %).
- Kälte: Energiekosten +1,2 % je °C unter −5 °C (Tal), höchstens +18 %.

## 4. Schnee 2.0

Es gibt drei Zonen: **Tal** (Anfänger, Blau), **Berg** (Lärchen-Blau, Rot) und **Gipfel** (Schwarz). Für jede Zone wird pro Schritt die lineare Gleichung dD/dt = a − b·D **exakt** gelöst. Das Ergebnis hängt deshalb nicht von der Schrittweite ab, online und offline sind gleich.

| Prozess | Regel |
|---|---|
| Neuschnee | 1 mm = 1 cm frisch (Lawinengefahr, Pulver-Bonus +0,08 ab 10 cm in 2 Tagen); 45 % bleiben in der gesetzten Schneedecke |
| Schmelze | 2,4 cm je °C über 0 und Tag, Regen +0,35 cm je mm |
| Setzung | Relaxationszeit 30 Spieltage |
| Beschneiung | nur Nov–März, nur bis −1 °C Zonentemperatur (voll ab −4 °C), Zielhöhe 25 + 9 cm je Stufe, Rate 0,08 je Stufe |
| Präparierung | wie bisher über die Präparierungsstufe und die Fahrzeuge |
| Pistenöffnung | ab 10 cm teilweise, ab 25 cm voll |
| Effektive Schneehöhe | 0,30 · Tal + 0,45 · Berg + 0,25 · Gipfel (für die Schneequalität der Wirtschaft) |

Gemessenes Klima (30 Jahre Referenz, mittlere Ausbaustufe): wirksame Schneehöhe Dez 56, Jan 64, Feb 69, Mär 65 cm; Talsperren an 16 % der Tage im Dezember und 14 % im März.

## 5. Sicherheits- und Wetterinfrastruktur

Jede Anlage wirkt auf eine berechnete Grösse (`SAFETY`):

| Anlage | Stufen | Wirkung je Stufe | Rechenwert |
|---|---|---|---|
| Wetterstation | 3 | +2 Prognosetage; −8 % Windempfindlichkeit; +5 % Beschneiungseffizienz | Liftanteil, Prognose, Kunstschnee |
| Speichersee | 3 | +30 % Beschneiungseffizienz | Kunstschnee pro Tag |
| Hochleistungs-Beschneiung | 3 | +8 cm Zielhöhe; läuft 1 °C wärmer | Schneehöhe in Grenzwochen |
| Windschutz Bergbahnen | 3 | −18 % Windempfindlichkeit aller Lifte (Untergrenze 25 %) | Liftkapazität an Windtagen |
| Lawinenverbauung | 2 | Stufe 4: +60 % Gipfel offen; Stufe 5: +25 % Berg / +35 % Gipfel | offene Pisten |
| Rettungsstation | 3 | Stufe 5: +10 % Berg offen; −5 % Nachfrageverlust an Schlechtwettertagen; +0,008 Stimmung | Nachfrage, Zufriedenheit |

Die Wirkung ist in `world.test.ts` je Anlage nachgewiesen (geschlossene Pisten, Liftanteil an Sturmtagen, Kunstschnee).

## 6. Offline

Die Offline-Berechnung läuft chronologisch über Tagesgrenzen. Jeder Abschnitt verwendet die `Conditions` seines Tages, der Schnee wird exakt fortgeschrieben, und Veranstaltungen beginnen und enden am richtigen Tag. Die Obergrenze von 24 h bleibt bestehen. Der CEO-/Offline-Bericht zeigt einen Abschnitt «Wetter & Saison»: Zeitraum, Wetterarten in Tagen, begonnene Jahreszeiten, Schneehöhe von–bis, Sicherheitssperrtage und abgeschlossene Veranstaltungen.

## 7. Darstellung

`worldLook(state)` liefert Saison, Monat, Wetterart, Schnee je Zone, Niederschlag (Schnee/Regen) und Intensität, Nebel, Wind, Herbstfarbe und ob die Schneekanonen laufen. Das 3D-Rendering und die 2D-Ansicht lesen nur diesen Wert. Details stehen in `docs/SEASONS.md`.
