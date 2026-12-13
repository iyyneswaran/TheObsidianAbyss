import {
  normalizeMovement,
  playerFacing,
  type PlayerTransform,
  type WorldPoint,
} from "./movement.js";
import type { CombatClass } from "./combat/balance.js";

export const zones = {
  village: "Arcane Kingdom",
  grotto: "Moonroot Grotto",
  vault: "Sunken Treasury",
};
export type Region = keyof typeof zones;
export const goods = {
  fish: "Moonfin",
  shard: "Star crystal",
  mint: "Wild mint",
  tonic: "Swift tonic",
  charm: "Star pendant",
};
export type Good = keyof typeof goods;
export type Bag = Record<Good, number> & {
  marks: number;
  swiftUntil: number;
  grotto: number;
  vault: number;
};
export interface Villager extends PlayerTransform {
  companion?: string;
  id: string;
  name: string;
  wizard: CombatClass;
  zone: Region;
  charm: boolean;
  fishing: boolean;
}
export interface KingdomFrame {
  time: number;
  players: Villager[];
}
export interface Offer {
  id: string;
  from: string;
  to: string;
  give: Good;
  want: Good;
  expires: number;
}
export const distanceBetween = (a: WorldPoint, b: WorldPoint) =>
  Math.hypot(a.x - b.x, a.y - b.y);
export const spawnVillage = { x: 790, y: 592 };
export const places = {
  herbalist: { x: 560, y: 517, name: "Elara · Apothecary", wizard: "healer" },
  trader: { x: 1000, y: 517, name: "Silas · Star market", wizard: "ice" },
  forge: { x: 1240, y: 529, name: "Orin · Forge", wizard: "earth" },
  angler: { x: 322, y: 721, name: "Moonfin Pier" },
  garden: { x: 236, y: 533, name: "Mira · Herb garden", wizard: "wind" },
  gate: { x: 792, y: 200, name: "Dungeon gate" },
  arena: { x: 1370, y: 774, name: "Battle Arena" },
  grotto: { x: 149, y: 175, name: "Hollow root" },
  vault: { x: 1455, y: 185, name: "Ruined tower" },
  chest: { x: 416, y: 122, name: "Treasure chest" },
  exit: { x: 416, y: 435, name: "Return to village" },
} as const;
export type Place = keyof typeof places;
export const stops: Record<Place, WorldPoint> = {
  herbalist: { x: 609, y: 548 },
  trader: { x: 949, y: 548 },
  forge: { x: 1188, y: 548 },
  garden: { x: 285, y: 538 },
  angler: { x: 322, y: 722 },
  gate: { x: 792, y: 248 },
  arena: { x: 1362, y: 801 },
  grotto: { x: 196, y: 220 },
  vault: { x: 1404, y: 212 },
  exit: { x: 416, y: 398 },
  chest: { x: 416, y: 170 },
};
export const locations = (zone: Region) =>
  (Object.keys(places) as Place[]).filter(
    (k) => (zone === "village") !== ["chest", "exit"].includes(k),
  );
export const inReach = (p: WorldPoint & { zone: Region }, key: Place) =>
  locations(p.zone).includes(key) && distanceBetween(p, places[key]) <= 72;
export function closestPlace(p: WorldPoint & { zone: Region }) {
  return locations(p.zone)
    .filter((k) => inReach(p, k))
    .sort(
      (a, b) => distanceBetween(p, places[a]) - distanceBetween(p, places[b]),
    )[0];
}
export function worldTime(time: number) {
  const phase = (time % 480000) / 480000;
  const hour = Math.floor((phase * 24 + 8) % 24);
  const weather = (
    ["Clear", "Rain", "Fireflies", "Clear", "Rain", "Fireflies"] as const
  )[Math.floor(time / 70000) % 6]!;
  return {
    hour,
    weather,
    night: Math.min(
      1,
      Math.max(0, 0.22 - 0.96 * Math.sin((phase + 2 / 24) * Math.PI * 2)),
    ),
  };
}

// Rectangles describe connected lawns, lanes and piers in the artwork's pixel coordinates.
type Rect = readonly [number, number, number, number];
const village: Rect[] = [
  [391, 345, 1180, 581],
  [507, 315, 1060, 374],
  [642, 268, 985, 353],
  [723, 167, 865, 300],
  [687, 557, 897, 730],
  [714, 696, 866, 920],
  [655, 576, 929, 616],
  [312, 332, 452, 392],
  [348, 343, 465, 519],
  [176, 515, 502, 547],
  [287, 499, 485, 531],
  [128, 167, 183, 214],
  [151, 201, 212, 228],
  [184, 222, 308, 252],
  [266, 237, 421, 346],
  [275, 316, 451, 350],
  [219, 523, 297, 647],
  [165, 604, 374, 636],
  [274, 620, 368, 666],
  [329, 652, 553, 696],
  [292, 689, 374, 732],
  [306, 538, 647, 636],
  [485, 587, 715, 684],
  [540, 675, 627, 706],
  [1139, 473, 1408, 535],
  [1375, 396, 1411, 617],
  [1379, 525, 1450, 616],
  [1170, 536, 1376, 660],
  [1113, 629, 1420, 684],
  [1187, 669, 1383, 738],
  [1260, 716, 1470, 833],
  [880, 582, 1230, 667],
  [1006, 647, 1131, 726],
  [1070, 695, 1223, 768],
  [1160, 309, 1270, 364],
  [1190, 289, 1337, 335],
  [1263, 233, 1318, 304],
  [1290, 209, 1445, 249],
  [1340, 180, 1473, 225],
  [986, 279, 1090, 360],
  [1033, 229, 1289, 303],
  [321, 226, 524, 340],
  [480, 247, 687, 323],
];
const blocks: Rect[] = [
  [703, 418, 883, 515],
  [730, 512, 853, 521],
  [504, 432, 636, 498],
  [948, 428, 1071, 499],
  [1125, 366, 1160, 472],
  [1195, 463, 1291, 508],
  [1295, 454, 1362, 511],
  [432, 604, 501, 655],
  [377, 569, 448, 610],
  [460, 288, 499, 330],
  [1111, 278, 1158, 336],
  [1296, 572, 1331, 629],
  [1129, 648, 1171, 704],
  [1351, 660, 1396, 714],
  [1271, 685, 1310, 742],
  [1431, 698, 1471, 750],
  [1280, 798, 1328, 839],
  [1411, 806, 1450, 837],
];
const underground: Rect[] = [
  [132, 164, 664, 336],
  [228, 149, 605, 363],
  [379, 117, 454, 450],
  [352, 161, 482, 405],
];
const contains = ([l, t, r, b]: Rect, x: number, y: number) =>
  x >= l && x <= r && y >= t && y <= b;
export function walkable(zone: Region, x: number, y: number) {
  return zone === "village"
    ? village.some((r) => contains(r, x, y)) &&
        !blocks.some((r) => contains(r, x, y))
    : underground.some((r) => contains(r, x, y));
}
export function walk(
  p: PlayerTransform & { zone: Region },
  direction: WorldPoint,
  pixels: number,
) {
  const d = normalizeMovement(direction);
  p.facing = playerFacing(d, p.facing);
  const start = { x: p.x, y: p.y };
  for (let left = pixels; left > 0; left -= 3) {
    const n = Math.min(3, left);
    if (walkable(p.zone, p.x + d.x * n, p.y)) p.x += d.x * n;
    if (walkable(p.zone, p.x, p.y + d.y * n)) p.y += d.y * n;
  }
  p.moving = distanceBetween(start, p) > 0.01;
}

// A shared 10px navigation grid keeps tap-to-walk routes off roofs and water.
const grids = new Map<Region, Set<number>>();
export function pathTo(zone: Region, start: WorldPoint, end: WorldPoint) {
  const key = (p: WorldPoint) =>
    Math.round(p.y / 10) * 200 + Math.round(p.x / 10);
  const point = (n: number) => ({
    x: (n % 200) * 10,
    y: Math.floor(n / 200) * 10,
  });
  let grid = grids.get(zone);
  if (!grid) {
    grid = new Set<number>();
    for (let y = 0; y < 100; y++)
      for (let x = 0; x < 159; x++)
        if (walkable(zone, x * 10, y * 10)) grid.add(y * 200 + x);
    grids.set(zone, grid);
  }
  function nearby(p: WorldPoint) {
    const n = key(p);
    if (grid!.has(n)) return n;
    let best = -1,
      dist = 46;
    for (const k of grid!) {
      const d = distanceBetween(point(k), p);
      if (d < dist) {
        dist = d;
        best = k;
      }
    }
    return best;
  }
  const first = nearby(start),
    last = nearby(end);
  if (first === -1 || last === -1) return [];
  const queue = [first],
    via = new Map([[first, -1]]);
  for (let i = 0; i < queue.length; i++) {
    const n = queue[i]!;
    if (n === last) break;
    for (const step of [1, -1, 200, -200, 199, 201, -199, -201]) {
      const next = n + step;
      if (!grid.has(next) || via.has(next)) continue;
      if (
        Math.abs(step) % 200 !== 0 &&
        Math.abs(step) > 1 &&
        (!grid.has(n + Math.sign(step) * 200) ||
          !grid.has(next - Math.sign(step) * 200))
      )
        continue;
      queue.push(next);
      via.set(next, n);
    }
  }
  if (!via.has(last)) return [];
  const path: WorldPoint[] = [];
  for (let n = last; n !== -1; n = via.get(n)!) path.push(point(n));
  return path.reverse();
}
