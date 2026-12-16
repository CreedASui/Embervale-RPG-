<div align="center">

# Embervale Legends

**A hand-painted, side-scrolling fantasy RPG for the browser and Android.**

Quest across eleven zones from level 1 to 30, master one of nine classes, gear up from village blades
to legendary arms, storm the Obsidian Citadel, then follow the rift to the sky-islands of Starfall Reach
and take the airship down to the Starscar Dunes.

[**Download for Android**](../../releases/latest) · [Play in the browser](#play) · [Screenshots](#screenshots) · [Features](#features) · [For developers](#for-developers)

<img src="docs/screenshots/town-abbey.jpg" alt="The Abbey of Dawn, the first town of Embervale" width="100%">

</div>

---

## Play

| Platform | How |
|---|---|
| **Android** | Download `Embervale-Legends.apk` from the [latest release](../../releases/latest) and open it to install. Fully offline, landscape, no permissions; updates install over old versions and keep your characters. |
| **Browser** | Open `index.html` in any modern browser, or host the repository with GitHub Pages ([below](#hosting-on-github-pages)). Progress saves automatically. |

Works with keyboard and mouse on desktop and with touch controls on phones and tablets.

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/greywood.jpg" alt="Greywood Forest"><br><sub><b>Greywood Forest</b> — moss-backed bears on the ledges of Mossy Hollow</sub></td>
    <td width="50%"><img src="docs/screenshots/bridge.jpg" alt="Brigand's Bridge"><br><sub><b>Brigand's Bridge</b> — bandits hold the river crossing</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/port.jpg" alt="Port Gullwatch"><br><sub><b>Port Gullwatch</b> — a harbour town on the Saltmarsh Coast</sub></td>
    <td><img src="docs/screenshots/wreck.jpg" alt="Wreck of the Valiant"><br><sub><b>Wreck of the Valiant</b> — drowned sailors and a sunken hold</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/scorchfield.jpg" alt="Bonewind Gulch"><br><sub><b>Scorchfield</b> — the bone-strewn Bonewind Gulch</sub></td>
    <td><img src="docs/screenshots/cinderpeak.jpg" alt="Cinderpeak Foothills"><br><sub><b>Cinderpeak Foothills</b> — magma elementals beside the lava river of Lavaflow Ridge</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/frostspire.jpg" alt="Frostspire Heights"><br><sub><b>Frostspire Heights</b> — ice elementals and frostbound skeletons</sub></td>
    <td><img src="docs/screenshots/world-map.jpg" alt="Map of Embervale"><br><sub><b>World map</b> — every zone, town and dungeon</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/starfall.jpg" alt="Starfall Reach"><br><sub><b>Starfall Reach</b> — skyrays and starhorn stags among the floating ledges</sub></td>
    <td><img src="docs/screenshots/skyhaven.jpg" alt="Skyhaven"><br><sub><b>Skyhaven</b> — the airship port above the clouds, reached through the rift</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/character-creation.jpg" alt="Character creation"><br><sub><b>Character creation</b> — eight races, nine classes, two builds, twenty hairstyles, horn styles for minotaurs, a dozen beards and moustaches</sub></td>
    <td><img src="docs/screenshots/talents.jpg" alt="Talents"><br><sub><b>Skill Tree</b> — five tiers of skills, upgrades and passives, one key passive per hero, two saved builds</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/character.jpg" alt="Character sheet"><br><sub><b>Character sheet</b> — your hero in the gear they wear</sub></td>
    <td><img src="docs/screenshots/professions.jpg" alt="Professions"><br><sub><b>Professions</b> — an alchemist brewing a one-hour stat elixir</sub></td>
  </tr>
</table>

## Features

**A world to explore.** 93 painted screens across eleven zones, each with its own town, quests,
creatures, music and ambience, ending in a boss and a dungeon. Signposted side roads lead off the
main path to extra maps with their own creatures and quests. One creature on a zone's side
maps is worth a quarter more experience than its level says: an unmarked hunting ground to find.

**Things happen.** Out in the field a swarm now and then rushes in: five or six of the map's own
creatures, frail and soft-hitting, each worth most of a kill, with a bonus for the last. And
rarely a Glint Goblin skulks on a map with a sack of loot. It does not fight; hit it and it runs
in bursts, and it slips away after half a minute. Caught, it drops a fat purse, a rare piece or
better for your class, materials and potions. Stable masters offer fast travel
between discovered towns. On a high ledge the view rises with the hero, so nobody
stands under the health bar, and the sky goes on above the painted backdrop.

**The sky above.** Stand or jump on a top ledge and the view looks over the upper edge of the backdrop.
What it finds there is painted: each of the 30 backdrops that carry a second tier of ledges (the
eleven zones' roads, their side roads, the caves, the Citadel's gates, and so every Rift room) has
its own scene continued upward (`assets/bg/<name>_up.webp`): the sunset's clouds climb on over the
savanna, the canopy closes over the forest and the jungle, the cavern's roof hangs with more
stalactites, the Citadel's vaults rise into the dark, the aurora and the stars go on over the
tundra and Starfall. Each was outpainted from the top of the backdrop itself with SpriteCook and
cut with `tools/backdrop_up.py`, which lines the two paintings up and fades the new one out
across the backdrop's first rows where they agree best, so there is no seam to find. Only the
current screen's is held in memory; while it loads, or on a backdrop without one, the top melts
softly into the sky's own colour, and a painting that lands late fades in over it. Towns, lairs and fishing spots are flat and never rise that far.

**Ledges to climb.** Painted platforms hang over the wild screens in a different shape on every map
of a zone (a causeway, a summit, stairs, an arch, a broken span...). The jump is quick and low, about
half a tier, so the ledges are climbed by their ropes: a rope, vine or chain hangs from every one down
to the floor, or onto the ledge it stands over, clear of doors, townsfolk, spawn points and whatever
stands on the floor. Hold Up at one (or, out of a fight, jump at its foot and your hero climbs on up by
itself; your hero turns to it, cape, shield and weapon on their back), step off onto the ledge at the
top, drop back through, and deal with the creatures
that live up there: every ledge has at least one, and they climb the ropes too. A broken span too wide
for the jump has a rope on each side. A yellow name marks a passive creature you can walk past (it fights back only if you strike it); a red name attacks on sight, but only from close by and only what stands on its own footing: a creature on the floor ignores you on a ledge overhead, a pack answers a call only from its own ledge, and area spells strike one level. Ore and herbs grow on them too: a map has at most two nodes, on the floor or on any ledge, and each moves to a new spot when it grows back. A creature fighting you gives up the chase when you step onto another ledge or climb away (bosses never do).

**Nine classes, eight races.** Two factions, the Dawn Concord and the Pact, each with its own
starting zone. Every class has its own resource, a four-slot skill wheel and a **Skill Tree**.
The Skill Tree has five tiers (Basic, Core, Technique, Mastery, Key Passive), and a tier opens once
enough points sit in the tiers below it (5, 10, 15, 17). Every ability is a skill node: a hero learns it
there from its level on (the first ability is known from the start), and up to four more points make it
stronger (8% more damage and healing each, or more of what a utility skill does). Two points in a skill
open its two upgrades, each with its own painted icon, and the hero picks one: Crushing Blow or Keen
Blow, Searing Fireball or Swift Fireball; Switch trades one for the other without a reset. Points come
one per level plus one for each new ability, so a hero who learns every skill it uses keeps all the passives
it had. The Mastery tier holds three deep skills, one per branch; their first upgrade is the old mastery
that changes how they play (Squall Line turns the Thunderhead into a window of instant, free Lightning
Bolts, and with Locust Queen a Plague Swarm leaps on when its host dies). Passives still belong to the
class's three branches, and the first points change play too: Static Build-up turns Nature hits into a
free instant bolt, Pinned Prey marks a target for a sure critical strike, Marrow Splinters drives a Bone
Lance through every enemy fighting you in a line, and the skill wheel lights up an ability whose next cast
is instant. A hero holds one Key Passive, and each branch asks for a choice between two passives before it.
The trainer in town no longer teaches skills: it sells ranks 2 and up of the skills a hero has learned.
The Ready-made buttons spend the free points along a build for one branch, and every hero keeps two builds,
each with its own wheel, to swap between outside a fight. Old heroes keep every skill they had trained;
their other points come back to spend in the new tree, and the reset is free.

**Make your hero.** Race and class sit on the left, the hero stands on a dais in the middle under a
plate that names the pick, its role, its faction and its racial traits, with what the class does written
on the ground below, and the look sits on the right as a column of rows, each showing its value between
two arrows: body, skin, hair colour, hairstyle (horns for a minotaur) and facial hair. Facial hair has
twelve styles, from stubble and a handlebar moustache to mutton chops and braided or forked beards; a
new hero starts with the race's own (a full beard on a dwarf man, a bare face on everyone else). Any
body can wear any style; a minotaur's muzzle skips the five that need a bare lip or cheek. The beard is
drawn in every view, moustache over the mouth and long beards swaying as the hero moves, and Random
rolls it too (a beard for most dwarf men, clean-shaven for most women).

**Action combat.** Melee swings, ranged shots and cast bars. A weapon's swing is two strikes, each for
half its damage, so a blow lands about every second (a pair of daggers every third of a second) at the
same damage a second; a chain of blows runs chop, rising cut, thrust, each with its own blade smear and
a small step into the enemy (a greatsword or greatmace is swung with both hands on the grip: raised over
the back shoulder, brought down through the target with the front foot planted, or swept up from behind
the back foot, and a landed blow shakes the screen a little). Every skill has its own move
(`js/data/moves.js`): a leap that arcs onto the target, a slam that jumps and lands in a painted quake,
a spin whose blades leave ribbons round the hero (nothing else drawn over the body), a dash that kicks up dust, a lunge, a hop back, a kneeling prayer,
a two-handed push for a bolt; the skill's hit and effects go off at the move's impact, a cast holds the
gathered pose and fires the moment the bar fills, and a press during a wind-up is queued; creatures telegraph their big attacks
on the ground (a red circle for a slam, a red lane for a charge, a red ring at its feet for a bash)
so you can jump, step out or step back (a creature rooted as it winds up a charge cannot rush; the
jump is low but quick, and clears a slam, a charge or a shockwave for as long as it ever did, a
moment after touching down included), and
every big blow leaves an opening: a charge that meets nobody leaves its creature stumbling. Only one
creature of a pack winds up a special at a time, a stun or a root never chains on the hero, no
creature drops its slam on a hero its own root holds, and a boss's summoned servants crumble when it
falls. Bosses carry a gold guard bar under their health: stuns, fears, roots, snares, interrupts and
critical blows wear it down instead of breaking their moves, and a broken guard staggers the boss
for a few seconds. An orange cast bar can be stopped; a grey one cannot, so move. At half health (at
two thirds and one third for Malgrath and Vhalor) a boss shifts, untouchable for a moment, and
fights on with a signature move of its own: a shockwave along the floor to jump, rings falling about
you to step between, a sweep across its front to get behind, or a storm with a calm eye at its feet
to run into. Pets for hunters and necromancers, a totem for the Stormcaller, a treant form for the
Wildwarden. Blows land with weight: the world
holds still for an instant on a hit, creatures recoil and flash, and damage numbers stack instead
of piling up, even over a bunched pack. A tap a moment early (in the last third of a second of a cast or a cooldown) is kept
and fires as soon as it can, its button ringed in gold; a jump pressed just before landing, or
just after stepping off a ledge, still counts; and after a kill the hero turns to the nearest
creature still in the fight (one on its own footing first) and keeps swinging if it is in reach.

**Encounters.** Some creatures carry an affix, named in gold over their health bar: Cinderstep
leaves a burning trail behind it, Stormcalled calls three lightning strikes that chase you (keep
moving), Rimebound drops three frost rings to step between, Warded gathers a golden shell (stun it
while it gathers) and shrugs off harm for three seconds, Bloodthirsty heals from the blows it lands,
Swift moves and strikes faster, and a Kincaller calls two copies of itself once. Every rare has its
own, gleaming creatures from level 6 roll one, the Citadel's guards on Heroic carry one, and from
Rift tier 3 one creature in each room is a champion with a guard bar, more health and more affixes
(a second at tier 8, a third at tier 14) that pays two extra shards. Camps mix their kinds: a bandit
lookout, a seer or a hexer stands beside the fighters and joins their fight, healers mend whichever
ally is hurt worst (a green line shows whom; interrupt it), and a fleeing creature runs to its camp
for help instead of anywhere. When you fall, the death window shows what killed you in your last six
seconds, grouped by creature and blow, each with a short hint (jump the slam, step out of the ring),
and in a lair you can rise at its entrance instead of the nearest town.

**Loot that matters.** Five quality tiers up to legendary - and every legendary is one of a
kind: seventy-two named pieces, each with its own spread of stats, its own strike of power and
its own share of Spell or Attack Power (Mountainfall, a great mace heavy with Strength; the
Athame of Unspoken Names, a caster's dagger; the Fang of the Hollow Moon, a rogue's), beside
the twenty-seven relics of the talent trees. Gear effects and procs, one-handed
and two-handed weapons with distinct swing speeds, shields and orbs, two ring fingers, Spell Power
on caster gear and Attack Power on fighter gear (what is held in the hands carries twice the
Spell Power), painted item art (sixteen more one-handed looks arrived with dual wielding), and gear
that shows on your character piece by piece: better helms gain plumes, then horns, wings or
feathers; pauldrons grow and sprout spikes or fins; breastplates are engraved and set with
glowing stones; and a rare or better chest piece comes with a cape for every class.
What creatures drop rises with the land: grey, white and green pieces in the first lands, only green ones up to
the Cinderpeak, and from there on only rare finds, twice as often. A long dry spell ends in a sure
rare find (one ordinary kill in about 100 brings one early, one in 50 later, never more than 180 or
90 apart), cut to better what you wear, and so are three in four of the rare finds from level 10 on: a piece is
weighed for every slot you use and the find is the one that betters its slot the most, so an empty
slot or an old piece draws it and it is not spent on boots no rare could better. It is made at
your own level when the creature stood a level or two below you, and a weapon comes for the hand
you fight with (a two-hander for a two-hander). Potions are a find rather than a
wage: quests give a potion or two of each kind, and the town merchants and alchemists keep you supplied. The
talent effects on a hero's own finds name a talent they have learned four times in five; one for a
talent not learned shows grey and counts for little toward the upgrade arrow. Talents keep their
full cut of a cooldown or a cast time; gear, and the ranks it lifts a talent by, can at most halve
what they leave. Held up against what
you wear, a piece gives its verdict first (an upgrade for your build, or weaker), then the ring it
would replace and the effects gained and lost. A two-hander is held up against the weapon and the
shield or off-hand piece it takes off together; a one-hander that only beats your second weapon is
called an upgrade for your off hand and compared with that one. At a turn-in a tap on a reward
chooses it and shows its card beside the window. Quest gear can come out finer for a hero: uncommon
turns rare one time in ten in the first lands, one in four in the middle ones and one in two late,
and rare turns epic one time in ten. A quest's offer leans to the talents you had when you took it,
and stays as shown until you hand it in. A legendary or a
set piece you already have, worn, in your bags or in the bank, is passed over while others remain.
A find shows its worth before you touch it: an uncommon piece glows, a rare one sends up a short
beam, an epic a tall pulsing one that glitters, a legendary a column of light to the top of the view
with a burst as it lands. Rare and finer pieces lie on the ground as their painted icon, an epic or
legendary waits a moment before it is picked up, and an upgrade for you carries a green arrow.
Bosses, elites, rare creatures, glint goblins and Rift caches spray their loot one piece after
another. What you pick up flies into your bags, the purse counts up, and a quest turned in rolls out
rings of gold. Quest items come with a rising chance: every kill without one makes the next
likelier, and none takes more than twice the kills it should (one that drops 35% of the time never
more than six).

**More to do.** 120+ quests (kill, collect, gather, delivery and bosses), daily bounties with
double experience (each town's Bounty Warden posts two of up to four hunts, new ones at midnight
and at noon), bags and a shared bank (one tab of 30 slots,
five more to buy for 3 to 100 gold, once for all characters, and room for gold to pass between them), and seven professions (mining, herbalism, blacksmithing,
leatherworking, tailoring, alchemy, jewelcrafting) that climb to skill 120 across eight material
tiers, from Copper Ore and Dawnpetal up to Rimesilver, Obsidium and Starmetal ore,
Frostlily, Ashveil and Starblossom herbs, and the hides, cloth and gems of the frozen heights, the
Citadel and the sky-islands. High-tier recipes add greatswords and warmauls, warbows, signets and
pendants, the Mountainheart Flask and bigger bags. Alchemists also brew five stat elixirs (Brawn, Grace, Vigor, Insight, Serenity) that raise one main stat for an hour of play, beside a battle elixir. Your hero swings the pick at a vein and crouches to cut a herb with the sickle. A node yields one to three materials; gathering
and crafting give experience, and top-tier crafted gear keeps growing with your skill.

**After the story.** At level 30 the game opens up instead of ending:

- *The Rift.* Riftwarden Ysolde keeps a gate on a terrace west of Skyhaven. A run is three rooms
  of creatures echoed from the lands, then the echo of one of their bosses, against a
  clock. Every room is sealed until it is cleared. Each tier raises health and damage (steeply up
  to tier 8, where a hero in dungeon epics stands, then mostly health, so that the last tiers ask
  for a class set, Legend ranks and empowered pieces rather than for luck) and, from
  tier 2, adds modifiers that change with the day: Hastened, Bulwark, Savage, Swarming, Volatile
  (the slain burst a moment after they fall) and Molten Ground (rift fire wells up under your
  feet). The cache at the end pays Rift Shards and an epic; clearing a tier opens the next, up to 20.
  The higher the tier, the likelier the cache holds a legendary instead (34% at tier 20), a piece of
  your class set (80% from tier 16) and a relic (42% from tier 18).
- *Par, medals and the ledger.* The clock stops when the echo falls and is held against a par of
  six minutes, the same at every tier: inside it a bronze medal, inside three quarters silver,
  inside half gold. Silver opens two tiers at once and gold three (a tier passed over gives no
  first-clear bonus); par never holds anyone back, since any clear opens the next tier. The
  picker shows each tier's best time with the class and name of the hero who set it, its medal
  and your medals in all, and the clock under the zone name turns gold or silver while that
  medal is still in reach. A hero new to the Rift starts at half the highest tier any of your
  heroes has cleared. Deeds: Swift Echoes I-III (gold on 5, 10 and 20 tiers), a medal on every
  tier (the title the Punctual), and clears of tiers 12, 15 and 20 (the title of the Deepest Echo).
- *Empowerment.* Every cache leaves three attempts to empower worn gear, kept until used. An
  attempt raises one piece a rank, each rank adding 3% to its stats (at least a point), armor and
  weapon damage, up to rank 10. An attempt keeps the odds of the tier whose cache left it, and the
  best are rolled first (rank n is sure from tier 2n + 2, 80% at tier 2n, 40% and 15% one and two
  tiers below, 5% further down), so the last ranks need tiers 18 to 20 and a low run for a medal
  never spoils attempts from the top. The window opens after the cache, and again from the opened
  cache or Riftwarden Ysolde. At the gate the Rift can be stoked for gold (4 gold plus 80 silver
  for every tier: 12 gold at tier 10, about the cache's own coin) for a fourth attempt; a run cut
  short by a reload or a closed app gets the fee back. Ysolde carries a piece's ranks to a new one
  of the same kind for 10 Rift Shards, so an upgrade never throws ranks away; ranks travel with a
  piece, so one passed through the bank can carry them to another of your heroes.
- *Legend ranks.* At level 30 experience is no longer thrown away. Kills, quests, bounties and
  the Rift's creatures (5% more for every tier) fill a Legend bar shared by all your heroes, shown
  where the experience bar was: a rank takes 15,000 experience and 500 more for each rank after,
  up to rank 50, and past the last every 25,000 is paid out as ten Rift Shards (more with
  Fortune). A bounty at level 30 pays as one of Starfall Reach's, about half a rank, in whichever
  town it is taken. Each level-30 hero spends the ranks its own way in the Chronicle's Legend
  tab, on four tracks of up to 15 ranks: Might (+1% damage and healing a rank), Vigor (+1%
  health), Precision (+0.4% critical strike chance) and Fortune (+2% Rift Shards and Rift cache
  gold). Fifty ranks fill three tracks and part of a fourth; points come back out for free, out
  of combat and outside the Rift (where Fortune would otherwise be put on just for the cache).
  Fortune's fraction of a shard is kept until it makes a whole one, so it adds up on small
  grants too.
- *Heir's Boon.* Once one of your heroes has reached level 30, creatures give every hero below 30
  40% more experience, which takes about a quarter off the road to 30. Quests, gathering,
  crafting and fishing pay as before, so the story keeps its pace; the experience bar and the
  creation screen say when it is on.
- *The Heroic Citadel.* The Obsidian Citadel's gate offers a second, harder run of its halls at
  level 30, once a day for a full reward.
- *Class regalia and gems.* The Riftwarden trades shards for five-piece class sets (Ironvow,
  Dawnsworn, Windstalker, Nightveil, Lightbinder, Thunderbound, Spellwright, Gravecall, Thornroot)
  with a two-piece and a four-piece bonus. Rare and better gear can carry sockets; jewelers cut
  raw gems into Bold, Deft, Stout, Bright and Calm stones to set in them, and a Jeweler's Setting
  adds a socket to a piece that has none.
- *Renown.* Kills, quests and bounties raise your standing with the town of the land you are in
  (Stranger, Wayfarer, Friend, Trusted, Champion); the town's own enemies (bandits, raiders,
  cultists and their like) count three times. Renown belongs to the player: all your heroes
  share one standing with each town, and the road to Champion is long (9000 renown). The standing and the way to the next one show
  under the zone name. Each town's quartermaster sells by standing, with a heading for every
  standing that says how much renown is still missing:
  cut gems, a larger bag, recipe scrolls, settings, the town's standard to carry on your back,
  and a signet ring at the top.
- *Rare creatures and a world boss.* A named rare elite prowls one map of every zone (a side
  map where the zone has them), and Voidmaw the Star-Eater sleeps in a crater off Comet's Wake.
- *Gleaming creatures.* About one ordinary creature in 250 comes into the world as its gleaming
  self: larger, more than twice as tough, sparkling, and named (Whitepaw the Young Wolf,
  Silkmother the Greywood Spider; 86 kinds in all). It waits where you saw it until it is
  felled, and leaves a rare or epic piece, a fat purse and four kills' worth of experience.
  The bestiary marks each one you have found, and eighteen deeds follow the hunt.
- *The Chronicle.* 161 deeds in nine categories and a bestiary of 115 creatures, shared by all
  your heroes. Deeds award points (2,535 in all), titles shown with your name, and auras; filling
  a creature's bestiary page makes you hit that kind a little harder. A deed for each class taken
  to level 30, and The Nine Paths for all of them (the title of the Nine Paths and the Twilight
  Aura), reward the alts. Points buy rewards as they add up: the Frostflame, Gilded, Sea-glass,
  Garnet and Amethyst Auras at 150, 300, 500, 750 and 1,000 points, and the titles the
  Chronicler, Keeper of Deeds and Keeper of the Chronicle at 1,300, 1,650 and 2,000; the Rewards
  tab shows the way to the next. The later auras are the first three in other colours.
- *Fishing and cooking.* Every zone but the Amberfall Wolds has a quiet fishing spot off one of its roads, painted in
  the zone's own look and free of creatures: a jetty, an angler who sells rods, worms and
  lures, a drying rack and a cooking fire. Each spot asks for a Fishing skill (1, 1, 15, 30,
  45, 60, 75, 90). Cast, hook the fish when the float dips, then stop the marker in the green
  band: once for a common fish, up to four times for a trophy; three misses snap the line.
  Each water holds four fish of its own (40 in all), plus junk, sunken chests and bottles.
  Cooking is free to learn and turns fish into grilled fish, stew and feasts, which give a
  half-hour buff. The Chronicle has a fish page with counts and record weights.
- *Companions and mounts.* Thirteen small companions drop from rare creatures, bosses, the
  world boss, Rift caches and fishing, and follow whichever hero you call them with. Five
  mounts (two from stable masters for 5 gold at level 10, one for Rift Shards, one from Voidmaw, and a
  Fernclaw Runner raised from the egg in a Thunderfern Basin quest) carry
  you half again as fast out of combat and out of doors. Both are kept by all your heroes.
  Swift Riding, a hero's own lesson from a stable master at level 25 for 75 gold, makes every
  mount run three-quarters again as fast; a hero who rides hears of it on reaching 25. The stable
  shows a Buy button for what you can buy now and says what is missing for the rest.
- *Wardrobe.* The look of every piece of gear your heroes have owned is kept for good. The
  Wardrobe tab of the character window puts any of them over what you wear: armour your class
  can wear, and weapon looks only over a weapon of the same type. Helms can be hidden.
- *A look for every step of the climb.* Weapons, shields and off-hand pieces have 287 painted
  looks, 171 of them new, sorted into five tiers. What a piece looks like follows its level and
  its quality: a new hero's hatchet is plain wood and iron, steel and trim come with the middle
  levels, rare pieces look a tier finer than their level, epics are always of the fourth tier,
  and the fifth belongs to legendaries. Each of the 35 named legendaries has a painting of its
  own, and three of them a second one for one class that finds them (a Dawnknight's Last Oath
  is the winged blade); 11 more legendary paintings wait for legendaries yet to come, so 276 of
  the looks are in play today. A piece keeps its look for good, the looks of a tier are worn evenly, and a name picks
  the look where it can: an Emberforged blade burns, a Frostbitten one is rimed, and a shield or
  off-hand piece is called what it shows (a Tome is a book, a Lantern a lantern). In the hand
  the first four tiers are plain; a legendary carries a small light of its element, and candles,
  lanterns and orbs in the off hand shed their own; a resting bow glows only faintly, and sparks
  and motes are smaller on short blades. Tall kite and tower shields stand taller in the hand than
  round ones, so each covers about as much of its bearer. The sparks of epic and legendary weapons now
  sit on the weapon. The Wardrobe keeps every look already collected.
- *Painted armour.* What a hero wears is painted, piece by piece, on the same drawn and animated
  body: helmet or hood, pauldrons, cuirass or robe, sleeves, vambraces, gauntlets, cuisses, greaves
  and boots, as matched sets for cloth, leather, mail and plate. How fine a set looks follows the
  item (`lookTier` in `js/data/items.js`, from its level and quality): starting gear is patched
  cloth and dented iron, rare gear is ornate, epics are exotic, and only a legendary wears flame,
  starlight or storm. Gear in the two painted styles of the icons has sets of its own from the
  middle levels on (starweave and plumeweave cloth, wildhide and raptorhide leather, stormscale and
  hornback mail, embersteel and sunstone plate), so later gear is spread over several outfits.
  On top of those, every armour type has more plain outfits of its own at each tier (`KIT_MORE` in
  `js/render/herokit.js`: moss and russet robes, tanned hide and laced leather, ringmail and red
  tabards, padded iron and scrap plate, and so on up to frost, verdant, sun and molten legendary
  sets), so each type is worn as at least three different outfits on every tier below legendary
  and two on it. A piece picks among them by its own number, so they come up about equally often
  and the same piece looks the same on every load; a piece found before they were added keeps the
  outfit it had, and the recruit's clothes stay one matched set. The chest leads the outfit: the
  hero's other pieces of the same armour type and look tier are worn in the chest's outfit (the
  legs lead with no chest), so a hero is dressed in one matched set and a new chest brings a new
  look; a look chosen in the Wardrobe keeps its own outfit. Every set is painted to hug the
  body only a little thicker than it, and a piece painted thicker is worn a size smaller, so no
  chest bulges.
  Every race wears them at its own size (a dwarf's and a minotaur's are a bigger cut of the same
  pieces, never stretched, and an orc's, a dwarf's or a minotaur's chest stays close over a lean
trunk, so a broad hero looks strong rather than padded), horns come through the crown of any helmet and long ears through hoods
  and beside caps, and hair shows under caps and circlets. The Wardrobe keeps a plain and a fine
  look of the same icon, and each outfit of it, apart (a small swatch in its corner shows which outfit a look is), and marks how fine each is with pips. The sets are in `assets/kits/`, cut and checked by
  `tools/build_kit.py` (`--check`), and placed by `js/render/herokit.js`.
- *Key bindings.* Every keyboard action can be rebound from the game menu (two keys each);
  the hints on the skill wheel and menu buttons follow. An arrow folds the row of menu buttons
  away.
- *A real pause, and comfort.* The game menu pauses the world (creatures, cooldowns, auras, the
  Rift's clock), and the game opens it by itself when the phone or the tab goes to the background
  or the notification shade comes down; on a phone the menu button opens it even mid-fight. Its
  settings add Screen Shake and Reduce Motion (the interface's pulses and the story's pans hold
  still and the shake drops to 40%; it starts on where the device asks for less motion). An ability
  out of range wears a dashed red ring, not a colour alone. On a phone with a camera cutout or
  rounded corners the HUD keeps clear of them while the world still fills the screen.
- *Always know where to go.* Under every tracked quest a dim line points the way, worked out
  from the world itself: ◆ here, or ← → to the next screen, ⤓ into a cave, ⇥ through a door,
  with the place it leads to and how many screens away it is (and ✈ a town you know, when
  travelling there saves the walk). On a phone the tracker shows the three quests that matter most
  (ready to hand in, then work on this screen, then the nearest), steps back in a fight, and an
  objective's line pulses as it ticks. The quest page says where each objective is found. The map
  marks ◆ where your quests' work is, ! where a quest waits and ? where one is handed in; at
  level 30 the experience bar's place goes to a pill naming the next thing to do (the Rift, the
  Heroic Citadel, the Rift's next tier) that opens the map on it. The end of the story is shown once.
- *One level-up moment.* A level gained shows once, over every window: the level on a parchment
  ribbon, what it raised, and as pills what it brought (talent points, training, new quests).
  Notices have tiers: a fallen boss or an epic find stays longest and is never pushed out by an
  objective's count, which counts on in one line. HUD buttons over the hero or the target fade so
  the fight shows through them.
- *Made for the thumb.* The touch buttons meet a physical size: jump, the potions, the portal and
  the interact and target buttons are bigger and spaced so that none touches another, a window's
  close button and the small buttons take a wider tap, and the portal and mount buttons step aside
  in a fight, where neither can be used. Large Controls (a phone setting) makes the skill wheel and
  the touch buttons a tenth to a fifth bigger, more on a small screen. A refused press shakes the
  button that was pressed (the resource bar flushes red when it runs short), mashing it only
  ticks, and the buzzer sounds at most once in 1.5 seconds. A cooldown of 4 seconds or more pings
  a gold ring from its button as it ends, with a soft bell from 15 seconds. Vibration (in the app,
  or in a phone browser that can) gives a light tap for a press, a firmer one for a refused press,
  a heavy one for a big blow or a stun on the hero, and a confirm for a quest handed in, a level or
  a fallen boss; the app uses the phone's own touch feedback and needs no vibrate permission.
- *Tips at the moment.* The welcome is short (the quest marks and the keys); the rest stays under
  Controls & Help in the menu. A new hero gets one-line tips the first time each thing comes up:
  the first quest (its tracker glows), creatures a quest needs, a better piece of gear, low health
  in a fight with a potion at hand (its button glows), a rope to climb. One shows at a time, for
  five seconds of play, each once; heroes who played before the tips came get none.
- *Safe saves.* Progress saves on its own, and a copy of the last good save is kept beside it, read
  back if the save itself is ever damaged. A save that fails (storage full or blocked) says so on
  screen, with the time of the last one that held, and keeps trying until one goes through. A hero
  opened in a second tab or window takes over there, and the first one stops saving and says so.
- *Relics and mastery.* 27 legendary relics, one per talent tree, change how one ability
  works (it echoes, splashes, heals you, resets its cooldown or marks its target); they drop
  from Rift caches and the last bosses. Trees that used to fall behind have a mastery bonus
  per point spent in them, so every tree can finish the story and climb the Rift.

**Hand-painted art.** Backdrops, creatures, NPCs, buildings, items, spell and talent icons and
the interface were generated with [SpriteCook](https://spritecook.ai). Every creature and pet has
painted walk, attack and death animations, and road signs are painted per zone (bleached wood and a skull on the savanna, driftwood and rope on the coast, charred timber over lava rock on the volcano, snow caps on the mountain, star crystals in the sky, maple leaves and a lantern in the wolds), and every townsperson has a slow 16-frame idle animation of their own (feet planted, only a small gesture: a glance aside, a scratch of the head, a hand to the chin), played frame by frame, once, with a rest of eight to sixteen seconds before the next. Spells
cast painted, animated effects: fireballs and bone lances in flight, lightning and holy light
crashing down on the target, wards and auras around the caster, storms and traps on the ground.
The game menu and its settings (sound, music, volume, comfort) use a painted interface kit of their own.

**Spells that wrap, charge and land.** A heal, a ward, a buff or a form is never a picture laid over
the body: painted ribbons of light, leaves, droplets, runes, feathers and shards circle whoever is
affected, the far half of each turn passing behind them. A spell with a cast time charges over a
painted circle of its school lying flat under the caster (sun, star, flame, snowflake, moon, bone,
storm, vine, arcane star), turning and brightening as the cast fills while motes lift off its rim;
the release rolls the circle outward. Bolts drag a short ribbon of light and leave motes in their
wake; where they land there is a quick painted flash of their element, a shock ring and debris thrown
back along their path. Area bursts and whatever rises out of the ground to seize a target are drawn
behind the fighters with only a faint veil in front, so a pose or a wind-up is never hidden, and a
ground effect shows its true reach as a breathing ring with small things rising along it. Creature
casters and healers use the same circles. **Fewer Effects** in the settings (Reduce Motion implies it)
keeps the circles, flashes and rings and drops the motes, debris, ribbons, recurring wisps and soft
glows. A phone that falls below about 25 frames a second in a fight thins its effects the same way on
its own, and brings them back once it has kept a quick pace for a few seconds; the setting is untouched.
**Graphics: Low, Medium, High.** The settings (the game menu and the character screen) choose how
sharply the world is drawn. High, the default, is the full picture at up to twice the page's pixels;
Medium draws at up to one and a half times them and thins the weather; Low draws at the page's own
pixels, with no weather and as under Fewer Effects. Whichever is chosen, the same work is kept cheap:
the hero's breaths, steps and standing blows are drawn once and then copied (each blow kept frame by
frame, trimmed to what it covers, within a memory budget set by the setting), the hero's painted
finish is laid on in a single pass, names over heads are kept as small pictures, and a hit flash or
the ash of a creature crumbling is a kept tinted copy of its painting rather than a canvas filter run
again on every frame (the costliest thing the game drew, many times a plain copy). The canvas is opaque.
**Dressed and living zones.** Every zone and town stands in painted decoration of its own
(`js/data/decor.js`, `js/render/decor.js`): flower clumps, mossy stones and a wayside shrine in the
meadows, drowned posts and lanterns in the fen, basalt and charred trunks under the volcano, leaf piles, gourds
and hayricks in the autumn wolds, market stalls, wells and lamp posts in the towns, placed by rule from the screen's id (the same on every
visit) in two depth layers and always clear of townsfolk, doors, chests, ropes and ledges. Around it
the scenery moves (`js/data/life.js`, `js/render/life.js`): butterflies and bees keep to the flowers,
sparrows, crows and gulls sit on stones and posts and take off when you come near, squirrels dash
and sit in the wolds, bats cross the
caves, will-o-wisps hover by the barrow stones, fireflies blink over the swamp, crabs work the sand,
frogs hop, a fish leaps where there is water, leaves, petals, ash and embers drift, snow gusts blow
past, chimneys smoke, banners flutter, lanterns and braziers flicker, and grass leans in the wind and
bends when you run through it. All of it is scenery (nothing can be targeted or picked up), a screen
holds at most 34 moving sprites, and Reduce motion in the settings stills it.

**A recorded soundtrack.** Every zone, town, dungeon and boss fight has its own theme, written out
note by note and played by a sampled orchestra and folk band: recorders, fiddles, bagpipes, lutes and
mandolins, strings, brass, choir, harp, and frame drums, taiko and timpani. The dance tunes and marches
have a beat to nod along to (jigs in the harbour and the village tavern, a maqsum under the savanna's
reed, war drums on the volcano), the crypts and the snow stay hushed. In combat a drum layer joins the
zone's theme in time and leaves after the fight. Ambience and spell effects are synthesized live in
code. Hits, swings and landings never repeat at one pitch, a run of pickups climbs, your own killing
blow rings, and fanfares play in the key of the music, which dips under them.

## The world

| Zone | Levels | Town | Ends with |
|---|---|---|---|
| Brightvale (Concord start) | 1–6 | Abbey of Dawn | Mudpaw Burrow |
| Scorchfield (Pact start) | 1–6 | Thornhold | Sandscale Den |
| Greywood Forest | 6–10 | Hollowmere | Crypt of the Lost |
| Saltmarsh Coast | 10–14 | Port Gullwatch | Sunken Hold |
| Amberfall Wolds (between the coast and the fen) | 12–18 | Lanternfold | Heart of the Old Amber |
| Duskfen Swamp | 14–18 | Rookmire | Drowned Temple |
| Cinderpeak Foothills | 18–22 | Forgeholt | Furnace Depths |
| Thunderfern Basin (off the Ashen Road) | 18–24 | Canopy Watch | Hall of the Basin King |
| Frostspire Heights | 22–24 | Frosthearth Lodge | Citadel Approach |
| Obsidian Citadel | 24–25 | — | Malgrath the Undying |
| Starfall Reach | 25–30 | Skyhaven | Vhalor, the Eclipse King |
| Starscar Dunes (by airship from Skyhaven) | 25–29 | Mirrorwell | Sarqal the Sandcoil |

Thunderfern Basin is a side country: a lost jungle crater of great lizards reached by a trail
off Cinderpeak's Ashen Road, with 22 quests of its own, an elite in the Shrieking Roost and
Tyrannox, the Basin King, behind a door that needs the Sun Key.

The Amberfall Wolds are a second road from the coast to the fen: autumn hill country where the
lanterns of Lanternfold have gone dark and a witch-coven taps the Old Amber for its sap. A cliff
path climbs from Saltspray Cliffs and the coven's own track comes up from Hag's Hollow; Harbormaster
Quill's "Lights in the Hills" leads the way. 16 quests, Mother Sallow in the Tapping Cellar, and
Hearthorn, the Bleeding Stag, in the Heart of the Old Amber, behind witch-iron that only her
death opens: a stag as tall as the fen's wyrm that stamps the ground, charges, bellows and, at
half health, brings the Old Amber's leaves down in falling rings. Stable masters list and price the
towns in the order of the road, so Lanternfold sits between Port Gullwatch and Rookmire.

Starscar Dunes is a golden desert under the cloud-sea, reached by the airship at Skyhaven's dock.
From the oasis town of Mirrorwell the road runs over the Glasswind Dunes, through the glowing
Starscar crater and the Windcarved Arches to Halimar, the Buried City, where the Duskhand raiders
dig for fallen stars. Its 16 quests follow the stolen starglass to the Sunken Observatory, which
opens once its lenses are found, and to Sarqal the Sandcoil coiled inside. Sarqal slams its
coils (step out of the red circle), lunges from under the sand, breathes glass (interrupt it or
get away), calls up starsand elementals, and at half health raises a sandstorm whose only calm is
the eye at its feet. The last quest carries the freed Lodestar's light up to Stargazer Ilyra.
Lizards dash over the sand, crows sit on the boulders and sand blows across the view. A path
from the crater leads down to Starwell Spring, a clear pool where an old star once struck, and
Old Ashkel, who died of thirst a hundred paces from it, fishes there still.

The road to level 30 is measured by playing the whole game with each of the 27 talent trees,
three seeded runs apiece (tools/scorecard.mjs): a bot that takes every quest in order and grinds
until its level matches a quest's creatures reaches level 30 in about 14 hours of game
time with the median tree, and every tree within about a twentieth of that, healers and tanks
included (a player who reads, explores and shops takes longer: tools/balance.mjs models about 18
hours). Quests and creatures carry most of it; each
herb or ore node is worth a couple of kills of experience, and crafting and daily bounties add
more, so gathering as you go through a zone keeps your professions in step with your level.
The first levels come every few minutes and ask a little more each time, with no sudden step,
up to level 7. Each tree's pace is evened out by a small damage trim or boost, set by the tree that
holds most of a hero's points (spare points elsewhere buy talents, not pace); a trim comes in as
the tree's points build up and is whole by the row that teaches its spell, so a new hero fights at
full strength, and a trimmed caster pays as much less mana for a spell, so it fights its trim out
rather than sitting it out.

## Classes

| Class | Role | Armor | Weapons |
|---|---|---|---|
| Warrior | Melee, tank | Plate | Swords, axes, maces, greatswords, two-handed maces, shield |
| Dawnknight | Melee, healer; weapon blows restore mana | Plate | Maces, swords, greatswords, two-handed maces, shield |
| Hunter | Ranged, pet | Mail | Bows |
| Rogue | Melee, burst | Leather | Daggers, swords, maces; a second one in the off hand |
| Priest | Healer, caster | Cloth | Staves (two-handed), or a mace, dagger or sword with an orb |
| Stormcaller | Hybrid, totems | Mail | Maces, axes, shield; two-handed maces and staffs |
| Mage | Caster | Cloth | Staves (two-handed), or a sword, dagger or mace with an orb |
| Necromancer | Caster, pet | Cloth | Staves (two-handed), or a dagger, sword or mace with an orb |
| Wildwarden | Hybrid, shapeshifter | Leather | Staves (two-handed), or a mace, dagger or sword with an orb |

**Rage and mana from blows.** A warrior builds Rage from its own blows and from every blow a
creature aims at it: a steady amount, at most once a second and more for a crushing blow, counted
before armor and shields, so a blow that is dodged or soaked still feeds it and a well-armored tank
is never starved. A Dawnknight buys its spells with its weapon: every swing that lands restores mana
in step with the weapon's speed, and Bulwark's Plated Faith adds mana from the blows it takes.

**Pet masters.** A hunter's wolf and a necromancer's skeleton are a help in any build. In the pet
trees (Beastbond, Bonecraft) they become the build: the first talent lends the pet a share of its
master's Attack Power or Spell Power and, while the pet lives, takes most of the master's own
damage away, so the pet deals more than two thirds of the damage, holds the enemies on itself and
runs its prey down. Gear still counts, since the pet strikes with its master's power.

## Controls

| | Keyboard and mouse | Touch |
|---|---|---|
| Move / jump | `A` `D` or arrows, `W` or `Space` | Drag anywhere on the left half; push up to jump |
| Drop from a ledge | `S` or `↓` | Pull the stick down |
| Climb a rope | Hold `W`/`↑` or `S`/`↓` at the rope (or `Space` at its foot, out of a fight); `A`/`D` lets go, `Space` leaps off | Hold the stick up or down at the rope, or tap ▲ at its foot; push sideways to let go |
| Attack / abilities | `R`, `1`–`4` | Attack button and the skill wheel |
| Target | Click a creature, `Tab` for the next | Tap a creature, or the target button |
| Talk, enter, gather | `E`, or click anyone on screen | Tap anyone on screen, or the interact button |
| Potions | `7` `8` | Potion buttons |
| Town portal (back to the zone's village, out of combat) | `9` | Portal button beside the potions (hidden in a fight) |
| Windows | `C` character, `B` bags, `L` quests, `P` spells, `T` Skill Tree, `O` crafts, `Y` deeds, `M` map, `Esc` menu | Top bar |

---

## For developers

No build step and no dependencies: every file in `js/` is a plain script loaded by `index.html`.

```
js/util.js          helpers
js/data/            races, classes and abilities, talents, items, creatures, world (zones, screens, NPCs, quests)
js/core/            formulas, talents, training, combat, creature AI, player, quests, game state and saving
js/data/legend.js, js/core/legend.js, js/render/legend.js, js/ui_legend.js
                    the level-30 systems: renown, gems and sets, the Rift, rares, deeds and bestiary
js/render/          drawing: characters (hero.js side view, heroback.js the climb from behind), sprites and animations (anims.js is generated), scenery, icons, frames
js/audio.js         synthesized effects and ambience, and the soundtrack's player (WebAudio)
tools/music/        the soundtrack: themes.py (every theme's melodies, chords, band and grooves) and
                    engine.py (MIDI, a sampled orchestra through FluidSynth, mixing, seamless loops);
                    python3 tools/music/build.py writes assets/music/<theme>.js (Opus)
js/input.js, ui.js  keyboard/touch input and the interface
assets/             SpriteCook art (asset IDs in assets/spritecook-assets.json)
android/            the Android app (a full-screen WebView around the same game files)
```

**The loading screen.** Before hero selection the page shows a painted loading screen (`#boot` in
`index.html`, `js/boot.js`, the painting `assets/ui/loading.webp`, and `loading_hd.webp` on large screens) with the title, a bar and a tip that
changes every few seconds. It is there to do real work: a browser decodes a painting the first time it
is drawn, on the game's own thread, and on a slow phone a backdrop costs a fifth of a second and a
creature's animation sheet a twentieth, which used to show as stalls on every new screen. `js/preload.js`
draws the paintings of the first minutes once while the bar fills, most needed first: the interface,
the saved heroes' armour, the backdrop behind hero selection, the hero's screen and the screens next
door (backdrop, ledges and landmarks, sky, creatures, townsfolk, decoration), the spell effects of the
classes on the roster, the rest of the hero's zone and the two starting zones, and the first two armour
tiers. The bar fills by what has really come (in the single-page build first by the bytes of the art
packs fetched) and by what has been decoded; while the page itself is still arriving a light runs along
the empty bar. A decoded painting takes width x height x 4 bytes, so the work stops at a budget by the
device's memory (`PRELOAD_MB`: 80 MB up to 2 GB, 144 MB up to 4 GB or when the browser does not say,
224 MB above), and the screen hands over as soon as the budget is spent; everything past it is decoded
when first drawn, as before. The screen never stays more than 8 s from the page opening
(`PRELOAD_MAX_MS`), or 5 s without progress, except for what hero selection shows at once (its backdrop,
the dais, the first hero's armour: up to 15 s): a slow phone hands over with the most needed part done,
and the small paintings left are decoded in idle time. The game itself waits under the loading screen,
so the work has the thread to itself. After the hand-over the rest of the world's art streams in a few
files at a time, and what the player reaches first jumps the queue: a screen entered brings its own and
its neighbours' creatures and scenery forward, a hero stepping into the world their spell effects. In
the single-page build the first art pack holds the armour and the two starting zones and is asked for
while the page is still arriving; the loading screen waits only for the packs that hold its list, and
the others (the spell effects first) come one at a time after it. The loading screen's own style and
markup come first in that page, so it paints before the rest of the page has arrived. Reduce Motion
stills the bar, the gem and the tips.

Tests and tools (Node 18+):

```
node tests/data.mjs          world data integrity: every quest, NPC, door and link resolves
node tests/smoke.mjs         browser test (Playwright): plays, opens every window, visits every screen
node tests/legend.mjs        browser test of the level-30 systems: renown, gems, sets, the Rift, rares, deeds
node tests/music.mjs         browser test of the soundtrack: every recording decodes, fight drums join and leave, the band stands in
node tools/balance.mjs       XP progression per zone using only quest kills
node tools/fightsim.mjs      every class against same-level creatures, packs of three, every boss (with the
                             median boss fight against its 35-60 s target, then again with no potions) and every
                             land's rare a level under it
                             with no potions (TALENTS=0|1|2 picks a tree, armed and played as tools/spec.mjs says;
                             SEED=n makes the tables repeatable; DPS=class,level, PETS=class,level and
                             MANA=class,level measure one class, PACK=n fights n creatures at once there and in
                             TRACE=class,creature,level[,creature level]; POTIONS=n sets the potions carried, 3 by
                             default; ONLY=normal,pack,boss,rare,mana runs just those tables; TUNE='RANK.boss.hp = 4'
                             tries a number in the game's own scope without editing the data, here and in autoplay;
                             it ends with a full mana bar at level 30 for every mana tree; --check fails a lost
                             fight, a boss a tree never beats without potions or wins fewer than 3 of 5 times with
                             them, or a Thunderhead, Starweaver or Lightbearer bar that runs dry in under 20 s,
                             and CI runs it for all three trees; packs and rares below their marks are listed)
node tools/fightsim.mjs with RIFT=tier,epic|set|max[,class]   every tree through the Rift at a tier; RIFT=scan,...
                             finds the highest tier each tree clears inside par, against the targets
node tools/autoplay.mjs --race orc --class hunter   a bot plays the whole game and reports levels per zone
                             (--tree 0|1|2 plays one talent tree with its own skills and weapons; it ends with
                             a LOOT and ECONOMY ledger: upgrades when they fell, dry spells, gold by source and
                             sink, the purse on reaching every fifth level, the level at which a mount and
                             Swift Riding could be paid for, potions; --shop buys a mount and Swift Riding, --bands fails a run out of band,
                             --boon plays an alt with Heir's Boon; --seed n, or SEED=n, plays the same game every
                             time, and the last line is the run as JSON)
node tools/scorecard.mjs     every tree plays the game with 3 seeds (81 whole games, 4 at a time: half an hour
                             to some hours, by the machine), then a
                             card per tree against the median tree: time, deaths, rest for mana, and the lever its
                             time points at (--class, --tree, --seeds, --out DIR --resume)
node tools/build.mjs         bundles everything into one file: dist/embervale.html
```

Art tools (Python 3 + Pillow):

```
python3 tools/slice_sheet.py SHEET COLS ROWS OUTDIR names...   cut a generated sprite grid into files
python3 tools/anim_batch.py RAWDIR    bake SpriteCook animation sheets (<id>_<walk|attack|idle|death>.webp)
                                      into assets/mobs/anim/ and js/render/anims.js
node tools/anim_heights.mjs           sheet height per creature and NPC (tools/anim_heights.json)
```

### Android

The game files are copied from the repository root into the APK at build time, so the web and
Android versions are always the same game.

```
cd android
./gradlew assembleRelease      # -> app/build/outputs/apk/release/app-release.apk
```

The `android` workflow builds and publishes the APK as the latest release on every change to
`main`. Builds are signed with the shared key in `android/keystore/` so updates install over each other.

### Hosting on GitHub Pages

In the repository settings, open **Pages**, choose **Deploy from a branch**, and pick `main` and
`/ (root)`. The game is then served at `https://<user>.github.io/<repo>/`.

---

<div align="center"><sub>Embervale Legends is an original game: its world, characters and art are its own.</sub></div>
