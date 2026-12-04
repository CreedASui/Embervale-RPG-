'use strict';
// Keyboard, mouse and touch input.

const Input = {
  left: false, right: false, up: false, down: false, jumpPressed: false, dropPressed: false, touch: false,
  keys: {}, touchLeft: false, touchRight: false, touchUp: false, touchDown: false,

  init() {
    this.touch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => { this.keys = {}; this.sync(); });
    const cv = document.getElementById('game');
    cv.addEventListener('mousedown', (e) => { SFX.unlock(); this.onWorldClick(e.clientX, e.clientY, e.button); });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    this.initStick(cv);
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
    const map = { '1': 0, '2': 1, '3': 2, '4': 3 }; // the skill wheel's buttons
    if (k in map) { e.preventDefault(); const id = p.slots[map[k]]; if (id) useAbility(p, ABIL[id]); else UI.error('Nothing on that button: choose abilities in Spells (P)'); return; }
    switch (k) {
      case ' ': case 'w': case 'ArrowUp': if (!UI.blocking()) this.jumpPressed = true; e.preventDefault(); break;
      case 's': case 'ArrowDown': if (footY(p) < GROUND && !p.air) this.dropPressed = true; else Game.interact(); e.preventDefault(); break;
      case 'e': case 'f': Game.interact(); e.preventDefault(); break;
      case 'r': case 'q': startAttack(p); break;
      case '7': case 'h': usePotion(p, 'hp'); break;
      case '8': case 'n': usePotion(p, 'mp'); break;
      case '9': startRecall(p); break;
      case 'x': case 'z': toggleMount(p); break;
      case 'Tab': e.preventDefault(); cycleTarget(p); break;
      case 'c': UI.toggle('char'); break;
      case 'b': case 'i': UI.toggle('bags'); break;
      case 'l': UI.toggle('quests'); break;
      case 'm': UI.toggle('map'); break;
      case 'p': case 'k': UI.toggle('spells'); break;
      case 't': case 'j': UI.toggle('talents'); break;
      case 'o': case 'u': UI.toggle('crafts'); break;
      case 'y': case 'g': UI.toggle('chron'); break;
      case 'Escape': UI.escape(); break;
    }
  },

  sync() {
    const K = this.keys;
    this.left = !!(K.a || K.ArrowLeft) || this.touchLeft;
    this.right = !!(K.d || K.ArrowRight) || this.touchRight;
    this.up = !!(K.w || K.ArrowUp) || this.touchUp;      // held: climb a rope
    this.down = !!(K.s || K.ArrowDown) || this.touchDown;
  },

  // Floating stick (touch screens): a touch that starts on the left half of the
  // world and drags walks the hero; pushing up jumps. A quick tap without a drag
  // still picks targets and NPCs. Touches on the right half are plain taps.
  stick: null,
  STICK_R: 46,
  initStick(cv) {
    cv.addEventListener('touchstart', (e) => {
      SFX.unlock(); e.preventDefault();
      for (const t of e.changedTouches) {
        // the stick lives in screen space: in a scrolling town the camera must not drag it along
        const g = Render.toGame(t.clientX, t.clientY); g.x -= Render.camX || 0; g.y += Render.camY || 0;
        if (g.x < VW / 2 && !this.stick && Game.mode === 'play') this.stick = { id: t.identifier, x0: g.x, y0: g.y, cx: t.clientX, cy: t.clientY, t0: performance.now(), on: false, jumped: false };
        else this.onWorldClick(t.clientX, t.clientY, 0);
      }
    }, { passive: false });
    const move = (e) => {
      const s = this.stick;
      if (!s) return;
      for (const t of e.changedTouches) {
        if (t.identifier !== s.id) continue;
        e.preventDefault();
        const g = Render.toGame(t.clientX, t.clientY); g.x -= Render.camX || 0; g.y += Render.camY || 0;
        let dx = g.x - s.x0, dy = g.y - s.y0;
        if (!s.on) { if (Math.hypot(dx, dy) < 9) continue; s.on = true; UI.stick(true, s.x0, s.y0); }
        // the base follows the thumb so changing direction is quick
        const d = Math.hypot(dx, dy), R = this.STICK_R;
        if (d > R) { s.x0 += dx * (1 - R / d); s.y0 += dy * (1 - R / d); dx = g.x - s.x0; dy = g.y - s.y0; }
        this.touchLeft = dx < -R * 0.28; this.touchRight = dx > R * 0.28; this.touchUp = dy < -R * 0.45; this.touchDown = dy > R * 0.45; this.sync();
        if (dy < -R * 0.62) { if (!s.jumped && !UI.blocking()) this.jumpPressed = true; s.jumped = true; } else if (dy > -R * 0.3) s.jumped = false;
        // pulling the stick down drops through the ledge you stand on
        if (dy > R * 0.7) { if (!s.dropped) this.dropPressed = true; s.dropped = true; } else if (dy < R * 0.35) s.dropped = false;
        UI.stick(true, s.x0, s.y0, dx, dy);
      }
    };
    const end = (e) => {
      const s = this.stick;
      if (!s) return;
      for (const t of e.changedTouches) {
        if (t.identifier !== s.id) continue;
        if (!s.on && performance.now() - s.t0 < 450) this.onWorldClick(s.cx, s.cy, 0);
        this.stick = null; this.touchLeft = false; this.touchRight = false; this.touchUp = false; this.touchDown = false; this.sync();
        UI.stick(false);
      }
    };
    window.addEventListener('touchmove', move, { passive: false });
    window.addEventListener('touchend', end);
    window.addEventListener('touchcancel', end);
  },

  onWorldClick(cx, cy, button) {
    if (Game.mode !== 'play' || !Game.player) return;
    UI.closeCtx();
    if (Game.player.fish && !UI.blocking()) { fishPress(Game.player); return; } // a line is out: any tap on the world works the reel
    const g = Render.toGame(cx, cy);
    const hit = Render.pick(g.x, g.y);
    const p = Game.player;
    if (hit && hit.kind === 'mob') {
      if (p.target === hit.u || button === 2) startAttack(p);
      else setTarget(p, hit.u);
    } else if (hit && hit.kind === 'npc') {
      // talk from anywhere on the screen; the hero turns to face them
      if (p.alive && Math.abs(hit.n.x - p.x) > 4) p.facing = hit.n.x > p.x ? 1 : -1;
      UI.openNPC(hit.n.npc);
    } else if (!this.touch) {
      setTarget(p, null);
    }
  },
};
