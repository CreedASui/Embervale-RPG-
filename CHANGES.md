# Embervale Reborn 1.179 • 18 December 2026

Apply these five files over 1.178 on embervale-reborn at 4ccbf56aef3d09d21673efb1217c156ffec12bac. Original VERSION.txt base 52f8c89. The separate APK uses com.embervale.legends, versionCode 180, and the same signing certificate.

## Character fit

- js/render/hero.js gives painted shoes exclusive use of the foot. A missing sheet still gets a complete drawn boot. The painted sole sets the ankle position and the greave follows the knee and ankle, with a small overlap to hide the seam. Shortening the rotating cuff keeps the top of the boot from swinging out of the greave. Two-handed characters plant their feet farther apart. The chest fits a narrower rib cage, preserving belt height. Shoulder pieces follow the upper arm from a lower attachment point. Tall pieces have a height limit.
- js/render/herokit.js reduces the standard shoulder width allowance from 9.2 to 8.5 body units.
- js/render/heroback.js adjusts chest width, shoulder height and guard size in the climbing pose.
- tests/progression.mjs checks both painted feet and greaves, their joins through six poses, and standing foot separation. It retains the existing nine-class gear progression checks.

## Checks and scope

The progression test passed for 64 sheets across six poses and 54 example outfits. Data, skills, links, wardrobe, gameplay smoke and standalone web build checks passed. APK alignment, v2 and v3 signatures and all 2,907 packaged web files verified. No new art needed. Equipment rules, stats, save format and combat timing are unchanged.

No physical Android test. The joint checks sample race and body combinations and do not cover every mixed outfit or every frame. The dedicated angler, music and legend tests were not repeated.
