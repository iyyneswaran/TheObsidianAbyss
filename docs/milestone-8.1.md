# Milestone 8.1 · Shadow Throne visual reconstruction

The reconstruction builds on main at 2bddc50. The online dungeon uses one viewport with a Phaser world and React overlays. A populated party roster, two resources per player, phased boss health, illustrated ability buttons, a live room map, goals, team chat, wallet, experience and a measured socket round trip all read existing services or replicated state. Escape opens session settings. Guests see a dash while account balances are unavailable.

## Artwork and gameplay

The seven wizard sheets each contain four facing rows and eight frames per row. Separate illustrated portraits identify the occupied seats. The king uses six painted key poses and twelve animation cues. The nine enemy designs include a sword-and-shield guard, hooded mage, lantern-bearing soul drainer, imp, skull, wisp, eye, bat and minion. Summoned illusions reuse the king's texture. The Phaser camera blends the local player's position with the boss position inside the encounter, and follows surviving teammates when spectating.

The throne room, cut-stone terrain, moving lava, golden meters and spell icons are reusable art assets. The arena illustration sits under collision-bearing occluders and lava. A rotating floor sigil, foot-anchored sprites, cast and hit reactions, floating numbers, shared PixelFX atlases and painted cast accents are rendered by Phaser. Low, medium and high settings vary cosmetic workload. Movement, damage, boss HP, economic transactions and expedition gates continue to run through the established multiplayer simulation.

Party chat uses the room's authenticated sender and accepts up to 240 characters. The room broadcasts within the current team with a per-seat send interval. The client retains the latest 50 messages and clears the buffer when leaving. System shows the current team, connection and expedition progress.

## Visual evidence

The source composition is described in [the reference specification](VISUAL_REFERENCE_SPEC.md). See [the art pipeline](ART_PIPELINE.md) for masters, packing and provenance. The [before capture](../artifacts/visual-overhaul/before.png) comes from the original four-client boss regression. The [reconstructed encounter](../artifacts/visual-overhaul/after.png) and [side-by-side comparison](../artifacts/visual-overhaul/side-by-side.png) show a browser session.

The portrait capture uses four private browser seats and a loopback-only test fixture. It advances the room to the throne, places the party and summons, and steps the real simulation for captures. Separate progression tests traverse the dungeon and earn victory through gameplay.

## Verification

Formatting, typecheck, lint, production build and all 152 Vitest tests passed. The browser regression runs have verified the four-player classic fight, solo expedition, spell and portrait captures, seven wizard sheets, private chat and responsive layout. The complete browser and built-server verification is still open. No coverage percentage was collected. See the [visual review](../artifacts/visual-overhaul/visual-review.md) and [headless boss timing](../artifacts/visual-overhaul/boss-performance.json).

## Run locally

Use a supported Node version and the repository's pnpm version. Run pnpm install --frozen-lockfile followed by pnpm dev. Open the local Vite address, choose a wizard, create or join a private team, and start the dungeon. The database-backed profile, wallet and XP use the PostgreSQL setup in [the development guide](DEVELOPMENT.md).

## Scope

The reference illustrates a staged raid. Live cameras and formations depend on the player and the boss. The texture on the court follows the existing square collision grid. Servants use facing flips and movement transforms, and some wizard actions share a rigged key drawing. The supplied reference has more individually painted cloth and spell animation. No public deployment is part of this milestone.
