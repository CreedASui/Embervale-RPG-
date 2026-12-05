'use strict';
// Spell ranks and class trainers. An ability is learned, and later improved a
// rank at a time, from a Class Trainer in any town, for gold. Each rank has a
// level: it can be trained from that level on, and the ability's numbers use
// it (rl(c) in js/data/classes.js) instead of the caster's own level, so a
// spell stays as strong as the rank you paid for until you train the next one.

// Ranks open at the spell's own level and then every two levels, so a spell
// never lags far behind its caster. Abilities whose effect does not grow
// with level (a charge, a pet, a form, a shield wall) have a single rank, and
// like before, their mana cost follows the caster's level.
const RANK_EVERY = 2;
const OLD_RANK_STEPS = [4, 8, 12, 16, 20, 24, 28]; // how ranks fell before: used to carry old saves over
const _ranks = {};
function rankScales(ab) { return !ab.talent && /rl\(c\)/.test(String(ab.run) + String(ab.desc)); }
function abilityRanks(ab) {
  if (_ranks[ab.id]) return _ranks[ab.id];
  const out = [ab.lvl];
  if (rankScales(ab)) for (let L = ab.lvl + RANK_EVERY; L <= LEVEL_CAP; L += RANK_EVERY) out.push(L);
  return (_ranks[ab.id] = out);
}
function oldAbilityRanks(ab) {
  const out = [ab.lvl];
  if (rankScales(ab)) for (const L of OLD_RANK_STEPS) if (L >= out[out.length - 1] + 2 && L <= LEVEL_CAP) out.push(L);
  return out;
}

// What a rank costs at the trainer: grows with the level it opens at.
// Training is where a character's gold goes: about a fifth of what it earns on the way up.
// A new spell costs the full price; a further rank half of it (there are twice as many as there used to be).
function trainPrice(lvl, rank) { const full = Math.round(lvl * lvl * 30 + 60); return rank > 1 ? Math.round(full / 2) : full; }

function abilityRank(p, ab) { return ab.talent ? (talentRank(p, ab.talent) > 0 ? 1 : 0) : (p.ranks && p.ranks[ab.id]) || 0; }
function knowsAbility(p, ab) { return abilityRank(p, ab) > 0; }
// The level an ability works at for this caster: its trained rank's level.
function abilityLevel(p, ab) {
  if (!p || p.kind !== 'player' || !p.ranks) return p ? p.level : 1;
  const rk = abilityRanks(ab), r = p.ranks[ab.id];
  return r && rk.length > 1 ? rk[Math.min(r, rk.length) - 1] : p.level;
}

// rl(c): the level a class ability's numbers use. Inside an ability (AB_CTX)
// that is the caster's trained rank; describing a rank not yet trained, the
// trainer window peeks at it through RANK_PEEK.
let RANK_PEEK = null;
function rl(c) {
  if (!c) return 1;
  const ab = AB_CTX && ABIL[AB_CTX];
  if (!ab || c.kind !== 'player') return c.level;
  if (RANK_PEEK && RANK_PEEK.id === ab.id) return RANK_PEEK.lvl;
  return abilityLevel(c, ab);
}
// An ability's description, at the caster's rank or at another one.
function abilityDesc(p, ab, rank) {
  const lv = rank ? abilityRanks(ab)[rank - 1] : null;
  const prev = RANK_PEEK;
  if (lv) RANK_PEEK = { id: ab.id, lvl: lv };
  try { return descRanges(p, withAbCtx(ab.id, () => ab.desc(p))); } finally { RANK_PEEK = prev; }
}

// Direct damage and heals roll within a range (js/core/combat.js DMG_SPREAD):
// descriptions show that range, and spell damage includes the caster's
// spell bonus. Damage over time, shields and auras stay single numbers.
function descRanges(p, txt) {
  const sp = typeof DMG_SPREAD === 'number' ? DMG_SPREAD : 0.15, mult = (p && p.st && p.st.spellMult) || 1;
  const span = (n, k, spr) => { const v = n * k, lo = Math.round(v * (1 - spr)), hi = Math.round(v * (1 + spr)); return lo === hi ? String(lo) : `${lo}-${hi}`; };
  return txt
    .replace(/weapon damage plus (\d+)\b/g, (m, n) => `weapon damage plus ${span(+n, 1, sp)}`)
    .replace(/(?<![-\d])\b(\d+) (Holy|Fire|Frost|Nature|Shadow|Arcane) damage(?! over| each|, using)/g, (m, n, sch) => `${span(+n, mult, sp)} ${sch} damage`)
    .replace(/(?<!absorb(?:s|ing) |[-\d])\b(\d+) damage(?! over| each)/g, (m, n) => `${span(+n, 1, sp)} damage`)
    .replace(/Heals you for (\d+)(?! over)/g, (m, n) => `Heals you for ${span(+n, 1, sp * 0.66)}`);
}

// The trainer's list for a player: every class ability with its next rank.
// state: 'learn' (open to train), 'level' (needs a higher level), 'max'.
function trainerList(p) {
  return CLASSES[p.cls].abilities.filter((ab) => !ab.talent).map((ab) => {
    const ranks = abilityRanks(ab), cur = abilityRank(p, ab);
    if (cur >= ranks.length) return { ab, cur, max: ranks.length, state: 'max' };
    const lvl = ranks[cur], price = trainPrice(lvl, cur + 1);
    return { ab, cur, next: cur + 1, max: ranks.length, lvl, price, state: p.level >= lvl ? 'learn' : 'level' };
  });
}
function trainableCount(p) { return trainerList(p).filter((e) => e.state === 'learn').length; }

function trainAbility(p, id) {
  const e = trainerList(p).find((x) => x.ab.id === id);
  if (!e || e.state !== 'learn') return false;
  if (p.money < e.price) { UI.error('Not enough money'); return false; }
  p.money -= e.price;
  p.ranks[id] = e.next;
  if (e.next === 1) { // a new spell goes on the wheel if there is room
    const i = p.slots.indexOf(null);
    if (i >= 0) p.slots[i] = id;
    UI.toast(`Learned ${e.ab.name}${i >= 0 ? '' : '. Put it on your skill wheel from Spells (P).'}`, 'gold');
  } else UI.toast(`${e.ab.name} is now rank ${e.next}`, 'gold');
  SFX.play('learn');
  spawnFx('levelup', p.x, p.y, {});
  UI.dirty();
  Game.save();
  return true;
}

// The four abilities on the skill wheel.
const WHEEL_SLOTS = 4;
function slotAbility(p, i, id) {
  if (id && !knowsAbility(p, ABIL[id])) return;
  const j = id ? p.slots.indexOf(id) : -1;
  if (j >= 0 && j !== i) p.slots[j] = p.slots[i]; // swap with whatever was there
  p.slots[i] = id || null;
  UI.dirty();
  Game.save();
}

// New characters know their first ability; older saves (made before training
// existed) keep every ability their level had unlocked, at the highest rank
// that level allows, with the first four on the wheel.
function migrateTraining(ch) {
  const abs = CLASSES[ch.cls].abilities;
  if (!ch.ranks) {
    ch.ranks = {};
    for (const ab of abs) {
      if (ab.lvl > ch.level) continue;
      ch.ranks[ab.id] = abilityRanks(ab).filter((L) => L <= ch.level).length;
    }
    if (ch.level > 1) ch.trainingIntro = true;
  }
  else if (ch.rankV !== 2) {
    // ranks used to come every four levels: keep each spell at the strength it was trained to
    for (const ab of abs) {
      const r = ch.ranks[ab.id]; if (!r || ab.talent) continue;
      const was = oldAbilityRanks(ab), lv = was[Math.min(r, was.length) - 1];
      ch.ranks[ab.id] = Math.max(1, abilityRanks(ab).filter((L) => L <= lv).length);
    }
  }
  ch.rankV = 2;
  if (!Array.isArray(ch.slots)) ch.slots = abs.filter((ab) => ch.ranks[ab.id]).slice(0, WHEEL_SLOTS).map((ab) => ab.id);
  while (ch.slots.length < WHEEL_SLOTS) ch.slots.push(null);
  const known = (id) => ABIL[id] && (ABIL[id].talent ? ch.talents && ch.talents[ABIL[id].talent] : ch.ranks[id]);
  ch.slots = ch.slots.slice(0, WHEEL_SLOTS).map((id) => (id && known(id) ? id : null));
}
