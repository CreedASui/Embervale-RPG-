'use strict';
// The hero's painted armour: a paper doll. Each set of armour is one small sheet of painted pieces
// (assets/kits/<id>.webp: helmet, pauldron, cuirass, sleeve, vambrace, gauntlet, cuisse, greave, boot,
// and a robe's skirt), cut by tools/build_kit.py from a fitting sheet painted over the hero's own body
// parts. js/render/hero.js poses the body as before and hangs each piece on its bone, the way the
// painted weapons ride the hands: the piece's anchor (a joint) on the joint, its bone along the limb.
// KIT_DATA (js/render/kitdata.js) lists every sheet: where each piece and its anchor are, the set's
// colours for the parts that stay drawn, and which limbs it leaves bare.

const KIT_Q = 6;       // sheet pixels per body unit (a hero is 62 units tall)
const KIT_R = 62 * 0.101; // the head's radius in body units: helmets scale with the race's head
const KIT_WIDE = 0.85;   // how far a broad race's pieces follow its build
const KIT_SLOTS = ['head', 'chest', 'legs', 'hands', 'feet'];
const KIT_TYPES = { cloth: 1, leather: 1, mail: 1, plate: 1 };

const HeroKit = {
  sheets: {}, // id -> { img, far, p, c, b, hair } once loaded; null while loading or missing
  // The sheet for a kit id, or null until its image is there (the drawn armour shows meanwhile).
  get(id) {
    if (!id) return null;
    const s = this.sheets[id];
    if (s !== undefined) return s;
    this.sheets[id] = null;
    const d = typeof KIT_DATA !== 'undefined' ? KIT_DATA[id] : null;
    if (!d || typeof Image === 'undefined') return null;
    const im = new Image();
    im.onload = () => {
      this.sheets[id] = { img: im, far: kitShade(im), p: d.p, c: d.c, b: d.b || null, hair: !!d.hair, w: d.w || null, arm: d.arm || null };
      if (typeof _heroCache !== 'undefined') _heroCache.clear(); // standing frames drawn before it came
      if (typeof clearPoseCache === 'function') clearPoseCache(); // and kept blow frames
      if (typeof UI !== 'undefined' && UI.dirty) UI.dirty();
      kitRedrawBusts();
    };
    if (typeof artSrc === 'function') artSrc(im, 'assets/kits/' + id + '.webp'); else im.src = 'assets/kits/' + id + '.webp';
    return null;
  },
  loadAll() { if (typeof KIT_DATA !== 'undefined') for (const id in KIT_DATA) this.get(id); },
  allReady() { return typeof KIT_DATA === 'undefined' || Object.keys(KIT_DATA).every((id) => this.sheets[id]); },
};

// Portraits drawn once (the title screen's hero list, the menu card) before a sheet came are drawn again.
let _kitBustT = 0;
function kitRedrawBusts() {
  if (_kitBustT || typeof document === 'undefined' || typeof UI === 'undefined' || !UI.drawBust) return;
  _kitBustT = setTimeout(() => { // once for a burst of sheets
    _kitBustT = 0;
    for (const cv of document.querySelectorAll('canvas.cr-bust, canvas.gm-bust')) if (cv._bust) UI.drawBust(cv, cv._bust[0], cv._bust[1]);
  }, 30);
}

// The far arm and leg are in the body's shade: a darker copy of the sheet, made once.
function kitShade(im) {
  if (typeof document === 'undefined') return im;
  try {
    const cv = document.createElement('canvas'); cv.width = im.naturalWidth; cv.height = im.naturalHeight;
    const c = cv.getContext('2d');
    c.drawImage(im, 0, 0);
    c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(18,10,30,0.36)'; c.fillRect(0, 0, cv.width, cv.height);
    return cv;
  } catch (e) { return im; }
}

// Which sheets an armour type has at each look tier, e.g. KIT_LOOKS.plate4 = ['plate4', 'plate4b'].
const KIT_LOOKS = {};
if (typeof KIT_DATA !== 'undefined') for (const id of Object.keys(KIT_DATA).sort()) { const m = /^([a-z]+\d)[a-z]?$/.exec(id); if (m) (KIT_LOOKS[m[1]] || (KIT_LOOKS[m[1]] = [])).push(id); }
// Besides that line, every armour type comes in the two painted styles its icons have (js/data/items.js:
// <slot>_<type>5 and <slot>_<type>7): starweave and plumeweave cloth, wildhide and raptorhide leather,
// stormscale and hornback mail, embersteel and sunstone plate. Their sets are painted for look tiers 3
// and 4 (e.g. plate4ember); a piece in one of those styles wears its style's set where there is one.
const KIT_STYLE = { cloth: ['star', 'plume'], leather: ['wild', 'raptor'], mail: ['storm', 'horn'], plate: ['ember', 'sun'] };

// More outfits for every armour type and look tier, so that gear of one tier is spread over three or more
// looks (with the styles above): a piece made since they came (it.kv, set by genEquip) is given one of all
// the tier's outfits by its own number (lookSeed: its name, tint and level); a piece made before keeps the
// outfit it always had (KIT_LOOKS alone, by its name).
const KIT_MORE = {
  cloth1: ['cloth1moss', 'cloth1russet'], cloth2: ['cloth2ash'], cloth3: ['cloth3tide'], cloth4: ['cloth4grove'], cloth5: ['cloth5frost'],
  leather1: ['leather1hide', 'leather1tan'], leather2: ['leather2stud'], leather3: ['leather3slate'], leather4: ['leather4shade'], leather5: ['leather5verdant'],
  mail1: ['mail1ring', 'mail1bronze'], mail2: ['mail2tabard'], mail3: ['mail3raven'], mail4: ['mail4gild'], mail5: ['mail5sun'],
  plate1: ['plate1iron', 'plate1scrap'], plate2: ['plate2blue'], plate3: ['plate3warden'], plate5: ['plate5molten'],
};
const KIT_POOL = {};
const KIT_PIECE = { head: 'helm', chest: 'torso', legs: 'thigh', hands: 'fore', feet: 'foot' }; // the piece every sheet has for a slot
for (const k in KIT_LOOKS) KIT_POOL[k] = KIT_LOOKS[k].concat((KIT_MORE[k] || []).filter((id) => KIT_DATA[id]));

// The painted set an armour piece belongs to: by its armour type and how fine it may look
// (lookTier in js/data/items.js), the same one every time for the same item. it.kit names one outright
// (a look kept in the wardrobe remembers the outfit it was found in). lead: the outfit the chest is worn
// as (heroKitLook); a piece of the new outfits (kv) of the chest's armour type and look tier wears that
// outfit too, its painted style or not, so the hero is dressed in one matched set and a new chest brings a
// new outfit. A piece made before the new outfits keeps the one it always had.
function kitIdFor(it, lead) {
  if (!it || !KIT_TYPES[it.sub] || !KIT_SLOTS.includes(it.slot)) return null;
  if (it.kit && KIT_DATA[it.kit] && it.kit.startsWith(it.sub)) return it.kit;
  const tier = it.lt || (typeof lookTier === 'function' ? lookTier(it) : 1);
  if (it.kv && lead && KIT_DATA[lead] && lead.startsWith(it.sub + tier) && /^[a-z]*$/.test(lead.slice(it.sub.length + 1)) && KIT_DATA[lead].p[KIT_PIECE[it.slot]]) return lead;
  const st = /^[a-z]+_([a-z]+)([57])$/.exec(it.look || '');
  if (st && st[1] === it.sub) { const id = it.sub + tier + KIT_STYLE[it.sub][st[2] === '5' ? 0 : 1]; if (KIT_DATA[id]) return id; }
  const pool = (it.kv ? KIT_POOL : KIT_LOOKS)[it.sub + tier];
  if (!pool) return null;
  if (pool.length < 2) return pool[0];
  return pool[(it.kv && typeof lookSeed === 'function' ? lookSeed(it) : nameHash(it.name || it.uid || '')) % pool.length];
}

// Called by lookForPlayer: names the worn pieces' sheets (L.kit) and takes the colours of the parts
// that stay drawn (what shows between the pieces, an open hand, the view from behind on a rope) from
// the paintings: g.<slot> the material, L.kt.<slot> its trim.
function heroKitLook(L, e, g) {
  let kit = null, kt = null;
  const lead = kitIdFor(e.chest) || kitIdFor(e.legs); // the chest leads the outfit (the legs, with no chest)
  for (const slot of KIT_SLOTS) {
    const id = kitIdFor(e[slot], lead);
    if (!id) continue;
    (kit || (kit = {}))[slot] = id;
    const d = KIT_DATA[id], c = d.c, k = slot === 'head' ? c.helm : slot === 'chest' ? c.torso : slot === 'legs' ? c.thigh : slot === 'hands' ? c.fore : c.shin;
    if (!k) continue;
    (kt || (kt = {}))[slot] = k[1];
    if (slot !== 'head') { g[slot] = k[0]; continue; }
    if (d.hair === 1) L.helm = L.hood = L.cap = null;            // a circlet or band: the whole head of hair shows
    else if (d.hair === 2) { L.helm = L.hood = null; L.cap = k[0]; } // a cap or an open helmet: the hair shows below it
    else if (L.helm) L.helm = k[0]; else if (L.hood) L.hood = k[0]; else if (L.cap) L.cap = k[0];
  }
  if (kit) { L.kit = kit; L.kt = kt; }
}

// A piece's sheet once it is loaded, else null.
function heroKit(id) { return id ? HeroKit.get(id) : null; }

// One piece: its anchor on (x, y), its bone turned by rot from straight down, s body units per sheet pixel.
// A broad race wears a bigger size of the same piece (w, never stretched): it grows from its anchor,
// or with keep 1 from its far end (a greave stays on the ankle, a boot's sole on the ground), or with
// keep 2 from its middle (a gauntlet stays on the fist).
function kitDraw(ctx, k, name, x, y, rot, s, far, w, keep) {
  const p = k.p[name];
  if (!p) return false;
  let oy = p[5];
  if (w && w !== 1) { s *= w; if (keep) oy += (1 - 1 / w) * (keep === 2 ? p[3] / 2 - p[5] : p[3] - p[5]); }
  ctx.save();
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  ctx.scale(s, s);
  ctx.drawImage(far ? k.far : k.img, p[0], p[1], p[2], p[3], -p[4], -oy, p[2], p[3]);
  ctx.restore();
  return true;
}

// Fitting a piece to the body (KIT_DATA's w: how thick each piece is painted). Painters add thickness to
// the mannequin they paint over, some a great deal, and a hero in such a set looks bulky. A piece painted
// thicker than the body has room for is worn a size smaller (scaled whole about its joint, never
// squeezed): a cuirass to the drawn trunk and a little more (KIT_THICK body units) in front of the
// shoulder line and behind it, the pauldron and the limb pieces to KIT_ROOM (body units at a man's
// build; a woman's limbs are slighter). room2: the room behind, for the cuirass.
const KIT_THICK = 0.7;
const KIT_ROOM = { pauldron: 9.2, uarm: 6.4, fore: 5.9, thigh: 8.4, shin: 6.9 };
function kitFit(k, name, room, room2) {
  const w = k && k.w && k.w[name];
  if (!w) return 1;
  if (typeof w === 'number') return w > room ? room / w : 1;
  return Math.min(1, room / w[0], room2 / w[1]);
}

// How much bigger a size the broad races wear (dwarf, orc, minotaur), 1 for the rest: limbs, and the trunk.
function kitWide(W) { return W > 1.05 ? 1 + (W - 1) * KIT_WIDE : 1; }
// The size of a broad race's cuirass and robe skirt: as much bigger as its trunk is deeper than a man's in the
// same armour (tb: trunkBuild in js/render/hero.js), at most KIT_LONG. A piece grows whole, in length as well,
// and the trunk is no longer than a man's: a bigger size would hang the hem over the knees and the collar
// over the chin, a barrel of a chest. kitFit then wears it smaller still if it is painted too thick.
const KIT_LONG = 1.05;
function kitTrunkSize(tb, heavy) { return Math.min(KIT_LONG, kitWide(tb / (heavy ? 0.92 : 1))); }
