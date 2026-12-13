# Milestone 8.7 — Battle audio and world boss events

## Battle Royale sound

The island now plays synthesized effects through the existing Web Audio SFX bus. Each effect combines a pitch sweep, filtered noise or bell tones. Player movement, jumps, landings, pickups, relics, Arc Bolt, Frost Fan, Solar Burst, ward hits, damage, eliminations, the start countdown, the storm and match outcomes respond to changes in server snapshots. This also covers short-lived projectiles that hit before the next snapshot arrives. The mixer keeps only the nearest simultaneous instance of the same cue, attenuates distant action, respects mute and volume settings, and clears voices on exit.

## World Boss

Open **World Boss** in the signed-in lobby. The arena is available at `/world-boss` on a desktop browser with WebGL 2. The Eclipse Wyrm, Veyra, is built from animated Three.js geometry with articulated wings, a moving head and jaw, segmented tail, emissive core and a ground sigil that follows the terrain. The fight uses the island's existing physics and movement controls. The server controls the schedule, health, hazards, spell damage, eliminations and rewards.

- Live events start at minute 00, 15, 30 and 45 of each hour. The queue is open between events. Each five-minute event window admits groups of 10–20. At ten players the server starts a 20-second countdown. At twenty it launches on the next queue tick. A countdown already underway can finish after the window closes. Dropping below ten cancels the countdown.
- Practice is available anytime with nine AI allies. It uses the same combat rules and awards no cosmetics.
- Each wizard has one life. Veyra has 5,000 HP per participant, a three-minute deadline and three phases. Warning times shrink and damage increases at 65% and 30% health. A wipe or timeout ends the fight.
- Aim at Veyra with the mouse, hold left click for Arc Bolt and press Q to cast your special. Move with WASD or the arrow keys. E collects a nearby ward or health potion. Dodge meteor circles, jump with Space just before Nova lands, and move inside the eight-unit ring for Eclipse.
- Deal at least 1,000 damage and stay connected through a live win to unlock the permanent **Eclipsebreaker** title in the event lobby and the **Astral Crown** above your wizard in 3D battles. A unique account-profile key in the existing game event ledger makes the unlock repeat-safe. The server retries a failed write up to three attempts and reports failure if all attempts fail. Subsequent wins do not stack the cosmetic.

## Verification

Final combined run on 13 December 2026 · 215 Vitest tests passed and 0 failed. Playwright passed 41 Chrome tests and failed 0 in 14.7 minutes. The combined total was 256 passes and zero failures.

Prisma validation, migration and seed, Prettier, ESLint, workspace and tooling typechecks and production builds passed. Vite flagged chunks above 500 kB. Rapier emitted an initialization deprecation warning.

The integration suite uses Fastify, PostgreSQL and real Colyseus connections. It reuses ten authenticated players from a 32-player arena test to verify queue membership, departure and the crown flag across account sessions. A repeated settlement produces one database record. Winning the event is simulated separately.

The first full Chrome run had 38 passes and three multiplayer timeouts. The arena and party lobbies now preload their scene modules. Phaser starts as soon as the mounted route and module are ready, without waiting for a separate animation frame in a background tab. All three affected checks passed on targeted rerun. A second full run had 40 passes and a timeout during four-player recovery. That test also passed on targeted rerun. No browser assertions or timeouts were relaxed.

[Event lobby](../artifacts/world-boss/shrine.png) · [Meteor warning](../artifacts/world-boss/eclipse.png) · [Battle Royale](../artifacts/royale/field.png)

Playwright measures sound on the browser SFX bus during a battle and checks that it falls silent after leaving. Separate tests exercise mixer settings, burst limiting, mute and trusted browser activation. The boss browser test joins and cancels the queue, enters the 3D fight, deals damage, observes the meteor warning and leaves.

Simulations cover the event window, roster limits, canceled countdown, stationary wipe, timeout and coordinated victories at both group sizes. The first simulation exposed allies circling straight into nearby meteor zones. They now move outward. A simulated full queue also checks that the idle participant misses the reward while qualified participants receive it.

## Limits

Each group fights a separate instance on one game server. Leaving eliminates the wizard and forfeits reward eligibility. No cross-server queue, reconnect grace period or touch controls are included. Human difficulty balance, physical speaker output, a public-network raid with 20 browser clients and production deployment remain unverified. Coverage was not measured.

## Git

Based on `b32540e` on `main`. The commit `Add battle royale audio and timed 3D Eclipse Wyrm raids` targets `origin/main`.
