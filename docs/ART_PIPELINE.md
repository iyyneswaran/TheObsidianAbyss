# Shadow Throne artwork

The original raid reference is preserved at `design/reference/shadow-overlord-target.png`. The user supplied this image for the project. No third-party publication license was supplied. It is excluded from the web payload. The six independent illustrated masters in `assets-source/raid` were created for this project with built-in ImageGen. They contain no reference HUD crops. The existing PixelFX effects retain the license and notice in `apps/web/public/assets/fx`.

| Master        | Production direction                                                                                                                                               |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| heroes.webp   | Four views in each of seven rows. Pointed hats, ornate robes and staffs. Crimson, cobalt, violet, forest, teal, ivory and navy identities. Transparent background. |
| overlord.webp | Six floating crown-and-staff poses in a three-by-two sheet. A deep violet mantle around a black face with illuminated eyes.                                        |
| servants.webp | Nine transparent enemy designs. Guard, mage, soul drainer, imp, skull, wisp, eye, bat and minion.                                                                  |
| court.webp    | Empty gothic volcanic courtyard with a ritual floor, violet standards, outer lava, braziers and chipped masonry.                                                   |
| masonry.webp  | Top-down seamless violet basalt pavers, twelve across with cool upper-left edge highlights.                                                                        |
| icons.webp    | Twenty-five illustrated fire, frost, storm, nature and holy equipment and spell icons.                                                                             |

Run `python tools/art/pack-raid.py` from a Python environment with Pillow. The packer normalizes alpha and feet, splits each directional master, articulates the robe and staff silhouette, and builds the 96-pixel wizard frames and portraits. The Overlord has six painted key poses on a 256-pixel grid. Damage, teleport, phase and death also use Phaser tint, opacity, position and effect animation. Servants use a single illustrated silhouette per appearance and share movement transforms. The court is a separate environment texture beneath hazards, foreground occluders, world actors, and effects.

Runtime wizard sheets are in `apps/web/public/assets/characters`, the stone atlas is in `apps/web/public/assets/dungeon`, and the other illustrated assets are in `apps/web/public/assets/raid`. To rebuild the comparison after the four-client portrait test, run `python tools/art/compare-raid.py`.

The gold coin, purple gem and empty meter rim come from the separate user-supplied Fantasy Currency & Button UI Kit and Fantasy RPG Status Bars UI Sheet. Only isolated components are used. The browser draws the counts and fills from gameplay data. No separate redistribution license was supplied for these user assets.
