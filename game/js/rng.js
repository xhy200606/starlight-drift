// rng.js — deterministic random numbers for Starlight Drift.
// The whole sector is generated from one fixed seed, so every load
// plays the same sector. Nothing here reads the clock or the network.
(function () {
  'use strict';
  var SD = window.SD || (window.SD = {});

  // mulberry32: a small, fast, seedable PRNG with a uniform [0, 1) output.
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // A tiny helper wrapper so the rest of the game reads like plain English.
  function makeRng(seed) {
    var next = mulberry32(seed);
    return {
      // Uniform float in [0, 1).
      f: function () { return next(); },
      // Uniform float in [min, max).
      range: function (min, max) { return min + (max - min) * next(); },
      // Uniform integer in [min, max] inclusive.
      int: function (min, max) { return Math.floor(min + (max - min + 1) * next()); },
      // Pick one element of an array.
      pick: function (arr) { return arr[Math.floor(next() * arr.length)]; },
      // Angle in [0, 2π).
      angle: function () { return next() * Math.PI * 2; }
    };
  }

  SD.mulberry32 = mulberry32;
  SD.makeRng = makeRng;
  // The one seed for the whole game. Change it and the sector changes.
  SD.SEED = 20261204;
})();
