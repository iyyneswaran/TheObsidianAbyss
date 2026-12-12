# Enemy artwork integration — December 11, 2026

All 12 server appearance identifiers now resolve to the new directional PNG sheets in `apps/web/public/assets/enemies-v2`. The live combat preload and sprite creation paths use the shared `enemyArt` registry; they no longer request the legacy enemy WebP images in `assets/raid`.

## Coverage

- Shadow Overlord and its translucent illusions: 256 × 256 cells, 12 columns × 4 rows.
- Dark Mage, Shadow Guard (including summoned servants), Soul Drainer: 128 × 160 cells, 12 columns × 4 rows.
- Corrupted Minion, Lava Imp, Ghost/Wisp, Eye Beast, Flying Skull, Shadow Bat: 128 × 128 cells, 8 columns × 4 rows.
- Direction order: down, up, left, right. Fixed bottom anchors: 246 / 154 / 118 pixels respectively.
- Ordinary units use scale 0.5, matching the approved wizard scale; the boss uses 0.75. Health bars use per-family offsets.
- Idle, movement, attack/cast, hit, and death use actual Phaser frame animations. Frozen enemies pause animation. Death sprites fade and are destroyed. Boss teleport echoes use the current new-sheet frame.

The four missing common-enemy sources and generation prompts are retained under `assets-source/pixel-proof`. `python tools/art/publish-enemies.py` packs them using nearest-neighbor sampling, binary alpha and fixed anchors, and publishes the six existing replacement sheets. Animation registration and live rendering share the same registry.

## Evidence

- `pnpm test:unit`: 152 passed, 0 failed, 16 skipped (database-dependent tests were not enabled in this run).
- Focused enemy and wizard unit tests: 20 passed (included in the total above).
- `node tools/art/capture-enemy-integration.mjs`: 12 appearances; 48 directional movement checks, 12 attack/cast checks, 12 death/cleanup checks; 0 browser errors; no legacy enemy image requests. These are deterministic staged checks of the production combat renderer, not a multiplayer battle simulation.
- `tests/browser/enemy-art.spec.ts`: real browser team creation, online dungeon loading, all 10 unique enemy textures loaded, and a server-staged boss encounter. Uses the existing isolated test database/harness, with screenshots.
- Full workspace typecheck, lint, formatting check and production build passed. A direct web-only build initially used stale shared-package output; the normal root build rebuilt dependencies and passed. A later concurrent Prisma generation hit the Windows DLL lock; rerunning after the browser servers exited resolved it.
- Full browser regression suite and coverage measurement were not run for this focused art fix. No completed-milestone commit or push is claimed.

Screenshots: `artifacts/enemy-integration/army-front.png`, `army-down.png`, `army-up.png`, `army-left.png`, `army-right.png`, `army-casting.png`, `online-entrance.png`, and `online-boss.png`. The JSON report records the staged renderer checks and requested asset URLs.
