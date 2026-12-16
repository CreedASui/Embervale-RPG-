'use strict';
// Ability and item icons drawn once into small canvases and cached as data URLs.

const Icons = {
  cache: {},
  get(kind, c1, c2) {
    const sid = this.spellFor(kind, c1, c2);
    if (sid) return this.spell(sid);
    const key = kind + '|' + c1 + '|' + c2;
    if (this.cache[key]) return this.cache[key];
    const S = 56;
    const cv = document.createElement('canvas');
    cv.width = S; cv.height = S;
    const ctx = cv.getContext('2d');
    const item = kind.startsWith('i_') || ['potion_red', 'potion_blue', 'fang', 'hide', 'junk', 'sack', 'leafq', 'totemq', 'gem', 'scroll'].includes(kind);
    // background
    const g = ctx.createRadialGradient(S * 0.4, S * 0.35, 4, S / 2, S / 2, S * 0.75);
    if (item) { g.addColorStop(0, '#3a3a46'); g.addColorStop(1, '#14141a'); }
    else { g.addColorStop(0, shade(c1, 0.25)); g.addColorStop(1, c2); }
    ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
    ctx.save(); ctx.translate(S / 2, S / 2); ctx.scale(S / 48, S / 48);
    if (item) drawItemGlyph(ctx, kind, c1);
    else drawGlyph(ctx, kind, shade(c1, 0.75), c1);
    ctx.restore();
    // bevel
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 2; ctx.strokeRect(1, 1, S - 2, S - 2);
    if (item && c2) { ctx.strokeStyle = c2; ctx.lineWidth = 3; ctx.strokeRect(1.5, 1.5, S - 3, S - 3); }
    return (this.cache[key] = cv.toDataURL());
  },
  cls(c) { return this.spell('cls_' + c); }, // the painted class crests
  ability(ab) { return SPELL_ART.has(ab.id) ? this.spell(ab.id) : this.get(ab.icon[0], ab.icon[1], ab.icon[2]); },

  // Painted spell icons (assets/spells/<ability id>.webp). Buffs, debuffs and
  // talents drawn with the same glyph and colours as a spell show its painting.
  spell(id) { return typeof SPELL_DATA !== 'undefined' && SPELL_DATA[id] ? SPELL_DATA[id] : 'assets/spells/' + id + '.webp'; },
  spellFor(kind, c1, c2) {
    if (!this.spellIdx) {
      this.spellIdx = {};
      if (typeof CLASSES !== 'undefined') {
        for (const c of Object.values(CLASSES)) for (const ab of c.abilities) {
          const k = ab.icon.join('|');
          if (SPELL_ART.has(ab.id) && !(k in this.spellIdx)) this.spellIdx[k] = ab.id;
        }
      }
    }
    return this.spellIdx[kind + '|' + c1 + '|' + c2] || null;
  },
  // Painted talent and talent-tree icons; drawn ones when a painting is missing.
  // The web build carries them inside the page (TALENT_DATA, see tools/build.mjs).
  talentSrc(k) { return typeof TALENT_DATA !== 'undefined' && TALENT_DATA[k] ? TALENT_DATA[k] : 'assets/talents/' + k + '.webp'; },
  talent(t) { return t.spell && SPELL_ART.has(t.spell) ? this.spell(t.spell) : TALENT_ART.has(t.id) ? this.talentSrc(t.id) : this.get(t.icon[0], t.icon[1], t.icon[2]); },
  // A buff or debuff: the painting of the talent that made it (a.tal) when there is one,
  // else its glyph (which shows a spell's painting when it matches that spell's icon).
  aura(a) { return a.tal && TALENT_ART.has(a.tal) ? this.talentSrc(a.tal) : this.get(a.icon[0], a.icon[1], a.icon[2]); },
  tree(cls, tr) { const k = 'tree_' + cls + '_' + tr.id; return TALENT_ART.has(k) ? this.talentSrc(k) : this.get(tr.icon[0], tr.icon[1], tr.icon[2]); },
  // auto attack: melee, bow or wand
  attack(p) { return this.spell(CLASSES[p.cls].auto.ranged ? (p.cls === 'hunter' ? 'shoot' : 'wand') : 'attack'); },

  // Painted item icons (assets/icons/<key>.webp), framed like the drawn ones.
  art: {},
  loadArt(onDone) {
    if (typeof Image === 'undefined') return;
    let left = ITEM_ART.length;
    const done = () => { if (--left === 0) { this.cache = {}; if (onDone) onDone(); } };
    for (const key of ITEM_ART) {
      const im = new Image();
      im.onload = () => { this.art[key] = im; done(); };
      im.onerror = done;
      artSrc(im, 'assets/icons/' + key + '.webp', typeof ICON_DATA !== 'undefined' && ICON_DATA[key]);
    }
  },
  hasArt(key) { return !!this.art[key]; },
  // The image file itself, framed by CSS (img.art-icon in style.css). Icons are
  // not copied through a canvas: the Android app runs from file://, where any
  // canvas that has drawn an image can no longer be read back.
  getArt(key) { return typeof ICON_DATA !== 'undefined' && ICON_DATA[key] ? ICON_DATA[key] : 'assets/icons/' + key + '.webp'; },
};

// Abilities with a painted icon in assets/spells/, plus the three auto attacks.
const SPELL_ART = new Set([
  'w_blow', 'w_charge', 'w_rend', 'w_slam', 'w_finish', 'w_iron',
  'p_strike', 'p_heal', 'p_hammer', 'p_consec', 'p_ward', 'p_zeal',
  'h_quick', 'h_wolf', 'h_venom', 'h_hobble', 'h_volley', 'h_focus',
  'r_gouge', 'r_gut', 'r_shroud', 'r_knee', 'r_whirl', 'r_blur',
  'pr_bolt', 'pr_mend', 'pr_ward', 'pr_blight', 'pr_terrify', 'pr_spike',
  's_bolt', 's_strike', 's_jolt', 's_heal', 's_totem', 's_static', 's_fork',
  'm_fire', 'm_frost', 'm_ring', 'm_burst', 'm_blink', 'm_meteor',
  'wl_bolt', 'wl_imp', 'wl_curse', 'wl_siphon', 'wl_dread', 'wl_rain',
  'd_thorn', 'd_bloom', 'd_moon', 'd_bear', 'd_vines', 'd_tempest',
  'attack', 'shoot', 'wand',
  // abilities taught by talents (js/data/deep.js)
  'w_arc', 'w_cyclone', 'w_bastion', 'p_sunburst', 'p_dawnwall', 'p_noon', 'h_pack', 'h_gale', 'h_trap',
  'r_viper', 'r_cuts', 'r_fang', 'pr_prism', 'pr_nova', 'pr_tendrils', 's_thunderhead', 's_tempest', 's_tide',
  'm_phoenix', 'm_glacial', 'm_orb', 'wl_swarm', 'wl_hands', 'wl_skull', 'd_moonfall', 'd_maul', 'd_grove',
]);

// Talents and talent trees with a painted icon in assets/talents/ (trees are tree_<class>_<tree>).
const TALENT_ART = new Set((
  'tree_warrior_arms w_edge w_hands w_deep w_lust w_sweep w_impale w_exec tree_warrior_fury w_fury ' +
  'w_wrath w_clap w_intercept w_enrage w_craze w_rampage tree_warrior_prot w_tough w_const w_parry ' +
  'w_unyield w_wall w_defiance w_second tree_paladin_holy p_intel p_gentle p_illum p_power p_devotion ' +
  'p_grace p_beacon tree_paladin_protp p_tough p_vigor p_just p_guard p_holyshield p_redoubt p_ret ' +
  'tree_paladin_ret p_conv p_sanct p_veng p_fanat p_crusader p_wrath p_seal tree_hunter_beast h_endur ' +
  'h_unleash h_pack h_recall h_ferocity h_hide h_bond tree_hunter_mark h_lethal h_mortal h_effic ' +
  'h_barrage h_trueshot h_rapid h_deadeye tree_hunter_surv h_reflex h_survivalist h_toxic h_entrap ' +
  'h_savage h_resource h_instinct tree_rogue_assa r_malice r_ruth r_lethal r_relent r_vile r_cold ' +
  'r_seal tree_rogue_combat r_dual r_reflex r_whirlm r_vital r_riposte r_aggr r_adren tree_rogue_sub ' +
  'r_elus r_opp r_knee r_nerves r_prep r_deceive r_ambush tree_priest_disc pr_medit pr_ward pr_agile ' +
  'pr_strength pr_inner pr_borrowed pr_tap tree_priest_holyp pr_spec pr_fury pr_sear pr_mend pr_blessed ' +
  'pr_surge pr_radiant tree_priest_shadow pr_dark pr_blight pr_flay pr_terror pr_weave pr_twisted ' +
  'pr_vamp tree_shaman_ele s_conc s_thunder s_mastery s_reach s_eye s_reverb s_overload tree_shaman_enh ' +
  's_ancestral s_shield s_flurry s_static s_weapons s_wolves s_storm tree_shaman_resto s_tidal s_heal ' +
  's_totem s_guard s_purify s_fortitude s_earth tree_mage_fire m_impfire m_power m_mass m_impact ' +
  'm_burnsoul m_pyro m_ignite tree_mage_frost m_shards m_ward m_perma m_ring m_winter m_arctic ' +
  'm_shatter tree_mage_arcane m_mind m_clear m_burst m_blink m_medit m_instab m_pom tree_warlock_aff ' +
  'wl_curse wl_conc wl_siphon wl_dread wl_embrace2 wl_grim wl_night tree_warlock_demo wl_embrace ' +
  'wl_impdmg wl_felsta wl_dom wl_master wl_unholy wl_link tree_warlock_destro wl_bane wl_devast ' +
  'wl_ember wl_mastery wl_embers wl_backlash wl_ruin tree_druid_balance d_impthorn d_moonfury d_veng ' +
  'd_vines d_starlight d_brambles d_eclipse tree_druid_feral d_hide d_savage d_heart d_furor d_predator ' +
  'd_instinct d_primal tree_druid_restod d_intensity d_gift d_natural d_tranq d_seed d_focus d_swift ' +
  // the deeper rows (js/data/deep.js): a passive and a mastery per tree
  'w_keen w_arcm w_redmist w_cyclm w_stoneguard w_bastm p_chorus p_sunm p_bulwark p_wallm p_zenith p_noonm ' +
  'h_kinship h_packm h_eagle h_galem h_tracker h_trapm r_toxins r_viperm r_flow r_cutsm r_dusk r_fangm ' +
  'pr_clarity pr_prismm pr_radiance pr_novam pr_darkness pr_tendm s_charged ss_headm s_gusts ss_tempm s_currents ss_tidem ' +
  'm_kindle m_phoem m_permafrost m_glacm m_focus m_orbm wl_pestilence wl_swarmm wl_ossify wl_handsm wl_cinders wl_skullm ' +
  'd_starfire d_moonm d_heartwood d_maulm d_lifebloom d_grovem ' +
  // Skill Tree upgrade nodes (up_<skill>_a / _b).
  'up_w_blow_a up_w_blow_b up_w_charge_a up_w_charge_b up_w_rend_a up_w_rend_b up_w_slam_a up_w_slam_b ' +
  'up_w_finish_a up_w_finish_b up_w_iron_a up_w_iron_b up_w_arc_b up_w_cyclone_b up_w_bastion_b ' +
  'up_p_strike_a up_p_strike_b up_p_heal_a up_p_heal_b up_p_hammer_a up_p_hammer_b up_p_consec_a ' +
  'up_p_consec_b up_p_ward_a up_p_ward_b up_p_zeal_a up_p_zeal_b up_p_sunburst_b up_p_dawnwall_b ' +
  'up_p_noon_b up_h_quick_a up_h_quick_b up_h_wolf_a up_h_wolf_b up_h_venom_a up_h_venom_b up_h_hobble_a ' +
  'up_h_hobble_b up_h_volley_a up_h_volley_b up_h_focus_a up_h_focus_b up_h_pack_b up_h_gale_b ' +
  'up_h_trap_b up_r_gouge_a up_r_gouge_b up_r_gut_a up_r_gut_b up_r_shroud_a up_r_shroud_b up_r_knee_a ' +
  'up_r_knee_b up_r_whirl_a up_r_whirl_b up_r_blur_a up_r_blur_b up_r_viper_b up_r_cuts_b up_r_fang_b ' +
  'up_pr_bolt_a up_pr_bolt_b up_pr_mend_a up_pr_mend_b up_pr_blight_a up_pr_blight_b up_pr_ward_a ' +
  'up_pr_ward_b up_pr_terrify_a up_pr_terrify_b up_pr_spike_a up_pr_spike_b up_pr_prism_b up_pr_nova_b ' +
  'up_pr_tendrils_b up_s_bolt_a up_s_bolt_b up_s_jolt_a up_s_jolt_b up_s_strike_a up_s_strike_b ' +
  'up_s_heal_a up_s_heal_b up_s_totem_a up_s_totem_b up_s_static_a up_s_static_b up_s_fork_a up_s_fork_b ' +
  'up_s_thunderhead_b up_s_tempest_b up_s_tide_b up_m_fire_a up_m_fire_b up_m_frost_a up_m_frost_b ' +
  'up_m_ring_a up_m_ring_b up_m_burst_a up_m_burst_b up_m_blink_a up_m_blink_b up_m_meteor_a up_m_meteor_b ' +
  'up_m_phoenix_b up_m_glacial_b up_m_orb_b up_wl_bolt_a up_wl_bolt_b up_wl_imp_a up_wl_imp_b up_wl_curse_a ' +
  'up_wl_curse_b up_wl_siphon_a up_wl_siphon_b up_wl_dread_a up_wl_dread_b up_wl_rain_a up_wl_rain_b ' +
  'up_wl_swarm_b up_wl_hands_b up_wl_skull_b up_d_thorn_a up_d_thorn_b up_d_bloom_a up_d_bloom_b ' +
  'up_d_moon_a up_d_moon_b up_d_bear_a up_d_bear_b up_d_vines_a up_d_vines_b up_d_tempest_a up_d_tempest_b ' +
  'up_d_moonfall_b up_d_maul_b up_d_grove_b'
).trim().split(' '));

// Keys of the painted item icons; see itemArtKey in js/data/items.js.
const ITEM_ART = [
  // the legend systems: cut gems, tokens, deed medals and crests, and the Riftforged class regalia (6)
  'gem_str', 'gem_agi', 'gem_sta', 'gem_int', 'gem_spi', 'setting', 'recipe', 'shard', 'riftkey', 'bag12', 'trophy', 'hourglass', 'rare_eye', 'medal1', 'medal2', 'medal3',
  ...['combat', 'explore', 'beast', 'prof', 'rift', 'rep', 'boss', 'loot', 'trial'].map((k) => 'ac_' + k),
  ...['head', 'chest', 'legs', 'hands', 'feet'].flatMap((s) => ['cloth', 'leather', 'mail', 'plate'].map((a) => `${s}_${a}6`)),
  ...['head', 'chest', 'legs', 'hands', 'feet'].flatMap((s) => ['cloth', 'leather', 'mail', 'plate'].map((a) => `${s}_${a}`)),
  ...['head', 'chest', 'legs'].flatMap((s) => ['cloth', 'leather', 'mail', 'plate'].map((a) => `${s}_${a}2`)),
  ...['sword', 'axe', 'mace', 'dagger', 'staff', 'bow', 'shield', 'orb'].flatMap((w) => [w, w + '2']),
  'neck', 'neck2', 'ring', 'ring2',
  ...[5, 6, 7, 8, 9, 10, 11, 12].map((n) => 'staff' + n), ...[1, 2, 3, 4, 5, 6, 7, 8].flatMap((n) => ['greatsword' + n, 'greatmace' + n]), 'sword5', 'sword6', 'sword7', 'sword8', 'axe5', 'axe6', 'mace5', 'mace6',
  'sword9', 'sword10', 'axe7', 'axe8', 'mace7', 'mace8', 'dagger5', 'dagger6', 'dagger7', 'dagger8', 'bow5', 'bow6', 'bow7', 'bow8', 'greatsword9', 'greatmace9',
  'sword11', 'sword12', 'sword13', 'sword14', 'axe9', 'axe10', 'axe11', 'axe12', 'mace9', 'mace10', 'mace11', 'dagger9', 'dagger10', 'dagger11', 'dagger12', 'dagger13',
  // Thunderfern Basin's arms, jewellery and off-hand pieces, and its armor style (plumeweave, raptorhide, hornback, sunstone)
  'staff13', 'staff14', 'staff15', 'bow9', 'bow10', 'bow11', 'greatsword10', 'greatsword11', 'greatmace10', 'greatmace11', 'sword15', 'sword16', 'axe13', 'mace12', 'dagger14', 'dagger15',
  ...[5, 6, 7, 8, 9, 10].flatMap((n) => ['ring' + n, 'neck' + n]), 'orb5', 'orb6', 'orb7', 'orb8',
  ...['head', 'chest', 'legs', 'hands', 'feet'].flatMap((s) => ['cloth', 'leather', 'mail', 'plate'].map((a) => `${s}_${a}7`)),
  // a second painted style for ordinary armor (starweave, wildhide, stormscale, embersteel)
  ...['head', 'chest', 'legs', 'hands', 'feet'].flatMap((s) => ['cloth', 'leather', 'mail', 'plate'].map((a) => `${s}_${a}5`)),
  // the back of every shield, shown when its bearer faces left
  'shield_back', 'shield2_back', 'shield3_back', 'shield4_back',
  // epic (3) and legendary (4) art for every slot
  ...['3', '4'].flatMap((t) => [
    ...['head', 'chest', 'legs', 'hands', 'feet'].flatMap((s) => ['cloth', 'leather', 'mail', 'plate'].map((a) => `${s}_${a}${t}`)),
    ...['sword', 'axe', 'mace', 'dagger', 'staff', 'bow', 'shield', 'orb', 'neck', 'ring'].map((w) => w + t),
  ]), 'pot_hp', 'pot_mp', 'pot_hp2', 'pot_mp2',
  'j_fang', 'j_hide', 'j_junk', 'j_sack', 'j_gem', 'j_scroll', 'j_leafq', 'j_totemq',
  // professions: bags, tools, materials, elixirs and profession emblems
  'bag4', 'bag5', 'bag6', 'bag7', 'bag8', 'bag9', 'bag10', 'tool_pick', 'tool_sickle', 'el_might', 'el_stone', 'el_swift', 'el_titan', 'el_str', 'el_agi', 'el_sta', 'el_int', 'el_spi', 'bank_box', 'recipe_book',
  ...['ore', 'gem', 'herb', 'hide', 'cloth'].flatMap((m) => [1, 2, 3, 4, 5, 6, 7, 8].map((t) => m + t)),
  ...['mining', 'herbalism', 'blacksmithing', 'leatherworking', 'tailoring', 'alchemy', 'jewelcrafting'].map((k) => 'pr_' + k),
];
// the look ladder (js/data/looks.js): its paintings not listed above, and the back of every shield
for (const type in LOOK_TIERS) for (const tier of LOOK_TIERS[type]) for (const k of tier) {
  if (!ITEM_ART.includes(k)) ITEM_ART.push(k);
  if (type === 'shield' && !ITEM_ART.includes(k + '_back')) ITEM_ART.push(k + '_back');
}

function glyphPath(ctx, pts) { ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.closePath(); }

function drawGlyph(ctx, k, light, mid) {
  ctx.fillStyle = light; ctx.strokeStyle = light; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 3;
  switch (k) {
    case 'sword': glyphPath(ctx, [-3, 10, 3, 10, 3, -16, 0, -20, -3, -16]); ctx.fill(); ctx.fillRect(-10, 8, 20, 4); ctx.fillRect(-2, 12, 4, 8); break;
    case 'dagger': ctx.rotate(0.6); glyphPath(ctx, [-3, 4, 3, 4, 2, -14, 0, -18, -2, -14]); ctx.fill(); ctx.fillRect(-8, 3, 16, 3); ctx.fillRect(-2, 6, 4, 8); ctx.rotate(-1.2); glyphPath(ctx, [-3, 4, 3, 4, 2, -14, 0, -18, -2, -14]); ctx.fill(); ctx.fillRect(-8, 3, 16, 3); break;
    case 'shield': glyphPath(ctx, [-14, -16, 14, -16, 14, 0, 0, 18, -14, 0]); ctx.fill(); ctx.fillStyle = mid; glyphPath(ctx, [-8, -10, 8, -10, 8, 0, 0, 10, -8, 0]); ctx.fill(); break;
    case 'flame': ctx.beginPath(); ctx.moveTo(0, -20); ctx.quadraticCurveTo(14, -4, 10, 8); ctx.quadraticCurveTo(6, 18, 0, 18); ctx.quadraticCurveTo(-12, 16, -11, 4); ctx.quadraticCurveTo(-10, -6, 0, -20); ctx.fill(); ctx.fillStyle = '#ffffa0'; ctx.beginPath(); ctx.arc(0, 8, 6, 0, TAU); ctx.fill(); break;
    case 'frost': for (let i = 0; i < 3; i++) { ctx.save(); ctx.rotate((i * Math.PI) / 3); ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(0, 18); ctx.moveTo(-5, -12); ctx.lineTo(0, -8); ctx.lineTo(5, -12); ctx.moveTo(-5, 12); ctx.lineTo(0, 8); ctx.lineTo(5, 12); ctx.stroke(); ctx.restore(); } break;
    case 'bolt': glyphPath(ctx, [4, -20, -10, 2, -1, 2, -5, 20, 10, -4, 1, -4]); ctx.fill(); break;
    case 'holy': ctx.beginPath(); ctx.arc(0, 0, 8, 0, TAU); ctx.fill(); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 11, Math.sin(a) * 11); ctx.lineTo(Math.cos(a) * 19, Math.sin(a) * 19); ctx.stroke(); } break;
    case 'sun': ctx.beginPath(); ctx.arc(0, 0, 10, 0, TAU); ctx.fill(); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 13, Math.sin(a) * 13); ctx.lineTo(Math.cos(a) * 19, Math.sin(a) * 19); ctx.stroke(); } break;
    case 'skull': ctx.beginPath(); ctx.arc(0, -4, 13, 0, TAU); ctx.fill(); ctx.fillRect(-8, 4, 16, 12); ctx.fillStyle = mid; ctx.beginPath(); ctx.arc(-5, -4, 4, 0, TAU); ctx.arc(5, -4, 4, 0, TAU); ctx.fill(); ctx.fillRect(-1, 3, 2, 5); break;
    case 'leaf': ctx.beginPath(); ctx.moveTo(-14, 14); ctx.quadraticCurveTo(-16, -16, 16, -16); ctx.quadraticCurveTo(14, 14, -14, 14); ctx.fill(); ctx.strokeStyle = mid; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-14, 14); ctx.lineTo(10, -10); ctx.stroke(); break;
    case 'vine': ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-16, 16); ctx.bezierCurveTo(-20, -4, 20, 4, 10, -18); ctx.stroke(); ctx.beginPath(); ctx.moveTo(16, 16); ctx.bezierCurveTo(20, 0, -16, -2, -8, -18); ctx.stroke(); break;
    case 'arrow': ctx.rotate(-0.8); ctx.beginPath(); ctx.moveTo(0, 18); ctx.lineTo(0, -12); ctx.stroke(); glyphPath(ctx, [0, -20, -6, -10, 6, -10]); ctx.fill(); ctx.fillRect(-5, 14, 10, 4); break;
    case 'star': glyphPath(ctx, [0, -19, 5, -6, 19, -6, 8, 3, 12, 17, 0, 9, -12, 17, -8, 3, -19, -6, -5, -6]); ctx.fill(); break;
    case 'swirl': ctx.lineWidth = 4; ctx.beginPath(); for (let t = 0; t < 14; t += 0.2) { const r = t * 1.3; ctx.lineTo(Math.cos(t) * r, Math.sin(t) * r); } ctx.stroke(); break;
    case 'paw': ctx.beginPath(); ctx.ellipse(0, 6, 10, 8, 0, 0, TAU); ctx.fill(); for (const [x, y] of [[-11, -6], [-4, -12], [4, -12], [11, -6]]) { ctx.beginPath(); ctx.arc(x, y, 4, 0, TAU); ctx.fill(); } break;
    case 'wolf': glyphPath(ctx, [-16, 10, -10, -6, -14, -18, -4, -10, 6, -12, 14, -2, 18, 6, 6, 8, 0, 16]); ctx.fill(); ctx.fillStyle = mid; ctx.beginPath(); ctx.arc(4, -4, 2.5, 0, TAU); ctx.fill(); break;
    case 'imp': ctx.beginPath(); ctx.arc(0, 2, 11, 0, TAU); ctx.fill(); glyphPath(ctx, [-9, -6, -12, -20, -3, -9]); ctx.fill(); glyphPath(ctx, [9, -6, 12, -20, 3, -9]); ctx.fill(); ctx.fillStyle = '#ffe040'; ctx.beginPath(); ctx.arc(-4, 0, 2.5, 0, TAU); ctx.arc(4, 0, 2.5, 0, TAU); ctx.fill(); break;
    case 'totem': ctx.fillRect(-7, -12, 14, 30); ctx.fillStyle = mid; ctx.fillRect(-7, -2, 14, 3); ctx.fillRect(-7, 8, 14, 3); ctx.fillStyle = '#ffd040'; ctx.beginPath(); ctx.moveTo(0, -22); ctx.quadraticCurveTo(8, -14, 0, -12); ctx.quadraticCurveTo(-8, -14, 0, -22); ctx.fill(); break;
    case 'eye': ctx.beginPath(); ctx.moveTo(-18, 0); ctx.quadraticCurveTo(0, -16, 18, 0); ctx.quadraticCurveTo(0, 16, -18, 0); ctx.fill(); ctx.fillStyle = mid; ctx.beginPath(); ctx.arc(0, 0, 6, 0, TAU); ctx.fill(); ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(0, 0, 2.5, 0, TAU); ctx.fill(); break;
    case 'fist': ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-12, -10, 24, 20, 6) : ctx.rect(-12, -10, 24, 20); ctx.fill(); ctx.fillRect(-8, 8, 12, 10); ctx.strokeStyle = mid; ctx.lineWidth = 2; for (let i = -6; i <= 6; i += 6) { ctx.beginPath(); ctx.moveTo(i, -10); ctx.lineTo(i, -2); ctx.stroke(); } break;
    case 'heart': ctx.beginPath(); ctx.moveTo(0, 16); ctx.bezierCurveTo(-24, 0, -10, -20, 0, -8); ctx.bezierCurveTo(10, -20, 24, 0, 0, 16); ctx.fill(); break;
    case 'cross': ctx.fillRect(-5, -18, 10, 36); ctx.fillRect(-16, -6, 32, 10); break;
    case 'drop': ctx.beginPath(); ctx.moveTo(0, -20); ctx.quadraticCurveTo(16, 4, 0, 16); ctx.quadraticCurveTo(-16, 4, 0, -20); ctx.fill(); break;
    case 'wind': ctx.lineWidth = 3.5; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-18, -10 + i * 10); ctx.quadraticCurveTo(10, -16 + i * 10, 14, -6 + i * 10); ctx.stroke(); } break;
    case 'hammer': ctx.rotate(-0.5); ctx.fillRect(-3, -6, 6, 26); ctx.fillRect(-14, -18, 28, 13); break;
    case 'moon': ctx.beginPath(); ctx.arc(0, 0, 16, 0, TAU); ctx.fill(); ctx.globalCompositeOperation = 'destination-out'; ctx.beginPath(); ctx.arc(8, -5, 13, 0, TAU); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; break;
    case 'web': ctx.lineWidth = 1.8; for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 19, Math.sin(a) * 19); ctx.stroke(); } for (let r = 6; r < 20; r += 6) { ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke(); } break;
    case 'meteor': ctx.beginPath(); ctx.arc(6, 6, 10, 0, TAU); ctx.fill(); ctx.lineWidth = 4; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-2 - i * 4, -2 + i * 6); ctx.lineTo(-18 - i * 2, -18 + i * 4); ctx.stroke(); } break;
    case 'burst': for (let i = 0; i < 3; i++) { ctx.save(); ctx.rotate(-0.4 + i * 0.4); ctx.beginPath(); ctx.moveTo(0, 18); ctx.lineTo(0, -14); ctx.stroke(); glyphPath(ctx, [0, -20, -4, -12, 4, -12]); ctx.fill(); ctx.restore(); } break;
    case 'boot': glyphPath(ctx, [-8, -18, 4, -18, 4, 6, 16, 8, 16, 16, -8, 16]); ctx.fill(); break;
    case 'blood': ctx.beginPath(); ctx.moveTo(-4, -20); ctx.quadraticCurveTo(10, 0, -4, 10); ctx.quadraticCurveTo(-18, 0, -4, -20); ctx.fill(); ctx.beginPath(); ctx.arc(10, 12, 5, 0, TAU); ctx.fill(); break;
    default: ctx.beginPath(); ctx.arc(0, 0, 12, 0, TAU); ctx.fill();
  }
}

function drawItemGlyph(ctx, k, col) {
  const c = col || '#a0a0a0', d = shade(c, -0.35), l = shade(c, 0.35);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 3;
  const fill = (col2) => { ctx.fillStyle = col2; ctx.fill(); };
  switch (k) {
    case 'i_sword': ctx.rotate(0.78); glyphPath(ctx, [-3, 8, 3, 8, 3, -18, 0, -22, -3, -18]); fill('#d0d4dc'); ctx.fillStyle = '#c0a040'; ctx.fillRect(-9, 7, 18, 4); ctx.fillStyle = '#6a4a2a'; ctx.fillRect(-2, 11, 4, 9); break;
    case 'i_axe': ctx.rotate(0.6); ctx.fillStyle = '#6a4a2a'; ctx.fillRect(-2, -18, 4, 38); ctx.beginPath(); ctx.moveTo(2, -16); ctx.quadraticCurveTo(18, -20, 16, -2); ctx.quadraticCurveTo(10, -6, 2, -4); fill(c); break;
    case 'i_mace': ctx.rotate(0.6); ctx.fillStyle = '#6a4a2a'; ctx.fillRect(-2, -10, 4, 30); ctx.beginPath(); ctx.arc(0, -12, 9, 0, TAU); fill(c); ctx.fillStyle = d; for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; ctx.fillRect(Math.cos(a) * 10 - 2, -12 + Math.sin(a) * 10 - 2, 4, 4); } break;
    case 'i_dagger': ctx.rotate(0.78); glyphPath(ctx, [-3, 4, 3, 4, 2, -14, 0, -18, -2, -14]); fill('#d0d4dc'); ctx.fillStyle = '#c0a040'; ctx.fillRect(-7, 3, 14, 3); ctx.fillStyle = '#4a3a2a'; ctx.fillRect(-2, 6, 4, 9); break;
    case 'i_staff': ctx.rotate(0.6); ctx.fillStyle = c; ctx.fillRect(-2, -14, 4, 36); { const g = ctx.createRadialGradient(0, -16, 0, 0, -16, 9); g.addColorStop(0, '#ffffff'); g.addColorStop(0.4, '#80c0ff'); g.addColorStop(1, 'rgba(128,192,255,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, -16, 9, 0, TAU); ctx.fill(); } break;
    case 'i_bow': ctx.strokeStyle = c; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(-6, 0, 18, -1.2, 1.2); ctx.stroke(); ctx.strokeStyle = '#e0e0d0'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(1, -17); ctx.lineTo(1, 17); ctx.stroke(); break;
    case 'i_shield': glyphPath(ctx, [-14, -16, 14, -16, 14, 0, 0, 18, -14, 0]); fill(d); glyphPath(ctx, [-11, -13, 11, -13, 11, -1, 0, 14, -11, -1]); fill(c); ctx.beginPath(); ctx.arc(0, -2, 4, 0, TAU); fill('#e0c060'); break;
    case 'i_orb': { const g = ctx.createRadialGradient(-4, -4, 1, 0, 0, 16); g.addColorStop(0, '#ffffff'); g.addColorStop(0.4, c); g.addColorStop(1, d); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 14, 0, TAU); ctx.fill(); } break;
    case 'i_head': ctx.beginPath(); ctx.arc(0, 2, 15, Math.PI, 0); ctx.lineTo(15, 12); ctx.lineTo(-15, 12); ctx.closePath(); fill(c); ctx.fillStyle = d; ctx.fillRect(-15, 4, 30, 4); ctx.fillRect(-2, 4, 4, 12); break;
    case 'i_chest': glyphPath(ctx, [-16, -12, -6, -16, 0, -10, 6, -16, 16, -12, 14, 0, 10, 0, 10, 18, -10, 18, -10, 0, -14, 0]); fill(c); ctx.fillStyle = d; ctx.fillRect(-10, 8, 20, 3); ctx.fillStyle = l; ctx.fillRect(-1, -9, 2, 16); break;
    case 'i_legs': glyphPath(ctx, [-12, -16, 12, -16, 12, 18, 3, 18, 0, -4, -3, 18, -12, 18]); fill(c); ctx.fillStyle = d; ctx.fillRect(-12, -16, 24, 4); break;
    case 'i_hands': glyphPath(ctx, [-10, 16, -10, -4, -14, -10, -10, -12, -6, -6, -6, -16, -2, -16, -2, -6, 2, -16, 6, -16, 6, -6, 10, -14, 13, -12, 10, 0, 10, 16]); fill(c); ctx.fillStyle = d; ctx.fillRect(-10, 10, 20, 6); break;
    case 'i_feet': glyphPath(ctx, [-8, -18, 4, -18, 4, 6, 16, 8, 16, 16, -8, 16]); fill(c); ctx.fillStyle = d; ctx.fillRect(-8, 12, 24, 4); break;
    case 'i_neck': ctx.strokeStyle = '#d0b050'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, -4, 14, 0.3, Math.PI - 0.3); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(7, 14); ctx.lineTo(0, 22); ctx.lineTo(-7, 14); fill(c); break;
    case 'i_ring': ctx.strokeStyle = '#d8b850'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(0, 4, 11, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.arc(0, -8, 6, 0, TAU); fill(c); break;
    case 'potion_red': case 'potion_blue': { const pc = k === 'potion_red' ? '#e02a2a' : '#2a6ae0'; ctx.fillStyle = '#c0c0d0'; ctx.fillRect(-4, -18, 8, 8); ctx.fillStyle = '#8a5a2a'; ctx.fillRect(-5, -20, 10, 4); ctx.beginPath(); ctx.arc(0, 4, 13, 0, TAU); ctx.fillStyle = 'rgba(220,230,255,0.4)'; ctx.fill(); ctx.beginPath(); ctx.arc(0, 6, 11, 0, Math.PI); ctx.lineTo(-11, 6); fill(pc); ctx.beginPath(); ctx.arc(0, 4, 11, Math.PI, TAU); ctx.fillStyle = rgba(pc, 0.6); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(-6, -2, 3, 8); } break;
    case 'fang': ctx.beginPath(); ctx.moveTo(-8, -14); ctx.quadraticCurveTo(10, -10, 6, 18); ctx.quadraticCurveTo(-2, 2, -8, -14); fill('#e8e0c8'); break;
    case 'hide': ctx.beginPath(); ctx.moveTo(-16, -10); ctx.quadraticCurveTo(0, -18, 16, -10); ctx.lineTo(12, 14); ctx.quadraticCurveTo(0, 8, -12, 14); ctx.closePath(); fill('#8a6a4a'); break;
    case 'sack': ctx.beginPath(); ctx.ellipse(0, 4, 14, 13, 0, 0, TAU); fill('#c8a060'); ctx.fillStyle = '#8a6a3a'; ctx.fillRect(-4, -14, 8, 6); break;
    case 'leafq': ctx.beginPath(); ctx.moveTo(-12, 14); ctx.quadraticCurveTo(-14, -14, 14, -14); ctx.quadraticCurveTo(12, 14, -12, 14); fill('#7a40c0'); break;
    case 'totemq': ctx.fillStyle = '#3a8a9a'; ctx.fillRect(-7, -16, 14, 32); ctx.beginPath(); ctx.arc(0, -8, 4, 0, TAU); fill('#a0f0ff'); break;
    case 'gem': glyphPath(ctx, [-12, -4, -6, -14, 6, -14, 12, -4, 0, 16]); fill('#ff7030'); break;
    case 'scroll': ctx.fillStyle = '#f0e0b0'; ctx.fillRect(-12, -14, 24, 28); ctx.fillStyle = '#c0a060'; ctx.fillRect(-14, -16, 28, 5); ctx.fillRect(-14, 12, 28, 5); ctx.fillStyle = '#6a4a2a'; for (let y = -6; y < 10; y += 5) ctx.fillRect(-8, y, 16, 1.5); break;
    default: ctx.beginPath(); ctx.arc(0, 0, 12, 0, TAU); fill('#8a8070'); ctx.fillStyle = '#5a5048'; ctx.fillRect(-6, -4, 12, 3);
  }
}
