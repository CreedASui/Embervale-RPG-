// Give every ability an isolated encounter using the real cast, wind-up and hit paths.
import assert from 'node:assert/strict';
import {loadGame} from '../tools/load.mjs';
const G = loadGame(['js/core/combat.js','js/core/entities.js','js/core/events.js','js/core/player.js','js/core/quests.js','js/core/legend.js','js/core/angler.js','js/core/game.js'],{seed:47});
const {Game,ABIL}=G;
G.Store.get=(k,f)=>f; G.Store.set=()=>true;
G.Input={};
let fired=[];
G.SFX=new Proxy({ability(a){fired.push(a.id)}},{get:(obj,k)=>obj[k] || (()=>{})});
function setup(ab) {
  fired=[];
  Object.assign(Game,{mode:'play',t:25,transition:null,screen:{id:'sim',zone:'greywood'},screenState:{sim:{dead:{},gathered:{}}},rift:null});
  for (const k of 'units objects projectiles ground waves hazards timers drops fx particles texts ropes plats'.split(' ')) Game[k]=[];
  const ch=G.newCharacter('Tester','human',ab.cls,'#f1c9a5','#5a3b22');
  ch.level=30;
  ch.talents['sk_'+ab.id]=1; ch.ranks[ab.id]=1;
  const p=Game.player=G.makePlayer(ch);
  p.talents['sk_'+ab.id]=1;
  p.x=380; p.facing=1; p.cp=5; p.res=p.st.maxRes; p.hp=Math.ceil(p.st.maxHp*.45);
  const m=enemy(ab.minRange ? 530 : 409);
  p.target=m;
  return {p,m};
}
function enemy(x){
  const m=G.makeMob('timber_wolf',30,x,null);
  m.st.maxHp=1e6; m.hp=1e5; m.st.dodge=0; Game.units.push(m);return m;
}
function step(p,seconds=1){
  const dt=1/60;
  for(let i=0;i<Math.round(seconds*60);i++){
    Game.t+=dt; p.gcd=Math.max(0,p.gcd-dt);
    G.updateCast(p,dt);G.updateAct(p,dt);
    for(const tm of Game.timers.slice()) if(tm.at<=Game.t){
      Game.timers.splice(Game.timers.indexOf(tm),1);G.withAbCtx(tm.ab,tm.fn);
    }
    G.updateProjectiles(dt);
    G.updateGround(dt);
    for(const u of [p,...Game.units])G.updateAuras(u,dt);
  }
}
for(const ab of Object.values(ABIL)){
  const {p,m}=setup(ab);
  G.useAbility(p,ab);
  step(p,(ab.cast||0)+2);
  assert.deepEqual(fired,[ab.id],ab.id+' must release once');
  assert.ok(p.res>=0 && p.res<=p.st.maxRes && Number.isFinite(m.hp) && Number.isFinite(p.hp),ab.id);
  if(ab.cd)assert.ok(p.cds[ab.id]>0,ab.id+' missing cooldown');
}
console.log(Object.keys(ABIL).length,'skills released');
for(const id of Object.keys(G.CONTACT_RADIUS)){
  const {p}=setup(ABIL[id]); Game.units=[];
  const res=p.res; G.useAbility(p,ABIL[id]); step(p);
  assert.equal(p.res,res); assert.ok(!p.cds[id] && !p.gcd && !fired.length,id);
}
{
  const {p,m}=setup(ABIL.s_fork);
  const second=enemy(m.x+160),third=enemy(m.x+315),outside=enemy(m.x-199);
  G.useAbility(p,ABIL.s_fork);step(p,3);
  assert.ok(second.hp<1e5 && third.hp<1e5 && outside.hp===1e5);
}
{
  const {p,m}=setup(ABIL.r_fang);p.T.r_fangm=1;
  G.useAbility(p,ABIL.r_fang);step(p,.8);
  assert.ok(G.hasFlag(p,'stealth')&&!p.autoAttack);
  assert.ok(G.inMelee(p,m));
}
{
  const {p,m}=setup(ABIL.m_fire);
  G.useAbility(p,ABIL.m_fire);
  p.cast.el=p.cast.total-.2; p.gcd=0;
  G.useAbility(p,ABIL.m_fire);
  assert.equal(p.queued,ABIL.m_fire);
  step(p,.35);G.runQueue(p);assert.equal(p.cast?.ab,ABIL.m_fire);
}
{
  const {p,m}=setup(ABIL.w_blow);
  const other=enemy(m.x+2);G.useAbility(p,ABIL.w_blow);m.alive=false;step(p);
  assert.equal(other.hp,1e5);assert.equal(p.res,p.st.maxRes);
}
for(const id of ['w_arc','d_maul','s_tide','h_volley']){
  const {p}=setup(ABIL[id]);const back=enemy(p.x-20);
  G.useAbility(p,ABIL[id]);step(p,2);
  assert.equal(back.hp,1e5,id);assert.equal(back.x,360,id);
}
console.log('Direction, cooldown, queue, movement, chain and stealth checks passed');
{
  const {p}=setup(ABIL.d_grove);
  const hp=p.hp, floor=G.footY(p);
  G.useAbility(p,ABIL.d_grove);step(p,.6);
  p.gy=floor-120;step(p,1.1);
  assert.equal(p.hp,hp,'Grove must not heal a different floor');
  p.gy=floor;step(p,1.1);
  assert.ok(p.hp>hp,'Grove heals again on return');
}
