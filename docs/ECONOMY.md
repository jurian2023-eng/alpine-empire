# Wirtschaft und Gästesimulation (ab 0.3.0-alpha; Phase 04 ergänzt in Abschnitt 9)

Alle Regeln liegen rein in `src/game/` (kein DOM, kein Rendering). Die Werte stehen in `src/game/config/` (`balance.ts`, `guests.ts`, `upgrades.ts`, `resort.ts`, `milestones.ts`, `progression.ts`). Dieselbe Funktion `computeEconomy()` treibt das Live-Spiel, den Offline-Fortschritt, die Prognosen und die Erklärtexte. Dadurch können Text und Rechnung sich nicht widersprechen.

## 1. Gästefluss – jeder Gast wird genau einmal gezählt

```
Markt (600 Gäste/Std Basis)
  × Ruf × Marketing-Reichweite × Schnee × Attraktivität des Angebots × Preiswirkung   (je Gästegruppe)
  = mögliche Nachfrage
  − Gäste, die wegen der erwarteten Wartezeit fernbleiben
  = Nachfrage
  − Autogäste ohne Parkplatz (Bus-/Bahngäste brauchen keinen)
  = Anreisende
  − was die Lifte nicht befördern können
  = beförderte Gäste  →  das sind die zahlenden Gäste („Besucher“)
```

- **Transportkapazität**: Summe der Lifte (Schlepplift + Sesselbahn).
- **Pistenkapazität**: komfortable Gästezahl der Pisten. Sie begrenzt *nicht* die Gästezahl, volle Pisten senken aber die Zufriedenheit.
- **Kapazität gesamt**: min(Lifte, Parkplatz + Gäste ohne Auto) bei der heutigen Gästemischung.
- **Wirtschaftliche Auslastung**: beförderte Gäste / Kapazität gesamt (0–100 %).
- **Wartezeit**: steigt mit der Liftlast (Anreisende / Förderleistung). Sie schreckt Gäste ab (Rückkopplung, gedämpfter Fixpunkt) und senkt die Zufriedenheit.
- **Engpass**: die Stufe, die die meisten Gäste verliert (Lift inklusive der Gäste, die wegen der Warteschlangen wegbleiben, oder Parkplatz). Verluste unter 2 % zählen nicht – dann ist die **Nachfrage** der Engpass.

Die sichtbaren 3D-Skifahrer stellen diese Zahlen nur dar (skaliert, Können und Anreiseart nach Gästegruppen). Sie werden nie gezählt.

## 2. Gästegruppen (`config/guests.ts`)

| Gruppe | Marktanteil | Preiselastizität | Kiosk | Auto | Besonderheit |
|---|---|---|---|---|---|
| Anfänger | 28 % | 1,3 | 0,9× | 70 % | Übungspiste, kurze Wartezeiten |
| Familien | 26 % | 1,5 | 1,4× | 90 % | preisempfindlich, Kiosk, leichte Pisten |
| Fortgeschrittene | 22 % | 1,0 | 1,0× | 70 % | mehr Pisten, Sesselbahn |
| Erfahrene | 10 % | 0,8 | 0,8× | 65 % | bleiben klein, bis es rote/schwarze Pisten gibt (spätere Phase) |
| Touristen | 14 % | 0,5 | 1,6× | 30 % | Ruf und Marketing, Komfort, Preis zweitrangig |

Jede Gruppe hat eine eigene Zufriedenheit. Die Gesamtzufriedenheit ist das Mittel, gewichtet mit den beförderten Gästen. Sie bestimmt den Zielwert des Rufs.

## 3. Ticketpreis

- **Richtpreis** = 30 + 4 × Ticketkasse + 3 × blaue Piste (CHF).
- Der Spieler wählt 70–150 % des Richtpreises in 5-%-Schritten. Standard ist 100 %, und das funktioniert ohne jede Verwaltung.
- Nachfragewirkung je Gruppe: f^−e. Über dem Richtpreis fällt die Nachfrage zusätzlich steiler (Knick). Darunter wirken Rabatte nur gedämpft (Faktor 0,55).
- Über 100 % sinkt die Zufriedenheit (× Preisempfindlichkeit der Gruppe), darunter steigt sie leicht. Über den Ruf wirkt sich das langfristig auf die Nachfrage aus.
- Extreme Preise bringen nie unbegrenzt Einnahmen. Der Bestwert liegt je nach Lage zwischen etwa 95 und 105 %. Sind die Lifte der Engpass, darf der Preis etwas höher sein.
- Vor dem Übernehmen zeigt `forecastPrice()` die langfristige Wirkung: Gäste, Zufriedenheit, Wartezeit und Gewinn.

## 4. Einnahmen und Kosten

| Einnahmen | Wann |
|---|---|
| Skipässe | jeder beförderte Gast × Ticketpreis |
| Kiosk | ab Kiosk-Stufe 1: 6 CHF × Stufe × Gruppenfaktor × (0,83 + 0,35 × Zufriedenheit) |
| Parkgebühren | ab Parkplatz-Stufe 1: (2 + 0,25 × Stufe) CHF je Autogast |

| Kosten | fix | variabel (wächst mit den Gästen) |
|---|---|---|
| Personal | 600 + 45 je Ausbaustufe | 0,50 CHF je Gast |
| Strom Lifte | 180 + Liftstufen | 0,25 CHF je Gast |
| Wartung & Unterhalt | 250 + Anlagen | – |
| Beschneiung | 160 je Stufe | – |
| Pistenpräparation | 45 je Stufe | – |
| Marketing | 150 je Stufe | – |
| Warenaufwand Kiosk | – | 30 % des Kioskumsatzes |

## 5. Investitionsanalyse (`analysis.ts`)

`forecastUpgrade()` vergleicht die **langfristige** Wirtschaft vor und nach dem Ausbau. „Langfristig“ heisst: der Ruf hat sich eingependelt, und der Schnee liegt im Mittel. Daraus ergeben sich:

- Preis, Kontostand, fehlender Betrag
- Kapazitätsgewinn, Mehreinnahmen, Zusatzkosten, Gewinnveränderung
- Amortisation = Preis / Gewinnzuwachs (oder „nicht absehbar“)
- der aktuelle Engpass
- eine Begründung, wenn der Ausbau nicht lohnt:

| Begründung | Bedeutung |
|---|---|
| `demand_limited` | Mehr Kapazität, aber es kommen nicht mehr Gäste. |
| `lift_limited` | Mehr Nachfrage, aber die Lifte sind voll. |
| `parking_limited` | Mehr Nachfrage, aber der Parkplatz ist voll. |
| `costs_exceed` | Die Wirkung ist kleiner als die Zusatzkosten. |

- `findEnabler()` sucht den Ausbau, nach dem sich dieser Ausbau lohnt („Lohnt sich nach: Marketing“).

Der Befund aus dem iPhone-Test ist als Unit- und Browser-Test abgesichert: Schlepplift 588 → 756 P/Std bei Nachfrage-Engpass. Das ergibt −117 CHF/Std, Begründung „Nachfrage“, und „Lohnt sich nach: Marketing“.

## 6. Historie

`state.history` speichert begrenzte Daten: 96 Messpunkte zu 15 Minuten (24 Std) und 14 Tagesabschlüsse mit Einnahmen und Kosten je Kategorie. Aufgezeichnet wird in `stepMutable()`, also online und offline mit demselben Code und an der Simulationszeit ausgerichtet. Es gibt keine Doppelzählung. Ein erneutes Laden zum selben Zeitpunkt ändert nichts. Die Grösse bleibt unter 40 KB.

## 7. Progression

`config/progression.ts` definiert Meilensteine:

1. Dorflift
2. Familienskigebiet
3. Regionales Skigebiet
4. Etabliertes Skigebiet
5. Vollausbau
6. Ferienregion (*geplant*, Inhalt folgt in späteren Phasen)

Höhere Ausbaustufen ab Stufe 4 kosten zusätzlich ×2,2 je Stufe (`BALANCE.lateGame`), weil ein ausgebautes Gebiet ein Vielfaches verdient. Es gibt keine Zeitsperren und kein Warten ohne Gegenwert. Ergebnisse der Langzeitsimulation stehen in `docs/BALANCING.md`.

## 8. Vorbereitet für spätere Automatisierung

- `EconomyModifiers` (Nachfrage, Förderleistung, Zufriedenheit, Kosten) ist ein neutraler Parameter von `computeEconomy()`. Hier docken spätere Manager oder Personal an.
- `operations.ts` listet die automatischen Abläufe (Liftbetrieb, Ticketverkauf, Präparation, Beschneiung, Kiosk, Parkplatz, Marketing). Ein Personalsystem existiert bewusst noch nicht.

## 9. Phase 04 – Anlagen, Gebäude, Fuhrpark und Bauprojekte

Alle Werte sind datengetrieben (`config/resort.ts`, `config/upgrades.ts`). Die Formeln stehen in `economy.ts` und `construction.ts`.

### Lifte und Pisten
- Jeder Lift hat eine Grundkapazität und einen Zuwachs je Stufe.
  - Er befördert erst, wenn an seiner Bergstation eine offene Piste beginnt («wartet auf Piste»).
  - Die Kapazität aller angebundenen Lifte ist die Liftkapazität des Gebiets. Jeder Gast wird genau einmal gezählt.
- **Nutzung nach Gästegruppen** (`valleyShare` in `config/guests.ts`):
  - Anfänger (85 %) und ein Teil der Familien (45 %) wollen am Schlepplift im Tal bleiben, die übrigen fahren die Bergbahnen.
  - Was eine Seite nicht befördern kann, wechselt auf die andere; innerhalb einer Seite verteilen sich die Gäste nach Kapazität.
  - Folge: Ein grösserer Schlepplift zieht keine Gäste von der Sesselbahn ab.
- **Pisten:**
  - Rote und schwarze Pisten erhöhen vor allem die Attraktivität für Fortgeschrittene und Erfahrene.
  - Jede Piste bringt Pistenkapazität, Vielfalt (Zufriedenheit) und einen Aufschlag auf den Richtpreis der Tageskarte.
  - Lifte bringen Komfort.

### Gebäude
Jedes Gebäude hat eine **Kapazität** (Gäste/Std.), einen Zuwachs je Stufe und eine Nutzung je Gästegruppe. Jeder Gast nutzt ein Gebäude höchstens einmal pro Besuch; nichts übersteigt die Kapazität. Die Einnahmen sind also immer begrenzt.

- **Gastronomie:** Die Mahlzeiten verteilen sich nach den gefahrenen Liften auf Gipfel (Panorama-Restaurant), Berg (Berghütte) und Tal (Restaurant).
  - Wer oben keinen Platz findet, isst zum Teil weiter unten (80 % bzw. 50 %).
- **Unterkunft:** Übernachtungsgäste wählen zuerst das Hotel, der Rest das Gästehaus. Es zählen nur die Gäste, die übernachten wollen, nicht jeder Skifahrer.
- **Service:** Skiverleih, Skischule und Souvenirladen nach Nutzung je Gruppe.
- **Wirkung auf die Gäste:** Gebäude erhöhen die Zufriedenheit je nach Abdeckung ihrer Nachfrage, ausserdem die Attraktivität für bestimmte Gruppen.
- **Kosten:** Betrieb (fix je Stufe) und Warenaufwand (Anteil am Umsatz).

### Fuhrpark und Technik
- **Pistenpräparation:**
  - Die Leistung der Fahrzeuge muss den Präparationsbedarf der offenen Pisten decken. Mehr Pisten ohne mehr Fahrzeuge senken die Abdeckung und damit die Zufriedenheit.
  - Die Fahrzeughalle erhöht die Stellplätze und die Leistung (+5 % je Stufe).
  - Ohne Windenraupe zählt der Präparationsbedarf der schwarzen Piste doppelt.
- **Motorschlitten:** kleine Zufriedenheit durch den Pistendienst (höchstens +4 %).
- **Werkstatt und Servicefahrzeug:** senken Strom- und Wartungskosten (höchstens −30 %). Ab Werkstatt Stufe 2 gibt es einen dritten Bautrupp.
- **Kosten:** Fahrzeuge erscheinen als eigener Posten «Fuhrpark». Personal bleibt ein eigener Posten, als Andockstelle für Phase 05.

### Bauprojekte
- Ein Auftrag wird **sofort bezahlt**. Die Stufe steigt erst bei Fertigstellung; vorher wirkt die Anlage nicht und kostet keinen Betrieb.
- Gebaut wird von **2 Bautrupps** (3 mit Werkstatt Stufe 2). Weitere Aufträge warten («Geplant»), höchstens 8 insgesamt. Fahrzeuge werden ohne Bautrupp parallel geliefert.
- Die Simulation teilt jeden Zeitschritt an den Fertigstellungszeitpunkten. Eine Anlage verdient also ab der exakten Sekunde ihrer Fertigstellung, online wie offline und unabhängig von der Schrittweite.
- **Offline:** Bautrupps arbeiten über die ganze Abwesenheit. Einkommen gibt es nur für die ersten 24 Std. Eine Anlage, die nach dieser Grenze fertig wird, steht beim Zurückkommen bereit, hat aber noch nichts verdient.
- Prognosen rechnen mit den **geplanten** Stufen: Laufende Projekte zählen als gebaut, damit dieselbe Investition nicht zweimal empfohlen wird.

### Rechenaufwand
`computeEconomy()` läuft in der Simulation einmal pro simulierter Sekunde, bei 24 Std. Abwesenheit also 20'000-mal. Alles, was nur von den Stufen abhängt, wird pro Stufenkombination einmal berechnet (`levelStatics()`): Liftkapazitäten, Parkplatz, Pisten, Fuhrpark, Attraktivität des Netzes, Richtpreis und Fixkosten. Preis, Ruf, Schnee und `EconomyModifiers` bleiben ungecacht. Die Ergebnisse sind bitgleich zur Rechnung ohne Cache (`tests/unit/offline-perf.test.ts`).

## 10. Phase 06 – Wetter, Jahreszeiten und Ganzjahresbetrieb

Ausführlich in `docs/WEATHER_SYSTEM.md`, `docs/SEASONS.md` und `docs/SUMMER_OPERATIONS.md`. Hier nur, wie es in die Wirtschaft eingreift:

- **Tagesbedingungen statt Dauerwinter:** `computeEconomy(state, mods, cond)` erhält die Bedingungen des Spieltags (`conditionsFor`):
  - Ski- und Sommerinteresse der Saison;
  - Wetterfaktor der Nachfrage;
  - laufender Anteil je Lifttyp (Wind);
  - offene Pisten je Zone (Schnee, Lawinengefahr);
  - Stimmung und Anteil der Innenbereiche.
- **Jeder Gast zählt einmal:** Im Sommer kommen dieselben fünf Gästegruppen mit Sommertätigkeiten. Im Frühling und Herbst teilen sie sich nach Saisoninteresse auf Ski und Sommer auf. Skiverleih und Skischule verdienen nur an Skigästen, Restaurants und Hotels das ganze Jahr.
- **Keine Doppelwirkung:** Die Wetterfaktoren sind eigene, gedeckelte Faktoren. Manager-Kanäle (`EconomyModifiers`) werden nicht mit ihnen multipliziert, und die beste Wetterlage hebt die Nachfrage nur um wenige Prozent (Unit-Test «effects are capped»).
- **Nebensaison:** Stillstehende Anlagen kosten 45 % ihrer Fixkosten (`STANDBY_COST_SHARE`), stillstehende Schneekanonen 35 % (`SNOW.idleCostShare`). Ein Gebiet ohne Sommerangebote macht über das Jahr Gewinn und hat höchstens kleine Verluste in der Zwischensaison (Unit-Test «never goes bankrupt»).
- **Prognosen** (Karten, Empfehlung, Autopilot) zeigen das **Jahresmittel** aus vier Saison-Stützpunkten («Ø Jahr»). Die Kopfzeile zeigt den aktuellen Tag.
- **Veranstaltungen:** Die Kosten fallen bei der Planung an. Sie bringen Zusatznachfrage oder Startgelder nur an ihren Spieltagen, als eigene Einnahmenzeile «Veranstaltungen» im Finanzverlauf.
- **Rechenaufwand:** Die Tagesbedingungen werden einmal je Spieltag berechnet. In ruhigen Phasen rechnet die Simulation in Schritten bis 60 s (`BALANCE.quietStep`, siehe `docs/TECHNICAL_ARCHITECTURE.md`).
