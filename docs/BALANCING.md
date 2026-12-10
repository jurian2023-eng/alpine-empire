# Langzeit-Balancing (0.3.0-alpha)

Alle Zahlen stammen aus echten Simulationsläufen mit dem Spielcode. Online-Spiel läuft über `advance()`, Abwesenheiten über `computeOfflineProgress()` mit der 24-Std.-Grenze, Käufe über `purchaseUpgrade()`. Reproduzierbar mit:

```
npm run balance                                           # erste Stunden (effizienter Spieler, 10 Std.)
BALANCE_REPORT=1 npx vitest run tests/unit/longterm.test.ts --silent=false   # 10 Min. bis 28 Tage, 7 Strategien
```

Die Strategien kaufen immer die Empfehlung des Spiels, also den grössten langfristigen Gewinnzuwachs pro Franken (`recommendUpgrade`). Lohnt sich nichts mehr, kauft eine Komplettierer-Regel die günstigste verbleibende Stufe.

## 1. Die ersten Stunden (effizienter Spieler, immer online)

| Kauf Nr. | Zeitpunkt |
|---|---|
| 1 | sofort |
| 2 | 1 Min. |
| 5 | 9 Min. |
| 10 | 22 Min. |
| 20 | 47 Min. |
| 30 | 1 Std. 21 Min. |
| 40 | 2 Std. 44 Min. |
| 50 | 6 Std. 20 Min. |

- Sesselbahn: 59 Min.; blaue Piste: 1 Std. 9 Min.
- Netto nach 10 Std.: 331'718 CHF/Std.
- Netto ist nie negativ (Minimum 12'673 CHF/Std).

## 2. Strategien über 28 Tage

**Stufen** = gekaufte Ausbaustufen von 74 · **Netto** = CHF pro Stunde zum Zeitpunkt.

| Strategie | 10 Min. | 1 Std. | 8 Std. | 1 Tag | 3 Tage | 7 Tage | komplett ausgebaut |
|---|---|---|---|---|---|---|---|
| Aktiv, immer online | 5 Stufen, 20'301 | 22, 69'762 | 50, 310'007 | 57, 368'479 | 63, 468'945 | 74, 507'264 | **5 Tage 6 Std.** |
| Alle 8 Std. 10 Min. online | 5, 20'301 | 5, 20'301 | 5, 18'483 | 50, 290'896 | 62, 456'262 | 74, 507'264 | **6 Tage** |
| Einmal täglich 10 Min. | 5, 20'301 | 5 | 5 | 5, 16'054 | 57, 390'689 | 66, 489'799 | **7 Tage** |
| Einmal pro Woche | 5 | 5 | 5 | 5 | 5 | 5 (vor dem Besuch) | nicht innerhalb 28 Tagen (63/74 am Ende) |
| Aktiv, Höchstpreis 150 % | 3 | 13 | 59 (bei 10 Std.) | – | – | – | 8 Tage 10 Std. |
| Aktiv, Tiefstpreis 70 % | 4 | 19 | – | – | – | – | 5 Tage 16 Std. |
| Kauft nie | 0, 11'255 | 0 | 0, 10'998 | 0, 9'805 | 0, 10'490 | 0, 10'135 | – |

Die vollständigen Tabellen mit Kontostand, Gästen, Ruf und investiertem Kapital gibt der Befehl oben aus. Investiert sind im Vollausbau 55,25 Mio. CHF; Phase 02 lag bei 1,39 Mio.

## 3. Bewertung

- **Frühspiel (0–1 Std.)**: ein Kauf alle paar Minuten. Der Schlepplift ist zuerst der Engpass, danach die Nachfrage.
- **Mittelspiel (1 Std. bis 1 Tag)**: Sesselbahn, blaue Piste, Kiosk, Parkplatz. Der Engpass wechselt zwischen Liften, Parkplatz und Nachfrage.
- **Spätspiel (1–7 Tage)**: höhere Stufen kosten ab Stufe 4 zusätzlich ×2,2 je Stufe. Ihre Amortisation liegt bei Stunden bis Tagen und wird auf jeder Karte angezeigt.
- **Vollausbau**: nach 5–7 Tagen bei regelmässigem Spielen. Danach steigt nur noch der Kontostand, rund 507'000 CHF/Std.
- **Keine Strafe für Abwesenheit**: Einkommen läuft offline voll weiter (bis 24 Std. pro Abwesenheit). Es gibt keine täglichen Aufgaben, kein Netto unter null und keinen Verfall.
- **Preise**: Ein dauerhafter Höchstpreis verlangsamt den Ausbau um rund 60 %. Ein Tiefstpreis bringt mehr Gäste, aber weniger Gewinn. Der Standardpreis (100 %) liegt bei jedem Ausbaustand innerhalb von 10 % des besten Preises (Unit-Test).

## 4. Grenzen des aktuellen Inhalts – ehrlich

- Mit 9 Anlagen ist der Inhalt nach **etwa einer Woche** ausgebaut. Das Ziel „Wochen“ ist damit **nicht** erreicht, und es wäre nur durch künstliches Strecken zu erreichen, etwa durch Wartezeiten oder Preise ohne Gegenwert. Darauf haben wir bewusst verzichtet.
- Die Architektur für längere Progression ist vorbereitet:
  - Stufenmodell `config/progression.ts`, mit „Ferienregion“ als geplanter nächster Stufe
  - Spätspiel-Kostenskalierung `BALANCE.lateGame`
  - Gästegruppe „Erfahrene“, die erst mit roten/schwarzen Pisten wächst
  - `EconomyModifiers` für Manager/Personal
- Echte Wochen-Progression braucht neuen Inhalt (Phase 04+): weitere Lifte und Pisten, neue Gästegruppen-Angebote, Personal/Manager.
- Nach dem Vollausbau gibt es keine Verwendung für das Geld mehr. Das ist die wichtigste offene Design-Lücke.
