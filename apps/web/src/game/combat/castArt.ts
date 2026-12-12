import Phaser from "phaser";
import type { CombatEvent, WorldPoint } from "@obsidian/game-core";
import { preferences } from "../../settings/preferences";

const spells: Record<string, number> = {
  "fire/fire-breath": 0,
  "fire/flamethrower": 0,
  "fire/fireball": 0,
  "ice/freeze": 1,
  "ice/ice-lance": 1,
  "lightning/chain-lightning": 2,
  "lightning/zap-hit": 2,
  "holy/heal-aoe": 3,
  "holy/heal": 3,
  "shadow/soul-drain": 4,
  "arcane/arcane-beam": 4,
};
export function createCastArt(scene: Phaser.Scene) {
  const active = new Set<Phaser.GameObjects.Image>();
  return (event: CombatEvent, source?: WorldPoint) => {
    const id = event.fx ?? event.sound ?? "",
      index = spells[id];
    if (
      index === undefined ||
      !scene.textures.exists("raid-magic") ||
      !source ||
      preferences().quality === "low" ||
      active.size >= 12
    )
      return;
    const healing = index === 3;
    const dx = event.x - source.x,
      dy = event.y - source.y;
    const reach = Math.max(
      24,
      Math.min(index === 4 ? 210 : 135, Math.hypot(dx, dy)),
    );
    const angle = event.angle ?? Math.atan2(dy, dx);
    const x = healing ? source.x : source.x + Math.cos(angle) * reach * 0.5;
    const y = healing
      ? source.y
      : source.y - 21 + Math.sin(angle) * reach * 0.5;
    const sprite = scene.add
      .image(x, y, "raid-magic", index)
      .setDisplaySize(
        healing ? 105 : reach,
        healing ? 48 : index === 2 ? 30 : 39,
      )
      .setRotation(healing ? 0 : angle)
      .setDepth(healing ? 36 : 86)
      .setBlendMode(Phaser.BlendModes.ADD);
    active.add(sprite);
    scene.tweens.add({
      targets: sprite,
      alpha: 0,
      delay: preferences().reducedMotion ? 70 : 250,
      duration: 260,
      onComplete: () => {
        active.delete(sprite);
        sprite.destroy();
      },
    });
  };
}
