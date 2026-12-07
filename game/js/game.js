// game.js — the main loop and rules of Starlight Drift.
// State, physics, survey / mining / docking / probing, the HUD,
// the discovery log and the screenshot staging live here.
// Rendering lives in render.js, sound in audio.js, input in input.js.
(function () {
  'use strict';
  var SD = window.SD || (window.SD = {});

  // ---- tuning -------------------------------------------------------
  var THRUST = 150;          // px/s^2
  var BOOST_MULT = 2.3;
  var STEER = 2.8;           // rad/s
  var DRAG = 0.05;           // mild velocity damping per second
  var MAX_SPEED = 300;
  var BRAKE = 2.4;           // velocity damping while braking
  var FUEL_THRUST = 1.5;     // per second
  var FUEL_BOOST = 4.2;      // per second
  var SCAN_TIME = 2.2;       // seconds holding E on a planet
  var MINE_TIME = 1.0;       // seconds holding E on an asteroid
  var ORE_PRICE = 12;        // credits per ore sold
  var FUEL_PRICE = 0.8;      // credits per unit of fuel
  var REPAIR_PRICE = 0.8;    // credits per unit of hull
  var VIEW_HEIGHT = 900;     // world units visible vertically

  // ---- DOM ----------------------------------------------------------
  var canvas, ctx, stage;
  var el = {};
  ['hud', 'fuelFill', 'fuelNum', 'hullFill', 'hullNum', 'dataNum', 'oreNum', 'credNum',
   'objective', 'log', 'toast', 'prompt', 'title', 'pause', 'end', 'endTitle', 'endBody',
   'dock', 'dockStatus', 'err'].forEach(function (id) { el[id] = document.getElementById(id); });

  // Report page errors into the DOM so a headless run can see them.
  window.addEventListener('error', function (e) {
    el.err.textContent = 'ERROR: ' + (e.message || e.error);
  });

  // ---- state --------------------------------------------------------
  var G = null; // the whole run state, rebuilt by reset()

  function reset() {
    var sector = SD.buildSector();
    G = {
      state: 'title',           // title | playing | paused | docked | won | lost
      sector: sector,
      // Spawn sits 390 from Helios Prime: close enough to see it,
      // outside its 330 heat radius, so the hull is safe at launch.
      ship: { x: 1150, y: 1400, vx: 0, vy: 0, angle: -0.6, thrusting: false, boosting: false },
      fuel: 100, hull: 100, data: 0, ore: 0, credits: 0,
      reserveUsed: false,
      camera: { x: 1150, y: 1400, zoom: 1 },
      particles: [], floats: [], pulses: [],
      scan: null,               // { planet, progress }
      mine: null,               // { asteroid, progress }
      autopilot: null,          // { x, y }
      shake: 0, heat: 0,
      missionTime: 0, endReason: '', score: 0,
      probeCd: 0, tickCd: 0, alarmCd: 0,
      shotMode: false, toastTimer: 0
    };
    el.log.innerHTML = '';
    log('SSV Starlight launched into sector 7G, Helios Reach.');
    log('Survey all 8 planets. Mind your fuel and hull.');
    showTitle(true);
    showEnd(false);
    showDock(false);
    updateHud();
  }

  // ---- helpers ------------------------------------------------------
  function dist(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function wrapAngle(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }

  function log(text) {
    var item = document.createElement('div');
    item.className = 'log-item';
    item.textContent = text;
    el.log.insertBefore(item, el.log.firstChild);
    while (el.log.children.length > 30) el.log.removeChild(el.log.lastChild);
  }

  var toastTimerId = 0;
  function toast(text, sticky) {
    el.toast.textContent = text;
    el.toast.classList.add('show');
    clearTimeout(toastTimerId);
    if (!sticky) {
      toastTimerId = setTimeout(function () { el.toast.classList.remove('show'); }, 2600);
    }
  }

  function addFloat(x, y, text, color) {
    G.floats.push({ x: x, y: y, text: text, color: color, t: 0, max: 1.6 });
  }

  function burst(x, y, color, n, speed, size) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var sp = speed * (0.3 + Math.random() * 0.7);
      G.particles.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        t: 0, max: 0.5 + Math.random() * 0.5, size: size * (0.6 + Math.random() * 0.8), color: color
      });
    }
  }

  function showTitle(show) { el.title.classList.toggle('hidden', !show); }
  function showEnd(show) { el.end.classList.toggle('hidden', !show); }
  function showDock(show) { el.dock.classList.toggle('hidden', !show); }
  function showPause(show) { el.pause.classList.toggle('hidden', !show); }

  function updateHud() {
    el.fuelFill.style.width = clamp(G.fuel, 0, 100) + '%';
    el.fuelNum.textContent = Math.ceil(G.fuel) + '';
    el.hullFill.style.width = clamp(G.hull, 0, 100) + '%';
    el.hullNum.textContent = Math.ceil(G.hull) + '';
    el.dataNum.textContent = G.data + '';
    el.oreNum.textContent = G.ore + '';
    el.credNum.textContent = G.credits + '';
    var surveyed = G.sector.planets.filter(function (p) { return p.surveyed; }).length;
    el.objective.textContent = 'Survey planets: ' + surveyed + ' / 8';
  }

  function setPrompt(text) {
    el.prompt.textContent = text || '';
    el.prompt.classList.toggle('hidden', !text);
  }

  // ---- interactions ---------------------------------------------------
  function nearestInteractable() {
    var ship = G.ship, sec = G.sector;
    var best = null, bestD = Infinity;
    function consider(kind, obj, d, range) {
      if (d < range && d < bestD) { best = { kind: kind, obj: obj, d: d }; bestD = d; }
    }
    for (var i = 0; i < sec.planets.length; i++) {
      var p = sec.planets[i];
      if (!p.surveyed) consider('planet', p, dist(ship.x, ship.y, p.x, p.y), p.r + 110);
    }
    for (var a = 0; a < sec.asteroids.length; a++) {
      var ast = sec.asteroids[a];
      if (!ast.depleted) consider('asteroid', ast, dist(ship.x, ship.y, ast.x, ast.y), ast.r + 60);
    }
    consider('station', sec.station, dist(ship.x, ship.y, sec.station.x, sec.station.y), sec.station.dockRadius);
    consider('anomaly', sec.anomaly, dist(ship.x, ship.y, sec.anomaly.x, sec.anomaly.y), sec.anomaly.probeRadius);
    return best;
  }

  function completeSurvey(p) {
    p.surveyed = true;
    G.data += p.data;
    G.scan = null;
    G.pulses.push({ x: p.x, y: p.y, r: p.r, t: 0 });
    addFloat(p.x, p.y - p.r - 24, '+' + p.data + ' DATA', 'rgba(92,224,138,A)');
    burst(p.x, p.y, 'rgba(92,224,138,A)', 26, 120, 2.5);
    log('Surveyed ' + p.name + ' (' + p.kind + ') — ' + p.flavor + ' (+' + p.data + ' data)');
    toast('+' + p.data + ' DATA — ' + p.name + ' charted');
    SD.Audio.surveyDone();
    if (G.sector.planets.every(function (pl) { return pl.surveyed; })) win();
    updateHud();
  }

  function completeMine(ast) {
    G.ore += ast.ore;
    var got = ast.ore;
    ast.depleted = true;
    G.mine = null;
    addFloat(ast.x, ast.y - ast.r - 12, '+' + got + ' ORE', 'rgba(255,215,106,A)');
    burst(ast.x, ast.y, 'rgba(255,215,106,A)', 14, 90, 2);
    log('Mined ' + got + ' ore from an asteroid.');
    SD.Audio.mine();
    updateHud();
  }

  function dock() {
    G.state = 'docked';
    G.ship.vx = 0; G.ship.vy = 0;
    G.autopilot = null;
    SD.Audio.thrustStop();
    SD.Audio.dock();
    showDock(true);
    refreshDock();
    log('Docked at Wayfarer Station.');
  }

  function undock() {
    G.state = 'playing';
    showDock(false);
    log('Undocked. Fly safe, Starlight.');
  }

  function refreshDock() {
    var fuelCost = Math.ceil((100 - G.fuel) * FUEL_PRICE);
    var repCost = Math.ceil((100 - G.hull) * REPAIR_PRICE);
    document.getElementById('dockFuel').textContent = 'Refuel — ' + fuelCost + ' cr (to 100)';
    document.getElementById('dockRepair').textContent = 'Repair hull — ' + repCost + ' cr (to 100)';
    document.getElementById('dockSell').textContent = 'Sell ore — ' + G.ore + ' ore × ' + ORE_PRICE + ' cr';
  }

  function dockAction(which) {
    if (which === 'sell') {
      if (G.ore <= 0) { el.dockStatus.textContent = 'No ore in the hold.'; return; }
      var gain = G.ore * ORE_PRICE;
      G.credits += gain;
      log('Sold ' + G.ore + ' ore for ' + gain + ' credits.');
      G.ore = 0;
      SD.Audio.coins();
    } else if (which === 'fuel') {
      var cost = Math.ceil((100 - G.fuel) * FUEL_PRICE);
      if (G.fuel >= 100) { el.dockStatus.textContent = 'Tanks already full.'; return; }
      if (G.credits < cost) { el.dockStatus.textContent = 'Not enough credits for fuel.'; return; }
      G.credits -= cost;
      G.fuel = 100;
      log('Refuelled to 100 for ' + cost + ' credits.');
      SD.Audio.coins();
    } else if (which === 'repair') {
      var rcost = Math.ceil((100 - G.hull) * REPAIR_PRICE);
      if (G.hull >= 100) { el.dockStatus.textContent = 'Hull already at 100.'; return; }
      if (G.credits < rcost) { el.dockStatus.textContent = 'Not enough credits for repairs.'; return; }
      G.credits -= rcost;
      G.hull = 100;
      log('Hull repaired to 100 for ' + rcost + ' credits.');
      SD.Audio.coins();
    }
    el.dockStatus.textContent = '';
    refreshDock();
    updateHud();
  }

  function probe() {
    var an = G.sector.anomaly;
    if (G.probeCd > 0) return;
    G.probeCd = 5;
    G.data += an.data;
    var roll = SD.makeRng(SD.SEED + 777 + Math.floor(G.missionTime * 10));
    if (roll.f() < an.lashChance) {
      G.hull -= an.lashDamage;
      G.shake = 12;
      addFloat(G.ship.x, G.ship.y - 30, '-' + an.lashDamage + ' HULL', 'rgba(255,90,70,A)');
      burst(G.ship.x, G.ship.y, 'rgba(192,138,255,A)', 30, 160, 3);
      log('The Shimmer lashed out! Strange energies tore at the hull (-' + an.lashDamage + ' hull), but the readings are priceless (+' + an.data + ' data).');
      SD.Audio.zap();
    } else {
      addFloat(an.x, an.y - an.r - 16, '+' + an.data + ' DATA', 'rgba(192,138,255,A)');
      log('Probed the Shimmer: impossible geometries, clean readings (+' + an.data + ' data).');
      SD.Audio.surveyDone();
    }
    updateHud();
    if (G.hull <= 0) lose('The Shimmer tore the Starlight apart.');
  }

  function useReserve() {
    if (G.reserveUsed || G.fuel > 0) return;
    G.reserveUsed = true;
    G.fuel = 30;
    log('Emergency fuel reserve opened (+30 fuel). That was the only one.');
    toast('Emergency reserve: +30 fuel');
    SD.Audio.alarm();
    updateHud();
  }

  function win() {
    G.state = 'won';
    G.score = G.data + G.credits * 2 + Math.round(G.hull) + Math.round(G.fuel);
    var mins = Math.floor(G.missionTime / 60), secs = Math.floor(G.missionTime % 60);
    el.endTitle.textContent = 'SECTOR SURVEYED';
    el.endBody.innerHTML = 'All 8 planets charted in ' + mins + ':' + (secs < 10 ? '0' : '') + secs + '.' +
      '<br>Data ' + G.data + ' + credits ' + G.credits + ' × 2 + hull ' + Math.round(G.hull) +
      ' + fuel ' + Math.round(G.fuel) + ' = <b>' + G.score + ' points</b>.' +
      '<br>Press R to fly again.';
    showEnd(true);
    SD.Audio.fanfare();
    log('Mission complete! All 8 planets surveyed. Final score ' + G.score + '.');
  }

  function lose(reason) {
    if (G.state === 'lost' || G.state === 'won') return;
    G.state = 'lost';
    G.endReason = reason;
    SD.Audio.thrustStop();
    SD.Audio.fail();
    el.endTitle.textContent = 'MISSION FAILED';
    el.endBody.innerHTML = reason + '<br>Planets surveyed: ' +
      G.sector.planets.filter(function (p) { return p.surveyed; }).length + ' / 8 · Data banked: ' + G.data +
      '<br>Press R to fly again.';
    showEnd(true);
    log('Mission failed — ' + reason);
  }

  // ---- per-frame update ----------------------------------------------
  function update(dt) {
    // Screenshot staging freezes the world: nothing moves, nothing
    // decays, the camera stays exactly where the shot staged it.
    if (G.shotMode) return;
    var ship = G.ship;
    var input = SD.Input;

    if (G.state === 'playing') {
      G.missionTime += dt;
      if (G.probeCd > 0) G.probeCd -= dt;
      if (G.alarmCd > 0) G.alarmCd -= dt;

      // Steering / thrust (manual input cancels autopilot).
      var manual = input.down('KeyW') || input.down('ArrowUp') || input.down('KeyA') || input.down('ArrowLeft') ||
        input.down('KeyD') || input.down('ArrowRight') || input.down('KeyS') || input.down('ArrowDown') ||
        input.down('Space');
      if (manual) G.autopilot = null;

      var thrusting = false, boosting = false;
      if (input.down('KeyA') || input.down('ArrowLeft')) ship.angle -= STEER * dt;
      if (input.down('KeyD') || input.down('ArrowRight')) ship.angle += STEER * dt;
      if (input.down('KeyW') || input.down('ArrowUp')) thrusting = true;
      if (input.down('Space')) { thrusting = true; boosting = true; }
      if (input.down('KeyS') || input.down('ArrowDown')) {
        ship.vx *= Math.max(0, 1 - BRAKE * dt);
        ship.vy *= Math.max(0, 1 - BRAKE * dt);
      }

      // Click-to-autopilot: click anywhere on the canvas to fly there.
      if (input.mouse.clicked && !G.shotMode) {
        var wpt = screenToWorld(input.mouse.clickX, input.mouse.clickY);
        G.autopilot = { x: clamp(wpt.x, 40, SD.SECTOR_W - 40), y: clamp(wpt.y, 40, SD.SECTOR_H - 40) };
      }
      if (G.autopilot && !manual) {
        var dx = G.autopilot.x - ship.x, dy = G.autopilot.y - ship.y;
        var d = Math.sqrt(dx * dx + dy * dy);
        if (d < 40) {
          G.autopilot = null;
        } else {
          var want = Math.atan2(dy, dx);
          var diff = wrapAngle(want - ship.angle);
          ship.angle += clamp(diff, -STEER * dt, STEER * dt);
          if (Math.abs(diff) < 0.5) thrusting = true;
        }
      }

      if (thrusting && G.fuel > 0) {
        var acc = THRUST * (boosting ? BOOST_MULT : 1);
        ship.vx += Math.cos(ship.angle) * acc * dt;
        ship.vy += Math.sin(ship.angle) * acc * dt;
        G.fuel -= (boosting ? FUEL_BOOST : FUEL_THRUST) * dt;
        if (G.fuel <= 0) {
          G.fuel = 0;
          if (!G.reserveUsed) {
            toast('Fuel empty — press R for the emergency reserve');
            SD.Audio.alarm();
          }
        }
        // Exhaust particles from the tail.
        var tx = ship.x - Math.cos(ship.angle) * 12, ty = ship.y - Math.sin(ship.angle) * 12;
        G.particles.push({
          x: tx, y: ty,
          vx: -Math.cos(ship.angle) * 60 + (Math.random() - 0.5) * 30,
          vy: -Math.sin(ship.angle) * 60 + (Math.random() - 0.5) * 30,
          t: 0, max: 0.4, size: 2.5, color: 'rgba(255,180,90,A)'
        });
      }
      ship.thrusting = thrusting && G.fuel > 0;
      ship.boosting = boosting && ship.thrusting;
      if (ship.thrusting) SD.Audio.thrustStart(); else SD.Audio.thrustStop();

      // Drag + soft speed cap + sector bounds.
      ship.vx *= Math.max(0, 1 - DRAG * dt);
      ship.vy *= Math.max(0, 1 - DRAG * dt);
      var spd = Math.sqrt(ship.vx * ship.vx + ship.vy * ship.vy);
      if (spd > MAX_SPEED) { ship.vx *= MAX_SPEED / spd; ship.vy *= MAX_SPEED / spd; }
      ship.x += ship.vx * dt;
      ship.y += ship.vy * dt;
      if (ship.x < 20) { ship.x = 20; ship.vx = Math.abs(ship.vx) * 0.5; }
      if (ship.x > SD.SECTOR_W - 20) { ship.x = SD.SECTOR_W - 20; ship.vx = -Math.abs(ship.vx) * 0.5; }
      if (ship.y < 20) { ship.y = 20; ship.vy = Math.abs(ship.vy) * 0.5; }
      if (ship.y > SD.SECTOR_H - 20) { ship.y = SD.SECTOR_H - 20; ship.vy = -Math.abs(ship.vy) * 0.5; }

      // Asteroids drift slowly and spin.
      for (var a = 0; a < G.sector.asteroids.length; a++) {
        var ast = G.sector.asteroids[a];
        ast.x += ast.vx * dt;
        ast.y += ast.vy * dt;
        ast.rot += ast.spin * dt;
        if (ast.hitCd > 0) ast.hitCd -= dt;
        var ad = dist(ship.x, ship.y, ast.x, ast.y);
        if (ad < ast.r + 12 && (!ast.hitCd || ast.hitCd <= 0)) {
          ast.hitCd = 0.8;
          G.hull -= 9;
          G.shake = 9;
          var nx = (ship.x - ast.x) / (ad || 1), ny = (ship.y - ast.y) / (ad || 1);
          ship.vx = nx * 120 + ship.vx * 0.3;
          ship.vy = ny * 120 + ship.vy * 0.3;
          ast.vx -= nx * 20; ast.vy -= ny * 20;
          addFloat(ship.x, ship.y - 28, '-9 HULL', 'rgba(255,90,70,A)');
          burst(ship.x, ship.y, 'rgba(255,120,60,A)', 12, 110, 2.5);
          log('Struck an asteroid — hull -9.');
          SD.Audio.thud();
          updateHud();
          if (G.hull <= 0) { lose('The Starlight broke apart on the rocks.'); return; }
        }
      }

      // The star cooks the hull up close.
      var sd = dist(ship.x, ship.y, G.sector.star.x, G.sector.star.y);
      var heat = sd < G.sector.star.heatRadius ? 1 - sd / G.sector.star.heatRadius : 0;
      G.heat += (heat - G.heat) * Math.min(1, 4 * dt);
      if (heat > 0) {
        G.hull -= G.sector.star.heatDps * heat * dt;
        if (G.alarmCd <= 0) { G.alarmCd = 1.2; SD.Audio.alarm(); }
        if (G.hull <= 0) { lose('The Starlight flew too close to Helios Prime and burned.'); return; }
        updateHud();
      }

      // Interactions: scan / mine (hold E), dock / probe (press E).
      var near = nearestInteractable();
      G.scan = G.scan && near && near.kind === 'planet' && near.obj === G.scan.planet ? G.scan : null;
      G.mine = G.mine && near && near.kind === 'asteroid' && near.obj === G.mine.asteroid ? G.mine : null;
      if (!near) {
        setPrompt(G.fuel <= 0 && !G.reserveUsed ? 'R — emergency fuel reserve (+30)' : '');
      } else if (near.kind === 'planet') {
        setPrompt('E — scan ' + near.obj.name + ' (' + near.obj.kind + ', +' + near.obj.data + ' data)');
        if (input.down('KeyE')) {
          if (!G.scan) G.scan = { planet: near.obj, progress: 0 };
          G.scan.progress += dt / SCAN_TIME;
          G.tickCd -= dt;
          if (G.tickCd <= 0) { G.tickCd = 0.3; SD.Audio.tick(); }
          if (G.scan.progress >= 1) completeSurvey(near.obj);
        } else if (G.scan) {
          G.scan.progress -= dt * 0.5;
          if (G.scan.progress <= 0) G.scan = null;
        }
      } else if (near.kind === 'asteroid') {
        setPrompt('E — mine asteroid (' + near.obj.ore + ' ore)');
        if (input.down('KeyE')) {
          if (!G.mine) G.mine = { asteroid: near.obj, progress: 0 };
          G.mine.progress += dt / MINE_TIME;
          if (Math.random() < dt * 6) {
            G.particles.push({
              x: near.obj.x + (Math.random() - 0.5) * near.obj.r * 2,
              y: near.obj.y + (Math.random() - 0.5) * near.obj.r * 2,
              vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40,
              t: 0, max: 0.5, size: 2, color: 'rgba(255,215,106,A)'
            });
          }
          if (G.mine.progress >= 1) completeMine(near.obj);
        } else if (G.mine) {
          G.mine.progress -= dt;
          if (G.mine.progress <= 0) G.mine = null;
        }
      } else if (near.kind === 'station') {
        setPrompt('E — dock at Wayfarer Station');
        if (input.wasPressed('KeyE')) dock();
      } else if (near.kind === 'anomaly') {
        setPrompt(G.probeCd > 0 ? 'The Shimmer is settling… (' + Math.ceil(G.probeCd) + 's)' : 'E — probe the Shimmer (+90 data, risky)');
        if (input.wasPressed('KeyE')) probe();
      }

      // Emergency reserve.
      if (input.wasPressed('KeyR')) useReserve();

      // Out of fuel with the reserve already spent: adrift.
      if (G.fuel <= 0 && G.reserveUsed && spd < 5) {
        lose('Out of fuel, adrift between the stars.');
        return;
      }
      if (G.hull <= 0) { lose('Hull integrity lost.'); return; }

      // Pause / mute.
      if (input.wasPressed('KeyP')) {
        G.state = 'paused';
        SD.Audio.thrustStop();
        showPause(true);
      }
      if (input.wasPressed('KeyM')) {
        var m = SD.Audio.setMuted(!SD.Audio.isMuted());
        toast(m ? 'Sound muted' : 'Sound on');
      }
    } else if (G.state === 'docked') {
      if (input.wasPressed('KeyE') || input.wasPressed('Escape')) undock();
      if (input.wasPressed('Digit1')) dockAction('sell');
      if (input.wasPressed('Digit2')) dockAction('fuel');
      if (input.wasPressed('Digit3')) dockAction('repair');
    } else if (G.state === 'paused') {
      if (input.wasPressed('KeyP') || input.wasPressed('Escape')) {
        G.state = 'playing';
        showPause(false);
      }
    } else if (G.state === 'title') {
      if (input.wasPressed('Enter') || input.mouse.clicked) {
        G.state = 'playing';
        showTitle(false);
        SD.Audio.unlock();
        log('Survey run started. Good hunting, Captain.');
      }
    } else if (G.state === 'won' || G.state === 'lost') {
      if (input.wasPressed('KeyR')) { reset(); }
    }

    // Camera follows the ship, clamped to the sector.
    var zoom = G.camera.zoom;
    var vw = canvas.width / zoom, vh = canvas.height / zoom;
    var tx = clamp(G.ship.x, vw / 2, SD.SECTOR_W - vw / 2);
    var ty = clamp(G.ship.y, vh / 2, SD.SECTOR_H - vh / 2);
    if (vw >= SD.SECTOR_W) tx = SD.SECTOR_W / 2;
    if (vh >= SD.SECTOR_H) ty = SD.SECTOR_H / 2;
    var k = Math.min(1, 5 * dt);
    G.camera.x += (tx - G.camera.x) * k;
    G.camera.y += (ty - G.camera.y) * k;

    // Transient visuals age (frozen in screenshot staging and in pause).
    if (!G.shotMode && G.state !== 'paused') {
      for (var i = G.particles.length - 1; i >= 0; i--) {
        var pa = G.particles[i];
        pa.t += dt;
        pa.x += pa.vx * dt;
        pa.y += pa.vy * dt;
        if (pa.t >= pa.max) G.particles.splice(i, 1);
      }
      for (var j = G.floats.length - 1; j >= 0; j--) {
        G.floats[j].t += dt;
        if (G.floats[j].t >= G.floats[j].max) G.floats.splice(j, 1);
      }
      for (var q = G.pulses.length - 1; q >= 0; q--) {
        G.pulses[q].t += dt * 0.7;
        if (G.pulses[q].t >= 1) G.pulses.splice(q, 1);
      }
      G.shake = Math.max(0, G.shake - dt * 22);
    }
  }

  function screenToWorld(sx, sy) {
    var cam = G.camera;
    return {
      x: (sx - canvas.width / 2) / cam.zoom + cam.x,
      y: (sy - canvas.height / 2) / cam.zoom + cam.y
    };
  }

  // ---- screenshot staging --------------------------------------------
  // ?shot=title | flight | survey stages a fixed, deterministic scene
  // so the screenshots are real renders of this code in a known state.
  function stageShot(kind) {
    G.shotMode = true;
    showTitle(false);
    if (kind === 'title') {
      G.state = 'title';
      showTitle(true);
      // Card goes top-left so the ship, the star and the station all
      // stay visible: ship staged at screen (900, 500).
      el.title.classList.add('shot-left');
      G.ship.x = 1150; G.ship.y = 1400; G.ship.angle = -0.6;
      G.camera.x = 858; G.camera.y = 1288;
      return;
    }
    G.state = 'playing';
    var byId = {};
    G.sector.planets.forEach(function (p) { byId[p.id] = p; });
    if (kind === 'flight') {
      ['vireo', 'cinder', 'tharsis'].forEach(function (id) {
        var p = byId[id];
        p.surveyed = true;
        G.data += p.data;
        log('Surveyed ' + p.name + ' (' + p.kind + ') — ' + p.flavor + ' (+' + p.data + ' data)');
      });
      G.ship.x = 1900; G.ship.y = 1150; G.ship.vx = 40; G.ship.vy = -20; G.ship.angle = -0.5;
      G.ship.thrusting = true;
      G.fuel = 62; G.hull = 88; G.ore = 5; G.credits = 48;
      log('Mined 9 ore from an asteroid.');
      log('Docked at Wayfarer Station. Sold 4 ore for 48 credits.');
      G.camera.x = 1900; G.camera.y = 1150;
    } else if (kind === 'survey') {
      ['vireo', 'cinder', 'glaciem', 'tharsis', 'mire', 'bastion'].forEach(function (id) {
        var p = byId[id];
        p.surveyed = true;
        G.data += p.data;
        log('Surveyed ' + p.name + ' (' + p.kind + ') — ' + p.flavor + ' (+' + p.data + ' data)');
      });
      var gl = byId.glaciem;
      G.ship.x = 2470; G.ship.y = 720; G.ship.angle = -2.2;
      G.fuel = 48; G.hull = 76; G.ore = 9; G.credits = 96;
      G.scan = { planet: gl, progress: 1 };
      G.pulses.push({ x: gl.x, y: gl.y, r: gl.r, t: 0.3 });
      toast('+70 DATA — Glaciem charted', true);
      log('Mined 4 ore from an asteroid.');
      G.data += 90;
      log('Probed the Shimmer: impossible geometries, clean readings (+90 data).');
      // A nearby asteroid being worked, with fresh chips in the air.
      var near = G.sector.asteroids[0];
      near.x = 2560; near.y = 800;
      for (var i = 0; i < 10; i++) {
        G.particles.push({
          x: near.x + (Math.random() - 0.5) * 30, y: near.y + (Math.random() - 0.5) * 30,
          vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30,
          t: 0.2, max: 0.9, size: 2.2, color: 'rgba(255,215,106,A)'
        });
      }
      G.camera.x = 2560; G.camera.y = 660;
    }
    updateHud();
  }

  // Read-only state dump for headless play-testing (not part of play).
  SD.debugState = function () {
    if (!G) return null;
    return {
      state: G.state,
      x: Math.round(G.ship.x), y: Math.round(G.ship.y),
      vx: Math.round(G.ship.vx), vy: Math.round(G.ship.vy),
      fuel: Math.round(G.fuel * 10) / 10, hull: Math.round(G.hull),
      data: G.data, ore: G.ore, credits: G.credits,
      surveyed: G.sector.planets.filter(function (p) { return p.surveyed; }).length
    };
  };
  // Teleport the ship, for headless play-testing only.
  SD.debugTeleport = function (x, y) {
    if (!G) return;
    G.ship.x = x; G.ship.y = y; G.ship.vx = 0; G.ship.vy = 0;
    G.camera.x = x; G.camera.y = y;
  };

  // ---- boot -----------------------------------------------------------
  function resize() {
    var rect = stage.getBoundingClientRect();
    canvas.width = Math.max(320, Math.floor(rect.width));
    canvas.height = Math.max(240, Math.floor(rect.height));
  }

  function frame(t) {
    requestAnimationFrame(frame);
    var now = t / 1000;
    var dt = Math.min(0.05, now - (frame.last || now));
    frame.last = now;
    // The view height in world units is fixed, so the zoom follows
    // the canvas height on every frame (including staged shots).
    G.camera.zoom = canvas.height / VIEW_HEIGHT;
    // update() always runs: the paused branch inside it is what
    // listens for the resume key, so skipping it would trap the game.
    update(dt);
    SD.Render.draw({
      ctx: ctx, w: canvas.width, h: canvas.height, time: now,
      sector: G.sector, ship: G.ship, camera: G.camera,
      shake: G.shake, heat: G.heat,
      particles: G.particles, floats: G.floats, pulses: G.pulses,
      scan: G.scan, autopilot: G.autopilot
    });
    SD.Input.endFrame();
  }

  function init() {
    canvas = document.getElementById('game');
    ctx = canvas.getContext('2d');
    stage = document.getElementById('stage');
    SD.Input.attach(canvas);
    resize();
    window.addEventListener('resize', resize);
    reset();
    SD.Render.init(G.sector);
    // Dock panel buttons.
    document.getElementById('dockSell').addEventListener('click', function () { dockAction('sell'); });
    document.getElementById('dockFuel').addEventListener('click', function () { dockAction('fuel'); });
    document.getElementById('dockRepair').addEventListener('click', function () { dockAction('repair'); });
    document.getElementById('dockLeave').addEventListener('click', function () { undock(); });
    document.getElementById('endRestart').addEventListener('click', function () { reset(); });
    document.getElementById('titleStart').addEventListener('click', function () {
      if (G.state === 'title') {
        G.state = 'playing';
        showTitle(false);
        SD.Audio.unlock();
        log('Survey run started. Good hunting, Captain.');
      }
    });
    // Screenshot staging, if requested.
    var shot = new URLSearchParams(window.location.search).get('shot');
    if (shot === 'title' || shot === 'flight' || shot === 'survey') stageShot(shot);
    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
