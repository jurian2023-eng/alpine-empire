# Gerätetests auf echter Hardware

Hier stehen nur Ergebnisse, die auf echten Geräten beobachtet wurden – getrennt von automatisierten Browser-Tests (siehe `TEST_REPORT.md`).

## 1. iPhone 12 – iOS 18.7.8 – Safari – Version 0.2.1-alpha (Live-URL)

Durchgeführt von der Projektleitung über die öffentliche Adresse https://jurian2023-eng.github.io/alpine-empire/. Auf dem Gerät war wenig freier Speicher vorhanden.

| Punkt | Ergebnis |
|---|---|
| Seite öffnet sich, Spiel startet | **bestätigt** |
| 3D-Berge werden dargestellt | **bestätigt** |
| Wirtschaftsanzeigen aktualisieren sich, Kontostand steigt | **bestätigt** |
| Baumenü öffnet sich | **bestätigt** |
| Benutzeroberfläche grundsätzlich korrekt | **bestätigt** |
| Langzeitstabilität, FPS, Akkuverbrauch | nicht geprüft |
| Offline-Fortschritt, PWA-Installation, Wiederherstellung des Spielstands | nicht geprüft |
| Android, iPad | nicht geprüft |

### Befunde (in Phase 02.2/03 bearbeitet)

1. Gipfel wirken zu spitz, geometrisch und künstlich.
2. Pisten heben sich zu wenig vom umgebenden Schnee ab.
3. Gebäude und Lifte wirken in der Übersicht zu klein.
4. Das Baumenü verdeckt viel von der Welt.
5. Der Erklärtext oben im Baumenü ist teilweise abgeschnitten.
6. Widersprüchliche Erklärung beim Schlepplift-Ausbau: 588 → 756 P/h, +132 CHF/h Kosten, Gewinn −132 CHF/h, mit dem Hinweis „Bringt erst Gewinn, wenn mehr Kapazität vorhanden ist – sonst wachsen die Warteschlangen.“ Ursache: In dieser Lage war die **Nachfrage** der Engpass, nicht die Liftkapazität. Mehr Förderleistung bringt dann keinen einzigen zusätzlichen Gast, kostet aber Strom – der Hinweis nannte die falsche Ursache.

**Bearbeitung in 0.3.0-alpha:** Alle sechs Befunde sind umgesetzt, Nachweise in `docs/PROJECT_STATUS.md` (Abschnitt Phase 02.2). Die Befunde 1–3 sind optisch und nur in Container-Screenshots geprüft (`docs/screenshots/phase-03/`). Eine **Bestätigung auf dem iPhone 12 steht noch aus**.

### Empfohlene Prüfpunkte für 0.3.0-alpha auf dem iPhone 12 (nach Freigabe und Veröffentlichung)
1. Spielstand aus 0.2.1-alpha bleibt nach dem Update erhalten (Kontostand, Stufen).
2. Gipfel, Pisten und Grösse der Anlagen in der Übersicht wirken besser.
3. Baumenü: halbe Höhe, Pfeil zum Aufklappen, Einleitung vollständig lesbar; das Gebiet bleibt oberhalb sichtbar.
4. Finanzen: alle fünf Reiter, Diagramme antippen, Preis ändern und übernehmen.
5. Nach einigen Stunden Abwesenheit: Offline-Bericht und Verlauf gefüllt.

## 2. Versionen 0.3.0-alpha, 0.4.0-alpha und 0.5.0-alpha

**Kein Test auf echter Hardware.** Weder 0.3.0-alpha noch 0.4.0-alpha noch 0.5.0-alpha (live seit 2026-12-11, Phase 05.1) wurde auf einem echten iPhone, iPad, Mac oder Android-Gerät geprüft. Die Gerätetests bleiben ein eigener Abnahmepunkt des Auftraggebers. Alle Aussagen zu Safari stammen aus Playwright-WebKit unter Linux; das ist nicht gleichbedeutend mit iOS-Safari.

### Empfohlene Prüfpunkte für 0.4.0-alpha auf dem iPhone 12 (nach Freigabe und Veröffentlichung)
1. **Update von 0.3.0:** Hinweis «Neue Version verfügbar» erscheint. Nach «Speichern & aktualisieren» bleiben Kontostand, Stufen und Ticketpreis erhalten.
2. **Menü «Bauen»:** vier Reiter lesbar, Gruppen-Filter, Karten vollständig, Knöpfe gut treffbar.
3. **Bauplatz in der Welt antippen** (z. B. Restaurant neben der Talstation): Info-Fenster mit Kosten, Nutzen, Bauzeit; «Bauen».
4. **Baustelle sichtbar:** Kran und Fortschritt; nach einigen Minuten Fertigstellungs-Hinweis.
5. **Offline:** App schliessen, nach 20–30 Min. öffnen. Der Bericht nennt fertiggestellte Anlagen und laufende Projekte.
6. **Bildrate und Wärme** im voll ausgebauten Gebiet (Qualität Mittel und Niedrig); Akkusparmodus.
7. **2D-Ansicht im Hochformat:** Karte seitlich verschiebbar, Hotel-Bauplatz erreichbar.

### Empfohlene Prüfpunkte für 0.5.0-alpha auf dem iPhone 12 (nach Freigabe und Veröffentlichung)
1. **Update von 0.4.0:** Kontostand, Stufen, laufende Bauprojekte und ein ungelesener Offline-Bericht bleiben erhalten. Im Menü «Betrieb» (Management) ist nichts eingestellt; der Autopilot ist aus.
2. **Menü «Betrieb» (Management):** sechs Bereiche lesbar und per Daumen erreichbar; keine abgeschnittenen Zahlen in den Kacheln (Hoch- und Querformat).
3. **Personal einstellen und entlassen**, einen Manager einstellen, eine Weiterbildung starten.
4. **Autopilot:** CEO einstellen, eine Berechtigung einschalten, Autopilot einschalten. Nach 30 Min. stehen Entscheidungen im Protokoll.
5. **Offline mit Autopilot:** «auch offline entscheiden» einschalten, App mehrere Stunden schliessen. Danach erscheint der CEO-Bericht mit Betriebsergebnis, Investitionen und Gründen.
6. **Sichtbares Personal** in der 3D-Welt (Werkstatt, Skischule, Talstation); Bildrate im voll ausgebauten Gebiet.

### Empfohlene Prüfpunkte für 0.6.0-alpha auf dem iPhone 12 und iPad (nach Freigabe und Veröffentlichung)
0.6.0-alpha (Phase 06) ist **nicht veröffentlicht** und wurde **nicht auf echter Hardware** geprüft.
1. **Update von 0.5.0:** Kontostand, Stufen, Personal, Autopilot-Einstellungen und laufende Bauprojekte bleiben erhalten. Das Datum steht in der zweiten Dezemberhälfte. Die neuen Erlaubnisse «Sommerangebote», «Sicherheit» und «Veranstaltungen» sind aus.
2. **Wetter-Chip und Panel «Wetter und Saison»:** Chip in der Weltansicht antippen. Das Panel öffnet sich unter den Kennzahlen, scrollt und lässt sich schliessen. Die Prognose ist seitlich verschiebbar. Prüfen in Hoch- und Querformat.
3. **Jahreszeiten-Shader** (WebGL 2 auf iOS 18): Schneegrenze, grüne Wiesen im Sommer, Herbstfarben. Fehlt ein Effekt oder erscheint ein schwarzes Gelände, bitte mit Screenshot melden. Die Einstellung «Jahreszeiten darstellen» aus → immer Winter.
4. **Wettereffekte:** Schneefall, Regen, Nebel und Sturm sichtbar; Bildrate und Wärme bei Schneesturm (Qualität Mittel und Niedrig).
5. **Menü «Bauen»:** Gruppen «Sommer» und «Sicherheit»; Karten mit «Ø Jahr»-Prognose lesbar.
6. **Offline über mehrere Spieltage:** Die App 6–24 Std. schliessen. Danach zeigt der Bericht den Abschnitt «Wetter und Saison» mit Wettertagen, Schneefall und Sperren.
7. **2D-Ansicht** (WebGL aus): Saisonfarben und Wetter-Knopf vorhanden.

## 3. Referenzstand 0.4.0-alpha

- Veröffentlichter Merge-Commit: `f3716656` (PR #5, Deploy-Lauf 48780872279, `version.json` = `0.4.0-alpha-202c3749e7`).
- Sicherung des vorherigen Live-Stands 0.3.0-alpha vor dem Deploy: alle Dateien der Live-Seite als Archiv (lokal im Container, nicht im Repository). Das Pages-Artefakt des alten Deploy-Laufs liess sich nicht herunterladen (Download-Host in der Cloud-Umgebung gesperrt). Die gesicherten Dateien sind byte-identisch mit einem Neubau von `ae83f5e`.
- Echte Spielstände aus der Live-Version liegen als Testdaten in `tests/fixtures/` (`localstorage-save-0.4.0-alpha.json`, `export-0.4.0-alpha.json`). Sie werden in `migration-040.test.ts` und im E2E-Test «0.4.0 save → v5» geladen. Nur eine zufällige Sitzungs-ID, keine persönlichen Daten.

## 4. Referenzstand 0.3.0-alpha

- Veröffentlichter Merge-Commit: `ae83f5e` (PR #4, Deploy-Lauf 48730189306, `version.json` = `0.3.0-alpha-0e583e2f5b`).
- Echte Spielstände aus der Live-Version liegen als Testdaten in `tests/fixtures/`:
  - `localstorage-save-0.3.0-alpha.json` – der vom Spiel gespeicherte Eintrag
  - `export-0.3.0-alpha.json` – die Datei aus dem Export-Knopf
- Erzeugt mit Playwright-Chromium gegen die Live-Seite. Der Spielstand enthält nur eine zufällige Sitzungs-ID, keine persönlichen Daten.

## 5. Referenzstand 0.2.1-alpha

- Veröffentlichter Commit: `965164f` (Deploy-Lauf 48607027581, `version.json` = `0.2.1-alpha-aa3754e84d`).
- `main` mit Dokumentation: `e3eac1e`.
- Ein Git-Tag konnte aus der Cloud-Sitzung nicht angelegt werden (Tag-Push gesperrt); Tag/Release hat die Projektleitung zurückgestellt. Der Referenzstand ist über den Commit eindeutig wiederherstellbar: `git checkout 965164f`.
- Echte Spielstände aus der Live-Version liegen als Testdaten in `tests/fixtures/`:
  - `export-0.2.1-alpha.json` – Datei aus dem Export-Knopf.
  - `localstorage-save-0.2.1-alpha.json` – der vom Spiel selbst gespeicherte Eintrag.
  Beide werden in den Unit-Tests durch die aktuelle Migration geladen.
