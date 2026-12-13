'use strict';
// Platforms: ledges above the ground that you climb to by the rope hanging from each, and drop
// from with Down. Every unit stands on a footing (u.gy): the ground, or a ledge's top.
// Ledges come in three painted sizes per biome (assets/buildings/plat_<biome>_<XL|L|S>.webp)
// and are laid out in named shapes: every wild map of a zone gets a different one, placed
// clear of doors, townsfolk and landmark scenery. Towns, bridges and boss lairs stay flat.

const PLAT_STEP = 128;          // height of one tier above the one below
// A jump peaks at JUMP_PEAK (about 75: half a tier, so the ropes are the way up) and is off the ground
// for JUMP_AIR (0.66 s). The pull is a little softer than a full-height jump's would be, so the shorter
// jump keeps most of its time in the air and still feels quick, not a hop.
const JUMP_V = -459;
const GRAVITY = 1400;
const JUMP_PEAK = (JUMP_V * JUMP_V) / (2 * GRAVITY), JUMP_AIR = (-2 * JUMP_V) / GRAVITY;
// What counts as having jumped clear of a blow along the floor (a slam, a charge's lane, a shockwave's
// crest): in the air at least DODGE_UP over the footing, or touching down from a jump less than
// DODGE_GRACE ago. The jump spends 0.63 s that high and the grace adds 0.15: the 0.78 s a jump has
// always had to clear one (when it peaked at 150, it spent 0.78 s more than 22 up).
const DODGE_UP = 6, DODGE_GRACE = 0.15;
function jumpedClear(u) {
  if (u.climb) return false;
  return u.y < footY(u) - DODGE_UP || (u.hopLandT != null && Game.t - u.hopLandT >= 0 && Game.t - u.hopLandT < DODGE_GRACE);
}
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

// Ropes: the way up. The jump reaches half a tier, so every ledge has a rope hanging from near one of its
// ends down to the footing below it: onto the top of the piece it stands over (a peak climbs from its
// base), else to the floor. A rope hangs clear of the spots that creatures spawn on and the things on the
// floor (a quest's herbs, a sign, a chest), never down through another piece's painting, never beside
// another rope, and as far from doors and townsfolk as it can. The lower pieces choose first.
const CLIMB_V = 190;
const ROPE_ART = { forest: 'rope_vine', swamp: 'rope_vine', volcanic: 'rope_chain', stone: 'rope_chain' };
const ROPE_IN = [18, 32, 46, 60, 74, 88];   // how far in from a ledge's end a rope may hang
const ROPE_CLEAR = 30;                       // and how far it keeps from a spawn point or a thing on the floor,
const ROPE_ROOM = 110;                       // and from a door or a townsperson
function screenRopes(sc) {
  if (sc._ropes) return sc._ropes;
  const out = (sc._ropes = []), plats = screenPlats(sc);
  const busy = (sc.objects || []).filter((o) => o.t === 'door').map((o) => o.x).concat((sc.npcs || []).map((n) => NPCS[n].x));
  const marks = (sc.objects || []).filter((o) => o.t !== 'door' && !o.y).map((o) => o.x).concat(...(sc.spawns || []).map(([, xs]) => xs));
  // the landmark pieces set by hand on this map (js/data/decor.js DECOR_SCREEN), with the room decoration keeps from a rope
  const lands = [];
  if (typeof DECOR_SCREEN !== 'undefined' && typeof decorPiece === 'function') for (const [pid, x, , k] of (DECOR_SCREEN[sc.id] || {}).place || []) {
    const d = decorPiece(pid); if (d) lands.push([x, d.h * (k || 1) * d.aspect * 0.4 + 24]);
  }
  const art = ROPE_ART[platBiome(sc)] || 'rope_hemp';
  const order = plats.slice().sort((a, b) => b.y - a.y || a.x1 - b.x1);
  for (const p of order) {
    const ends = [];
    for (const side of [-1, 1]) for (const d of ROPE_IN) {
      const x = Math.round(side < 0 ? p.x1 + d : p.x2 - d);
      let bot = GROUND;
      for (const q of plats) if (q.y > p.y && q.y < bot && x >= q.x1 + 6 && x <= q.x2 - 6) bot = q.y;
      // down through a lower piece's painting (past its lip, where there is nothing to stand on)
      const through = plats.some((q) => q.y > p.y && q.y < bot && Math.abs(x - q.cx) <= q.w / 2 + 4);
      const land = lands.some(([lx, half]) => Math.abs(x - lx) < half);
      const clear = bot < GROUND ? 1e9 : Math.min(1e9, ...marks.map((m) => Math.abs(m - x)));
      const room = Math.min(1e9, ...busy.map((b) => Math.abs(b - x)));
      if (out.every((o) => Math.abs(o.x - x) > 40)) ends.push({ x, top: p.y, bot, art, room, through, land, clear, d });
    }
    const rank = (r) => [r.through ? 1 : 0, r.land ? 1 : 0, Math.max(0, ROPE_ROOM - r.room), Math.max(0, ROPE_CLEAR - r.clear), r.bot < GROUND ? 0 : 1, r.d, -r.room];
    ends.sort((a, b) => { const A = rank(a), B = rank(b); for (let i = 0; i < A.length; i++) if (A[i] !== B[i]) return A[i] - B[i]; return 0; });
    if (ends[0]) { const { through, land, clear, d, ...r } = ends[0]; out.push(r); }
  }
  return out;
}
function ropesNow() { return (typeof Game !== 'undefined' && Game.ropes) || []; }
// The rope a unit at (x, feet y) can take hold of: going up from anywhere along it, or down from its top.
const ROPE_REACH = 22;
function ropeAt(x, y, down) {
  for (const r of ropesNow()) {
    if (Math.abs(x - r.x) > ROPE_REACH) continue;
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
function footOf(u) { return footAt(u.x, footY(u)); }
function footAt(x, y) {
  const ps = platsNow(); let p = platUnder(x, y);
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
  if (u.climb && u.kind !== 'player') { // a creature or a pet on a rope climbs on up to its top (the hero's climb is updatePlayer's)
    const r = u.climb;
    if (u.alive && ropesNow().includes(r)) {
      u.y = Math.max(r.top, u.y - CLIMB_V * dt); u.gy = u.y; u.vy = 0; u.air = false;
      if (u.anim) u.anim.walk += CLIMB_V * dt * 0.055;
      if (u.y <= r.top) u.climb = null;
      return;
    }
    u.climb = null; // struck down (or the map changed): it lets go
  }
  const y0 = u.y;
  u.vy = (u.vy || 0) + GRAVITY * dt;
  u.y += u.vy * dt;
  let floor = GROUND;
  if (u.vy >= 0 && !(u.dropT > 0)) for (const p of platsNow()) if (p.y < floor && u.x >= p.x1 && u.x <= p.x2 && y0 <= p.y + 2 && u.y >= p.y) floor = p.y;
  if (u.y >= floor) { u.y = floor; u.vy = 0; u.gy = floor; u.air = false; } else u.air = true;
}

// The first rope on the way up from a unit at (x, feet y) to the footing of a goal at (tx, tgy): ropes
// climbed one after another (onto a ledge, then up the rope that stands on it), the least walking and
// climbing first. Null when the goal is on the unit's own footing, or no rope from here leads there.
function ropeRoute(x, y, tx, tgy) {
  const rs = ropesNow(), goal = footAt(tx, tgy);
  let best = null, bd = 1e9;
  const go = (f, fx, cost, first, depth) => {
    if (f === goal) { cost += Math.abs(tx - fx); if (cost < bd) { bd = cost; best = first; } return; }
    if (depth > 3) return;
    for (const r of rs) {
      if (footAt(r.x, r.bot) !== f) continue;
      const nf = footAt(r.x, r.top);
      if (nf !== f) go(nf, r.x, cost + Math.abs(r.x - fx) + (r.bot - r.top), first || r, depth + 1);
    }
  };
  go(footAt(x, y), x, 0, null, 0);
  return best;
}
// Walk toward a goal (a unit, or { x, gy }): up a ledge by its rope (the jump does not reach one), down
// by dropping when the goal is below. Fliers glide to the goal's height. True once it stands at the
// goal's x on its footing.
function pathToward(u, goal, speed, dt) {
  const tx = goal.x, tgy = footY(goal);
  if (u.fly) {
    u.y += clamp(tgy - u.y, -240 * dt, 240 * dt); u.gy = u.y;
    return moveToward(u, tx, speed, dt) && Math.abs(tgy - u.y) < 4;
  }
  if (u.climb) return false; // on its way up a rope (stepFall)
  const my = footY(u);
  if (u.air) { moveToward(u, tx, speed, dt); return false; }
  if (tgy < my - 30 && u.rank !== 'boss') {
    const r = ropeRoute(u.x, my, tx, tgy);
    if (r) {
      // at the foot of the rope that leads there: take hold and climb
      if (Math.abs(r.x - u.x) < 3) { u.climb = r; u.x = r.x; u.vx = 0; u.vy = 0; u.air = false; return false; }
      moveToward(u, r.x, speed, dt);
      return false;
    }
    // no rope from this ledge leads there: down to the floor first
    if (my < GROUND) { u.dropT = 0.3; u.air = true; return false; }
  } else if (tgy > my + 30 && my < GROUND) { u.dropT = 0.3; u.air = true; return false; }
  return moveToward(u, tx, speed, dt) && Math.abs(tgy - my) < 30;
}
