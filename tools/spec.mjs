// How each talent tree is played, shared by the bots (tools/autoplay.mjs plays the whole road,
// tools/fightsim.mjs the duels, packs and the Rift), so both arm and fight a tree the same way.
// style: 'caster' holds back and casts, 'melee' closes in and keeps swinging, 'bear' fights in
// Elderbark Form. hands: what the tree arms itself with ('2h' a two-hander, 'dual' two weapons,
// 'shield' a one-hander and a shield). A tree without an entry fights as its class does.
export const SPEC = {
  warrior: [{ hands: '2h' }, { hands: 'dual' }, { hands: 'shield' }],
  paladin: [{ hands: 'shield' }, { hands: 'shield' }, { hands: '2h' }],
  shaman: [{ style: 'caster' }, { style: 'melee', hands: '2h' }, { style: 'caster', hands: 'shield' }],
  druid: [{ style: 'caster' }, { style: 'bear' }, { style: 'caster' }],
};

// The tree a run plays: TALENTS=none (-1), main (the class's main tree), or 0/1/2.
export function treeOf(G, cls, tal) { return tal === 'none' ? -1 : tal === 'main' ? G.TALENT_MAIN[cls] : +tal; }
export function specOf(cls, tree) { return (SPEC[cls] || [])[tree] || {}; }

// Abilities that strike around the hero: a bot uses them only with a foe at hand.
export const NEAR = ['p_consec', 'w_slam', 'm_burst', 'r_whirl', 'd_tempest', 'pr_terrify', 'm_ring', 'w_cyclone', 'pr_nova', 'p_dawnwall'];
// Crowd control that holds a pack where it stands (Ice Ring freezes it, Sanctuary Bell stuns it): a
// bot casts it before anything else once two or more foes are at hand, and a caster then steps back
// out of their reach to cast. A lone foe is fought as before.
export const HOLD = ['m_ring', 'pr_terrify'];
export const HOLD_R = 125; // the reach of both
// The abilities in the order a bot tries them, with the pack holds first when the hero is crowded.
export function holdFirst(G, p, abil) {
  if (G.enemiesNear(p, p.x, HOLD_R).length < 2) return abil;
  return abil.filter((a) => HOLD.includes(a.id)).concat(abil.filter((a) => !HOLD.includes(a.id)));
}
