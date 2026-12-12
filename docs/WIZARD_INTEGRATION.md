# Live wizard art integration

December 9, 2026.

The previous new artwork was limited to `/art-proof`. The shared wizard registry now loads `assets/wizards-v2/{class}.png` for all seven classes. These files are byte-for-byte copies of the packed proof sheets: 128×160 frames, 12 columns, four directional rows. Gameplay draws them at native scale with their feet anchored at (64,154). Collision geometry has not changed.

The main lobby now renders the same sheet through Phaser at 2× integer scale, including idle and click-to-cast frame animation. Selection, party roster and equipment previews use the new registry and frame dimensions. Profile, lobby and combat portraits are extracted from the new sheets. Gameplay cast, hit and death states now use columns 7/9, 10 and 10/11 instead of the old eight-column layout. One-shot states hold their last frame rather than restarting every render tick.

The larger sprites exposed fixed-depth overhead scenery drawing over characters standing in front of it. Decorations and overhead tiles now join the actor Y-sort.

`python tools/art/publish-wizards.py` republishes the packed proof sheets and extracts portraits. The historical asset generator remains a legacy tool and is not used by this path.

Verification: `tools/art/verify-live-wizards.mjs` exercises the actual home and `/dungeon/play` routes for all seven classes. It asserts the new asset path, observes lobby casting and dungeon walking, and writes 14 screenshots plus a report to `artifacts/live-wizards`. Initial run: 7 passed, 0 failed, 0 page errors. A second run follows the scenery-depth correction. Web typecheck and targeted lint passed before that correction; final results are recorded below.

The artwork still has the directional and frame-quality limitations documented in `PIXEL_ART_PROOF.md`; integration does not mean the full art-quality gate has passed. Online multiplayer, party connection flow, the full regression suite and production build have not been rerun in this focused fix. No completed milestone, commit or push is claimed.

Final focused results: Vitest 6 passed / 0 failed; live browser class checks 7 passed / 0 failed with 0 page errors after the depth correction; web TypeScript check passed. The 14 screenshots were recaptured from the corrected build.

## December 11 — size and walking correction

The native gameplay scale above was too large. The shared actor now defaults to `wizardGameplayScale = 0.5`, drawing a 64×80 frame while preserving the foot anchor. This applies to solo and online actors; the lobby continues to explicitly request its larger presentation scale.

Walking now selects the already-drawn stride columns 5/6 with column 3 between steps, at 8 fps. Defense retains columns 2/3/4/3 for up/down, matching the user's report that those directions already worked. Its left/right directions use the stride sequence like the other classes. No sprite images, movement speed or collision shapes were modified. This is a code-only remapping of existing poses, not newly drawn animation artwork.

Per the user's explicit request, no movement input or playback verification was performed for this correction. Movement appearance awaits their manual review. `tools/art/capture-wizard-scale.mjs` captured seven stationary gameplay screenshots, with zero page errors; evidence is in `artifacts/wizard-scale`. Web typecheck and targeted ESLint passed, and the existing wizard unit tests passed 6/6. No full suite, production build, commit or push was performed for this focused correction.
