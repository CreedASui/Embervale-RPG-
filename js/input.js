'use strict';
// Keyboard, mouse and touch input.

// Every keyboard action, its name in the key bindings window and its default keys.
const KEY_DEFS = [
  ['left', 'Move left', ['a', 'ArrowLeft']], ['right', 'Move right', ['d', 'ArrowRight']],
  ['up', 'Jump / climb up', ['w', 'ArrowUp']], ['jump', 'Jump', [' ']], ['down', 'Drop / climb down', ['s', 'ArrowDown']],
  ['interact', 'Interact / talk', ['e', 'f']], ['attack', 'Attack', ['r', 'q']],
  ['s1', 'Skill 1', ['1']], ['s2', 'Skill 2', ['2']], ['s3', 'Skill 3', ['3']], ['s4', 'Skill 4', ['4']],
  ['hp', 'Health potion', ['7', 'h']], ['mp', 'Mana potion', ['8', 'n']], ['recall', 'Recall to town', ['9']],
  ['mount', 'Mount', ['x', 'z']], ['target', 'Next target', ['Tab']],
  ['char', 'Character', ['c']], ['bags', 'Bags', ['b', 'i']], ['quests', 'Quests', ['l']], ['map', 'Map', ['m']],
  ['spells', 'Spells', ['p', 'k']], ['talents', 'Skill Tree', ['t', 'j']], ['crafts', 'Crafts', ['o', 'u']], ['chron', 'Deeds', ['y', 'g']],
];
const KEYS_STORE = 'embervale_keys';
const Keys = {
  binds: {}, rev: {},
  load() {
    const saved = Store.get(KEYS_STORE, null) || {};
    this.binds = {};
    for (const [a, , d] of KEY_DEFS) this.binds[a] = Array.isArray(saved[a]) ? [saved[a][0] || null, saved[a][1] || null] : [d[0], d[1] || null];
    this.index();
  },
  index() { this.rev = {}; for (const a in this.binds) for (const k of this.binds[a]) if (k) this.rev[k] = a; },
  // Bind a key (or null to clear); a key belongs to one action only.
  set(a, i, k) {
    if (k) for (const b in this.binds) this.binds[b] = this.binds[b].map((x) => (x === k ? null : x));
    this.binds[a][i] = k;
    Store.set(KEYS_STORE, this.binds);
    this.index();
  },
  reset() { Store.del(KEYS_STORE); this.load(); },
  held(K, a) { const b = this.binds[a]; return !!(b && ((b[0] && K[b[0]]) || (b[1] && K[b[1]]))); },
  label(k) { return { ' ': 'Space', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓' }[k] || (k.length === 1 ? k.toUpperCase() : k); },
  first(a) { const k = (this.binds[a] || []).find(Boolean); return k ? this.label(k) : ''; },
};

const Input = {
  left: false, right: false, up: false, down: false, jumpPressed: false, dropPressed: false, touch: false,
  keys: {}, touchLeft: false, touchRight: false, touchUp: false, touchDown: false,

  init() {
    Keys.load();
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
    if (this.capture) { // the key bindings window is waiting for a key
      if (down) { e.preventDefault(); const fn = this.capture; this.capture = null; fn(k); }
      return;
    }
    const act = Keys.rev[k];
    if (down && this.keys[k]) { if (act === 'left' || act === 'right') return; }
    this.keys[k] = down;
    this.sync();
    if (!down || e.repeat) return;
    SFX.unlock();
    if (Game.mode !== 'play') { if (k === 'Enter') UI.onEnter && UI.onEnter(); return; }
    const p = Game.player;
    if (k === 'Escape') { UI.escape(); return; }
    if (Game.paused) return; // the menu holds the world still: only Esc (to close it) does anything
    switch (act) {
      case 's1': case 's2': case 's3': case 's4': { // the skill wheel's buttons
        e.preventDefault();
        const id = p.slots[+act[1] - 1];
        if (id) useAbility(p, ABIL[id]); else UI.error(`Nothing on that button: choose abilities in Spells (${Keys.first('spells')})`, 'slot:' + (+act[1] - 1));
        break;
      }
      case 'up': case 'jump': if (!UI.blocking()) this.jumpPressed = true; e.preventDefault(); break;
      case 'down': if (footY(p) < GROUND && !p.air) this.dropPressed = true; else Game.interact(); e.preventDefault(); break;
      case 'interact': Game.interact(); e.preventDefault(); break;
      case 'attack': startAttack(p); break;
      case 'hp': usePotion(p, 'hp'); break;
      case 'mp': usePotion(p, 'mp'); break;
      case 'recall': startRecall(p); break;
      case 'mount': toggleMount(p); break;
      case 'target': e.preventDefault(); cycleTarget(p); break;
      case 'char': case 'bags': case 'quests': case 'map': case 'spells': case 'talents': case 'crafts': case 'chron': UI.toggle(act); break;
    }
  },

  sync() {
    const K = this.keys;
    this.left = Keys.held(K, 'left') || this.touchLeft;
    this.right = Keys.held(K, 'right') || this.touchRight;
    this.up = Keys.held(K, 'up') || this.touchUp;      // held: climb a rope
    this.down = Keys.held(K, 'down') || this.touchDown;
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
    if (Game.mode !== 'play' || !Game.player || Game.paused) return;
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
