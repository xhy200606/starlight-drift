// render.js — everything drawn on the canvas for Starlight Drift.
// Planet art is pre-rendered once to offscreen canvases; the starfield,
// nebulae, ship, particles and minimap are drawn fresh every frame.
// No images are loaded: every pixel comes from code.
(function () {
  'use strict';
  var SD = window.SD || (window.SD = {});

  var planetSprites = {};
  var starSprite = null;
  var sectorRef = null;

  function canvas(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(2, Math.ceil(w));
    c.height = Math.max(2, Math.ceil(h));
    return c;
  }

  // One planet's portrait: shaded disc, latitude bands, crater spots,
  // a bright rim on the sun side and, for the ringed giant, a ring.
  function makePlanetSprite(p) {
    var pad = p.id === 'bastion' ? p.r * 1.1 : 6;
    var size = (p.r + pad) * 2;
    var c = canvas(size, size);
    var g = c.getContext('2d');
    var cx = size / 2, cy = size / 2;

    function disc() {
      var grad = g.createRadialGradient(cx - p.r * 0.4, cy - p.r * 0.45, p.r * 0.1, cx, cy, p.r);
      grad.addColorStop(0, p.light);
      grad.addColorStop(0.45, p.base);
      grad.addColorStop(1, p.dark);
      g.fillStyle = grad;
      g.beginPath();
      g.arc(cx, cy, p.r, 0, Math.PI * 2);
      g.fill();
      // Latitude bands, clipped to the disc.
      g.save();
      g.beginPath();
      g.arc(cx, cy, p.r, 0, Math.PI * 2);
      g.clip();
      g.globalAlpha = 0.35;
      g.fillStyle = p.detail;
      for (var b = 0; b < 3; b++) {
        var by = cy + p.bands[b] * p.r;
        g.beginPath();
        g.ellipse(cx, by, p.r, p.r * 0.16, 0, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 0.5;
      g.fillStyle = p.dark;
      for (var s = 0; s < 4; s++) {
        var sa = p.spots[s];
        var sx = cx + Math.cos(sa) * p.r * 0.55;
        var sy = cy + Math.sin(sa) * p.r * 0.55;
        g.beginPath();
        g.arc(sx, sy, p.r * 0.1, 0, Math.PI * 2);
        g.fill();
      }
      // Night side: a soft dark wash on the far side from the star.
      var night = g.createLinearGradient(cx - p.r, cy, cx + p.r, cy);
      night.addColorStop(0, 'rgba(0,0,10,0)');
      night.addColorStop(1, 'rgba(0,0,20,0.42)');
      g.globalAlpha = 1;
      g.fillStyle = night;
      g.fillRect(cx - p.r, cy - p.r, p.r * 2, p.r * 2);
      g.restore();
      // Thin bright rim on the sun side.
      g.strokeStyle = 'rgba(255,255,255,0.35)';
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(cx, cy, p.r - 0.75, Math.PI * 0.7, Math.PI * 1.5);
      g.stroke();
    }

    if (p.id === 'bastion') {
      // Back half of the ring, then the disc, then the front half.
      g.save();
      g.translate(cx, cy);
      g.rotate(-0.38);
      g.strokeStyle = 'rgba(240,220,170,0.55)';
      g.lineWidth = p.r * 0.22;
      g.beginPath();
      g.ellipse(0, 0, p.r * 1.85, p.r * 0.5, 0, Math.PI, Math.PI * 2);
      g.stroke();
      g.restore();
      disc();
      g.save();
      g.translate(cx, cy);
      g.rotate(-0.38);
      g.strokeStyle = 'rgba(250,235,190,0.8)';
      g.lineWidth = p.r * 0.22;
      g.beginPath();
      g.ellipse(0, 0, p.r * 1.85, p.r * 0.5, 0, 0, Math.PI);
      g.stroke();
      g.restore();
    } else {
      disc();
    }
    return { img: c, off: pad };
  }

  // The star: a hot core with a wide glow, drawn once and stamped.
  function makeStarSprite(star) {
    var r = star.r;
    var c = canvas(r * 5, r * 5);
    var g = c.getContext('2d');
    var cx = c.width / 2, cy = c.height / 2;
    var glow = g.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 2.5);
    glow.addColorStop(0, 'rgba(255,240,180,0.95)');
    glow.addColorStop(0.25, 'rgba(255,180,80,0.55)');
    glow.addColorStop(0.6, 'rgba(255,120,40,0.16)');
    glow.addColorStop(1, 'rgba(255,100,30,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, c.width, c.height);
    var core = g.createRadialGradient(cx - r * 0.2, cy - r * 0.2, r * 0.1, cx, cy, r);
    core.addColorStop(0, '#fffbe0');
    core.addColorStop(0.5, '#ffd76a');
    core.addColorStop(1, '#ff8c2e');
    g.fillStyle = core;
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fill();
    return c;
  }

  function init(sector) {
    sectorRef = sector;
    planetSprites = {};
    for (var i = 0; i < sector.planets.length; i++) {
      var p = sector.planets[i];
      planetSprites[p.id] = makePlanetSprite(p);
    }
    starSprite = makeStarSprite(sector.star);
    // Give every asteroid a fixed irregular outline, seeded by index.
    for (var a = 0; a < sector.asteroids.length; a++) {
      var rng = SD.makeRng(SD.SEED + 1000 + a);
      var verts = [];
      var n = 8;
      for (var v = 0; v < n; v++) verts.push(rng.range(0.7, 1.15));
      sector.asteroids[a].verts = verts;
    }
  }

  function drawShip(g, ship, time) {
    g.save();
    g.translate(ship.x, ship.y);
    g.rotate(ship.angle);
    // Engine flame while thrusting.
    if (ship.thrusting) {
      var flick = 14 + Math.sin(time * 40) * 4 + (ship.boosting ? 10 : 0);
      var flame = g.createLinearGradient(-10, 0, -10 - flick - 12, 0);
      flame.addColorStop(0, 'rgba(255,220,120,0.95)');
      flame.addColorStop(0.6, 'rgba(255,120,40,0.7)');
      flame.addColorStop(1, 'rgba(255,80,20,0)');
      g.fillStyle = flame;
      g.beginPath();
      g.moveTo(-10, -5);
      g.lineTo(-10 - flick - 12, 0);
      g.lineTo(-10, 5);
      g.closePath();
      g.fill();
    }
    // Hull: a slim dart with swept wings.
    g.fillStyle = '#dfe8f2';
    g.strokeStyle = '#5a7a9a';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(16, 0);
    g.lineTo(-10, -9);
    g.lineTo(-6, -3);
    g.lineTo(-6, 3);
    g.lineTo(-10, 9);
    g.closePath();
    g.fill();
    g.stroke();
    // Cockpit.
    g.fillStyle = '#7fd4ff';
    g.beginPath();
    g.arc(6, 0, 3, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  function drawAsteroid(g, a) {
    g.save();
    g.translate(a.x, a.y);
    g.rotate(a.rot);
    g.fillStyle = a.depleted ? '#4a4640' : '#8a7a68';
    g.strokeStyle = '#3a342c';
    g.lineWidth = 1.5;
    g.beginPath();
    var n = a.verts.length;
    for (var i = 0; i < n; i++) {
      var ang = (i / n) * Math.PI * 2;
      var rr = a.r * a.verts[i];
      var px = Math.cos(ang) * rr, py = Math.sin(ang) * rr;
      if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.closePath();
    g.fill();
    g.stroke();
    if (!a.depleted) {
      g.fillStyle = '#ffd76a';
      g.beginPath();
      g.arc(-a.r * 0.25, -a.r * 0.2, 2.2, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }

  function drawStation(g, st, time) {
    g.save();
    g.translate(st.x, st.y);
    // Rotating docking ring.
    g.rotate(time * 0.25);
    g.strokeStyle = '#9ab8d8';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(0, 0, st.r, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = '#c8d8ea';
    for (var i = 0; i < 4; i++) {
      var a = (i / 4) * Math.PI * 2;
      g.beginPath();
      g.arc(Math.cos(a) * st.r, Math.sin(a) * st.r, 4, 0, Math.PI * 2);
      g.fill();
    }
    g.rotate(-time * 0.25);
    // Hub.
    g.fillStyle = '#e8eef6';
    g.strokeStyle = '#5a7a9a';
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(0, 0, 12, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = '#ffcf5c';
    g.beginPath();
    g.arc(0, 0, 4, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  function drawAnomaly(g, an, time) {
    var pulse = 1 + Math.sin(time * 2.2) * 0.08;
    g.save();
    g.translate(an.x, an.y);
    g.scale(pulse, pulse);
    var grad = g.createRadialGradient(0, 0, 4, 0, 0, an.r);
    grad.addColorStop(0, 'rgba(230,200,255,0.9)');
    grad.addColorStop(0.4, 'rgba(150,90,220,0.5)');
    grad.addColorStop(1, 'rgba(90,40,160,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(0, 0, an.r, 0, Math.PI * 2);
    g.fill();
    // Swirl arms.
    g.strokeStyle = 'rgba(220,180,255,0.75)';
    g.lineWidth = 2;
    for (var i = 0; i < 3; i++) {
      var a0 = time * 0.7 + (i * Math.PI * 2) / 3;
      g.beginPath();
      g.arc(0, 0, an.r * (0.35 + i * 0.18), a0, a0 + Math.PI * 0.9);
      g.stroke();
    }
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(0, 0, 6, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  function drawMinimap(g, S) {
    var mw = 196, mh = 132, mx = S.w - mw - 14, my = S.h - mh - 14;
    var sx = mw / SD.SECTOR_W, sy = mh / SD.SECTOR_H;
    g.save();
    g.fillStyle = 'rgba(8,14,28,0.78)';
    g.strokeStyle = 'rgba(120,160,210,0.5)';
    g.lineWidth = 1;
    g.beginPath();
    g.rect(mx, my, mw, mh);
    g.fill();
    g.stroke();
    g.fillStyle = 'rgba(180,205,235,0.85)';
    g.font = '10px system-ui, sans-serif';
    g.fillText('SECTOR MAP', mx + 6, my + 13);
    function dot(x, y, color, r) {
      g.fillStyle = color;
      g.beginPath();
      g.arc(mx + x * sx, my + y * sy, r, 0, Math.PI * 2);
      g.fill();
    }
    dot(S.sector.star.x, S.sector.star.y, '#ffd76a', 4);
    for (var i = 0; i < S.sector.planets.length; i++) {
      var p = S.sector.planets[i];
      dot(p.x, p.y, p.surveyed ? '#5ce08a' : '#c8d8ea', p.surveyed ? 3.5 : 2.5);
    }
    dot(S.sector.station.x, S.sector.station.y, '#7fd4ff', 3);
    dot(S.sector.anomaly.x, S.sector.anomaly.y, '#c08aff', 3);
    // Viewport rectangle.
    var vw = S.w / S.camera.zoom * sx, vh = S.h / S.camera.zoom * sy;
    g.strokeStyle = 'rgba(255,255,255,0.4)';
    g.strokeRect(mx + (S.camera.x - S.w / S.camera.zoom / 2) * sx, my + (S.camera.y - S.h / S.camera.zoom / 2) * sy, vw, vh);
    // The ship.
    var shx = mx + S.ship.x * sx, shy = my + S.ship.y * sy;
    g.save();
    g.translate(shx, shy);
    g.rotate(S.ship.angle);
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(6, 0);
    g.lineTo(-4, -3.5);
    g.lineTo(-4, 3.5);
    g.closePath();
    g.fill();
    g.restore();
    g.restore();
  }

  function draw(S) {
    var g = S.ctx;
    var w = S.w, h = S.h;
    var cam = S.camera;
    var time = S.time;

    // Deep space.
    var bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#05070f');
    bg.addColorStop(0.6, '#070b18');
    bg.addColorStop(1, '#04060c');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);

    function toScreen(x, y, layer) {
      return {
        x: (x - cam.x) * cam.zoom * layer + w / 2,
        y: (y - cam.y) * cam.zoom * layer + h / 2
      };
    }

    // Nebulae (far layer, slow parallax).
    for (var n = 0; n < S.sector.nebulae.length; n++) {
      var nb = S.sector.nebulae[n];
      var np = toScreen(nb.x, nb.y, 0.5);
      var nr = nb.r * cam.zoom * 0.5;
      var ng = g.createRadialGradient(np.x, np.y, 0, np.x, np.y, nr);
      ng.addColorStop(0, nb.color + '0.20)');
      ng.addColorStop(1, nb.color + '0)');
      g.fillStyle = ng;
      g.beginPath();
      g.arc(np.x, np.y, nr, 0, Math.PI * 2);
      g.fill();
    }

    // Parallax starfield.
    for (var s = 0; s < S.sector.stars.length; s++) {
      var st = S.sector.stars[s];
      var sp = toScreen(st.x, st.y, st.layer);
      if (sp.x < -4 || sp.x > w + 4 || sp.y < -4 || sp.y > h + 4) continue;
      var tw = 0.55 + 0.45 * Math.sin(time * 1.5 + st.tw);
      g.fillStyle = 'rgba(220,230,255,' + (0.75 * tw).toFixed(3) + ')';
      g.fillRect(sp.x, sp.y, st.size, st.size);
    }

    // World space from here on.
    g.save();
    var shx = (Math.random() * 2 - 1) * S.shake;
    var shy = (Math.random() * 2 - 1) * S.shake;
    g.translate(w / 2 + shx, h / 2 + shy);
    g.scale(cam.zoom, cam.zoom);
    g.translate(-cam.x, -cam.y);

    // Anomaly, star, planets, station, asteroids.
    drawAnomaly(g, S.sector.anomaly, time);
    var star = S.sector.star;
    g.drawImage(starSprite, star.x - star.r * 2.5, star.y - star.r * 2.5, star.r * 5, star.r * 5);
    for (var i = 0; i < S.sector.planets.length; i++) {
      var p = S.sector.planets[i];
      var spr = planetSprites[p.id];
      var pw = (p.r + spr.off) * 2;
      g.drawImage(spr.img, p.x - (p.r + spr.off), p.y - (p.r + spr.off), pw, pw);
      if (p.surveyed) {
        g.strokeStyle = 'rgba(92,224,138,0.85)';
        g.lineWidth = 2 / cam.zoom;
        g.beginPath();
        g.arc(p.x, p.y, p.r + 7, 0, Math.PI * 2);
        g.stroke();
      }
    }
    drawStation(g, S.sector.station, time);
    for (var a = 0; a < S.sector.asteroids.length; a++) {
      drawAsteroid(g, S.sector.asteroids[a]);
    }

    // Survey progress ring around the planet being scanned.
    if (S.scan) {
      var sp2 = S.scan.planet;
      g.strokeStyle = 'rgba(127,212,255,0.9)';
      g.lineWidth = 3 / cam.zoom;
      g.beginPath();
      g.arc(sp2.x, sp2.y, sp2.r + 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * S.scan.progress);
      g.stroke();
    }
    // Expanding pulse rings from completed surveys.
    for (var pr = 0; pr < S.pulses.length; pr++) {
      var pu = S.pulses[pr];
      var alpha = Math.max(0, 1 - pu.t);
      g.strokeStyle = 'rgba(92,224,138,' + alpha.toFixed(3) + ')';
      g.lineWidth = 3 / cam.zoom;
      g.beginPath();
      g.arc(pu.x, pu.y, pu.r + pu.t * 90, 0, Math.PI * 2);
      g.stroke();
    }

    // Autopilot target marker.
    if (S.autopilot) {
      g.strokeStyle = 'rgba(255,207,92,0.9)';
      g.lineWidth = 2 / cam.zoom;
      var ax = S.autopilot.x, ay = S.autopilot.y;
      g.beginPath();
      g.arc(ax, ay, 14, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.moveTo(ax - 20, ay); g.lineTo(ax - 8, ay);
      g.moveTo(ax + 8, ay); g.lineTo(ax + 20, ay);
      g.moveTo(ax, ay - 20); g.lineTo(ax, ay - 8);
      g.moveTo(ax, ay + 8); g.lineTo(ax, ay + 20);
      g.stroke();
    }

    // Particles.
    for (var pt = 0; pt < S.particles.length; pt++) {
      var pa = S.particles[pt];
      var paAlpha = Math.max(0, 1 - pa.t / pa.max);
      g.fillStyle = pa.color.replace('A', paAlpha.toFixed(3));
      g.beginPath();
      g.arc(pa.x, pa.y, pa.size * (1 - pa.t / pa.max * 0.5), 0, Math.PI * 2);
      g.fill();
    }

    drawShip(g, S.ship, time);

    // Floating score text.
    g.font = 'bold 15px system-ui, sans-serif';
    g.textAlign = 'center';
    for (var f = 0; f < S.floats.length; f++) {
      var fl = S.floats[f];
      var fa = Math.max(0, 1 - fl.t / fl.max);
      g.fillStyle = fl.color.replace('A', fa.toFixed(3));
      g.fillText(fl.text, fl.x, fl.y - fl.t * 28);
    }
    g.textAlign = 'left';

    // Planet name labels.
    g.font = '12px system-ui, sans-serif';
    for (var li = 0; li < S.sector.planets.length; li++) {
      var lp = S.sector.planets[li];
      g.fillStyle = lp.surveyed ? 'rgba(140,230,170,0.9)' : 'rgba(200,216,234,0.85)';
      g.fillText(lp.name + (lp.surveyed ? ' ✓' : ''), lp.x - lp.r * 0.5, lp.y - lp.r - 10);
    }
    g.fillStyle = 'rgba(255,215,106,0.9)';
    g.fillText('Helios Prime', star.x - 40, star.y - star.r - 12);
    g.fillStyle = 'rgba(127,212,255,0.9)';
    g.fillText('Wayfarer Station', S.sector.station.x - 52, S.sector.station.y - S.sector.station.r - 10);
    g.fillStyle = 'rgba(192,138,255,0.9)';
    g.fillText('the Shimmer', S.sector.anomaly.x - 32, S.sector.anomaly.y - S.sector.anomaly.r - 10);

    g.restore();

    // Star-heat warning: red edges when the hull is cooking.
    if (S.heat > 0) {
      var vg = g.createRadialGradient(w / 2, h / 2, h * 0.32, w / 2, h / 2, h * 0.75);
      vg.addColorStop(0, 'rgba(255,40,20,0)');
      vg.addColorStop(1, 'rgba(255,40,20,' + (0.35 * S.heat).toFixed(3) + ')');
      g.fillStyle = vg;
      g.fillRect(0, 0, w, h);
    }

    drawMinimap(g, S);
  }

  SD.Render = { init: init, draw: draw };
})();
