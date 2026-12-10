# ALPINE EMPIRE – Technische Architektur

Stand: Phase 01 · Version 0.1.0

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
├──────────────────────────────┬───────────────────────────────┤
│ Simulation (rein, ohne DOM)  │ Rendering (Three.js)          │
│ src/game/                    │ src/render/                   │
│  economy.ts   Formeln        │  GameRenderer.ts  Szene/Loop  │
│  simulation.ts Zeitschritt   │  heightfield/layout Gelände   │
│  offline.ts   Offline-Calc   │  lift/piste/skiers/vehicles   │
│  upgrades.ts  Käufe/Preview  │  structures/scenery/effects   │
│  save/        Speichern      │  quality.ts  Qualitätsstufen  │
│  config/      Balancing      │                               │
└──────────────────────────────┴───────────────────────────────┘
```

**Strikte Trennung:** `src/game` importiert weder React noch Three.js noch DOM-APIs. Der Renderer liest nur Snapshots (`upgrades`, `economy`, `snowDepth`) und verändert den Spielzustand nie. Die Agenten (Skifahrer) sind rein kosmetisch; ihre Anzahl und die Liftbügel-Taktung werden aus der Ökonomie abgeleitet (Nachfrage > Kapazität ⇒ sichtbare Warteschlange).

## 3. Simulation

- `computeEconomy(state)` ist eine reine Funktion → identisch für Live-Betrieb, Offline-Berechnung und Upgrade-Vorschau.
- `stepMutable(state, dt)` integriert Geld/Besucher linear und Reputation/Schnee mit **exakter exponentieller Relaxation** (`1 − e^(−dt/τ)`) → stabil für beliebige Schrittweiten. Tests prüfen < 1 % Abweichung zwischen 1-s- und 10-s-Schritten.
- Wetter (Naturschnee) ist eine deterministische Funktion der Simulationszeit `simTime` → Offline-Ergebnis ist reproduzierbar.
- Live-Takt: `setInterval` 250 ms, rechnet immer bis `Date.now()` nach (keine Drift, kein Verlust bei gedrosselten Timern).

## 4. Offline-Fortschritt & Doppel-Gutschrift-Schutz

- Einziger Anker: `state.lastTickAt` (Wanduhr-Zeitstempel bis zu dem simuliert wurde).
- `computeOfflineProgress(state, now)` → simuliert `min(now − lastTickAt, 24 h)`, setzt `lastTickAt = now`.
- Nach dem Laden wird **sofort gespeichert**; ein erneutes Laden rechnet also nur die neue Differenz.
- Fälle: ungültiger Zeitstempel (NaN/0/∞) → keine Gutschrift, neu verankern; negative Differenz (Uhr zurückgestellt) → keine Gutschrift, keine Strafe; > 24 h → gekappt mit Hinweis; importierte Spielstände starten ab „jetzt“ (keine Gutschrift für das Dateialter).
- Mehrere Tabs: Jeder Tab hat eine Session-ID im Spielstand. Schreibt ein anderer Tab, wird der ältere Tab über das `storage`-Event pausiert („In einem anderen Fenster aktiv“) und überschreibt den Spielstand nicht mehr.

## 5. Spielstand-Format

```jsonc
{
  "format": "alpine-empire-save",
  "version": 1,               // Schema-Version → save/migrations.ts
  "appVersion": "0.1.0",
  "savedAt": 1765360000000,
  "sessionId": "s-…",
  "checksum": "a1b2c3d4",     // FNV-1a über JSON(state)
  "state": { /* GameState */ }
}
```

- Schlüssel: `alpine-empire.save` (Haupt), `.save.backup` (letzter gültiger Stand), `.save.corrupt` (aufbewahrter defekter Stand), `alpine-empire.settings`.
- Laden: Haupt → bei Fehler Backup (+ Hinweis) → sonst neues Spiel mit Hinweis. Ein Spielstand einer **neueren** Version wird nie überschrieben (Fehlerbildschirm).
- `normalizeState()` validiert jedes Feld, klemmt Werte und ergänzt fehlende Felder → neue Felder in späteren Versionen sind abwärtskompatibel.
- Migrationen: `MIGRATIONS[n]` hebt Rohdaten von Version n auf n+1 (Beispiel/Test: Prototyp-Format v0).

## 6. Rendering

- **Gelände:** `HeightField` sampelt eine analytische Höhenfunktion (Gauss-Gipfel + fBm-Rauschen, geglättet entlang Piste und Liftlinie) auf ein Raster. Das Mesh wird aus genau diesem Raster mit identischer Dreiecksteilung gebaut; `heightAt()` interpoliert exakt gleich → Objekte stehen exakt auf der Oberfläche. Farben pro Fläche anhand geglätteter Neigung (Fels/Schnee).
- **Instancing:** Bäume, Skifahrer (2 Meshes), Liftbügel, Pistenmarkierungen, Autos.
- **Dynamische Objekte:** Ticketkasse, Kiosk, Marketing, Parkplatz, Schneekanonen werden bei Stufenwechsel neu aufgebaut (selten, günstig).
- **Effekte:** Schneefall (Intensität folgt dem Schneehöhen-Trend), Kanonen-Partikel, goldener Ring als Kauf-Feedback, wehende Fahnen.
- **Qualitätsstufen** (`quality.ts`): Geländeauflösung, Baumanzahl, max. Skifahrer, Schatten (aus/1024/2048), Pixel-Ratio-Limit (1/1.5/2), Antialiasing, Partikelanzahl. Standard wird anhand Gerät (Touch, `deviceMemory`, Kerne) gewählt.
- **Akkuschonung:** Render-Loop pausiert automatisch bei verstecktem Tab (rAF), optionaler 30-FPS-Modus; Simulation tickt nur 4×/s.
- **Fehlerbehandlung:** WebGL-Erkennung vorab, `try/catch` um Renderer-Erstellung, `webglcontextlost` → automatischer Wechsel in die **2D-Ansicht** (SVG), die alle Ausbaustufen widerspiegelt. Three.js wird per dynamischem Import nachgeladen; UI und 2D-Ansicht funktionieren ohne.
- **Kamera:** OrbitControls mit Grenzen (Winkel, Zoom, Pan-Bereich), Touch: 1 Finger drehen, 2 Finger zoomen/verschieben; Distanz passt sich dem Seitenverhältnis an; „Ansicht zurücksetzen“-Knopf.

## 7. Responsive UI

- Mobile-first CSS, `env(safe-area-inset-*)` für Notch/Home-Indicator.
- Hochformat: Panels als Bottom-Sheet über der Navigation.
- Tablet/Desktop (≥ 760 px, Querformat): Panel rechts, Navigation weicht aus.
- Kleine Querformat-Handys: einzeiliges HUD, Navigation links, Panel rechts.
- Keine Hover-Abhängigkeit, Touch-Ziele ≥ 40 px, `prefers-reduced-motion` respektiert.

## 8. Build & Hosting

- `npm run build` → `dist/` (statisch, relative Pfade). Three.js als eigener Chunk, lazy geladen.
- `scripts/serve-dist.mjs` bedient `dist/` unter `/alpine-empire/` – identisch zur GitHub-Pages-Projekt-URL; die Browser-Tests laufen dagegen.
- `.github/workflows/ci.yml`: Typecheck, Unit-Tests, Build, Browser-Tests.
- `.github/workflows/deploy-pages.yml`: Veröffentlichung auf GitHub Pages – **nur manuell** (`workflow_dispatch`), bis die Projektleitung freigibt.
- PWA-Manifest + Icons vorhanden; ein Service Worker (echter Offline-Start) folgt bewusst später (siehe Roadmap), um Cache-Probleme während der aktiven Entwicklung zu vermeiden.

## 9. Verzeichnisstruktur

```
src/
  main.tsx, App.tsx
  app/        gameController.ts, store.ts, settings.ts
  game/       types.ts, state.ts, economy.ts, simulation.ts, offline.ts,
              upgrades.ts, format.ts, config/{balance,upgrades}.ts,
              save/{saveSystem,migrations,storage}.ts
  render/     GameRenderer.ts, heightfield.ts, layout.ts, noise.ts, path.ts,
              lift.ts, piste.ts, skiers.ts, vehicles.ts, structures.ts,
              scenery.ts, effects.ts, materials.ts, parts.ts, quality.ts
  ui/         components/, panels/, world/, styles/app.css
tests/
  unit/       economy, simulation, upgrades, offline, save, format, balance
  e2e/        game.spec.ts, helpers.ts
scripts/      serve-dist.mjs
public/       icon.svg, icon-192.png, icon-512.png, manifest.webmanifest, .nojekyll
docs/         Projektdokumentation
```

## 10. Erweiterungspunkte

- Neue Ausbauten: Eintrag in `config/upgrades.ts` + Wirkung in `economy.ts` + optionale Darstellung in `GameRenderer.sync()`.
- Neue Systeme (Personal, Fahrzeuge, Wetter …) erweitern `GameState` → Save-Version erhöhen, Migration ergänzen, `normalizeState()` erweitern.
- Mehrere Lifte/Pisten: `layout.ts` ist bereits datengetrieben (Punktlisten); Lift/Piste sind Klassen und mehrfach instanziierbar.
