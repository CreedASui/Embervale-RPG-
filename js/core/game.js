'use strict';
// World state: the current screen, its creatures, loot and objects; the update
// loop; screen transitions; interaction; saving.

const SAVE_KEY = 'embervale.v1';
// Every hero is kept under SAVE_KEY as { chars: [...] }. A copy of the last good store is kept
// beside it (SAVE_BAK, at most a minute old) and read when the store itself no longer parses; a
// store that parses in neither form is set aside (SAVE_BAD) before anything is written over it.
const SAVE_BAK = SAVE_KEY + '.bak', SAVE_BAD = SAVE_KEY + '.broken';
// This page's mark on the heroes it saves (with each hero's saveSeq count): a hero saved since by
// another tab or window has been taken over there, and this page stops saving it.
const SAVE_SESSION = uid();
const RESPAWN = { normal: 32, elite: 90, boss: 150 };

const Game = {
  mode: 'title', t: 0, player: null, screen: null,
  units: [], npcs: [], objects: [], projectiles: [], fx: [], particles: [], texts: [], drops: [], ground: [], waves: [], timers: [],
  screenState: {}, shake: 0, kick: 0, transition: null, zoneId: null, saveT: 0, playT: 0, paused: false,
  // saving: the last write failed (saveBad), another tab took the hero over (stale), the save count
  // this page last wrote or loaded (seqSeen), when the store last took this hero, when the copy was kept
  saveBad: false, stale: false, seqSeen: 0, lastSaveAt: 0, bakAt: 0,
  // hit-stop (see hitStop in combat.js): seconds of real time the world stays frozen, the unit that
  // shudders through it, when the last one began (game time), and the slow motion after a boss falls
  freeze: 0, frozenUnit: null, stopT: -9, slowT: 0,

  // ------------------------------------------------------------- lifecycle
  start(ch) {
    this.mode = 'play';
    this.t = 0;
    this.paused = false;
    this.saveBad = false; this.stale = false; this.seqSeen = ch.saveSeq || 0; this.lastSaveAt = Date.now(); this.saveT = 0;
    this.freeze = 0; this.frozenUnit = null; this.stopT = -9; this.slowT = 0; this.shake = 0; this.kick = 0;
    this.stingT = -9; this.stingQ = 0; // the loot-sting de-dupe starts afresh with the new hero's clock
    this.screenState = {};
    this.swarmT = null; this.swarm = null; this.goblinAt = null;
    this.player = makePlayer(ch);
    legendStart(this.player);
    this.zoneId = null;
    this.enterScreen(ch.screen in SCREENS ? ch.screen : FACTIONS[RACES[ch.race].faction].start, this.player.x);
    if (this.player.petAlive && (this.player.cls === 'hunter' || this.player.cls === 'warlock') && this.player.level >= 3) summonPet(this.player, this.player.cls === 'hunter' ? 'wolf' : 'skeleton');
    UI.enterWorld(this.player);
    // a hero saved under an older, steeper curve may already hold a level's worth of experience
    const was = this.player.level;
    for (const p = this.player; p.level < LEVEL_CAP && p.xp >= xpToNext(p.level);) { p.xp -= xpToNext(p.level); levelUp(p); }
    if (this.player.level > was) UI.log(`The early road is shorter now: you rise to level ${this.player.level}.`, 'xp');
    if (ch.handsNote) { UI.log(`${this.player.equip.weapon && this.player.equip.weapon.sub === 'staff' ? 'A staff needs both hands now' : 'Your weapon needs both hands'}: your ${escapeHTML(ch.handsNote)} is in your bags. A one-handed weapon leaves a hand free for it.`, 'sys', true); delete ch.handsNote; }
    coachStart(ch); // a hero who has played before gets no coach tips
    if (!ch.intro) { ch.intro = true; const p = this.player; if (UI.story) UI.story(p, () => UI.intro(p)); else UI.intro(p); } // the opening story, then the welcome
  },

  quit() {
    this.save();
    this.mode = 'title';
    this.paused = false;
    this.player = null;
    this.freeze = 0; this.frozenUnit = null; this.slowT = 0; this.stingT = -9; this.stingQ = 0;
    this.units = []; this.npcs = []; this.drops = []; this.projectiles = []; this.fx = []; this.particles = []; this.texts = []; this.ground = []; this.waves = [];
  },

  // ------------------------------------------------------------- screens
  goScreen(id, x, instant) {
    if (this.transition) return;
    if (instant) { this.enterScreen(id, x); this.transition = { t: 0, phase: 'in', dur: 0.35 }; return; }
    this.transition = { t: 0, phase: 'out', dur: 0.22, to: id, x };
    SFX.play('whoosh');
  },

  enterScreen(id, x) {
    const p = this.player;
    // pick up what was left on the ground of the old screen; what does not fit
    // stays there for when you come back
    const left = this.drops.filter((d) => !collectDrop(p, d, true));
    if (this.screen && this.screenState[this.screen.id]) this.screenState[this.screen.id].drops = left.map((d) => Object.assign(d, { landed: true, vy: 0, vx: 0, y: (d.gy || GROUND) - 6, full: true }));
    this.drops = [];
    const sc = SCREENS[id];
    this.screen = sc;
    if (typeof Preload !== 'undefined') Preload.enter(sc); // its art, and the next screens', ahead of the rest still streaming in
    questStepReset(); // the quest tracker's ways are worked out afresh from here
    WORLD_W = sc.w || VW;
    if (x > WORLD_W) x = WORLD_W - 34; // arriving from the left edge of the next screen
    this.projectiles = []; this.ground = []; this.waves = []; this.fx = []; this.texts = []; this.particles = []; this.timers = [];
    this.freeze = 0; this.frozenUnit = null; this.slowT = 0; this.kick = 0;
    const ss = this.screenState[id] || (this.screenState[id] = { dead: {}, gathered: {} });
    if (ss.drops) { this.drops = ss.drops; ss.drops = null; }
    // creatures
    this.units = [];
    this.plats = screenPlats(sc); this.ropes = screenRopes(sc);
    for (const sp of allSpawns(sc)) {
      if (ss.dead[sp.key] && ss.dead[sp.key] > this.t) continue;
      delete ss.dead[sp.key];
      this.units.push(dressMob(placeOnSpawn(makeMob(sp.mob, randi(sp.lv[0], sp.lv[1]), sp.x, sp.key), sp), sc));
    }
    // npcs and objects
    this.npcs = (sc.npcs || []).map((nid) => ({ npc: NPCS[nid], id: nid, x: NPCS[nid].x, y: GROUND, facing: NPCS[nid].x > WORLD_W / 2 ? -1 : 1, anim: { t: Math.random() * 5, walk: 0, atk: -1, hurt: 0 }, w: 30 * US, h: 62 * US * ((RACES[NPCS[nid].look.race] || RACES.human).look.h || 1) }));
    this.objects = (sc.objects || []).map((o, i) => Object.assign({ key: i, t0: Math.random() * 10 }, o)).concat(screenNodes(sc, ss));
    // player & companions
    p.x = clamp(x, 20, WORLD_W - 20); p.y = GROUND; p.gy = GROUND; p.air = false; p.dropT = 0; p.vx = 0; p.vy = 0; p.climb = null;
    p.target = null; p.autoAttack = false; p.cast = null; p.queued = null;
    if (p.pet && p.pet.alive) { p.pet.x = clamp(p.x - p.facing * 40, 16, WORLD_W - 16); p.pet.y = GROUND; p.pet.gy = GROUND; p.pet.vy = 0; p.pet.air = false; p.pet.auras = p.pet.auras.filter((a) => !a.debuff); this.units.push(p.pet); }
    else if (p.pet && !p.pet.alive) p.pet = null;
    resetEvents(); maybeGoblin(sc); legendEnter(sc);
    if (this.units.some((u) => u.guardMax && u.alive)) teachGuard(2.4); // a guarded foe here: its rule, once, before the fight (after the banner)
    // the first ropes: the coach says how to climb (the quest mark's tip waits for a ◆ to show: updatePlayer)
    if (UI.coach && this.ropes.length && coachDue(p.ch, 'rope')) UI.coach('rope');
    // bookkeeping
    p.ch.screen = id;
    if (HUBS.includes(id)) {
      if (!p.hubs.has(id)) { p.hubs.add(id); UI.toast(`Discovered ${sc.name}. You can now travel here.`, 'info'); }
      p.lastHub = id;
    }
    if (sc.zone !== this.zoneId) {
      const changed = this.zoneId !== null;
      this.zoneId = sc.zone;
      UI.zoneBanner(ZONES[sc.zone], sc.name, changed);
    } else UI.screenBanner(sc.name);
    Render.prepareScreen(sc);
    UI.dirty();
    this.save();
  },

  // ------------------------------------------------------------- update
  update(dt) {
    if (this.mode !== 'play' || this.paused) return;
    this.t += dt;
    this.playT += dt;
    const p = this.player;

    // transitions
    if (this.transition) {
      const tr = this.transition;
      tr.t += dt;
      if (tr.t >= tr.dur) {
        if (tr.phase === 'out') { this.enterScreen(tr.to, tr.x); this.transition = { t: 0, phase: 'in', dur: 0.25 }; }
        else this.transition = null;
      }
    }

    updatePlayer(p, dt);
    // screen edges
    if (p.alive && !this.transition) {
      const sc = this.screen;
      if (p.x < 6) { if (sc.left) this.goScreen(sc.left, 1e6); else p.x = 6; }
      else if (p.x > WORLD_W - 6) {
        if (sc.right && sc.rift && riftSealed()) { // a Rift room opens when it is cleared
          p.x = WORLD_W - 6;
          if (this.t > (this.sealMsgT || 0)) { this.sealMsgT = this.t + 3; UI.error('The way is sealed: defeat every creature here'); }
        } else if (sc.right) this.goScreen(sc.right, 34); else p.x = WORLD_W - 6;
      }
    }
    p.x = clamp(p.x, 4, WORLD_W - 4);

    for (const u of this.units) {
      if (u.kind === 'mob') updateMob(u, dt);
      else if (u.kind === 'pet') updatePet(u, dt);
      else if (u.kind === 'totem') updateTotem(u, dt);
    }
    // remove gone units: old corpses, crumbled servants, expired totems, dead pets
    this.units = this.units.filter((u) => !(u.gone || (u.kind === 'mob' && !u.alive && u.deadT > (u.dissolve ? 0.8 : 12)) || (u.kind === 'pet' && !u.alive && u.deadT > 6)));
    if (p.target && !this.units.includes(p.target)) p.target = null;

    updateProjectiles(dt);
    updateGround(dt);
    updateWaves(dt);
    for (let i = this.timers.length - 1; i >= 0; i--) if (this.timers[i].at <= this.t) { const tm = this.timers[i]; this.timers.splice(i, 1); withAbCtx(tm.ab || null, tm.fn); }
    this.updateDrops(dt);
    this.updateRespawns();
    updateEvents(dt);
    updateLegend(dt);
    updateAngler(dt);
    this.updateFx(dt);
    // the shake dies away smoothly (a big one lasts about half a second), the blow's kick in a tenth
    if (this.shake > 0) this.shake = Math.max(0, this.shake * Math.exp(-5 * dt) - 6 * dt);
    if (this.kick) { this.kick *= Math.exp(-30 * dt); if (Math.abs(this.kick) < 0.05) this.kick = 0; }

    this.saveT += dt;
    if (this.saveT > 20) { this.saveT = 0; this.save(); }
  },

  updateFx(dt) {
    for (let i = this.fx.length - 1; i >= 0; i--) { const f = this.fx[i]; f.t += dt; if (f.t >= f.life) this.fx.splice(i, 1); }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const q = this.particles[i];
      q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.g) q.vy += q.g * dt;
      if (q.t >= q.life) this.particles.splice(i, 1);
    }
    if (this.particles.length > 500) this.particles.splice(0, this.particles.length - 500);
    // floating text rises fast and eases to a stop, then hangs while it fades (a blow to the hero, and
    // what the hero earns, rise less); then, newest first, each text pushes out of its way the one
    // above it on its unit (ftPush) and any over another unit it overlaps (ftClear)
    const T = this.texts;
    for (let i = T.length - 1; i >= 0; i--) {
      const f = T[i];
      f.t += dt;
      if (f.t >= f.life || (f.cut != null && f.t - f.cut >= FT_CUT)) { f.gone = true; T.splice(i, 1); continue; }
      if (f.y0 == null) { f.push = f.push || 0; f.y0 = f.y + f.push; } // pushed in by hand, not by ftext
      const k = Math.min(1, f.t / 0.7);
      f.y = f.y0 - f.push - (f.kind === 'in' || f.kind === 'xp' || f.kind === 'rep' ? 24 : 52) * (1 - (1 - k) * (1 - k) * (1 - k));
      f.x += (f.vx || 0) * dt;
    }
    ftLayout(T);
  },

  updateRespawns() {
    if (this.t - (this._respT || 0) < 1) return; // about once a second
    this._respT = this.t;
    const sc = this.screen, ss = this.screenState[sc.id], p = this.player;
    for (const sp of allSpawns(sc)) {
      const key = sp.key, mx = sp.x;
      if (!ss.dead[key] || ss.dead[key] > this.t) continue;
      if (Math.abs(p.x - mx) < 230) continue;
      if (this.units.some((u) => u.spawnIdx === key && u.alive)) { delete ss.dead[key]; continue; }
      delete ss.dead[key];
      this.units = this.units.filter((u) => u.spawnIdx !== key);
      const m = dressMob(placeOnSpawn(makeMob(sp.mob, randi(sp.lv[0], sp.lv[1]), mx, key), sp), sc);
      this.units.push(m);
      if (m.gleam) gleamAnnounce(m);
      spawnFx('summon', mx, m.y, { color: '#ffffff' });
    }
    for (const k in ss.gathered) {
      if (ss.gathered[k] > this.t) continue;
      delete ss.gathered[k];
      const o = this.objects.find((x) => String(x.key) === k); // it grows back with a little sparkle
      if (o && o.t === 'node') regrowNode(sc, ss, o, this.objects);
      if (o) burstParticles(o.x, (o.y || GROUND) - 18, o.t === 'gather' ? GATHER[o.g].color : '#fff4c0', 10);
    }
  },

  // ------------------------------------------------------------- loot on the ground
  updateDrops(dt) {
    const p = this.player;
    let shine = 0;
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.t += dt;
      if (d.t < 0) continue; // part of a spray that has not left its boss or cache yet
      if (!d.landed) {
        d.vy += 1300 * dt; d.x += d.vx * dt; d.y += d.vy * dt;
        const dg = (d.gy || GROUND) - 6; // lands on the footing its owner stood on
        if (d.y >= dg) { d.y = dg; d.vy *= -0.35; d.vx *= 0.6; if (Math.abs(d.vy) < 60) { d.landed = true; d.vy = 0; this.dropLanded(p, d); } }
        d.x = clamp(d.x, 12, WORLD_W - 12);
      }
      // an epic or legendary piece of gear glitters where it lies (a few at a time), and waits a
      // moment longer before it is picked up, so it is seen first
      const fine = d.item && d.item.q >= 4 && d.item.kind === 'equip';
      if (fine && d.landed && shine++ < DROP_SHINE.max && (d.spk = (d.spk || 0) - dt) <= 0) {
        d.spk += 1 / DROP_SHINE.rate;
        this.particles.push({ x: d.x + rand(-9, 9), y: d.y - rand(2, 16), vx: rand(-6, 6), vy: rand(-46, -26), life: DROP_SHINE.life, t: 0, c: QUALITY[d.item.q].color, s: rand(2.5, 4), sp: 1 });
      }
      if (!p.alive || d.t < (fine ? 0.9 : 0.35)) continue;
      const dx = p.x - d.x;
      if (Math.abs(dx) < 80 && Math.abs(p.y - d.y) < 90 && d.t > (fine ? 0.9 : 0.6) && !d.full) d.x += sign(dx) * Math.min(Math.abs(dx), 260 * dt);
      if (Math.abs(dx) < 22 && Math.abs(p.y - 20 - d.y) < 60) {
        if (collectDrop(p, d, false)) this.drops.splice(i, 1);
      }
    }
  },

  // A piece of gear touches the ground: an upgrade for the hero gets a green arrow; a rare or
  // finer one rings out with a sting of its quality (one at a time: within 0.4 s only a finer
  // one sounds again), and a legendary bursts and shakes the view.
  dropLanded(p, d) {
    const it = d.item;
    if (!it || it.kind !== 'equip') return;
    d.up = typeof isUpgrade === 'function' && isUpgrade(p, it);
    const q = Math.min(5, it.q || 0);
    if (q < 3) return;
    if (!(this.t - (this.stingT || 0) < 0.4 && (this.stingQ || 0) >= q)) { this.stingT = this.t; this.stingQ = q; SFX.play('drop' + q); }
    if (q >= 5) { burstParticles(d.x, d.y - 10, QUALITY[5].color, 24); shake(3); }
  },

  // ------------------------------------------------------------- interaction
  nearestInteractable() {
    const p = this.player;
    let best = null, bd = 1e9;
    const consider = (kind, o, x, r) => { const d = Math.abs(p.x - x); if (d < r && d < bd) { bd = d; best = { kind, o }; } };
    for (const n of this.npcs) consider('npc', n, n.x, 56);
    for (const o of this.objects) {
      if (o.t === 'door') consider('door', o, o.x, 46);
      else if (o.t === 'gather' && !this.screenState[this.screen.id].gathered[o.key] && questNeedsGather(p, o.g)) consider('gather', o, o.x, 40);
      else if (o.t === 'sign') consider('sign', o, o.x, 40);
      else if (o.t === 'node' && !this.screenState[this.screen.id].gathered[o.key] && Math.abs(footY(p) - (o.y || GROUND)) < 30) consider('node', o, o.x, 44);
      else if (o.t === 'bank') consider('bank', o, o.x, 50);
      else if (o.t === 'cache' && !o.open) consider('cache', o, o.x, 56);
      else if (o.t === 'cache' && empowerLeft(p)) consider('empower', o, o.x, 56); // opened: its empowerment attempts
      else if (o.t === 'fishspot') consider('fishspot', o, o.x, 64);
      else if (o.t === 'cookfire') consider('cookfire', o, o.x, 44);
    }
    return best;
  },

  interact() {
    const p = this.player;
    if (!p.alive || this.transition || UI.blocking()) return;
    if (p.fish) return fishPress(p);
    const it = this.nearestInteractable();
    if (!it) return;
    if (it.kind === 'npc') { p.facing = sign(it.o.x - p.x) || p.facing; it.o.facing = -p.facing; UI.openNPC(it.o.npc); SFX.play('talk'); }
    else if (it.kind === 'door') {
      const o = it.o;
      if (o.needs && !p.done.has(o.needs)) { UI.error(o.needsMsg || 'The gate is sealed. You need an Obsidian Key.'); return; }
      if (o.rift) { UI.openRift(); SFX.play('talk'); return; }
      if (o.heroic && p.level >= LEVEL_CAP) { // the Citadel has a harder face for heroes at the cap
        UI.pick('The Obsidian Citadel', 'Heroic: every foe is far stronger, and the lords of the Citadel yield Rift Shards and pieces of your class regalia (the full spoils once a day).', [['Normal', () => { SFX.play('door'); this.goScreen(o.to, o.tx); }], ['Heroic', () => { SFX.play('door'); this.goScreen(o.heroic, o.tx); }]]);
        return;
      }
      SFX.play('door'); // doors work in combat too
      this.goScreen(o.to, o.tx);
    } else if (it.kind === 'gather') {
      if (p.cast) return;
      if (inCombat(p) && this.units.some((u) => u.kind === 'mob' && u.alive && u.state === 'chase')) { UI.error('You are in combat'); return; }
      if (Math.abs(it.o.x - p.x) > 4) p.facing = it.o.x > p.x ? 1 : -1;
      p.cast = { gather: true, obj: it.o, el: 0, total: 1.4, name: `${GATHER[it.o.g].verb}...` };
      SFX.play('gather');
    } else if (it.kind === 'node') {
      if (p.cast) return;
      if (inCombat(p) && this.units.some((u) => u.kind === 'mob' && u.alive && u.state === 'chase')) { UI.error('You are in combat'); return; }
      startNode(p, it.o);
    } else if (it.kind === 'cache') {
      riftOpenCache(p, it.o);
    } else if (it.kind === 'empower') {
      UI.openEmpower();
    } else if (it.kind === 'fishspot') {
      startFishing(p);
    } else if (it.kind === 'cookfire') {
      UI.openCooking();
    } else if (it.kind === 'bank') {
      UI.openBank();
      SFX.play('door');
    } else if (it.kind === 'sign') {
      UI.toast(`${it.o.text}  →`, 'info');
    }
  },

  // ------------------------------------------------------------- saving
  save() {
    const p = this.player;
    if (!p || this.mode !== 'play' || this.stale) return;
    const ch = p.ch, r = readSaves(), i = r.all.chars.findIndex((c) => c && c.id === ch.id);
    // saved since by another tab or window: that one has the hero now, and this one stops saving
    if (i >= 0 && savedElsewhere(r.all.chars[i], this.seqSeen)) { this.goStale(); return; }
    if (typeof wardrobeScan === 'function') wardrobeScan(p); // looks of everything owned are kept
    Object.assign(ch, {
      // a fallen hero is kept at the half health it rises with (never at none)
      level: p.level, xp: p.xp, money: p.money, x: Math.round(p.x), hp: p.hp > 0 ? Math.max(1, Math.round(p.hp)) : Math.round(p.st.maxHp * 0.5), res: Math.round(p.res),
      equip: p.equip, bags: p.bags, bagSlots: p.bagSlots, prof: p.prof, tools: p.tools, talents: p.talents, ranks: p.ranks, rankV: 2, slots: p.slots, quests: p.quests, done: [...p.done], hubs: [...p.hubs], lastHub: p.lastHub,
      tonic: p.tonic ? Object.assign({}, p.tonic, { left: Math.round(p.tonic.left) }) : null,
      petAlive: !!(p.pet && p.pet.alive), played: (ch.played || 0) + this.playT, kills: p.kills, deaths: p.deaths,
      shards: p.shards, riftTier: p.riftTier, recipes: p.recipes, // renown is the Chronicle's (shared by all heroes)
      meal: p.meal ? Object.assign({}, p.meal, { left: Math.round(p.meal.left) }) : null,
    });
    Chron.save();
    this.playT = 0;
    if (!this.screen.cave) ch.screen = this.screen.id;
    else {
      // reload outside the cave, at its entrance
      ch.screen = caveExit(this.screen);
      const door = (SCREENS[ch.screen].objects || []).find((o) => o.t === 'door' && SCREENS[o.to] && SCREENS[o.to].cave);
      ch.x = door ? door.x : 120;
    }
    ch.saveSeq = this.seqSeen + 1; ch.saveBy = SAVE_SESSION;
    if (i >= 0) r.all.chars[i] = ch; else r.all.chars.push(ch);
    const now = Date.now();
    if (r.cur && now - this.bakAt > 60000) { const raw = Store.raw(SAVE_KEY); if (raw != null) Store.setRaw(SAVE_BAK, raw); this.bakAt = now; } // the last good store, kept
    const ok = writeSaves(r, r.all);
    // a failed write says so on screen until one goes through again, and is tried every 10 s meanwhile
    if (ok) { this.seqSeen = ch.saveSeq; this.lastSaveAt = now; if (this.saveBad) UI.saveOk(); }
    else { UI.saveFail(); this.saveT = 10; }
    this.saveBad = !ok;
  },
  // Another tab or window wrote the store (main.js hears it): if it saved this hero since this page
  // did, it has taken the hero over.
  checkStale(raw) {
    const p = this.player;
    if (!p || this.mode !== 'play' || this.stale) return;
    const all = parseSaves(raw), c = all && all.chars.find((x) => x && x.id === p.ch.id);
    if (c && savedElsewhere(c, this.seqSeen)) this.goStale();
  },
  goStale() { this.stale = true; UI.saveStale(); },
};

// A store of heroes ({ chars: [...] }) as read or parsed, or null when it is not one.
const asSaves = (v) => (v && Array.isArray(v.chars) ? v : null);
function parseSaves(raw) {
  if (raw == null) return null;
  try { return asSaves(JSON.parse(raw)); } catch (e) { return null; }
}
// What is stored: the store (null when it does not read as one), whether something unreadable is
// there instead (broken), and the heroes to go on from (the store, else the kept copy, else none).
function readSaves() {
  const cur = asSaves(Store.get(SAVE_KEY, null)), broken = !cur && Store.raw(SAVE_KEY) != null;
  return { cur, broken, all: cur || asSaves(Store.get(SAVE_BAK, null)) || { chars: [] } };
}
// Writes the heroes over what readSaves read (r). A full store makes room by dropping the kept copy.
function writeSaves(r, all) {
  if (r.broken && Store.raw(SAVE_BAD) == null) Store.setRaw(SAVE_BAD, Store.raw(SAVE_KEY));
  let ok = Store.set(SAVE_KEY, all);
  if (!ok && Store.raw(SAVE_BAK) != null) { Store.del(SAVE_BAK); ok = Store.set(SAVE_KEY, all); }
  return ok;
}
// A stored hero saved by another page since this one last wrote or loaded it (seq).
function savedElsewhere(c, seq) { return (c.saveSeq || 0) > seq && c.saveBy !== SAVE_SESSION; }

// Caves and dungeons save their entrance, so a reload starts outside.
function caveExit(sc) {
  const exit = (sc.objects || []).find((o) => o.t === 'door' && o.kind === 'exit');
  if (exit) return exit.to;
  if (sc.rift) return 'sr0';
  if (sc.zone === 'citadel') return 'fs5';
  return ZONES[sc.zone].hub;
}

function loadCharacters() { return readSaves().all.chars.filter(Boolean); }
// Each returns whether the store took it.
function deleteCharacter(id) {
  const r = readSaves();
  r.all.chars = r.all.chars.filter((c) => c && c.id !== id);
  // the kept copy forgets the hero too, so falling back on it never brings a deleted hero back
  const bak = asSaves(Store.get(SAVE_BAK, null));
  if (bak) { bak.chars = bak.chars.filter((c) => c && c.id !== id); Store.set(SAVE_BAK, bak); }
  return writeSaves(r, r.all);
}
function storeCharacter(ch) {
  const r = readSaves();
  r.all.chars.push(ch);
  return writeSaves(r, r.all);
}

// ----------------------------------------------------------------- loot
function finishGather(p, o) {
  if (o.t === 'node') { finishNode(p, o); return; }
  const ss = Game.screenState[Game.screen.id];
  if (ss.gathered[o.key]) return;
  ss.gathered[o.key] = Game.t + GATHER_RESPAWN;
  burstParticles(o.x, GROUND - 20, GATHER[o.g].color, 12);
  SFX.play('loot');
  questProgress(p, (ob) => ob.t === 'gather' && ob.g === o.g);
  Game.save();
}

// The glitter over an epic or legendary piece on the ground: sparkles a second per piece, how
// long each lives, and how many pieces glitter at once (6 pieces x 5 alive: 30 sparkles at most).
const DROP_SHINE = { rate: 6, life: 0.8, max: 6 };
// Loot hops out of whatever dropped it. A boss, an elite, a rare or gleaming creature, a glint
// goblin and a Rift cache (at.cache) spray theirs: wider, one piece after another (m.fanN counts
// them), so a big haul fans out across the ground instead of landing in a heap.
function dropAt(m, d) {
  const fan = !!(m.cache || (m.kind === 'mob' && (m.rank !== 'normal' || m.tpl.rare || m.tpl.hoard || m.gleam)));
  const i = fan ? (m.fanN = (m.fanN || 0) + 1) - 1 : 0;
  d.x = m.x + rand(-10, 10); d.y = m.y - m.h * 0.5; d.gy = m.fly ? floorBelow(d.x, m.y) : (m.gy == null ? floorBelow(d.x, m.y) : m.gy); d.vx = fan ? rand(-160, 160) : rand(-110, 110); d.vy = rand(-420, -260); d.t = -0.12 * i;
  Game.drops.push(d);
}

// The loot line: the amount comes first and bold, and pieces of one kind picked up together
// (three ores from one vein) are counted on one line instead of three.
function logLoot(it) {
  const n = it.count || 1, key = it.kind === 'mat' ? it.mid : null, L = Game.lootLine;
  const html = (k) => `You receive loot: ${k > 1 ? `<b class="qty">${k} ×</b> ` : ''}<span style="color:${QUALITY[it.q].color}">[${escapeHTML(it.name)}]</span>`;
  if (key && L && L.key === key && Game.t - L.t < 2.5 && L.el && L.el.isConnected) { L.n += n; L.t = Game.t; L.el.innerHTML = html(L.n); return; }
  Game.lootLine = { key, n, t: Game.t, el: UI.log(html(n), 'loot', true) };
}

function collectDrop(p, d, silent) {
  if (d.money) { p.money += d.money; if (!silent) { UI.log(`You loot ${fmtMoney(d.money)}.`, 'money'); SFX.play('coin'); } return true; }
  if (d.quest) {
    const o = d.quest;
    questProgress(p, (ob) => ob === o);
    if (!silent) SFX.play('loot');
    return true;
  }
  if (d.item) {
    if (!addItem(p, d.item)) { if (!d.full && !silent) UI.error('Inventory is full: it stays on the ground', 'bags'); d.full = true; return false; }
    d.full = false;
    if (!silent) { SFX.play('loot'); UI.flyIcon(d.item, d.x, d.y); } // into the bags, where the eye can follow it
    // the first piece better than what is worn: the coach says how to put it on
    if (!silent && d.item.kind === 'equip' && coachDue(p.ch, 'gear') && (d.up || (typeof isUpgrade === 'function' && isUpgrade(p, d.item))) && UI.coach) UI.coach('gear');
    logLoot(d.item);
    if (d.item.q >= 3) UI.toast(`${QUALITY[d.item.q].name} item: ${d.item.name}!`, d.item.q >= 5 ? 'legendary' : d.item.q >= 4 ? 'epic' : 'rare');
    if (d.item.q >= 5 && !silent) SFX.play('levelup');
    return true;
  }
  return true;
}

// Gear qualities a kill drops (0 poor .. 5 legendary). Bosses drop rare gear
// early and epic, then legendary, later on; elites always drop something, and
// ordinary creatures now and then drop a rare, epic or (late) legendary find.
// The floor rises with level: grey, white and green pieces in the first lands, only greens
// up to the Cinderpeak, and from there on only the rare finds, twice as often.
// With a hero given (`p`), a dry spell raises the chance of a rare find until one
// is certain (p.ch.lootDry counts the kills since the last one; grey creatures do
// not count and get no help); the list is then marked `forced`. `aim` is the share of the
// rare finds from creatures of level `aimLvl` up that are aimed: cut to better what the hero wears
// (aimedFind), as the sure find of a dry spell always is. (From level 10 a hero wears quest rewards
// a green seldom betters, and the levels 13 to 16 went by with one upgrade or none.)
// `reach`: an aimed find is cut for the hero, so it is made at the hero's own level when the creature
// stood a level or two below it (a hero mostly hunts at or just under their level, and a piece of the
// creature's level was then a step down from what they wore).
const RARE_FIND = { early: 0.01, late: 0.02, lateLvl: 18, aimLvl: 10, start: 0.7, sure: 1.8, aim: 0.75, reach: 2 };
function gearDropQualities(rank, L, tpl, p) {
  const r = Math.random;
  if (rank === 'boss') {
    // epics are a prize, not a wage: a zone boss usually drops rare gear, the last ones epic
    if (tpl.final) return [5, r() < 0.4 ? 5 : 4];
    if (L >= 24) return [r() < 0.12 ? 5 : r() < 0.6 ? 4 : 3, 3];
    if (L >= 17) return [r() < 0.04 ? 5 : r() < 0.4 ? 4 : 3, 3];
    if (L >= 11) return [r() < 0.25 ? 4 : 3, r() < 0.5 ? 3 : 2];
    return [r() < 0.06 ? 4 : 3, 2];
  }
  if (rank === 'elite') {
    const x = r();
    return [L >= 20 && x < 0.01 ? 5 : L >= 10 && x < 0.05 ? 4 : x < 0.35 || L >= RARE_FIND.lateLvl ? 3 : 2];
  }
  const out = [];
  if (L <= 5) { if (r() < 0.08) out.push(r() < 0.3 ? 1 : 2); else if (r() < 0.03) out.push(0); }
  else if (L < RARE_FIND.lateLvl) { if (r() < 0.07) out.push(2); }
  // the rare find: about one kill in 100 (one in 50 late), never more than 180 (90) apart;
  // an epic about one kill in 1,250 at any level, and from level 20 a legendary one in 10,000
  const late = L >= RARE_FIND.lateLvl, F = late ? RARE_FIND.late : RARE_FIND.early;
  let chance = F, forced = false;
  if (p && p.ch && xpLevelMult(L, p.level) > 0) {
    const d = (p.ch.lootDry = (p.ch.lootDry || 0) + 1), s = RARE_FIND.start / F, e = RARE_FIND.sure / F;
    chance = d >= e ? 1 : d <= s ? 0.6 * F : 0.6 * F + 0.03 * F * (d - s);
    forced = d >= e;
  }
  if (r() < chance) {
    const x = r();
    out.push(L >= 20 && x < (late ? 0.005 : 0.01) ? 5 : L >= 10 && x < (late ? 0.04 : 0.08) ? 4 : 3);
    if (forced) out.forced = true;
  }
  return out;
}

const BEAST_ARCH = ['wolf', 'bear', 'boar', 'bat', 'croc', 'crab', 'spider', 'scorpion', 'beetle', 'drake'];
const MAT_DROP = { hide: 0.4, cloth: 0.35, ore: 0.3, herb: 0.35 };
function matDropType(tpl) {
  if (BEAST_ARCH.includes(tpl.arch)) return 'hide';
  if (tpl.arch === 'elemental') return 'ore';
  if (tpl.arch === 'treant') return 'herb';
  if (tpl.arch === 'humanoid') return 'cloth';
  return null;
}

function rollLoot(m, p) {
  const tpl = m.tpl, L = m.level, rank = m.rank;
  if (tpl.hoard) return hoardLoot(m, p);
  const out = [];
  const beast = !tpl.money;
  if (!beast && Math.random() < (rank === 'normal' ? 0.8 : 1)) out.push({ money: Math.round(randi(L * 3 + 2, L * 7 + 6) * (rank === 'boss' ? 8 : rank === 'elite' ? 3 : 1)) });
  if (tpl.junk && Math.random() < 0.55) out.push({ item: makeJunk(tpl.junk[0], L * 4 + 3, tpl.junk[1]) });
  if (beast && rank === 'normal' && Math.random() < 0.2) out.push({ money: randi(L, L * 3 + 2) });
  const clsFor = () => (Math.random() < 0.75 ? p.cls : pick(CLASS_ORDER));
  // a summoned add or an echo drops no gear: it neither counts toward a rare find nor ends a dry spell
  const real = !m.summoned && !m.echo, qs = gearDropQualities(rank, L, tpl, real ? p : null);
  // a find that ends a long dry spell is aimed: cut to better what the hero wears (aimedFind), and
  // so are three in four of those from level 10 on; a legendary, which is one of a kind, comes for the weakest slot
  const aimed = real && rank === 'normal' && qs.some((q) => q >= 3) && (qs.forced || (L >= RARE_FIND.aimLvl && Math.random() < RARE_FIND.aim));
  const cut = aimed ? Math.max(L, Math.min(p.level, L + RARE_FIND.reach)) : L;
  for (const q of qs) {
    const own = rank !== 'normal' || q >= 3; // bosses, elites and rare finds fit your class
    const lv = aimed && q >= 3 ? cut : L;
    const req = Math.min(LEVEL_CAP, rank === 'normal' ? itemReq(lv) : L);
    const cls = own ? p.cls : clsFor(), ilvl = lv + (rank === 'normal' ? 0 : 1) + (q >= 4 ? 1 : 0);
    // a legendary passes over the ones the hero already has, and over the others in this haul
    const notUq = out.map((d) => d.item && d.item.uq).filter(Boolean);
    if (q >= 5) notUq.push(...ownedUniques(p, ilvl));
    // the talent effects of a find for the hero's own class favour the talents they have learned
    const spec = { ilvl, req, q, cls, build: q >= 3 && cls === p.cls ? heroBuild(p) : undefined, notUq, prefix: rank === 'boss' && !out.some((d) => d.item && d.item.kind === 'equip') ? tpl.lootPrefix : undefined };
    if (aimed && q >= 3 && q < 5) { out.push({ item: aimedFind(p, spec) }); continue; }
    if (aimed && q >= 5) {
      spec.slot = weakestSlot(p, cut);
      const held = spec.slot === 'weapon' && p.equip.weapon;
      if (held) spec.sub = pick(CLASSES[p.cls].weapons.filter((s) => isTwoHand({ slot: 'weapon', sub: s }) === isTwoHand(held)));
      // the off hand of a hero who fights with two weapons takes a one-hander, not a shield
      if (spec.slot === 'offhand' && dualHand(p)) { spec.slot = 'weapon'; spec.sub = pick(CLASSES[p.cls].dualOff); }
    }
    out.push({ item: genEquip(spec) });
  }
  if (real && p.ch && out.some((d) => d.item && d.item.q >= 3)) p.ch.lootDry = 0;
  // crafting materials: beasts drop hides, humanoids cloth, elementals ore
  // and treants herbs; bosses drop a pile
  const mt = tierForLevel(L), mat = matDropType(tpl);
  if (mat && Math.random() < (rank === 'normal' ? MAT_DROP[mat] : 1)) out.push({ item: makeMat(mat + mt, rank === 'boss' ? randi(3, 5) : rank === 'elite' ? randi(2, 3) : randi(1, 2)) });
  // bags: the size grows with the zone
  if (Math.random() < (rank === 'boss' ? 0.25 : rank === 'elite' ? 0.1 : 0.02)) out.push({ item: makeBag(Math.min(8, zoneBagSize(mt) + (Math.random() < 0.15 ? 1 : 0))) });
  // potions are a find, not a wage: merchants and alchemists keep a hero supplied
  if (Math.random() < (rank === 'normal' ? 0.015 : 0.3)) {
    const tier = L >= 28 && rank !== 'normal' ? 6 : L >= 25 ? 5 : L >= 19 ? 4 : L >= 13 ? 3 : L >= 7 ? 2 : 1;
    out.push({ item: makePotion((p.resType === 'mana' && Math.random() < 0.5 ? 'mp' : 'hp') + tier, 1) });
  }
  // quest items: each miss raises the next kill's chance, until the item is certain (questLootChance);
  // the misses are kept per objective on the quest (st.miss), so they last through a reload
  for (const { o, st, i } of questLootFor(p, tpl.id)) {
    const miss = (st.miss || (st.miss = []))[i] || 0;
    if (Math.random() < questLootChance(o, miss)) { out.push({ quest: o, name: o.item }); st.miss[i] = 0; }
    else st.miss[i] = miss + 1;
  }
  return out;
}

function onMobDeath(m, killer) {
  const p = Game.player;
  m.deadT = 0; m.vx = 0;
  // the killing blow knocks the body away from the one who struck it (a boss falls where it stands)
  if (killer && isPlayerSide(killer) && m.rank !== 'boss' && !m.fly) {
    const d = Math.sign(m.x - killer.x) || killer.facing || 1;
    m.vx = d * (m.rank === 'elite' ? 80 : 140); m.vy = -170; m.air = true;
  }
  SFX.play(m.rank === 'boss' ? 'bossdie' : 'die');
  // the hero's own kills hold the world still a little longer; a boss's fall then plays slowly
  // (a bright ping marks the hero's own killing blow: a boss has its own fall, a pet's or a totem's kill none)
  if (killer && killer.kind === 'player') {
    if (m.rank === 'boss') { hitStop(0.2, m, 0.2, true); Game.slowT = 0.6; if (typeof haptic === 'function') haptic('confirm'); }
    else { hitStop(m.summoned || m.swarm ? 0.05 : m.rank === 'elite' ? 0.12 : 0.09, m, 0.12, true); SFX.play('kill'); }
  }
  const credit = (killer && isPlayerSide(killer)) || m.threat.has(p) || (p.pet && m.threat.has(p.pet));
  const kp = talentOwner(killer);
  if (kp && kp.alive) talentOnKill(kp);
  if (m.spawnIdx != null) Game.screenState[Game.screen.id].dead[m.spawnIdx] = Game.t + RESPAWN[m.rank] * (m.rank === 'normal' ? rand(0.85, 1.15) : 1);
  legendMobDeath(m);
  dismissSummons(m); // its summoned help falls with it
  if (!credit || !p.alive) return;
  p.kills++;
  // (a Rift creature is worth more with every tier, for the Legend ranks; Heir's Boon speeds a younger hero)
  const xp = Math.round(killXP(m.level, m.rank, p.level) * (m.tpl.xp || 1) * (m.summoned ? 0.3 : m.swarm ? SWARM.xp : 1) * (m.gleam ? GLEAM.xp : 1)
    * (m.riftMob && Game.rift ? 1 + 0.05 * Game.rift.tier : 1) * heirBoon(p));
  if (xp > 0) giveXP(p, xp);
  questOnKill(p, m.tpl.id);
  for (const d of rollLoot(m, p)) if ((!m.summoned && !m.echo) || d.quest || d.money) dropAt(m, d);
  legendKill(p, m);
  if (m.swarm) swarmKill(p);
  if (m.rank === 'boss') { UI.toast(`${m.name} has been defeated!`, 'epic'); shake(10); }
  // the end of the story is told once a hero: a later fall of the Eclipse King is a fight like others
  if (m.tpl.final && !Game.screen.rift && !Game.screen.heroic && !victorySeen(p)) { p.ch.vhalorDown = true; setTimeout0(2.5, () => UI.victory(p)); }
  if (p.target === m) chainTarget(p, m);
}

// Has this hero seen the end of the story? (p.ch.vhalorDown; a hero from before it was kept who has
// handed in the last quest has.)
function victorySeen(p) {
  if (p.ch.vhalorDown) return true;
  for (const k in QUESTS) if (QUESTS[k].final && p.done.has(k)) return true;
  return false;
}

// After the hero's target falls: the nearest creature already in the fight (one on the hero's footing
// before one on another ledge) becomes the target, and the weapon keeps swinging if it is in reach.
// A calm creature is never picked up this way; with no fighter left the body stays selected.
function chainTarget(p, m) {
  p.autoAttack = false;
  let next = null, best = 1e9;
  for (const u of Game.units) {
    if (u.kind !== 'mob' || !u.alive || u === m) continue;
    if (!(u.state === 'chase' || u.threat.has(p) || (p.pet && u.threat.has(p.pet)))) continue;
    const s = Math.abs(u.x - p.x) + (sameLevel(p, u) ? 0 : 400);
    if (s < best) { best = s; next = u; }
  }
  if (!next) return;
  setTarget(p, next);
  const a = autoAttackInfo(p);
  if (!hasFlag(p, 'stealth')) p.autoAttack = a.ranged ? Math.abs(next.x - p.x) <= a.range : inMelee(p, next);
}
