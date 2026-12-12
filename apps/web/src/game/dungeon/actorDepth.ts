import type Phaser from "phaser";
import { dungeonLayerDepths, type DungeonZone } from "@obsidian/game-core";

// Animated Tiled cells can acquire a GID that was absent at map load.
// Resolve the live atlas region before a pooled image requests it.
function frameFor(tile: Phaser.Tilemaps.Tile) {
  const tileset = tile.tileset;
  const texture = tileset?.image;
  const name = "dungeon-occluder-" + tile.index;
  if (!texture) throw new Error("Missing dungeon texture for " + name);
  if (!texture.has(name)) {
    const uv = tileset?.getTileTextureCoordinates(tile.index) as
      { x: number; y: number } | null | undefined;
    if (!uv) throw new Error("Missing dungeon coordinates for " + name);
    texture.add(name, 0, uv.x, uv.y, tile.width, tile.height);
  }
  return { texture, name };
}

/** Ground and lava remain batched layers. Only actor occluders join the Y sort. */
export function sortDungeonOccluders(
  scene: Phaser.Scene,
  map: Phaser.Tilemaps.Tilemap,
  layers: Phaser.Tilemaps.TilemapLayer[],
  sections: DungeonZone[] = [],
  modularWalls = false,
) {
  const depthAt = (y: number) =>
    dungeonLayerDepths.Walls + (y / (map.heightInPixels + 1)) * 14;
  const groups = new Map<string, Phaser.Tilemaps.Tile[]>();
  const pool: Phaser.GameObjects.Image[] = [];
  const visible = new Map<Phaser.Tilemaps.Tile, Phaser.GameObjects.Image>();
  function render(tile: Phaser.Tilemaps.Tile, index?: number) {
    const { texture, name: frame } = frameFor(tile);
    const image =
      index === undefined
        ? scene.add.image(0, 0, texture, frame)
        : (pool[index] ??
          (pool[index] = scene.add.image(0, 0, texture, frame)));
    visible.set(tile, image);
    image
      .setTexture(texture.key, frame)
      .setPosition(tile.pixelX + tile.width / 2, tile.pixelY + tile.height / 2)
      .setFlip(tile.flipX, tile.flipY)
      .setRotation(tile.rotation)
      .setAlpha(tile.alpha)
      .setDepth(depthAt(tile.pixelY + tile.height))
      .setVisible(true);
  }
  for (const layer of layers) {
    if (modularWalls && layer.layer.name === "Walls") {
      layer.setVisible(false);
      continue;
    }
    if (
      !["Walls", "Obstacles", "Decorations", "Overhead"].includes(
        layer.layer.name,
      )
    )
      continue;
    layer.forEachTile(
      (tile) => {
        if (!sections.length) {
          render(tile);
          return;
        }
        const section = sections.find(
          (s) =>
            tile.pixelX >= s.x &&
            tile.pixelX < s.x + s.width &&
            tile.pixelY >= s.y &&
            tile.pixelY < s.y + s.height,
        );
        if (section) {
          const group = groups.get(section.id) ?? [];
          group.push(tile);
          groups.set(section.id, group);
        }
      },
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      { isNotEmpty: true },
    );
    layer.setVisible(false);
  }
  if (sections.length) {
    let active = "";
    function switchSection() {
      const camera = scene.cameras.main;
      const x = camera.midPoint.x,
        y = camera.midPoint.y;
      const section = sections.find(
        (s) => x >= s.x && y >= s.y && x < s.x + s.width && y < s.y + s.height,
      );
      if (!section) return;
      const bucket = 128,
        left = Math.floor(camera.worldView.left / bucket),
        top = Math.floor(camera.worldView.top / bucket),
        right = Math.ceil(camera.worldView.right / bucket),
        bottom = Math.ceil(camera.worldView.bottom / bucket);
      const key = [section.id, left, top, right, bottom].join("/");
      if (key === active) return;
      active = key;
      const tiles = (groups.get(section.id) ?? []).filter(
        (tile) =>
          tile.pixelX >= (left - 1) * bucket &&
          tile.pixelX <= (right + 1) * bucket &&
          tile.pixelY >= (top - 1) * bucket &&
          tile.pixelY <= (bottom + 1) * bucket,
      );
      visible.clear();
      tiles.forEach(render);
      for (let i = tiles.length; i < pool.length; i++)
        pool[i]!.setVisible(false);
    }
    switchSection();
    scene.events.on("postupdate", switchSection);
    scene.events.once("shutdown", () =>
      scene.events.off("postupdate", switchSection),
    );
  }
  return {
    depthAt,
    refresh(tile: Phaser.Tilemaps.Tile) {
      const image = visible.get(tile);
      if (image) image.setFrame(frameFor(tile).name);
    },
  };
}
