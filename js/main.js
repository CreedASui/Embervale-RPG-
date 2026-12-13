'use strict';
// Boot and main loop.

// The shortest time between two frames (ms): refreshes that come sooner are skipped.
const FRAME_MIN_MS = 10;

function boot(resume) {
  // the loading screen's list first (js/preload.js), so its art is asked for ahead of the whole world's
  if (typeof Preload !== 'undefined') Preload.begin();
  SFX.init();
  ART_Q.bulk = true; // what Render.init asks for at boot streams in behind the loading screen's list
  Render.init(document.getElementById('game'));
  ART_Q.bulk = false;
  Input.init();
  UI.init();
  // after a live update of the hosted page, drop the player back into their character
  if (resume && resume.charId && loadCharacters().some((c) => c.id === resume.charId)) { UI.sel = resume.charId; UI.play(); }
  let last = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    // On a 120 Hz (or faster) screen every other refresh is skipped: the game runs at 60 frames a
    // second there, sparing the battery. (A 90 Hz screen keeps every refresh: one in two would be 45.)
    if (now - last < FRAME_MIN_MS && now >= last) return;
    // under the loading screen nothing is drawn and the world waits (after a live update the hero is
    // back in it): its work has the thread to itself until it hands over (js/preload.js finish)
    if (typeof Preload !== 'undefined' && !Preload.done && typeof Boot !== 'undefined' && Boot.el && Boot.doneAt == null) { last = now; return; }
    let dt = (now - last) / 1000;
    last = now;
    if (!(dt > 0)) dt = 0;
    dt = Math.min(dt, 0.05);
    try {
      // a hit-stop holds the world (and its camera) still for a few frames of real time
      if (Game.freeze > 0 && Game.mode === 'play' && !Game.paused) { Game.freeze -= dt; Render.frame(0); }
      else {
        let s = 1; // slow motion after a boss falls
        if (Game.slowT > 0 && !Game.paused) { Game.slowT -= dt; s = 0.35; }
        Game.update(dt * s);
        Render.frame(dt * s);
      }
      UI.updateHUD(dt);
      SFX.updateMusic(dt);
    } catch (e) {
      console.error(e);
    }
  }
  requestAnimationFrame(loop);
  const saveNow = () => { try { Game.save(); } catch (e) { /* ignore */ } };
  window.addEventListener('pagehide', saveNow);
  document.addEventListener('visibilitychange', () => {
    // gone to the background (an app switch, a tab change): saved, and the menu opens so the world waits
    if (document.hidden) { saveNow(); try { UI.autoPause(); } catch (e) { /* ignore */ } }
    // pause sound while the game is in the background (phone app switch, tab change)
    try { if (SFX.ctx) { if (document.hidden) SFX.ctx.suspend(); else SFX.ctx.resume(); } } catch (e) { /* ignore */ }
  });
  // the same hero saved from another tab or window: this one stops saving it (Game.checkStale)
  window.addEventListener('storage', (e) => { if (e.key === SAVE_KEY) { try { Game.checkStale(e.newValue); } catch (err) { /* ignore */ } } });
  window.__game = { Game, UI, Render };
  // decode the first minutes' art under the loading screen, then hand over to hero selection
  if (typeof Preload !== 'undefined') Preload.run(); else if (typeof Boot !== 'undefined') Boot.done();
}

(function start() {
  const hot = window.claude && window.claude.hot;
  if (hot && typeof hot.snapshot === 'function') {
    try { hot.snapshot(() => { try { Game.save(); } catch (e) { /* ignore */ } return Game.player ? { charId: Game.player.ch.id } : {}; }); } catch (e) { /* ignore */ }
  }
  if (hot && typeof hot.ready === 'function') hot.ready(boot);
  else boot((hot && hot.data) || {});
})();
