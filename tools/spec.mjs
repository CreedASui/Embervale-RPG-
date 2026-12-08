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
