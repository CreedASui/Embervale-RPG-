'use strict';
// Quest log logic: availability, progress, rewards.

function questFinisher(q) { return q.to || q.giver; }

function questStatus(p, q) {
  if (q.daily && !p.quests[q.id]) { // two bounties a day, each once
    const done = dailyDone(p);
    if (done.includes(q.id)) return 'done';
    if (q.hub && !bountyOffer(q.hub).includes(q.id)) return 'off'; // not posted this half-day (one already taken keeps going)
    if (done.length >= DAILY_PER_DAY) return 'locked';
  }
  if (p.done.has(q.id) && !q.daily) return 'done';
  const st = p.quests[q.id];
  if (st) return questIsComplete(p, q) ? 'complete' : 'active';
  if (q.faction && q.faction !== RACES[p.race].faction) return 'locked';
  if ((q.pre || []).some((x) => !p.done.has(x))) return 'locked';
  if (p.level < Math.max(1, q.lvl - 2)) return 'low';
  return 'available';
}

function questIsComplete(p, q) {
  const st = p.quests[q.id];
  if (!st) return false;
  return (q.obj || []).every((o, i) => (st.prog[i] || 0) >= o.n);
}

function objLabel(o) {
  if (o.t === 'kill') return o.label || `${MOBS[Array.isArray(o.m) ? o.m[0] : o.m].name} slain`;
  if (o.t === 'loot') return o.item;
  if (o.t === 'gather') return GATHER[o.g].name;
  return '';
}

function acceptQuest(p, qid) {
  const q = QUESTS[qid];
  if (questStatus(p, q) !== 'available') return;
  p.quests[qid] = { prog: (q.obj || []).map(() => 0) };
  questBuild(p, q); // the offer just seen is the one paid out, whatever talents come before then
  questStepReset();
  UI.log(`Quest accepted: ${q.name}`, 'quest');
  SFX.play('questaccept');
  if (!q.obj) UI.toast(`Deliver to ${NPCS[q.to].name}`, 'info');
  if (UI.coach) UI.coach('quest'); // the first one: the tracker and its way line
  UI.dirty();
  Game.save();
}

function abandonQuest(p, qid) {
  delete p.quests[qid];
  UI.log(`Quest abandoned: ${QUESTS[qid].name}`, 'quest');
  UI.dirty();
  Game.save();
}

function questProgress(p, matchFn, label) {
  for (const qid in p.quests) {
    const q = QUESTS[qid], st = p.quests[qid];
    (q.obj || []).forEach((o, i) => {
      if (!matchFn(o) || st.prog[i] >= o.n) return;
      st.prog[i]++;
      const name = objLabel(o);
      // one line per objective: a second tick while it shows counts on in place
      UI.toast(`${name}: ${st.prog[i]}/${o.n}`, 'quest', 'q:' + qid + ':' + i);
      UI.trackerBump(qid, i);
      if (questIsComplete(p, q)) { UI.toast(`${q.name} complete! Return to ${NPCS[questFinisher(q)].name}.`, 'gold'); SFX.play('questdone'); }
      UI.dirty();
    });
  }
}

function questOnKill(p, mobId) {
  questProgress(p, (o) => o.t === 'kill' && (Array.isArray(o.m) ? o.m.includes(mobId) : o.m === mobId));
}

// Which quest-loot can this creature drop for the player right now? Each entry is the objective,
// the quest's state and the objective's index in it.
function questLootFor(p, mobId) {
  const out = [];
  for (const qid in p.quests) {
    const q = QUESTS[qid], st = p.quests[qid];
    (q.obj || []).forEach((o, i) => { if (o.t === 'loot' && o.from.includes(mobId) && st.prog[i] < o.n) out.push({ o, st, i }); });
  }
  return out;
}

// The chance a kill drops a quest item after `miss` kills in a row without one: each miss adds a
// quarter of the base chance, and by twice the expected kills the item is certain (a 35% drop
// never takes more than 6 kills, a 60% one more than 4).
function questLootChance(o, miss) {
  return miss >= Math.ceil(2 / o.p) - 1 ? 1 : Math.min(1, o.p * (1 + 0.25 * miss));
}

function questNeedsGather(p, g) {
  for (const qid in p.quests) {
    const q = QUESTS[qid], st = p.quests[qid];
    if ((q.obj || []).some((o, i) => o.t === 'gather' && o.g === g && st.prog[i] < o.n)) return true;
  }
  return false;
}

function questNeedsMob(p, mobId) {
  for (const qid in p.quests) if (questWantsMob(p, QUESTS[qid], mobId)) return true;
  return false;
}
// A creature a quest needs whose plate shows, so its ◆ can be seen (the coach's 'mark' tip waits for one).
function questMarkShown(p) {
  for (const u of Game.units) if (u.kind === 'mob' && u.alive && plateShown(p, u) && questNeedsMob(p, u.tpl.id)) return true;
  return false;
}
// Does this one quest still need this creature (to slay it, or for what it drops)?
function questWantsMob(p, q, mobId) {
  const st = p.quests[q.id];
  return !!st && (q.obj || []).some((o, i) => st.prog[i] < o.n && ((o.t === 'kill' && (Array.isArray(o.m) ? o.m.includes(mobId) : o.m === mobId)) || (o.t === 'loot' && o.from.includes(mobId))));
}

// ----------------------------------------------------------------- the way to a quest
// Where an objective is done, as screen ids: the screens whose creatures die for it (or drop what
// it asks for), or that hold the things it asks to gather. Never the Rift's rooms or the Heroic
// halls. The world does not change, so each objective is worked out once.
const _objWhere = {};
function objTargets(q, i) {
  const k = q.id + ':' + i;
  if (_objWhere[k]) return _objWhere[k];
  const o = q.obj[i], mobs = o.t === 'kill' ? [].concat(o.m) : o.t === 'loot' ? o.from : null, out = [];
  for (const id in SCREENS) {
    const s = SCREENS[id];
    if (s.rift || s.heroic) continue;
    if (mobs ? (s.spawns || []).some(([m]) => mobs.includes(m)) : o.t === 'gather' && (s.objects || []).some((x) => x.t === 'gather' && x.g === o.g)) out.push(id);
  }
  return (_objWhere[k] = out);
}
// The first objective of a quest the hero has not finished (-1: none left, or no objectives).
function questOpenObj(p, q) {
  const st = p.quests[q.id];
  return st && q.obj ? q.obj.findIndex((o, i) => (st.prog[i] || 0) < o.n) : -1;
}
// Where the quest's next step is done: the screens of its first open objective, or, once it is
// complete (or for a delivery), the screen of the one who takes it in.
function questTargets(p, q) {
  const i = questOpenObj(p, q);
  if (i >= 0) return objTargets(q, i);
  const n = NPCS[questFinisher(q)];
  return n && SCREENS[n.screen] ? [n.screen] : [];
}
// The ways out of a screen a hero can take: its edges, and its doors (a sealed one once its quest is
// done). The Rift's rooms and the Heroic halls are no road.
function questLinks(p, id) {
  const s = SCREENS[id], out = [], open = (to) => SCREENS[to] && !SCREENS[to].rift && !SCREENS[to].heroic;
  if (!s) return out;
  if (s.left && open(s.left)) out.push({ to: s.left, how: 'left' });
  if (s.right && open(s.right)) out.push({ to: s.right, how: 'right' });
  for (const o of s.objects || []) if (o.t === 'door' && open(o.to) && (!o.needs || p.done.has(o.needs))) out.push({ to: o.to, how: 'door', door: o });
  return out;
}
// Screens from `from`, walked breadth-first: { id: [steps, the first link taken] }.
function questReach(p, from) {
  const seen = { [from]: [0, null] }, q = [from];
  for (let k = 0; k < q.length; k++) {
    const c = q[k], [d, first] = seen[c];
    for (const l of questLinks(p, c)) if (!(l.to in seen)) { seen[l.to] = [d + 1, first || l]; q.push(l.to); }
  }
  return seen;
}
// The next step on the way to a quest's nearest target from the screen the hero stands on:
// { target, how: 'here' | 'left' | 'right' | 'door', door, hops, fly } or null (no road, or inside the
// Rift or the Heroic halls). Of targets equally near, one in the land of the quest's giver comes
// first. `fly`: for a far target (5+ screens), a town the hero has found to fly to when the walk to the
// nearest stable and on from that town is still 3 or more screens shorter than the road.
// Kept per screen, quest, objective and quests done (cleared as the hero moves and takes or hands in quests).
const STEP = { fly: 5, flyGain: 3 };
let _steps = {}, _stables = null;
// The screens where a flight starts (a stable master stands there), found once.
function stableScreens() { return _stables || (_stables = Object.keys(NPCS).filter((k) => NPCS[k].stable && SCREENS[NPCS[k].screen]).map((k) => NPCS[k].screen)); }
function questStepReset() { _steps = {}; }
function questStep(p, q) {
  const sc = typeof Game !== 'undefined' && Game.screen;
  if (!sc || sc.rift || sc.heroic) return null;
  const key = `${sc.id}:${q.id}:${questOpenObj(p, q)}:${p.done.size}`;
  if (key in _steps) return _steps[key];
  const reach = questReach(p, sc.id), zone = questZone(q);
  let best = null;
  for (const t of questTargets(p, q)) {
    const r = reach[t];
    if (!r) continue;
    if (!best || r[0] < best.hops || (r[0] === best.hops && SCREENS[t].zone === zone && SCREENS[best.target].zone !== zone)) best = { target: t, hops: r[0], link: r[1] };
  }
  let out = null;
  if (best) {
    out = { target: best.target, how: best.link ? best.link.how : 'here', door: best.link ? best.link.door || null : null, hops: best.hops, fly: null };
    if (best.hops >= STEP.fly) {
      let toStable = Infinity; // first the walk to a stable
      for (const st of stableScreens()) if (reach[st] && reach[st][0] < toStable) toStable = reach[st][0];
      let near = best.hops - STEP.flyGain - toStable + 1;
      for (const h of p.hubs || []) {
        if (h === sc.id || !SCREENS[h]) continue;
        const r = questReach(p, h)[best.target];
        if (r && r[0] < near) { near = r[0]; out.fly = h; }
      }
    }
  }
  return (_steps[key] = out);
}

// At the level cap, the next thing to do: the Rift (its gate on the Rift Terrace), then the Heroic
// Citadel (its gate in the Frostspire), then the Rift's next tier. { text, screen } or null.
let _gates = null;
function endgameStep(p) {
  if (p.level < LEVEL_CAP) return null;
  if (!_gates) { // the screens with the Rift's gate and the Heroic gate, found once
    const gate = (test) => Object.keys(SCREENS).find((id) => !SCREENS[id].rift && (SCREENS[id].objects || []).some((o) => o.t === 'door' && test(o)));
    _gates = { rift: gate((o) => o.kind === 'riftgate'), heroic: gate((o) => o.heroic) };
  }
  const { rift, heroic } = _gates, tier = p.riftTier || 0;
  if (!rift) return null;
  if (!tier) return { text: 'Endgame: the Rift', screen: rift };
  if (!p.ch.heroicUntil && heroic) return { text: 'Endgame: the Heroic Citadel', screen: heroic };
  const next = typeof riftUnlocked === 'function' ? riftUnlocked(p) : tier + 1;
  return { text: next > tier ? `Rift tier ${next}` : `The Rift, tier ${tier}`, screen: rift };
}

// NPC dialog content
function npcQuests(p, npcId) {
  const turnin = [], available = [], active = [];
  for (const q of Object.values(QUESTS)) {
    const s = questStatus(p, q);
    if (s === 'complete' && questFinisher(q) === npcId) turnin.push(q);
    else if (s === 'active' && questFinisher(q) === npcId) active.push(q);
    else if (s === 'available' && q.giver === npcId) available.push(q);
  }
  return { turnin, available, active };
}

function npcMarker(p, npcId) {
  const n = npcQuests(p, npcId);
  if (n.turnin.length) return n.turnin.every((q) => q.daily) ? 'dturnin' : 'turnin';
  if (n.available.length) return n.available.every((q) => q.daily) ? 'daily' : 'available';
  if (n.active.length) return 'active';
  return null;
}

// Rewards are generated deterministically per character so the offer is stable.
const _rewardCache = {};
// The chance a quest's gear comes out a quality finer for a hero (uncommon by the quest's level).
const QUEST_FINER = { rare: (lvl) => (lvl < 10 ? 0.1 : lvl < 18 ? 0.25 : 0.5), epic: 0.1 };
// The zone a quest belongs to: where its giver stands.
function questZone(q) { const n = NPCS[q.giver]; return (n && SCREENS[n.screen] && SCREENS[n.screen].zone) || 'world'; }
// The build a quest's gear leans to: the hero's as it was when they took the quest (kept on the
// quest, st.bt, so the offer stays as shown through any talents learned or unlearned on the way;
// a quest taken before this was kept gets it the first time it is asked), else the hero's now.
function questBuild(p, q) {
  const st = p.quests && p.quests[q.id];
  if (st && st.bt) { const b = st.bt.ids.slice(); if (!b.length) b.tree = st.bt.tree || []; return b; }
  const b = heroBuild(p);
  if (st) st.bt = { ids: b.slice(), tree: b.length ? undefined : b.tree };
  return b;
}
function questRewards(p, q) {
  // a rare or finer offer's talent effects lean to the hero's build (questBuild)
  const build = questBuild(p, q), key = p.ch.id + ':' + q.id + ':' + p.level + ':' + (build.length ? build.join(',') : (build.tree || [])[0]);
  if (_rewardCache[key]) return _rewardCache[key];
  // a bounty at level 30 pays as one of the last land's (for Legend experience), wherever its warden stands
  const xp = q.daily && p.level >= LEVEL_CAP ? questXP(Object.assign({}, q, { lvl: LEVEL_CAP - 2 }), p.level) : questXP(q, p.level);
  const r = { xp, money: questMoney(q), items: [], potions: (q.reward && q.reward.potions) || [] };
  if (q.reward && q.reward.choice) {
    const rng = makeRng(p.ch.id + q.id);
    // Each zone deals its reward slots like a shuffled deck, one deck per character: a quest
    // takes the next cards, so a zone hands out every slot once before any comes round again.
    const cls = CLASSES[p.cls];
    const slots = SLOTS.filter((s) => s !== 'offhand' || cls.offhand);
    const zone = questZone(q), deck = makeRng('deck:' + p.ch.id + ':' + zone).shuffle(slots.slice());
    let at = 0;
    for (const o of Object.values(QUESTS)) { if (o === q) break; if (o.reward && o.reward.choice && questZone(o) === zone) at += o.reward.choice; }
    // now and then a hero's offer comes out finer: uncommon gear rare (more often the further the
    // road), rare gear epic; epic and legendary rewards stay as they are. Fixed per hero and quest.
    const base = q.reward.q || 2, x = makeRng('qup:' + p.ch.id + ':' + q.id).f();
    const qual = base === 2 && x < QUEST_FINER.rare(q.lvl) ? 3 : base === 3 && x < QUEST_FINER.epic ? 4 : base;
    r.finer = qual > base;
    for (let i = 0; i < q.reward.choice; i++) {
      const slot = deck[(at + i) % deck.length];
      r.items.push(genEquip({ ilvl: q.lvl + 1, q: qual, cls: p.cls, slot, rng, req: q.lvl, build, notUq: r.items.map((it) => it.uq).filter(Boolean) }));
    }
  }
  _rewardCache[key] = r;
  return r;
}

// Into the bags, else on the ground at the player's feet, where it waits
// (on that screen, even after you leave) until there is room to pick it up.
// It flies to the bags from the hero, or from the reward chosen in the quest window (fromChoice).
function giveReward(p, it, fromChoice) {
  const name = `<span style="color:${(QUALITY[it.q] || QUALITY[1]).color}">[${escapeHTML(it.name)}]</span>${it.count > 1 ? ' x' + it.count : ''}`;
  if (addItem(p, it)) { UI.log(`You receive: ${name}`, 'loot', true); UI.flyIcon(it, p.x, p.y - p.h * 0.5, !!fromChoice); return; }
  dropAt({ x: p.x, y: GROUND, h: 40 }, { item: it, full: true });
  UI.log(`Your bags are full: ${name} was dropped at your feet. Make room, then walk over it.`, 'loot', true);
  UI.toast(`Bags full: ${it.name} is on the ground`, 'info');
}

function completeQuest(p, qid, choice) {
  const q = QUESTS[qid];
  if (questStatus(p, q) !== 'complete') return false;
  const r = questRewards(p, q);
  if (r.items.length && (choice == null || !r.items[choice])) { UI.error('Choose a reward first'); return false; }
  delete p.quests[qid];
  if (q.daily) dailyMark(p.ch, qid);
  else p.done.add(qid);
  questStepReset();
  // Exactly the one chosen item (a fresh copy, never the offer itself), plus
  // any potions the quest lists. Full bags never block a turn-in: what does
  // not fit lands at the player's feet.
  for (const k in _rewardCache) if (k.startsWith(p.ch.id + ':' + qid + ':')) delete _rewardCache[k];
  if (r.items.length) {
    const it = JSON.parse(JSON.stringify(r.items[choice])); it.uid = uid(); giveReward(p, it, true);
    p.ch.recentSlots = [...(p.ch.recentSlots || []), ...r.items.map((x) => x.slot)].slice(-4);
    for (const k in _rewardCache) if (k.startsWith(p.ch.id + ':')) delete _rewardCache[k]; // later offers see the new history
  }
  for (const [pid, n] of r.potions) giveReward(p, makePotion(pid, n));
  if (q.reward && q.reward.mount && typeof grantMount === 'function') grantMount(p, q.reward.mount); // a mount raised for you (kept by the whole account)
  p.money += r.money;
  UI.log(`Quest complete: ${q.name}`, 'quest');
  UI.log(`Received ${fmtMoney(r.money)}.`, 'money');
  SFX.play('questdone');
  spawnFx('quest', p.x, p.y, {});
  const legend = p.level >= LEVEL_CAP; // (at the cap the experience is Legend experience)
  giveXP(p, r.xp, null);
  legendQuest(p, q);
  UI.toast(`Quest complete: ${q.name}  (+${r.xp} ${legend ? 'Legend XP' : 'XP'})`, 'gold');
  if (typeof haptic === 'function') haptic('confirm');
  UI.dirty();
  Game.save();
  return true;
}
