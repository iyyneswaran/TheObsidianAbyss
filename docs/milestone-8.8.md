# Milestone 8.8 — The Obsidian Abyss in 3D

## Play

Choose **3D Dungeon** from the lobby after signing in. The route is `/descent`. It opens a private four-wizard party. Friends press **P** in their own dungeon and enter the host's six-character code. AI allies fill unused slots and take over when someone leaves. Joining preserves the replaced ally's health and cooldowns. Combat continues while the party menu is open.

| Control                     | Action                                    |
| --------------------------- | ----------------------------------------- |
| WASD, Shift, Space          | Walk, sprint, jump                        |
| Left click or hold          | Capture the mouse and cast bolts          |
| Mouse, right drag or arrows | Look and aim                              |
| 1, Q, E, R, F               | Arcane bolt, Nova, Blink, Aegis, Starfall |
| Esc, P                      | Release pointer, open party menu          |

Defeat the bridge sentinel and both wisps, climb the stairs and pass through the seal. Survive the Shadow Overlord's marked attacks in the throne room. The run ends when the Overlord falls or all human players fall. Choose **Play again** to restart with the same party. The [game guide](../game_info.md#3d-dungeon) lists each spell and its mana cost.

## Construction

Choose a class with **Change Wizard** before entering the dungeon. All seven use the same five spells here. Each has a distinct hat, shoulder pieces, staff head and embroidered cloak. The Fire Wizard carries a flame in a gilded cage. Ice carries a cluster of crystals. Lightning has a forked bolt, Earth has a growing branch, Healer has a radiant sun, Wind has a spiral and Defense has a geometric ward.

The bridge sentinel carries a shield and guards two floating wisps. The Shadow Overlord has its own hovering body, an antlered crown, a spiral staff, a casting orb and a torn mantle that moves with the boss. Three.js animates the joints during movement, casting and hits. The same cloth deformation runs in the main and shadow passes. The renderer reads the painted metal and emission masks independently of the base colors.

The game server runs the simulation at 20 Hz. It handles gravity, elevation, gate and obstacle collisions, ability costs, AI, hit detection and party handovers. If a held basic attack and a spell arrive within the same simulation tick, the spell takes priority.

## Blender source

Open [Court.blend](../assets-source/descent/Court.blend) in Blender 5.3. The scene selector switches between **The seven orders** and **The Shadow Court**. Each character has its own collection of articulated meshes. The figures were built in Blender 5.3.1 through MCP. The browser loads the exported GLBs with Three.js and Meshopt.

Run the following from the project root to rebuild the character GLBs and Blender file from the generators. Save any hand edits to a separate file first.

```powershell
& "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --factory-startup --python-exit-code 1 --python tools/descent_models.py
```

[Shared mesh tools and studio](../tools/descent_models.py) · [Wizard generator](../tools/descent_wizards.py) · [Enemy generator](../tools/descent_shadows.py)

## Visual review

![The seven wizard classes in Blender](../artifacts/descent/wizards.png)

![The Fire Wizard confronts the Shadow Overlord in the browser](../artifacts/descent/throne.png)

[Overlord and sentinel](../artifacts/descent/overlord.png) · [Bridge](../artifacts/descent/bridge.png) · [Gorge](../artifacts/descent/gorge.png) · [Casting](../artifacts/descent/battle.png) · [Co-op](../artifacts/descent/coop.png)

## Verification

Blender reopened both scenes from disk. A separate factory-startup rebuild reproduced all three character bundles, including the mesh buffers, joint transforms and surface attributes. The live session adds an MCP status flag to the scene metadata. The standalone export omits that flag.

Vitest passed 223 tests in 35 files with zero failures. The tests decode all seven wizard hierarchies, compare hat, staff and cloak geometry, and exercise locomotion, casting and defeat. The simulations cover collision, jumping, input expiry, spell priority, cooldowns, targeting, handover and the complete boss encounter. The integration test uses Fastify, PostgreSQL and real Colyseus clients to fill a four-player party, reject an extra member and check AI takeover.

The first focused Chrome run exposed an overshoot when testing keyboard aim and a lost spell during continuous fire. The test now fine-tunes the heading with right drag. The server preserves the queued spell. Both scenarios passed on rerun. One checks that a Lightning Wizard can join a Fire Wizard and leave the party. The other plays through the throne room, wins and restarts.

A separate Playwright walkthrough passed for all seven classes with zero failures. For each class it selected the wizard in the lobby, entered the 3D Dungeon, checked the portrait, captured the view from behind the wizard, cast Aegis and returned to the lobby. The seven views confirmed that the staff heads and embroidered crests distinguish the classes from the player's camera.

The first project-wide Chrome run passed all 43 tests. A separate build then left the preview pointing at the default ports, causing the production sign-in check to fail. A second run with the intended ports passed 40 browser tests and timed out in classic combat, dungeon loading and expedition reconnection. Those three tests all passed on a targeted rerun with their original assertions and timeouts.

The final combined run with milestone 8.9 passed 226 Vitest tests in 36 files and all 43 Chrome tests with zero failures or retries. The three additional Vitest tests cover Veyra. The production restart check, four-player expedition and silent solo expedition also passed. Formatting, typecheck, lint and the production build passed. Vite warned about chunks over 500 kB and the graphics driver reported shader warnings in the dungeon antialiasing pass.

## Scope

This desktop dungeon has two encounters, session-only progress and parties hosted by one game server. It requires WebGL 2 and keyboard and mouse controls. The browser checks use local services. Hardware-specific frame rates, pointer-lock feel, physical audio output, public network latency and production deployment remain unverified. Coverage was not measured.

## Git

Based on `6f8564b` on `main`. The milestone commit `Build the 3D Dungeon with seven Blender wizards and the Shadow Overlord` targets `origin/main`.
