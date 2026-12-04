# Vela Drift — Survey of the Halcyon Reach

[![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/c/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/orangesummertime/space-game-20261204/rank.svg)](https://make.fun/c/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/orangesummertime/space-game-20261204/reward.svg)](https://make.fun/c/best-space-exploration-game-20261204-1200)

A complete, original space exploration game for the [make.fun best space exploration game bounty](https://make.fun/c/best-space-exploration-game-20261204-1200). It runs offline in a desktop browser from static files — no build step, no network requests.

## The game

You are the pilot of the survey skiff *Vela*, launched from Halcyon Gate into the
Halcyon Reach. Six sites are worth reaching — the glacier plains of Pale Meridian,
the derelict relay station Kestrel's Rest, volcanic Emberfall, the green seas of
Veyl's Garden, the endless ocean of Tideglass, and the singing anomaly the crews
call the Hollow Choir. Survey them all before your tanks run dry.

- **Fly:** WASD or arrow keys to thrust (the skiff drifts — thrust is a decision,
  not a teleport). Click anywhere on the map to set a course and let the autopilot
  fly it; click a site to fly to it.
- **Survey:** fly within range of a site and press **E** (or click the site) to run
  a scan. A completed survey pays ore, siphons fuel back into the tanks and patches
  the hull — and writes itself into the discovery log.
- **Survive:** thrust burns fuel; docking at Halcyon Gate refuels. Drifting rocks
  cost hull. Golden drift caches pay bonus ore.
- **Win or lose:** survey all six sites to complete the mission (with a time
  bonus); run out of fuel and you drift dark, lose the hull and the Reach keeps
  the wreck.

Sounds are synthesised live with WebAudio — thrust hum, scan pings, discovery
chimes, collision thuds and a low ambient pad. **M** mutes. **P** pauses.

## Play it

```sh
node serve.ts
```

Then open http://localhost:8080 in desktop Chrome. Or serve `game/` with any
static HTTP server and open `game/index.html`.

## Layout

- `game/index.html` — the page; `game/src/` is the game, one file per job:
  `config.js` (tuning, places, palette), `random.js` (seeded random), `audio.js`
  (synthesised WebAudio sounds), `input.js` (keyboard + click-to-fly), `world.js`
  (rules: thrust, scans, fuel, hull, ore, log), `render.js` (all drawing: star
  map, planets, skiff, HUD, log), `shots.js` (the screenshot scenes), `main.js`
  (boot and the game loop).
- `screenshots/` — four real renders of the game itself: title, flying, a
  discovery, and the completed survey.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output`
  and writes `/output/dossier.json` with the vendored make.fun library.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see [LICENSE](LICENSE).
