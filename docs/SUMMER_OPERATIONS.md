# Sommerbetrieb & Veranstaltungen (Phase 06)

Stand 0.6.0-alpha. Werte aus `src/game/config/upgrades.ts`, `config/resort.ts` und `config/world.ts` (`SUMMER`, `SUMMER_PROFILES`, `EVENTS`).

## 1. Grundsatz

- **Keine erfundenen Zusatzgäste:** Im Sommer kommen dieselben fünf Gästegruppen mit anderen Tätigkeiten. Wer an einem Tag Ski fährt, wandert nicht gleichzeitig. Im Frühling und Herbst teilen sich die Gruppen anteilig. Niemand wird doppelt gezählt.
- Sommergäste fahren nur einmal hinauf, mit halb so vielen Liftfahrten wie ein Skifahrer (`SUMMER.liftRides = 0,5`), und zahlen ein Bergbahnticket zu 65 % des Skipasses (`ticketShare`).
- Nur verbundene Lifte zählen. Ein neuer Lift ohne seine Piste steht still und zieht auch im Sommer niemanden an. Dieser Fehler wurde in Phase 06 gefunden und behoben.
- Der Schlepplift läuft im Sommer nicht (`SUMMER_LIFTS`). Sessellift, Lärchen-, Express-Lift und Gondel laufen.
- **Kein Zwang:** Ohne Sommerangebote fällt in der Nebensaison nur ein gedämpfter Stillstandsbetrieb an. Es droht kein Bankrott (siehe `docs/SEASONS.md`).

## 2. Die fünf Sommerangebote

| Angebot | Kosten Stufe 1 | Wachstum | Stufen | Voraussetzung | Unterhalt je Stufe (CHF/Std) | Kapazität / Preis | Wichtig für |
|---|---|---|---|---|---|---|---|
| Wanderwege | 25'000 | ×2,0 | 5 | Sessellift | 60 | Talkapazität 380 + 320 je Stufe | Wanderer, Spaziergänger |
| Mountainbike-Strecken | 220'000 | ×2,2 | 5 | Sessellift, Wanderwege | 480 | – (Liftfahrten) | Mountainbiker |
| Bike-Verleih & Werkstatt | 60'000 | ×1,9 | 4 | Bike-Strecken | 200 | 90 Gäste/Std, CHF 45 | Mountainbiker, Familien |
| Aussichtsplattform Gletscherblick | 1'800'000 | ×2,1 | 3 | Gondel | 2'800 | 400 Gäste/Std, CHF 18 (Gipfel) | Ausflügler |
| Sommerrodelbahn | 650'000 | ×2,0 | 4 | Sessellift, Restaurant | 1'300 | 260 + 160 je Stufe, CHF 9 | Familien |

Jedes Angebot hat:
- Kosten und Bauzeit (Bauplatz, Baustelle, wächst mit der Stufe);
- Freischaltung über Voraussetzungen;
- eine Kapazität;
- laufende Kosten, die nur in der Saison voll anfallen;
- eine saisonale Nachfrage (`SUMMER_INTEREST` × Wetter);
- Einnahmen;
- ein sichtbares 3D- und 2D-Modell (`src/render/buildings.ts`), das mit der Stufe wächst (mehr Wegweiser, Bikes, Kurven, Fernrohre, ein Dach);
- Ausbaustufen.

**Nachfrage:** Die Anziehung einer Gruppe ist Basis + Lifte + Angebote (`levelScale(Stufe)`) + ganzjährige Gebäude (z. B. Panorama-Restaurant). Die Marktgrösse je Gruppe (`market` × `SUMMER.marketScale = 4`) ist so kalibriert, dass ein voll ausgebautes Ganzjahresgebiet übers Jahr etwa 0,90 des dauernden 0.5.0-Winters verdient (gemessen):

| Ausbau | Jahresmittel im Verhältnis zu 0.5.0 |
|---|---|
| Vollausbau mit Sommerangeboten | 0,90 |
| Vollausbau ohne Sommerangebote | 0,67 |
| Inhalt von 0.5.0 | 0,64 |
| mittleres Gebiet | 0,82 |
| mittleres Gebiet ohne Sommer | 0,62 |

Die Sommerangebote sind damit die wichtigste Ganzjahresinvestition. Ohne sie bleibt rund ein Drittel des Jahres ohne Einnahmen.

## 3. Veranstaltungen (5 Arten)

| Veranstaltung | Monate | Kosten | Vorbereitung / Dauer | Voraussetzung | Wirkung |
|---|---|---|---|---|---|
| Skirennen am Arvenhorn | Jan–Mär | 45'000 | 2 / 2 Tage | Rote Piste | Nachfrage, Startgelder, Ruf |
| Weihnachtsmarkt im Dorf | Dez | 18'000 | 1 / 3 Tage | Restaurant | Familien, Gastronomie |
| Mountainbike-Rennen | Jul–Sep | 40'000 | 2 / 2 Tage | Bike-Strecken Stufe 2 | Mountainbiker, Ruf |
| Bergsommer-Fest | Jun–Aug | 30'000 | 2 / 3 Tage | Berghütte | Sommergäste |
| Wandertage mit Bergführern | Jun–Okt | 12'000 | 1 / 3 Tage | Wanderwege | Wanderer |

- Höchstens 2 gleichzeitig; Abstand zwischen zwei gleichen Anlässen 30–60 Spieltage (`cooldownDays`).
- **Freiwillig:** Ein verpasster Anlass kostet nichts. Es gibt keine Pflicht, keine Strafe und keine Tagesaufgaben.
- Geplant wird im Panel «Wetter und Saison». Ist ein Anlass gesperrt, steht der Grund auf dem Knopf (Jahreszeit, fehlende Anlagen, bereits geplant, zwei laufen schon, kürzlich durchgeführt, zu wenig Guthaben).
- Der Geschäftsführer plant Anlässe **nur** mit der Befugnis «Veranstaltungen» (Standard aus, auch bei alten Spielständen). Dabei achtet er auf Reserve und Tageslimit.
- Der Offline-Bericht listet abgeschlossene Anlässe mit Einnahmen und Rufgewinn.

## 4. Autopilot 2.0

Es gibt drei neue Befugnisse: **Sommerangebote**, **Sicherheit** und **Veranstaltungen**. Alle drei sind standardmässig aus. Bestehende Befugnisse werden nicht stillschweigend erweitert (Unit- und E2E-Test mit dem echten 0.5.0-Spielstand).

Die fünfte Strategie **«Vollständiger Gebietsausbau»** baut alle freigegebenen Stufen aus und respektiert dabei Befugnisse und Reserve. Gemessen erreicht sie alle 194 Stufen innerhalb von 8 Offline-Tagen (Unit-Test `autopilot-phase06.test.ts`). Details stehen in `docs/AUTOPILOT.md`.
