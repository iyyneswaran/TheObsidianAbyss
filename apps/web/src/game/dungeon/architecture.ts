import type Phaser from "phaser";
import type { DungeonMap } from "@obsidian/game-core";

export function preloadArchitecture(scene: Phaser.Scene) {
  const base = import.meta.env.BASE_URL + "assets/environment/";
  scene.load.image("abyss-basalt", base + "basalt.png");
  scene.load.spritesheet("abyss-wall", base + "wall.png", {
    frameWidth: 32,
    frameHeight: 96,
  });
  scene.load.spritesheet("abyss-architecture", base + "architecture.png", {
    frameWidth: 160,
    frameHeight: 160,
  });
}

export function placeArchitecture(
  scene: Phaser.Scene,
  frame: number,
  x: number,
  y: number,
  depth: number,
) {
  // Ground contact shadow uses the object's silhouette, not a rectangular decal.
  scene.add
    .image(x + 12, y + 3, "abyss-architecture", frame)
    .setOrigin(0.5, 156 / 160)
    .setTint(0x080810)
    .setAlpha(0.26)
    .setScale(1, 0.22)
    .setDepth(11);
  return scene.add
    .image(x, y, "abyss-architecture", frame)
    .setOrigin(0.5, 156 / 160)
    .setDepth(depth);
}

export function createBasaltFloor(
  scene: Phaser.Scene,
  cells: number[][],
  depth = 1,
) {
  const map = scene.make.tilemap({
    data: cells,
    tileWidth: 32,
    tileHeight: 32,
  });
  const tiles = map.addTilesetImage("abyss-basalt", "abyss-basalt", 32, 32)!;
  const layer = map.createLayer(0, tiles, 0, 0)!.setDepth(depth);
  scene.events.once("shutdown", () => map.destroy());
  return layer;
}

/** Keep the atlas's neighboring stones together rather than randomizing square tiles. */
export function basaltFrame(x: number, y: number) {
  return (y % 8) * 8 + (x % 8);
}

export function decorateDungeon(
  scene: Phaser.Scene,
  map: DungeonMap,
  depthAt: (y: number) => number,
  walls: Phaser.Tilemaps.TilemapLayer,
) {
  const cells = Array.from({ length: map.height }, (_, y) =>
    Array.from({ length: map.width }, (_, x) =>
      ["floor", "solid"].includes(map.atTile(x, y).terrain)
        ? basaltFrame(x, y)
        : -1,
    ),
  );
  createBasaltFloor(scene, cells);
  let count = 0;
  // Architectural bases sit in existing solid cells; entrances and traversable
  // paths retain their existing collision geometry on client and server.
  for (let y = 2; y < map.height - 1; y++) {
    for (let x = 2; x < map.width - 2; x++) {
      if (!walls.hasTileAt(x, y)) continue;
      const px = x * map.tileWidth + map.tileWidth / 2;
      const py = (y + 1) * map.tileHeight;
      if (
        !walls.hasTileAt(x, y + 1) ||
        map.atTile(x - 1, y).walkable ||
        map.atTile(x + 1, y).walkable
      ) {
        scene.add
          .image(px, py, "abyss-wall", x % 4)
          .setOrigin(0.5, 1)
          .setDepth(depthAt(py));
        count++;
      }
      if (
        x % 12 === 0 &&
        map.atTile(x, y + 1).walkable &&
        [-2, -1, 0, 1, 2].every((dx) => map.atTile(x + dx, y).solid)
      ) {
        const px = x * map.tileWidth + map.tileWidth / 2;
        const py = (y + 1) * map.tileHeight;
        placeArchitecture(scene, 0, px, py, depthAt(py));
        count++;
      } else if (
        y % 12 === 0 &&
        (map.atTile(x + 1, y).walkable || map.atTile(x - 1, y).walkable) &&
        map.atTile(x, y - 1).solid &&
        map.atTile(x, y + 1).solid
      ) {
        const px = x * map.tileWidth + map.tileWidth / 2;
        const py = (y + 1) * map.tileHeight;
        placeArchitecture(
          scene,
          (x + y) % 3 === 0 ? 4 : 0,
          px,
          py,
          depthAt(py),
        );
        count++;
      }
    }
  }
  scene.game.canvas.dataset.architectureCount = String(count);
  walls.setVisible(false);
}
