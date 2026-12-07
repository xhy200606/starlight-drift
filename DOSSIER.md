# Dossier — Starlight Drift

## What it is

An original 2D space exploration game that runs offline in a desktop
browser from static files. You pilot the survey ship SSV Starlight
through a hand-designed star sector: one star, eight distinct planets,
a derelict-era station, an asteroid belt, and a dangerous anomaly.

## What's in the screenshots

- **shot-1-title.png** — title screen over the live sector: the ship
  holding near Helios Prime, the star and Wayfarer Station visible,
  the resource bar and discovery log already on screen.
- **shot-2-flight.png** — mid-mission flight: the ship crossing the
  sector with 3 planets surveyed, the resource bar (fuel / hull /
  data / ore / credits), the discovery log, and the sector map.
- **shot-3-survey.png** — Glaciem, the ice world, just surveyed (6 of 8
  planets charted): the completion toast, the survey ring around the
  planet, a log full of discoveries — and ore being mined from a
  nearby asteroid.

Every screenshot shows the required elements: a ship on a map of
space, planets worth reaching, a resource figure, and a log of what
was found.

## Systems

- **Exploration** — free-flight Newtonian-ish physics (thrust, steer,
  boost, brake) plus click-to-autopilot; a camera follows the ship
  across a 3600×2400 sector with parallax starfield and nebulae.
- **Survey** — approach a planet and scan it (2.2 s) to bank data and
  write a discovery-log entry. 8 planets, 8 different worlds, each
  with its own survey note.
- **Resources** — fuel (drains with thrust, refuel at the station),
  hull (asteroid strikes, the star's heat, the anomaly), data (the
  score), ore (mined from asteroids), credits (sell ore, buy fuel
  and repairs).
- **Risk** — the Shimmer anomaly pays +90 data but can lash out; the
  star burns hull up close; one emergency fuel reserve per run.
- **Win / lose** — survey all 8 planets for a scored victory; run
  out of fuel or hull and the mission ends.
- **Presentation** — pre-rendered planet art, thruster and mining
  particles, floating score text, screen shake, a live minimap,
  WebAudio synth effects (mutable), pause, and a discovery log.

## Tech

- `game/index.html` + `game/game.css` + `game/js/*.js` — no
  dependencies, no network requests, no copied assets. All art is
  drawn in code (canvas + CSS); all sound is synthesized.
- Sector layout is seeded and deterministic, so every load plays the
  same sector.
- `main.ts` — Node 22 entrypoint; copies the game and screenshots
  into the output directory, writes `dossier.json` with the kit's
  `buildDossier`, and exits 0. No environment secrets.

## Originality

Every name, planet, line of code, pixel of art and note of sound was
made for this entry. It is not a copy of any commercial game.
