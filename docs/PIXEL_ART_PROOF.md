# Pixel-art proof gate

Status is **candidate, quality gate open**.

The scene is available at /art-proof. It contains the Fire wizard, a shadow mage, a modular 64-pixel terrain atlas and a PixelFX flame effect. Characters use 128 × 160 frames, nearest-neighbor sampling, binary alpha and a foot anchor at (64,154). The camera uses integer zoom. Movement and combat poses run through Phaser animations.

Fire has four rows in front, back, left, right order. Each row has 12 columns. Idle uses 0–1 at 3 fps, walk uses 2–3–4–3 at 7 fps, run uses 5–6 at 10 fps, attack uses 7–8, casting uses 7–9, hit uses 10, and death uses 10–11. One-shot actions use 7 fps. These short candidate clips require more in-between drawings before production approval.

The enemy has eight poses. Its preview cycle uses columns 0–1–2–3–2–1 at 5 fps. The source staff release overlaps a neighboring cell, so that pose is excluded from playback pending correction.

Run python tools/art/pack-pixel-proof.py to pack the retained source assets. The script uses one fixed scale per source sheet and aligns feet without stretching individual poses. It removes low-alpha matte and tiny disconnected fragments. Terrain is exported with a Tiled JSON tileset alongside its PNG.

A browser capture rendered the scene with zero JavaScript page errors. The web TypeScript check passed. Movement and casting were exercised, with captures under artifacts/pixel-proof. This is not a completed milestone or a full regression result.

The current floor has conspicuous tile boundaries and lacks layered props and architecture comparable to the supplied raid reference. Some character poses have sparse motion and inconsistent limb/staff perspective. Existing production assets and the illustrated lobby still need replacement after this gate passes.

## November 30 roster expansion — still candidates

The proof scene now has selectors for all seven wizards, the original mage candidate, Shadow Overlord, Ghost/Wisp, Flying Skull, Shadow Mage, Corrupted Shadow Guard and Soul Drainer. Hero actions also drive the selected enemy's corresponding pose for inspection; this is a playback harness, not combat AI. The selected wizard uses a class-specific existing PixelFX effect.

New source artwork was generated with the built-in image_gen tool and retained in `assets-source/pixel-proof`. Prompt files are retained beside the sources. No production sprite was replaced by this roster expansion. A second Overlord source correction is saved as `overlord-v2.png` but is not promoted to the packed atlas.

The packer emits 128×160 wizard/elite frames, 256×256 boss frames and 128×128 spirit frames. It never upscales source pixels. Each sheet uses one common scale, binary alpha and nearest-neighbor resampling. `apps/web/public/assets/pixel-proof/manifest.json` records dimensions, frame counts, scale and candidate status. These mechanical properties do not establish artistic quality. Bounding-box centering still needs body-pivot refinement, especially during staff thrusts and death poses.

Known blockers:

- Wizard side-view attack/cast frames sometimes turn toward the viewer. Several walk frames differ too little; run cycles have only two drawings.
- Ice/Wind magic and spirit flames approach or cross source-cell boundaries. Packing cannot reconstruct clipped artwork.
- The Overlord needs a more imposing reference-matched silhouette and fuller attack, summon and death sequences. Rear hood/armor readability needs review.
- The new Shadow Mage is more cartoon-like than the wizard roster; it is not approved as a stylistic match.
- Spirit hover anchors should be reviewed across all directions; binary alpha may remove delicate flame details.
- Lava Imp, Eye Beast, Shadow Bat and Corrupted Minion have not been rebuilt in this pass.
- Environment seams, missing architecture and the illustrated lobby remain unresolved.

Focused browser evidence is written by `node tools/art/capture-roster.mjs` to `artifacts/pixel-proof/roster`. It observes idle frame changes and casting, and captures the actual Phaser scene. It does not verify multiplayer, collision/combat logic, every directional animation, or the full visual quality gate. Full regression/build gates have not been run for this unfinished art pass; no milestone completion, commit or push is claimed.

The November 30 capture completed 10 wizard/enemy combinations, with both idle frames and casting observed in all 10 and zero JavaScript page errors. Twenty current screenshots cover those combinations before and during casting. Web TypeScript validation passed. The first capture attempt failed to resolve an accessible select label; explicit labels fixed it before the successful run. The art quality gate remains failed/open despite successful playback. Coverage was not measured.

Targeted ESLint passed after correcting a browser-global reference in the capture script; the capture was rerun successfully afterward. The Vite process started for this capture was stopped to avoid leaving a port conflict for the user's next development session.
