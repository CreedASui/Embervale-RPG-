// Run from the game root with node tests/progression.mjs [output-directory].
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = process.argv[2] || 'tests/shots';
mkdirSync(dir, { recursive:true });
const errors = [];
(async()=>{
  const b=await chromium.launch({args:['--disable-gpu','--disable-dev-shm-usage']});
  try{
    const p=await b.newPage({viewport:{width:960,height:540},hasTouch:true});
    p.on('pageerror',e=>errors.push(e));
    p.setDefaultTimeout(90000);
    await p.goto(pathToFileURL('index.html').href);
    await p.waitForSelector('#c-ok');
    await p.evaluate(()=>HeroKit.loadAll());
    await p.waitForFunction(()=>HeroKit.allReady()&&mantleSheet.naturalWidth&&faceSheet.naturalWidth);
    await p.waitForTimeout(350);
    await p.screenshot({path:dir+'/create.png'});
    await p.click('[data-mode=face]');
    await p.waitForTimeout(350);
    await p.screenshot({path:dir+'/face.png'});
    await p.setViewportSize({width:1360,height:924});
    for(let group=0;group<3;group++){
      console.log(await p.evaluate(group=>{
        const cv=document.createElement('canvas');
        cv.width=1360;
        cv.height=924;
        cv.id='review';
        cv.style='position:fixed;inset:0;z-index:99999999;background:#142232';
        document.querySelector('#review')?.remove();
        document.body.appendChild(cv);
        const ctx=cv.getContext('2d');
        const out=[];
        for(let j=0;j<3;j++){
          const cls=CLASS_ORDER[group*3+j];
          const race=['human','elf','orc','undead','human','troll','gnome','human','elf'][group*3+j],R=RACES[race];
          for(let i=0;i<6;i++){
            const q=[1,2,2,3,4,5][i],ilvl=[1,9,16,23,27,30][i],equip=starterGear(cls),start=CLASSES[cls].start;
            if(i) for(const slot of ['head','chest','hands','feet','legs','weapon']){
               const sub=slot==='weapon'?start.weapon:start.chest;
               equip[slot]=genEquip({slot,sub,ilvl,q,cls,name:q===5?'Relic':undefined,rng:makeRng('same'+slot+cls+i)});
            }
            if(i&&equip.offhand&&equip.offhand.sub==='shield')equip.offhand=genEquip({slot:'offhand',sub:'shield',ilvl,q,cls,name:q===5?'Relic':undefined,rng:makeRng('shield'+i)});
            const L=lookForPlayer({race,cls,skin:R.skins[0],hair:R.hairs[0],body:cls==='paladin'?'f':'m',equip});
            if(L.outfitTier!==[1,2,3,4,4,5][i] || (L.crest||0)!==Math.max(0,i-2)
               || !!L.cape!==(i>0) || L.gear.weapon.sub!==start.weapon || !MANTLE_CUTS[cls])
              throw Error('Unexpected equipment progression for '+cls+' at stage '+i);
            if(i===5){
                const plain=lookForPlayer({race,cls,equip:{...equip,chest:starterGear(cls).chest}});
                if(plain.cape || plain.crest || plain.gear.weapon.art!==L.gear.weapon.art)
                  throw Error('Chest and weapon progression coupled for '+cls);
            }
            out.push([cls,i,L.kit.chest,L.crest,L.gear.weapon.art]);
            const x=i*226+6,y=j*284+65;
            ctx.save();
            ctx.fillStyle=i%2?'#1c2c3a':'#223441';
            ctx.fillRect(x,y,224,280);
            ctx.translate(x+94,y+225);
            ctx.scale(2.72/L.h,2.72/L.h);
            drawHumanoid(ctx,L,{walk:0,t:.4,atk:-1,moving:false});
            ctx.restore();
            ctx.font='16px Georgia';
            ctx.textAlign='center';
            ctx.fillStyle='#eac283';
            if(j===0)ctx.fillText(['Recruit','Travel gear','Veteran','Rare','Epic','Legendary'][i],x+112,40);
            if(i===0){ctx.fillStyle='#d9e4e8';
            ctx.fillText(CLASSES[cls].name,x+112,y+264)}
          }
        }
        return out;
      },group));
      await p.screenshot({path:dir+'/g'+group+'.png'});
    }
    if(errors.length) throw errors[0];
  } finally {
    await b.close();
  }
})();
