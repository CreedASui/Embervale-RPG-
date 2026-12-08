'use strict';
// Windows for fishing and cooking, the fish page and the collection of companions and mounts.

// A round portrait of a mount: its head, cropped out of its painting.
function mountFace(m, d) {
  const im = MobSprites.img[m.tpl.id], w = im && im.naturalWidth;
  if (!w) return `<div class="mt-face" style="width:${d}px;height:${d}px"></div>`;
  const [cx, cy, box] = m.face, k = d / (box * w);
  return `<div class="mt-face" style="width:${d}px;height:${d}px"><i style="background-image:url(${im.src});background-size:${(w * k).toFixed(1)}px ${(im.naturalHeight * k).toFixed(1)}px;background-position:${(d / 2 - cx * w * k).toFixed(1)}px ${(d / 2 - cy * im.naturalHeight * k).toFixed(1)}px"></i></div>`;
}

Object.assign(UI, {
  // The cooking fire (or an angler): learn Cooking if need be, then open it in the professions window.
  openCooking() {
    const p = Game.player;
    if (!profSkill(p, 'cooking')) { learnProf(p, 'cooking'); SFX.play('quest'); this.toast('You learned Cooking', 'info'); }
    this.cprof = 'cooking';
    this.openWin('crafts');
  },

  // What the professions window says about Fishing.
  fishingHTML(p) {
    const sk = profSkill(p, 'fishing') || 1, rod = hasTool(p, 'rod');
    const rows = FISH_SPOTS.map((s) => {
      const c = skillColor(sk, s.tier), fish = FISHES.filter((f) => f.zone === s.zone);
      return `<div class="pf-tier fs-row"><div class="fs-fish">${fish.map((f) => `<img src="${itemIcon(makeMat(f.id, 1))}" data-tip="mat:${f.id}" class="${Chron.get().fish[f.id] ? '' : 'unseen'}">`).join('')}</div>
        <div><b style="color:${SKILL_COLOR[c]}">${escapeHTML(s.name)}</b> <span class="small dim">skill ${s.req} · ${escapeHTML(ZONES[s.zone].name)}, off ${escapeHTML(SCREENS[s.from].name)}</span></div></div>`;
    }).join('');
    return `<div class="pf-desc">${PROFS.fishing.desc}</div><div class="ph sm">Where to fish</div>${rows}
      <div class="small dim pad-t">${rod ? `Stand on the jetty and press E (or the action button) to cast. When the float dips, press again to hook the fish, then stop the marker inside the green band: once for a common fish, up to four times for a trophy. Three misses snap the line. Worms and lures from any angler improve the catch.` : 'Buy a Fishing Rod from an angler or any town merchant to start.'}</div>`;
  },

  // ---------------------------------------------------------------- the Chronicle: fish
  chronFishHTML(S) {
    const C = S.C;
    const cards = FISH_SPOTS.map((s) => {
      const fish = FISHES.filter((f) => f.zone === s.zone);
      return `<div class="ch-fz"><h4>${escapeHTML(s.name)} <span class="small dim">${escapeHTML(ZONES[s.zone].name)} · Fishing ${s.req} · ${fish.filter((f) => C.fish[f.id]).length}/4</span></h4><div class="ch-fishes">${fish.map((f) => {
        const rec = C.fish[f.id], m = MATS[f.id];
        return `<div class="ch-beast ch-fish ${rec ? 'r1' : 'r0'} ${f.grade === 't' && rec ? 'r3' : ''}" ${rec ? `data-tip="mat:${f.id}"` : ''}><div class="ch-pic"><img src="${itemIcon(makeMat(f.id, 1))}"></div><b style="color:${rec ? QUALITY[m.q].color : ''}">${rec ? escapeHTML(m.name) : '???'}</b>
          <div class="small">${rec ? `${rec.n} caught · best ${rec.w.toFixed(1)} kg` : FISH_GRADE[f.grade].name}</div></div>`;
      }).join('')}</div></div>`;
    }).join('');
    return `<div class="ch-rw ch-scroll">${cards}</div><div class="small dim ch-foot">${C.n.fish || 0} fish landed. The fish page is shared by all your heroes.</div>`;
  },

  // ---------------------------------------------------------------- the Chronicle: companions and mounts
  chronCollHTML(S) {
    const C = S.C, ch = S.p.ch, cur = heroPet(ch), mnt = heroMount(ch);
    const pic = (tpl) => { const im = MobSprites.img[tpl.id]; return `<div class="ch-pic">${im ? `<img src="${im.src}">` : ''}</div>`; };
    const pets = Object.values(PETS).map((c) => {
      const own = !!C.pets[c.id];
      return `<div class="ch-beast ch-col ${own ? 'r1' : 'r0'} ${cur === c.id ? 'r3' : ''}" data-pet="${own ? c.id : ''}">${pic(c.tpl)}<b>${own ? escapeHTML(c.name) : '???'}</b><div class="small">${own ? (cur === c.id ? 'Following you' : 'Tap to call') : escapeHTML(petSource(c))}</div></div>`;
    }).join('');
    const mounts = Object.values(MOUNTS).map((m) => {
      const own = !!C.mounts[m.id], on = own && mnt === m.id;
      return `<div class="mt-row ${own ? '' : 'lock'} ${on ? 'on' : ''}" data-mnt="${own ? m.id : ''}">${mountFace(m, 46)}<div class="mt-txt"><b>${escapeHTML(m.name)}</b><div class="small dim">${escapeHTML(own ? (ch.swift ? 'Three-quarters again as fast' : 'Half again as fast') : m.how)}</div></div><span class="mt-tag">${on ? 'Your mount' : own ? 'Choose' : 'Not found'}</span></div>`;
    }).join('');
    return `<div class="ch-rw ch-scroll"><h4>Mounts <span class="small dim">${ownedMounts().length}/${Object.keys(MOUNTS).length} · ride ${ch.swift ? 'three-quarters again as fast with Swift Riding' : 'half again as fast'}, out of combat and out of doors (${Input.touch ? 'the saddle button' : 'X'})</span></h4><div class="mt-list">${mounts}</div>
      <h4>Companions <span class="small dim">${Object.keys(PETS).filter((k) => C.pets[k]).length}/12 · a small friend that follows you</span></h4><div class="ch-cols">${pets}</div></div>
      <div class="small dim ch-foot">Companions and mounts are found once and kept by all your heroes.</div>`;
  },
  bindColl(on, p) {
    on('[data-pet]', (el) => { if (el.dataset.pet) { p.ch.critter = p.ch.critter === el.dataset.pet ? null : el.dataset.pet; Game.save(); } });
    on('[data-mnt]', (el) => { if (el.dataset.mnt) { p.ch.mount = el.dataset.mnt; if (p.mounted) p.mounted = el.dataset.mnt; Game.save(); this.dirty(); } });
  },

  // ---------------------------------------------------------------- townsfolk
  // Extra lines an NPC offers: an angler teaches cooking, a stable master and the Riftwarden sell mounts.
  anglerNpcOpts(p, npc) {
    let s = '';
    if (npc.angler) s += `<div class="qopt" data-ck="1">♨ ${profSkill(p, 'cooking') ? 'Cook at the fire' : 'Teach me to cook <span class="dim small">(free)</span>'}</div>`;
    if (npc.stable) s += `<div class="qopt" data-mt="gold">♞ Show me your mounts${ownedMounts().length ? (p.level >= SWIFT.lvl && !p.ch.swift ? ' <span class="small gold-t">· Swift Riding</span>' : '') : ' <span class="dim small">(from level 10)</span>'}</div>`;
    if (npc.shardVendor && !ownMount('strider')) s += `<div class="qopt" data-mt="shards">♞ The Riftstrider <span class="dim small">(${MOUNTS.strider.shards} Rift Shards)</span></div>`;
    return s;
  },
  bindAnglerNpc(body, p, npc) {
    const ck = body.querySelector('[data-ck]'); if (ck) ck.onclick = () => { this.closeWin('npc'); this.openCooking(); };
    const mt = body.querySelector('[data-mt]');
    if (mt) mt.onclick = () => {
      SFX.play('talk');
      this.mountShop(p, mt.dataset.mt);
    };
  },

  // The stable: every mount sold here, with its face, its price and what you already own. `got`: what
  // was just bought (a mount's id, or 'swift'), whose row flashes gold (the toast is behind this window).
  mountShop(p, kind, got) {
    const old = this.root.querySelector('.mt-shop'); if (old) old.remove();
    const list = Object.values(MOUNTS).filter((m) => (kind === 'gold' ? m.price : m.shards));
    // a Buy button only for what can be bought now; otherwise a tag naming what is missing
    const short = (c) => { // what is missing, to the silver: "6g 66s short"
      const m = Math.ceil((c - p.money) / 100), g = Math.floor(m / 100), sv = m % 100;
      return `<span class="mt-tag">${[g ? g + 'g' : '', sv || !g ? sv + 's' : ''].filter(Boolean).join(' ')} short</span>`;
    };
    const rows = list.map((m) => {
      const own = ownMount(m.id), cost = m.price ? fmtMoney(m.price) : `${m.shards} Rift Shards`;
      const why = own ? '<span class="mt-tag">Owned</span>' : m.price ? (p.level < m.lvl ? `<span class="mt-tag">From level ${m.lvl}</span>` : p.money < m.price ? short(m.price) : '') : (p.shards || 0) < m.shards ? `<span class="mt-tag">${m.shards - (p.shards || 0)} shards short</span>` : '';
      return `<div class="mt-row ${own ? 'on' : ''} ${got === m.id ? 'got' : ''}">${mountFace(m, 54)}<div class="mt-txt"><b>${escapeHTML(m.name)}</b><div class="small dim">${own ? 'In your stable' : cost + (m.lvl ? ` · level ${m.lvl}` : '')}</div></div>${why || `<button class="btn sm gold" data-buy="${m.id}">Buy</button>`}</div>`;
    }).join('');
    // Swift Riding: the stable's one lesson, learned by each hero for themselves
    let swift = '';
    if (kind === 'gold') {
      const mnt = heroMount(p.ch);
      const why = p.ch.swift ? '<span class="mt-tag">Learned</span>' : !mnt ? '<span class="mt-tag">Needs a mount</span>' : p.level < SWIFT.lvl ? `<span class="mt-tag">From level ${SWIFT.lvl}</span>` : p.money < SWIFT.price ? short(SWIFT.price) : '';
      swift = `<div class="mt-head">For ${escapeHTML(p.name)} alone</div><div class="mt-row mt-swift ${p.ch.swift ? 'on' : ''} ${got === 'swift' ? 'got' : ''}">${mountFace(MOUNTS[mnt || 'courser'], 54)}<div class="mt-txt"><b>Swift Riding</b><div class="small dim">Three-quarters again as fast${p.ch.swift ? '' : `<br>${fmtMoney(SWIFT.price)} · level ${SWIFT.lvl}`}</div></div>${why || '<button class="btn sm gold" data-swift="1">Buy</button>'}</div>`;
    }
    const el = h(`<div class="modal-bg mt-shop"><div class="panel modal"><div class="pk-t">Mounts</div><div class="pad small">A mount carries you half again as fast, out of combat and out of doors. Bought once, it is ridden by every hero of yours.${p.ch.swift ? ` ${escapeHTML(p.name)} rides three-quarters again as fast with Swift Riding.` : ''}${kind === 'gold' ? ` You are level ${p.level} with <span style="white-space:nowrap">${fmtMoney(p.money)}</span>.` : ` You have ${p.shards || 0} Rift Shards.`}</div><div class="mt-list one">${rows}${swift}</div><div class="row"><button class="btn" data-x="1">Close</button></div></div></div>`);
    el.querySelector('[data-x]').onclick = () => el.remove();
    el.querySelectorAll('[data-buy]').forEach((b) => { b.onclick = () => { buyMount(p, b.dataset.buy); this.renderNPC(); if (ownMount(b.dataset.buy)) this.mountShop(p, kind, b.dataset.buy); }; });
    const sw = el.querySelector('[data-swift]');
    if (sw) sw.onclick = () => { buySwift(p); this.renderNPC(); if (p.ch.swift) this.mountShop(p, kind, 'swift'); };
    this.root.appendChild(el);
  },

  // ---------------------------------------------------------------- the mount button on the wheel
  anglerWheel(wheel, press, p) {
    const b = h(`<div class="wh-btn wh-mnt hidden" style="right:${p.resType === 'mana' ? 390 : 334}px" title="Mount (X)"><img src="${artURL('saddle')}"><span class="kb" data-kb="mount">X</span></div>`);
    press(b, () => toggleMount(Game.player));
    wheel.appendChild(b);
  },
  anglerHUD() {
    const b = this.hud && $('.wh-mnt', this.hud);
    if (!b) return;
    // a mount is no use in a fight (it cannot be taken there): the button steps aside until it is over
    const p = Game.player, show = !!heroMount(p.ch) && (!inCombat(p) || !!p.mounted);
    b.classList.toggle('hidden', !show);
    b.classList.toggle('lit', !!p.mounted);
  },
});
