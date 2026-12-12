# Milestone 8.3 · Twilight Shrine Village

## Playing the arena

Open **Battle Arena** from the signed-in home screen. Pick a wizard and create a Duo (2v2) or Squad (4v4). Give the six-character team invite to teammates. They select a different class and enter the invite under **Join team**. The invite determines the size.

With a full roster the captain can select **Find match** for the next available team of equal size. For a private game one captain selects **Host challenge** and shares the new challenge code with the rival captain. The rival enters it under **Challenge**. A team invite cannot start a challenge. A player leaving the queue cancels that team's search and the next member takes over if the captain leaves.

Use the configured movement keys or arrows, aim with the pointer and hold the basic attack key or click to attack. Default keys are WASD, Space, Q, E, R and F. The five buttons show cooldowns. Moon is blue and Sun is coral. A ring and nameplate identify your wizard.

## Match rules

- The game server pairs full teams, locks the distinct classes on each roster and applies the seven classes' default combat kits. Both sides can choose the same classes. Vault upgrades, experience and currencies stay outside arena matches.
- Each round starts with a countdown and full health and mana. Eliminated players spectate until the next round. Three round wins end the match. The server simulates movement, boundaries, spell effects, cooldowns and scoring in 50 ms steps.
- Rounds last 90 seconds. If both teams survive, the higher sum of remaining health fractions wins. An exact draw replays the round without awarding a point.
- Leaving or disconnecting forfeits that player's seat for the match. A team with no remaining connections forfeits the series. Returning to the team after the result reopens its lobby. No persistent rating, bot fill or reconnection grace period is implemented.

## Art and scope

The new courtyard uses original twilight village art in a 960 × 540 logical Phaser scene. The riverbanks, steps and garden define the outer limits. The interior is open. The scene adds independently drawn lights, directional wizard sprites, health and status displays, targeting warnings and animated spell effects. The paired formations are mirrored and staggered.

Matchmaking runs in one game process. It requires the same authenticated API, game server and database as co-op. Cross-region play, multiple game server processes, touch-only controls and public network latency have not been verified.

## Verification

The final run passed **188 of 188 Vitest checks** across 24 files and **35 of 35 Playwright scenarios** in Chrome. There were zero failures and zero skips. The four-player dungeon expedition passed with the revised shrine check.

[Team lobby](../artifacts/arena/lobby.png) · [Duo](../artifacts/arena/Duo.png) · [Squad](../artifacts/arena/Squad.png) · [Chain Lightning](../artifacts/arena/chain-lightning.png) · [Duo victory](../artifacts/arena/victory.png)

Formatting, lint, application and test typechecks, database schema validation, migrations, seed and production builds passed. Vite warned that the main and Phaser chunks exceed 500 kB. Coverage was not measured.

The new simulation tests check every default spell, one-life rounds, ties, timeouts, disconnects and full matches won through movement and attacks. The integration tests use Fastify, PostgreSQL and authenticated Colyseus clients to verify team isolation, authority and queue cleanup. The Chrome tests create four or eight signed-in browser contexts and exercise team invites, duplicate-class rejection, matchmaking, movement, spell damage, forfeits and returning to the lobby.

Two additional production-build Chrome checks passed. The private Duo match ended 3–0 by elimination and showed the opposing result to the other captain. The automatic Squad match confirmed eight seats and the revised lightning effect. Both ran locally.

During verification the Blizzard Vortex test was corrected to distinguish its immediate impact from the warning between pulses. The socket fixture now uses the required 32-byte session key. The first full browser run passed 34 of 35 scenarios. The dungeon shrine test sampled full mana before the cast was observed. It now waits for a living wizard's server-confirmed mana decrease before measuring restoration.

## Git

Based on `cf196dc` on `main`. The commit `Add authenticated Duo and Squad battles in Twilight Shrine Village` targets `origin/main`.
