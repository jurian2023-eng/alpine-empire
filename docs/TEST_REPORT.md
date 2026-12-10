# Testbericht – Phase 01

**Datum:** 2026-12-10 · **Version:** 0.1.0 · **Umgebung:** Cloud-Container (Linux, Node 22.23.5), Chromium headless (Playwright 1.63.0), WebGL über SwiftShader (Software-Rendering)

Alle hier genannten Ergebnisse wurden tatsächlich ausgeführt. Nicht Ausgeführtes ist ausdrücklich als solches markiert.

## 1. Zusammenfassung

| Prüfung | Befehl | Ergebnis |
|---|---|---|
| TypeScript (strict) | `npm run typecheck` | ✅ 0 Fehler |
| Unit-Tests | `npm test` | ✅ **51 / 51** bestanden (7 Dateien) |
| Browser-Tests (E2E) | `npm run test:e2e` | ✅ **48 / 48** bestanden (16 Tests × 3 Geräteprofile), Laufzeit 5.1 Min. |
| Production-Build | `npm run build` | ✅ erfolgreich |

## 2. Unit-Tests (Vitest 5.1.2)

| Datei | Tests | Inhalt |
|---|---|---|
| `economy.test.ts` | 9 | Startgebiet profitabel & Lift-Engpass, Besucher ≤ min(Nachfrage, Kapazität), Wirkung Lift/Ticket/Marketing, Stau senkt Zufriedenheit, Schneequalität, Naturschnee-Bereich, Konvergenz der Gleichgewichtsrechnung |
| `simulation.test.ts` | 6 | automatische Einnahmen, Betriebskosten, Unveränderlichkeit, Konsistenz 1 s vs. 10 s Schritte (< 1 %), ungültige Dauern (0, negativ, NaN, ∞), Reputationsdrift |
| `upgrades.test.ts` | 8 | IDs vollständig, steigende Kosten, Kauf zieht Geld ab, **nicht ausreichendes Guthaben**, Freischaltungen, Maximalstufe, jede Erweiterung hat messbare Wirkung, Lift/Pistenpflege/Ticketkasse lohnen sich ab Stufe 1 |
| `offline.test.ts` | 9 | 8 h Abwesenheit, Übereinstimmung mit Online-Simulation (< 1 %), **keine Doppel-Gutschrift**, negative Zeitdifferenz, ungültige Zeitstempel (NaN/0/−1/∞), ungültige aktuelle Zeit, **400 Tage → auf 24 h gekappt**, eigenes Limit, 24 h in < 500 ms |
| `save.test.ts` | 11 | Roundtrip, leeres Gerät, Speichern/Laden, **Backup bei defektem Hauptstand**, Prüfsumme erkennt Manipulation, **neuere Version wird nicht überschrieben**, **Migration v0 → v1**, Bereinigung ungültiger Werte, Müll-Eingaben, Zurücksetzen, Session-ID |
| `format.test.ts` | 3 | Schweizer Zahlenformat, Vorzeichen, deutsche Dauern |
| `balance.test.ts` | 5 | 1. Kauf sofort, 2. Kauf < 3 Min., 10 Käufe < 45 Min., kein Vollausbau in 3 Std., nie Verlust |

Balancing-Report (`npm run balance`, simulierter effizienter Spieler): Kauf #2 nach 46 Sek., #10 nach 22 Min., #20 nach 49 Min., #30 nach 1 Std. 25 Min., #60 nach 5 Std. 36 Min.; minimale Nettoeinnahmen CHF 11'778/Std.

## 3. Browser-Tests (Playwright, gegen Production-Build unter `/alpine-empire/`)

Geräteprofile (alle Chromium): **desktop** 1366×820 · **iphone** (iPhone-13-Emulation, 390×664 Viewport, Touch) · **ipad** (iPad gen 7, 810×1080, Touch). Jeder Test lief in allen drei Profilen.

| Bereich | Test | Ergebnis |
|---|---|---|
| Erststart | Startbildschirm → 3-stufige Einführung → Ausbau-Panel mit Tutorial-Hervorhebung, Startkapital | ✅ 3/3 |
| Automatische Einnahmen | Kontostand steigt nach 3.5 s, Netto positiv | ✅ 3/3 |
| Upgrade-Kauf | Stufe 0 → 1, Geld −450, Kapazität im HUD steigt | ✅ 3/3 |
| Nicht ausreichendes Guthaben | Knopf deaktiviert, „Fehlen …“, gesperrte Karte | ✅ 3/3 |
| Neuladen / Wiederherstellung | Kauf → Reload → Stufe bleibt erhalten | ✅ 3/3 |
| Offline-Fortschritt | 2 h Abwesenheit → Bericht „2 Std.“, Netto > CHF 10'000, Kontostand gutgeschrieben | ✅ 3/3 |
| Schutz vor Doppel-Gutschrift | erneuter Reload → kein Bericht, keine zweite Gutschrift | ✅ 3/3 |
| Uhr zurückgestellt | Zeitstempel in der Zukunft → kein Bericht, keine Gutschrift | ✅ 3/3 |
| Defekter Spielstand | Backup wird geladen, Hinweis angezeigt, defekter Stand aufbewahrt | ✅ 3/3 |
| Zweiter Tab | erster Tab pausiert („In einem anderen Fenster aktiv“) | ✅ 3/3 |
| 2D-Ansicht | 3D aus → SVG-Ansicht, Kauf funktioniert weiter | ✅ 3/3 |
| Kein WebGL | simuliert → automatischer 2D-Fallback mit Hinweis | ✅ 3/3 |
| 3D-Welt | Renderer läuft (> 10 Frames), > 5 Skifahrer, ≥ 10 Liftbügel | ✅ 3/3 |
| Grafikqualität | Wechsel auf „Niedrig“, Neuaufbau, Einstellung gespeichert | ✅ 3/3 |
| Zurücksetzen | „Abbrechen“ behält Stand, Bestätigung setzt zurück | ✅ 3/3 |
| Export/Import | Datei-Download, Zurücksetzen, Import stellt Stand wieder her | ✅ 3/3 |
| Responsive Layout | keine horizontale Überbreite, alle 6 KPIs sichtbar, Panel im Viewport und nicht über der Navigation | ✅ 3/3 |

Während der Entwicklung schlugen zwischenzeitlich 6 Läufe (2 Tests × 3 Profile) fehl. Ursache waren Fehler im **Testaufbau** (mehrdeutiger Button-Locator; injizierter defekter Spielstand wurde korrekterweise vom laufenden Tab beim Verlassen überschrieben). Beide Tests wurden korrigiert; der finale Lauf ist vollständig grün.

## 4. Visuelle Prüfung

Screenshots wurden mit Playwright erstellt und von mir gesichtet (siehe `docs/screenshots/`): Desktop 1280×800, iPhone 13 hoch, iPhone 13 quer, iPad hoch. Daraufhin korrigiert: Kamerawinkel (Gipfel/Himmel sichtbar), Walddichte, Felsfärbung, Schnee auf Dächern, Pistenkontrast, abgeschnittene KPI-Werte auf Smartphones, zweispaltige Karten im Querformat-Seitenpanel, Schildtext-Grösse.

## 5. Nicht durchgeführt / Einschränkungen

- **Keine Tests auf echten Geräten** (iPhone/iPad/Android/Mac/Windows). Mobile Safari und Android Chrome wurden **nicht** getestet; die Profile „iphone“/„ipad“ sind Chromium-Emulationen (Viewport, Touch, Pixeldichte), keine WebKit-Engine.
- **Keine Performance-Messung auf echter GPU.** Im Container läuft WebGL per Software (SwiftShader); dort gemessene Bildraten sind nicht aussagekräftig.
- Firefox/WebKit-Engines nicht getestet (nicht vorinstalliert).
- Keine Langzeit-Speicherlecktests (> 1 h Laufzeit im Browser).
