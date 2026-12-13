'use strict';
// Platforms: ledges above the ground that you jump onto from below and drop from
// with Down. Every unit stands on a footing (u.gy): the ground, or a ledge's top.
// Ledges come in three painted sizes per biome (assets/buildings/plat_<biome>_<XL|L|S>.webp)
// and are laid out in named shapes: every wild map of a zone gets a different one, placed
// clear of doors, townsfolk and landmark scenery. Towns, bridges and boss lairs stay flat.

const PLAT_STEP = 128;          // height of one tier above the one below
const JUMP_V = -715;            // a jump peaks about 150 high: one tier, with room to spare
const GRAVITY = 1700;
const PLAT_W = { XL: 400, L: 260, S: 140 };  // drawn width of the three painted pieces
const PLAT_BIOME = { meadow: 'meadow', forest: 'forest', swamp: 'swamp', savanna: 'savanna', beach: 'beach', snow: 'snow', volcanic: 'volcanic', sky: 'sky', jungle: 'forest' };
PLAT_BIOME.autumn = 'autumn'; // Amberfall Wolds
PLAT_BIOME.dunes = 'desert';   // Starscar Dunes: sandstone slabs (plat_desert_*)
// Landmark scenery a ledge must not hang in front of: screen x from..to.
const PLAT_KEEP_OUT = { farm: [540, 900], camp: [490, 830], hut: [630, 890], ruins: [140, 500], wreck: [330, 790] };
Object.assign(PLAT_KEEP_OUT, { sandarch: [70, 330], digcamp: [60, 390] });   // Starscar Dunes landmarks
// The shapes: [piece, its centre's offset from the shape's centre, tier]. A higher piece always starts
// over or right beside a lower one, so everything is climbed one tier at a time, and a short piece
// is only ever a step or a perch on something bigger.
const PLAT_LAYOUTS = {
  causeway: [['XL', 0, 1]],                                   // one long raised road
  summit: [['XL', 0, 1], ['L', 0, 2]],                        // a hill: wide base, a peak over its middle
  towers: [['XL', 0, 1], ['S', -130, 2], ['S', 130, 2]],      // a wall with a lookout at each end
  overlook: [['XL', 0, 1], ['S', 135, 2]],                    // a long ledge with a perch at one end
  highroad: [['S', -255, 1], ['XL', 0, 2]],                   // a step up to a long high road
  stairs: [['L', -120, 1], ['L', 120, 2]],                    // two flights
  arch: [['L', -185, 1], ['S', 0, 2], ['L', 185, 1]],         // two ledges and a keystone over the gap
  terraces: [['L', -250, 1], ['L', 0, 2], ['L', 250, 1]],     // low, high, low
  gap: [['L', -165, 1], ['L', 165, 1]],                       // a broken span to leap
  knoll: [['L', 0, 1], ['S', 0, 2]],                          // a small rise with a cap
  shelf: [['L', 0, 1]],                                       // a single ledge, for crowded maps
};
const PLAT_MIRRORED = ['overlook', 'highroad', 'stairs'];     // these also come facing the other way ('name~')
const PLAT_PLANS = {};

function platBiome(sc) { return PLAT_BIOME[sc.theme] || 'stone'; }
function platLayout(name) {
  const flip = name.endsWith('~');
  return PLAT_LAYOUTS[flip ? name.slice(0, -1) : name].map(([k, dx, tier]) => [k, flip ? -dx : dx, tier]);
}
function platsAllowed(sc) {
  const bossy = (sc.spawns || []).some(([m]) => MOBS[m] && MOBS[m].rank === 'boss');
  return !(sc.town || sc.safe || sc.throne || bossy || sc.noPlats || (sc.feat || []).includes('bridge'));
}
function platBlocked(sc) {
  const blocked = [];
  for (const o of sc.objects || []) if (o.t === 'door' && !o.free) blocked.push([o.x - 125, o.x + 125]);
  for (const n of sc.npcs || []) blocked.push([NPCS[n].x - 70, NPCS[n].x + 70]);
  for (const f of sc.feat || []) if (PLAT_KEEP_OUT[f]) blocked.push(PLAT_KEEP_OUT[f]);
  return blocked;
}
// Every centre x where a shape hangs clear of what must stay visible.
function platFits(name, blocked) {
  const pieces = platLayout(name), fits = [];
  for (let c = 80; c <= VW - 80; c += 10) {
    if (pieces.every(([k, dx]) => {
      const a = c + dx - PLAT_W[k] / 2, b = c + dx + PLAT_W[k] / 2;
      return a >= 70 && b <= VW - 130 && blocked.every(([x1, x2]) => b < x1 || a > x2);
    })) fits.push(c);
  }
  return fits;
}
// One shape per map, no two alike in a zone: the most crowded maps choose first.
function zonePlatPlan(zone) {
  if (PLAT_PLANS[zone]) return PLAT_PLANS[zone];
  const plan = (PLAT_PLANS[zone] = {});
  const rng = makeRng('platplan-' + zone);
  const names = Object.keys(PLAT_LAYOUTS).flatMap((n) => (PLAT_MIRRORED.includes(n) ? [n, n + '~'] : [n]));
  for (let i = names.length - 1; i > 0; i--) { const j = rng.i(0, i); [names[i], names[j]] = [names[j], names[i]]; }
  const maps = Object.keys(SCREENS).filter((id) => SCREENS[id].zone === zone && platsAllowed(SCREENS[id]))
    .map((id) => { const blocked = platBlocked(SCREENS[id]); return { id, fits: names.map((n) => [n, platFits(n, blocked)]).filter(([, f]) => f.length) }; })
    .sort((a, b) => a.fits.length - b.fits.length);
  const used = new Set();
  for (const m of maps) {
    const pick = m.fits.find(([n]) => !used.has(n)) || m.fits[0];
    if (!pick) continue;
    used.add(pick[0]);
    plan[m.id] = { name: pick[0], cx: rng.pick(pick[1]) };
  }
  return plan;
}

function screenPlats(sc) {
  if (sc._plats) return sc._plats;
  const out = (sc._plats = []);
  const plan = platsAllowed(sc) && zonePlatPlan(sc.zone)[sc.id];
  if (!plan) return out;
  sc._platName = plan.name;
  for (const [k, dx, tier] of platLayout(plan.name)) {
    const w = PLAT_W[k], cx = plan.cx + dx, half = w * 0.46;
    out.push({ k, cx, w, tier, y: GROUND - PLAT_STEP * tier, x1: cx - half, x2: cx + half, art: 'plat_' + platBiome(sc) + '_' + k });
  }
  out.sort((a, b) => a.x1 - b.x1);
  return out;
}

// Ropes: every ledge has one hanging from near an end down to the floor below it, the longest
// drop first, so a ledge that is a long way up can always be climbed to.
const CLIMB_V = 165;
const ROPE_ART = { forest: 'rope_vine', swamp: 'rope_vine', volcanic: 'rope_chain', stone: 'rope_chain' };
function screenRopes(sc) {
  if (sc._ropes) return sc._ropes;
  const out = (sc._ropes = []), plats = screenPlats(sc);
  const busy = (sc.objects || []).filter((o) => o.t === 'door').map((o) => o.x).concat((sc.npcs || []).map((n) => NPCS[n].x));
  const art = ROPE_ART[platBiome(sc)] || 'rope_hemp';
  for (const p of plats) {
    const ends = [p.x1 + 18, p.x2 - 18].map((x) => {
      x = Math.round(x);
      let bot = GROUND;
      for (const q of plats) if (q.y > p.y && q.y < bot && x >= q.x1 + 6 && x <= q.x2 - 6) bot = q.y;
      const room = Math.min(1e9, ...busy.map((b) => Math.abs(b - x)));
      return { x, top: p.y, bot, art, room };
    }).filter((r) => out.every((o) => Math.abs(o.x - r.x) > 40));
    ends.sort((a, b) => (b.bot - b.top) - (a.bot - a.top) || b.room - a.room);
    if (ends[0]) out.push(ends[0]);
  }
  return out;
}
function ropesNow() { return (typeof Game !== 'undefined' && Game.ropes) || []; }
// The rope a unit at (x, feet y) can take hold of: going up from anywhere along it, or down from its top.
function ropeAt(x, y, down) {
  for (const r of ropesNow()) {
    if (Math.abs(x - r.x) > 18) continue;
    if (down ? Math.abs(y - r.top) < 4 : y > r.top + 2 && y <= r.bot + 2) return r;
  }
  return null;
}

// Creatures living on the ledges: the screen's ordinary kinds, at least one on every ledge. A short
// step holds one, a ledge one or two, a long ledge two or three.
function screenPlatSpawns(sc) {
  if (sc._pspawns) return sc._pspawns;
  const out = (sc._pspawns = []);
  let kinds = (sc.spawns || []).filter(([m]) => MOBS[m] && !MOBS[m].rank), lone = false;
  if (!kinds.length) { kinds = (sc.spawns || []).filter(([m]) => MOBS[m] && MOBS[m].rank === 'elite'); lone = true; } // a hall of elites posts one to a ledge
  if (!kinds.length) return out;
  const rng = makeRng('pspawn-' + sc.id);
  screenPlats(sc).forEach((p, i) => {
    const [mob, , lv] = rng.pick(kinds);
    const spots = lone || p.k === 'S' ? [0] : p.k === 'XL' ? (rng.chance(0.3) ? [-0.3, 0, 0.3] : [-0.24, 0.24]) : rng.chance(0.45) ? [-0.2, 0.2] : [0];
    spots.forEach((f, j) => out.push({ mob, x: Math.round(p.cx + (f + rng.r(-0.04, 0.04)) * p.w), lv, key: 'p' + i + 'abc'[j], plat: p }));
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
// Which footing a unit stands on: 0 for the floor, else a number shared by a ledge and any ledge that
// abuts it at the same height (those read as one walkway).
function footOf(u) {
  const ps = platsNow(); let p = platUnder(u.x, footY(u));
  if (!p) return 0;
  for (let again = true; again;) { again = false; for (const q of ps) if (q !== p && q.y === p.y && q.x1 < p.x1 && q.x2 >= p.x1 - 8) { p = q; again = true; } }
  return ps.indexOf(p) + 1;
}
// Standing on the very same footing (a flier: hovering at the other's height). What notices and calls
// for help go by: a ledge overhead or the floor below is out of it.
function sharesFooting(a, b) {
  if (a.fly || b.fly) return Math.abs((a.fly ? a.y : footY(a)) - (b.fly ? b.y : footY(b))) < 46;
  return footOf(a) === footOf(b);
}
// Is a unit level with a height (an area effect's)? Bosses are tall enough to be caught anywhere.
function levelWith(u, y) { return u.rank === 'boss' || Math.abs((u.fly ? u.y : footY(u)) - y) < (u.fly ? 90 : 60); }
// The footing straight below a point: the highest ledge under it, else the ground.
function floorBelow(x, y) { let f = GROUND; for (const p of platsNow()) if (p.y >= y - 2 && p.y < f && x >= p.x1 && x <= p.x2) f = p.y; return f; }
// Two units can trade blows when they share a footing, or their bodies overlap in height (a tall boss).
function sameLevel(a, b) {
  // a flier trades blows at the height it hovers at, not from a ledge away
  if (a.fly || b.fly) return a.rank === 'boss' || b.rank === 'boss' || Math.abs((a.fly ? a.y : footY(a)) - (b.fly ? b.y : footY(b))) < 60;
  if (Math.abs(footY(a) - footY(b)) < 40) return true;
  // a boss does not climb: it reaches a ledge its body rises past (and is reached from it)
  if (a.rank !== 'boss' && b.rank !== 'boss') return false;
  return Math.abs(a.y - b.y) < Math.max(a.h, b.h) * 0.75 - 6;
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
