'use strict';
// The Skill Tree: one tree per class, in five tiers, built over the talents of js/data/talents.js
// and js/data/deep.js (their effects, names, icons and gear ranks stay as they were).
//
//   Skills    every class ability is a node: one point learns it (the first-level one is known from
//             the start), up to four more raise it (SKILL_RANK each: its damage and healing, or for a
//             skill that does neither its cooldown or its companion). A skill keeps its level: it can
//             be learned from ab.lvl on. Its level ranks are still trained (js/core/training.js).
//   Upgrades  each skill offers two upgrades, and a hero takes one of them (pick 'up:<id>'), once the
//             skill has two ranks. A deep skill's first upgrade is its old mastery.
//   Passives  the old talents: row 0 in tier I, row 1 in II, the row 2 pairs (one of each) in III,
//             the deep 2-rank talents in IV. Their branch (t.tree) is still the old tree, which names
//             the three ready-made builds and the tree mastery bonus.
//   Keys      the old capstones, tier V: a hero holds one.
// A tier opens once SKILL_TIER_REQ points sit in the tiers below it (a skill's free first rank does
// not count). The old spell-teaching talents are no nodes: their spells are skills now.
//
// Points: one per level from 2 (as before), and one more each time a class ability comes due (its
// level, and level 16 for the deep skill), so a hero who learns every skill it uses has the old 29
// points for the rest. js/core/talents.js spends, checks and sums them; p.talents holds every node.

const SKILL_TIERS = ['Basic', 'Core', 'Technique', 'Mastery', 'Key Passive'];
const SKILL_TIER_REQ = [0, 5, 10, 15, 17];
const SKILL_POINTS_MAX = 5;
const SKILL_RANK = 0.08; // per rank past the first: damage and healing of the skill

// A skill that neither strikes nor heals grows another way with its points (fx per point past the first);
// every other one deals and heals SKILL_RANK more with each.
const SKILL_RANK_FX = {
  w_charge: { cd_w_charge: 1 }, w_iron: { cd_w_iron: 5 }, p_ward: { cd_p_ward: 10 }, p_zeal: { cd_p_zeal: 5 },
  h_wolf: { petDmg: 0.04 }, h_focus: { cd_h_focus: 5 }, r_shroud: { cd_r_shroud: 0.75 }, r_blur: { cd_r_blur: 5 },
  pr_terrify: { cd_pr_terrify: 2.5 }, pr_ward: { cd_pr_ward: 1 }, pr_prism: { cd_pr_prism: 1.5 }, m_blink: { cd_m_blink: 1.25 },
  m_ring: { cd_m_ring: 1.5, dmg_m_ring: 0.08 }, wl_imp: { petDmg: 0.04 }, wl_dread: { cd_wl_dread: 1.5 },
  d_bear: { armor: 0.03 }, d_vines: { cd_d_vines: 1, dmg_d_vines: 0.08 }, h_hobble: { cd_h_hobble: 0.75, dmg_h_hobble: 0.08 },
  r_knee: { cd_r_knee: 1 }, s_static: { dmg_s_static: 0.08 },
};

// Each skill's two upgrades: [name, fx, desc?] twice. A deep skill lists one: its old mastery comes first.
// A desc left out is written from the fx (skillFxText).
const SKILL_UPS = {
  w_blow: [['Crushing Blow', { dmg_w_blow: 0.25 }], ['Keen Blow', { crit_w_blow: 0.12 }]],
  w_charge: [['Far Leap', { cd_w_charge: 4 }], ['Dazing Landing', { dur_w_charge: 1 }, 'The stun of Skyward Leap lasts 1 sec longer.']],
  w_rend: [['Deep Wound', { dmg_w_rend: 0.3 }], ['Lingering Cut', { dur_w_rend: 4 }]],
  w_slam: [['Aftershock', { dmg_w_slam: 0.25 }], ['Quick Quake', { cd_w_slam: 2 }]],
  w_finish: [['Brutal End', { dmg_w_finish: 0.2 }], ['Cold Steel', { crit_w_finish: 0.15 }]],
  w_iron: [['Stand Firm', { dur_w_iron: 3 }], ['Ever Unbroken', { cd_w_iron: 20 }]],
  w_arc: [['Wide Sunder', { dmg_w_arc: 0.3 }]],
  w_cyclone: [['Storm of Steel', { dmg_w_cyclone: 0.3 }]],
  w_bastion: [['Ringing Slam', { dmg_w_bastion: 0.3, cd_w_bastion: 2 }]],

  p_strike: [['Searing Brand', { dmg_p_strike: 0.25 }], ['Swift Brand', { cd_p_strike: 1.5 }]],
  p_heal: [['Radiant Mending', { heal_p_heal: 0.25 }], ['Quick Prayer', { cast_p_heal: 0.5 }]],
  p_hammer: [['Lance Volley', { cd_p_hammer: 6 }], ['Burning Lance', { dmg_p_hammer: 0.4 }]],
  p_consec: [['Bright Circle', { dmg_p_consec: 0.25 }], ['Ready Circle', { cd_p_consec: 3 }]],
  p_ward: [['Long Aegis', { dur_p_ward: 2 }], ['Quick Aegis', { cd_p_ward: 40 }]],
  p_zeal: [['Long Noon', { dur_p_zeal: 5 }], ['Early Noon', { cd_p_zeal: 20 }]],
  p_sunburst: [['Warm Burst', { heal_p_sunburst: 0.3 }]],
  p_dawnwall: [['Burning Wall', { dmg_p_dawnwall: 0.4 }]],
  p_noon: [['Blazing Judgment', { dmg_p_noon: 0.3 }]],

  h_quick: [['Sharp Shot', { dmg_h_quick: 0.25 }], ['Rapid Shot', { cd_h_quick: 2 }]],
  h_wolf: [['Pack Leader', { petDmg: 0.1 }, 'Your wolf deals 10% more damage.'], ['Quick Call', { cast_h_wolf: 1.5 }]],
  h_venom: [['Potent Venom', { dmg_h_venom: 0.3 }], ['Lasting Venom', { dur_h_venom: 5 }]],
  h_hobble: [['Tight Cords', { dur_h_hobble: 1.5 }, 'The root of Bola Shot lasts 1.5 sec longer.'], ['Spare Bola', { cd_h_hobble: 4 }]],
  h_volley: [['Barbed Volley', { dmg_h_volley: 0.25 }], ['Quick Volley', { cd_h_volley: 2 }]],
  h_focus: [['Long Sight', { dur_h_focus: 4 }], ['Sharp Sight', { cd_h_focus: 20 }]],
  h_pack: [['Savage Pack', { dmg_h_pack: 0.3 }]],
  h_gale: [['Howling Gale', { dmg_h_gale: 0.3 }]],
  h_trap: [['Searing Snare', { dmg_h_trap: 0.3 }]],

  r_gouge: [['Deep Gouge', { dmg_r_gouge: 0.25 }], ['Cheap Shot', { cost_r_gouge: 0.2 }]],
  r_gut: [['Gutting', { dmg_r_gut: 0.2 }], ['Precise Gut', { crit_r_gut: 0.12 }]],
  r_shroud: [['Quick Veil', { cd_r_shroud: 3 }], ['Opportunist', { crit_r_gouge: 0.08 }, 'Gouging Strike has +8% critical strike chance.']],
  r_knee: [['Heavy Star', { dur_r_knee: 1 }, 'The stun of Pinning Shuriken lasts 1 sec longer.'], ['Quick Throw', { cd_r_knee: 5 }]],
  r_whirl: [['Wide Gyre', { dmg_r_whirl: 0.3 }], ['Fast Gyre', { cd_r_whirl: 2 }]],
  r_blur: [['Long Blur', { dur_r_blur: 4 }], ['Quick Blur', { cd_r_blur: 20 }]],
  r_viper: [['Venom Fang', { dmg_r_viper: 0.3 }]],
  r_cuts: [['Thousand Cuts', { dmg_r_cuts: 0.3 }]],
  r_fang: [['Long Fang', { dmg_r_fang: 0.3 }]],

  pr_bolt: [['Bright Bolt', { dmg_pr_bolt: 0.25 }], ['Swift Bolt', { cast_pr_bolt: 0.4 }]],
  pr_mend: [['Deep Mend', { heal_pr_mend: 0.25 }], ['Quick Mend', { cast_pr_mend: 0.5 }]],
  pr_blight: [['Dark Blight', { dmg_pr_blight: 0.3 }], ['Long Blight', { dur_pr_blight: 6 }]],
  pr_ward: [['Ready Ward', { cd_pr_ward: 4 }], ['Long Ward', { dur_pr_ward: 8 }]],
  pr_terrify: [['Long Toll', { dur_pr_terrify: 1 }, 'The stun of Sanctuary Bell lasts 1 sec longer.'], ['Quick Bell', { cd_pr_terrify: 8 }]],
  pr_spike: [['Sharp Lance', { dmg_pr_spike: 0.25 }], ['Swift Lance', { cast_pr_spike: 0.4 }]],
  pr_prism: [['Ready Prism', { cd_pr_prism: 6 }]],
  pr_nova: [['Bright Nova', { dmg_pr_nova: 0.3 }]],
  pr_tendrils: [['Deep Grasp', { dmg_pr_tendrils: 0.3 }]],

  s_bolt: [['Forked Bolt', { dmg_s_bolt: 0.25 }], ['Swift Bolt', { cast_s_bolt: 0.4 }]],
  s_jolt: [['Hard Snap', { dmg_s_jolt: 0.3 }], ['Quick Snap', { cd_s_jolt: 2 }]],
  s_strike: [['Heavy Cleave', { dmg_s_strike: 0.25 }], ['Keen Cleave', { crit_s_strike: 0.12 }]],
  s_heal: [['Deep Rain', { heal_s_heal: 0.25 }], ['Quick Rain', { cast_s_heal: 0.5 }]],
  s_totem: [['Crackling Pylon', { dmg_s_totem: 0.25 }], ['Quick Pylon', { cd_s_totem: 5 }]],
  s_static: [['Biting Mantle', { dmg_s_static: 0.4 }], ['Cheap Mantle', { cost_s_static: 0.5 }]],
  s_fork: [['Bright Chain', { dmg_s_fork: 0.25 }], ['Quick Chain', { cd_s_fork: 2 }]],
  s_thunderhead: [['Dark Cloud', { dmg_s_thunderhead: 0.3 }]],
  s_tempest: [['Keen Blades', { dmg_s_tempest: 0.3 }]],
  s_tide: [['Warm Tide', { heal_s_tide: 0.3 }]],

  m_fire: [['Searing Fireball', { dmg_m_fire: 0.25 }], ['Swift Fireball', { cast_m_fire: 0.4 }]],
  m_frost: [['Biting Lance', { dmg_m_frost: 0.25 }], ['Swift Lance', { cast_m_frost: 0.4 }]],
  m_ring: [['Deep Freeze', { dur_m_ring: 1 }, 'The freeze of Ice Ring lasts 1 sec longer.'], ['Quick Ring', { cd_m_ring: 5 }]],
  m_burst: [['Bright Burst', { dmg_m_burst: 0.25 }], ['Cheap Burst', { cost_m_burst: 0.25 }]],
  m_blink: [['Quick Step', { cd_m_blink: 5 }], ['Light Step', { cost_m_blink: 0.5 }]],
  m_meteor: [['Great Meteor', { dmg_m_meteor: 0.25 }], ['Swift Meteor', { cast_m_meteor: 0.8 }]],
  m_phoenix: [['Blazing Bird', { dmg_m_phoenix: 0.3 }]],
  m_glacial: [['Great Spike', { dmg_m_glacial: 0.3 }]],
  m_orb: [['Bright Orb', { dmg_m_orb: 0.3 }]],

  wl_bolt: [['Heavy Lance', { dmg_wl_bolt: 0.25 }], ['Swift Lance', { cast_wl_bolt: 0.4 }]],
  wl_imp: [['Bone Master', { petDmg: 0.1 }, 'Your skeleton deals 10% more damage.'], ['Thick Bones', { petHp: 0.15 }, 'Your skeleton has 15% more health.']],
  wl_curse: [['Deep Rot', { dmg_wl_curse: 0.3 }], ['Long Rot', { dur_wl_curse: 6 }]],
  wl_siphon: [['Deep Draught', { dmg_wl_siphon: 0.3 }], ['Quick Draught', { cd_wl_siphon: 3 }]],
  wl_dread: [['Long Wail', { dur_wl_dread: 2 }, 'The fear of Wail of the Dead lasts 2 sec longer.'], ['Quick Wail', { cd_wl_dread: 6 }]],
  wl_rain: [['Heavy Hail', { dmg_wl_rain: 0.25 }], ['Quick Hail', { cd_wl_rain: 3 }]],
  wl_swarm: [['Thick Swarm', { dmg_wl_swarm: 0.3 }]],
  wl_hands: [['Grasping Dead', { dmg_wl_hands: 0.3 }]],
  wl_skull: [['Burning Skull', { dmg_wl_skull: 0.3 }]],

  d_thorn: [['Sharp Thorns', { dmg_d_thorn: 0.25 }], ['Swift Thorns', { cast_d_thorn: 0.4 }]],
  d_bloom: [['Rich Bloom', { heal_d_bloom: 0.25 }], ['Long Bloom', { dur_d_bloom: 4 }]],
  d_moon: [['Bright Seed', { dmg_d_moon: 0.25 }], ['Long Seed', { dur_d_moon: 4 }]],
  d_bear: [['Thick Bark', { armor: 0.08 }, '+8% armor.'], ['Old Growth', { hp: 0.06 }, '+6% maximum health.']],
  d_vines: [['Long Snare', { dur_d_vines: 2 }, 'The hold of Bramble Snare lasts 2 sec longer.'], ['Quick Snare', { cd_d_vines: 5 }]],
  d_tempest: [['Wild Stampede', { dmg_d_tempest: 0.25 }], ['Quick Stampede', { cd_d_tempest: 4 }]],
  d_moonfall: [['Full Moon', { dmg_d_moonfall: 0.3 }]],
  d_maul: [['Heavy Maul', { dmg_d_maul: 0.3 }]],
  d_grove: [['Deep Grove', { heal_d_grove: 0.3 }]],
};

// The words for an fx map on one skill ("Mighty Blow deals 25% more damage.").
function skillFxText(fx, ab) {
  const pc = (v) => +(v * 100).toFixed(1), n = ab ? ab.name : '';
  const out = [];
  for (const k in fx) {
    const v = fx[k], m = /^(dmg|heal|crit|cost|cd|cast|dur)_(.+)$/.exec(k), nm = m && ABIL[m[2]] ? ABIL[m[2]].name : n;
    if (!m) { out.push(k === 'petDmg' ? `Your companion deals ${pc(v)}% more damage` : k === 'petHp' ? `Your companion has ${pc(v)}% more health` : k === 'armor' ? `+${pc(v)}% armor` : k === 'hp' ? `+${pc(v)}% maximum health` : `${k} +${v}`); continue; }
    out.push({ dmg: `${nm} deals ${pc(v)}% more damage`, heal: `${nm} heals ${pc(v)}% more`, crit: `${nm} has +${pc(v)}% critical strike chance`, cost: `${nm} costs ${pc(v)}% less`,
      cd: `${nm} cooldown is ${v} sec shorter`, cast: `${nm} casts ${v} sec faster`, dur: `${nm} lasts ${v} sec longer` }[m[1]]);
  }
  return out.join(', and ').replace(/, and (.)/g, (s, c) => ', and ' + c.toLowerCase()) + '.';
}

// What n points past the first give a skill ("Mighty Blow deals and heals 16% more.").
function skillRankText(fx, n, ab) {
  const d = fx['dmg_' + ab.id], h = fx['heal_' + ab.id];
  if (d && d === h && Object.keys(fx).length === 2) return `${ab.name} deals ${+(d * n * 100).toFixed(1)}% more damage and healing.`;
  const k = {};
  for (const x in fx) k[x] = +(fx[x] * n).toFixed(3);
  return skillFxText(k, ab);
}

// Built per class: SKILL_NODES[cls] lists every node of the tree (skills, upgrades, passives, keys).
const SKILL_NODES = {};
(function buildSkillTree() {
  const ROW_TIER = { 0: 0, 1: 1, 2: 2, 3: 4, 4: 3 };
  for (const cls in TALENTS) {
    const nodes = (SKILL_NODES[cls] = []);
    const abs = CLASSES[cls].abilities;
    const masteryOf = (sid) => { for (const tr of TALENTS[cls]) for (const t of tr.talents) if (t.mastery && t.abs && t.abs[0] === sid) return t; return null; };
    for (const ab of abs) {
      const deep = !!ab.talent, tier = deep ? 3 : ab.lvl <= 5 ? 0 : ab.lvl <= 12 ? 1 : 2;
      const rfx = SKILL_RANK_FX[ab.id] || { ['dmg_' + ab.id]: SKILL_RANK, ['heal_' + ab.id]: SKILL_RANK };
      const tree = deep ? TALENT_BY_ID[ab.talent].tree : null;
      const sk = { id: 'sk_' + ab.id, kind: 'skill', ab: ab.id, name: ab.name, cls, tier, row: tier, max: SKILL_POINTS_MAX, free: ab.lvl <= 1 ? 1 : 0, lvl: ab.lvl, tree, fx: rfx, noGear: 1,
        desc: (r) => (r <= 1 ? `Learn ${ab.name}.` : skillRankText(rfx, r - 1, ab)) };
      nodes.push(sk);
      TALENT_BY_ID[sk.id] = sk;
      const ups = (SKILL_UPS[ab.id] || []).slice();
      const mast = deep ? masteryOf(ab.id) : null;
      const pick = 'up:' + ab.id;
      if (mast) { mast.kind = 'up'; mast.ab = ab.id; mast.tier = tier; mast.pick = pick; mast.upOf = sk.id; nodes.push(mast); }
      ups.forEach(([name, fx, desc], i) => {
        const id = `up_${ab.id}_${mast ? 'b' : 'ab'[i]}`;
        const u = { id, kind: 'up', ab: ab.id, name, cls, tier, row: tier, max: 1, fx, noGear: 1, pick, upOf: sk.id, tree, icon: null, desc: () => desc || skillFxText(fx, ab) };
        nodes.push(u); TALENT_BY_ID[id] = u;
      });
    }
    for (const tr of TALENTS[cls]) for (const t of tr.talents) {
      if (t.spell || t.mastery) continue; // a spell is a skill now; a mastery is its skill's upgrade
      t.kind = t.cap ? 'key' : 'passive'; t.tier = ROW_TIER[t.row];
      nodes.push(t);
    }
  }
})();

// The order a ready-made build spends its points in: every skill as it comes due (its level), the
// build's deep skill among them, then the old tree's plan (js/data/talents.js talentPlan) with the
// spell-teaching talent dropped and a deep skill's mastery after a second rank of the skill.
// tree -1: the skills alone (a hero playing without talents still knows its abilities).
function skillPlan(cls, treeIdx, otherIdx) {
  const abs = CLASSES[cls].abilities, trees = TALENTS[cls];
  const deep = (i) => abs.filter((ab) => ab.talent && TALENT_BY_ID[ab.talent].tree === (trees[i] && trees[i].id));
  const order = abs.filter((ab) => !ab.talent && ab.lvl > 1).map((ab) => 'sk_' + ab.id);
  if (treeIdx < 0 || !trees[treeIdx]) return order;
  for (const ab of deep(treeIdx)) order.push('sk_' + ab.id);
  for (const id of talentPlan(cls, treeIdx, otherIdx)) {
    const t = TALENT_BY_ID[id];
    if (t.spell) continue;
    if (t.mastery) order.push(t.upOf);
    order.push(id);
  }
  return order;
}

// One optional link per build. Pairings live outside branch mastery and auto-builds.
// A successful cast advances another skill already cooling down, never a stored charge.
const SKILL_LINKS = {
  warrior: [['Momentum','w_blow','w_charge',1.5], ['Fault Line','w_rend','w_slam',1], ['Last Stand','w_finish','w_iron',6]],
  paladin: [['Vigil','p_heal','p_hammer',2], ['Sacred Ground','p_strike','p_consec',2], ['Radiance','p_hammer','p_zeal',8]],
  hunter: [['Quarry','h_venom','h_quick',1], ['Crossfire','h_quick','h_volley',2], ['Pursuit','h_volley','h_hobble',3]],
  rogue: [['Getaway','r_gut','r_shroud',3], ['Blade Dance','r_gouge','r_whirl',0.5], ['Footwork','r_knee','r_blur',8]],
  priest: [['Sanctuary','pr_mend','pr_ward',1.5], ['Omen','pr_blight','pr_terrify',3], ['Judgment','pr_bolt','pr_spike',1.5]],
  shaman: [['Stormfront','s_bolt','s_jolt',1], ['Conduit','s_strike','s_totem',3], ['Tidal Surge','s_heal','s_fork',2]],
  mage: [['Winter Court','m_frost','m_ring',3], ['Falling Stars','m_fire','m_meteor',2], ['Phase Shift','m_burst','m_blink',2]],
  warlock: [['Soul Feast','wl_bolt','wl_siphon',1.5], ['Dire Pact','wl_curse','wl_dread',2], ['Burial Rite','wl_siphon','wl_rain',4]],
  druid: [['Briar Path','d_thorn','d_vines',2], ['Moon Tide','d_moon','d_tempest',1.5], ['Overgrowth','d_bloom','d_grove',2]],
};
for (const [cls, links] of Object.entries(SKILL_LINKS)) {
  for (const [name, source, target, seconds] of links) {
    const id = 'link_' + source;
    const node = { id, cls, name, kind: 'link', tier: 2, max: 1, noGear: 1, abs: [source, target],
      pick: 'link_' + cls, fx: { [id]: seconds },
      desc: () => `Cast ${ABIL[source].name} to cut ${seconds}s from the remaining cooldown of ${ABIL[target].name}.` };
    SKILL_NODES[cls].push(node);
    TALENT_BY_ID[id] = node;
  }
}
