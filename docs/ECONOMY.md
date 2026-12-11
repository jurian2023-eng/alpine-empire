# Wirtschaft und Gästesimulation (ab 0.3.0-alpha, Phase 03)

Alle Regeln liegen rein in `src/game/` (kein DOM, kein Rendering). Die Werte stehen in `src/game/config/` (`balance.ts`, `guests.ts`, `upgrades.ts`, `progression.ts`). Dieselbe Funktion `computeEconomy()` treibt das Live-Spiel, den Offline-Fortschritt, die Prognosen und die Erklärtexte. Dadurch können Text und Rechnung sich nicht widersprechen.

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
