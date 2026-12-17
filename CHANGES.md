# Embervale Legends • December 17, 2026

Based on [52f8c89](https://github.com/CreedASui/Embervale-RPG-/commit/52f8c8953bca0bc9bcd7b4b1b6215219761c6cde). The ZIP contains changes only. Extract into a copy of this version beside index.html, preserving folders and replacing matching files. Open index.html and reload. Keep your old folder and saves until you have checked your characters. No save migration is required.

## Heroes and interface

- assets/ui/archetypes.webp and assets/ui/ancestry.webp provide nine class portraits and eight ancestry illustrations for the selector. assets/ui/faces.webp supplies 16 profile heads for the animated rig. All three sheets are included. No additional art is required.
- js/preload.js loads the sheets. js/render/hero.js attaches painted heads to the existing equipment rig and refines stance and movement. Custom features and helmets can switch to the original modular artwork to keep existing looks usable. The difference in style is visible.
- js/data/items.js varies recruit outfit art by class while retaining stats.
- js/render/render.js smooths idle animation, adjusts camera framing on wide screens and spaces labels. js/render/units.js selects the painted profile for default appearances.
- css/style.css restyles creation, panels, HUD, talent controls and small landscape layouts.
- js/ui.js adds portrait selection, appearance controls and motion previews, updates HUD and audio controls, and presents talents by tier with details, prerequisite shortcuts, build previews, switching and rank refunds.

## Skill Tree

- js/data/skilltree.js supplies three mutually exclusive Technique links per class. Learn both skills, equip them, put the target on cooldown, then cast the source. For example, Falling Stars lets Fireball take two seconds off Meteor's remaining cooldown. There is no credit for casts while Meteor is ready.
- js/core/player.js triggers links after successful casts. js/core/talents.js checks prerequisites, reduces remaining cooldown and prevents refunds in combat or when they would invalidate a build.
- tests/links.mjs checks acquiring, using, switching and refunding all 27 links.

## Music and combat

- tools/music/themes.py replaces all 31 arrangements with modal melodies, regional instrument combinations and distinct rhythms. tools/music/engine.py adds instrumentation, fixes chord transposition and raises encoding quality. tools/music/build.py updates music validation.
- assets/music/*.js replaces the 31 recordings in place, including the title, boss, town and outdoor themes. The index is unchanged. Rendered using FluidSynth and MuseScore General. Budget roughly 70 MiB for the music directory. The music loads in parts.
- tools/combat_audio.py synthesizes assets/combat.js, an indexed Opus bank with 82 skill releases and 25 combat sounds. Rebuild with NumPy, SciPy and FFmpeg.
- js/audio.js plays the bank with a synthesis fallback and adds independent score volume. js/core/combat.js signals shield absorption. tests/music.mjs checks audio coverage, decoding and playback.
- tools/build.mjs includes the new artwork and combat bank in the artifact build. Keep the audio files alongside the built game as generated.

## Verification

- Data and zone XP checks passed. 111 screens, 205 quests, 97 NPCs and 119 creature types loaded. Clean-cut checks passed on the three new sheets. Dual builds, racial abilities and links passed.
- Seed 1 fight checks for TALENTS 0, 1 and 2 passed before and after, with identical results including existing difficulty advisories. Standard builds do not exercise optional links. Their endgame balance still needs human playtesting.
- Orc warrior autoplay completed level 30 before and after. The new run took 13h43 simulated with four deaths. Loot upgrades were sparse at levels 7, 15, 19 and 26. Remaining gold was 93g 92s 54c against a target of 20–80g. The baseline also warned about loot and gold. Runs were unseeded, so differences do not establish a trend.
- Chromium wardrobe, legend, angler and music tests passed, with legend and angler rerun individually after timeouts. All 31 tracks decoded. All 107 cues had signal and every ability had an entry. Playback was checked on a sample. Both regular and artifact builds passed.
- Browser layout checks included 960 × 540 and 844 × 390. No native Android build, hardware testing or full manual campaign run.
- Chromium smoke tests passed including touch and file:// checks, with 139 screenshots. An initial dwarf appearance check exposed a missing beard flag, fixed before rerunning. Additional tier navigation checks reached every node across nine classes. A level-30 Mage preview left spending at zero until applying 35 points.
