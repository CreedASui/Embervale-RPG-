'use strict';
// The opening story, shown once to a new hero before the welcome window: the game's own
// painted backdrops drift by while a few lines are written over them. Tap or press a key
// to move on; Skip (or Esc) ends it.
function storyScenes(p) {
  const F = FACTIONS[RACES[p.race].faction], pact = F.short === 'Pact', fac = F.name.replace(/^The /, 'the ');
  const home = pact ? ['town', 'tents'] : ['town', 'abbey'];
  return [
    [home, `Embervale was a quiet land once. In ${F.home}, ${fac} kept the roads safe and the hearths warm.`],
    [['bg', 'graveyard'], 'Then the wolves grew bold. In the Greywood the dead climbed out of their graves, and strangers began paying bandits in black coin.'],
    [['bg', 'swamp'], 'From the reefs of the Saltmarsh to the witch-lights of the Duskfen, every trail of that coin leads the same way: north.'],
    [['bg', 'citadel'], 'There, in a citadel of black glass beneath the Frostspire, Malgrath the Undying is waking.'],
    [['bg', 'sky'], 'And far above the clouds, something older still is watching the stars go out, one by one.'],
    [home, `You are ${p.name}, ${RACES[p.race].name} ${CLASSES[p.cls].name} of ${fac}. Nobody has heard of you yet. That changes today.`],
  ];
}

Object.assign(UI, {
  story(p, done) {
    const scenes = storyScenes(p).filter(([[k, id]]) => (k === 'town' ? TOWN_IMAGES : BG_IMAGES)[id]);
    if (!scenes.length) return done();
    const el = h('<div class="story"><div class="st-img"></div><div class="st-img"></div><div class="st-shade"></div><div class="st-bar top"></div><div class="st-bar bot"></div><div class="st-text"></div><div class="st-hint"></div><button class="btn sm st-skip">Skip ▸▸</button></div>');
    const imgs = el.querySelectorAll('.st-img'), text = $('.st-text', el), hint = $('.st-hint', el);
    let i = -1, shown = 0, line = '', timer = null, hold = null, over = false;
    const end = () => {
      if (over) return; over = true;
      clearInterval(timer); clearTimeout(hold); Input.capture = null;
      el.classList.add('out'); setTimeout(() => el.remove(), 600);
      this.storyOn = false; this.syncPause(); // the welcome window that follows holds the world again
      done();
    };
    const keys = () => { Input.capture = (k) => { if (over) return; if (k === 'Escape') end(); else { step(); keys(); } }; };
    const typed = () => { clearInterval(timer); timer = null; shown = line.length; text.textContent = line; hint.textContent = Input.touch ? 'Tap to continue' : 'Click or press a key'; hold = setTimeout(next, 4200); };
    const next = () => {
      clearTimeout(hold);
      if (++i >= scenes.length) return end();
      const [[k, id], t] = scenes[i], im = (k === 'town' ? TOWN_IMAGES : BG_IMAGES)[id], layer = imgs[i % 2];
      layer.style.backgroundImage = `url(${im.src})`;
      layer.className = 'st-img on ' + (i % 2 ? 'pan-l' : 'pan-r');
      imgs[(i + 1) % 2].classList.remove('on');
      line = t; shown = 0; text.textContent = ''; hint.textContent = '';
      timer = setInterval(() => { shown++; text.textContent = line.slice(0, shown); if (shown >= line.length) typed(); }, 34);
    };
    // a tap first finishes the line being written, then turns the page
    const step = () => { if (over) return; if (timer) typed(); else next(); };
    el.onclick = (e) => { if (e.target.closest('.st-skip')) end(); else step(); };
    this.root.appendChild(el);
    this.storyOn = true; this.syncPause(); // the world waits while the story is told
    keys(); next();
  },
});
