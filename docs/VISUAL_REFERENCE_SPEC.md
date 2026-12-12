# Shadow Throne visual specification

The supplied 1672 × 941 raid illustration shows an elevated three-quarter view. A gold-crowned, violet-eyed floating king with a spiral staff occupies the upper middle, roughly x635–1120 and y85–435 including the mantle. Four hat silhouettes surround the dais. Fire stands left, ice lower left, lightning right and the ivory healer below center. Two shield guards flank the throne. Flaming skulls, bats, tentacled eyes and a hooded caster occupy the perimeter. The wizard bodies are approximately 105–125 pixels tall. Actor feet establish sorting and contact shadows.

The broad walkable surface is chipped lilac masonry. Multiple etched elliptical rings surround the boss. Pillars at the perimeter carry violet standards and warm metallic trim. The wall faces below the stage are nearly black. Lava rims and braziers light them from below. Violet pools and the boss mantle are brighter than stone. Fire and lightning have warm white cores, ice has cyan-white facets and healing crosses stand out against gold-green rings.

| Element               | Reference region | Implementation contract                                                                 |
| --------------------- | ---------------- | --------------------------------------------------------------------------------------- |
| Party                 | x1–19%, y3–43%   | Illustrated portrait, identity, leader mark, red HP and blue MP for each occupied seat  |
| Boss                  | x32–69%, y0–9%   | Crown above centered serif title, long gold-framed crimson health meter and phase       |
| Currency and controls | x71–99%, y1–6%   | Compact coin and violet gem counts, accessible session controls                         |
| Minimap               | x83–99%, y7–28%  | Dark inset room plan, gold rim, highlighted current room and party dots                 |
| Tracker               | x83–99%, y30–55% | Expedition progress and available objectives in a separate framed panel                 |
| Chat                  | x1–24%, y79–97%  | Translucent reading surface, tabs, color-coded names and compact text entry             |
| Hotbar and XP         | x29–78%, y86–99% | Painted spell icons, visible bindings, cooldowns; thin amber level-progress meter below |
| Network               | x93–99%, y95–99% | Compact connection badge with measured latency when available                           |

Gold outlines alternate hairline highlights with deep brown recesses. Chamfered corners, pointed diamonds, small serif capitals, tabular numbers and pale parchment labels tie the panels together. The largest areas stay open to pointer input. Actual room state determines which encounters, rewards and effects appear. The target is stored for comparison in design/reference and is never loaded by the game.

Native-resolution samples place robe shadow at RGB (50, 6, 68), the ring at (153, 26, 160), a crimson lava edge at (162, 27, 27), and crystal bloom at (252, 39, 251). The lower boss-frame recess at (625, 74) is nearly black indigo (10, 6, 49). These samples describe individual pixels, rather than averages across regions.
