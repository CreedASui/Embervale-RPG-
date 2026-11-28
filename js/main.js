'use strict';
// Boot and main loop.

function boot(resume) {
  SFX.init();
  Render.init(document.getElementById('game'));
  Input.init();
  UI.init();
  // after a live update of the hosted page, drop the player back into their character
  if (resume && resume.charId && loadCharacters().some((c) => c.id === resume.charId)) { UI.sel = resume.charId; UI.play(); }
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
}

(function start() {
  const hot = window.claude && window.claude.hot;
  if (hot && typeof hot.snapshot === 'function') {
    try { hot.snapshot(() => { try { Game.save(); } catch (e) { /* ignore */ } return Game.player ? { charId: Game.player.ch.id } : {}; }); } catch (e) { /* ignore */ }
  }
  if (hot && typeof hot.ready === 'function') hot.ready(boot);
  else boot((hot && hot.data) || {});
})();
