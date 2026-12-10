# Veröffentlichung und Updates – ALPINE EMPIRE

**Öffentliche Adresse (bleibt dauerhaft gleich):** https://jurian2023-eng.github.io/alpine-empire/

Das Spiel ist eine rein statische Web-App auf GitHub Pages. Es braucht kein Konto, keinen Server, keine kostenpflichtigen Dienste und keine Claude-App.

## Ablauf einer Veröffentlichung
1. Die Arbeit läuft auf einem Arbeitsbranch. Die CI (Unit-Tests, Build, Browser-Tests) muss grün sein.
2. Die Projektleitung gibt frei. Danach wird der Pull Request nach `main` gemergt.
3. Die Version in `package.json` wird erhöht und ein Git-Tag gesetzt, z. B. `v0.2.0-alpha`.
4. GitHub → **Actions** → **Deploy to GitHub Pages** → **Run workflow** (Branch `main`). Der Workflow startet nur manuell; ein Push veröffentlicht nichts automatisch.
5. Die Live-Adresse wird geprüft: Spielstart, Service Worker, Offline-Start.

## Warum Spielstände Updates überstehen
- **Gleiche Adresse, gleicher Speicher:** Spielstände liegen im `localStorage` des Browsers. Er gehört zur Herkunft `https://jurian2023-eng.github.io`. Solange Benutzername und Repository-Name gleich bleiben, findet jede neue Version den alten Spielstand. **Wird das Repository umbenannt oder verschoben, ändert sich die Adresse, und Spieler müssen ihren Spielstand exportieren und importieren.**
- Die Schlüssel tragen das Präfix `alpine-empire.`. Andere Projekte auf derselben github.io-Domain kommen sich damit nicht in die Quere.
- **Migration:** Jede Änderung am Spielstand-Format erhöht `SAVE_VERSION`. Alte Stände werden beim Laden über `save/migrations.ts` angehoben, mit Unit- und E2E-Tests. Ein Stand aus einer **neueren** Version wird nie überschrieben.
- **Keine doppelten Offline-Einnahmen:** Der Offline-Fortschritt berechnet sich nur aus `lastTickAt`. Direkt nach dem Laden wird gespeichert, deshalb führt ein Neuladen nicht zu einer zweiten Gutschrift. Bei mehreren Tabs schreibt nur der aktive Tab.
- **Sicherheitskopie:** Bei jedem Speichern bleibt eine Kopie des vorigen Stands erhalten. Ein beschädigter Hauptstand wird aufbewahrt, und das Spiel lädt die Kopie.

## Wie Updates beim Spieler ankommen (Service Worker)
- Jeder Build erzeugt `sw.js` mit einer eigenen Versionskennung, abgeleitet aus Paketversion und Inhalts-Hash. Ihr Cache enthält **genau die Dateien dieses Builds**.
- Der Browser prüft `sw.js` beim Start, bei jeder Rückkehr in die App und alle 30 Minuten (`updateViaCache: 'none'`, also am HTTP-Cache vorbei).
- Eine neue Version wird im Hintergrund installiert und **wartet**. Der Spieler sieht den Hinweis «Update verfügbar». Ein Tippen darauf speichert zuerst den Spielstand, aktiviert dann die neue Version und lädt die Seite einmal neu. Ohne Tippen wird die neue Version aktiv, sobald alle Fenster des Spiels geschlossen waren.
- Alte und neue Dateien werden **nie gemischt**: Die laufende Seite lädt auch nachgeladene Teile, etwa die 3D-Grafik, aus dem Cache ihrer eigenen Version.
- Beim Aktivieren werden alte `alpine-empire-*`-Caches gelöscht.
- Kein Update wird erzwungen, und keine Speicherung wird unterbrochen.

## Notfall: fehlerhafte Version zurücknehmen
Den letzten funktionierenden Commit auf `main` wiederherstellen (Revert) und den Deploy-Workflow erneut starten. Weil die Versionskennung vom Inhalt abhängt, erhalten Spieler die korrigierte Fassung über den normalen Update-Weg.
