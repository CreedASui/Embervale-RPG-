'use strict';
// Daily bounties. Every town has a Bounty Warden with up to four hunts from its own
// zone, at levels that zone is meant for, and posts two of them at a time: the pair
// changes at midnight and at noon (bountyOffer). A character may finish two bounties
// a day, anywhere; each pays twice the experience of a normal quest (at level 30, Legend
// experience). Their markers are blue. Status per character: ch.daily = { until (ms), done: [ids] }.

const DAILY_PER_DAY = 2;
// The "day" of everything daily is half a day long: it turns over at midnight and at noon, local time.
function todayKey() { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}${d.getHours() < 12 ? 'a' : 'p'}`; }
// Each hero has timers of its own: the twelve hours start when that hero hands in its first
// bounty (or first clears the Heroic Citadel), not at a clock time shared by all.
const DAILY_HOURS = 12;
function dailyUntil(ch) { const d = ch && ch.daily; return d && d.until > Date.now() ? d.until : 0; }
function dailyDone(p) { return dailyUntil(p.ch) ? p.ch.daily.done : []; }
function dailyMark(ch, qid) {
  if (!dailyUntil(ch)) ch.daily = { until: Date.now() + DAILY_HOURS * 3600e3, done: [] };
  ch.daily.done.push(qid);
}
// "5h 12m" until a timestamp
function timeLeft(until) { const m = Math.max(1, Math.ceil((until - Date.now()) / 60000)); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`; }

const plural = (n) => (/olf$/.test(n) ? n.replace(/olf$/, 'olves') : /y$/.test(n) && !/[aeiou]y$/.test(n) ? n.slice(0, -1) + 'ies' : /(s|x|ch)$/.test(n) ? n + 'es' : n + 's');
(function makeBounties() {
  const WARDEN = [['bv1', 'Bounty Warden Hale', 'human'], ['sf1', 'Bounty Warden Grukk', 'orc'], ['gw3', 'Bounty Warden Fenna', 'elf'], ['sm2', 'Bounty Warden Brask', 'dwarf'],
    ['df2', 'Bounty Warden Mire', 'troll'], ['cp2', 'Bounty Warden Kolt', 'dwarf'], ['tb1', 'Bounty Warden Tamsin', 'human'], ['fs2', 'Bounty Warden Sig', 'human'], ['sr1', 'Bounty Warden Lark', 'human']];
  WARDEN.push(['af2', 'Bounty Warden Rowan', 'human']);
  WARDEN.push(['ss1', 'Bounty Warden Sabeen', 'human']);   // Starscar Dunes
  for (const [hub, name, race] of WARDEN) {
    const sc = SCREENS[hub], zone = ZONES[sc.zone], id = 'warden_' + hub;
    NPCS[id] = { id, name, title: 'Daily Bounties', screen: hub, x: (sc.w || VW) - 120, bounty: 1,
      look: { race, skin: race === 'orc' ? '#6a8a48' : race === 'troll' ? '#5f8a6a' : '#e0b090', hair: '#4a3a2a', hat: '#3a5a8a', gear: { chest: '#3a5a8a', legs: '#4a3a2a', feet: '#3a2a20', weapon: { sub: 'bow', color: '#8a6a40' } } },
      greet: `New hunts go up on my board at midnight and at noon. The ${zone.name} needs thinning, and I pay well in experience. Two per twelve hours, mind, counted from the first you bring me.` };
    sc.npcs.push(id);
    // the zone's creatures within its level range, the most common first
    const seen = {};
    for (const sid in SCREENS) {
      const s = SCREENS[sid];
      if (s.zone !== sc.zone || s.cave) continue;
      for (const [mob, xs, [a, b]] of s.spawns || []) {
        const M = MOBS[mob];
        if (!M || M.rank === 'boss' || M.rank === 'elite' || b < zone.lvl[0] - 1 || a > zone.lvl[1] + 1) continue;
        seen[mob] = (seen[mob] || 0) + xs.length;
      }
    }
    // (the ids stay daily_<hub>_<i>, most common first, so a bounty taken before there were four still works)
    const mobs = Object.keys(seen).sort((x, y) => seen[y] - seen[x]).slice(0, 4);
    mobs.forEach((mob, i) => {
      const lvl = Math.round((zone.lvl[0] + zone.lvl[1]) / 2), n = seen[mob] >= 5 ? 8 : 6; // a rarer creature, fewer of them
      QUESTS[`daily_${hub}_${i}`] = { id: `daily_${hub}_${i}`, name: `Bounty: ${plural(MOBS[mob].name)}`, giver: id, hub, lvl, daily: 1, xpf: 0.45,
        obj: [{ t: 'kill', m: mob, n }], reward: { money: Math.round(15 + lvl * lvl * 3) },
        text: `The ${plural(MOBS[mob].name).toLowerCase()} have grown too many in ${zone.name}. Bring down ${n === 8 ? 'eight' : 'six'} of them before the day is out.`,
        done: 'Good, clean work. Come back when your twelve hours are up: there is always more.' };
    });
  }
})();

// The hunts a town's warden posts this half-day: DAILY_PER_DAY of its bounties, the same for every
// hero, drawn anew at midnight and at noon. Kept per town until the board turns over, since the quest
// markers ask for every warden on screen every frame: a hit reads one number (no Date, no string).
const _bountyOffer = {};
let _bountyUntil = 0;
function bountyOffer(hub) {
  const now = Date.now();
  if (now >= _bountyUntil) {
    for (const k in _bountyOffer) delete _bountyOffer[k];
    const d = new Date(now);
    d.setHours(d.getHours() < 12 ? 12 : 24, 0, 0, 0);
    _bountyUntil = d.getTime();
  }
  const c = _bountyOffer[hub];
  if (c) return c;
  const all = Object.values(QUESTS).filter((q) => q.daily && q.hub === hub).map((q) => q.id).sort();
  return (_bountyOffer[hub] = makeRng('bounty-' + hub + '-' + todayKey()).shuffle(all).slice(0, DAILY_PER_DAY));
}
