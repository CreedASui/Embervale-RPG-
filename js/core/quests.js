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
  UI.log(`Quest accepted: ${q.name}`, 'quest');
  SFX.play('questaccept');
  if (!q.obj) UI.toast(`Deliver to ${NPCS[q.to].name}`, 'info');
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
      UI.questMsg(`${name}: ${st.prog[i]}/${o.n}`);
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
  for (const qid in p.quests) {
    const q = QUESTS[qid], st = p.quests[qid];
    if ((q.obj || []).some((o, i) => st.prog[i] < o.n && ((o.t === 'kill' && (Array.isArray(o.m) ? o.m.includes(mobId) : o.m === mobId)) || (o.t === 'loot' && o.from.includes(mobId))))) return true;
  }
  return false;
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
  UI.dirty();
  Game.save();
  return true;
}
