import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import {
  enemyArt,
  enemyArtId,
  enemyAnimationFrames,
} from "@obsidian/game-assets";
import { enemyAppearances } from "@obsidian/game-core";

it("covers every server enemy appearance without a legacy fallback", () => {
  expect(Object.keys(enemyArt).sort()).toEqual([...enemyAppearances].sort());
  for (const id of enemyAppearances) expect(enemyArtId(id)).toBe(id);
});
for (const [id, art] of Object.entries(enemyArt)) {
  it(`${id} has a complete directional sheet and valid animation frames`, () => {
    const png = readFileSync(
      new URL(`../public/assets/enemies-v2/${art.file}.png`, import.meta.url),
    );
    expect(png.readUInt32BE(16)).toBe(art.width * art.columns);
    expect(png.readUInt32BE(20)).toBe(art.height * 4);
    for (const [row, facing] of ["down", "up", "left", "right"].entries()) {
      for (const motion of [
        "idle",
        "walk",
        "attack",
        "cast",
        "hit",
        "death",
      ] as const) {
        const frames = enemyAnimationFrames(enemyArtId(id), facing, motion);
        expect(frames.length).toBeGreaterThan(0);
        expect(
          frames.every(
            (f) => f >= row * art.columns && f < (row + 1) * art.columns,
          ),
        ).toBe(true);
      }
      expect(
        new Set(enemyAnimationFrames(enemyArtId(id), facing, "walk")).size,
      ).toBeGreaterThan(1);
    }
  });
}
it("keeps army units at wizard scale and gives the boss a larger silhouette", () => {
  expect(enemyArt.mage.scale).toBe(0.5);
  expect(enemyArt.shadow.scale).toBe(0.5);
  expect(enemyArt.overlord.height * enemyArt.overlord.scale).toBeGreaterThan(
    enemyArt.mage.height * enemyArt.mage.scale,
  );
});
