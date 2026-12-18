# Embervale Reborn 1.177 • 18 December 2026

Incremental patch against the embervale-reborn branch at 1b5f296eca4a401d7cf26075326d123e168d0b7e, originally based on 52f8c89. Apply over Reborn 1.176 only. The Android APK is self-contained. It uses the project signing key and com.embervale.legends, versionCode 178. The upstream update check still points to the main release channel.

## Characters and gear

- assets/ui/faces.webp replaces the previous portraits with 16 profiles, using the game's bandit and goblin paintings as references. assets/ui/locks.webp and assets/ui/beards.webp add separate hairstyles and facial hair. All requested art is included.
- js/render/units.js keeps the profile selected across hair, skin and equipment changes. js/render/hero.js caches coloured layers after the sheets load, fits hair and beards, and draws headgear on top. The existing animated body, climbing view, horns, stubble, buzz cuts and mohawks still use procedural parts. Large hair can be hidden by headgear.
- js/render/herokit.js resolves each armour slot from its own item. Explicit wardrobe overrides still win. Items can share art. Jewellery remains stat-only.
- js/preload.js loads the new sheets and resolves each slot independently. tools/build.mjs embeds them in the single-page build.

## Phone interface

- js/ui.js and css/style.css show the next objective with direction, count and number of additional quests. Tap it to open the log and pin or unpin one quest. The pin is stored with the quest. Combat hides the direction row. The race icons use the actual character renderer. Gear and Wardrobe have a Turn around button. Skill ranges and contact requirements are shown in the interface.

## Skills

- js/core/player.js allows a repeat cast during the last 350 ms for spells without an individual cooldown. Immediate offensive pulses with no enemies conserve resources. Melee checks reach again on impact. Losing the target during a wind-up no longer pulls an idle enemy automatically. Nightstep keeps its stealth.
- js/core/combat.js checks direction for frontal skills, anchors rain to the target floor and prevents Grove Sanctuary and Dawnwall from applying through another ledge.
- js/data/classes.js aims Volley Burst at the target and nearby enemies in front. Skyfall Chain chooses the next target from the last enemy struck.
- js/data/deep.js tightens frontal attacks and delayed strikes, places Duskfang on the target's footing and keeps Tidal Surge from pushing bosses or knocking foes off ledges. Tempest Blades now describes its actual weapon multiplier.
- tests/data.mjs updates the queue fixture with an enemy in reach and checks each slot against its own appearance. tests/skills.mjs runs every ability through the actual cast and impact paths with test enemies, then checks direction, empty casts, repeat input, stealth, chain jumps, lost targets and floor separation.

## Checks and limits

- Data, zone balance, links, dual builds, racial abilities, 82 releases and focused combat assertions passed. Browser wardrobe and artifact build passed. Touch checks at 844 × 390 covered customisation, a five-quest journal, pinning and both sides of an axe and shield outfit.
- Seed 1 fight checks passed on trees 0, 1 and 2. Some encounters still have low win rates, including a level 5 Rogue fighting three wolves. Orc Warrior autoplay reached level 30 with one death before and after. The later run reported too few upgrades at level 15 and about 95 gold left against the 20–80 target. These are unseeded runs. Simulation checks preceded the final cross-floor adjustment, covered separately by a focused test.
- APK signature schemes v2 and v3 and alignment verified. Compared all 2,906 packaged game files byte for byte to source. No physical Android device test or manual full campaign. The game still uses the project's shared signing key, intended for hobby builds.
- Chromium smoke suite passed with 139 screenshots. Quest pinning and the latest gear control were also verified in a separate phone-sized Chromium run.
