# Milestone 8.9 — Veyra, the Eclipse Wyrm

Open **World Boss → Practice with allies** to see Veyra with nine AI wizards. The same dragon appears in live events. The shrine, terrain, lighting, camera, attack markers, encounter rules and rewards are unchanged.

![Veyra in the Blender studio](../artifacts/veyra/veyra.png)

[Head detail](../artifacts/veyra/crown.png) · [Roar](../artifacts/veyra/roar.png) · [Practice](../artifacts/veyra/practice.png) · [Meteor warning](../artifacts/veyra/meteors.png) · [After impact](../artifacts/veyra/after-cast.png)

## Blender source

Open [Veyra.blend](../assets-source/raid/Veyra.blend) in Blender 5.3.1. The file opens on the **Roar** marker at frame 61. Jump to **Breath** at frame 1 for the resting pose. Press Space to play the five-second loop. The cameras **The Eclipse Wyrm**, **The red crown**, **The wingspan** and **The challenge** frame the body, head, open wings and three-quarter view.

The reference images informed the hooked snout, swept horns, amber eyes, curved teeth, arched neck, overlapping red scales, pale belly plates and ribbed wing membranes. Eleven meshes form an articulated hierarchy. The jaw pivots under the skull and the skull follows the neck. Each wing has a shoulder pivot. The four feet stay planted while the head, jaw, neck, wings and tail move.

The [generator](../tools/veyra.py) uses the [shared Blender mesh helpers](../tools/descent_models.py). This command rebuilds the Blender file and [game model](../apps/web/public/assets/raid/veyra.glb) from the project root. Save hand edits separately before regenerating.

```powershell
& "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --factory-startup --python-exit-code 1 --python tools/veyra.py
```

## In the game

The [World Boss renderer](../apps/web/src/game/island/dragon.ts) loads the compressed model only for the raid. It waits for the model before showing the queue controls. The game uses the joint pivots and the server's attack timer to raise the wings, lift the head, brighten the eyes and open the jaw. Reduced motion keeps the idle pose still and switches directly to the attack pose during warnings.

The export contains mesh geometry, vertex colors and eye emission data. Studio cameras, lights, floor and animation tracks stay in Blender. The game angles the wings toward the overhead camera and adjusts the dragon's material for the shrine's violet light.

## Verification

Blender reopened the saved file and validated 11 meshes, 164,352 vertices, 272,048 triangles, four cameras and six animated objects. The check sampled all 120 frames, verified that the feet stayed fixed and matched the next cycle's first pose to frame 1. A fresh build cleared duplicate timeline markers from the modeling session. The final file has one marker for each pose and opens at frame 61. Its export reproduced the 3,233,396 bytes of compressed geometry from the Blender MCP session. The joint transforms and metadata matched after excluding the live MCP session flag.

Three [Vitest checks](../apps/web/tests/veyra.test.ts) passed with zero failures. They load the actual GLB, inspect the hierarchy and surface attributes, and check the animated poses. The first wing adjustment put a tip below the floor. The final check samples 120 combinations of time and attack charge and keeps both wings clear of the seal.

The [Playwright check](../tests/browser/worldBoss.spec.ts) passed in Chrome. It loads the GLB, joins and leaves the queue, starts practice with ten participants, deals damage, observes meteors, zooms and exits to the lobby. Both the raid and regular Battle Royale passed the initial focused run. The raid passed again after the wing adjustment.

The running development servers held the Prisma library open on Windows. To avoid interrupting those sessions, verification ran in a separate local copy with the locked dependencies and a disposable PostgreSQL schema. All 480 application, package, test and patch files matched the workspace. All five model files in the local production build matched their source assets.

The first combined Chrome run passed 39 of 43 tests. Squad matchmaking, classic combat, account rewards and the four-player expedition failed. All four passed on a focused rerun with the original assertions and timeouts.

Database validation, migration and seed, formatting, typecheck, lint and the production build passed. Ruff passed for the Blender generator. The final run passed 226 Vitest tests across 36 files and all 43 browser tests. The local runner allowed two browser retries. No test needed one. Vite reported chunks over 500 kB. The browser logged graphics warnings during teardown and in the dungeon antialiasing shader, plus a Rapier initialization deprecation warning.

Three further Playwright checks passed against the production build. They verified persistence after a service restart, a four-player expedition and a solo expedition with audio disabled. The combined run finished with 272 passes and zero failures.

## Limits

The verification uses local services. A public event with human players, performance on other GPUs, and deployment remain unverified. Coverage was not measured.

## Git

Based on `4d4a5fc` (milestone 8.8) on `main`. The commit `Model and animate Veyra in Blender for the World Boss raid` targets `origin/main`.
