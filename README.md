# Embervale Legends

A side-scrolling fantasy RPG that plays in the browser, on desktop and on phones.
You move from screen to screen across a world of zones, take quests from townsfolk,
fight creatures, collect loot and gear, and level from 1 to 20 on the way to the
fortress of Malgrath the Undying. It is in the spirit of the old Flash RPGs
with MMO-style questing, built from scratch with an original world, characters and art.
The art was generated with [SpriteCook](https://spritecook.ai) (asset IDs in
`assets/spritecook-assets.json`): painted zone and town backdrops (`assets/bg/`), every
creature and boss with frame-animated walk cycles and boss attack swings (`assets/mobs/`),
buildings and dungeon entrances (`assets/buildings/`), item and material icons (`assets/icons/`),
painted icons for every spell and the auto attacks (`assets/spells/`; buffs and debuffs reuse them),
every talent and talent tree (`assets/talents/`),
and ore veins, herbs and the town bank chest (`assets/props/`).
On phones wider than 16:9 the game fills the whole width (it trims a little sky instead of
showing black bars). The interface (windows, buttons, item slots, bars, the skill wheel and the touch controls) is
a SpriteCook UI kit (`assets/ui/`), drawn as stretchable 9-slice frames. Every creature has a
painted death animation, and most also have a painted attack animation (swings, lunges, and spell casts that charge up while they cast). Player characters and effects are drawn in code, and the game
falls back to drawn art wherever an image is missing.

The hero (`js/render/hero.js`) is built from shaded, rim-lit shapes: tapered limbs with
muscle, a shaped torso, hands that open to cast, and armor that reads by type (plate with
domed pauldrons, faulds and a ridged breastplate; mail with a tabard and class emblem;
stitched, strapped leather; robes with a sash, a trimmed A-line skirt and bell sleeves).
Each class adds its own touches (a Dawnknight's sun, a hunter's quiver, a rogue's scarf, a
mage's high collar, a Necromancer's glowing runes, a Stormcaller's fur mantle, a Wildwarden's leaves),
trim takes the colour of the gear's quality, and epic and legendary gear shimmers. Standing
and walking frames are cached, so the detail costs nothing per frame.

All sound is synthesized in code (`js/audio.js`, no audio files). Every zone, town, dungeon
and the title screen has its own theme with its own key, mode, tempo and instruments (harp,
lute, oud, flute, reed, brass, horn, strings, choir, organ, celesta, bells, marimba, accordion,
bass and drums) and a fixed main tune built from a repeating motif; a small composer writes the
bridge sections fresh each time round. Fights add a percussion layer and engaging a boss
switches to a boss theme. Each place also has its ambience (birds, wind, waves, frogs, cave
drips, lava, anvils, gulls), and every spell school has its own casting, release and impact
sounds.

**Play:** open `index.html` in a browser, or enable GitHub Pages (below).
Progress saves automatically in the browser.

**Android:** download `Embervale-Legends.apk` from the repository's
[Releases page](../../releases/latest) on your phone and open it to install (allow installs
from your browser or file manager if Android asks). The app runs fully offline, plays in
landscape, needs no permissions, and new versions install over old ones without losing characters.

## Races and classes

Eight races across two factions, and every race can be every class.

| Dawn Concord | Ashen Pact |
|---|---|
| Human: +10% experience, +2 all stats | Orc: +8% damage |
| Dwarf: +15% armor, +4% health | Undead: +60% regeneration out of combat, 4% less damage taken |
| Elf: +6% dodge, +8% speed | Minotaur: +12% health |
| Gnome: +15% mana, +3% damage (+8% for non-casters) | Troll: +60% health regen in combat, +3% crit |

Concord characters start in **Brightvale**, Pact characters in **Scorchfield**. Both roads meet in Greywood Forest.

| Class | Resource | Armor | Plays like |
|---|---|---|---|
| Warrior | Rage | Plate | Leap in, bleed, slam, finish |
| Dawnknight | Mana | Plate | Sun-branded melee, a lance of light, healing dawn |
| Hunter | Mana | Mail | Bow from range, wolf companion |
| Rogue | Energy | Leather | Combo points, stealth openers, stuns |
| Priest | Mana | Cloth | Shields, damage over time, self-heals, a stunning bell |
| Stormcaller | Mana | Mail | Thunder spears, a storm pylon, rain heals, thunder mantle |
| Mage | Mana | Cloth | Fire and frost, roots, rift step, meteor |
| Necromancer | Mana | Cloth | Rot, soul drain, a skeleton minion, a bone storm |
| Wildwarden | Mana | Leather | Thorns and starlight, living bloom, ironbark treant form |

Four classes are Embervale's own: the **Dawnknight** (a knight of the first light), the
**Stormcaller** (wind, rain and thunder), the **Necromancer** (bone, rot and a skeleton minion)
and the **Wildwarden** (thorns, starlight and an ironbark treant form). The other five keep their
familiar roles with a few original skills (Skyward Leap, Bola Shot, Pinning Shuriken, Sanctuary
Bell, Rift Step).

Each class has six abilities, opening at levels 1, 3, 5, 8, 12 and 16. They are taught by the
**Class Trainer** in every town (a gold ✦ over the trainer means something is ready to learn),
for gold, like the trainers of old: you start knowing your first ability, and a new one costs
more the later it opens. Abilities whose effect grows with level also come in ranks (opening at
levels 4, 8, 12, 16 and 20); a spell keeps the strength of the rank you trained until you buy
the next one. Training every rank to level 20 costs about two gold. Characters from before the
trainers keep every ability their level had opened, at the best rank that level allows.

Direct damage and heals roll within a range (about 15% either side, so a 24-damage spell hits
for 20 to 28), and descriptions show that range. Casters (priest, mage, necromancer, wildwarden) have a
spell-damage bonus that grows with level, the way weapons grow for fighters.

Four abilities sit on the **skill wheel**, bottom right, around the big attack button; choose
them in the Spells window (`P`) with the 1-4 buttons on each ability.

### Talents

Every level from 2 to 20 gives a talent point (19 in all). Each class has three talent
trees of seven talents in four rows: two open from the start, two that need 5 points in
that tree, two that need 10, and a capstone that needs 13 and changes how the class plays
(Executioner, Seal of Command, Deadeye, Shadowstep, Vampiric Embrace, Elemental Overload,
Presence of Mind, Soul Link, Primal Fury and more). A full tree costs 16 points, so a
character finishes one tree, puts a few points in a second, and only ever has one
capstone. Open the talent window with `T` (or the Talents button, which glows while
points are waiting); **Suggest** spends points along a ready-made build and **Reset** is
free outside combat. Creatures grow a little tougher with level to answer the points a
player has by then. A saved build that no longer fits the trees is refunded on load.

### Loot

Gear comes in six qualities: poor (grey), common (white), uncommon (green), rare (blue),
epic (purple) and legendary (orange). Rare and better gear carries **equip effects** that
help one of your abilities (Fireball deals 15% more damage, Solar Lance's cooldown is
5 sec shorter, Verdant Bloom lasts 3 sec longer, your wolf hits harder...): rare gear has one,
epic two, and legendary gear two plus a proc of its own (a 15% chance on a direct hit to
call down lightning, engulf the target in flame, drain life, and so on). Effects stack
with talents; gear can at most halve a cooldown or cast time.

Bosses drop rare gear in the starting zones, epic gear from the Saltmarsh Coast on, and
legendary gear at the end (Ignaroth sometimes, Commander Vexa and Malgrath always).
Elites always drop a piece, and any creature has a small chance (about one kill in 70) to
drop a rare find, which can be epic past level 7 and, very rarely, legendary past 14. The
character window (`C`) shows your hero in its current gear and a summary of every effect
it grants.

### Bags and the bank

Every character starts with a 6-slot backpack and four empty bag slots. Bags hold 4 to 8
slots depending on where they come from: creatures drop them now and then (bigger ones in
later zones, more often from elites and bosses), each town's merchant sells the bag of its
zone (Small Pouch in the starting towns up to the 8-slot Adventurer's Backpack in Forgeholt
and Frosthearth), and Tailors sew them. Use a bag to put it in a free bag slot; with all
four slots full, a bigger bag replaces your smallest one and its contents move over. A bag
can be taken off once it is empty. Characters made before bags existed are moved to the
6-slot backpack too; whatever no longer fits waits for them in the bank chest.

Every town has a **bank chest** on its street. It is shared by all the characters in the
same browser or app install: put gear and materials in on one character and take them out
on another, in any town.

### Professions

Open the professions window with `O` (or the Crafts button).

- **Gathering.** Buy a Mining Pick or a Herbalist's Sickle from any town merchant (you keep
  them for good, they take no bag slot). Ore veins and herbs grow on most outdoor screens,
  veins also in caves; each grows back 2 minutes after you gather it. Veins sometimes hold
  a gem.
- **Materials.** Five tiers that follow the zones: ore (Copper to Embersteel), gems (Agate
  to Fire Opal), herbs (Dawnpetal to Emberbloom), hides that beasts drop (Rough Hide to
  Wyrmhide), cloth that humanoids drop (Linen to Starweave). Elementals drop ore and
  treants drop herbs.
- **Crafting.** Learn two of Blacksmithing (weapons, shields, mail and plate), Leatherworking
  (leather armor, bows), Tailoring (cloth armor, bags), Alchemy (healing and mana potions,
  elixirs of Might, Stoneskin and Swiftness) and Jewelcrafting (rings, amulets, orbs and
  staves). Every recipe can be made at any of the five tiers: the tier picks the materials
  and the item level, and needs skill 1, 15, 30, 45 or 60. Gear can be made for any class
  (it picks the stats and effects), comes out uncommon with a chance of rare (and of epic
  at the top tier), and carries the crafter's name. Crafting needs a town.
- **Skill** runs from 1 to 100 for every profession and rises as you work tiers that are
  orange (always), yellow (often) or green (sometimes) for your skill; grey is too easy.

## The world

| Zone | Levels | Hub |
|---|---|---|
| Brightvale (Concord start) | 1-5 | Abbey of Dawn |
| Scorchfield (Pact start) | 1-5 | Thornhold |
| Greywood Forest | 5-9 | Hollowmere |
| Saltmarsh Coast | 9-12 | Port Gullwatch |
| Duskfen Swamp | 12-15 | Rookmire |
| Cinderpeak Foothills | 15-18 | Forgeholt |
| Frostspire Heights | 18-20 | Frosthearth Lodge |
| Obsidian Citadel | 20 | final dungeon |

46 screens, 69 quests (kill, collect, gather and delivery quests, plus a boss at the end of
every zone), 31 NPCs, vendors, and stable masters for fast travel between discovered towns.
Bosses telegraph their big attacks: jump over slams, run out of glowing circles.

Leveling is tuned so that doing a zone's quests brings you to the next zone's level.
If you skip quests, hunting creatures fills the gap. When a quest offers a choice of gear,
each reward shows its own stats and a star marks the one that suits your class best (it is
picked for you at turn-in; tap another to change).

## Controls

**Keyboard:** `A`/`D` or arrows move, `W`/`Space` jump, `E` talk/enter/gather, `1`-`4` the skill wheel's abilities,
`R` attack, `Tab` next target, `7`/`8` potions, `C` character, `B` bags, `L` quest log,
`P` abilities, `T` talents, `O` professions, `M` map, `Esc` menu. Click a creature to target it, click again to attack.
Click anyone on the screen to talk to them, however far away they stand.

**Touch:** put a thumb anywhere on the left half of the screen and drag to walk; push up to
jump (or use the jump button). A quick tap still targets creatures and talks to people from any
distance. On the right, the skill wheel: a big attack button with your four chosen abilities on an
arc around it and the potions beside them, plus jump, a target button, and an interact button that
appears near doors, ore veins, herbs and the bank chest. An empty wheel button opens Spells.
Play in landscape.

Character creation offers ten hairstyles (Style button) on top of each race's hair colors.
With full bags, loot and quest rewards land on the ground (marked "Bags full") and wait there,
even if you leave the screen, until you make room and walk over them; a turn-in never fails. A
quest gives exactly the one reward you pick.

## Development

No build step and no dependencies: every file in `js/` is a plain script loaded by `index.html`.

```
js/util.js          helpers
js/data/            races, classes and abilities, talents, items, creatures, world (zones, screens, NPCs, quests)
js/core/            formulas, talents, combat, creature AI, player, quests, game state and saving
js/render/          drawing: characters, creature sprites and animations (anims.js is generated),
                    scenery and painted backdrops, icons, frame renderer
js/audio.js         synthesized effects, ambience and the composed soundtrack (WebAudio)
js/input.js, ui.js  keyboard/touch input and the interface
```

Tools and tests (Node 18+):

```
node tests/data.mjs          world data integrity: every quest, NPC, door and link resolves
node tools/balance.mjs       XP progression per zone using only quest kills
node tools/fightsim.mjs      every class against same-level creatures and every boss
                             (TALENTS=none|0|1|2 picks the talent build; default: each class's main tree)
node tools/autoplay.mjs --race orc --class hunter
                             a bot plays the whole game with the real engine and reports levels per zone
node tests/smoke.mjs         browser test (needs Playwright): plays, opens every window, visits every screen
node tools/build.mjs         bundles everything into one file: dist/embervale.html
```

Art tools (Python 3 + Pillow):

```
python3 tools/slice_sheet.py SHEET COLS ROWS OUTDIR names...   cut a generated grid of sprites into files
python3 tools/anim_batch.py RAWDIR    turn SpriteCook animation sheets (<creature>_<walk|attack>.webp)
                                      into assets/mobs/anim/ and js/render/anims.js; loop ranges for
                                      cycles that start from a standing pose are in tools/anim_loops.json
node tools/anim_heights.mjs           sheet height per creature (tools/anim_heights.json)
```

## Android app

`android/` is a small native app that shows the game full-screen in a WebView. The game files
are copied from the repository root into the APK at build time, so the web and Android versions
are always the same game. Build it with the Android SDK installed:

```
cd android
./gradlew assembleRelease      # -> app/build/outputs/apk/release/app-release.apk
```

The `android` workflow builds it on every change and publishes the APK as the latest release.
Every build is signed with the shared key in `android/keystore/` (see its README) so updates
install over each other.

## Hosting on GitHub Pages

In the repository settings, open **Pages**, choose **Deploy from a branch**, pick `main` and `/ (root)`.
The game will be served at `https://<user>.github.io/<repo>/`.
