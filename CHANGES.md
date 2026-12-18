# Embervale Reborn 1.178 • 18 December 2026

Apply these files over Reborn 1.177 at 34eef496dfc68656b45ae0b57124de1133c83b3e. The original VERSION.txt identifies 52f8c89. The separate Android package uses com.embervale.legends, versionCode 179 and the previous signing certificate. Main release channel settings are unchanged.

## Appearance

- assets/ui/faces.webp replaces the 16 face profiles with simpler shapes, reduced shading and clearer eyes. The 1254 × 1254 sheet retains the existing race and body order.
- assets/ui/mantles.webp adds nine painted shoulder ornaments on a 1254 × 1254 sheet. Both generated sheets are included and need no additional art.
- js/render/units.js uses the visible chest item and its wardrobe override. Recruits go without capes. Tier two adds a bronze-trimmed short cape and tier three adds silver trim and a longer cut except for rogues. Tier four introduces a class ornament, larger on epics. Legendary gear gets the largest version.
- js/render/hero.js fits the new face cuts, draws the ornaments, grows shoulder armour and one-handed weapons with gear and reduces early glow. js/render/heroback.js carries the cape and ornament changes into climbing poses.
- js/preload.js and tools/build.mjs support the extra sheet in the game and the standalone web build.
- tests/progression.mjs renders six example outfits per class with a fixed weapon family and checks that a starter chest removes the crest independently of the weapon.

## Verification

Passed data, skills, links, wardrobe, progression and smoke tests, balance check and standalone artifact build. Verified APK alignment, v2 and v3 signatures and all 2,907 packaged web files against the working tree. No physical Android device test. Dedicated fishing, legend and music suites were not repeated this pass.

No XP, stats, drop rates or save schema changes. Item level and rarity determine the visual tier. Some items share artwork and helmets can obscure faces. The comparison uses sample sets including named relics, not guaranteed drops.
