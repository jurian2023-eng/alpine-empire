# Alpine Autopilot (Phase 05, erweitert in Phase 06)

Stand 0.6.0-alpha (Phase-06-Ergänzungen im Abschnitt «Autopilot 2.0» am Ende). Regeln: `src/game/autopilot.ts` (rein), Werte: `AUTOPILOT` in `src/game/config/staff.ts`, Texte: `src/game/managementText.ts`, Oberfläche: Menü «Betrieb» › «Autopilot» und «Berichte».

Der Autopilot ist eine **regelbasierte** Geschäftsführung, keine externe KI. Er nutzt dieselben Langzeitprognosen wie die Ausbau-Empfehlung (`steadyFor`, `estimateAt` in `analysis.ts`). Es gibt keine zweite Wirtschaft: jede Entscheidung führt dieselben reinen Aktionen aus wie ein Fingertipp des Spielers (`purchaseUpgrade`, `hireStaff`, `startTraining`).

## Wann handelt er?

- **Nur mit Geschäftsführer (CEO)** und eingeschaltetem Autopiloten. Standard für jedes Spiel, auch migrierte: **aus**.
- **Offline nur mit eigener Erlaubnis** («Auch während der Abwesenheit»). Ohne sie ruht er offline, der Grundbetrieb läuft wie bisher.
- **Investitionen** prüft er alle 30 / 20 / 15 Min. (CEO-Stufe 1 / 2 / 3), höchstens **eine** pro Entscheidung. **Betrieb** (Preis, Wartungsplan) prüft er alle 6 Std.
- Feste Zeitpunkte (`nextSlot`): keine Verschiebung durch Rundung. Verpasste Zeitpunkte (Autopilot war aus, Abwesenheit über 24 Std.) werden **nicht nachgeholt**.
- **Nur in Abteilungen mit Leitung.** Neue Lifte, Pisten und Gebäude brauchen zusätzlich den Bauleiter. Preise brauchen den Marketingleiter oder den Finanzmanager, der Wartungsplan den technischen Leiter.

## Erlaubnisse

| Erlaubnis | Standard | erlaubt |
|---|---|---|
| Bestehendes verbessern | aus | nächste Stufe vorhandener Anlagen und Verbesserungen |
| Personal einstellen | aus | Zusatzpersonal (nie entlassen) |
| Weiterbildungen | aus | Programme und Manager-Seminare |
| Wartung | aus | Wartungsplan wählen |
| Preise | aus | Ticketpreis in 5-%-Schritten |
| Fahrzeuge | aus | Fahrzeuge kaufen |
| Gebäude | aus | neue Gebäude |
| Lifte | aus | neue Lifte (mit Piste, falls nötig) |
| Pisten | aus | neue Pisten |

- **Alle Investitionen sind standardmässig aus.** Der Grundbetrieb (Einnahmen, Kosten, Bauen, Wartungszustand) läuft immer.
- Eine ausgeschaltete Erlaubnis wird **nie** umgangen, weder online noch offline.
- Ein Lift wird nur gekauft, wenn auch seine Piste erlaubt ist: Ein Lift ohne Piste verdient nichts.
- Unit-Test «never uses a permission that is switched off – online or offline».

## Strategien

| Strategie | Ziel | längste Amortisation | Gewichte |
|---|---|---|---|
| Wachstum maximieren | Gäste | 96 Std | +40 CHF je Gast/Std, Bonus für neue Anlagen; Netto darf höchstens 1 % sinken |
| Nettogewinn maximieren | Netto | 120 Std | nur Netto |
| Zufriedenheit maximieren | Zufriedenheit | 120 Std | Zufriedenheit × 1,5 × Brutto; ein Schritt darf höchstens 5 Prozentpunkte Zufriedenheit kosten, nie Verlust |
| Ausgewogen (Standard) | Mischung | 60 Std | Netto + 10 CHF je Gast/Std + 0,3 × Zufriedenheit × Brutto |

**Preis:**
- Gewinn: bestes Netto.
- Wachstum: meiste Gäste bei mindestens 90 % des besten Netto.
- Zufriedenheit: höchste Zufriedenheit bei mindestens 90 %.
- Ausgewogen: Netto + Zufriedenheitswert bei mindestens 95 %.
- Der Preis ändert sich immer nur um einen Schritt.

**Wartungsplan:** der Plan mit dem besten Strategiewert. Zufriedenheit wählt nie «Minimal».

**Korrektur der Zufriedenheits-Strategie (Langzeitsimulation):**
- Die erste Fassung lehnte jeden Schritt ab, der die prognostizierte Zufriedenheit auch nur minimal senkt.
- Folge: Ein neuer Lift bringt zuerst Andrang, deshalb hörte das Skigebiet auf zu wachsen. Nach 60 Tagen hatte es 82 statt rund 135 Stufen, 0,4 statt 1,7 Mio. Netto/Std. und mit 97,5 % sogar **weniger** zufriedene Gäste als die anderen Strategien (98,5 %).
- Jetzt darf ein Schritt höchstens 5 Prozentpunkte kosten. Die Zufriedenheit zählt mit 1,5 × Brutto im Strategiewert.

**Unit-Test:** «each strategy reaches its own goal better than the others» (7 Tage Mittelstand):
- Gewinn hat das höchste Netto.
- Wachstum hat die meisten Gäste.
- Zufriedenheit hat die höchste Zufriedenheit.

### Entscheidungsablauf

1. Budget (siehe unten). Ist es 0, wird nichts geprüft.
2. **Kandidaten:** jede erlaubte, bezahlbare nächste Stufe; Zusatzpersonal (ein Drittel des Halbwerts); Weiterbildungen und Seminare.
3. **Schnellbewertung** aller Kandidaten zum langfristigen Ruf (`estimateAt`). Danach die **volle Langzeitprognose** für die besten 4 (`steadyFor`).
4. **Annahme:** Der Strategiewert muss positiv sein und die Amortisation innerhalb der Strategiegrenze liegen. Gewinn und Ausgewogen: Die Investition muss sich über das Netto selbst bezahlen.
5. Ausführung über die normale Aktion. Ins Protokoll kommen Grund und Kennzahl, zum Beispiel «Amortisation in 14 Std.».

**Ungenutztes Kapital:**
- Liegt das Geld über der Reserve bei mehr als dem 10-Fachen des Preises, darf sich eine Investition entsprechend länger amortisieren, **höchstens 20-mal** so lang wie die Strategiegrenze (Ausgewogen: 50 Tage).
- Grund: Ohne diese Regel sass der Autopilot in der Langzeitsimulation auf über 300 Mio. CHF und baute weniger aus als ein manueller Spieler. Mit einer Obergrenze von 8 und 36 Std. Amortisation hatte «Nettogewinn» nach 30 Tagen weniger Netto als die anderen Strategien. Deshalb gilt für «Nettogewinn» jetzt 120 Std.: Wer nur auf Gewinn achtet, baut auch Stufen mit langer, aber positiver Rendite.
- Ohne Kapitalüberschuss gilt die Strategiegrenze unverändert.
- Unit-Test: «idle capital …».

**Zwischenspeicher:**
- Bleiben Ausbau, Personalstruktur, Preis und Strategie gleich, verwendet die nächste Entscheidung dieselben Prognosen.
- Die Annahmeregel mit dem aktuellen Geld läuft trotzdem jedes Mal neu.
- Die Ergebnisse sind **bitgleich** ohne Zwischenspeicher: 24 Szenarien (3 Ausbaustände × CEO-Stufe 1/3 × 4 Strategien, 30 Std. offline + 3 Std. online), Vergleich der kompletten Zustände und Berichte.

## Finanzielle Sicherheit

| Einstellung | Optionen | Standard |
|---|---|---|
| Reserve | 0 / 2 / 4 / 8 / 24 Betriebsstunden | 4 Std |
| Mindestguthaben | keine / 10'000 / 100'000 / 1 Mio. / 10 Mio. | keine |
| Anteil pro Investition | 25 / 50 / 75 % | 50 % |
| Höchstbetrag pro Investition | ohne / 10'000 … 100 Mio. | ohne |
| Tageslimit | 10'000 … 1 Mrd. | 100'000 |

- **Reserve** = max(Mindestguthaben, Stunden × Betriebskosten/Std. **aller geplanten Stufen**). Bestellte, noch nicht fertige Anlagen zählen also schon mit.
- **Budget** = min((Geld − Reserve) × Anteil, Höchstbetrag, Rest des Tageslimits).
- Eine einzelne Investition kann nie das ganze Geld verbrauchen (Anteil ≤ 75 %, Reserve bleibt).
- Ist nichts sinnvoll, kauft er nichts. Unit-Test «stops buying when nothing pays off».
- Keine Doppelkäufe: Die Planstände enthalten laufende Bauprojekte, jede Entscheidung kauft höchstens einmal. Die Bauwarteschlange begrenzt zusätzlich.
- Reserve, verfügbares Budget und die Begründung der Reserve stehen im Menü («Sicherheit»).
- **Manuelle Entscheidungen haben Vorrang:**
  - Käufe des Spielers wirken sofort, der Autopilot sieht sie bei der nächsten Entscheidung.
  - Ein manuell gesetzter Preis oder Wartungsplan wird **24 Std. nicht angetastet**.
  - Der Autopilot entlässt nie jemanden.

## Offline-Autopilot

- Nur mit Offline-Erlaubnis und innerhalb der **24-Std.-Grenze**.
- **Chronologisch:** Die Simulation teilt ihre Schritte genau an den Entscheidungszeitpunkten (wie bei Baufertigstellungen). Jede Entscheidung sieht nur das bis dahin verdiente Geld. Unit-Test «decides only with money earned up to the decision».
- **Kein doppeltes Ausführen beim Neuladen:**
  - Die Zeitpunkte sind im Spielstand gespeichert, die Gutschrift läuft über `lastTickAt` wie bisher.
  - Zwei kurze Abwesenheiten entscheiden zu denselben Zeitpunkten wie eine lange.
  - Unit-Tests «a reload does not repeat a decision …» und «two short absences …».
- **Deterministisch:** gleiche Abwesenheit, gleiches Ergebnis.
- **Begrenzt:** höchstens eine Investition je Entscheidung, Tageslimit, Protokoll mit 40 und Bericht mit 30 Einträgen.
- **Leistung:** siehe Testbericht. Alle Autopilot-Szenarien liegen unter der 500-ms-Grenze der Offline-Berechnung; die Grenze wurde nicht angehoben.

## CEO-Bericht (Offline-Bericht)

Der Bericht nach der Rückkehr zeigt:
- Dauer, Gäste, Bruttoeinnahmen, Betriebskosten.
- **Betriebsergebnis**, getrennt von den **Investitionen des Autopiloten**, und die **Veränderung des Guthabens**.
- Veränderungen von Gästen/Std., Ruf, Zufriedenheit, Zusatzpersonal und Managern (Vorher/Nachher-Schnappschuss).
- Fertiggestellte Bauprojekte, Ausbauten, Weiterbildungen.
- Die letzten 6 Entscheidungen mit Begründung; «Alle Entscheidungen» öffnet «Betrieb › Berichte».

Das Protokoll im Spiel zeigt die letzten 40 Entscheidungen mit Zeit, Strategie und dem Hinweis «während der Abwesenheit».

## Langzeitsimulation

Siehe Abschnitt «Langzeitsimulation Phase 05» in `docs/BALANCING.md`.

## Autopilot 2.0 (Phase 06)

### Neue Erlaubnisse (alle standardmässig aus)

| Erlaubnis | erlaubt | braucht |
|---|---|---|
| Sommerangebote | Wanderwege, Bike-Strecken, Bike-Verleih, Aussichtsplattform, Sommerrodelbahn | Leitung der betroffenen Abteilung, Bauleiter für neue Anlagen |
| Sicherheit | Wetterstation, Speichersee, Hochleistungs-Beschneiung, Windschutz, Lawinenverbauung, Rettungsstation | wie oben |
| Veranstaltungen | Anlässe aus `EVENTS` planen | Marketingleitung |

- **Keine stille Erweiterung:** Ein Spielstand aus 0.5.0, in dem alle neun alten Erlaubnisse eingeschaltet waren, bekommt die drei neuen **ausgeschaltet**. Auch «Bestehendes verbessern» oder «Gebäude» öffnen keine Sommer- oder Sicherheitsanlage. Die Zuordnung erfolgt über die Gruppe der Anlage (`permissionFor()`).
- Geprüft:
  - Unit `autopilot-phase06.test.ts`: «an old save with every 0.5.0 permission switched on does not get the new ones», «with only the 0.5.0 permissions the autopilot never buys a Phase 06 facility or plans an event»;
  - E2E `phase06.spec.ts` mit dem echten 0.5.0-Spielstand.

### Fünfte Strategie «Vollständiger Gebietsausbau»

- **Ziel:** jede erlaubte Stufe bauen, die günstigste zuerst. Die Amortisation entscheidet nicht; jede fehlende Stufe zählt mit `fullBuildLevelValue` (1 Mio. CHF/Std.) und dominiert so die Rangfolge.
- **Grenzen bleiben:** Erlaubnisse, Reserve, Mindestguthaben, Höchstbetrag, Anteil und Tageslimit gelten unverändert. Ein Schritt wird abgelehnt, wenn das Gebiet danach im Jahresmittel Verlust machen würde.
- **Preis und Wartung** wählt sie wie «Ausgewogen».
- **Gemessen** (Unit-Tests):
  - erreicht alle 194 Stufen innerhalb von 8 Offline-Tagen und bleibt im Plus;
  - ohne «Sicherheit» bleiben die Sicherheitsanlagen ungebaut;
  - mit wenig Geld wird die Reserve nicht unterschritten;
  - baut mehr als «Nettogewinn».
- Langzeit: Vollausbau nach 20 Tagen (Besuche alle 8 Std.), 22 Tagen (täglich) bzw. 63 Tagen (alle 3 Tage); siehe `docs/BALANCING.md` Abschnitt 7.

### Jahreszeiten

- **Ruhige Saison voraus:** Der Finanzmanager erkennt, wenn in den nächsten 20 Spieltagen wenig Nachfrage ist (Ski- und Sommerinteresse im Mittel unter 0,85; Spätfrühling, Oktober–November). Dann hebt er die Reserve um den Faktor 1,5 an (`quietSeasonAhead`).
- **Langfristige Ziele:** Alle Strategien bewerten Investitionen mit dem Jahresmittel aus vier Saison-Stützpunkten (`steadyFor`), nicht mit dem Wetter des Tages. Ein Regentag löst also keine Fehlkäufe aus.
- **Veranstaltungen:** nur mit Erlaubnis und Marketingleitung. Geplant wird nur der Anlass mit dem besten erwarteten Überschuss, wenn sein Nutzen die Kosten mindestens 1,2-fach deckt und das Budget reicht. Er wird höchstens einmal je Abklingzeit geplant (Regeln in `world.ts`), offline wie online.
- **Protokoll und CEO-Bericht:** neue Gründe `full_build` und `event`. Der Offline-Bericht zeigt zusätzlich Wetter, Schnee, Sperrtage und Anlässe der Abwesenheit (Abschnitt «Wetter und Saison»).
