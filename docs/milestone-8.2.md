# Milestone 8.2 · The Obsidian Abyss interface

## Player flow

New players register or sign in before entering the lobby. Returning players with a valid session enter directly. The game checks protected routes, profile data and team access. See [account flow](AUTHENTICATION_FLOW.md).

The lobby uses the player's wizard, account name, level and balances. Adventure panels open quests, the Vault and the Store. Solo exploration starts with the displayed wizard. Multiplayer opens private teams with a choice of dungeon route.

The selector shows seven illustrated classes, role filters and live class attributes. The Vault presents a scrollable spell grid, the selected wizard, spell costs and cooldowns, equipped slots and controls for purchased alternates. The settings screen separates general preferences, movement controls, combat input, video and audio. Session settings keep the room connected.

Results use the individual run ID to show server-recorded coins, experience and gems. Victory lights two stars and a surviving full team lights the third. Stars are decorative and never affect settlement.

## Interface artwork

- `apps/web/public/assets/court` holds the landscape, forest, game title, character illustrations and reusable frame, plaque, divider and reward artwork. The illustrations are for menus. Combat uses the directional Phaser sprites.
- The supplied inventory and main menu references provide the small filter symbols and coin pile through CSS background windows. Labels, buttons, sliders, values and panels are rendered in the app. The game keeps its own world, wizard roster, currencies and available actions.
- `courtArt.ts` maps each wizard to one of seven cells in a four-column sheet. The eighth cell is reserved. Inventory and combat share 96 by 88 pixel windows in the 480 by 480 spell atlas.
- Menu typography uses bundled Macondo and Cormorant Garamond. The desktop layout keeps the selector controls in the viewport. Narrow screens stack the filters, spell grid, character details and equipment.

## Verification

On 12 December 2026 the full run passed formatting, lint, package and tool typechecks, database validation and migration, and production builds. Vitest passed 171 of 171 tests across 22 files. Playwright passed 33 of 33 scenarios in 12.2 minutes. The browser tests used the Vite development server. Vite reported a bundle size warning for Phaser and the main client chunk. Cross-browser and production deployment checks were outside this run.

The first full browser run passed 30 of 33 scenarios. The rerun corrected a fixed-height camera expectation, a listener count sampled during redirection, and a transient screenshot write failure. Animated dungeon tiles now register their current frames when the camera moves and update visible pooled images as the frames change. The four-player expedition completed without the earlier missing-frame warnings.

The browser suite uses real Chrome sessions, Fastify, Colyseus, Phaser, and an isolated PostgreSQL schema. The interface tests capture 1600 by 900 and 390 by 844 layouts, exercise role filters, verify saved selection and equipment, and open every settings tab. The multiplayer tests verify displayed rewards against the saved run. No percentage coverage or pixel-perfect comparison was measured.

[Login](../artifacts/auth-entry/login-desktop.png) · [Lobby](../artifacts/court/lobby-1600.png) · [Wizard selection](../artifacts/court/wizards-1600.png) · [Vault](../artifacts/court/inventory-1600.png) · [Settings](../artifacts/court/settings-1600.png) · [Victory](../artifacts/court/victory.png)

After a final CSS crop adjustment to the Vault tile on the lobby, the web production build and seven focused Chrome checks passed again. Those seven repeat checks are included in the 33 scenarios above.

## Git

Based on `2bddc50` on `main`. The commit `Build the gold and teal RPG interface and integrate authenticated game screens` integrates the earlier account, raid and character work in this checkout. The configured remote is `origin/main`.
