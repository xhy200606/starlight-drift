# Starlight Drift — a space exploration game

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/xhy200606/starlight-drift/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/xhy200606/starlight-drift/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

Pilot the survey ship **SSV Starlight** across sector 7G "Helios Reach".
Survey all 8 planets, mine the asteroid belt, dock at Wayfarer Station,
probe the Shimmer anomaly — and mind your fuel and hull.

An original game. It plays fully offline in a desktop browser from its
own files. No network, no sign-in, no assets beyond code: every planet
is drawn in canvas, every sound is synthesized with Web Audio.

## Play

Open `game/index.html` in a desktop browser (Chrome recommended), or
serve the folder and visit it — it also works from `file://`.

| Input | Action |
|---|---|
| W / ↑ | Thrust |
| A / D or ← / → | Steer |
| Click | Autopilot to that point |
| E | Scan a planet / mine an asteroid / dock / probe the anomaly (in range) |
| Space | Boost (burns extra fuel) |
| S / ↓ | Brake |
| R | Emergency fuel reserve (once per run, when tanks are empty) |
| P | Pause |
| M | Mute |

**Goal:** survey all 8 planets. Scanning banks survey data. Mine
asteroids for ore, sell it at Wayfarer Station, and spend credits on
fuel and repairs. Probing the Shimmer pays +90 data — sometimes at a
cost. Run out of fuel (after your one emergency reserve) or lose your
hull and the mission ends.

## Build (grader entrypoint)

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes ./out
```

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` plus the repo docs into the output directory, then
writes `dossier.json` with `buildDossier` from
`vendor/makefun-game.ts`, and exits 0.

## Layout

- `main.ts` — entrypoint the grader runs (Node 22)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `game/` — the playable game as static files
  - `index.html` — canvas, HUD, discovery log, overlays
  - `game.css` — interface styling
  - `js/rng.js` — seeded random numbers (one fixed seed: the same sector every load)
  - `js/sector.js` — the sector: star, 8 planets, station, belt, anomaly
  - `js/audio.js` — synthesized sound effects
  - `js/render.js` — all canvas drawing: planets, ship, particles, minimap
  - `js/input.js` — keyboard and mouse state
  - `js/game.js` — state, physics, survey / mining / docking / probing, HUD
- `screenshots/` — real renders of this game's own code (headless Chrome)
- `DOSSIER.md` — game dossier for the judges
- `LICENSE` — MIT

## Bounty

make.fun — "Make the best space exploration game", $175, 50 places paid.
Deadline: **2026-12-07 12:00 UTC (20:00 Beijing)**.
