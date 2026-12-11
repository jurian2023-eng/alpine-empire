# Jahreszeiten (Phase 06)

Stand 0.6.0-alpha. Die Jahreszeiten sind **Spielregel** (Nachfrage, Betrieb, Schnee) und **Darstellung** (Landschaft, Wetter). Beides ist streng getrennt: Die Regeln stehen in `src/game/world.ts` und `src/game/config/world.ts`, die Darstellung in `src/render/season.ts` (3D) und `src/ui/world/FallbackView.tsx` (2D).

## 1. Saisons im Spieljahr

| Monate | Saison | Skiinteresse | Sommerinteresse | Betrieb |
|---|---|---|---|---|
| Dez | Winter | 1,00 | 0 | Skibetrieb, Weihnachtsmarkt |
| Jan | Winter | 1,00 | 0 | Hauptsaison, Skirennen |
| Feb | Winter | 1,05 | 0 | Spitzenmonat |
| Mär | Winter | 0,95 | 0 | Frühjahrsskifahren |
| Apr | Frühling | 0,70 | 0,20 | Saisonende oben, Talpisten apern aus |
| Mai | Frühling | 0,20 | 0,60 | Zwischensaison |
| Jun–Sep | Sommer | 0 | 0,90–1,05 | Sommerbetrieb (Wandern, Bike, Rodeln, Aussicht) |
| Okt | Herbst | 0,12 | 0,60 | Herbstwandern, Lärchen gelb |
| Nov | Herbst | 0,55 | 0,12 | Beschneiung startet, erster Schnee |

Die Werte werden zwischen den Monatsmitten linear interpoliert (`interestAt`). So gibt es keine Sprünge am Monatsersten.

**Nebensaison ohne Bankrott:** Auch ohne Sommerangebote fallen nur die Kosten der stillstehenden Anlagen gedämpft an (45 % Stillstandskosten, Beschneiung 35 %). Gemessen sinkt ein Gebiet ohne Sommerinvestition in der Nebensaison auf höchstens etwa −650 CHF/Std, bei Millionenbeständen. Es wird nie zahlungsunfähig (Unit-Test «every strategy stays solvent»). Sommerangebote sind lohnend, aber keine Pflicht.

## 2. Darstellung in 3D

Die Darstellung ändert ausschliesslich Farben über Shader. Es gibt keine zusätzliche Geometrie, keine zusätzlichen Texturen und keine zusätzlichen Draw Calls.

- **Schneegrenze:** Aus der simulierten Schneehöhe der drei Zonen und deren Geländehöhe (Talstation Schlepplift, Bergstation Sessellift, Bergstation Gondel) wird eine Schneegrenze berechnet (`snowLineFor`). Unterhalb wird jede schneeweisse Fläche umgefärbt. Die Grenze bewegt sich weich (kein Springen bei Tageswechsel). Ohne jede Schneedecke liegt sie 25 m über dem Gipfel, damit die höchsten Horizontgipfel ihre Kappen behalten.
- Ein Shader-Haken (`seasonize`) hängt sich an die vorhandenen Materialien:
  - Gelände (`terrain`): Schneefarben werden zu Wiese (zwei Grüntöne, Rauschen) und im Herbst zu Gold. Der blaue Gletscher und die Felsen bleiben.
  - Gebäude-Statik (`object`): schneeweisse Dachflächen werden zu dunklem Dach. Putz und Holz bleiben, erkannt am warmen Farbton.
  - Schneekappen (`snow`), Fichtenspitzen (`tree`) sowie Pisten und Ziehwege (`ground`) werden je nach Art umgefärbt.
- **Wetter:** Schneefall oder Regen (schnelle, bläuliche Striche) in einem Volumen direkt vor der Kamera, damit er aus jeder Entfernung sichtbar ist. Nebel-Dichte nach Wetterart. Grauer Himmel und gedämpfte Sonne bei Nebel, Regen und Sturm.
- Schneekanonen sprühen nur, wenn die Simulation die Beschneiung tatsächlich laufen lässt. Pistenfahrzeuge bleiben bei geschlossenen Pisten in der Garage. Sichtbare Skifahrer gibt es nur für Wintergäste.

**Einstellung «Jahreszeiten darstellen»** (Optionen): Ist sie aus, bleibt die Landschaft immer winterlich (`WINTER_LOOK`). Das ist rein optisch, Wetter, Saison und Einnahmen laufen unverändert weiter (Unit-Test: `worldLook` verändert den Zustand nicht; die Einstellung liegt nur in `alpine-empire.settings`, nicht im Spielstand).

## 3. Darstellung in 2D (Fallback ohne WebGL)

- Hang, Tal, Gipfel und Pisten wechseln zwischen Schnee, Wiese und Herbst (`seasonColors`). Dächer werden im Sommer dunkel.
- Die zehn neuen Anlagen erscheinen auf der 2D-Karte und lassen sich antippen.
- Der Wetter-Chip mit Panel ist in 2D genauso vorhanden.

## 4. Bedienoberfläche

- **Wetter-Chip** (Weltansicht): Datum, Wettersymbol, Bergtemperatur. Antippen öffnet das Panel. Auf dem Handy rutscht der Chip in eine eigene Zeile.
- **Panel «Wetter und Saison»** (aufklappbar, schliessbar, scrollt auf kleinen Bildschirmen, bleibt unter den Kennzahlen):
  - heute: Temperatur je Zone, Wind, Lawinengefahr;
  - Schnee je Zone mit Zustand (befahrbar, teilweise, zu wenig, schneefrei) sowie Pisten- und Liftverfügbarkeit;
  - Prognose: 3 Tage, mit Wetterstation bis 9;
  - Jahreslauf: 12 Monate in Saisonfarben mit Markierung «heute»;
  - Veranstaltungen: planen mit Begründung, warum etwas gerade nicht geht.
- **Statuszeile:** saisonabhängig (Sommerbetrieb, schneefreie Pisten, Wind- und Lawinensperren).
- **Bauen:** neue Gruppen «Sommer» und «Sicherheit».

## 5. Leistung

Es gibt keine neuen Draw Calls für die Saisons, nur einen zusätzlichen Shader-Block pro Material. Die gemessenen Draw Calls, Dreiecke und Bundle-Grössen stehen in `docs/TEST_REPORT.md`.
