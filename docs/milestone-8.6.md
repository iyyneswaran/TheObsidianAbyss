# Milestone 8.6 — Wizard Battle Royale

## Skyfall Isle

From the signed-in lobby, choose **Wizard Battle Royale** (`/royale`). Pick any of the seven wizards. Create a Solo, Duo or Squad party. Share a six-character code for a group of two or four. Only the captain can begin a search. Online matchmaking pools full parties of equal size. Once 16 players are waiting, a 12-second timer starts. The queue starts at 32 immediately on the next queue check. Falling below 16 resets the timer.

**Practice with bots** fills the remaining seats with AI, including any empty slots on your team, for a 16-wizard match. Practice also uses the game server. An active companion follows its wizard as a cosmetic. Everyone starts with equal health and Arc Bolt. Collected gear, spells and relics last for one match. This mode awards no permanent loot.

## Controls and rules

| Action                      | Input                                |
| --------------------------- | ------------------------------------ |
| Move relative to the camera | WASD or arrow keys                   |
| Jump                        | Space                                |
| Aim and cast Arc Bolt       | Mouse and left click, hold to repeat |
| Collect nearby usable loot  | E                                    |
| Cast the collected spell    | Q                                    |
| Zoom                        | Mouse wheel                          |
| Open leave confirmation     | Escape or Leave                      |

Frost Fan fires three slowing shards. Solar Burst arcs and explodes. Gale Boots increase speed, Ward Mantle grants 50 shield, and Life Elixir restores up to 38 health. Look around the inner path for six hidden legendary relics. The server reveals each one within six world units. Crown of Dawn increases spell damage by 35%. Moonstone reduces incoming spell damage by 30%. Each wizard can hold one relic and one special spell.

The storm starts shrinking 18 seconds after the battle begins and closes over the next 145 seconds. The minimap shows terrain, paths, landmarks, living allies and the safe circle. Falling into deep water or leaving the match eliminates the wizard. Eliminated players spectate. The final surviving party wins. Simultaneous elimination of every party is a draw.

## Implementation

The browser loads Three.js on entry. An orthographic camera follows animated 128 × 160 wizard frames with nearest-neighbor sampling. The scene uses a triangulated island, custom ground texture, instanced shrine roofs, trees, lanterns, grass, flowers, rocks and crystals, directional shadows, shader water and a storm wall. The minimap uses the same terrain functions.

The authenticated Colyseus arena connection carries separate party, input and state messages for this mode. The server validates commands and runs the simulation at 20 Hz, advancing Rapier twice per tick against the same terrain mesh and simplified solid landmarks. Movement, jumps, damage, loot, storm, AI and results are server-owned. Clients receive snapshots at 10 Hz. Spells use a separate stepped collision simulation. The existing Phaser modes remain available.

## Verification

The release run on 2026-12-13 used a fresh PostgreSQL test schema. Prisma validation, migrations and seed, Prettier, ESLint, workspace and tooling typechecks, and production builds passed. Vitest passed 209 tests across 30 files with zero failures. Playwright passed 40 Chrome tests with zero failures in 12.9 minutes. Vite warned about large bundles, including the lazy-loaded island renderer at 520 kB minified. Rapier emitted an initialization deprecation warning.

[Lobby](../artifacts/royale/lobby.png) · [Match setup](../artifacts/royale/landing.png) · [Starting position](../artifacts/royale/spawn.png) · [Gameplay](../artifacts/royale/field.png)

The automated online integration test uses Fastify, PostgreSQL, authenticated reservations and 32 Colyseus SDK clients. Eight squads join by code. The test checks captain permissions, a bot-free roster and a win when seven squads leave. A separate simulation checks the 16-player queue timer and its reset. Gameplay tests cover terrain, obstacles, jumps, spell casting, hidden relics, storm damage, invalid commands, squad victory and a complete AI battle.

Playwright enters from the lobby, starts and cancels matchmaking, plays a practice match in Chrome, collects Frost Fan, jumps, moves, fires both spells, leaves and creates Duo and Squad parties. The first browser run missed the starting pickup. Physics now holds players in place during the countdown. The test fixture simulates separate Fastify client addresses to respect the existing session issuance limit.

## Scope and limitations

Wizards are drawn in front of foliage to keep them visible, so they can look superimposed on trees. A small stray pixel cluster can appear beside the Fire Wizard while casting. Desktop keyboard, mouse and WebGL 2 are required. No touch controls or reconnect grace period are implemented for this mode. The 32 connections were local automated clients. A 32-browser match over a public network, mobile performance and production deployment remain unverified. Coverage was not measured.

## Git

Based on `cc67b25` on `main`. The commit `Build Skyfall Isle HD-2D wizard battle royale` targets `origin/main`.
