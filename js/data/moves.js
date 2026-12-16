'use strict';
// Skill moves: the hero's body acting out each ability. A press starts the move; the ability itself
// (its damage, its projectile, its painted burst) goes off on the move's impact frame, so what the
// effect shows lines up with what the body does: a slam lands as the feet and weapon hit the ground,
// a bolt leaves the hands as they push forward, a heal blooms as the arms open. The wind-up before the
// impact is short (about 0.1 to 0.3 sec) and runs under the global cooldown, so no ability is slower
// to use than before. Spells with a cast time hold the move's gathered pose (g) while they cast and go
// off the moment the cast completes, the body carrying on from the impact.
//
// A move (MOVES):
//   dur   seconds, the whole move
//   h     the impact, as a share of dur
//   g     the gathered pose a cast holds, as a share of dur
//   swing blows struck with the weapon during the move: [contact (share of dur), kind] where kind is
//         the swing's shape (0 a chop, 1 a rising cut, 2 a thrust; js/render/hero.js); its wind-up
//         and follow-through are wind and rec seconds
//   arms  keys [phase, weapon-arm angle, its elbow, other arm, its elbow]; angles as the hero's
//         armAngle (0 hanging down, PI/2 forward, PI straight up, past PI back over the shoulder), null
//         for the arm's own resting pose. Without arms the hands do what the swing or the bow does.
//   body  keys [phase, lean, dip, lift, dx, spin, rot]: lean of the trunk (forward +), dip of the hips
//         (1 = a deep crouch), lift off the ground (px), dx the distance travelled forward (px: the hero
//         really moves, never through the target), spin in whole turns (a pirouette), rot a roll (radians)
//   travel the hero flies to the target's side over the wind-up (a leap), landing on the impact
//   bow   a bow is drawn at the start and loosed on the impact
//   land  the impact is a landing or a blow on the ground: dust and a jolt
//   smear a smear of its own at the impact: 4 a great overhead arc
//   whirl [from, to, turns]: the body turns on the spot from phase `from` to `to`, speeding up, at full
//         speed, slowing down (whirlAt); the blades leave ribbons round it and nothing else is drawn over
//         the body (drawBladeSweep, js/render/render.js)
//   glow  the hands carry the spell's light from the gathered pose through the release
const MOVES = {
  // ---- weapon moves
  heavy: { dur: 0.5, h: 0.34, swing: [[0.34, 0]], wind: 0.14, rec: 0.2,
    body: [[0, 0, 0, 0, 0], [0.2, -0.06, 0.15, 0, -3], [0.34, 0.16, 0.55, 0, 12], [0.6, 0.12, 0.3, 0, 14], [1, 0, 0, 0, 14]] },
  uppercut: { dur: 0.5, h: 0.36, swing: [[0.36, 1]], wind: 0.14, rec: 0.22,
    body: [[0, 0, 0, 0, 0], [0.22, 0.05, 0.7, 0, 2], [0.36, -0.08, 0, 10, 8], [0.55, -0.1, 0, 14, 10], [0.8, 0, 0.3, 0, 10], [1, 0, 0, 0, 10]] },
  lunge: { dur: 0.48, h: 0.33, swing: [[0.33, 2]], wind: 0.12, rec: 0.2,
    body: [[0, 0, 0, 0, 0], [0.18, -0.05, 0.4, 0, -4], [0.33, 0.28, 0.6, 0, 30], [0.55, 0.22, 0.5, 0, 34], [1, 0, 0, 0, 34]] },
  flurry: { dur: 0.75, h: 0.13, swing: [[0.13, 2], [0.32, 0], [0.5, 2], [0.68, 1]], wind: 0.08, rec: 0.12,
    body: [[0, 0, 0, 0, 0], [0.15, 0.15, 0.3, 0, 6], [0.5, 0.2, 0.4, 0, 14], [0.8, 0.15, 0.3, 0, 20], [1, 0, 0, 0, 20]] },
  sweep: { dur: 0.55, h: 0.36, swing: [[0.36, 1]], wind: 0.14, rec: 0.22,
    body: [[0, 0, 0, 0, 0], [0.2, 0.2, 0.8, 0, 0], [0.36, 0.3, 1, 0, 10], [0.65, 0.18, 0.6, 0, 12], [1, 0, 0, 0, 12]] },
  spin: { dur: 0.6, h: 0.2, whirl: [0.08, 0.88, 1],
    arms: [[0, null, null, null, null], [0.08, 1.6, 0.05, -1.35, 0.1], [0.88, 1.6, 0.05, -1.35, 0.1], [1, null, null, null, null]],
    body: [[0, 0, 0, 0, 0], [0.08, 0.05, 0.35, 0, 0], [0.88, 0.05, 0.35, 0, 8], [1, 0, 0, 0, 8]] },
  cyclone: { dur: 0.95, h: 0.14, whirl: [0.06, 0.92, 2],
    arms: [[0, null, null, null, null], [0.06, 1.6, 0.05, -1.35, 0.1], [0.92, 1.6, 0.05, -1.35, 0.1], [1, null, null, null, null]],
    body: [[0, 0, 0, 0, 0], [0.06, 0.05, 0.4, 0, 0], [0.92, 0.05, 0.4, 0, 14], [1, 0, 0, 0, 14]] },
  slam: { dur: 0.62, h: 0.5, swing: [[0.5, 0]], wind: 0.16, rec: 0.2, land: 1, smear: 4,
    body: [[0, 0, 0, 0, 0], [0.1, 0, 0.6, 0, 0], [0.3, -0.12, 0, 40, 4], [0.5, 0.2, 0, 0, 8], [0.56, 0.25, 1, 0, 8], [0.8, 0.1, 0.4, 0, 8], [1, 0, 0, 0, 8]] },
  leap: { dur: 0.6, h: 0.55, swing: [[0.55, 0]], wind: 0.14, rec: 0.2, travel: 1, land: 1, smear: 4,
    body: [[0, 0, 0, 0], [0.08, 0.05, 0.6, 0], [0.3, -0.1, 0, 80], [0.55, 0.2, 0, 0], [0.6, 0.22, 1, 0], [0.85, 0.1, 0.3, 0], [1, 0, 0, 0]] },
  execute: { dur: 0.6, h: 0.45, swing: [[0.45, 0]], wind: 0.16, rec: 0.2, land: 1, smear: 4,
    body: [[0, 0, 0, 0, 0], [0.1, 0, 0.5, 0, 0], [0.28, -0.1, 0, 26, 8], [0.45, 0.22, 0, 0, 16], [0.52, 0.25, 0.9, 0, 16], [0.8, 0.1, 0.3, 0, 16], [1, 0, 0, 0, 16]] },
  bash: { dur: 0.5, h: 0.32,
    arms: [[0, null, null, null, null], [0.15, -0.3, 0.5, 0.6, 1.4], [0.32, -0.4, 0.6, 1.55, 0.05], [0.6, -0.2, 0.5, 1.4, 0.1], [1, null, null, null, null]],
    body: [[0, 0, 0, 0, 0], [0.15, -0.05, 0.4, 0, -4], [0.32, 0.3, 0.5, 0, 28], [0.6, 0.2, 0.3, 0, 30], [1, 0, 0, 0, 30]] },
  // ---- throws
  throw: { dur: 0.55, h: 0.36,
    arms: [[0, null, null, null, null], [0.25, 3.5, 1.2, 1.2, 0.3], [0.36, 2.0, 0.2, 0.4, 0.4], [0.5, 1.3, 0.1, -0.3, 0.4], [1, null, null, null, null]],
    body: [[0, 0, 0, 0, 0], [0.25, -0.15, 0.2, 0, -4], [0.4, 0.2, 0.3, 0, 8], [1, 0, 0, 0, 8]] },
  toss: { dur: 0.5, h: 0.36,
    arms: [[0, null, null, null, null], [0.22, -0.7, 0.3, 0.6, 0.6], [0.36, 1.4, 0.1, 0.4, 0.6], [0.6, 1.2, 0.2, null, null], [1, null, null, null, null]],
    body: [[0, 0, 0, 0, 0], [0.22, 0.1, 0.6, 0, 0], [0.36, 0.12, 0.4, 0, 4], [1, 0, 0, 0, 4]] },
  // ---- spells: gathered at g, released at h
  push: { dur: 0.6, g: 0.3, h: 0.42, glow: 1,
    arms: [[0, null, null, null, null], [0.3, 1.15, 1.25, 1.0, 1.35], [0.42, 1.62, 0, 1.52, 0.05], [0.62, 1.5, 0.1, 1.4, 0.15], [1, null, null, null, null]],
    body: [[0, 0, 0, 0, 0], [0.3, -0.05, 0.1, 0, 0], [0.42, 0.14, 0.2, 0, 6], [0.65, 0.06, 0.1, 0, 6], [1, 0, 0, 0, 6]] },
  flick: { dur: 0.45, g: 0.15, h: 0.3, glow: 1,
    arms: [[0, null, null, null, null], [0.15, 2.2, 1.2, null, null], [0.3, 1.7, 0, null, null], [0.55, 1.6, 0.05, null, null], [1, null, null, null, null]],
    body: [[0, 0, 0, 0, 0], [0.15, -0.04, 0, 0, 0], [0.3, 0.1, 0.15, 0, 3], [1, 0, 0, 0, 3]] },
  calldown: { dur: 0.6, g: 0.3, h: 0.48, glow: 1,
    arms: [[0, null, null, null, null], [0.3, 3.05, 0.1, 1.0, 0.6], [0.48, 1.6, 0.05, 0.6, 0.4], [0.7, 1.4, 0.1, null, null], [1, null, null, null, null]],
    body: [[0, 0, 0, 0], [0.3, -0.14, 0, 4], [0.48, 0.16, 0.4, 0], [0.7, 0.1, 0.2, 0], [1, 0, 0, 0]] },
  pray: { dur: 0.8, g: 0.35, h: 0.5, glow: 1,
    arms: [[0, null, null, null, null], [0.35, 2.5, 0.7, 2.4, 0.75], [0.5, 2.85, 0.15, 2.7, 0.2], [0.75, 2.7, 0.2, 2.6, 0.25], [1, null, null, null, null]],
    body: [[0, 0, 0, 0], [0.35, -0.08, 0, 3], [0.5, -0.14, 0, 8], [0.75, -0.1, 0, 6], [1, 0, 0, 0]] },
  raise: { dur: 0.7, g: 0.2, h: 0.34, glow: 1,
    arms: [[0, null, null, null, null], [0.2, 0.5, 0.9, 0.4, 0.9], [0.34, 2.9, 0.15, 2.7, 0.2], [0.7, 2.6, 0.3, 2.4, 0.3], [1, null, null, null, null]],
    body: [[0, 0, 0, 0], [0.2, 0.08, 0.5, 0], [0.34, -0.1, 0, 8], [0.7, -0.06, 0, 4], [1, 0, 0, 0]] },
  nova: { dur: 0.7, g: 0.25, h: 0.36, glow: 1,
    arms: [[0, null, null, null, null], [0.25, 1.1, 1.7, 1.2, 1.7], [0.36, 2.3, 0.1, 3.9, 0.1], [0.7, 2.1, 0.2, 3.6, 0.2], [1, null, null, null, null]],
    body: [[0, 0, 0, 0], [0.25, 0.18, 0.9, 0], [0.36, -0.1, 0, 8], [0.7, -0.05, 0, 3], [1, 0, 0, 0]] },
  roar: { dur: 0.75, g: 0.2, h: 0.32,
    arms: [[0, null, null, null, null], [0.2, 0.8, 1.4, 0.7, 1.4], [0.32, -0.5, 0.9, -0.5, 0.9], [0.75, -0.4, 0.8, -0.4, 0.8], [1, null, null, null, null]],
    body: [[0, 0, 0, 0], [0.2, 0.2, 0.7, 0], [0.32, -0.22, 0, 2], [0.75, -0.16, 0, 0], [1, 0, 0, 0]] },
  plant: { dur: 0.7, g: 0.25, h: 0.4, land: 1, glow: 1,
    arms: [[0, null, null, null, null], [0.25, 2.7, 0.4, 1.4, 0.6], [0.4, 0.85, 0.1, 0.6, 0.4], [0.7, 0.85, 0.1, 0.6, 0.4], [1, null, null, null, null]],
    body: [[0, 0, 0, 0], [0.25, -0.05, 0, 6], [0.4, 0.32, 1, 0], [0.7, 0.3, 1, 0], [1, 0, 0, 0]] },
  summon: { dur: 0.7, g: 0.25, h: 0.38, glow: 1,
    arms: [[0, null, null, null, null], [0.25, 0.9, 0.6, 1.0, 0.6], [0.38, 2.1, 0.1, 2.0, 0.15], [0.7, 1.9, 0.2, 1.8, 0.2], [1, null, null, null, null]],
    body: [[0, 0, 0, 0], [0.25, 0.06, 0.3, 0], [0.38, -0.08, 0, 6], [0.7, -0.05, 0, 3], [1, 0, 0, 0]] },
  grasp: { dur: 0.7, g: 0.2, h: 0.32, glow: 1,
    arms: [[0, null, null, null, null], [0.2, 1.3, 1.2, null, null], [0.32, 1.75, 0, null, null], [0.6, 1.2, 1.5, null, null], [1, null, null, null, null]],
    body: [[0, 0, 0, 0, 0], [0.2, 0.05, 0.2, 0, 0], [0.32, 0.18, 0.2, 0, 4], [0.6, -0.12, 0.1, 0, 2], [1, 0, 0, 0, 2]] },
  // ---- footwork
  vanish: { dur: 0.5, h: 0.24,
    arms: [[0, null, null, null, null], [0.24, 1.2, 1.8, 1.3, 1.8], [0.6, 1.2, 1.8, 1.3, 1.8], [1, null, null, null, null]],
    body: [[0, 0, 0, 0], [0.24, 0.3, 1, 0], [0.6, 0.3, 1, 0], [1, 0, 0, 0]] },
  roll: { dur: 0.6, h: 0.12,
    arms: [[0, null, null, null, null], [0.12, 1.3, 1.6, 1.3, 1.6], [0.75, 1.3, 1.6, 1.3, 1.6], [1, null, null, null, null]],
    body: [[0, 0, 0, 0, 0, 0, 0], [0.1, 0.2, 0.8, 0, 0, 0, 0], [0.75, 0.2, 0.8, 0, 46, 0, 6.2832], [1, 0, 0, 0, 46, 0, 6.2832]] },
  blink: { dur: 0.5, h: 0.3,
    arms: [[0, null, null, null, null], [0.3, -0.6, 0.3, -0.6, 0.3], [0.45, 1.2, 0.4, 1.0, 0.4], [1, null, null, null, null]],
    body: [[0, 0, 0, 0], [0.3, 0.25, 0.8, 0], [0.45, 0, 0, 14], [0.7, 0.05, 0.5, 0], [1, 0, 0, 0]] },
  // ---- the bow (the bow's own draw and loose run with them)
  aimed: { dur: 0.55, h: 0.36, bow: 1, body: [[0, 0, 0, 0], [0.2, 0.04, 0.7, 0], [0.6, 0.04, 0.7, 0], [1, 0, 0, 0]] },
  quickshot: { dur: 0.4, h: 0.25, bow: 1, body: [[0, 0, 0, 0, 0], [0.25, -0.06, 0.2, 0, -6], [0.6, -0.03, 0.1, 0, -12], [1, 0, 0, 0, -12]] },
  hopback: { dur: 0.62, h: 0.4, bow: 1, body: [[0, 0, 0, 0, 0], [0.1, 0.05, 0.5, 0, 0], [0.4, -0.3, 0, 36, -40], [0.72, 0, 0.6, 0, -72], [1, 0, 0, 0, -72]] },
  skyshot: { dur: 0.55, h: 0.36, bow: 1, body: [[0, 0, 0, 0], [0.2, -0.1, 0.4, 0], [0.36, -0.32, 0.4, 0], [0.7, -0.2, 0.2, 0], [1, 0, 0, 0]] },
};

// Every ability's move.
const SKILL_MOVE = {
  w_blow: 'heavy', w_charge: 'leap', w_rend: 'uppercut', w_slam: 'slam', w_finish: 'execute', w_iron: 'roar', w_arc: 'sweep', w_cyclone: 'cyclone', w_bastion: 'bash',
  p_strike: 'heavy', p_heal: 'pray', p_hammer: 'throw', p_consec: 'plant', p_ward: 'raise', p_zeal: 'roar', p_sunburst: 'nova', p_dawnwall: 'plant', p_noon: 'calldown',
  h_quick: 'quickshot', h_wolf: 'summon', h_venom: 'aimed', h_hobble: 'hopback', h_volley: 'skyshot', h_focus: 'roar', h_pack: 'summon', h_gale: 'aimed', h_trap: 'toss',
  r_gouge: 'uppercut', r_gut: 'lunge', r_shroud: 'vanish', r_knee: 'throw', r_whirl: 'spin', r_blur: 'roll', r_viper: 'lunge', r_cuts: 'flurry', r_fang: 'throw',
  pr_bolt: 'push', pr_mend: 'pray', pr_blight: 'flick', pr_ward: 'raise', pr_terrify: 'nova', pr_spike: 'push', pr_prism: 'raise', pr_nova: 'nova', pr_tendrils: 'grasp',
  s_bolt: 'push', s_jolt: 'flick', s_strike: 'heavy', s_heal: 'pray', s_totem: 'plant', s_static: 'raise', s_fork: 'push', s_thunderhead: 'calldown', s_tempest: 'flurry', s_tide: 'nova',
  m_fire: 'push', m_frost: 'push', m_ring: 'nova', m_burst: 'nova', m_blink: 'blink', m_meteor: 'calldown', m_phoenix: 'push', m_glacial: 'calldown', m_orb: 'push',
  wl_bolt: 'push', wl_imp: 'summon', wl_curse: 'flick', wl_siphon: 'grasp', wl_dread: 'roar', wl_rain: 'calldown', wl_swarm: 'push', wl_hands: 'plant', wl_skull: 'push',
  d_thorn: 'push', d_bloom: 'raise', d_moon: 'flick', d_bear: 'roar', d_vines: 'plant', d_tempest: 'summon', d_moonfall: 'calldown', d_grove: 'plant',
};

// A channel of a move's keys at phase u, along a smooth curve through them (cubic Hermite, each key's
// slope from its neighbours, flat at the ends); a null key is the resting value `rest`, a missing
// channel 0.
function moveKey(K, u, c, rest) {
  const n = K.length - 1;
  const at = (j) => { const v = K[j][c]; return v == null ? (c < K[j].length ? rest : 0) : v; };
  if (u <= K[0][0]) return at(0);
  if (u >= K[n][0]) return at(n);
  let i = 0;
  while (i < n - 1 && u > K[i + 1][0]) i++;
  const slope = (j) => (j <= 0 || j >= n ? 0 : (at(j + 1) - at(j - 1)) / (K[j + 1][0] - K[j - 1][0]));
  const a = K[i][0], b = K[i + 1][0], dt = b - a, s = (u - a) / dt;
  const h00 = 2 * s * s * s - 3 * s * s + 1, h10 = s * s * s - 2 * s * s + s, h01 = 3 * s * s - 2 * s * s * s, h11 = s * s * s - s * s;
  return h00 * at(i) + h10 * dt * slope(i) + h01 * at(i + 1) + h11 * dt * slope(i + 1);
}
// The body at phase u: { lean, dip, lift, dx, spin, rot } (reused object).
const MV_BODY = { lean: 0, dip: 0, lift: 0, dx: 0, spin: 0, rot: 0 };
function moveBody(m, u) {
  const B = MV_BODY, K = m.body;
  if (!K) { B.lean = B.dip = B.lift = B.dx = B.spin = B.rot = 0; return B; }
  B.lean = moveKey(K, u, 1, 0); B.dip = Math.max(0, moveKey(K, u, 2, 0)); B.lift = Math.max(0, moveKey(K, u, 3, 0));
  B.dx = moveKey(K, u, 4, 0); B.spin = m.whirl ? whirlAt(m.whirl, u) * m.whirl[2] : moveKey(K, u, 5, 0); B.rot = moveKey(K, u, 6, 0);
  return B;
}
// How far a whirl has turned at phase u (0..1 of its turns), and with `speed` how fast it turns (0..1 of
// its top speed): it speeds up over its first fifth, turns at an even speed, and slows over its last
// fifth, so it never turns back on itself as a curve through keys would.
const WHIRL_RAMP = 0.2;
// How far the blades are held out flat for a whirl at phase u (0..1): out as it starts, in as it ends.
function whirlHold(w, u) { const k = clamp(Math.min(u / w[0], (1 - u) / (1 - w[1])), 0, 1); return k * k * (3 - 2 * k); }
function whirlAt(w, u, speed) {
  const x = clamp((u - w[0]) / (w[1] - w[0]), 0, 1), q = WHIRL_RAMP, V = 1 / (1 - q);
  if (speed) return x < q ? x / q : x > 1 - q ? (1 - x) / q : 1;
  return x < q ? (V * x * x) / (2 * q) : x > 1 - q ? 1 - (V * (1 - x) * (1 - x)) / (2 * q) : V * (q / 2 + x - q);
}
// The swing under way at `el` seconds into the move: its shape and how far through it is (0..1, the
// contact at 0.5), or null between blows.
function moveSwing(m, el) {
  if (!m.swing) return null;
  let cur = null;
  for (const s of m.swing) if (el >= s[0] * m.dur - m.wind) cur = s;
  if (!cur) return null;
  const c = cur[0] * m.dur;
  const k = el < c ? 0.5 * (el - (c - m.wind)) / m.wind : 0.5 + 0.5 * (el - c) / m.rec;
  return k >= 1 ? null : { k: Math.max(0, k), combo: cur[1] };
}
