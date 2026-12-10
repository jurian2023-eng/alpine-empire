# ALPINE EMPIRE – Game Design Document

**Untertitel:** Idle Ski Resort Manager · **Genre:** Idle Tycoon / Aufbau / Wirtschaftssimulation
**Sprache:** Deutsch (de-CH) · **Währung:** CHF · **Modus:** Singleplayer · **Stand:** Phase 02 (v0.2.0)

> Legende: ✅ implementiert · 🔜 geplant (spätere Phase)

## 1. Vision

Der Spieler übernimmt das kleine fiktive Skigebiet **Arvenalp** in den Schweizer Alpen und baut es schrittweise zu einem Wintersport-Imperium aus. Im Unterschied zu reinen Clicker-Spielen steht eine lebendige, sichtbare 3D-Welt im Zentrum: Gäste reisen an, stehen am Lift an, fahren Ski, Pistenraupen präparieren, Schneekanonen arbeiten. Der Spieler trifft Investitionsentscheidungen – die Betriebsabläufe laufen automatisch, auch während das Spiel geschlossen ist.

Grundsätze: keine Werbung, keine Echtgeldkäufe, keine erzwungenen Dauerklicks, keine Online-Pflicht nach dem Laden, keine kostenpflichtigen APIs.

## 2. Kern-Spielkreislauf (✅ Phase 01)

1. Gäste reisen automatisch an (Nachfrage hängt von Reputation, Marketing und Schnee ab).
2. Gäste kaufen Skipässe (und konsumieren am Kiosk).
3. Der Schlepplift transportiert Gäste – seine Förderleistung ist die erste Kapazitätsgrenze.
4. Gäste fahren auf der Anfängerpiste.
5. Das Gebiet erwirtschaftet Einnahmen.
6. Betriebskosten (Personal, Energie, Wartung, Marketing, Warenaufwand) werden laufend abgezogen.
7. Der Spieler investiert Gewinne in Ausbauten.
8. Neue Ausbauten werden durch Voraussetzungen freigeschaltet.
9. Kapazität, Attraktivität und Einnahmen steigen.
10. Der Kreislauf läuft automatisch weiter – online und offline.

## 3. Wirtschaftsmodell (✅ Phase 01)

Alle Raten gelten pro **realer Stunde**. Die Formeln liegen in `src/game/economy.ts`, die Konstanten in `src/game/config/balance.ts`.

| Grösse | Formel (vereinfacht) | Startwert |
|---|---|---|
| Liftkapazität | 420 × (1 + 0.4 × Stufe Lift) | 420 P./Std |
| Parkplatzkapazität | 700 × (1 + 0.45 × Stufe Parkplatz) | 700 /Std |
| Kapazität | min(Lift, Parkplatz) | 420 /Std |
| Nachfrage | 600 × (0.55 + Rep/100 × 0.9) × (1 + 0.22 × Marketing) × Schneefaktor | ≈ 460 /Std |
| Besucher | min(Nachfrage, Kapazität) | 420 /Std |
| Ticketpreis | 28 + 4 × Stufe Ticketkasse | CHF 28 |
| Ausgabenfaktor | 0.83 + 0.35 × Zufriedenheit | ≈ 0.98 |
| Umsatz pro Gast | (Ticketpreis + 6 × Stufe Kiosk) × Ausgabenfaktor | ≈ CHF 27 |
| Zufriedenheit | 0.45 + 0.05 × Pistenpflege + 0.2 × (Schneequalität − 0.5) + 0.015 × Kiosk − 0.012 × Ticketkasse − Stau | ≈ 42 % |
| Stau-Abzug | min(0.35, (Auslastung − 1) × 0.6) bei Nachfrage > Kapazität | ≈ 6 % |
| Reputation | nähert sich exponentiell (τ = 10 Min.) der Zufriedenheit × 100 an | 40 |
| Schneehöhe | nähert sich (τ = 5 Min.) dem Ziel an: Naturschnee (deterministische Wetterwelle 45 Min./17 Min.) + 9 cm × Schneekanonen | ≈ 52 cm |

**Spannungsfelder, die Entscheidungen erzeugen**

- Marketing erhöht die Nachfrage, ohne Kapazität entsteht aber Stau → Zufriedenheit und Reputation sinken.
- Die Ticketkasse erhöht den Preis, senkt aber leicht die Zufriedenheit.
- Schneekanonen kosten viel Energie, sichern aber Pistenqualität in schneearmen Phasen.
- Der Engpass wechselt im Spielverlauf zwischen Lift, Parkplatz und Nachfrage.

## 4. Ausbauten und Anlagen (✅ Phase 01 + 02)

| Ausbau | Wirkung pro Stufe | Max | Freischaltung | Sichtbar in der Welt |
|---|---|---|---|---|
| Schlepplift ausbauen | +40 % Förderleistung, schnelleres Seil | 10 | – | mehr Bügel, höhere Seilgeschwindigkeit |
| Pistenpräparation | +5 Pp. Zufriedenheit | 8 | – | Pistenraupe(n), deutlicheres Pistenmuster |
| Schneekanonen | +9 cm Ziel-Schneehöhe | 8 | Pistenpräparation 1 | Kanonen am Pistenrand mit Schneestrahl |
| Ticketkasse | +CHF 4 Ticketpreis | 10 | – | grösseres Kassenhaus, Drehkreuze, Glasdach |
| Kiosk an der Talstation | +CHF 6 Umsatz pro Gast, +1.5 Pp. Zufriedenheit | 10 | Schlepplift 2 | Kiosk, Sonnenschirme, Terrasse |
| Marketing | +22 % Nachfrage | 10 | Schlepplift 1 | Fahnen, Plakatwand |
| Parkplatz erweitern | +45 % Parkplatzkapazität | 10 | Marketing 1 | grösserer Parkplatz, mehr Autos |
| **4er-Sesselbahn Schwarzgrat** (Phase 02, Neubau) | Stufe 1: +1'100 P./Std, je weitere Stufe +380; +12 % Nachfrage (Attraktivität), +3 Pp. Zufriedenheit; Unterhalt CHF 210/Std je Stufe | 5 | Schlepplift 3 | Bauplatz → Stationen, Stützen, Seil, Sessel, Gäste; schnellere Fahrt je Stufe |
| **Blaue Piste Schwarzgrat** (Phase 02, Neubau, leicht) | +13 % Nachfrage, +CHF 3 Ticketpreis, +3.5 Pp. Zufriedenheit; Unterhalt CHF 140/Std je Stufe | 3 | Sesselbahn 1 | Pflöcke/Bauplatz → präparierte Piste mit blauen Markierungen, Flutlicht, Kanonen |

Kosten wachsen geometrisch (Faktor 1.55–1.7 pro Stufe; Sesselbahn 2.15, blaue Piste 2.6). Neubauten («Bauen» statt «Ausbauen») kosten CHF 9'500 bzw. 8'000. Jede Karte zeigt **vorher → nachher**, die Änderung der Betriebskosten und den **langfristigen Gewinn pro Stunde** (nach Einpendeln der Reputation). Badges markieren den aktuellen **Engpass** und den **besten Ertrag**.

## 5. Spieltempo (Balancing-Ziele, automatisiert geprüft)

Gemessen mit einem simulierten „effizienten Spieler“ (`tests/unit/balance.test.ts`):

- 1. Ausbau sofort möglich (Startkapital CHF 600 ≥ Liftausbau CHF 450).
- 2. Ausbau nach < 3 Min. (aktuell ≈ 46 Sek.).
- 10 Ausbauten nach < 45 Min. (aktuell ≈ 22 Min.).
- Sesselbahn als erste grössere Investition: gekauft nach 30 Min. bis 2 Std. (aktuell 1 Std. 21 Min.), blaue Piste danach (1 Std. 31 Min.).
- Vollausbau aller 74 Stufen erst nach > 5 Std. (aktuell 5 Std. 11 Min.; Phase 01: 66 Stufen nach ≈ 6 Std.). Die Sesselbahn steigert das Einkommen deutlich – das Tempo der späteren Phase ist für Phase 03 zu beobachten.
- Das Gebiet arbeitet für einen sinnvoll spielenden Spieler nie mit Verlust.

Hinweis: Mit Phase 02 ist der Inhalt nach einigen Stunden ausgeschöpft – Langzeitprogression folgt in Phase 07.

## 6. Offline-Fortschritt (✅)

- Beim Start wird die Zeit seit dem letzten simulierten Zeitpunkt (`lastTickAt`) mit derselben Simulation nachgerechnet (Schrittweite adaptiv, max. 20 000 Schritte).
- Limit: **24 Stunden** (konfigurierbar), Effizienz 100 % – keine Strafe für Abwesenheit.
- Zusammenfassung: vergangene Zeit, Besucher, Bruttoeinnahmen, Betriebskosten, Nettogewinn.
- Schutz: ungültige/zukünftige Zeitstempel → kein Fortschritt; Uhr zurückgestellt → kein Fortschritt, keine Strafe; nach Gutschrift wird sofort gespeichert → kein Doppel-Gutschreiben beim Neuladen; zweiter Tab wird pausiert.
- Ein im Hintergrund pausierter Tab (> 5 Min.) erhält beim Zurückkehren ebenfalls einen Bericht.

## 7. Spielstände (✅)

Automatisches Speichern alle 10 s, nach jedem Kauf, beim Verlassen/Verstecken der Seite. Versioniertes Format mit Prüfsumme, Backup des letzten gültigen Stands, Migrationen, Export/Import als JSON-Datei, Zurücksetzen nur mit Bestätigung. Lokal auf dem Gerät (kein Cloud-Sync in V1).

## 8. Benutzeroberfläche (✅ Phase 01 + 02)

- Spielwelt füllt den Bildschirm; UI als schwebende Ebenen.
- HUD: Kontostand, Netto/Std, Besucher/Std, Kapazität/Std (mit Auslastung), Schneehöhe (mit Trend), Reputation.
- Navigation: Skigebiet · Ausbau · Finanzen · Optionen. (🔜 Personal, Fahrzeuge, Forschung, Statistiken folgen mit ihren Systemen – keine leeren Platzhalter.)
- Statuszeile erklärt den aktuellen Engpass.
- Startbildschirm, 3-stufige Einführung, Tutorial-Hinweis bis zum ersten Kauf.
- Vollständig per Touch bedienbar; kein Hover nötig. Hoch- und Querformat.
- Phase 02: Anlagen in der Welt (und in der 2D-Ansicht) antippen → Info-Fenster mit Kennzahlen und Kauf/Ausbau; Ansichtswahl (4 Kamerapositionen); Uhr mit Umschalter «Immer Tag»; Hinweis «Neue Version verfügbar»; Diagnosebereich in den Optionen.

## 9. Visuelle Identität (✅ Phase 02 «Alpine World»)

Stilisiertes Low-Poly-3D, prozedural erzeugt: Berglandschaft mit Fels/Schnee-Färbung, Fichtenwälder, Chalet-Talstation mit warm beleuchteten Fenstern, Schlepplift mit Masten, Seil und umlaufenden Bügeln, Bergstation mit Hütte, Pistenmarkierungen, Gäste mit farbigen Jacken, Pistenraupe, Schneekanonen mit Partikeln, Schneefall, Fahnen, Parkplatz mit Autos, Hintergrund-Gipfelkranz und Himmel. Phase 02: glaubwürdiges Schweizer Bergpanorama (Gletscherhorn, Arvenhorn, Schwarzgrat) mit Graten und Felswänden, Taldorf Arvenalp mit Kirche und Chalets, Zufahrtsstrasse, 4er-Sesselbahn, blaue Piste, Tag-Nacht-Zyklus (rein optisch, Einnahmen laufen weiter). UI-Farben: dunkles Alpenblau, Eisblau, Schneeweiss, dezentes Gold. Eigenes SVG-Icon-Set und Wappen-Logo.

## 10. Langfristige Systeme (🔜)

Liftanlagen (weitere Sessellifte, Gondel, Pendelbahn, Verbindungsbahnen), Pisten (rot/schwarz, weitere blaue, Freeride, Snowpark, Nachtpisten), Fahrzeuge, Gebäude (Restaurant, Hotel, Skiverleih, Skischule, Wellness …), Personal, Wetter, spielrelevante Tageszeit (optional), Saisonalität, Forschung, Meilensteine, Errungenschaften, weitere Berge und Regionen, Zusammenschluss von Gebieten. Siehe `docs/ROADMAP.md`.
