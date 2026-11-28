'use strict';
// Boot and main loop.

(function boot() {
  SFX.init();
  Render.init(document.getElementById('game'));
  Input.init();
  UI.init();
  let last = performance.now();
  function loop(now) {
    let dt = (now - last) / 1000;
    last = now;
    if (!(dt > 0)) dt = 0;
    dt = Math.min(dt, 0.05);
    try {
      Game.update(dt);
      Render.frame(dt);
      UI.updateHUD();
      SFX.updateMusic(dt);
    } catch (e) {
      console.error(e);
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  const saveNow = () => { try { Game.save(); } catch (e) { /* ignore */ } };
  window.addEventListener('pagehide', saveNow);
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });
  window.__game = { Game, UI, Render };
})();
