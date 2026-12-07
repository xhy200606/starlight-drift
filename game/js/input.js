// input.js — keyboard and mouse state for Starlight Drift.
// The game reads this each frame; nothing here owns game logic.
// Keys are tracked by their `code` so layouts do not matter.
(function () {
  'use strict';
  var SD = window.SD || (window.SD = {});

  var keys = {};
  var pressed = {};
  var mouse = { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 };

  function onKeyDown(e) {
    if (e.repeat) return;
    keys[e.code] = true;
    pressed[e.code] = true;
    SD.Audio.unlock();
    // Keep the page from scrolling on game keys.
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(e.code) >= 0) {
      e.preventDefault();
    }
  }

  function onKeyUp(e) {
    keys[e.code] = false;
  }

  function onMouseMove(e) {
    var rect = SD.canvasEl.getBoundingClientRect();
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;
  }

  function onMouseDown(e) {
    var rect = SD.canvasEl.getBoundingClientRect();
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;
    mouse.clicked = true;
    mouse.clickX = mouse.x;
    mouse.clickY = mouse.y;
    SD.Audio.unlock();
  }

  function attach(canvasEl) {
    SD.canvasEl = canvasEl;
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    canvasEl.addEventListener('mousemove', onMouseMove);
    canvasEl.addEventListener('mousedown', onMouseDown);
    // Clicking a DOM overlay (title, dock panel) also unlocks audio.
    document.addEventListener('mousedown', function () { SD.Audio.unlock(); });
  }

  // True while the key is held down.
  function down(code) { return !!keys[code]; }
  // True only on the frame the key went down; consumed by endFrame().
  function wasPressed(code) { return !!pressed[code]; }
  function anyPressed(codes) {
    for (var i = 0; i < codes.length; i++) if (pressed[codes[i]]) return true;
    return false;
  }
  function endFrame() {
    pressed = {};
    mouse.clicked = false;
  }

  SD.Input = {
    attach: attach,
    down: down,
    wasPressed: wasPressed,
    anyPressed: anyPressed,
    endFrame: endFrame,
    mouse: mouse
  };
})();
