'use strict';
// The deep talent rows. Every tree grows two more rows:
//   row 4 (14 points in the tree): a 1-point talent that teaches a new spell,
//          and a 2-rank talent that deepens what the tree is about;
//   row 5 (16 points): a mastery that changes how that new spell plays.
// A full tree is 18 points (one talent of the row 2 pair); at level 30 (29 points)
// that leaves 11 for a second tree. Two half trees (13 + 1 points each) could reach
// two capstones, so a hero holds only one (talentBlock in js/core/talents.js).
//
// Talent spells (ab.talent) have a single rank, are not sold by trainers, and
// scale with the caster's level. Masteries are checked inside the spell with
// tal(c, key) or in the talent hooks of js/core/talents.js; each changes what its
// spell does, not only its numbers. The 2-rank talents use the usual p.T keys.

// Plague Swarm's locusts on one creature; Locust Queen sets them on new hosts (swarmLeap).
function makeSwarmAura(c) {
  return { id: 'swarm', name: 'Plague Swarm', ab: 'wl_swarm', dur: 9, tick: 3, debuff: 1, school: 'shadow', perTick: (18 + 6 * rl(c) + c.st.sp * 0.6) / 3, icon: ['eye', '#80c040', '#102000'] };
}

const DEEP = {
  warrior: [
    { tree: 'arms', spell: {
      id: 'w_arc', name: 'Sundering Arc', icon: ['sword', '#e09040', '#301808'], cost: 20, cd: 8, range: 'melee', school: 'physical',
      desc: (c) => `Sweep your weapon in a wide arc: weapon damage plus ${R(10 + 3 * rl(c))} to every enemy in front of you, and they take ${tal(c, 'w_arcm') ? 20 : 10}% more physical damage for 8 sec.`,
      run: (c) => {
        const hit = foesAhead(c, 155);
        for (const e of hit) { meleeStrike(c, e, { bonus: 10 + 3 * rl(c), noRage: true }); addAura(e, { id: 'sunder', name: 'Sundered', dur: 8, debuff: 1, mods: { taken: tal(c, 'w_arcm') ? 1.2 : 1.1 }, icon: ['sword', '#e09040', '#301808'] }, c); }
        if (tal(c, 'w_arcm') && hit.length) c.res = Math.min(c.st.maxRes, c.res + 5 * hit.length);
        shake(3); return true;
      } },
      passive: { id: 'w_keen', name: 'Keen Arc', max: 2, icon: ['sword', '#f0b060', '#402010'], fx: { crit: 0.03, dmg_w_arc: 0.1 }, desc: (r) => `+${3 * r}% critical strike chance and Sundering Arc deals ${10 * r}% more damage.` },
      mastery: { id: 'w_arcm', name: 'Sunder Mastery', icon: ['sword', '#ffd080', '#402010'], fx: { w_arcm: 1, cd_w_arc: 2 }, desc: () => 'Sundering Arc leaves enemies taking 20% more physical damage, refunds 5 Rage per enemy hit and its cooldown is 2 sec shorter.' } },
    { tree: 'fury', spell: {
      id: 'w_cyclone', name: 'Raging Cyclone', icon: ['swirl', '#e04020', '#300800'], cost: 25, cd: 10, range: 0, school: 'physical',
      desc: (c) => `Spin into a cyclone of steel: 3 strikes over 1.2 sec, each dealing ${R(6 + 2.4 * rl(c) + c.st.ap * 0.08)} to every enemy around you.${tal(c, 'w_cyclm') ? ' Each enemy struck heals you for 1.5% of your maximum health.' : ''}`,
      run: (c) => {
        for (let i = 0; i < 3; i++) setTimeout0(i * 0.4, () => {
          if (!canAct(c)) return;
          for (const e of enemiesNear(c, c.x, 110)) { spellDamage(c, e, 6 + 2.4 * rl(c) + c.st.ap * 0.08, 'physical', { canCrit: true, melee: true }); if (tal(c, 'w_cyclm')) healUnit(c, c, c.st.maxHp * 0.015, { hot: true }); }
        });
        return true;
      } },
      passive: { id: 'w_redmist', name: 'Red Mist', max: 2, icon: ['blood', '#ff4030', '#400800'], fx: { haste: 0.04, rage: 0.05 }, desc: (r) => `+${4 * r}% attack speed and ${5 * r}% more Rage.` },
      mastery: { id: 'w_cyclm', name: 'Endless Cyclone', icon: ['swirl', '#ff7040', '#400800'], fx: { w_cyclm: 1, cost_w_cyclone: 0.4 }, desc: () => 'Raging Cyclone costs 40% less Rage and every enemy it strikes heals you for 1.5% of your maximum health.' } },
    { tree: 'prot', spell: {
      id: 'w_bastion', name: 'Bastion Slam', icon: ['shield', '#7090d0', '#101830'], cost: 15, cd: 15, range: 'melee', school: 'physical',
      desc: (c) => `Smash the target with your shield for weapon damage plus ${R(8 + 2.5 * rl(c))}, stunning it for 2 sec, and raise a barrier that absorbs ${R(c.st.maxHp * (tal(c, 'w_bastm') ? 0.22 : 0.15))} damage for 6 sec.`,
      run: (c, t) => {
        meleeStrike(c, t, { bonus: 8 + 2.5 * rl(c), noRage: true });
        addAura(t, { id: 'stun', name: 'Bastion Slam', dur: 2, flags: { stun: 1 }, debuff: 1, icon: ['shield', '#7090d0', '#101830'] }, c);
        addAura(c, { id: 'bastion', name: 'Bastion', dur: 6, absorb: c.st.maxHp * (tal(c, 'w_bastm') ? 0.22 : 0.15), icon: ['shield', '#7090d0', '#101830'] }, c);
        shake(4); return true;
      } },
      passive: { id: 'w_stoneguard', name: 'Stoneguard', max: 2, icon: ['shield', '#a0a8c0', '#202030'], fx: { armor: 0.04, taken: 0.02, cd_w_iron: 15 }, desc: (r) => `+${4 * r}% armor, you take ${2 * r}% less damage and Unbroken cooldown is reduced by ${15 * r} sec.` },
      mastery: { id: 'w_bastm', name: 'Living Bastion', icon: ['shield', '#c0d0ff', '#202040'], fx: { w_bastm: 1, cd_w_bastion: 4 }, desc: () => 'Bastion Slam\'s barrier absorbs 22% of your maximum health and its cooldown is 4 sec shorter.' } },
  ],

  paladin: [
    { tree: 'holy', spell: {
      id: 'p_sunburst', name: 'Sunburst Grace', icon: ['sun', '#ffd060', '#604010'], cost: mc(25, 5), cd: 12, range: 0, target: 'self', school: 'holy',
      desc: (c) => `A burst of morning light heals you for ${R(20 + 7 * rl(c) + c.st.sp * 0.8)} and ${R(12 + 3 * rl(c))} more over 6 sec.${tal(c, 'p_sunm') ? ` It also burns enemies around you for ${R(8 + 3 * rl(c) + c.st.sp * 0.3)} Holy damage.` : ''}`,
      run: (c) => {
        healUnit(c, c, 20 + 7 * rl(c) + c.st.sp * 0.8);
        addAura(c, { id: 'sunburst', name: 'Sunburst Grace', dur: 6, tick: 2, perTickHeal: (12 + 3 * rl(c)) / 3, icon: ['sun', '#ffd060', '#604010'] }, c);
        if (tal(c, 'p_sunm')) for (const e of enemiesNear(c, c.x, 120)) spellDamage(c, e, 8 + 3 * rl(c) + c.st.sp * 0.3, 'holy', { canCrit: true });
        return true;
      } },
      passive: { id: 'p_chorus', name: 'Morning Chorus', max: 2, icon: ['cross', '#ffe890', '#605020'], fx: { heal: 0.06, int: 0.03 }, desc: (r) => `Heals ${6 * r}% stronger and +${3 * r}% Intellect.` },
      mastery: { id: 'p_sunm', name: 'High Sun', icon: ['sun', '#fff0a0', '#806020'], fx: { p_sunm: 1, cd_p_sunburst: 3 }, desc: () => 'Sunburst Grace also burns nearby enemies for Holy damage and its cooldown is 3 sec shorter.' } },
    { tree: 'protp', spell: {
      id: 'p_dawnwall', name: 'Dawnwall', icon: ['shield', '#ffe080', '#605010'], cost: mc(20, 4), cd: 30, range: 0, school: 'holy', offGcd: true,
      desc: (c) => `Raise a dome of dawn where you stand for 6 sec: while inside you take ${tal(c, 'p_wallm') ? 40 : 25}% less damage, and enemies in it take ${R(5 + 2 * rl(c) + c.st.sp * 0.2)} Holy damage every second.`,
      run: (c) => {
        const x = c.x, red = tal(c, 'p_wallm') ? 0.6 : 0.75;
        addGroundEffect(c, x, { r: 110, dur: 6, tick: 1, color: '#ffe080', fn: (e) => spellDamage(c, e, 5 + 2 * rl(c) + c.st.sp * 0.2, 'holy'),
          onSelf: (u) => addAura(u, { id: 'dawnwall', name: 'Dawnwall', dur: 1.1, mods: { taken: red }, icon: ['shield', '#ffe080', '#605010'] }, c) });
        addAura(c, { id: 'dawnwall', name: 'Dawnwall', dur: 1.1, mods: { taken: red }, icon: ['shield', '#ffe080', '#605010'] }, c);
        return true;
      } },
      passive: { id: 'p_bulwark', name: 'Sunlit Bulwark', max: 2, icon: ['shield', '#fff0b0', '#605020'], fx: { armor: 0.05, hp: 0.03 }, desc: (r) => `+${5 * r}% armor and +${3 * r}% maximum health.` },
      mastery: { id: 'p_wallm', name: 'Unbroken Dawn', icon: ['shield', '#fff8d0', '#806020'], fx: { p_wallm: 1, cd_p_dawnwall: 8 }, desc: () => 'Inside Dawnwall you take 40% less damage, and its cooldown is 8 sec shorter.' } },
    { tree: 'ret', spell: {
      id: 'p_noon', name: 'Judgment of Noon', icon: ['sun', '#ffb020', '#602000'], cost: mc(22, 5), cd: 10, range: 320, school: 'holy',
      desc: (c) => `Call a pillar of noon sun down on the target: ${R(22 + 8 * rl(c) + c.st.sp * 0.7)} Holy damage and a 1 sec stun.${tal(c, 'p_noonm') ? ' Enemies near it are dragged to its side and stunned too.' : ''}`,
      run: (c, t) => {
        const judged = { id: 'stun', name: 'Judged', dur: 1, flags: { stun: 1 }, debuff: 1, icon: ['sun', '#ffb020', '#602000'] };
        spellDamage(c, t, 22 + 8 * rl(c) + c.st.sp * 0.7, 'holy', { canCrit: true });
        addAura(t, judged, c);
        // Midday Verdict: the light drags the enemies near the target to its side (bosses stand fast)
        if (tal(c, 'p_noonm')) {
          spawnFx('ring', t.x, t.y - 20, { color: SCHOOL_COLOR.holy, r: 160 });
          for (const e of enemiesNear(c, t.x, 160, 0, t)) {
            if (e === t || e.rank === 'boss') continue;
            const x0 = e.x;
            shoveX(e, t.x + (e.x < t.x ? -20 : 20) - e.x);
            if (Math.abs(e.x - x0) > 4) spawnFx('dash', x0, e.y, { tx: e.x });
            addAura(e, judged, c);
          }
        }
        shake(5); return true;
      } },
      passive: { id: 'p_zenith', name: 'Zenith Strikes', max: 2, icon: ['holy', '#ffc040', '#603010'], fx: { crit: 0.02, dmg_holy: 0.05, cd_p_zeal: 15 }, desc: (r) => `+${2 * r}% critical strike chance, Holy damage +${5 * r}% and High Noon cooldown is reduced by ${15 * r} sec.` },
      mastery: { id: 'p_noonm', name: 'Midday Verdict', icon: ['sun', '#ffe060', '#803010'], fx: { p_noonm: 1 }, desc: () => 'Judgment of Noon drags every enemy near its target to the target\'s side and stuns them for 1 sec too. Bosses stand fast.' } },
  ],

  hunter: [
    { tree: 'beast', spell: {
      id: 'h_pack', name: 'Spirit Pack', icon: ['wolf', '#60d0c0', '#103030'], cost: mc(18, 4), cd: 12, range: 400, school: 'nature',
      desc: (c) => `Three spirit wolves lunge at the target, each biting for ${R(7 + 2.6 * rl(c) + c.st.rap * 0.12)} Nature damage.${tal(c, 'h_packm') ? ' Your wolf is frenzied for 8 sec: +30% damage.' : ''}`,
      run: (c, t) => {
        for (let i = 0; i < 3; i++) setTimeout0(i * 0.18, () => spellDamage(c, t, 7 + 2.6 * rl(c) + c.st.rap * 0.12, 'nature', { canCrit: true }));
        if (tal(c, 'h_packm') && c.pet && c.pet.alive) addAura(c.pet, { id: 'frenzy', name: 'Spirit Frenzy', dur: 8, mods: { dmg: 1.3 }, icon: ['wolf', '#60d0c0', '#103030'] }, c);
        return true;
      } },
      passive: { id: 'h_kinship', name: 'Kinship', max: 2, icon: ['paw', '#c0a070', '#302010'], fx: { petDmg: 0.3, petHp: 0.15 }, desc: (r) => `Your wolf deals ${30 * r}% more damage and has ${15 * r}% more health.` },
      mastery: { id: 'h_packm', name: 'Spirit Frenzy', icon: ['wolf', '#a0fff0', '#104040'], fx: { h_packm: 1, cd_h_pack: 3 }, desc: () => 'Spirit Pack also frenzies your wolf (+30% damage for 8 sec), and its cooldown is 3 sec shorter.' } },
    { tree: 'mark', spell: {
      id: 'h_gale', name: 'Piercing Gale', icon: ['arrow', '#80e0ff', '#103040'], cost: mc(16, 4), cd: 9, range: 460, school: 'physical',
      desc: (c) => `Loose an arrow wrapped in a gale that pierces every enemy in a line for ranged damage plus ${R(10 + 3.5 * rl(c))}.${tal(c, 'h_galem') ? ' The gale throws back every enemy it hits and carries you a long step away.' : ''}`,
      run: (c, t) => {
        const x0 = c.x, lane = footY(t), dir = c.facing, gale = tal(c, 'h_galem'); // the line runs from where the arrow was loosed
        fireProjectile(c, t, 'arrow', () => {
          for (const e of Game.units) if (e.alive && isHostile(c, e) && (e.x - x0) * dir >= 0 && Math.abs(e.x - x0) <= 460 && levelWith(e, lane)) {
            rangedStrike(c, e, { bonus: 10 + 3.5 * rl(c) });
            if (gale && e.alive && e.rank !== 'boss') shoveX(e, dir * 60); // Gale Mastery
          }
        });
        // Gale Mastery: the bow's recoil carries the hunter back, never off a ledge or a rope
        if (gale) { shoveX(c, -dir * 80); if (Math.abs(c.x - x0) > 4) spawnFx('dash', x0, c.y, { tx: c.x }); }
        return true;
      } },
      passive: { id: 'h_eagle', name: 'Skyward Gaze', max: 2, icon: ['eye', '#f0d070', '#403010'], fx: { crit: 0.03, agi: 0.03, cd_h_focus: 10 }, desc: (r) => `+${3 * r}% critical strike chance, +${3 * r}% Agility and Falconsight cooldown is reduced by ${10 * r} sec.` },
      mastery: { id: 'h_galem', name: 'Gale Mastery', icon: ['arrow', '#c0f8ff', '#104050'], fx: { h_galem: 1 }, desc: () => 'Piercing Gale throws every enemy it hits back a few steps and carries you a long step away from them: room to keep shooting. Bosses stand fast, and nobody is thrown off a ledge.' } },
    { tree: 'surv', spell: {
      id: 'h_trap', name: 'Blazing Snare', icon: ['burst', '#ff8030', '#401000'], cost: mc(15, 3), cd: 15, range: 380, school: 'fire',
      desc: (c) => `Throw a fire trap under the target: it roots enemies there for 2 sec and burns for ${R(5 + 2 * rl(c) + c.st.rap * 0.08)} Fire damage every second for ${tal(c, 'h_trapm') ? 8 : 5} sec.${tal(c, 'h_trapm') ? ' Every enemy that steps into the fire later is rooted too, once.' : ''}`,
      run: (c, t) => {
        const x = t.x, trap = tal(c, 'h_trapm');
        const snared = { id: 'root', name: 'Snared', dur: 2, debuff: 1, flags: { root: 1 }, icon: ['burst', '#ff8030', '#401000'] };
        const held = enemiesNear(c, x, 80, 0, t);
        // Wildfire Trap: the fire is a real trap: whoever walks into it while it burns is held once
        addGroundEffect(c, x, { at: t, r: 80, dur: trap ? 8 : 5, tick: 1, color: '#ff8030', fn: (e) => {
          spellDamage(c, e, 5 + 2 * rl(c) + c.st.rap * 0.08, 'fire');
          if (trap && e.alive && !held.includes(e)) { held.push(e); addAura(e, snared, c); }
        } });
        for (const e of held) addAura(e, snared, c);
        return true;
      } },
      passive: { id: 'h_tracker', name: 'Light Tread', max: 2, icon: ['boot', '#c0a060', '#302010'], fx: { speed: 0.04, dodge: 0.02 }, desc: (r) => `+${4 * r}% movement speed and +${2 * r}% dodge.` },
      mastery: { id: 'h_trapm', name: 'Wildfire Trap', icon: ['burst', '#ffb060', '#401000'], fx: { h_trapm: 1 }, desc: () => 'Blazing Snare burns 3 sec longer, and every enemy that steps into the fire while it burns is rooted for 2 sec, once: lay it in the path of a charge.' } },
  ],

  rogue: [
    { tree: 'assa', spell: {
      id: 'r_viper', name: "Viper's Kiss", icon: ['drop', '#40d040', '#103010'], cost: 35, cd: 0, range: 'melee', school: 'nature', finisher: true,
      desc: (c) => `Finisher. Strike with a venomed blade: ${R(5 + 2 * rl(c) + c.st.ap * 0.06)} Nature damage per combo point now, and the same again as poison over 8 sec.`,
      can: (c) => (c.cp < 1 ? 'No combo points' : null),
      run: (c, t) => {
        const cp = c.cp; c.cp = 0;
        const per = (5 + 2 * rl(c) + c.st.ap * 0.06) * cp;
        spellDamage(c, t, per, 'nature', { canCrit: true, melee: true });
        addAura(t, { id: 'viper', name: "Viper's Kiss", dur: 8, tick: 2, debuff: 1, school: 'nature', perTick: per * (tal(c, 'r_viperm') ? 1.5 : 1) / 4, icon: ['drop', '#40d040', '#103010'] }, c);
        if (tal(c, 'r_viperm') && Math.random() < 0.5) addCombo(c, 1);
        return true;
      } },
      passive: { id: 'r_toxins', name: 'Lethal Toxins', max: 2, icon: ['drop', '#80ff60', '#103010'], fx: { dmg_nature: 0.06, dot: 0.06 }, desc: (r) => `Nature damage and damage over time +${6 * r}%.` },
      mastery: { id: 'r_viperm', name: 'Serpent Coil', icon: ['drop', '#c0ff80', '#204010'], fx: { r_viperm: 1 }, desc: () => "Viper's Kiss poison deals 50% more, and it has a 50% chance to leave you a combo point." } },
    { tree: 'combat', spell: {
      id: 'r_cuts', name: 'Hundred Cuts', icon: ['dagger', '#e0e0f0', '#303040'], cost: 45, cd: 10, range: 'melee', school: 'physical',
      desc: (c) => `A blur of steel: 5 quick strikes for 45% weapon damage each. Awards 2 combo points${tal(c, 'r_cutsm') ? ', and 1 more for every strike that lands a critical hit' : ''}.`,
      run: (c, t) => {
        for (let i = 0; i < 5; i++) setTimeout0(i * 0.1, () => { if (canAct(c) && t.alive && inMelee(c,t)) meleeStrike(c, t, { mult: 0.45 }); }); // Thousand Cuts: talentAfterHit
        addCombo(c, 2); return true;
      } },
      passive: { id: 'r_flow', name: 'Blade Flow', max: 2, icon: ['swirl', '#d0d0e0', '#202030'], fx: { haste: 0.05, energy: 0.05 }, desc: (r) => `+${5 * r}% attack speed and ${5 * r}% faster Energy.` },
      mastery: { id: 'r_cutsm', name: 'Thousand Cuts', icon: ['dagger', '#ffffff', '#404050'], fx: { r_cutsm: 1 }, desc: () => 'Every Hundred Cuts strike that lands a critical hit awards an extra combo point.' } },
    { tree: 'sub', spell: {
      id: 'r_fang', name: 'Duskfang', icon: ['moon', '#9060e0', '#200840'], cost: 30, cd: 12, range: 300, school: 'shadow',
      desc: (c) => `Step through the shadows behind the target and bite: weapon damage plus ${R(10 + 3 * rl(c))}, always a critical strike. Awards 2 combo points.`,
      run: (c, t) => {
        const from = c.x;
        c.x = t.x; c.y = c.gy = footY(t); c.air = false; c.vy = 0; c.climb = null;
        shoveX(c, -t.facing * (reach(c,t)-6));
        c.facing = t.x > c.x ? 1 : -1;
        spawnFx('dash',from,c.y,{tx:c.x});
        const dmg = rand(c.st.wmin, c.st.wmax) + (c.st.ap / 14) * c.st.wspd + 10 + 3 * rl(c);
        dealDamage(c, t, dmg, 'physical', { melee: true, crit: true });
        addCombo(c, tal(c, 'r_fangm') ? 3 : 2);
        if (tal(c, 'r_fangm')) addAura(c, { id: 'stealth', name: 'Smoke Veil', dur: 2, flags: { stealth: 1 }, mods: { speed: 0.9 }, icon: ['moon', '#6050a0', '#100820'] }, c);
        return true;
      } },
      passive: { id: 'r_dusk', name: 'Gloaming Blade', max: 2, icon: ['dagger', '#8060c0', '#200840'], fx: { crit: 0.03, dmg_shadow: 0.05, cd_r_blur: 10 }, desc: (r) => `+${3 * r}% critical strike chance, Shadow damage +${5 * r}% and Blur cooldown is reduced by ${10 * r} sec.` },
      mastery: { id: 'r_fangm', name: 'Nightstep', icon: ['moon', '#c0a0ff', '#300860'], fx: { r_fangm: 1 }, desc: () => 'Duskfang awards 3 combo points and veils you in shadow for 2 sec, so your next strike is an ambush.' } },
  ],

  priest: [
    { tree: 'disc', spell: {
      id: 'pr_prism', name: 'Prism Barrier', icon: ['shield', '#c0f0ff', '#204060'], cost: mc(22, 4), cd: 20, range: 0, target: 'self', school: 'holy', offGcd: true,
      desc: (c) => `Surround yourself with a prism that absorbs ${R(30 + 9 * rl(c) + c.st.sp * 1.0)} damage for 12 sec.${tal(c, 'pr_prismm') ? ' While it holds you regain 2% of your mana each second.' : ''}`,
      run: (c) => {
        addAura(c, { id: 'prism', name: 'Prism Barrier', dur: 12, absorb: 30 + 9 * rl(c) + c.st.sp * 1.0, icon: ['shield', '#c0f0ff', '#204060'] }, c);
        if (tal(c, 'pr_prismm')) addAura(c, { id: 'prismmana', name: 'Prismatic Flow', dur: 12, tick: 1, manaPct: 0.02, icon: ['star', '#c0f0ff', '#204060'] }, c);
        return true;
      } },
      passive: { id: 'pr_clarity', name: 'Clarity', max: 2, icon: ['star', '#e0f0ff', '#304060'], fx: { regen: 0.08, absorb: 0.08 }, desc: (r) => `Mana regenerates ${8 * r}% faster and your shields absorb ${8 * r}% more.` },
      mastery: { id: 'pr_prismm', name: 'Prismatic Flow', icon: ['shield', '#ffffff', '#305070'], fx: { pr_prismm: 1, cd_pr_prism: 4 }, desc: () => 'While Prism Barrier holds you regain 2% of your mana each second, and its cooldown is 4 sec shorter.' } },
    { tree: 'holyp', spell: {
      id: 'pr_nova', name: 'Hallowed Nova', icon: ['sun', '#fff0b0', '#605020'], cost: mc(24, 5), cd: 8, range: 0, school: 'holy',
      desc: (c) => `A nova of light: ${R(12 + 4.5 * rl(c) + c.st.sp * 0.5)} Holy damage to every enemy around you, and you are healed for ${R(10 + 4 * rl(c) + c.st.sp * 0.4)}${tal(c, 'pr_novam') ? ' plus 5% for each enemy hit' : ''}.`,
      run: (c) => {
        const hit = enemiesNear(c, c.x, 125);
        for (const e of hit) spellDamage(c, e, 12 + 4.5 * rl(c) + c.st.sp * 0.5, 'holy', { canCrit: true });
        healUnit(c, c, (10 + 4 * rl(c) + c.st.sp * 0.4) * (1 + (tal(c, 'pr_novam') ? 0.05 * hit.length : 0)));
        return true;
      } },
      passive: { id: 'pr_radiance', name: 'Radiance', max: 2, icon: ['holy', '#fff0a0', '#605010'], fx: { scrit: 0.03, dmg_holy: 0.05 }, desc: (r) => `+${3 * r}% spell critical chance and Holy damage +${5 * r}%.` },
      mastery: { id: 'pr_novam', name: 'Brimming Light', icon: ['sun', '#ffffff', '#806020'], fx: { pr_novam: 1, cost_pr_nova: 0.25 }, desc: () => 'Hallowed Nova costs 25% less mana and heals 5% more for each enemy it hits.' } },
    { tree: 'shadow', spell: {
      id: 'pr_tendrils', name: 'Umbral Grasp', icon: ['vine', '#8040c0', '#200030'], cost: mc(20, 4), cd: 15, range: 380, school: 'shadow',
      desc: (c) => `Tendrils of shadow burst from the ground under the target, rooting enemies there for 3 sec and dealing ${R(14 + 5 * rl(c) + c.st.sp * 0.55)} Shadow damage.`,
      run: (c, t) => {
        for (const e of enemiesNear(c, t.x, 90, 0, t)) {
          spellDamage(c, e, 14 + 5 * rl(c) + c.st.sp * 0.55, 'shadow', { canCrit: true });
          addAura(e, { id: 'root', name: 'Umbral Grasp', dur: tal(c, 'pr_tendm') ? 4 : 3, debuff: 1, flags: { root: 1 }, icon: ['vine', '#8040c0', '#200030'] }, c);
          if (tal(c, 'pr_tendm')) addAura(e, { id: 'voidrot', name: 'Void Rot', dur: 6, tick: 2, debuff: 1, school: 'shadow', perTick: (6 + 2 * rl(c) + c.st.sp * 0.2) / 3, icon: ['vine', '#8040c0', '#200030'] }, c);
        }
        return true;
      } },
      passive: { id: 'pr_darkness', name: 'Deep Gloom', max: 2, icon: ['moon', '#a060e0', '#200040'], fx: { dmg_shadow: 0.06, dot: 0.05, dmg_pr_spike: 0.1, cd_pr_spike: 2 }, desc: (r) => `Shadow damage +${6 * r}%, damage over time +${5 * r}%, and Psyche Lance deals ${10 * r}% more damage with a cooldown ${2 * r} sec shorter.` },
      mastery: { id: 'pr_tendm', name: 'Grasping Void', icon: ['vine', '#c080ff', '#300050'], fx: { pr_tendm: 1 }, desc: () => 'Umbral Grasp roots for 4 sec and leaves Void Rot, more Shadow damage over 6 sec.' } },
  ],

  shaman: [
    { tree: 'ele', spell: {
      id: 's_thunderhead', name: 'Thunderhead', icon: ['bolt', '#a0c0ff', '#102040'], cost: mc(26, 5), cd: 14, range: 380, school: 'nature',
      desc: (c) => `Call a storm cloud over the target: lightning strikes enemies under it every second for 4 sec, ${R(7 + 2.8 * rl(c) + c.st.sp * 0.3)} Nature damage each.${tal(c, 'ss_headm') ? ' While it rumbles, Lightning Bolt and Skyfall Chain cast instantly and cost no mana.' : ''}`,
      run: (c, t) => {
        addGroundEffect(c, t.x, { at: t, r: 100, dur: 4, tick: 1, color: '#a0c0ff', fn: (e) => spellDamage(c, e, 7 + 2.8 * rl(c) + c.st.sp * 0.3, 'nature', { canCrit: true }) });
        // Squall Line: a window, not a charge (instantAura keeps it while it lasts)
        if (tal(c, 'ss_headm')) addAura(c, { id: 'stormeye', name: 'Squall Line', dur: 4, instant: ['s_bolt', 's_fork'], keep: 1, free: 1, tal: 'ss_headm', desc: 'Lightning Bolt and Skyfall Chain cast instantly and cost no mana.', icon: ['bolt', '#ffffff', '#304070'] }, c);
        return true;
      } },
      passive: { id: 's_charged', name: 'Charged Air', max: 2, icon: ['bolt', '#c0e0ff', '#203060'], fx: { scrit: 0.03, dmg_nature: 0.05, dmg_s_fork: 0.15, cd_s_fork: 1 }, desc: (r) => `+${3 * r}% spell critical chance, Nature damage +${5 * r}%, and Skyfall Chain deals ${15 * r}% more damage with a cooldown ${r} sec shorter.` },
      mastery: { id: 'ss_headm', name: 'Squall Line', icon: ['bolt', '#ffffff', '#304070'], fx: { ss_headm: 1 }, desc: () => 'While your Thunderhead rumbles overhead (4 sec), Lightning Bolt and Skyfall Chain cast instantly and cost no mana.', abs: ['s_bolt', 's_fork'] } },
    { tree: 'enh', spell: {
      id: 's_tempest', name: 'Tempest Blades', icon: ['swirl', '#90e0c0', '#103020'], cost: mc(16, 3), cd: 8, range: 'melee', school: 'nature',
      desc: (c) => `Three blades of wind and lightning cut the target: 60% weapon damage plus ${R(5 + 2 * rl(c))} each${tal(c, 'ss_tempm') ? ', and each has a 30% chance to discharge lightning' : ''}.`,
      run: (c, t) => {
        for (let i = 0; i < 3; i++) setTimeout0(i * 0.15, () => {
          if (!canAct(c) || !t.alive || !inMelee(c,t)) return;
          meleeStrike(c, t, { mult: 0.6, bonus: 5 + 2 * rl(c) });
          if (tal(c, 'ss_tempm') && Math.random() < 0.3) spellDamage(c, t, 5 + 2 * rl(c) + c.st.sp * 0.2, 'nature');
        });
        return true;
      } },
      passive: { id: 's_gusts', name: 'Gusting Steel', max: 2, icon: ['wind', '#a0f0d0', '#103020'], fx: { haste: 0.04, crit: 0.02 }, desc: (r) => `+${4 * r}% attack speed and +${2 * r}% critical strike chance.` },
      mastery: { id: 'ss_tempm', name: 'Eye of the Tempest', icon: ['swirl', '#e0fff0', '#204030'], fx: { ss_tempm: 1, cd_s_tempest: 2 }, desc: () => 'Each Tempest Blade has a 30% chance to discharge lightning, and its cooldown is 2 sec shorter.' } },
    { tree: 'resto', spell: {
      id: 's_tide', name: 'Tidal Surge', icon: ['drop', '#40b0ff', '#082040'], cost: mc(22, 5), cd: 12, range: 0, target: 'self', school: 'nature',
      desc: (c) => `A wave crashes out from you: you are healed for ${R(18 + 6.5 * rl(c) + c.st.sp * 0.7)}, and enemies in front of you are pushed back and slowed by 50% for 4 sec.`,
      run: (c) => {
        healUnit(c, c, 18 + 6.5 * rl(c) + c.st.sp * 0.7);
        for (const e of foesAhead(c, 170)) {
          if (e.rank !== 'boss') shoveX(e, c.facing * 70);
          addAura(e, { id: 'slow_tide', name: 'Drenched', dur: 4, debuff: 1, mods: { speed: 0.5 }, icon: ['drop', '#40b0ff', '#082040'] }, c);
          if (tal(c, 'ss_tidem')) spellDamage(c, e, 8 + 3 * rl(c) + c.st.sp * 0.3, 'nature');
        }
        return true;
      } },
      passive: { id: 's_currents', name: 'Deep Currents', max: 2, icon: ['drop', '#80d0ff', '#102040'], fx: { heal: 0.06, regen: 0.06 }, desc: (r) => `Heals ${6 * r}% stronger and mana regenerates ${6 * r}% faster.` },
      mastery: { id: 'ss_tidem', name: 'Undertow', icon: ['drop', '#c0f0ff', '#103050'], fx: { ss_tidem: 1, cd_s_tide: 3 }, desc: () => 'Tidal Surge also deals Nature damage to the enemies it pushes, and its cooldown is 3 sec shorter.' } },
  ],

  mage: [
    { tree: 'fire', spell: {
      id: 'm_phoenix', name: 'Firebird', icon: ['flame', '#ff6020', '#401000'], cost: mc(28, 6), cd: 12, cast: 1.5, range: 420, school: 'fire',
      desc: (c) => `Release a bird of living flame: it bursts on the target for ${R(20 + 7.5 * rl(c) + c.st.sp * 0.75)} Fire damage, and for half that to enemies near it.${tal(c, 'm_phoem') ? ' It heals you for 10% of the damage done.' : ''}`,
      run: (c, t) => {
        fireProjectile(c, t, 'fire', (tt) => {
          const base = 20 + 7.5 * rl(c) + c.st.sp * 0.75;
          let done = spellDamage(c, tt, base, 'fire', { canCrit: true });
          for (const e of enemiesNear(c, tt.x, 100, 0, tt)) if (e !== tt) done += spellDamage(c, e, base * 0.5, 'fire');
          if (tal(c, 'm_phoem') && done > 0) healUnit(c, c, done * 0.1, { hot: true });
        });
        return true;
      } },
      passive: { id: 'm_pyro', name: 'Molten Sky', max: 2, icon: ['meteor', '#ff7030', '#400000'], fx: { dmg_m_meteor: 0.12, crit_m_meteor: 0.05, cd_m_meteor: 2 }, desc: (r) => `Meteor deals ${12 * r}% more damage, has +${5 * r}% critical chance and its cooldown is ${2 * r} sec shorter.` },
      mastery: { id: 'm_phoem', name: 'Rising Ash', icon: ['flame', '#ffd060', '#602000'], fx: { m_phoem: 1, cast_m_phoenix: 0.5 }, desc: () => 'Firebird casts 0.5 sec faster and heals you for 10% of the damage it deals.' } },
    { tree: 'frost', spell: {
      id: 'm_glacial', name: 'Icefall Spike', icon: ['frost', '#a0e0ff', '#103050'], cost: mc(26, 6), cd: 14, cast: 2, range: 420, school: 'frost',
      desc: (c) => `Drop a giant icicle on the target: ${R(24 + 8 * rl(c) + c.st.sp * 0.8)} Frost damage, freezing it in place for 3 sec.${tal(c, 'm_glacm') ? ' On a target already frozen or rooted, it shatters: every enemy near it freezes solid for at least 2 sec, and damage no longer breaks that ice.' : ''}`,
      run: (c, t) => {
        const frozen = { id: 'root', name: 'Frozen', dur: 3, debuff: 1, flags: { root: 1 }, frozen: 1, icon: ['frost', '#a0e0ff', '#103050'] };
        const rootOn = (u) => u.auras.find((a) => a.id === 'root' && a.dur > 0);
        const held = hasFlag(t, 'root'); // Frozen Core: Ice Ring, then the spike
        const cur = rootOn(t), left = cur ? cur.dur : 0; // a longer hold is never cut short
        spellDamage(c, t, 24 + 8 * rl(c) + c.st.sp * 0.8, 'frost', { canCrit: true });
        addAura(t, Object.assign({}, frozen, { dur: Math.max(3, left) }), c);
        if (held && tal(c, 'm_glacm')) {
          spawnFx('ring', t.x, t.y - 20, { color: '#c0f0ff', r: 100 });
          for (const e of enemiesNear(c, t.x, 100, 0, t)) {
            if (e === t) continue;
            const cur = rootOn(e);
            // the shatter freezes an Ice Ring hold solid for the time it has left; others for 2 sec
            if (cur && cur.dur >= 2) { cur.breakDmg = 0; cur.frozen = 1; } else addAura(e, Object.assign({}, frozen, { dur: 2 }), c);
          }
        }
        shake(4); return true;
      } },
      passive: { id: 'm_permafrost', name: "Glacier's Heart", max: 2, icon: ['frost', '#c0f0ff', '#204060'], fx: { dmg_frost: 0.06, taken: 0.02 }, desc: (r) => `Frost damage +${6 * r}% and you take ${2 * r}% less damage.` },
      mastery: { id: 'm_glacm', name: 'Frozen Core', icon: ['frost', '#ffffff', '#305070'], fx: { m_glacm: 1 }, desc: () => 'Icefall Spike on a target that is already frozen or rooted shatters: every enemy near it freezes solid for at least 2 sec, and damage no longer breaks that ice. Ice Ring first, then the spike.', abs: ['m_ring'] } },
    { tree: 'arcane', spell: {
      id: 'm_orb', name: 'Rift Orb', icon: ['star', '#d080ff', '#300040'], cost: mc(24, 5), cd: 8, range: 420, school: 'arcane',
      desc: (c) => `Send a slow orb of arcane power at the target: ${R(18 + 6.5 * rl(c) + c.st.sp * 0.65)} Arcane damage to it and every enemy near it.${tal(c, 'm_orbm') ? ' It leaves a rift where it bursts: 1.5 sec later the rift draws nearby enemies in and bursts again for half the damage.' : ''}`,
      run: (c, t) => {
        const dmg = () => 18 + 6.5 * rl(c) + c.st.sp * 0.65;
        fireProjectile(c, t, 'arcane', (tt) => {
          for (const e of enemiesNear(c, tt.x, 90, 0, tt)) spellDamage(c, e, dmg(), 'arcane', { canCrit: true });
          if (!tal(c, 'm_orbm')) return;
          // Orbit: the rift the orb leaves pulls the pack together, then bursts again
          const x = tt.x, y = footY(tt);
          spawnFx('ring', x, y - 30, { color: '#d080ff', r: 60 });
          setTimeout0(1.5, () => {
            if (!c.alive) return;
            for (const e of enemiesNear(c, x, 160, 0, y)) if (e.rank !== 'boss' && Math.abs(e.x - x) > 20) shoveX(e, Math.sign(x - e.x) * Math.min(60, Math.abs(e.x - x) - 20));
            spawnFx('ring', x, y - 30, { color: '#e0a0ff', r: 95 });
            for (const e of enemiesNear(c, x, 90, 0, y)) spellDamage(c, e, dmg() * 0.5, 'arcane', { canCrit: true });
          });
        });
        return true;
      } },
      passive: { id: 'm_focus', name: 'Focused Weave', max: 2, icon: ['star', '#f0a0ff', '#300040'], fx: { int: 0.04, cost: 0.04 }, desc: (r) => `+${4 * r}% Intellect and abilities cost ${4 * r}% less mana.` },
      mastery: { id: 'm_orbm', name: 'Orbit', icon: ['star', '#ffffff', '#500060'], fx: { m_orbm: 1 }, desc: () => 'Rift Orb leaves a rift where it bursts: 1.5 sec later the rift draws the enemies near it in and bursts again for half the damage. Bosses stand fast.' } },
  ],

  warlock: [
    { tree: 'aff', spell: {
      id: 'wl_swarm', name: 'Plague Swarm', icon: ['eye', '#80c040', '#102000'], cost: mc(20, 4), cd: 10, range: 400, school: 'shadow',
      desc: (c) => `Loose a swarm of plague locusts on the target: ${R(18 + 6 * rl(c) + c.st.sp * 0.6)} Shadow damage over 9 sec, spreading to 2 enemies near it.${tal(c, 'wl_swarmm') ? ' When a host dies, its swarm leaps to 2 more.' : ''}`,
      run: (c, t) => {
        const list = [t].concat(enemiesNear(c, t.x, 110, 0, t).filter((e) => e !== t).slice(0, 2));
        for (const e of list) addAura(e, makeSwarmAura(c), c);
        return true;
      } },
      passive: { id: 'wl_pestilence', name: 'Blight Tide', max: 2, icon: ['blood', '#a0d040', '#203000'], fx: { dot: 0.07, dmg_shadow: 0.03 }, desc: (r) => `Damage over time +${7 * r}% and Shadow damage +${3 * r}%.` },
      mastery: { id: 'wl_swarmm', name: 'Locust Queen', icon: ['eye', '#c0ff60', '#203000'], fx: { wl_swarmm: 1 }, desc: () => 'When an enemy carrying your Plague Swarm dies, the swarm leaps to up to 2 enemies near it that carry none, at full strength. It can sweep through a whole pack.' } },
    { tree: 'demo', spell: {
      id: 'wl_hands', name: 'Grave Hands', icon: ['fist', '#80c0a0', '#102018'], cost: mc(18, 4), cd: 14, range: 400, school: 'shadow',
      desc: (c) => `Skeletal hands claw up under the target: ${R(12 + 4.5 * rl(c) + c.st.sp * 0.45)} Shadow damage and rooted for 3 sec to every enemy there. Your skeleton is healed for 20% of its health.`,
      run: (c, t) => {
        for (const e of enemiesNear(c, t.x, 90, 0, t)) {
          spellDamage(c, e, 12 + 4.5 * rl(c) + c.st.sp * 0.45, 'shadow', { canCrit: true });
          addAura(e, { id: 'root', name: 'Grave Hands', dur: 3, debuff: 1, flags: { root: 1 }, icon: ['fist', '#80c0a0', '#102018'] }, c);
        }
        if (c.pet && c.pet.alive) { healUnit(c, c.pet, c.pet.st.maxHp * 0.2); if (tal(c, 'wl_handsm')) addAura(c.pet, { id: 'marrow', name: 'Hardened Marrow', dur: 10, mods: { taken: 0.7, dmg: 1.2 }, icon: ['fist', '#80c0a0', '#102018'] }, c); }
        return true;
      } },
      passive: { id: 'wl_ossify', name: 'Ossify', max: 2, icon: ['shield', '#d0d0b0', '#302820'], fx: { petHp: 0.15, petDmg: 0.25 }, desc: (r) => `Your skeleton has ${15 * r}% more health and deals ${25 * r}% more damage.` },
      mastery: { id: 'wl_handsm', name: 'Hardened Marrow', icon: ['fist', '#c0ffd0', '#203028'], fx: { wl_handsm: 1, cd_wl_hands: 3 }, desc: () => 'Grave Hands also hardens your skeleton for 10 sec (30% less damage taken, 20% more damage dealt), and its cooldown is 3 sec shorter.' } },
    { tree: 'destro', spell: {
      id: 'wl_skull', name: 'Gravefire Skull', icon: ['skull', '#60ff80', '#002010'], cost: mc(30, 6), cd: 10, cast: 2, range: 400, school: 'shadow',
      desc: (c) => `Hurl a skull wreathed in gravefire: ${R(26 + 9 * rl(c) + c.st.sp * 0.85)} Shadow damage.${tal(c, 'wl_skullm') ? ' If it kills, the cooldown resets.' : ''}`,
      run: (c, t) => {
        fireProjectile(c, t, 'shadow', (tt) => {
          spellDamage(c, tt, 26 + 9 * rl(c) + c.st.sp * 0.85, 'shadow', { canCrit: true });
          if (tal(c, 'wl_skullm') && !tt.alive && c.cds) c.cds.wl_skull = 0;
        });
        return true;
      } },
      passive: { id: 'wl_embers', name: 'Endless Hail', max: 2, icon: ['meteor', '#ff6020', '#300000'], fx: { dmg_wl_rain: 0.2, cd_wl_rain: 1 }, desc: (r) => `Bone Hail deals ${20 * r}% more damage and its cooldown is ${r} sec shorter.` },
      mastery: { id: 'wl_skullm', name: 'Reaping Skull', icon: ['skull', '#c0ffc0', '#004020'], fx: { wl_skullm: 1, cast_wl_skull: 0.5 }, desc: () => 'Gravefire Skull casts 0.5 sec faster, and its cooldown resets when it kills.' } },
  ],

  druid: [
    { tree: 'balance', spell: {
      id: 'd_moonfall', name: 'Moonfall', icon: ['moon', '#c0d0ff', '#102040'], cost: mc(24, 5), cd: 10, cast: 1.5, range: 380, school: 'arcane',
      desc: (c) => `A column of moonlight falls on the target: ${R(22 + 7.5 * rl(c) + c.st.sp * 0.75)} Arcane damage, slowing it by 40% for 5 sec.${tal(c, 'd_moonm') ? ' Plants a Starseed too.' : ''}`,
      run: (c, t) => {
        spellDamage(c, t, 22 + 7.5 * rl(c) + c.st.sp * 0.75, 'arcane', { canCrit: true });
        addAura(t, { id: 'slow_moon', name: 'Moonstruck', dur: 5, debuff: 1, mods: { speed: 0.6 }, icon: ['moon', '#c0d0ff', '#102040'] }, c);
        if (tal(c, 'd_moonm')) withAbCtx('d_moon', () => ABIL.d_moon.run(c, t));
        return true;
      } },
      passive: { id: 'd_brambles', name: 'Thornwake', max: 2, icon: ['vine', '#80c040', '#102000'], fx: { dmg_d_tempest: 0.1, cd_d_tempest: 1.5, cost_d_tempest: 0.15 }, desc: (r) => `Spirit Stampede deals ${10 * r}% more damage, costs ${15 * r}% less mana and its cooldown is ${(1.5 * r).toFixed(1)} sec shorter.` },
      mastery: { id: 'd_moonm', name: 'Night Sowing', icon: ['moon', '#ffffff', '#203060'], fx: { d_moonm: 1 }, desc: () => 'Moonfall also plants a free Starseed in the target.' } },
    { tree: 'feral', spell: {
      id: 'd_maul', name: 'Ancient Maul', icon: ['paw', '#b08040', '#302008'], cost: mc(16, 3), cd: 8, range: 'melee', school: 'physical', inForm: true,
      desc: (c) => `A huge swipe of bark and claw: weapon damage plus ${R(10 + 3.5 * rl(c))} to every enemy in front of you${tal(c, 'd_maulm') ? ', and you are healed for 3% of your maximum health per enemy struck' : ''}. Keeps you in Elderbark Form.`,
      run: (c) => {
        const hit = foesAhead(c, 150);
        for (const e of hit) meleeStrike(c, e, { bonus: 10 + 3.5 * rl(c) });
        if (tal(c, 'd_maulm')) healUnit(c, c, c.st.maxHp * 0.03 * hit.length, { hot: true });
        shake(3); return true;
      } },
      passive: { id: 'd_heartwood', name: 'Heartwood', max: 2, icon: ['heart', '#c09050', '#302010'], fx: { hp: 0.04, armor: 0.04 }, desc: (r) => `+${4 * r}% maximum health and +${4 * r}% armor.` },
      mastery: { id: 'd_maulm', name: 'Elder Maul', icon: ['paw', '#ffd080', '#403010'], fx: { d_maulm: 1, cd_d_maul: 2 }, desc: () => 'Ancient Maul heals you for 3% of your maximum health per enemy struck, and its cooldown is 2 sec shorter.' } },
    { tree: 'restod', spell: {
      id: 'd_grove', name: 'Grove Sanctuary', icon: ['leaf', '#80ff80', '#104010'], cost: mc(24, 5), cd: 20, range: 0, target: 'self', school: 'nature',
      desc: (c) => `Grow a grove where you stand for 8 sec: while inside you are healed for ${R(6 + 2.4 * rl(c) + c.st.sp * 0.25)} every second${tal(c, 'd_grovem') ? ', and enemies in it are rooted' : ''}.`,
      run: (c) => {
        addGroundEffect(c, c.x, { r: 110, dur: 8, tick: 1, color: '#80ff80',
          fn: (e) => { if (tal(c, 'd_grovem')) addAura(e, { id: 'root', name: 'Overgrown', dur: 1.1, debuff: 1, flags: { root: 1 }, icon: ['leaf', '#80ff80', '#104010'] }, c); },
          onSelf: (u) => healUnit(c, u, 6 + 2.4 * rl(c) + c.st.sp * 0.25, { hot: true }) });
        return true;
      } },
      passive: { id: 'd_lifebloom', name: 'Petal Bloom', max: 2, icon: ['leaf', '#c0ffa0', '#305020'], fx: { heal: 0.07, spi: 0.04 }, desc: (r) => `Heals ${7 * r}% stronger and +${4 * r}% Spirit.` },
      mastery: { id: 'd_grovem', name: 'Wild Grove', icon: ['leaf', '#ffffff', '#306030'], fx: { d_grovem: 1, cd_d_grove: 5 }, desc: () => 'Enemies inside Grove Sanctuary are rooted, and its cooldown is 5 sec shorter.' } },
  ],
};

// Wire the deep rows into the classes and the talent trees.
const TALENT_SPELL = {}; // talent id -> ability id
for (const cls in DEEP) {
  for (const d of DEEP[cls]) {
    const tree = TALENTS[cls].find((t) => t.id === d.tree);
    const s = d.spell, tid = s.id + '_t';
    s.lvl = TALENT_REQ[4] + 2; s.talent = tid; s.cls = cls; // the first level a hero can learn it
    CLASSES[cls].abilities.push(s);
    ABIL[s.id] = s;
    TALENT_SPELL[tid] = s.id;
    const add = (t) => { t.tree = tree.id; t.cls = cls; tree.talents.push(t); TALENT_BY_ID[t.id] = t; };
    add({ id: tid, name: s.name, row: 4, max: 1, icon: s.icon, fx: {}, spell: s.id, desc: () => `Teaches a new ability: ${s.name}.` });
    // the mastery works through the spell, and so does a passive that names it (talentTargets)
    add(Object.assign({ row: 4 }, d.passive, d.passive.desc(1).includes(s.name) ? { abs: [s.id] } : {}));
    add(Object.assign({ row: 5, max: 1, mastery: 1 }, d.mastery, { abs: [s.id].concat(d.mastery.abs || []) }));
  }
}
