// sector.js — the star sector of Starlight Drift.
// One star, eight planets, Wayfarer Station, an asteroid belt and the
// Shimmer anomaly, all laid out by hand and jittered by the seeded RNG
// so the sector is identical on every load.
(function () {
  'use strict';
  var SD = window.SD || (window.SD = {});

  SD.SECTOR_W = 3600;
  SD.SECTOR_H = 2400;

  // Planet art is drawn from a short palette per world: a base colour,
  // a darker shade, a light shade and a detail colour for bands/spots.
  var PLANETS = [
    { id: 'vireo',   name: 'Vireo',   kind: 'garden world',   x: 500,  y: 500,  r: 46, data: 60,
      base: '#3fae6a', dark: '#1d6b3c', light: '#8fe0a8', detail: '#2b7fb8',
      flavor: 'Emerald continents under a thin blue sky; biosigns everywhere.' },
    { id: 'cinder',  name: 'Cinder',  kind: 'volcanic world', x: 1500, y: 420,  r: 40, data: 55,
      base: '#c94b2a', dark: '#6e1f0e', light: '#ff9a5c', detail: '#ffd23e',
      flavor: 'Lava rivers braid the night side; the crust is still cooling.' },
    { id: 'glaciem', name: 'Glaciem', kind: 'ice world',      x: 2600, y: 600,  r: 52, data: 70,
      base: '#bcd9ea', dark: '#6f9cc0', light: '#ffffff', detail: '#7fc4e8',
      flavor: 'A frozen ocean under a cracked white shell; something glints below.' },
    { id: 'tharsis', name: 'Tharsis', kind: 'desert world',   x: 3100, y: 1300, r: 44, data: 50,
      base: '#c07a3e', dark: '#7a4a1e', light: '#e8b07a', detail: '#8a5a2a',
      flavor: 'Rust-red dunes and the bones of an ancient river delta.' },
    { id: 'mire',    name: 'Mire',    kind: 'swamp world',    x: 2900, y: 2000, r: 38, data: 65,
      base: '#7a9a3a', dark: '#42591c', light: '#b8d47a', detail: '#3a6b4a',
      flavor: 'Thick green fog; the sensors keep finding shapes that move.' },
    { id: 'bastion', name: 'Bastion', kind: 'ringed giant',   x: 2100, y: 1900, r: 78, data: 80,
      base: '#d8b878', dark: '#8a6a34', light: '#f2ddab', detail: '#a8803e',
      flavor: 'A banded giant with a ring of bright ice; storms the size of moons.' },
    { id: 'nyx',     name: 'Nyx',     kind: 'shadow world',   x: 1200, y: 2050, r: 42, data: 75,
      base: '#5a4a8a', dark: '#2a2048', light: '#9a8ac8', detail: '#3a2a6a',
      flavor: 'A world that never sees its sun; the dark hums with static.' },
    { id: 'aurum',   name: 'Aurum',   kind: 'metallic world', x: 420,  y: 1700, r: 36, data: 85,
      base: '#d8a83a', dark: '#8a6414', light: '#ffe08a', detail: '#f0c040',
      flavor: 'Veins of gold in the highlands; the whole crust rings like a bell.' }
  ];

  function buildSector() {
    var rng = SD.makeRng(SD.SEED);

    // The star: Helios Prime, hot and dangerous up close.
    var star = { name: 'Helios Prime', x: 900, y: 1100, r: 150, heatRadius: 330, heatDps: 7 };

    // Wayfarer Station, the one safe harbour: sell ore, buy fuel, repair.
    var station = { name: 'Wayfarer Station', x: 1180, y: 880, r: 34, dockRadius: 135 };

    // The Shimmer: a tear in space that pays data and sometimes bites.
    var anomaly = { name: 'the Shimmer', x: 3300, y: 500, r: 70, probeRadius: 160, data: 90, lashChance: 0.35, lashDamage: 12 };

    // Planets are hand-placed above; the RNG only jitters the details
    // (band offsets, crater spots) so art varies per world but not per load.
    var planets = PLANETS.map(function (p) {
      return {
        id: p.id, name: p.name, kind: p.kind, x: p.x, y: p.y, r: p.r,
        data: p.data, base: p.base, dark: p.dark, light: p.light, detail: p.detail,
        flavor: p.flavor, surveyed: false,
        bands: [rng.range(-0.4, 0.4), rng.range(-0.2, 0.5), rng.range(-0.5, 0.2)],
        spots: [rng.angle(), rng.angle(), rng.angle(), rng.angle()]
      };
    });

    // The asteroid belt: a loose elliptical band between the inner worlds
    // and Bastion, seeded so every rock sits in the same place each run.
    var asteroids = [];
    var cx = 2250, cy = 1450, rx = 720, ry = 380;
    var tries = 0;
    while (asteroids.length < 26 && tries < 400) {
      tries++;
      var a = rng.angle();
      var rr = 0.55 + rng.range(0, 0.45);
      var x = cx + Math.cos(a) * rx * rr;
      var y = cy + Math.sin(a) * ry * rr;
      if (x < 80 || x > SD.SECTOR_W - 80 || y < 80 || y > SD.SECTOR_H - 80) continue;
      var clear = true;
      for (var i = 0; i < planets.length; i++) {
        var dx = x - planets[i].x, dy = y - planets[i].y;
        if (dx * dx + dy * dy < (planets[i].r + 90) * (planets[i].r + 90)) { clear = false; break; }
      }
      if (!clear) continue;
      var sdx = x - star.x, sdy = y - star.y;
      if (sdx * sdx + sdy * sdy < (star.r + 120) * (star.r + 120)) continue;
      asteroids.push({
        x: x, y: y, r: rng.range(10, 22), ore: rng.int(2, 4),
        vx: rng.range(-6, 6), vy: rng.range(-6, 6),
        rot: rng.angle(), spin: rng.range(-0.3, 0.3), depleted: false
      });
    }

    // Nebulae: five soft coloured clouds for depth.
    var nebulae = [];
    var nebCols = ['rgba(90,60,160,', 'rgba(40,110,140,', 'rgba(160,60,90,', 'rgba(60,90,160,', 'rgba(140,90,40,'];
    for (var n = 0; n < 5; n++) {
      nebulae.push({
        x: rng.range(300, SD.SECTOR_W - 300), y: rng.range(300, SD.SECTOR_H - 300),
        r: rng.range(420, 700), color: nebCols[n]
      });
    }

    // Background stars in three parallax layers.
    var stars = [];
    for (var s = 0; s < 260; s++) {
      stars.push({
        x: rng.range(0, SD.SECTOR_W), y: rng.range(0, SD.SECTOR_H),
        layer: rng.pick([0.3, 0.6, 1.0]), size: rng.range(0.6, 2.2),
        tw: rng.range(0, Math.PI * 2)
      });
    }

    return {
      star: star, station: station, anomaly: anomaly,
      planets: planets, asteroids: asteroids, nebulae: nebulae, stars: stars
    };
  }

  SD.buildSector = buildSector;
})();
