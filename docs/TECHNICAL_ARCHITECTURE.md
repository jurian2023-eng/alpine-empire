# ALPINE EMPIRE – Technische Architektur

Stand: Phase 02 · Version 0.2.0

## 1. Technologie-Entscheidungen

| Bereich | Wahl | Begründung |
|---|---|---|
| Sprache | **TypeScript 5.9** (strict) | Typsicherheit für Wirtschaftsformeln und Spielstände; TS 7 (native) bewusst noch nicht verwendet, da Tooling-Kompatibilität ungewiss. |
| Build | **Vite 8** (Rolldown) | Schnell, statischer Output, relative Basis `./` funktioniert in jedem Unterverzeichnis (GitHub Pages). |
| UI | **React 19** | Komponentenbasierte, touch-taugliche Oberfläche; nur für UI-Ebenen, nicht für die 3D-Szene. |
| 3D | **Three.js r187 (imperativ)** | Volle Kontrolle über Render-Loop, Instancing, Qualitätsstufen und Context-Loss. **React Three Fiber wurde geprüft und bewusst nicht eingesetzt**: Die Szene besteht fast nur aus prozeduralen, instanzierten Meshes mit eigenem Loop; R3F hätte eine zusätzliche Abstraktionsschicht und Reconciler-Overhead ohne Nutzen gebracht. |
| State | **Zustand 5** | Schlanker Store, Selektoren gegen unnötige Re-Renders, Subscribe-API für den Renderer ausserhalb von React. |
| Speicherung | **localStorage** (versioniert, Prüfsumme, Backup) | Kein Server nötig, synchron beim Schliessen nutzbar. |
| Tests | **Vitest 5** (Logik) + **Playwright 1.63** (Browser, gegen Production-Build) | Schnelle Unit-Tests der reinen Simulation; echte Browser-Tests inkl. WebGL (SwiftShader). |
| Hosting | statisch (GitHub Pages vorbereitet) | Kein Backend, keine Kosten. |

Keine Laufzeit-Abhängigkeiten ausser `react`, `react-dom`, `three`, `zustand` (alle MIT-Lizenz). Keine externen Fonts, Bilder oder APIs – alle Grafiken werden prozedural im Code erzeugt.

## 2. Schichten

```
┌──────────────────────────────────────────────────────────────┐
│ UI (React)  src/ui/**, src/App.tsx                           │
│   HUD · Navigation · Panels · Dialoge · 2D-Fallback          │
├──────────────────────────────────────────────────────────────┤
│ App-Schicht  src/app/                                        │
│   gameController.ts  – Uhr, Ticks, Speichern, Aktionen       │
│   store.ts           – Zustand-Store (Snapshots für UI/3D)   │
│   settings.ts        – Grafik-/Spieleinstellungen            │
│   pwa.ts / diagnostics.ts – Service Worker, Fehlerprotokoll  │
├──────────────────────────────┬───────────────────────────────┤
│ Simulation (rein, ohne DOM)  │ Rendering (Three.js)          │
│ src/game/                    │ src/render/                   │
│  economy.ts   Formeln        │  GameRenderer.ts  Szene/Loop  │
│  simulation.ts Zeitschritt   │  heightfield/layout Gelände   │
│  offline.ts   Offline-Calc   │  ropeway/lifts  Seilbahnen    │
│  upgrades.ts  Käufe/Preview  │  piste/skiers/vehicles        │
│  facilities.ts Anlagen-Info  │  village/structures/scenery   │
│  save/        Speichern      │  daylight/camera/effects      │
│  config/      Balancing      │  quality.ts  Qualitätsstufen  │
├──────────────────────────────┴───────────────────────────────┤
│ src/shared/timeOfDay.ts – rein optische Tageszeit (UI + 3D)  │
└──────────────────────────────┴───────────────────────────────┘
```

**Strikte Trennung:** `src/game` importiert weder React noch Three.js noch DOM-APIs. Der Renderer liest nur Snapshots (`upgrades`, `economy`, `snowDepth`) und verändert den Spielzustand nie. Die Agenten (Skifahrer) sind rein kosmetisch; ihre Anzahl und die Liftbügel-Taktung werden aus der Ökonomie abgeleitet (Nachfrage > Kapazität ⇒ sichtbare Warteschlange).

## 3. Simulation

- `computeEconomy(state)` ist eine reine Funktion → identisch für Live-Betrieb, Offline-Berechnung und Upgrade-Vorschau.
- `stepMutable(state, dt)` integriert Geld/Besucher linear und Reputation/Schnee mit **exakter exponentieller Relaxation** (`1 − e^(−dt/τ)`) → stabil für beliebige Schrittweiten. Tests prüfen < 1 % Abweichung zwischen 1-s- und 10-s-Schritten.
- Wetter (Naturschnee) ist eine deterministische Funktion der Simulationszeit `simTime` → Offline-Ergebnis ist reproduzierbar.
- Live-Takt: `setInterval` 250 ms, rechnet immer bis `Date.now()` nach (keine Drift, kein Verlust bei gedrosselten Timern).

### Phase 03 – Wirtschaftsanalyse
- `economy.ts` rechnet den Gästefluss je Gästegruppe (`config/guests.ts`): Nachfrage → Wartezeit-Abschreckung (gedämpfter Fixpunkt) → Parkplatz → Lift.
- `computeEconomy(state, mods)` akzeptiert `EconomyModifiers` (Nachfrage, Liftkapazität, Zufriedenheit, Kosten). Das ist die Andockstelle für künftiges Personal und Manager; heute immer `NO_MODIFIERS`.
- `analysis.ts` (rein) berechnet Prognosen: `forecastUpgrade` und `forecastPrice` im **eingeschwungenen Zustand** (Ruf am Fixpunkt, Durchschnittsschnee), mit LRU-Cache. Dazu kommen `recommendUpgrade`, `findEnabler` («lohnt sich nach …») und `investmentOverview`.
- `history.ts`: Verlauf in 15-Min.-Proben (max. 96) und Tagen (max. 14), ausgerichtet auf `simTime`. Er wird in `stepMutable` aufgezeichnet und ist deshalb online und offline identisch.
- `progression.ts` + `config/progression.ts`: Ausbaustufen des Gebiets mit Zielen.
- UI-Erklärtexte (`ui/explain.ts`) lesen nur diese Prognosen. Zahlen und Begründung stammen also aus derselben Rechnung.

### Phase 04 – Bauprojekte, Anlagen, Leistung
- `construction.ts` (rein) verwaltet Bauprojekte `{id, toLevel, cost, duration, progress}`.
  - Bautrupps arbeiten die Projekte der Reihe nach ab (2 bzw. 3); Fahrzeuge werden parallel geliefert.
  - `stepMutable()` teilt jeden Schritt an der nächsten Fertigstellung (`nextCompletionIn`), damit Einnahmen und Kosten exakt ab dann gelten.
  - `advanceConstructionOnly()` lässt die Trupps über die 24-Std.-Grenze hinaus arbeiten, ohne Einkommen.
- `siteStatus()` (`upgrades.ts`, rein) leitet den Zustand eines Bauplatzes ab: gesperrt, verfügbar, geplant, im Bau, in Betrieb, vollständig. «Fertiggestellt» blendet die UI aus den Spielereignissen der letzten 10 Min. ein.
- `milestones.ts` prüft nach jedem Schritt; ein Meilenstein wird mit seiner Simulationszeit genau einmal eingetragen.
- **Cache in `economy.ts`** (`levelStatics()`):
  - Ein-Eintrag-Cache für alle Werte, die nur von den Stufen abhängen. Schlüssel sind die **Werte** aller Stufen, nicht das Objekt; Stufen werden während einer Simulation im selben Objekt geändert.
  - Käufe, Fertigstellungen, Import, Migration und Neustart verwerfen den Cache dadurch automatisch.
  - Ausgegeben werden Kopien, damit Aufrufer den Cache nicht verändern können.
  - Ergebnis: 24 Std. offline im Median ≈ 215 ms statt ≈ 560 ms, mit bitgleichen Ergebnissen (`offline-perf.test.ts`).

### Phase 05 – Personal, Management, Autopilot
- `management.ts` (rein) verwaltet Zusatzpersonal, Manager, Weiterbildungen und Wartung. Konfiguration nur in `config/staff.ts`.
  - Alle Effekte laufen über `EconomyModifiers` (17 Kanäle). Sie werden je Kanal summiert und danach begrenzt, damit sie sich nicht vervielfachen.
  - Ohne Management (kein Zusatzpersonal, keine Manager, keine Weiterbildung, Plan «Standard») liefert `economyModifiers()` `NO_MODIFIERS`. Die Wirtschaft rechnet dann **bitgleich** wie 0.4.0.
  - Je Simulationsabschnitt: `managementStatics()` berechnet den unveränderlichen Teil (Modifikatoren, Wartungsbonus) einmal je Abschnitt zwischen zwei Ereignissen (Bauabschluss, Ende einer Weiterbildung, Autopilot-Entscheidung); `stepMutable` verwirft ihn danach (`StepCache`). `modifiersFrom()` ergibt dieselben Werte wie `economyModifiers()`. Jeder `advance()`-Aufruf beginnt leer, Spieleraktionen dazwischen werden also immer übernommen. Wer im Simulationsschritt neue Ereignisse einführt, die Stufen, Personal, Manager, Programme oder den Wartungsplan ändern, muss dort `cache.statics = null` setzen.
  - Die Modifikatoren werden in einem Ein-Eintrag-Cache gehalten (Schlüssel: Stufen, Personal, Manager, Programme, Plan, Zustand). `probeModifiers()` rechnet hypothetische Varianten ohne Cache.
- `autopilot.ts` (rein) trifft Entscheidungen über dieselben Aktionen wie der Spieler (`purchaseUpgrade`, `hireStaff`, `startTraining`) und dieselben Prognosen (`estimateAt`, `steadyFor`).
  - Zeitplan: `nextDecisionAt` und `nextOperationsAt` im Spielstand, feste Raster über `nextSlot()`. Ein Neuladen führt deshalb nichts doppelt aus.
  - `stepMutable()` teilt jeden Schritt an der nächsten Entscheidung, Fertigstellung und Weiterbildung. Offline läuft der Autopilot deshalb chronologisch und mit genau dem Geld, das zu diesem Zeitpunkt vorhanden war.
  - Offline entscheidet er nur mit der Berechtigung «auch offline entscheiden» und nur innerhalb der 24-Std.-Grenze. Jenseits davon laufen nur Bau und Weiterbildungen weiter.
  - Entscheidungs-Zwischenspeicher: Prognosen werden wiederverwendet, solange Ausbau, Personal, Preis und Strategie gleich bleiben. Die Annahmeregel mit dem aktuellen Geld läuft jedes Mal. Ergebnisse bitgleich mit und ohne Zwischenspeicher.
- Details: `docs/STAFF_MANAGEMENT.md`, `docs/AUTOPILOT.md`.

### Phase 06 – Kalender, Wetter, Schnee 2.0, Jahreswirtschaft
- `world.ts` (rein) ist die lebende Welt. Konfiguration nur in `config/world.ts`.
  - **Kalender:** `world.epoch` ist die Simulationszeit des 1. Dezember im Jahr 1. Ein Spieltag dauert 10'080 simulierte Sekunden, ein Jahr 360 Spieltage oder 42 Tage Echtzeit. `dayIndex()` rundet ganzzahlig, damit es auch nach Jahren keine Drift gibt.
  - **Wetter:** `weatherOn(seed, day)` ist eine reine Funktion aus Seed und Tag (Hash, keine Zufallsquelle). Die Prognose liest **dasselbe** Wetter, also trifft sie immer ein.
  - **Bedingungen des Tages:** `conditionsFor(world, day, upgrades, mods)` liefert Nachfrage-, Lift-, Pisten- und Stimmungsfaktoren. Sie werden einmal je Spieltag berechnet; `stepMutable` teilt jeden Schritt an der Tagesgrenze (`nextDayIn`).
  - **Schnee:** drei Zonen (Tal, Berg, Gipfel), je mit Neuschnee, gesetzter Decke und Kunstschnee. Die Gleichungen werden pro Schritt exakt gelöst; ein langer Schritt ist gleich vielen kurzen (Unit-Test). `state.snowDepth` ist der gewichtete Mittelwert und bleibt für ältere Programmteile erhalten.
- `computeEconomy(state, mods, cond)` nimmt die Tagesbedingungen als dritten Parameter. Die Wetterfaktoren wirken über eigene gedeckelte Kanäle und werden nicht mit den Manager-Kanälen multipliziert (`docs/WEATHER_SYSTEM.md`).
- **Prognosen und Autopilot** rechnen mit dem **Jahresmittel** aus vier Saison-Stützpunkten (`computeSteadyEconomy`). Ein ganzes Jahr kostet also vier Auswertungen, und das Wetter des Tages verzerrt keine Investitionsentscheidung.
- **Ruhige Schritte:** Ist der Ruf am Ziel und das Einkommen praktisch konstant (hochgerechnet < 0,2 % Änderung je Minute), darf `advance()` bis zu 60 Simulationssekunden auf einmal rechnen (`BALANCE.quietStep`). Tagesgrenzen, Fertigstellungen und Autopilot-Entscheidungen teilen den Schritt weiterhin exakt. Das macht die Offline-Berechnung ohne Autopilot ≈ 3–4-mal schneller (Testbericht P6.4). **Nicht bitgleich** mit 1-s-Schritten, anders als es `CLAUDE.md` für reine Optimierungen verlangt. Die ruhigen Schritte sind Teil des Phase-06-Simulationsmodells und für die 500-ms-Grenze nötig: Ohne sie braucht der Autopilot-Fall 578 ms. Gemessene Abweichung: Einnahmen ≤ 0,006 %, Ruf ≤ 0,001, Schnee 0. Bei Schwellenwerten kann der Autopilot eine Entscheidung eine Runde später treffen. `quiet-step.test.ts` sichert die Grenzen ab (Einnahmen < 0,01 %, gleiche Stufen); Details im Testbericht P6.4.
- **Veranstaltungen** (`planEvent`, `finishEvents`): Kosten bei Planung, Wirkung nur in ihren Spieltagen, Ruf genau einmal am Ende.
- **Offline-Bericht:** `report.world` sammelt Wettertage, Schneefall, Sperrtage und Anlässe in derselben chronologischen Simulation (`recordDay`).

## 4. Offline-Fortschritt & Doppel-Gutschrift-Schutz

- Einziger Anker: `state.lastTickAt` (Wanduhr-Zeitstempel bis zu dem simuliert wurde).
- `computeOfflineProgress(state, now)` → simuliert `min(now − lastTickAt, 24 h)`, setzt `lastTickAt = now`.
- Nach dem Laden wird **sofort gespeichert**; ein erneutes Laden rechnet also nur die neue Differenz.
- Fälle: ungültiger Zeitstempel (NaN/0/∞) → keine Gutschrift, neu verankern; negative Differenz (Uhr zurückgestellt) → keine Gutschrift, keine Strafe; > 24 h → gekappt mit Hinweis; importierte Spielstände starten ab „jetzt“ (keine Gutschrift für das Dateialter).
- **Update mit ungelesenem Bericht (ab 0.4.0):** Wird ein Update angewendet, bevor der Offline-Bericht geschlossen wurde, legt `installUpdate()` den Bericht in `sessionStorage` (`alpine-empire.pending-report`, nur dieser Tab). Die neue Version zeigt ihn an, wenn er zum selben Spiel gehört (`createdAt`) und höchstens 10 Min. alt ist. Er dient nur der Anzeige; die Gutschrift ist bereits im Spielstand, eine doppelte Auszahlung ist ausgeschlossen.
- Mehrere Tabs: Jeder Tab hat eine Session-ID im Spielstand. Schreibt ein anderer Tab, wird der ältere Tab über das `storage`-Event pausiert („In einem anderen Fenster aktiv“) und überschreibt den Spielstand nicht mehr.

## 5. Spielstand-Format

```jsonc
{
  "format": "alpine-empire-save",
  "version": 6,               // Schema-Version → save/migrations.ts (Phase 02: 1 → 2, Phase 03: 2 → 3, Phase 04: 3 → 4, Phase 05: 4 → 5, Phase 06: 5 → 6)
  "appVersion": "0.2.0",
  "savedAt": 1765360000000,
  "sessionId": "s-…",
  "checksum": "a1b2c3d4",     // FNV-1a über JSON(state)
  "state": { /* GameState */ }
}
```

- Schlüssel: `alpine-empire.save` (Haupt), `.save.backup` (letzter gültiger Stand), `.save.corrupt` (aufbewahrter defekter Stand), `alpine-empire.settings`, `alpine-empire.errors` (Fehlerprotokoll, max. 15 Einträge).
- Laden: Haupt → bei Fehler Backup (+ Hinweis) → sonst neues Spiel mit Hinweis. Ein Spielstand einer **neueren** Version wird nie überschrieben (Fehlerbildschirm).
- `normalizeState()` validiert jedes Feld, klemmt Werte und ergänzt fehlende Felder.
- Migrationen: `MIGRATIONS[n]` hebt Rohdaten von Version n auf n+1. **Phase 02:** v1 → v2 ergänzt `chairlift = 0` und `blue_piste = 0`. Ein Phase-01-Spielstand lädt mit allen Werten; beim nächsten Speichern wird er als v2 geschrieben, der v1-Stand bleibt als Backup (Unit-Test mit echtem Phase-01-Envelope, E2E-Test).
- **Phase 03:** v2 → v3 ergänzt `pricing.ticketFactor = 1` und `history = null` (wird leer angelegt). `normalizeState()` klemmt den Preisfaktor und verwirft defekte Verlaufseinträge. Echte 0.2.1-alpha-Spielstände (lokal gespeichert und Export) liegen in `tests/fixtures/` und werden in Unit- und E2E-Tests migriert.
- **Phase 04:** v3 → v4 ergänzt 21 neue Stufen (0), `construction.projects = []` und `milestones`. Bereits erfüllte Meilensteine werden still eingetragen, damit keine Flut von Meldungen kommt. `normalizeState()` verwirft defekte, doppelte und unmögliche Projekte. Echte 0.3.0-alpha-Spielstände (lokal und Export, aus der Live-Version) liegen in `tests/fixtures/` und werden in `migration-030.test.ts` und E2E geladen.
- **Phase 05:** v4 → v5 ergänzt `management`. `normalizeState()` legt es neutral an: kein Zusatzpersonal, keine Manager, Wartungsplan «Standard», Zustand 90 %, Autopilot aus, Investitionsberechtigungen aus. Für bestehende Spieler entstehen dadurch keine neuen Kosten. Echte 0.4.0-alpha-Spielstände liegen in `tests/fixtures/` und werden in `migration-040.test.ts` und E2E geladen.
- **Phase 06:** v5 → v6 ergänzt `world` (Seed, Kalender-Epoche, Schneezonen, Veranstaltungen), 11 neue Stufen (0), drei neue Autopilot-Erlaubnisse (aus) und die Einnahmenzeile «Veranstaltungen» im Verlauf.
  - Der Kalender eines alten Spielstands beginnt am ersten ruhigen Tag ab dem 16. Dezember (`calendarStartDay`), wie bei einem neuen Spiel.
  - Die Schneezonen werden aus der gespeicherten Schneehöhe verteilt.
  - `normalizeState()` klemmt Schnee, Seed und Anlässe und verwirft unmögliche Anlässe.
  - Echte 0.5.0-alpha-Spielstände (lokal und Export) liegen in `tests/fixtures/` und werden in `migration-050.test.ts` und E2E geladen.
- **Speicher voll** (`QuotaExceededError`): Zuerst wird das Backup geopfert, damit der aktuelle Stand passt; gelingt auch das nicht, erscheint eine klare Meldung mit Export-Empfehlung, und der Fehler wird protokolliert. Nach dem ersten erfolgreichen Speichern wird `navigator.storage.persist()` angefragt (Schutz vor automatischer Löschung, sofern der Browser zustimmt).

## 6. Rendering (Phase 02 – «Alpine World»)

- **Gelände 2.0** (`layout.ts`, `heightfield.ts`): Analytische Höhenfunktion aus Talprofil, benannten Gipfeln mit drei Graten (Gletscherhorn, Arvenhorn, Schwarzgrat), Verbindungsgraten (glattes Maximum), ferneren Ketten (Ridged-Noise) und höhenabhängigem Detail mit Domain-Warp. Pisten-, Lift-, Ziehweg- und Strassenkorridore sowie Bauplätze werden geglättet bzw. abgeflacht. Das indizierte Mesh hat weiche Normalen; **Fels wird im Shader pro Pixel** aus der Neigung + Rauschen eingeblendet (statt pixeliger Einfärbung pro Dreieck), Schnee bleibt auf Simsen. Ein **Horizontring** setzt nahtlos am Rand an. `heightAt()` interpoliert exakt wie das Mesh → Objekte stehen auf der Oberfläche.
- **Taldorf** (`village.ts`): Chalets mit Schneedächern und warmen Fenstern, Kirche, Pistenfahrzeug-Garage, Zufahrtsstrasse mit Abzweigungen, Fusswege, Zäune, Wegweiser, Strassenlampen, Ortsschild. Dekoration ist von Anlagen getrennt (eigene Gruppe, nicht antippbar, kein Einkommen). Statische Teile werden pro Material zu wenigen Draw Calls zusammengeführt (`merge.ts`).
- **Seilbahn-Architektur** (`ropeway.ts`, `lifts.ts`): `RopeLoop` bewegt Fahrzeuge (Carrier) auf einer geschlossenen Bahn; Gäste halten eine **Referenz auf ihren Carrier** (Bügel/Sessel) statt einer eigenen Position → kein Versatz mehr nach Upgrades (Phase-01-Fehler behoben). Die Anzahl Carrier wird nur auf der leeren Rückfahrt angepasst. `LiftRig` ist die gemeinsame Schnittstelle von Schlepplift und **4er-Sesselbahn** (Tal-/Bergstation, automatisch platzierte Stützen, Seil, instanzierte Sessel, Ein-/Ausstieg) und ist für künftige Gondeln offen.
- **Pisten/Skifahrer:** Pisten als Bänder mit Markierungen in Pistenfarbe (Schweizer Norm: blau = leicht; Übungsgelände grün), Präparierungsmuster und Flutlicht. Skifahrer: instanziert (stehend/sitzend je 3 Meshes, Kleidung pro Instanz gefärbt), Phasen Anreise → Warteschlange → Liftfahrt → Ausstieg → Ziehweg → Abfahrt mit Kurven, Geschwindigkeit nach Gefälle und Abstand → Abreise; Liftwahl nach Wartezeit. Sichtbare Anzahl = Gäste / Massstab (plausibel, aber reduziert).
- **Fahrzeuge:** Pistenraupen fahren Präparationsrouten (nachts mit Scheinwerfern), Schneekanonen schwenken mit Partikeln, Autos fahren auf der Strasse, Parkplatzbelegung folgt den Besuchern.
- **Tag-Nacht-Zyklus** (`daylight.ts`, `shared/timeOfDay.ts`): 24 Minuten pro Tag, Keyframes Nacht/Morgen/Tag/goldene Stunde/Dämmerung für Himmel, Nebel, Sonne/Mond, Hemisphärenlicht und Belichtung; nachts leuchten Fenster, Stationen, Lampen (`litMat`-Registry + additive Glow-Punkte), Sterne. **Rein optisch** – die Simulation kennt keine Tageszeit (Unit-Test prüft das). Option «Immer Tag».
- **Kamera** (`camera.ts`): MapControls – 1 Finger/Maus links verschieben, 2 Finger Pinch-Zoom + begrenzte Drehung (±60°), Mausrad zoomt zum Cursor; Grenzen für Ziel, Abstand und Neigung, Kamera nie im Gelände. Vier Ansichten mit weichen Kamerafahrten (Gesamtgebiet, Talstation & Dorf, Schlepplift & Piste, Sesselbahn). Jede Benutzereingabe bricht eine Fahrt ab.
- **Antippen:** Tap-Erkennung (≤ 10 px Bewegung, ≤ 500 ms, kein Mehrfinger-Gesten) + Raycast gegen unsichtbare Auswahlkörper (`userData.facility`), Verdeckung durch Berge wird berücksichtigt. Ein goldener Ring markiert die Auswahl. Das Info-Fenster (`FacilitySheet`) zeigt Name, Typ, Stufe, Kapazität, Betriebskosten, Nutzen, Ausbaukosten und Verbesserung; der Kaufknopf ist die ersten 450 ms gesperrt, damit der öffnende Tap nichts kauft.
- **Qualitätsstufen** (`quality.ts`): Geländeauflösung (120/160/200), Bäume, Felsen, Sterne, Skifahrer, Verkehr, Schatten, Pixeldichte (1/1.5/2), Antialiasing, Partikel. Zusätzlich **dynamische Auflösung**: fällt die Bildrate unter 40 % des Ziels, sinkt die Renderauflösung schrittweise bis 60 % und erholt sich bei Reserve.
- **Fehlerbehandlung:** Vorab-Erkennung **WebGL 2** (Three.js r187 rendert nur noch mit WebGL 2) – sonst automatisch 2D. `try/catch` um die Renderer-Erstellung, `webglcontextlost` → 2D-Ansicht. Three.js wird per dynamischem Import nachgeladen.
- **Debug-Schnittstelle** `window.__alpine` (für Tests/Diagnose): `info()` (Frames, FPS, Draw Calls, Dreiecke, Kamera …), `breakdown()`, `setView()`, `setTimeOfDay()`, `select()`, `project()`, `pickAt()`. Verändert keinen Spielzustand ausser der Auswahl über den regulären Controller.

### Phase 04 – Resort-Ausbau
- `expansion.ts` (`ResortExpansion`) besitzt alles Baubare:
  - drei neue Seilbahnen (`RopeLoop`/`LiftRig`: 4er- und 6er-Sessel, Gondelkabinen)
  - drei Pisten und elf Gebäude
  - Bauplätze und Baustellen (Absteckung, Kran, Material, Fortschritt)
  - Motorschlitten und Servicefahrzeug
  - Er liest Snapshots (`upgrades`, `projects`) und verändert keinen Spielzustand.
- Bauplätze liegen in `layout.ts`. `layout.test.ts` prüft, dass sie Pisten, Lifttrassen, Strassen, Wege, Dorfhäuser und einander nicht berühren.
- **Auswahlflächen:** Freie Bauplätze haben flache Auswahlflächen (1,2 m), gebaute und im Bau befindliche 7 m hohe (`updateSiteProxies`). So trifft ein Antippen der Talstation nicht den freien Platz daneben.
- **Zusammenführen statischer Modelle** (`merge.ts`):
  - Gleichfarbige `MeshStandardMaterial` werden pro Rauheit, Metallanteil und Flat-Shading in ein Mesh mit Vertex-Farben gebacken (`vertexColorMat`).
  - Leuchtende (`userData.lit`), texturierte, transparente und markierte Materialien bleiben getrennt.
  - Draw Calls im Vollausbau 932 → 369 (Hoch), 531 → 238 (Niedrig).
- **Dynamische Auflösung:** Der Auflösungsschritt findet vor dem Zeichnen statt. Vorher leerte die Grössenänderung die Zeichenfläche bis zum nächsten Bild (Flackern).
- **Kein geometrisches LOD.** Die Last wird über Instancing, Zusammenführen, Qualitätsstufen und dynamische Auflösung begrenzt.
- **2D-Ansicht im Hochformat:** Die Karte ist breiter als der Bildschirm und seitlich verschiebbar, zentriert auf das Tal.

### Phase 06 – Jahreszeiten und Wetter
- `season.ts`: Die Jahreszeiten ändern nur **Farben im Shader**. `seasonize(material, mode)` hängt einen kleinen Block an `onBeforeCompile` (Modi: Gelände, Objekt, Schnee, Baum, Boden). Alle Materialien teilen dieselben Uniforms (Schneegrenze, Wiese, Trockenheit, Herbstfärbung, Aper-Anteil).
  - Keine zusätzliche Geometrie, keine Texturen, keine zusätzlichen Draw Calls je Material.
  - `customProgramCacheKey` trennt die Modi: je Modus und Grundmaterial eine eigene Shader-Variante, die einmal kompiliert wird.
- Die Schneegrenze folgt der **simulierten** Schneehöhe der drei Zonen (`WorldLook` aus `worldLook()`). Die Darstellung zeigt also, was die Wirtschaft rechnet.
- Wetter: Schneefall oder Regen in einem Volumen vor der Kamera, Nebeldichte und Sturmhimmel nach Wetterart. Beschneiungsfahnen laufen nur, wenn die Schneekanonen laut Simulation laufen. Pistenfahrzeuge erscheinen nur bei offenen Pisten, Skifahrer im Anteil der Skigäste.
- Einstellung «Jahreszeiten darstellen» (`seasonLook`: automatisch oder immer Winter): rein optisch, ohne Einfluss auf die Simulation.
- 10 neue Bauplätze in `layout.ts` (Überschneidungstest erweitert) mit prozeduralen Modellen in `buildings.ts`.
- Gemessen (Testbericht P6.4): Draw Calls im Vollausbau 0.5.0 373 → 0.6.0 430 (Hoch); die 29 zusätzlichen Draw Calls stammen von den 10 neuen Bauplätzen und Anlagen.
- 2D-Ansicht: dieselbe Saisonlogik als Farbpalette (`seasonColors`) und dasselbe Wetter-Panel.

## 7. Responsive UI

- Mobile-first CSS, `env(safe-area-inset-*)` für Notch/Home-Indicator.
- Hochformat: Panels als Bottom-Sheet über der Navigation.
- Tablet/Desktop (≥ 760 px, Querformat): Panel rechts, Navigation weicht aus.
- Kleine Querformat-Handys: einzeiliges HUD, Navigation links, Panel rechts.
- Keine Hover-Abhängigkeit, Touch-Ziele ≥ 40 px, `prefers-reduced-motion` respektiert.

## 8. Build, Offline-Start & Hosting

- `npm run build` → `dist/` (statisch, relative Pfade). Three.js als eigener Chunk, lazy geladen. Build-Target `es2020` (Safari ≥ 14 syntaktisch; tatsächliche Mindestanforderung siehe §11).
- **Service Worker** (`pwa/sw.template.js`, erzeugt vom Vite-Plugin in `vite.config.ts`): Precache-Liste = alle Dateien genau dieses Builds (inkl. Three.js-Chunk, Icons, Manifest). Cache-Name `alpine-empire-<version>-<inhalts-hash>`; jede Änderung ergibt einen neuen Cache. Cache-first für eigene Dateien, Navigation liefert das gecachte `index.html` dieses Builds. Installation mit `cache: 'reload'` (umgeht HTTP-Cache).
- **Updates:** Registrierung nur im Produktions-Build, in sicherem Kontext, mit `updateViaCache: 'none'`; Prüfung beim Sichtbarwerden und alle 30 Min. Eine neue Version installiert sich im Hintergrund und **wartet**. Hinweis «Neue Version verfügbar» → «Speichern & aktualisieren» speichert, aktiviert per `SKIP_WAITING` und lädt einmal neu. Alte Caches werden erst beim Aktivieren gelöscht → keine Vermischung alter und neuer Dateien, kein erzwungener Reload während des Speicherns. Spielstände liegen in localStorage und sind vom Cache unabhängig.
- **Fehlerhafte Installationen:** Scheitert `cache.addAll`, bleibt die alte Version aktiv (Install schlägt fehl, nichts wird ersetzt). Ohne Service Worker (z. B. in Sandbox-iframes) läuft das Spiel normal, nur nicht offline; der Fehler wird protokolliert.
- **Boot-Watchdog** (Inline-Script in `index.html`, ES5): sammelt frühe Fehler; ist das Spiel nach 15 s nicht gestartet, erscheint statt eines leeren Bildschirms ein Hinweis mit Fehlertext und «Neu laden». `nomodule`-Hinweis für sehr alte Browser. Fehler landen im Protokoll und sind unter *Optionen → Diagnose* einsehbar/kopierbar (WebGL 2, Speicher, Offline-Bereitschaft, Standalone, User-Agent).
- `scripts/serve-dist.mjs` bedient `dist/` unter `/alpine-empire/` (wie GitHub Pages, inkl. `max-age=600`); Test-Hook: Cookie `ae_sw_rev=N` simuliert eine neue Version des Service Workers.
- `.github/workflows/deploy-pages.yml`: Veröffentlichung auf GitHub Pages – **nur manuell** (`workflow_dispatch`), bis die Projektleitung freigibt. Das Spiel hängt nicht von der Claude-Artifact-Laufzeit ab.

## 9. Verzeichnisstruktur

```
src/
  main.tsx, App.tsx
  app/        gameController.ts, store.ts, settings.ts, pwa.ts, diagnostics.ts
  game/       types.ts, state.ts, economy.ts, simulation.ts, offline.ts,
              upgrades.ts, facilities.ts, format.ts, analysis.ts, history.ts,
              progression.ts, operations.ts, construction.ts, milestones.ts,
              management.ts, managementText.ts, autopilot.ts,
              config/{balance,upgrades,guests,progression,resort,staff}.ts,
              save/{saveSystem,migrations,storage}.ts
  shared/     timeOfDay.ts
  render/     GameRenderer.ts, camera.ts, daylight.ts, heightfield.ts, layout.ts,
              noise.ts, path.ts, ropeway.ts, lifts.ts, piste.ts, skiers.ts,
              vehicles.ts, village.ts, structures.ts, scenery.ts, effects.ts,
              materials.ts, merge.ts, parts.ts, quality.ts
  ui/         components/ (u. a. FacilitySheet, Chart), panels/, world/, metrics.ts, explain.ts, styles/app.css
pwa/          sw.template.js
tests/
  unit/       economy, simulation, upgrades, facilities, offline, save, format, balance, robustness,
              guests, analysis, history, progression, migration-021/030/040, offline-periods, longterm,
              construction, phase04, layout, merge, offline-perf, management, autopilot,
              autopilot-perf, longterm-autopilot
  fixtures/   echte 0.2.1-, 0.3.0- und 0.4.0-alpha-Spielstände
  support/    strategies.ts (Langzeit-Strategien), autopilotPlayer.ts (Spieler mit Autopilot)
  e2e/        game.spec.ts (Phase-01-Regression), phase02–05.spec.ts, live.spec.ts, helpers.ts
scripts/      serve-dist.mjs, capture-screenshots.mjs, capture-ui-phase03.mjs
public/       icon.svg, icon-192/512.png, icon-maskable-512.png, apple-touch-icon.png, manifest.webmanifest
docs/         Projektdokumentation
```

## 10. Erweiterungspunkte

- Neue Ausbauten/Anlagen: `config/upgrades.ts` (`kind: 'upgrade' | 'facility'`) + Wirkung in `economy.ts` + `PRIMARY` in `ui/metrics.ts` + Anlage in `game/facilities.ts` + Darstellung in `GameRenderer.sync()` und `FallbackView.tsx`.
- Neue Lifte (z. B. Gondelbahn): `LiftRig` implementieren (Carrier-Geometrie, Stationen) und in `layout.ts` eine Trasse ergänzen; `RESORT_ZONES`/`FUTURE_CORRIDORS` markieren künftige Erschliessungsgebiete und Verbindungen zwischen den Bergen.
- Neue Anlagen ab Phase 04: datengetrieben in `config/resort.ts` (siehe `docs/HANDOVER.md`, «Typische Erweiterung»). Stufenabhängige Wirtschaftswerte gehören in `levelStatics()`.
- Personal (Phase 05): neue Gruppe, neuer Manager oder neues Programm in `config/staff.ts`; neuer Effekt nur als Kanal in `EconomyModifiers` mit Obergrenze.
- Autopilot: neue Strategie in `AUTOPILOT.strategies`; neue Entscheidungsart als Kandidat in `autopilot.ts` mit eigener Berechtigung.
- Neue Systeme erweitern `GameState` → Save-Version erhöhen, Migration ergänzen, `normalizeState()` erweitern.

## 11. Browser-Kompatibilität (Ziel: iOS/iPadOS 18)

| Merkmal | Anforderung | Verhalten ohne |
|---|---|---|
| ES-Module, ES2020 | Safari ≥ 14 | `nomodule`-Hinweis |
| WebGL 2 (3D) | Safari ≥ 15 | automatische 2D-Ansicht |
| WebGPU | **nicht verwendet** | – |
| Service Worker / Cache API | Safari ≥ 11.1 (sicherer Kontext) | Spiel läuft, aber nicht offline |
| localStorage | überall; privat/gesperrt möglich | Spiel läuft ohne Speicherung (Hinweis) |
| `navigator.storage.persist` | optional | wird übersprungen |

Bekannte Safari-Eigenheiten: Eine zum Home-Bildschirm hinzugefügte Web-App hat **eigenen, getrennten Speicher** (Spielstand ggf. per Export/Import übertragen). Safari kann Website-Daten nach längerer Nichtnutzung löschen (ITP) – Export bleibt die sichere Sicherung. Abhängigkeiten (`react` 19, `react-dom` 19, `zustand` 5, `three` r187) unterstützen laut eigener Angabe aktuelle Safari-Versionen; Three.js benötigt WebGL 2.
