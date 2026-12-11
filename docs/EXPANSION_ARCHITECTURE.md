# Erweiterungsarchitektur – Vorschlag (nicht umgesetzt)

Stand 0.6.0-alpha. **Dieses Dokument ist ein Vorschlag (§19 des Phase-06-Auftrags).** Nichts davon ist implementiert. Es soll die Phase 07 («Holding») und spätere Erweiterungen vorbereiten, ohne den bestehenden Kern zu brechen.

## 1. Ausgangslage (gemessen, Phase 06)

- Ein voll ausgebautes Gebiet verdient im Jahresmittel etwa 1,2–1,3 Mio. CHF/Std. Die Strategie «Aktiv» erreicht den Vollausbau nach rund 15 Tagen. Danach wächst das Guthaben ohne sinnvolle Ausgabe weiter, auf 0,5–2,3 Mrd. CHF (Befund §3).
- Abhilfen, die der Auftrag ausdrücklich verbietet: vervielfachte Preise, überzogene Personalkosten, sinnlose Steuern, Pflicht-Tagesaufgaben, Spielstand-Resets, künstliche Wartezeiten.
- Lösung laut Auftrag: Phase 07 «Holding» mit weiteren Gebieten. Dieses Dokument beschreibt die Datenstruktur dafür.

## 2. Leitlinien

1. **Ein Gebiet = der heutige `GameState`-Kern.** Die gesamte Wirtschaft (`computeEconomy`, `levelStatics`, Welt/Wetter) bleibt pro Gebiet unverändert und bitgleich. Keine Regel wird «für Holdings» umgeschrieben.
2. **Holding = dünne Schicht darüber:** Konto, Gebietsliste, gemeinsame Verwaltung. Keine zweite Wirtschaftslogik.
3. **Offline bleibt zeitstempelbasiert:** Jedes Gebiet wird chronologisch mit demselben Verfahren berechnet. Mehrere Gebiete laufen nacheinander. Die 24-h-Grenze gilt für die Holding als Ganzes.
4. **Daten statt Code:** Neue Gebiete sind Konfiguration: Geländeprofil, Zonenhöhen, Klima-Versatz, verfügbare Anlagen, Bauplätze.

## 3. Vorgeschlagenes Datenmodell (Save v7)

```ts
interface HoldingState {
  version: 7;
  createdAt: number;
  lastTickAt: number;          // eine Uhr für alle Gebiete
  money: number;               // gemeinsames Konto
  resorts: ResortState[];      // 1 … n Gebiete
  active: number;              // angezeigtes Gebiet
  holding: { reputation: number; staffPool: number; log: HoldingLogEntry[] };
}

/** Heute: GameState ohne money/lastTickAt/createdAt (die liegen in der Holding). */
interface ResortState {
  id: ResortId;                // 'arvenalp' (heutiges Gebiet), später weitere
  simTime: number;
  reputation: number;
  upgrades: UpgradeLevels;     // je Gebiet eigene Liste aus RESORT_DEFS[id].facilities
  pricing; stats; construction; management; history; world;
}
```

- **Migration v6 → v7:** Der bisherige Spielstand wird `resorts[0]` («Arvenalp»), `money` wandert in die Holding. Das ist verlustfrei, und die Einnahmen bleiben bitgleich (Test analog `migration-040`).
- **Gebietsdefinitionen** (`src/game/config/resorts/*.ts`): Name, Geländeparameter für `heightfield`, Klima-Versatz (z. B. Gletschergebiet −3 °C, Voralpen +2 °C), eigene Saison-/Interessenkurven, eigene Bauplätze in `render/layout`. Jedes neue Gebiet kostet zum Erwerb einen grossen Betrag, aber keinen künstlichen Zeitaufschlag.
- **Wetter je Gebiet:** eigener `seed`, gleicher Generator, eigener Klima-Versatz. Damit ergänzen sich die Gebiete natürlich (Gletschergebiet = Sommerski, Voralpen = früher Sommerbetrieb).

## 4. Sinnvolle Ausgabemöglichkeiten statt Geldsenken

| Idee | Wirkung | Warum kein verbotenes Muster |
|---|---|---|
| Weitere Gebiete erwerben und ausbauen | neue Einnahmen, neue Baulisten | echte Investition mit Ertrag, kein Abzug ohne Gegenwert |
| Gebietsverbund (gemeinsamer Skipass) | Nachfrage +x % je verbundenem Gebiet, gedeckelt | belohnt Ausbau, keine Pflicht |
| Holding-Infrastruktur (Zentrale Werkstatt, Schulungszentrum) | gedeckelte Effizienz in allen Gebieten | einmalige Ausgabe, kein Abo |
| Prestigeprojekte (Weltcup-Piste, 3S-Bahn) | Ruf, Sondernachfrage, sichtbares Modell | optional, kein Zeitdruck |

## 5. Rendering

- Pro Gebiet eine Szene. Es wird immer nur das aktive Gebiet gerendert (Speicher auf iPhone). Beim Wechsel wird die alte Szene freigegeben (`disposeObject`) und die neue aufgebaut.
- Holding-Übersicht als 2D-Karte (SVG wie der Fallback), ohne WebGL-Kosten.
- Saison-Shader (`src/render/season.ts`) und Wetter sind bereits gebietsunabhängig.

## 6. Risiken und offene Fragen

- **Offline-Rechenzeit:** n Gebiete × 24 h. Heute braucht ein Gebiet etwa 0,3 s für 24 h (Grenze 500 ms). Für mehrere Gebiete wäre eine gröbere Rechnung (Tageswerte statt Sekunden) für inaktive Gebiete nötig. Sie müsste mit der Feinrechnung abgeglichen werden, oder die Rechenzeit-Grenze muss pro Gebiet gelten.
- **Speicherstand-Grösse:** Historie je Gebiet begrenzen (heute ~ 30 KB).
- **UI auf dem Handy:** Gebietswechsel als eigener Reiter oder im Kopfbereich – zu klären.
- **Balancing:** Kaufpreise der Gebiete so wählen, dass das Guthaben bei Vollausbau 1–2 neue Gebiete ermöglicht, aber nicht alle sofort.

## 7. Nicht vorgeschlagen

Folgendes wird bewusst nicht vorgeschlagen: Echtgeld, Werbung, Online-Pflicht, Mehrspieler, Zufallskisten, Energie- oder Wartesysteme, Prestige-Reset (Neustart mit Bonus).
