import { it, expect } from "vitest";
import {
  walkable,
  worldTime,
  walk,
  pathTo,
  places,
  spawnVillage,
  inReach,
  locations,
  distanceBetween,
  type Region,
} from "../src/index.js";
it("keeps kingdom movement off the fountain, stalls and water", () => {
  for (const [x, y] of [
    [791, 479],
    [556, 466],
    [1001, 451],
    [90, 772],
  ] as const)
    expect(walkable("village", x, y)).toBe(false);
  const p = {
    ...spawnVillage,
    facing: "down" as const,
    moving: false,
    zone: "village" as const,
  };
  walk(p, { x: 0, y: -1 }, 350);
  expect(p.y).toBeGreaterThan(521);
  expect(p.facing).toBe("up");
  expect(pathTo("village", spawnVillage, { x: 100, y: 770 })).toEqual([]);
});
for (const zone of ["village", "grotto", "vault"] as Region[]) {
  it(
    "walks between all " +
      zone +
      " points of interest without crossing solid terrain",
    () => {
      const p = {
        ...(zone === "village" ? spawnVillage : { x: 416, y: 365 }),
        facing: "up" as const,
        moving: false,
        zone,
      };
      for (const k of locations(zone)) {
        const path = pathTo(zone, p, places[k]);
        expect(path.length, k).toBeGreaterThan(0);
        for (const node of path) {
          for (let step = 0; step < 4 && distanceBetween(p, node) > 0.1; step++)
            walk(
              p,
              { x: node.x - p.x, y: node.y - p.y },
              Math.min(9, distanceBetween(p, node)),
            );
          expect(
            distanceBetween(p, node),
            k + JSON.stringify(node),
          ).toBeLessThan(0.1);
        }
        expect(inReach(p, k)).toBe(true);
      }
    },
  );
}
it("cycles through light, rain and fireflies on a common time base", () => {
  expect(worldTime(0)).toMatchObject({ hour: 8, weather: "Clear" });
  expect(worldTime(70000).weather).toBe("Rain");
  expect(worldTime(140000).weather).toBe("Fireflies");
  expect(worldTime(320000).night).toBeGreaterThan(0.9);
  expect(worldTime(480000).hour).toBe(8);
});
