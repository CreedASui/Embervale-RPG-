// Every class can build, activate, switch and dismantle a link. Refunds must
// never destroy the rest of a build or remove an essential prerequisite.
import assert from 'node:assert/strict';
import { loadGame } from '../tools/load.mjs';
const G = loadGame();
G.Game = { t:100 };
G.inCombat = p => !!p.fighting;
for (const cls of G.CLASS_ORDER) {
  const links = G.SKILL_NODES[cls].filter(t => t.kind === 'link');
  assert.equal(links.length,3);
  for (const link of links) {
    const p = { cls, level:30, kind:'player', talents:{}, ranks:{}, equip:{}, auras:[], cds:{}, slots:[null,null,null,null] };
    G.applyTalents(p);
    assert.match(G.talentBlock(p,link.id),/Learn/);
    for (const skill of G.CLASSES[cls].abilities.filter(a => !a.talent && a.lvl > 1)) {
      assert.equal(G.learnTalent(p,'sk_'+skill.id),null);
    }
    for (const t of G.SKILL_NODES[cls].filter(t => t.kind === 'passive' && t.tier === 0)) {
      if (G.tierSpent(p,2) >= 15) break;
      while (!G.talentBlock(p,t.id)) G.learnTalent(p,t.id);
    }
    if (cls === "druid") assert.equal(G.learnTalent(p,"sk_d_grove"),null);
    assert.equal(G.learnTalent(p,link.id),null);
    const [source,target] = link.abs;
    assert.ok(G.ABIL[target].cd > 0);
    p.cds[target] = 10;
    G.triggerSkillLink(p,source);
    assert.equal(p.cds[target],10-link.fx[link.id]);
    p.cds[target] = 0.2;
    G.triggerSkillLink(p,source);
    assert.equal(p.cds[target],0);
    const prior = JSON.stringify(p.talents);
    assert.ok(G.refundTalent(p,'sk_'+target));
    assert.equal(JSON.stringify(p.talents),prior);
    const other = links.find(t => t !== link);
    assert.ok(G.talentBlock(p,other.id));
    assert.equal(G.switchPick(p,other.id),null);
    assert.ok(!G.talentRank(p,link.id));
    p.fighting = true;
    assert.ok(G.refundTalent(p,other.id));
    p.fighting = false;
    assert.equal(G.refundTalent(p,other.id),null);
    assert.ok(G.talentsValid(p));
    assert.equal(G.talentRank(p,other.id),0);
  }
}
console.log('27 skill links and refund guards passed');
