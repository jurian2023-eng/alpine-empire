# Langzeit-Balancing (0.4.0-alpha)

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
- **Nach dem Vollausbau gibt es weiterhin keine Verwendung für das Geld.** Das bleibt die wichtigste Design-Lücke. Vorschläge für die nächsten Phasen stehen in `docs/ROADMAP.md`: Personal und Manager über `EconomyModifiers` (Phase 05), Wetter (Phase 06), Expansion in neue Gebiete und Langzeitziele (Phase 07).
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
