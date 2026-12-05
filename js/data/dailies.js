'use strict';
// Daily bounties. Every town has a Bounty Warden with two hunts from its own
// zone, at levels that zone is meant for. A character may finish two bounties
// a day (local time), anywhere; each pays twice the experience of a normal
// quest. Their markers are blue. Status per character: ch.daily = { date, done: [ids] }.

const DAILY_PER_DAY = 2;
// The "day" of everything daily is half a day long: it turns over at midnight and at noon, local time.
function todayKey() { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}${d.getHours() < 12 ? 'a' : 'p'}`; }
function dailyDone(p) {
  const d = p.ch && p.ch.daily;
  return d && d.date === todayKey() ? d.done : [];
}

const plural = (n) => (/olf$/.test(n) ? n.replace(/olf$/, 'olves') : /y$/.test(n) && !/[aeiou]y$/.test(n) ? n.slice(0, -1) + 'ies' : /(s|x|ch)$/.test(n) ? n + 'es' : n + 's');
(function makeBounties() {
  const WARDEN = [['bv1', 'Bounty Warden Hale', 'human'], ['sf1', 'Bounty Warden Grukk', 'orc'], ['gw3', 'Bounty Warden Fenna', 'elf'], ['sm2', 'Bounty Warden Brask', 'dwarf'],
    ['df2', 'Bounty Warden Mire', 'troll'], ['cp2', 'Bounty Warden Kolt', 'dwarf'], ['tb1', 'Bounty Warden Tamsin', 'human'], ['fs2', 'Bounty Warden Sig', 'human'], ['sr1', 'Bounty Warden Lark', 'human']];
  for (const [hub, name, race] of WARDEN) {
    const sc = SCREENS[hub], zone = ZONES[sc.zone], id = 'warden_' + hub;
    NPCS[id] = { id, name, title: 'Daily Bounties', screen: hub, x: (sc.w || VW) - 120, bounty: 1,
      look: { race, skin: race === 'orc' ? '#6a8a48' : race === 'troll' ? '#5f8a6a' : '#e0b090', hair: '#4a3a2a', hat: '#3a5a8a', gear: { chest: '#3a5a8a', legs: '#4a3a2a', feet: '#3a2a20', weapon: { sub: 'bow', color: '#8a6a40' } } },
      greet: `Bounties, fresh at dawn and again at noon. The ${zone.name} needs thinning, and I pay well in experience. Two at a time, mind: the rest waits for the next posting.` };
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
    const mobs = Object.keys(seen).sort((x, y) => seen[y] - seen[x]).slice(0, 2);
    mobs.forEach((mob, i) => {
      const lvl = Math.round((zone.lvl[0] + zone.lvl[1]) / 2);
      QUESTS[`daily_${hub}_${i}`] = { id: `daily_${hub}_${i}`, name: `Bounty: ${plural(MOBS[mob].name)}`, giver: id, lvl, daily: 1, xpf: 0.45,
        obj: [{ t: 'kill', m: mob, n: 8 }], reward: { money: Math.round(15 + lvl * lvl * 3) },
        text: `The ${plural(MOBS[mob].name).toLowerCase()} have grown too many in ${zone.name}. Bring down eight of them before the day is out.`,
        done: 'Good, clean work. Come back after the next posting, at noon or at midnight: there is always more.' };
    });
  }
})();
