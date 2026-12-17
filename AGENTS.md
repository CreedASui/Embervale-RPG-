# Working on Embervale Legends (for any AI assistant or person)

Read this before changing anything. The owner works on this game with more than one AI assistant
(Claude and ChatGPT), so every change has to fit what the others did and come back in a form that
can be checked and merged. README.md describes the game itself; this file is the working method.

## The game in one paragraph

Embervale Legends is an original side-scrolling fantasy RPG in plain JavaScript and HTML canvas:
nine classes, eight races, five zones, levels 1 to 30, a Skill Tree per class, gear, professions,
an endgame Rift. It runs in a browser (`index.html`) and as an Android app (a WebView around the
same files, built by GitHub Actions). There is no framework, no bundler and no npm install.

## How the code is put together

- Every file in `js/` is a classic `<script>` loaded in order by `index.html`, between the
  `<!-- build:scripts -->` markers. They share one global scope: a function declared in one file is
  visible in all the others. There are no imports or exports.
- A new script must be added in three places: `index.html` (in the right order),
  `tools/load.mjs` (`DATA_FILES` for data files, so the Node tests load it) and nothing else:
  `tools/build.mjs` reads the list from `index.html`.
- `js/data/` is data (classes and abilities, talents, the Skill Tree in `skilltree.js`, items,
  creatures, zones, quests). `js/core/` is rules (combat, player, talents, training, quests,
  saving). `js/render/` draws, `js/ui.js` is every window, `js/input.js` keyboard and touch.
- Saves live in the browser's storage. A change to what a hero stores must keep old saves loading:
  add a migration (see `migrateSkillTree` in `js/core/training.js` for the pattern) and never
  delete a field an old save relies on without converting it.
- In Node tests, top-level `const`s are not properties of the loaded game object; tests read them
  with `lexical(G, 'NAME')` from `tools/load.mjs`.

## Rules the owner has set (all of them stand)

1. **Original game.** No names, places, characters, spells or art from World of Warcraft or any
   other existing game.
2. **Art is painted with SpriteCook, never drawn in code.** Do not draw sprites, icons, portraits
   or backdrops with canvas code, and do not stretch, stitch or recolour existing paintings to
   fake a new one. If a change needs new art, describe each image (name, size, what it shows) in
   your notes; the owner generates it with SpriteCook. Moving or resizing an existing painting's
   placement (e.g. the `adj` values in `tools/kits.json`) is fine.
3. **Images in circles fill the circle.** Interface stays centred and clean; no makeshift layouts.
   Check phone size (844x390) as well as desktop (960x540).
4. **Pacing:** a whole game takes about 15 hours for the bot. Do not raise level requirements,
   do not make death cost anything, do not lower the platforms (ledges), and never make the
   Thunderhead's mana worse.
5. **Balance changes are measured, not guessed.** Run the fight simulator and the bot (below)
   before and after, and report both.
6. Do not put personal details (names, e-mail addresses) in code, commits or files.
7. The Android signing key in `android/keystore/` is committed on purpose; leave it there.

## Running the game

Open `index.html` in Chrome or Firefox (double-click works), or serve the folder:
`python3 -m http.server 8000` and open `http://localhost:8000/`. `node tools/build.mjs` writes a
single-file copy to `dist/embervale.html`.

## Checks (Node 18+; browser tests also need `npm i playwright` and `npx playwright install chromium`)

Quick, run after every change:
```
node tests/data.mjs                     data and rules: quests, NPCs, doors, Skill Tree, saves
node tools/balance.mjs --check          XP per zone
python3 tools/clean_cut.py --check      no stray pixels around painted sprites (needs Pillow)
```
After gameplay or balance changes (these are what GitHub runs on every push):
```
for t in 0 1 2; do SEED=1 TALENTS=$t node tools/fightsim.mjs --check; done
node tools/autoplay.mjs --race orc --class warrior --quiet --check     (a bot plays the whole game)
```
More rules checks (Node only):
```
node tests/dual.mjs             node tests/racial.mjs
```
After interface changes (browser tests, Playwright; screenshots go to tests/shots or OUTDIR):
```
node tests/smoke.mjs [OUTDIR]   node tests/wardrobe.mjs [OUTDIR]   node tests/legend.mjs
node tests/angler.mjs           node tests/music.mjs
```
If you cannot run some of these where you are, say exactly which ones you did not run. Do not
claim a check passed unless you saw it pass.

## How to hand work back

The owner merges work from several assistants, so return it in this form:

1. **Only the files you changed or added**, at their same paths (a zip of just those files, or a
   unified diff / `git diff` patch against the version you were given). Do not send the whole
   game back, and do not rename or reformat files you did not need to touch.
2. A **CHANGES.md** next to them with:
   - what you changed and why, file by file;
   - which checks you ran and their results, and which you could not run;
   - any new art needed (name, size, description) for the owner to generate with SpriteCook;
   - anything you were unsure about or left unfinished.
3. Keep each piece of work small and about one thing. Two small hand-backs merge more easily than
   one large one.

The version you were given is the commit named in `VERSION.txt` at the top of the folder (if the
folder has one); say it in CHANGES.md so the merge starts from the right place.
