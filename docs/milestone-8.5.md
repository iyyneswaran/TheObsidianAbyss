# Milestone 8.5 · Magical Pets and Companions

## Collection and play

Open **Companions** from the signed-in lobby or **Companion Sanctuary** from the Kingdom satchel. Choose any of four starters for free. One companion can follow a wizard at a time. Summoning a new one sends the previous companion to rest. The sanctuary saves a name of up to 16 characters and a gold, mint, lilac or rose nameplate. Changes apply when entering a new world session.

| Young form     | Evolved form   | Kingdom ability            | Young      | Evolved    |
| -------------- | -------------- | -------------------------- | ---------- | ---------- |
| Jade hatchling | Emerald dragon | More marks per cave chest  | 3          | 6          |
| Flame chick    | Solar phoenix  | Added swift tonic duration | 30 seconds | 60 seconds |
| Moon wisp      | Lunar spirit   | Extra moonfin per catch    | 1          | 2          |
| Frost pup      | Glacier wolf   | Extra travel speed         | 20 units/s | 40 units/s |

Evolution is permanent and costs 10 village marks plus one star crystal. Previewing an evolution is free. One visit to Moonroot Grotto gives a new player enough materials to evolve. Companions accompany their owner through the village, caves, solo exploration, co-op dungeons and arena battles. Their abilities apply only in Arcane Kingdom. Pets do not attack, collide or affect competitive balance.

## Boss rewards

An eligible, connected player who finishes a dungeon boss victory gets a 20% roll. After four misses the next eligible victory awards a rare egg. Forfeits, protected seats at the end, defeats and PvP do not earn eggs. The server stops awarding eggs when the collection plus available hatches covers the four species, including the free first pet. Each egg hatches one unowned species of the player's choice.

The authenticated companions endpoint and the game server use the same profile. Apply both `20261213000000_companions` and `20261213000100_egg_history` migrations and generate the Prisma client. Serializable transactions, a partial unique index on active pets and the existing run settlement key protect the collection. The account reward history records each egg. The results screen checks the matching history entry if the socket's settlement status stays pending.

## Art and rendering

The transparent 1254 × 1254 atlas has four rows in collection order. Each row has two young and two evolved poses. `familiarAtlas.ts` holds the individual crop bounds. Phaser anchors each sprite at bottom center and flips it for leftward movement. It alternates poses every 140 ms while moving and every 360 ms for idle wing or wisp motion. The wolf rests standing. Followers ease toward an offset of 33 world units and reposition immediately after a long teleport. Reduced motion keeps the follower in a single pose.

## Verification

The tests cover follow timing and teleport recovery, evolution scaling, drop odds, the fifth-win guarantee, command validation, simultaneous free hatches, material debits, repeated settlement, forfeits, swapping and resting pets. The browser tests use two independent accounts to check a remote companion in the village, both followers in a co-op room and a wolf visible to the opposing Duo team. They also cover customization, chest bonuses, persistence, solo movement and responsive layout.

[Lobby](../artifacts/companions/lobby.png) · [Sanctuary](../artifacts/companions/sanctuary.png) · [Mobile](../artifacts/companions/mobile.png) · [Village](../artifacts/companions/square.png) · [Solo](../artifacts/companions/solo.png) · [Co-op](../artifacts/companions/coop.png) · [Duo](../artifacts/companions/arena.png) · [Rare egg](../artifacts/companions/egg.png)

The final isolated PostgreSQL run passed **202 of 202 Vitest checks** across 28 files and **39 of 39 Playwright scenarios** in Chrome. No tests failed or were skipped. Prisma generation, schema validation, migrations, seed, formatting, lint, workspace and test typechecks, and production builds passed. Vite warned about bundles over 500 kB. Coverage, live deployment and large-scale multiplayer performance were not measured.

The first full browser run passed 37 of 39 scenarios. The reward screen could remain pending after the database recorded a victory, and a pet name check matched the previous screen during navigation. The reward check now falls back to account history and the name assertion targets the lobby link. The final browser test seeded four prior misses in the isolated test account, then won a real four-player boss fight and verified the egg message. Drop probabilities were tested deterministically.

## Git

Based on `fd4ff49` on `main`. The commit `Add persistent magical companions, evolutions and boss eggs` targets `origin/main`.
