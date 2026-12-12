import type Phaser from "phaser";
import {
  enemyArt,
  enemyArtId,
  enemyAnimationFrames,
  type EnemyMotion,
} from "@obsidian/game-assets";

export function preloadEnemyArt(scene: Phaser.Scene) {
  for (const [id, art] of Object.entries(enemyArt))
    scene.load.spritesheet(
      "combat:" + id,
      import.meta.env.BASE_URL + "assets/enemies-v2/" + art.file + ".png",
      { frameWidth: art.width, frameHeight: art.height },
    );
}
export function createEnemySprite(
  scene: Phaser.Scene,
  appearance: string,
  x: number,
  y: number,
) {
  const id = enemyArtId(appearance),
    art = enemyArt[id];
  return scene.add
    .sprite(x, y, "combat:" + id)
    .setOrigin(0.5, art.foot / art.height)
    .setScale(art.scale)
    .setData("enemyArt", id);
}
export function animateEnemy(
  scene: Phaser.Scene,
  sprite: Phaser.GameObjects.Sprite,
  facing: string,
  motion: EnemyMotion,
) {
  const id = enemyArtId(String(sprite.getData("enemyArt")));
  const key = "enemy-v2:" + id + ":" + facing + ":" + motion;
  if (!scene.anims.exists(key))
    scene.anims.create({
      key,
      frames: enemyAnimationFrames(id, facing, motion).map((frame) => ({
        key: "combat:" + id,
        frame,
      })),
      frameRate: motion === "idle" ? 3 : 8,
      repeat: motion === "idle" || motion === "walk" ? -1 : 0,
    });
  if (sprite.anims.currentAnim?.key !== key) sprite.play(key);
}
