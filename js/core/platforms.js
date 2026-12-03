'use strict';
// Platforms: ledges above the ground that you jump onto from below and drop from
// with Down. Every unit stands on a footing (u.gy): the ground, or a ledge's top.
// Ledges come in two painted sizes per biome (assets/buildings/plat_<biome>_<L|S>.webp)
// and are laid out per screen from a seeded generator, clear of doors, townsfolk and
// landmark scenery. Towns, bridges and boss lairs stay flat.

const PLAT_STEP = 128;          // height of one tier above the one below
const JUMP_V = -715;            // a jump peaks about 150 high: one tier, with room to spare
const GRAVITY = 1700;
const PLAT_W = { L: 260, S: 140 };  // drawn width of the long and the short ledge
const PLAT_BIOME = { meadow: 'meadow', forest: 'forest', swamp: 'swamp', savanna: 'savanna', beach: 'beach', snow: 'snow', volcanic: 'volcanic', sky: 'sky' };
// Landmark scenery a ledge must not hang in front of: screen x from..to.
const PLAT_KEEP_OUT = { farm: [540, 900], camp: [490, 830], hut: [630, 890], ruins: [140, 500], wreck: [330, 790] };

function platBiome(sc) { return PLAT_BIOME[sc.theme] || 'stone'; }

function screenPlats(sc) {
  if (sc._plats) return sc._plats;
  const out = (sc._plats = []);
  const bossy = (sc.spawns || []).some(([m]) => MOBS[m] && MOBS[m].rank === 'boss');
  if (sc.town || sc.safe || sc.throne || bossy || sc.noPlats || (sc.feat || []).includes('bridge')) return out;
  const rng = makeRng('plats-' + sc.id);
  const blocked = [];
  for (const o of sc.objects || []) if (o.t === 'door') blocked.push([o.x - 125, o.x + 125]);
  for (const n of sc.npcs || []) blocked.push([NPCS[n].x - 70, NPCS[n].x + 70]);
  for (const f of sc.feat || []) if (PLAT_KEEP_OUT[f]) blocked.push(PLAT_KEEP_OUT[f]);
  const free = (a, b, tier) => blocked.every(([x1, x2]) => b < x1 || a > x2) && out.every((p) => p.tier !== tier || b + 40 < p.x1 || a - 40 > p.x2);
  const add = (k, cx, tier) => {
    const w = PLAT_W[k], half = w * 0.46;
    out.push({ k, cx, w, tier, y: GROUND - PLAT_STEP * tier, x1: cx - half, x2: cx + half, art: 'plat_' + platBiome(sc) + '_' + k });
  };
  const want = sc.cave ? rng.i(1, 2) : sc.theme === 'sky' ? rng.i(3, 4) : rng.i(2, 3);
  for (let n = 0, tries = 0; n < want && tries < 80; tries++) {
    const k = rng.chance(0.6) ? 'L' : 'S', w = PLAT_W[k];
    const cx = Math.round(rng.r(70 + w / 2, VW - 130 - w / 2));
    if (!free(cx - w / 2, cx + w / 2, 1)) continue;
    add(k, cx, 1); n++;
  }
  // a second tier over one of the long ledges, reached from it
  const base = out.filter((p) => p.k === 'L');
  if (base.length && rng.chance(sc.theme === 'sky' ? 0.9 : 0.55)) add('S', Math.round(rng.pick(base).cx + rng.r(-50, 50)), 2);
  out.sort((a, b) => a.x1 - b.x1);
  return out;
}

// Creatures living on the ledges: one of the screen's ordinary kinds on most of them.
function screenPlatSpawns(sc) {
  if (sc._pspawns) return sc._pspawns;
  const out = (sc._pspawns = []);
  const kinds = (sc.spawns || []).filter(([m]) => MOBS[m] && !MOBS[m].rank);
  if (!kinds.length) return out;
  const rng = makeRng('pspawn-' + sc.id);
  screenPlats(sc).forEach((p, i) => {
    if (!rng.chance(p.tier === 2 ? 0.6 : 0.8)) return;
    const [mob, , lv] = rng.pick(kinds);
    out.push({ mob, x: Math.round(p.cx + rng.r(-p.w * 0.25, p.w * 0.25)), lv, key: 'p' + i, plat: p });
  });
  return out;
}

// Every spawn point of a screen: [{ mob, x, lv: [min, max], key, plat }], ground ones first.
function allSpawns(sc) {
  const out = [];
  (sc.spawns || []).forEach(([mob, xs, lv], si) => xs.forEach((x, xi) => out.push({ mob, x, lv, key: si + ':' + xi, plat: null })));
  return out.concat(screenPlatSpawns(sc));
}

// Put a fresh creature on its spawn point; it wanders within its ledge.
function placeOnSpawn(m, s) {
  const y = s.plat ? s.plat.y : GROUND;
  m.y = y; m.gy = y; m.homeGy = y; m.vy = 0;
  m.px1 = s.plat ? s.plat.x1 + 12 : 30; m.px2 = s.plat ? s.plat.x2 - 12 : WORLD_W - 30;
  return m;
}

function footY(u) { return u.gy == null ? GROUND : u.gy; }
function platsNow() { return (typeof Game !== 'undefined' && Game.plats) || []; }
function platUnder(x, y) { for (const p of platsNow()) if (Math.abs(p.y - y) < 3 && x >= p.x1 && x <= p.x2) return p; return null; }
// The footing straight below a point: the highest ledge under it, else the ground.
function floorBelow(x, y) { let f = GROUND; for (const p of platsNow()) if (p.y >= y - 2 && p.y < f && x >= p.x1 && x <= p.x2) f = p.y; return f; }
// Two units can trade blows when they share a footing, or their bodies overlap in height (a tall boss).
function sameLevel(a, b) {
  if (a.fly || b.fly) return true;
  return Math.abs(footY(a) - footY(b)) < 40 || Math.abs(a.y - b.y) < Math.max(a.h, b.h) * 0.75 - 6;
}

// Gravity and landing for anything that walks. Ledges are one-way: you pass up through them.
function stepFall(u, dt) {
  if (u.dropT > 0) u.dropT -= dt;
  if (u.fly) { u.gy = u.y; u.air = false; return; }
  const y0 = u.y;
  u.vy = (u.vy || 0) + GRAVITY * dt;
  u.y += u.vy * dt;
  let floor = GROUND;
  if (u.vy >= 0 && !(u.dropT > 0)) for (const p of platsNow()) if (p.y < floor && u.x >= p.x1 && u.x <= p.x2 && y0 <= p.y + 2 && u.y >= p.y) floor = p.y;
  if (u.y >= floor) { u.y = floor; u.vy = 0; u.gy = floor; u.air = false; } else u.air = true;
}

// The ledge at height y that leads toward a goal standing at (tx, tgy).
function platToward(y, tx, tgy) {
  const goalPlat = tgy < y - 30 ? platUnder(tx, tgy) : null; // goal two tiers up: aim under its ledge
  const ax = goalPlat ? clamp(tx, goalPlat.x1, goalPlat.x2) : tx;
  let best = null, bd = 1e9;
  for (const p of platsNow()) {
    if (Math.abs(p.y - y) > 3) continue;
    const d = ax < p.x1 ? p.x1 - ax : ax > p.x2 ? ax - p.x2 : 0;
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

// Walk toward a goal (a unit, or { x, gy }): hop up one tier at a time, drop when the goal is
// below. Fliers glide to the goal's height. True once it stands at the goal's x on its footing.
function pathToward(u, goal, speed, dt) {
  const tx = goal.x, tgy = footY(goal);
  if (u.fly) {
    u.y += clamp(tgy - u.y, -240 * dt, 240 * dt); u.gy = u.y;
    return moveToward(u, tx, speed, dt) && Math.abs(tgy - u.y) < 4;
  }
  const my = footY(u);
  if (u.air) { moveToward(u, u.leapX != null ? u.leapX : tx, speed, dt); return false; }
  u.leapX = null;
  if (tgy < my - 30 && u.rank !== 'boss') {
    const up = platToward(my - PLAT_STEP, tx, tgy);
    if (up) {
      const own = my < GROUND ? platUnder(u.x, my) : null;
      const lx = clamp(tx, up.x1 + 14, up.x2 - 14);
      const gx = own ? clamp(lx, own.x1 + 4, own.x2 - 4) : lx;
      // under the next ledge, or at the lip of its own with a gap to leap: jump
      if ((u.x > up.x1 + 6 && u.x < up.x2 - 6) || Math.abs(gx - u.x) < 3) { u.vy = JUMP_V; u.air = true; u.leapX = lx; return false; }
      moveToward(u, gx, speed, dt);
      return false;
    }
  } else if (tgy > my + 30 && my < GROUND) { u.dropT = 0.3; u.air = true; return false; }
  return moveToward(u, tx, speed, dt) && Math.abs(tgy - my) < 30;
}
