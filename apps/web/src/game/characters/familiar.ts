import type Phaser from "phaser";
import {
  followPoint,
  ribbons,
  type Companion,
  type PlayerTransform,
} from "@obsidian/game-core";
import { firstPose, poses } from "./familiarAtlas";
import { preferences } from "../../settings/preferences";
export function familiar(
  scene: Phaser.Scene,
  pet: Companion,
  initial: PlayerTransform,
  depthAt: (y: number) => number,
) {
  const key = "familiars",
    texture = scene.textures.get(key);
  if (!texture.has("pet0"))
    poses.forEach(([x, y, w, h], i) => texture.add("pet" + i, 0, x, y, w, h));
  const frame = firstPose(pet.kind, pet.evolved);
  const animal = scene.add
    .sprite(initial.x, initial.y, key, "pet" + frame)
    .setOrigin(0.5, 1)
    .setName("companion-" + pet.kind);
  const size = pet.evolved ? 41 : 34;
  const scale = size / Math.max(poses[frame]![2], poses[frame]![3]);
  animal.setScale(scale);
  const tag = scene.add
    .text(0, 0, pet.name, {
      font: "bold 10px Georgia",
      color: ribbons[pet.color],
      stroke: "#101121",
      strokeThickness: 3,
    })
    .setOrigin(0.5, 0);
  const flight = pet.kind === "spirit" || pet.kind === "phoenix";
  const reduced = preferences().reducedMotion;
  let side = initial.facing === "left" ? 1 : -1;
  let point = { x: initial.x + side * 33, y: initial.y };
  let last = scene.time.now;
  const canvas = scene.game.canvas;
  function updateRoster() {
    canvas.dataset.companion = scene.children.list
      .filter((obj) => obj.name.startsWith("companion-") && obj.active)
      .map((obj) => obj.name.slice(10))
      .sort()
      .join(" ");
  }
  updateRoster();
  return {
    render(owner: PlayerTransform) {
      const now = scene.time.now;
      if (owner.moving && (owner.facing === "left" || owner.facing === "right"))
        side = owner.facing === "left" ? 1 : -1;
      const target = { x: owner.x + side * 33, y: owner.y + 4 };
      point = followPoint(point, target, now - last);
      last = now;
      const x = Math.round(point.x),
        y = Math.round(point.y);
      const walking =
        owner.moving || Math.hypot(point.x - target.x, point.y - target.y) > 4;
      const step =
        !reduced && (walking || flight || pet.kind === "dragon")
          ? Math.floor(now / (walking ? 140 : 360)) % 2
          : 0;
      const height = flight
        ? 10 + (reduced ? 0 : Math.round(3 * Math.sin(now / 240)))
        : 0;
      animal
        .setFrame("pet" + (frame + step))
        .setFlipX(side > 0)
        .setPosition(x, y - height)
        .setDepth(depthAt(y));

      tag.setPosition(x, y + 1 - height).setDepth(depthAt(y) + 1);
    },
    show(v: boolean) {
      animal.setVisible(v);
      tag.setVisible(v);
    },
    destroy() {
      animal.destroy();
      tag.destroy();
      updateRoster();
    },
  };
}
