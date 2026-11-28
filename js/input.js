'use strict';
// Keyboard, mouse and touch input.

const Input = {
  left: false, right: false, jumpPressed: false, touch: false,
  keys: {}, touchLeft: false, touchRight: false,

  init() {
    this.touch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => { this.keys = {}; this.sync(); });
    const cv = document.getElementById('game');
    cv.addEventListener('mousedown', (e) => { SFX.unlock(); this.onWorldClick(e.clientX, e.clientY, e.button); });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('touchstart', (e) => { SFX.unlock(); const t = e.changedTouches[0]; this.onWorldClick(t.clientX, t.clientY, 0); e.preventDefault(); }, { passive: false });
    document.addEventListener('pointerdown', () => SFX.unlock(), { capture: true });
  },

  typing() {
    const a = document.activeElement;
    return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA');
  },

  onKey(e, down) {
    if (this.typing()) { if (down && e.key === 'Enter') UI.onEnter && UI.onEnter(); return; }
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (down && this.keys[k]) { if (['ArrowLeft', 'ArrowRight', 'a', 'd'].includes(k)) return; }
    this.keys[k] = down;
    this.sync();
    if (!down || e.repeat) return;
    SFX.unlock();
    if (Game.mode !== 'play') { if (k === 'Enter') UI.onEnter && UI.onEnter(); return; }
    const p = Game.player;
    const map = { '1': 0, '2': 1, '3': 2, '4': 3, '5': 4, '6': 5 };
    if (k in map) { e.preventDefault(); const ab = playerAbilities(p)[map[k]]; if (ab) useAbility(p, ab); return; }
    switch (k) {
      case ' ': case 'w': case 'ArrowUp': if (!UI.blocking()) this.jumpPressed = true; e.preventDefault(); break;
      case 'e': case 'f': case 's': case 'ArrowDown': Game.interact(); e.preventDefault(); break;
      case 'r': case 'q': startAttack(p); break;
      case '7': case 'h': usePotion(p, 'hp'); break;
      case '8': case 'n': usePotion(p, 'mp'); break;
      case 'Tab': e.preventDefault(); cycleTarget(p); break;
      case 'c': UI.toggle('char'); break;
      case 'b': case 'i': UI.toggle('bags'); break;
      case 'l': UI.toggle('quests'); break;
      case 'm': UI.toggle('map'); break;
      case 'p': case 'k': UI.toggle('spells'); break;
      case 't': case 'j': UI.toggle('talents'); break;
      case 'o': case 'u': UI.toggle('crafts'); break;
      case 'Escape': UI.escape(); break;
    }
  },

  sync() {
    const K = this.keys;
    this.left = !!(K.a || K.ArrowLeft) || this.touchLeft;
    this.right = !!(K.d || K.ArrowRight) || this.touchRight;
  },

  onWorldClick(cx, cy, button) {
    if (Game.mode !== 'play' || !Game.player) return;
    UI.closeCtx();
    const g = Render.toGame(cx, cy);
    const hit = Render.pick(g.x, g.y);
    const p = Game.player;
    if (hit && hit.kind === 'mob') {
      if (p.target === hit.u || button === 2) startAttack(p);
      else setTarget(p, hit.u);
    } else if (hit && hit.kind === 'npc') {
      if (Math.abs(hit.n.x - p.x) < 70) UI.openNPC(hit.n.npc);
      else UI.error('Too far away - walk closer');
    } else if (!this.touch) {
      setTarget(p, null);
    }
  },
};
