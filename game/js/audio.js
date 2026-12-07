// audio.js — synthesized sound effects for Starlight Drift.
// Everything is generated with the Web Audio API: no audio files,
// no network. Sound starts only after the first user gesture
// (browsers block audio before that) and M toggles mute.
(function () {
  'use strict';
  var SD = window.SD || (window.SD = {});

  var ctx = null;
  var master = null;
  var muted = false;
  var thrustNodes = null;

  function ensure() {
    if (ctx) return true;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
      return true;
    } catch (e) {
      return false;
    }
  }

  function unlock() {
    if (ensure() && ctx.state === 'suspended') ctx.resume();
  }

  function setMuted(m) {
    muted = !!m;
    if (master) master.gain.value = muted ? 0 : 0.5;
    return muted;
  }

  function isMuted() { return muted; }

  // One short tone: frequency, seconds, wave shape, volume, slide-to.
  function tone(freq, dur, type, vol, slideTo) {
    if (!ensure() || muted) return;
    var t0 = ctx.currentTime;
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
    g.gain.setValueAtTime(vol || 0.2, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  // A short burst of filtered noise (impacts, mining chips, static).
  function noise(dur, vol, filterFreq) {
    if (!ensure() || muted) return;
    var t0 = ctx.currentTime;
    var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource();
    src.buffer = buf;
    var filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = filterFreq || 1200;
    var g = ctx.createGain();
    g.gain.setValueAtTime(vol || 0.25, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filt);
    filt.connect(g);
    g.connect(master);
    src.start(t0);
  }

  // The engine hum while thrusting: a low sawtooth through a lowpass.
  function thrustStart() {
    if (!ensure() || muted || thrustNodes) return;
    var osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 52;
    var filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 320;
    var g = ctx.createGain();
    g.gain.value = 0.0001;
    g.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.08);
    osc.connect(filt);
    filt.connect(g);
    g.connect(master);
    osc.start();
    thrustNodes = { osc: osc, g: g };
  }

  function thrustStop() {
    if (!thrustNodes) return;
    var nodes = thrustNodes;
    thrustNodes = null;
    try {
      nodes.g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.08);
      nodes.osc.stop(ctx.currentTime + 0.1);
    } catch (e) { /* already stopped */ }
  }

  var Audio = {
    unlock: unlock,
    setMuted: setMuted,
    isMuted: isMuted,
    thrustStart: thrustStart,
    thrustStop: thrustStop,
    // A scan tick while the survey ring fills.
    tick: function () { tone(880, 0.06, 'square', 0.08); },
    // A planet fully surveyed: two rising notes.
    surveyDone: function () { tone(523, 0.14, 'sine', 0.22); setTimeout(function () { tone(784, 0.22, 'sine', 0.22); }, 110); },
    // Ore chipped off a rock.
    mine: function () { tone(1560, 0.07, 'triangle', 0.16); noise(0.08, 0.12, 3200); },
    // Docking clunk.
    dock: function () { tone(140, 0.18, 'sine', 0.3, 70); noise(0.1, 0.14, 500); },
    // Coins for a sale.
    coins: function () { tone(1320, 0.08, 'sine', 0.16); setTimeout(function () { tone(1760, 0.12, 'sine', 0.16); }, 90); },
    // The Shimmer lashing out.
    zap: function () { tone(220, 0.35, 'sawtooth', 0.25, 1800); noise(0.25, 0.2, 4000); },
    // Hull taking a hit.
    thud: function () { tone(90, 0.2, 'sine', 0.35, 45); noise(0.15, 0.22, 700); },
    // Warning when fuel or hull runs low.
    alarm: function () { tone(660, 0.12, 'square', 0.1); setTimeout(function () { tone(440, 0.12, 'square', 0.1); }, 140); },
    // Victory fanfare: four ascending notes.
    fanfare: function () {
      var notes = [523, 659, 784, 1047];
      notes.forEach(function (f, i) { setTimeout(function () { tone(f, 0.3, 'triangle', 0.22); }, i * 140); });
    },
    // Mission failed: a low falling tone.
    fail: function () { tone(330, 0.9, 'sawtooth', 0.2, 55); }
  };

  SD.Audio = Audio;
})();
