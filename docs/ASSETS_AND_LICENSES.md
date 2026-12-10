# Assets & Lizenzen

## Grafiken, Modelle, Icons
Alle visuellen Inhalte von ALPINE EMPIRE werden **im Projekt selbst erzeugt**:

- 3D-Gelände (inkl. Fels-Shader), Bäume, Dorf (Chalets, Kirche, Garage), Strassen, Schlepplift, Sesselbahn, Pistenraupen, Schneekanonen, Gäste, Autos, Himmel, Sterne, Tageslicht-Verläufe: prozedural im Code (`src/render/`).
- Texturen (Pistenmuster, Schilder, Schneeflocken): zur Laufzeit per Canvas gezeichnet.
- Logo/Wappen und Icon-Set: eigene SVG-Pfade (`src/ui/components/Icon.tsx`, `public/icon.svg`); PNG-Icons (inkl. `apple-touch-icon.png` und `icon-maskable-512.png`, Phase 02) wurden aus diesem SVG gerendert.
- Schriften: Systemschriften des Geräts – keine Web-Fonts eingebunden.

Es werden **keine externen Bild-, Modell-, Audio- oder Font-Assets** verwendet.

## Software-Abhängigkeiten (Laufzeit)
| Paket | Lizenz |
|---|---|
| react, react-dom | MIT |
| three | MIT |
| zustand | MIT |

Entwicklungswerkzeuge (Vite, Vitest, TypeScript, Playwright, @vitejs/plugin-react) sind nicht Teil des ausgelieferten Spiels (Lizenzen: MIT bzw. Apache-2.0 für TypeScript und Playwright).

## Namen
„Arvenalp“, „Gletscherhorn“, „Arvenhorn“ und „Schwarzgrat“ sind fiktive Namen. Es werden keine Marken, realen Skigebiete oder Logos verwendet.


## Hinweis zu Phase 02
Keine neuen externen Assets oder Laufzeit-Abhängigkeiten. Die zusätzlich installierten Test-Browser (Playwright WebKit/Firefox) sind reine Entwicklungswerkzeuge und nicht im Repository oder im Build enthalten.
