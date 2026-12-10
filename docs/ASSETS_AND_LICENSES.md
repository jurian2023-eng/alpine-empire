# Assets & Lizenzen

## Grafiken, Modelle, Icons
Alle visuellen Inhalte von ALPINE EMPIRE werden **im Projekt selbst erzeugt**:

- 3D-Gelände, Bäume, Gebäude, Lift, Pistenraupe, Schneekanonen, Gäste, Autos, Hintergrundgipfel, Himmel: prozedural im Code (`src/render/`).
- Texturen (Pistenmuster, Schilder, Schneeflocken): zur Laufzeit per Canvas gezeichnet.
- Logo/Wappen und Icon-Set: eigene SVG-Pfade (`src/ui/components/Icon.tsx`, `public/icon.svg`); PNG-Icons wurden aus diesem SVG gerendert.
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
„Arvenalp“ ist ein fiktiver Gebietsname. Es werden keine Marken, realen Skigebiete oder Logos verwendet.
