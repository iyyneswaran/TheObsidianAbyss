import { expect, it, vi } from "vitest";
import type Phaser from "phaser";
import { sortDungeonOccluders } from "../src/game/dungeon/actorDepth.js";

it("registers new Tiled animation frames before updating visible images", () => {
  const atlas = new Set<string>();
  const add = vi.fn((name: string) => atlas.add(name));
  const tile = {
    index: 79,
    pixelX: 0,
    pixelY: 0,
    width: 32,
    height: 32,
    tileset: {
      image: { key: "stone", has: (name: string) => atlas.has(name), add },
      getTileTextureCoordinates: (gid: number) => ({ x: gid * 32, y: 0 }),
    },
  };
  const setFrame = vi.fn((name: string) => expect(atlas.has(name)).toBe(true));
  const chain = vi.fn().mockReturnThis();
  const sprite = {
    setTexture: chain,
    setPosition: chain,
    setFlip: chain,
    setRotation: chain,
    setAlpha: chain,
    setVisible: chain,
    setDepth: chain,
    setFrame,
  };
  const layer = {
    setVisible: vi.fn(),
    layer: { name: "Decorations" },
    forEachTile: (render: (t: typeof tile) => void) => render(tile),
  };
  const view = sortDungeonOccluders(
    { add: { image: () => sprite } } as unknown as Phaser.Scene,
    { heightInPixels: 256 } as Phaser.Tilemaps.Tilemap,
    [layer as unknown as Phaser.Tilemaps.TilemapLayer],
  );
  for (const index of [80, 81, 80]) {
    tile.index = index;
    view.refresh(tile as unknown as Phaser.Tilemaps.Tile);
  }
  expect(add).toHaveBeenCalledTimes(3);
  expect(setFrame).toHaveBeenCalledTimes(3);
  expect(setFrame).toHaveBeenLastCalledWith("dungeon-occluder-80");
});
