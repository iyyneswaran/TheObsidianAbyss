# Dungeon environment rebuild

December 9, 2026 — work in progress, reference-quality gate remains open.

The user confirmed detailed pixel art using the second village reference for rendering and both references for environmental depth. The setting remains dark gothic stone, lava and violet crystals.

## Implemented

- Retained generated masters in `assets-source/environment`: basalt floor and eight modular architecture objects. These were created with the built-in image_gen tool.
- Packed floor and architecture textures with nearest-neighbor sampling, transparent object silhouettes and Tiled-compatible `.tsj` tilesets under `apps/web/public/assets/environment`.
- Added shared Phaser environment rendering to the actual dungeon scene and the art-proof scene. Floor tiles follow contiguous positions in the source atlas instead of randomized individual squares.
- Replaced old wall rendering with modular stone wall strips and selected pillars/crystals based on existing solid cells. Actor depth sorting remains tied to ground contact position. Removed the static illustrated raid-court overlay from the boss arena renderer.
- Preserved map data, collision geometry, enemy logic and progression. The scene renderer is shared by solo, classic co-op and expedition routes, but the online routes have not been exercised for this change.

## Evidence

`node tools/art/capture-environment.mjs` captured the assembled proof room, live solo dungeon and solo dungeon after movement input. Final capture: 3 screenshots, 0 JavaScript page errors; 381 architecture objects reported in the solo map. Screenshots are in `artifacts/environment`, with `report.json` recording the capture result. Web TypeScript validation and targeted ESLint passed. These are focused checks, not full gameplay or regression validation. Coverage was not measured. The Vite process started for capture was stopped afterward.

## Remaining work

The generated floor still shows texture-repeat boundaries. Wall corners and staggered boundaries need purpose-drawn transition modules. Some wall strips create visibly abrupt joins. Prop placement is currently rule-based and needs room-by-room composition. Existing small obstacles, lava edges, banners and torches still need harmonization with the new architecture. The art-proof shadow mage still has unrelated pre-existing frame artifacts.

Five-zone visual differentiation, multiplayer performance and complete room-by-room traversal remain unverified. This is not a completed milestone. No commit or push is claimed; the full mandatory milestone checks have not been run.

## Rebuild

Run `python tools/art/pack-environment.py` from the repository root. This packs source art; it does not generate new drawings. The floor uses 32px tiles, the prop atlas uses 160px cells with a foot anchor at y156, and modular wall strips use 32×96 cells. Runtime textures use the game's nearest-neighbor rendering configuration.

## Generation prompts

Floor: a continuous, seamless-intended overhead field of irregular purple-grey basalt paving; quiet stone faces, narrow mortar, chipped edges and restrained cracks, controlled pixel clusters and even upper-left lighting; no large symbols, props, vignette, perspective or text. The generated repeat boundary still requires correction.

Architecture: transparent 4×2 modular pixel-art kit, containing gothic pillar, pointed arch, ruined horizontal wall, stone stairs, violet crystal cluster, brazier, fallen pillar/rubble and runic altar; consistent three-quarter overhead projection, dark purple-grey stone, selective warm highlights, clean silhouettes and separate cells. The source pillar touches the sheet's top edge, which needs correction before final asset approval.
