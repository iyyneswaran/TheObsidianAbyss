import { familiar } from "./familiar";
import { familiarImage } from "./familiarAtlas";
import type { Companion } from "@obsidian/game-core";
import type Phaser from "phaser";
import {
  hasWizardFrames,
  wizardAnimationKey,
  wizardAnimations,
  wizardDirections,
  wizardSheet,
  wizardGameplayScale,
  wizardWalkFrames,
  type WizardClass,
  type WizardMotion,
} from "@obsidian/game-assets";
import {
  movePlayer,
  resolvePlayerSpawn,
  type DungeonMap,
  type PlayerTransform,
  type WorldPoint,
} from "@obsidian/game-core";

export function preloadWizard(scene: Phaser.Scene, wizard: WizardClass) {
  scene.load.image("familiars", familiarImage);
  scene.load.spritesheet(
    wizard.spriteKey,
    import.meta.env.BASE_URL + wizard.spritePath,
    wizardSheet,
  );
}

export function createWizardActor(
  scene: Phaser.Scene,
  wizard: WizardClass,
  depthAt: (y: number) => number,
  initial: PlayerTransform & { companion?: string },
  scale = wizardGameplayScale,
) {
  const texture = scene.textures.get(wizard.spriteKey);
  if (
    !scene.textures.exists(wizard.spriteKey) ||
    !hasWizardFrames((frame) => texture.has(frame))
  ) {
    throw new Error(
      `The ${wizard.name} sprite sheet is missing or incomplete.`,
    );
  }

  const pet = initial.companion
    ? familiar(
        scene,
        JSON.parse(initial.companion) as Companion,
        initial,
        depthAt,
      )
    : undefined;
  const registered: string[] = [];
  for (const [row, direction] of wizardDirections.entries()) {
    for (const motion of ["idle", "walk", "cast", "hit", "death"] as const) {
      const { frameRate } = wizardAnimations[motion];
      const frames =
        motion === "walk"
          ? wizardWalkFrames(wizard.id, direction)
          : wizardAnimations[motion].frames;
      const key = wizardAnimationKey(wizard, motion, direction);
      if (scene.anims.exists(key)) continue;
      scene.anims.create({
        key,
        frameRate,
        repeat: motion === "idle" || motion === "walk" ? -1 : 0,
        frames: frames.map((column) => ({
          key: wizard.spriteKey,
          frame: row * wizardSheet.columns + column,
        })),
      });
      registered.push(key);
    }
  }
  if (registered.length) {
    scene.events.once("shutdown", () => {
      for (const key of registered) scene.anims.remove(key);
    });
  }

  const sprite = scene.add
    .sprite(initial.x, initial.y, wizard.spriteKey)
    .setScale(scale)
    .setOrigin(
      wizardSheet.feetX / wizardSheet.frameWidth,
      wizardSheet.feetY / wizardSheet.frameHeight,
    )
    .setDepth(depthAt(initial.y));
  const shadow = scene.add
    .ellipse(initial.x, initial.y + 1, 20, 6, 0x100d1b, 0.65)
    .setDepth(35);

  function render(
    transform: PlayerTransform,
    protectedSeat = false,
    pose?: "cast" | "hit" | "death",
  ) {
    const { x, y, facing, moving } = transform;
    const motion: WizardMotion = pose ?? (moving ? "walk" : "idle");
    const key = wizardAnimationKey(wizard, motion, facing);
    if (
      sprite.anims.currentAnim?.key !== key ||
      (!pose && !sprite.anims.isPlaying)
    )
      sprite.play(key);
    sprite.setPosition(x, y);
    const depth = depthAt(y);
    if (depth !== sprite.depth) sprite.setDepth(depth);
    sprite.setAlpha(protectedSeat ? 0.58 : 1);
    shadow.setPosition(x, y + 1);
    pet?.render(transform);
  }

  render(initial);

  return {
    setVisible(visible: boolean) {
      pet?.show(visible);
      sprite.setVisible(visible);
      shadow.setVisible(visible);
    },
    render,
    destroy() {
      pet?.destroy();
      sprite.destroy();
      shadow.destroy();
    },
    get animation() {
      return sprite.anims.currentAnim?.key ?? "";
    },
    get frame() {
      return sprite.frame.name;
    },
  };
}

export function createPlayer(
  scene: Phaser.Scene,
  map: DungeonMap,
  wizard: WizardClass,
  depthAt: (y: number) => number,
  companion = "",
) {
  let transform = resolvePlayerSpawn(map);
  const actor = createWizardActor(scene, wizard, depthAt, {
    ...transform,
    companion,
  });
  scene.game.canvas.dataset.wizard = wizard.id;
  scene.game.canvas.dataset.spritePath = wizard.spritePath;
  return {
    get transform() {
      return transform;
    },
    get animation() {
      return actor.animation;
    },
    get frame() {
      return actor.frame;
    },
    step(input: WorldPoint, elapsed: number) {
      transform = movePlayer(map, transform, input, elapsed);
      actor.render(transform);
      scene.game.canvas.dataset.animation = actor.animation;
      scene.game.canvas.dataset.frame = String(actor.frame);
    },
  };
}

export type DungeonPlayer = ReturnType<typeof createPlayer>;
