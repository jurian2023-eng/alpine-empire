# Langzeit-Balancing (0.4.0-alpha, ergänzt um Phase 05 / 0.5.0-alpha)

Alle Zahlen stammen aus echten Simulationsläufen mit dem Spielcode (Stand Commit `592684a`). Der Ablauf:
- Online-Spiel läuft über `advance()`.
- Abwesenheiten laufen über **einen** Aufruf von `computeOfflineProgress()` je Abwesenheit, mit der 24-Std.-Grenze.
- Käufe und Bauaufträge laufen über `purchaseUpgrade()`; Bauzeiten und Bautrupps gelten wie im Spiel.

Reproduzierbar mit:

```
npm run balance                                                              # erste 10 Std. (effizienter Spieler)
BALANCE_REPORT=1 npx vitest run tests/unit/longterm.test.ts --silent=false  # 10 Min. bis 30 Tage, 7 Strategien
```

Die Strategien kaufen immer die Empfehlung des Spiels: den grössten langfristigen Gewinnzuwachs pro Franken (`recommendUpgrade`). Lohnt sich nichts mehr, kauft eine Komplettierer-Regel die günstigste verbleibende Stufe. Bauaufträge warten auf einen freien Bautrupp.

Die Leistungsoptimierung der Offline-Rechnung in `592684a` verändert keine Zahl: Die Berichte vorher und nachher sind zeilengleich (`docs/TEST_REPORT.md`).

## 1. Inhalt

**156 Ausbaustufen** verteilen sich auf 30 Ausbauten (0.3.0: 74 Stufen, 9 Ausbauten):
- 7 sofort wirkende Verbesserungen (Menü «Ausbau»)
- 19 Anlagen als Bauprojekte: 4 Lifte, 4 Pisten, 11 Gebäude
- 4 Fahrzeuge als Lieferungen

| Anlage | Typ | Stufen | Kosten Stufe 1 (CHF) | Kosten letzte Stufe | Bauzeit Stufe 1 | Bauzeit letzte Stufe | Voraussetzung |
|---|---|---|---|---|---|---|---|
| 4er-Sesselbahn Schwarzgrat | Lift | 5 | 9'500 | 446'581 | 4 Min. | 15 Min. | Schlepplift 3 |
| Blaue Piste Schwarzgrat | Piste | 3 | 8'000 | 54'080 | 3 Min. | 6 Min. | Sesselbahn Schwarzgrat 1 |
| 4er-Sesselbahn Lärchenhang | Lift | 4 | 38'000 | 404'624 | 10 Min. | 27 Min. | Sesselbahn Schwarzgrat 1, blaue Piste 1 |
| Blaue Piste Lärchenhang | Piste | 3 | 22'000 | 126'720 | 6 Min. | 12 Min. | Lärchenhang-Bahn 1 |
| 6er-Sesselbahn Arvenhorn-Express | Lift | 5 | 320'000 | 16'491'622 | 30 Min. | 1,9 Std. | Lärchenhang-Bahn 1 |
| Rote Piste Arvenhorn | Piste | 3 | 160'000 | 921'600 | 15 Min. | 29 Min. | Arvenhorn-Express 1 |
| Gondelbahn Gletscherhorn | Lift | 5 | 2'400'000 | 102'685'968 | 1,5 Std. | 5,8 Std. | Arvenhorn-Express 1, rote Piste 1 |
| Schwarze Piste Gletscherhorn | Piste | 3 | 1'100'000 | 6'336'000 | 30 Min. | 59 Min. | Gondelbahn 1 |
| Restaurant Talstation | Gastronomie | 5 | 3'800 | 87'760 | 5 Min. | 19 Min. | Kiosk 1 |
| Berghütte Schwarzgrat | Gastronomie | 4 | 48'000 | 329'232 | 12 Min. | 33 Min. | Sesselbahn Schwarzgrat 1, Restaurant 1 |
| Panorama-Restaurant Gletscherhorn | Gastronomie | 5 | 1'600'000 | 68'457'312 | 1,0 Std. | 3,8 Std. | Gondelbahn 1 |
| Gästehaus Arvenblick | Unterkunft | 4 | 26'000 | 178'334 | 8 Min. | 22 Min. | Restaurant 1, Sesselbahn Schwarzgrat 1 |
| Hotel Edelweiss | Unterkunft | 5 | 650'000 | 33'498'608 | 45 Min. | 2,9 Std. | Gästehaus 2, Berghütte 1, Ruf 75, 250'000 Gäste |
| Skiverleih | Service | 5 | 2'600 | 60'046 | 4 Min. | 15 Min. | Schlepplift 2 |
| Skischule Arvenalp | Service | 4 | 14'000 | 96'026 | 6 Min. | 16 Min. | Skiverleih 1, Pistenpräparation 1 |
| Souvenirladen | Service | 4 | 9'000 | 52'488 | 4 Min. | 11 Min. | Restaurant 1, Marketing 1 |
| Werkstatt | Technik | 3 | 18'000 | 72'000 | 6 Min. | 12 Min. | Sesselbahn Schwarzgrat 1 |
| Fahrzeughalle | Technik | 3 | 24'000 | 96'000 | 8 Min. | 16 Min. | Pistenpräparation 2 |
| Parkhaus Talstation | Technik | 3 | 180'000 | 793'800 | 25 Min. | 49 Min. | Parkplatz 6 |
| Pistenraupe kompakt | Fahrzeug | 4 | 6'500 | 15'992 | 3 Min. | 3 Min. | Pistenpräparation 1 |
| Windenraupe | Fahrzeug | 3 | 140'000 | 274'400 | 8 Min. | 8 Min. | Fahrzeughalle 1, Arvenhorn-Express 1 |
| Motorschlitten Pistendienst | Fahrzeug | 4 | 4'500 | 9'887 | 2 Min. | 2 Min. | Sesselbahn Schwarzgrat 1 |
| Servicefahrzeug | Fahrzeug | 3 | 22'000 | 40'095 | 3 Min. | 3 Min. | Werkstatt 1 |

Die Tabelle wird aus `config/upgrades.ts` erzeugt; Werte ändern sich nur dort.

## 2. Die ersten 10 Stunden (effizienter Spieler, immer online)

| Kauf Nr. | Zeitpunkt |
|---|---|
| 1 | sofort |
| 2 | 1 Min. |
| 5 | 9 Min. |
| 10 | 22 Min. |
| 20 | 46 Min. |
| 30 | 1 Std. 16 Min. |
| 40 | 1 Std. 56 Min. |
| 50 | 3 Std. 18 Min. |
| 60 | 4 Std. 9 Min. |

- 80 Käufe in 10 Std., der letzte nach 9 Std. 39 Min.
- Netto nach 10 Std.: 487'249 CHF/Std., 3'455 Gäste/Std., Ruf 95.
- Netto ist nie negativ (Minimum 12'673 CHF/Std.).

## 3. Strategien über 30 Tage

**Stufen** = gekaufte Ausbaustufen von 156 · **Netto** = CHF pro Stunde zum Zeitpunkt.

| Strategie | 10 Min. | 1 Std. | 8 Std. | 1 Tag | 3 Tage | 7 Tage | 14 Tage | komplett ausgebaut |
|---|---|---|---|---|---|---|---|---|
| Aktiv, immer online | 5, 20'301 | 23, 73'773 | 75, 452'581 | 94, 568'442 | 125, 1'150'450 | 149, 1'492'953 | 156, 1'552'222 | **12 Tage 17 Std.** |
| Alle 8 Std. 10 Min. online | 5 | 5 | 5 | 64, 395'128 | 112, 1'000'882 | 147, 1'431'747 | 156 | **13 Tage 16 Std.** |
| Einmal täglich 10 Min. | 5 | 5 | 5 | 5 | 74, 502'721 | 127, 1'133'903 | 153, 1'537'698 | **17 Tage** |
| Einmal pro Woche | 5 | 5 | 5 | 5 | 5 | 5 | 49, 265'292 | nicht in 30 Tagen (96/156) |
| Aktiv, Höchstpreis 150 % | 3 | 13 | 62 | 87 | 102 | 140 | 150 | 18 Tage 19 Std. |
| Aktiv, Tiefstpreis 70 % | 4 | 19 | 70 | 97 | 126 | 139 | 156 | 13 Tage 5 Std. |
| Kauft nie | 0, 11'255 | 0 | 0, 10'998 | 0, 9'805 | 0, 10'490 | 0, 10'135 | 0, 10'011 | – |

Im Vollausbau sind 377,98 Mio. CHF investiert (0.3.0: 55,25 Mio.). Danach liegt das Netto bei 1'552'222 CHF/Std.

**Meilensteine der Progression (aktiver Spieler):**

| Anlage | Aktiv | Alle 8 Std. | Täglich | Wöchentlich |
|---|---|---|---|---|
| Restaurant Talstation | 56 Min. | 8 Std. | 1 Tag | 7 Tage |
| 4er-Sesselbahn Schwarzgrat | 1 Std. 4 Min. | 8 Std. | 1 Tag | 7 Tage |
| 4er-Sesselbahn Lärchenhang | 2 Std. 28 Min. | 16 Std. | 2 Tage | 14 Tage |
| 6er-Sesselbahn Arvenhorn-Express | 1 Tag 5 Std. | 1 Tag 16 Std. | 3 Tage | 21 Tage |
| Hotel Edelweiss | 2 Tage 9 Std. | 3 Tage | 4 Tage | – |
| Gondelbahn + schwarze Piste | 5 Tage 12 Std. | 6 Tage 8 Std. | 8 Tage | – |

Unit-Tests sichern diese Bänder ab (`longterm.test.ts`):
- aktiver Vollausbau nach mehr als 9 Tagen
- täglicher Spieler nach mehr als 12 Tagen
- Sesselbahn innerhalb von 3 Std.
- Gondel und Hotel erst nach mehr als 24 Std.
- immer profitabel
- Extrempreise schlechter als der Standardpreis

## 4. Bewertung

- **Frühspiel (0–3 Std.):** ein Kauf oder Auftrag alle paar Minuten. Die ersten Bauprojekte dauern 3–10 Minuten, sodass der Spieler den Baufortschritt live sieht. Erste Ziele: Restaurant, Sesselbahn, blaue Piste, Lärchenhang.
- **Mittelspiel (3 Std. bis 3 Tage):** Gästehaus, Berghütte, Skischule und Arvenhorn-Express. Bauzeiten von 30 Min. bis 2 Std. machen das Wiederkommen lohnend. Die Bautrupps sind der Taktgeber.
- **Spätspiel (3–17 Tage):** Gondelbahn (1,5–5,8 Std. Bauzeit), Panorama-Restaurant, Hotel und die schwarze Piste.
  - Amortisationen liegen bei Stunden bis Tagen und stehen auf jeder Karte.
  - Längere Projekte laufen offline weiter; ein Besuch pro Tag hält den Ausbau in Bewegung.
- **Abwesenheit:** Es gibt keine Strafe. Einkommen läuft bis 24 Std. pro Abwesenheit, Bauprojekte laufen über die ganze Abwesenheit. Es gibt keine täglichen Aufgaben, kein Netto unter null und keinen Verfall.
- **Preise:**
  - Ein dauerhafter Höchstpreis verlangsamt den Vollausbau um rund 6 Tage.
  - Ein Tiefstpreis bringt mehr Gäste (9'642/Std. statt 8'144/Std.), aber weniger Gewinn.
  - Der Standardpreis bleibt in jedem Ausbaustand innerhalb von 10 % des besten Preises (Unit-Test).

## 5. Grenzen des aktuellen Inhalts – ehrlich

- Phase 04 verlängert die Progression von 5–7 auf **13–17 Tage** bei regelmässigem Spielen. Ein Wochenspieler erreicht in 30 Tagen 96 von 156 Stufen.
- **Nach dem Vollausbau gibt es weiterhin keine Verwendung für das Geld.** Das bleibt die wichtigste Design-Lücke. Phase 05 ändert daran wenig (Abschnitt 6.4). Vorschläge: Wetter (Phase 06), Expansion in neue Gebiete und Langzeitziele (Phase 07).
- Gebäude haben begrenzte Kapazitäten, Einnahmen wachsen also nicht unbegrenzt.
- Einnahmen im Vollausbau (Ruf 98, gute Schneelage; brutto 1,88 Mio. CHF/Std.):

  | Quelle | Anteil |
  |---|---|
  | Skipässe | 48 % |
  | Kiosk | 37 % |
  | Gastronomie | 6,5 % |
  | Übernachtungen | 5,3 % |
  | Verleih, Schule & Laden | 2,1 % |
  | Parkgebühren | 1,3 % |

  Die Gebäude ergänzen das Einkommen, sie ersetzen den Liftbetrieb nicht.
- Meilensteine sind Ziele ohne Belohnung in Geld. Belohnungen würden das Balancing verändern und sind eine Entscheidung der Projektleitung.

## 6. Langzeitsimulation Phase 05 – manuell gegen Alpine Autopilot

Reproduzierbar mit (≈ 8,5 Min.):

```
LONGTERM_REPORT=1 npx vitest run tests/unit/longterm-autopilot.test.ts --silent=false --testTimeout=1800000
```

**Spieler** (`tests/support/autopilotPlayer.ts`, alles über den echten Spielcode):
- **Manuell:** kauft bei jedem Besuch die beste Investition wie in Phase 04, ohne Personal und Manager.
- **Autopilot:**
  - spielt zuerst manuell;
  - stellt jeden freigeschalteten Manager ein, sobald er das Doppelte des Preises besitzt, den CEO ab dem 1,5-Fachen;
  - schaltet mit dem CEO den Autopilot ein: Strategie wie angegeben, offline erlaubt, alle Berechtigungen, Standardreserve (4 Std. Betriebskosten);
  - kauft danach selbst nur noch, was kein Manager betreut.
- **Besuche:** 10 Min. online alle 8 Std., täglich oder alle 3 Tage. Abwesenheiten laufen über einen Aufruf von `computeOfflineProgress()` mit 24-Std.-Grenze.
- **«investiert»:** alle Käufe, Manager und Autopilot-Ausgaben. Der Wert eines Spielstands ist Kontostand + investiert.

### 6.1 Ergebnisse (Auszug: 7, 14 und 60 Tage)

| Spieler | Zeit | Stufen | Kontostand (Mio.) | investiert (Mio.) | davon Autopilot | Netto/h | Gäste/h | Zufr. | Ruf | Zusatzpersonal | Manager |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Manuell, alle 8 h | 7 Tage | 147 | 12.4 | 140.9 | 0.0 | 1'431'747 | 7'754 | 97.9 % | 98 | 0 | 0 |
| Manuell, alle 8 h | 14 Tage | 156 | 30.6 | 378.0 | 0.0 | 1'552'222 | 8'144 | 98.3 % | 98 | 0 | 0 |
| Manuell, alle 8 h | 60 Tage | 156 | 1'744.2 | 378.0 | 0.0 | 1'552'222 | 8'144 | 98.3 % | 98 | 0 | 0 |
| Autopilot Ausgewogen, alle 8 h | 7 Tage | 125 | 109.1 | 35.2 | 34.0 | 1'393'888 | 7'704 | 98.2 % | 98 | 95 | 9 |
| Autopilot Ausgewogen, alle 8 h | 14 Tage | 132 | 344.5 | 71.1 | 70.0 | 1'664'943 | 8'492 | 98.4 % | 98 | 104 | 9 |
| Autopilot Ausgewogen, alle 8 h | 60 Tage | 137 | 2'216.3 | 101.0 | 99.8 | 1'753'212 | 8'877 | 98.5 % | 98 | 104 | 9 |
| Autopilot Wachstum, alle 8 h | 7 Tage | 129 | 98.7 | 50.9 | 49.7 | 1'403'937 | 9'235 | 98.2 % | 98 | 97 | 9 |
| Autopilot Wachstum, alle 8 h | 14 Tage | 134 | 321.0 | 77.3 | 76.1 | 1'516'692 | 9'359 | 98.4 % | 98 | 97 | 9 |
| Autopilot Wachstum, alle 8 h | 60 Tage | 139 | 2'042.2 | 118.6 | 117.5 | 1'614'280 | 9'961 | 98.5 % | 98 | 104 | 9 |
| Autopilot Nettogewinn, alle 8 h | 7 Tage | 129 | 90.6 | 58.6 | 57.5 | 1'607'359 | 8'492 | 98.2 % | 98 | 97 | 9 |
| Autopilot Nettogewinn, alle 8 h | 14 Tage | 136 | 340.4 | 92.0 | 90.8 | 1'696'313 | 8'574 | 98.4 % | 98 | 108 | 9 |
| Autopilot Nettogewinn, alle 8 h | 60 Tage | 139 | 2'230.8 | 113.5 | 112.3 | 1'763'220 | 8'922 | 98.6 % | 98 | 108 | 9 |
| Autopilot Zufriedenheit, alle 8 h | 7 Tage | 129 | 87.5 | 58.9 | 57.7 | 1'606'260 | 8'491 | 98.3 % | 98 | 106 | 9 |
| Autopilot Zufriedenheit, alle 8 h | 14 Tage | 137 | 333.0 | 96.3 | 95.2 | 1'697'807 | 8'579 | 98.5 % | 98 | 113 | 9 |
| Autopilot Zufriedenheit, alle 8 h | 60 Tage | 140 | 2'213.1 | 128.7 | 127.5 | 1'763'620 | 8'925 | 98.6 % | 99 | 113 | 9 |
| Manuell, täglich | 7 Tage | 127 | 49.4 | 63.8 | 0.0 | 1'133'903 | 6'599 | 97.2 % | 97 | 0 | 0 |
| Manuell, täglich | 14 Tage | 153 | 64.9 | 287.6 | 0.0 | 1'537'698 | 8'069 | 98.3 % | 98 | 0 | 0 |
| Manuell, täglich | 60 Tage | 156 | 1'688.0 | 378.0 | 0.0 | 1'552'222 | 8'144 | 98.3 % | 98 | 0 | 0 |
| Autopilot Ausgewogen, täglich | 7 Tage | 115 | 87.1 | 27.9 | 26.6 | 1'136'181 | 6'683 | 97.6 % | 97 | 82 | 9 |
| Autopilot Ausgewogen, täglich | 14 Tage | 132 | 308.0 | 71.1 | 69.7 | 1'665'132 | 8'492 | 98.4 % | 98 | 102 | 9 |
| Autopilot Ausgewogen, täglich | 60 Tage | 137 | 2'179.3 | 101.1 | 99.8 | 1'753'545 | 8'877 | 98.5 % | 98 | 106 | 9 |
| Autopilot Wachstum, täglich | 7 Tage | 128 | 72.4 | 43.7 | 42.3 | 1'346'256 | 9'233 | 98.1 % | 98 | 94 | 9 |
| Autopilot Wachstum, täglich | 14 Tage | 134 | 283.8 | 77.3 | 76.0 | 1'516'725 | 9'359 | 98.4 % | 98 | 100 | 9 |
| Autopilot Wachstum, täglich | 60 Tage | 139 | 2'003.7 | 118.0 | 116.7 | 1'613'761 | 9'960 | 98.5 % | 98 | 100 | 9 |
| Autopilot Nettogewinn, täglich | 7 Tage | 116 | 89.5 | 27.8 | 26.5 | 1'159'400 | 6'728 | 97.5 % | 97 | 77 | 9 |
| Autopilot Nettogewinn, täglich | 14 Tage | 136 | 304.5 | 91.2 | 89.8 | 1'696'441 | 8'574 | 98.4 % | 98 | 97 | 9 |
| Autopilot Nettogewinn, täglich | 60 Tage | 139 | 2'194.8 | 112.6 | 111.3 | 1'763'085 | 8'921 | 98.6 % | 98 | 97 | 9 |
| Autopilot Zufriedenheit, täglich | 7 Tage | 116 | 83.1 | 28.1 | 26.7 | 1'159'415 | 6'737 | 97.7 % | 98 | 94 | 9 |
| Autopilot Zufriedenheit, täglich | 14 Tage | 137 | 292.6 | 95.9 | 94.6 | 1'697'774 | 8'579 | 98.5 % | 98 | 109 | 9 |
| Autopilot Zufriedenheit, täglich | 60 Tage | 140 | 2'172.3 | 128.3 | 127.0 | 1'763'324 | 8'925 | 98.6 % | 99 | 109 | 9 |
| Manuell, alle 3 Tage | 7 Tage | 72 | 11.2 | 6.8 | 0.0 | 472'719 | 3'304 | 95.6 % | 96 | 0 | 0 |
| Manuell, alle 3 Tage | 14 Tage | 96 | 28.3 | 29.5 | 0.0 | 930'023 | 5'915 | 94.8 % | 95 | 0 | 0 |
| Manuell, alle 3 Tage | 60 Tage | 156 | 198.8 | 378.0 | 0.0 | 1'552'222 | 8'144 | 98.3 % | 98 | 0 | 0 |
| Autopilot Ausgewogen, alle 3 Tage | 7 Tage | 78 | 12.2 | 3.3 | 1.9 | 513'412 | 3'476 | 94.6 % | 95 | 26 | 9 |
| Autopilot Ausgewogen, alle 3 Tage | 14 Tage | 113 | 37.6 | 22.3 | 21.0 | 1'167'080 | 6'904 | 97.6 % | 98 | 82 | 9 |
| Autopilot Ausgewogen, alle 3 Tage | 60 Tage | 136 | 539.0 | 90.6 | 89.2 | 1'758'555 | 8'928 | 98.5 % | 98 | 106 | 9 |
| Autopilot Wachstum, alle 3 Tage | 7 Tage | 78 | 11.7 | 3.4 | 2.1 | 478'768 | 3'835 | 94.7 % | 95 | 28 | 9 |
| Autopilot Wachstum, alle 3 Tage | 14 Tage | 117 | 30.1 | 28.9 | 27.6 | 1'148'893 | 8'358 | 97.5 % | 97 | 86 | 9 |
| Autopilot Wachstum, alle 3 Tage | 60 Tage | 134 | 507.3 | 77.3 | 76.0 | 1'533'064 | 9'473 | 98.5 % | 98 | 100 | 9 |
| Autopilot Nettogewinn, alle 3 Tage | 7 Tage | 79 | 12.0 | 3.8 | 2.5 | 545'844 | 3'472 | 94.2 % | 94 | 24 | 9 |
| Autopilot Nettogewinn, alle 3 Tage | 14 Tage | 115 | 37.9 | 23.7 | 22.4 | 1'168'716 | 6'899 | 97.5 % | 97 | 76 | 9 |
| Autopilot Nettogewinn, alle 3 Tage | 60 Tage | 136 | 557.8 | 91.2 | 89.9 | 1'759'659 | 8'926 | 98.5 % | 98 | 97 | 9 |
| Autopilot Zufriedenheit, alle 3 Tage | 7 Tage | 76 | 11.5 | 2.7 | 1.4 | 423'175 | 3'494 | 96.1 % | 96 | 27 | 9 |
| Autopilot Zufriedenheit, alle 3 Tage | 14 Tage | 115 | 31.9 | 23.9 | 22.6 | 1'168'050 | 6'908 | 97.8 % | 98 | 91 | 9 |
| Autopilot Zufriedenheit, alle 3 Tage | 60 Tage | 137 | 543.9 | 98.4 | 97.1 | 1'761'300 | 8'933 | 98.6 % | 99 | 111 | 9 |

| Spieler | CEO nach | voll ausgebaut nach | Autopilot-Aktionen in 60 Tagen |
|---|---|---|---|
| Manuell, alle 8 h / täglich / alle 3 Tage | – | 13 Tage 16 Std. / 17 Tage / 51 Tage | 0 |
| Autopilot, alle 8 h | 16 Std. | nicht in 60 Tagen (137–140 von 156 Stufen) | 188–209 |
| Autopilot, täglich | 2 Tage | nicht in 60 Tagen (137–140 Stufen) | 182–209 |
| Autopilot, alle 3 Tage | 6 Tage | nicht in 60 Tagen (134–137 Stufen) | 174–197 |

**Wert nach 60 Tagen (Kontostand + investiert, Mio. CHF):**

| Besuche | Manuell | Ausgewogen | Wachstum | Nettogewinn | Zufriedenheit |
|---|---|---|---|---|---|
| alle 8 h | 2'122 | 2'317 | 2'161 | 2'344 | 2'342 |
| täglich | 2'066 | 2'280 | 2'122 | 2'307 | 2'301 |
| alle 3 Tage | 577 | 630 | 585 | 649 | 642 |

### 6.2 Manager-Kombinationen (Ausgewogen, täglich, 30 Tage)

| Manager-Set | Stufen | Kontostand + investiert (Mio.) | Netto/h | Gäste/h | Zufr. | Löhne/h |
|---|---|---|---|---|---|---|
| alle Manager | 136 | 1'038.8 | 1'757'691 | 8'923 | 98.5 % | 4'917 |
| Betrieb (Lift, Piste, Technik) | 145 | 949.0 | 1'551'297 | 8'154 | 98.5 % | 2'075 |
| Gäste (Gastro, Hotel, Marketing) | 152 | 1'037.2 | 1'727'430 | 8'863 | 98.2 % | 2'412 |
| Geld (Finanzen, Bau, Marketing) | 154 | 1'003.1 | 1'720'162 | 8'957 | 98.2 % | 1'750 |
| alle Manager, ohne Autopilot | 156 | 988.0 | 1'620'371 | 8'390 | 98.4 % | 1'240 |

Die drei Teil-Sets enthalten jeweils auch den CEO, damit der Autopilot läuft. «Alle Manager, ohne Autopilot» stellt alle 9 Manager ein, kauft aber selbst.

### 6.3 Bewertung

- **Der Autopilot hält mit und läuft nicht davon.** Nach 60 Tagen hat er −1 bis +14 % Netto pro Stunde und 1–12 % mehr Wert als ein manueller Spieler mit gleichem Besuchsrhythmus. Der Unit-Test prüft nach 7 und 14 Tagen (täglich, Ausgewogen) die Grenzen: mindestens 90 % und höchstens 150 % des manuellen Netto, mindestens 90 % und höchstens das Doppelte des Werts.
- **Woher der Vorsprung kommt:** Zusatzpersonal und Manager (begrenzte Effekte), dazu der Verzicht auf Stufen, die sich nicht lohnen. Der Autopilot investiert in 60 Tagen nur 101–129 Mio. statt 378 Mio.
- **Kein Vollausbau durch den Autopilot.** Er baut 134–140 von 156 Stufen; den Rest lehnt er ab, weil sich diese Stufen auch mit dem 20-fachen Amortisationsrahmen nicht rechnen (siehe 6.4). Das ist gewollt: Was sich nicht lohnt, wird nicht gekauft. Wer den Vollausbau will, kauft diese Stufen selbst; manuelle Käufe haben immer Vorrang.
- **Seltene Besuche profitieren am meisten.** Wer nur alle 3 Tage kommt, hat mit Autopilot nach 14 Tagen 113–117 statt 96 Stufen und 1,15–1,17 statt 0,93 Mio. Netto/Std. Das entspricht dem Ziel «läuft von selbst».
- **Erster Tag:** Bei 8-Std.-Besuchen liegt der Autopilot-Spieler nach 1 Tag hinter dem manuellen Spieler (57–60 statt 64 Stufen), weil er Geld für Manager ausgibt. Nach 7 Tagen holt er auf.
- **Strategien:**
  - «Wachstum» hat dauerhaft die meisten Gäste (≈ 9'960/Std. statt ≈ 8'900), aber ≈ 8 % weniger Netto.
  - «Nettogewinn» und «Zufriedenheit» enden beim höchsten Netto, «Zufriedenheit» mit der höchsten Zufriedenheit (98,6 %, Ruf 99).
  - Langfristig nähern sich die Strategien an, weil das Gebiet ausgebaut ist. Die Unterschiede zeigen sich im Mittelspiel (Unit-Test «each strategy reaches its own goal better than the others», 7 Tage).
  - **Dominanz:** Keine Strategie ist in allen Kennzahlen vorne. «Nettogewinn» und «Zufriedenheit» liegen beim Wert innerhalb von ≈ 1 %; «Wachstum» tauscht Gewinn gegen Gäste.
- **Manager-Kombinationen:** Kein Set dominiert. «Alle Manager» und «Gäste» liegen gleichauf (1'039 bzw. 1'037 Mio.), «Betrieb» liegt 9 % dahinter. Ohne Autopilot erreicht «alle Manager» den Vollausbau, endet aber 5 % tiefer.
- **Korrekturen aus dieser Simulation** (in `docs/AUTOPILOT.md` beschrieben):
  - Regel für ungenutztes Kapital: Der Autopilot sass vorher auf über 300 Mio.
  - Zufriedenheits-Strategie: Sie blieb vorher bei 68–82 Stufen stehen.
  - Gewinn-Strategie: Amortisation 36 → 120 Std., sonst hatte sie langfristig das tiefste Netto.

### 6.4 Verwendung für Geld nach dem Vollausbau (Untersuchung)

- Nach 60 Tagen besitzen alle Spieler 0,5–2,3 Mrd. CHF, die keine Verwendung mehr haben.
- Personal und Manager ändern daran wenig: Die Löhne betragen im Endausbau ≈ 5'000 CHF/Std. bei ≈ 1,75 Mio. Netto/Std. (0,3 %). Zusätzliches Personal hat einen abnehmenden Nutzen; der Autopilot hört bei 97–113 Zusatzkräften auf, weil sich weitere nicht mehr lohnen.
- Das ist eine bewusste Grenze: Ein unbegrenzter Geldfresser ohne echten Nutzen würde Spieler bestrafen.
- **Empfehlung für spätere Phasen:**
  - Expansion in ein zweites Gebiet mit eigenem Ausbau (Phase 07), finanziert aus dem Kapital des ersten.
  - Wetter (Phase 06) mit Investitionen in Beschneiung und Lawinenschutz, deren Nutzen vom Wetter abhängt.
  - Optional Prestige-Projekte (zum Beispiel ein Weltcup-Rennen) mit Ruf statt Geld als Ertrag. Das ist eine Entscheidung der Projektleitung.

## 7. Phase 06 – Jahreslauf, Wetter und Sommer (0.6.0-alpha)

Alle Zahlen stammen aus echten Läufen der Spielregeln (`tests/unit/longterm.test.ts` mit `BALANCE_REPORT=1`, `tests/unit/longterm-autopilot.test.ts` mit `LONGTERM_REPORT=1`, Stand `f86d1f6` + Berichtshorizont 126 Tage). Ein Spieljahr dauert 42 Tage Echtzeit. 30 Tage sind also etwa 8½ Spielmonate, 126 Tage sind 3 Spieljahre.

### 7.1 Was sich an der Wirtschaft geändert hat

- **Jahreslauf statt Dauerwinter:** Im Frühling, im Herbst und im Sommer gibt es weniger oder keinen Skibetrieb. Die Jahresmittel im Verhältnis zu 0.5.0 (gleicher Ausbau) liegen bei:
  - 0,90 im Vollausbau mit Sommerangeboten;
  - 0,67 im Vollausbau ohne Sommerangebote;
  - 0,64 mit dem Inhalt von 0.5.0;
  - 0,82 bzw. 0,62 im mittleren Gebiet mit bzw. ohne Sommer.
  
  Herleitung in `docs/SUMMER_OPERATIONS.md`.
- **Das ist keine künstliche Bremse.** Es gibt keine höheren Preise, keine Strafkosten, keine Steuern und keine Pflichtaufgaben. Die Nebensaison kostet nur einen gedämpften Stillstandsbetrieb. Sommerangebote und Sicherheitsanlagen sind neue, freiwillige Investitionen mit einem berechneten Nutzen.
- **Ausbaustufen:** 194 statt 156 (+38 aus 5 Sommerangeboten und 6 Sicherheitsanlagen; 10 Bauplätze, die Hochleistungs-Beschneiung ist ein Ausbau ohne Bauplatz). Im Vollausbau sind 439,0 Mio. CHF investiert (0.5.0: 378,0 Mio.).

### 7.2 Spieler ohne Autopilot (30 Tage)

| Strategie | 1 Tag | 7 Tage | 14 Tage | 30 Tage | komplett ausgebaut | 0.5.0 |
|---|---|---|---|---|---|---|
| Aktiv, immer online | 108, 581'984 | 173, 1'405'258 | 193, 794'942 | 194, 1'047'563 | **17 Tage 2 Std.** | 12 Tage 17 Std. |
| Alle 8 Std. 10 Min. | 64, 367'006 | 164, 1'257'433 | 193, 794'941 | 194, 1'047'564 | **18 Tage 8 Std.** | 13 Tage 16 Std. |
| Einmal täglich | 5, 18'356 | 126, 979'141 | 188, 782'611 | 194, 1'047'564 | **22 Tage** | 17 Tage |
| Einmal pro Woche | 5 | 5 | 51, 179'368 | 103, 748'267 | nicht in 30 Tagen | nicht in 30 Tagen (96/156) |
| Höchstpreis 150 % | 98 | 146 | 187 | 193 | 34 Tage 18 Std. | 18 Tage 19 Std. |
| Tiefstpreis 70 % | 100 | 175 | 186 | 194 | 17 Tage 18 Std. | 13 Tage 5 Std. |
| Kauft nie | 0, 10'934 | 0, 8'428 | 0, −576 | 0, 104 | – | – |

Zelle = gekaufte Stufen, Netto in CHF/Std. zum Zeitpunkt. Das Netto schwankt mit der Saison: Nach 14 Tagen ist Frühling (Mai), nach 30 Tagen Hochsommer.

- **Vollausbau 4–5 Tage später als in 0.5.0** (38 Stufen mehr, Jahresmittel tiefer). Die Bänder der Unit-Tests gelten weiter.
- **Höchstpreis 150 %:** Im ersten Sommer fehlt dem teuren Gebiet der Ruf für die letzte Gondelstufe. Im zweiten Winter erholt er sich, und der Ausbau wird nach 34 Tagen 18 Std. fertig. Der Test läuft dafür 50 statt 30 Tage (siehe Testbericht).
- **Kauft nie:** Der Spieler bleibt immer zahlungsfähig. Der tiefste Kontostand liegt bei 631 CHF, kurz nach dem Start. Im Frühling ist das Netto leicht negativ (−576 CHF/Std. bei 2,5 Mio. Guthaben), ein Bankrott ist ausgeschlossen. Der Unit-Test prüft das jetzt als «zahlungsfähig» statt «immer Gewinn» (siehe Testbericht P6.2).

### 7.3 Autopilot und Strategien über 3 Spieljahre (126 Tage)

Auszug (Besuche täglich; Werte: Stufen, Kontostand in Mio. CHF, investiert in Mio. CHF, Netto CHF/Std.):

| Spieler | 7 Tage | 14 Tage | 30 Tage | 60 Tage | 90 Tage | 126 Tage | voll ausgebaut |
|---|---|---|---|---|---|---|---|
| Manuell | 126 · 31 · 61 | 188 · 68 · 220 | 194 · 281 · 439 | 194 · 1'168 | 194 · 2'060 | 194 · 3'044 · 1'575'713 | 22 Tage |
| Ausgewogen | 135 · 73 · 30 | 151 · 248 · 63 | 164 · 661 · 110 | 165 · 1'659 | 165 · 2'643 | 165 · 3'743 · 1'780'689 | nie |
| Wachstum | 143 · 58 · 45 | 157 · 216 · 99 | 163 · 652 · 130 | 166 · 1'585 | 166 · 2'557 | 166 · 3'659 · 1'620'896 | nie |
| Nettogewinn | 136 · 73 · 34 | 157 · 235 · 101 | 163 · 679 · 127 | 167 · 1'659 | 167 · 2'668 | 167 · 3'793 · 1'797'876 | nie |
| Zufriedenheit | 147 · 43 · 55 | 165 · 200 · 112 | 169 · 640 · 140 | 172 · 1'579 | 172 · 2'555 | 172 · 3'660 · 1'623'888 | nie |
| **Vollständiger Gebietsausbau** | 176 · 10 · 100 | 192 · 95 · 275 | 194 · 436 · 448 | 194 · 1'505 | 194 · 2'567 | 194 · 3'750 · 1'885'302 | **22 Tage** |

Weitere Besuchsrhythmen (vollständige Tabellen im Testlauf):
- Alle 8 Std.: «Vollständiger Gebietsausbau» nach **20 Tagen**, manuell nach 18 Tagen 8 Std.
- Alle 3 Tage: «Vollständiger Gebietsausbau» nach **63 Tagen**, manuell nach 66 Tagen; die vier anderen Strategien enden bei 164–171 Stufen.

**Bewertung:**
- **Fünfte Strategie erfüllt ihren Zweck.** Nur «Vollständiger Gebietsausbau» erreicht alle 194 Stufen, in jedem Besuchsrhythmus. Sie investiert 448 Mio. und hat nach 3 Jahren trotzdem das höchste Netto (1,89 Mio. CHF/Std.), weil auch die Sommer- und Sicherheitsanlagen laufen. Die Unit-Tests `autopilot-phase06.test.ts` prüfen Vollausbau, Reserve, Erlaubnisse und «baut mehr als Nettogewinn».
- **Die vier Strategien aus 0.5.0 bauen weiterhin nicht alles.** Sie lassen 22–30 Stufen aus, die sich nach ihrer Amortisationsregel nicht rechnen. Das ist unverändert gewollt.
- **Keine dominante Strategie unter den Autopilot-Strategien:** Nach 3 Jahren (täglich) liegt der Wert (Kontostand + investiert) bei 3'820 Mio. (Wachstum), 3'835 Mio. (Zufriedenheit), 3'861 Mio. (Ausgewogen), 3'956 Mio. (Nettogewinn) und 4'199 Mio. (Gebietsausbau), also innerhalb von ≈ 10 %.
- **Autopilot gegen manuell:** Der manuelle Spieler ohne Manager kommt auf 3'483 Mio. Der Autopilot liegt 10–21 % darüber, vor allem durch Manager und Zusatzpersonal. Das bleibt unter der Grenze des Unit-Tests aus Phase 05 (höchstens doppelter Wert) und ist der gewollte Komfortvorteil.
- **Seltene Besucher** (alle 3 Tage) haben mit Autopilot nach 14 Tagen 128–161 statt 103 Stufen.
- **Manager-Kombinationen** (Ausgewogen, täglich, 30 Tage): Wert 726–771 Mio.; «alle Manager» vorne, «Betrieb» 6 % dahinter. Kein Set dominiert.

### 7.4 Wann gehen die Ausgabemöglichkeiten aus? (Auftrag §18)

| Spieler | letzte sinnvolle Investition | danach pro Spieljahr (42 Tage) |
|---|---|---|
| Manuell (aktiv, alle 8 Std., täglich) | Vollausbau nach 17–22 Tagen | + ≈ 1,2 Mrd. CHF ohne Verwendung |
| Autopilot «Vollständiger Gebietsausbau» | nach 20–22 Tagen (alle 3 Tage: 63 Tage) | + ≈ 1,4 Mrd. CHF |
| Autopilot, vier übrige Strategien | ab ≈ 30–60 Tagen (Stufenzahl bleibt stehen) | + ≈ 1,3 Mrd. CHF |

Zuwachs gemessen zwischen Tag 60 und Tag 126 (täglich), umgerechnet auf 42 Tage.

- Nach 3 Spieljahren besitzen alle Spieler, die täglich vorbeischauen, 3,0–3,8 Mrd. CHF.
- Nach dem Vollausbau gibt der Autopilot nur noch Kleinbeträge aus (Ersatz, Schulung; 0,4–1,0 Mio. in 3 Jahren). Bei seltenen Besuchen sind es 102,9 Mio., weil der Ausbau dort spät fertig wird.
- Veranstaltungen (12'000–45'000 CHF) und Personal (≈ 5'000 CHF/Std. Löhne) sind gegenüber ≈ 1,0–1,9 Mio. Netto/Std. bedeutungslos.
- **Folgerung:** Der Überschuss bleibt das strukturelle Thema des Endspiels. Phase 06 senkt das Jahresmittel um rund 10 % (Nebensaison) und verschiebt den Vollausbau um 4–5 Tage. Das Grundproblem löst erst ein neues Ziel für das Kapital. Die vorgeschlagene Lösung ist die Holding mit weiteren Gebieten (Phase 07, `docs/EXPANSION_ARCHITECTURE.md`). Künstliche Verteuerungen oder Strafkosten wurden bewusst nicht eingebaut (Auftrag §3).
