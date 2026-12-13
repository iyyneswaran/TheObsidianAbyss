# Milestone 8.4 · Arcane Kingdom

## Visiting the kingdom

Sign in and choose **Arcane Kingdom** in the lobby. The selected wizard enters a shared village with space for 32 players per game server. The town square, Moonroot Grotto and Sunken Treasury each have their own visible players and local chat.

- Move with WASD or arrows, or click a walkable destination. The travel guide (M by default) follows connected paths to landmarks. Press the interact key (G by default) near a person or landmark, or select the on-screen action. Enter opens chat.
- Visit Elara for mint and brewing, Orin to forge a star pendant, Silas to buy or sell goods and access the spell store, and Mira for fishing advice. New visitors receive 12 marks and one wild mint. Marks are separate from dungeon coins and gems.
- Cast from Moonfin Pier. Reel in within 3.5 seconds of a bite. Rain doubles the catch. One moonfin and one mint make a swift tonic that adds a minute of faster travel. Two star crystals make a glowing pendant.
- Follow the forest and tower trails to find the two caves. Each chest refills separately for each player at midnight UTC. Leave through the south exit.
- Open Trade near another player to propose a one-for-one exchange. Only the recipient can accept. Offers expire after 30 seconds and both players must still be nearby when accepted.
- The blue gate leads to dungeon team creation. The violet gate leads to the Duo and Squad arena lobby.

## Implementation

Phaser renders three original illustrated maps, animated wizards, characters, portals, weather and lighting. The village runs on an eight-minute day with weather changes every 70 seconds. Reduced motion suppresses weather particles and portal pulsing. Shared collision and routing logic defines walkable paths. The Colyseus room simulates movement at 20 Hz and checks proximity, fishing timing, inventory actions and trades. Entry uses the existing account and WebSocket reservation flow.

Apply the `20261212000000_kingdom` migration and regenerate the Prisma client before starting a new installation. The new `KingdomBag` table stores inventory, balances, chest claim days and speed boosts by player profile. PostgreSQL serializable transactions settle both sides of each trade together. Position, chat and pending offers are session-only.

## Visual evidence

[Square](../artifacts/kingdom/square.png) · [Pier](../artifacts/kingdom/pier.png) · [Apothecary](../artifacts/kingdom/apothecary.png) · [Moonroot Grotto](../artifacts/kingdom/grotto.png) · [Sunken Treasury](../artifacts/kingdom/vault.png) · [Trade](../artifacts/kingdom/trade.png) · [Arena portal](../artifacts/kingdom/portal.png)

## Verification

The deterministic tests cover path traversal, collisions, daylight and weather. Database tests race two trades for one crystal, race daily claims, advance the UTC date and check merchant prices and overdrafts. Playwright exercises the signed-in client, Phaser scene, live multiplayer sockets, chat, movement, NPCs, crafting, fishing, treasure, player trading and portal transitions.

The final isolated PostgreSQL run passed all **196 Vitest tests in 26 files** and **37 Chrome Playwright scenarios** with zero failures or skips. Prisma generation, schema validation, migrations, seed, formatting, lint, application and test typechecks, and production builds passed. Vite warned about bundles over 500 kB. Coverage and 32-player load were not measured. Verification used local services.

Earlier runs exposed timing failures in roster startup, team formation, Squad departures and solo traversal, and a four-player expedition defeat. Tests now allow equipment loading and the connection deadline, coordinate departures, use Phaser Canvas for solo traversal and cast area spells against clustered enemies. All prior assertions remain active.

## Git

Based on `edfb78b` on `main`. The commit `Build Arcane Kingdom multiplayer village and persistent trades` targets `origin/main`.
