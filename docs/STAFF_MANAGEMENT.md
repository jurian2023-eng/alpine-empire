# Personal, Abteilungen, Manager und Weiterbildung (Phase 05)

Stand 0.5.0-alpha. Alle Werte stehen in `src/game/config/staff.ts`, die Regeln in `src/game/management.ts` (rein, ohne DOM). Die Oberfläche ist das Menü **«Betrieb»** (`src/ui/panels/ManagementPanel.tsx`).

## Grundsätze

- **Aggregiert, keine Einzelpersonen:** Jede Personalgruppe ist eine Zahl (Grundbesetzung + Zusatzpersonal) mit Qualifikation. Es gibt keine Schichtplanung und keine einzelnen Agenten.
- **Grundbesetzung läuft immer:** Sie ergibt sich aus den gebauten Anlagen und ist **bereits in den bisherigen Kostenposten bezahlt** (Personal, Fuhrpark, Unterhalt …). Ein bestehender Spielstand zahlt nach dem Update **keinen Franken mehr**.
- **Nur Zusätzliches kostet zusätzlich:** Zusatzpersonal, Manager und Weiterbildungen. Ihre Löhne erscheinen im Kostenposten «Personal», nicht doppelt.
- **Belegbarer Nutzen:** Jede Karte zeigt die Prognose «+1 Person» (Netto/Std, Gäste/Std, Zufriedenheit) aus derselben Langzeitprognose wie die Ausbauten.
- **Begrenzt:** Alle Wirkungen laufen über 17 Wirkungskanäle. Jeder Kanal wird erst **summiert und dann gedeckelt** (`CHANNEL_CAPS`). Wirkungen multiplizieren sich nie gegenseitig hoch.
- **Unverändert ohne Management:** Ein Spielstand ohne Zusatzpersonal, Manager und Weiterbildung, mit Wartungsplan «Standard», rechnet **bitgleich** wie 0.4.0. Nachweis: `migration-040.test.ts` und DUMP-Vergleich, siehe Testbericht.

## Wirkungskanäle und Obergrenzen

| Kanal | Wirkung | Grenze |
|---|---|---|
| demand | Nachfrage aller Gästegruppen | +12 % |
| liftCapacity | Liftkapazität | +12 % |
| satisfaction | Zufriedenheit (absolut) | +0,05 |
| costs | alle Betriebskosten | −8 % |
| energy | Energiekosten | −25 % |
| maintenance | Unterhaltskosten | −30 % |
| vehicles | Fahrzeugkosten | −20 % |
| goods | Warenkosten Gastronomie | −15 % |
| snowmaking | Beschneiungskosten | −20 % |
| grooming | Präparationsleistung | +40 % |
| snowQuality | Schneequalität (absolut) | +0,08 |
| gastronomy / lodging / services | Kapazität Restaurants / Unterkünfte / Verleih, Skischule, Laden | je +30 % |
| pisteCapacity | Pistenkapazität | +8 % |
| constructionSpeed | Baugeschwindigkeit | +50 % |
| reliability | erreichbarer Wartungszustand | +0,08 |

Die Kanäle wirken über `EconomyModifiers` in `computeEconomy()`. Es gibt keine zweite Wirtschaft.

## Die 12 Personalgruppen

Stärke einer Gruppe (0 bis 1):

`min(1, 0,08 × Q + (1 + 0,25 × Q) × Zusatz / (Zusatz + Halbwert))`

- Q = Qualifikation 0 bis 3 aus der passenden Weiterbildung.
- Halbwert = max(3, 60 % der Grundbesetzung).
- Wirkung = Stärke × volle Wirkung der Gruppe. Der Nutzen nimmt also mit jeder weiteren Person ab.
- Einstellungskosten: Grundbetrag × Wachstum^(bereits eingestellte Zusatzpersonen).
- Höchstens 60 Zusatzpersonen je Gruppe.

| Gruppe | Abteilung | Lohn CHF/Std | Einstellung CHF | volle Wirkung | verfügbar ab |
|---|---|---|---|---|---|
| Liftpersonal | Liftbetrieb | 32 | 600 | Liftkapazität +6 % | sofort |
| Seilbahntechniker | Technik | 45 | 1'500 | Energie −8 %, Zuverlässigkeit +0,03 | Sesselbahn |
| Pistenraupenfahrer | Pistenbetrieb | 38 | 1'200 | Präparation +20 % | Pistenpräparation |
| Schneemeister | Pistenbetrieb | 42 | 1'400 | Schneequalität +0,05, Beschneiung −10 % | Beschneiung |
| Wartungspersonal | Technik | 34 | 900 | Unterhalt −10 %, Zuverlässigkeit +0,03 | sofort |
| Gastronomiepersonal | Gastronomie | 28 | 700 | Gastronomie +15 % | Restaurant |
| Hotelpersonal | Hotellerie | 30 | 1'000 | Unterkünfte +15 % | Gästehaus/Hotel |
| Skilehrer | Hotellerie | 36 | 900 | Verleih/Skischule/Laden +15 % | Verleih/Skischule/Laden |
| Verwaltungspersonal | Finanzen | 38 | 1'200 | Betriebskosten −3 % | sofort |
| Marketingpersonal | Marketing | 42 | 1'500 | Nachfrage +5 % | Marketing |
| Rettungspersonal | Pistenbetrieb | 36 | 1'100 | Zufriedenheit +0,02 | Sesselbahn |
| Baupersonal | Bau | 34 | 1'000 | Baugeschwindigkeit +25 % | sofort |

Hinweis: Hotellerie heisst im Spiel «Hotellerie und Gästeservice».

## Die 8 Abteilungen

| Abteilung | Leitung | verantwortet |
|---|---|---|
| Liftbetrieb | Liftmanager | Lifte, Liftkapazität, Liftpersonal |
| Pistenbetrieb | Pistenmanager | Pisten, Präparation, Beschneiung, Pistenfahrzeuge, Rettung |
| Technik und Wartung | Technischer Leiter | Wartung, Werkstatt, Fahrzeughalle, Servicefahrzeug |
| Gastronomie | Gastronomieleiter | Kiosk, Restaurants |
| Hotellerie und Gästeservice | Hotelmanager | Unterkünfte, Verleih, Skischule, Laden |
| Marketing | Marketingleiter | Marketing, Preise |
| Bau und Infrastruktur | Bauleiter | neue Anlagen, Baupersonal |
| Finanzen | Finanzmanager | Kasse, Parkplatz, Verwaltung, Preise |

Der Reiter «Abteilungen» zeigt je Abteilung: Personal, Löhne, Leitung und die aktuellen Wirkungen.

## Manager

Jeder Manager hat Einstellungskosten, Lohn, drei Erfahrungsstufen (über Seminare), Freischaltbedingungen, konkrete Wirkungen und Befugnisse für den Autopiloten. Der Autopilot handelt in einer Abteilung **nur**, wenn sie eine Leitung hat. Neue Anlagen brauchen zusätzlich den Bauleiter.

| Manager | Einstellung CHF | Lohn CHF/Std | Freischaltung | Stufe 1 / 2 / 3 | Befugnis |
|---|---|---|---|---|---|
| Liftmanager | 12'000 | 90 | Sesselbahn | Liftkapazität +3 / 4,5 / 6 % | Liftausbau, Liftpersonal |
| Pistenmanager | 18'000 | 100 | blaue Piste + Präparation 2 | Präparation +10/15/20 %, Pistenkapazität +2/3/4 % | Pisten, Präparation, Beschneiung, Fahrzeuge, Rettung |
| Technischer Leiter | 30'000 | 120 | Werkstatt | Unterhalt −6/9/12 %, Energie −3/4,5/6 %, Zuverlässigkeit +0,01/0,02/0,03; Werkstatt-Bonus +0,01 je Stufe | Wartung, Werkstatt, Halle |
| Gastronomieleiter | 40'000 | 110 | Restaurant | Gastronomie +6/9/12 %, Waren −3/4,5/6 % | Gastronomie |
| Hotelmanager | 150'000 | 140 | Gästehaus | Unterkünfte +6/9/12 %, Service +4/6/8 % | Unterkünfte, Service |
| Marketingleiter | 25'000 | 110 | Marketing 3 | Nachfrage +3/4,5/6 % | Marketing, **Preise** |
| Bauleiter | 50'000 | 120 | 25 Käufe | Baugeschwindigkeit +10/15/20 % | **neue** Lifte, Pisten, Gebäude |
| Finanzmanager | 80'000 | 150 | Umsatz CHF 500'000 | Betriebskosten −2/3/4 % | Kasse, Parkplatz, Verwaltung, **Preise** |
| Geschäftsführer (CEO) | 400'000 | 300 | 3 Manager + Ruf 60 | Zufriedenheit +0,005/0,01/0,015; Entscheidung alle 30/20/15 Min. | **Alpine Autopilot** |

- **Seminare** heben einen Manager auf die nächste Stufe. Stufe 2 kostet 2 × die Einstellungskosten und dauert 2 Std. Stufe 3 kostet 6 × und dauert 6 Std.
- **Entlassen** ist jederzeit möglich, mit Bestätigung. Ein laufendes Seminar dieses Managers endet dann. Geht der CEO, stoppt der Autopilot.

## Weiterbildungen

- Acht Programme mit je drei Stufen. Die Kosten steigen je Stufe um × 6, die Dauer beträgt 1, 3 und 8 Std.
- Höchstens 2 Weiterbildungen oder Seminare laufen gleichzeitig.
- Sie laufen automatisch weiter, auch offline. Massgebend ist nur der Zeitstempel, wie beim Bauen.
- Jede Stufe hebt die Qualifikation der geschulten Gruppen um 1. Das wirkt schon auf die Grundbesetzung (+8 % Stärke je Stufe) und verstärkt Zusatzpersonal (+25 % je Stufe).

| Kategorie | Programm | Gruppen | Stufe 1 CHF | Zusatzwirkung je Stufe |
|---|---|---|---|---|
| technisch | Technische Weiterbildung | Seilbahntechniker, Wartung | 8'000 | – |
| technisch | Pistenfahrer- und Schneekurs | Pistenraupenfahrer, Schneemeister | 6'000 | Fahrzeugkosten −4 % |
| technisch | Baukurs | Baupersonal | 7'000 | – |
| Sicherheit | Sicherheitsprogramm | Rettung | 12'000 | Zufriedenheit +0,005, Zuverlässigkeit +0,01 |
| Sicherheit | Liftpersonal-Schulung | Liftpersonal | 3'000 | – |
| Effizienz | Effizienzprogramm | Verwaltung | 20'000 | Energie −3 % |
| Management/Service | Gästeservice-Schulung | Gastro, Hotel, Skilehrer | 10'000 | – |
| Management/Service | Verkaufs- und Kampagnenkurs | Marketing | 9'000 | – |
| Management | Manager-Seminare | ein Manager | 2 × bzw. 6 × Einstellung | nächste Erfahrungsstufe |

## Wartung (vereinfachtes System)

- **Zustand** 0,70 bis 1,00. Start und migrierter Spielstand: 0,90, entspricht 0.4.0.
- Der Zustand nähert sich einem Zielwert, mit Zeitkonstante 4 Std. Die Formel ist exakt exponentiell und deshalb bei jeder Schrittweite gleich, online wie offline.
- **Zielwert** = Plan (Minimal 0,82 · Standard 0,90 · Intensiv 0,95) + Zuverlässigkeits-Bonus (Techniker, Wartung, Sicherheitsprogramm; Werkstatt nur mit technischem Leiter) − Verschleiss bei voll ausgelasteten Liften (bis −0,05).
- **Untergrenze 0,90** für Standard und Intensiv: Abwesenheit führt nie zu Ausfällen unter den 0.4-Stand. Nur der bewusst gewählte Plan «Minimal» kann bis 0,70 sinken.
- **Wirkung:** Liftkapazität × (1 + 0,5 × (Zustand − 0,90)). Unterhaltskosten × Planfaktor (0,85 · 1,00 · 1,20).
- Keine Doppelzählung: Die Unterhaltskosten bleiben ein Posten. Plan und Personal ändern nur dessen Faktor.

## Sichtbares Personal in 3D

- `src/render/staff.ts`: zwei InstancedMeshes, also unabhängig von der Personenzahl nur 2 Draw Calls.
- Rollen: Liftpersonal (rot) an den Talstationen, Techniker (orange) an Werkstatt und Fahrzeughalle, Service (weiss) an Kiosk, Restaurants und Unterkünften, Skilehrer (blau) an der Skischule, Baupersonal (gelb) an Baustellen, Rettung (grün) an den Bergstationen.
- Anzahl: min(Grenze der Qualitätsstufe, max(Plätze, √Personal × 1,6)). Die Grenze beträgt 18 / 36 / 54 für tief / mittel / hoch.
- Die Figuren gehen ihre Wege ab. Gelesen wird nur der Snapshot (`staffByRole`); das Rendering verändert den Spielzustand nicht.
- 2D-Ansicht: kein Personal (Text und Zahlen im Menü «Betrieb»).

## Spielstand (Version 5)

- Neuer Block `management`:
  - Zusatzpersonal, Manager-Stufen, Programmstufen, laufende Weiterbildungen
  - Wartung (Plan, Zustand)
  - Autopilot-Einstellungen, Entscheidungszeitpunkte, Tagesbudget
  - Protokoll mit höchstens 40 Einträgen
- Migration v4 → v5 legt den Block mit Standardwerten an: alles 0, Plan Standard, Zustand 0,90, Autopilot aus.
- `normalizeManagement()` prüft jedes Feld, verwirft Unbekanntes und begrenzt alle Zahlen.
- Tests: `management.test.ts`, `migration-040.test.ts` (echte 0.4.0-Spielstände aus der Live-Version) und E2E «saves from 0.4.0-alpha».
