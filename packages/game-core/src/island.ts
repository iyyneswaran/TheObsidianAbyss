import type { CombatClass } from "./combat/balance.js";
export type Point = { x: number; z: number };
export type Position = Point & { y: number };
export const separation = (a: Point, b: Point) =>
  Math.hypot(a.x - b.x, a.z - b.z);
export const islandRadius = 82;
export function randomStream(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export function height(x: number, z: number) {
  const r = Math.hypot(x, z);
  const coast = 82 + 3 * Math.sin(x * 0.14) + 2 * Math.cos(z * 0.24);
  const hill =
    1.35 * Math.sin(x * 0.14) * Math.sin(z * 0.135) +
    0.65 * Math.sin((x + z) * 0.21) +
    3.8 * Math.exp(-((x + 28) ** 2 + (z - 20) ** 2) / 165);
  return Math.max(
    -5,
    2.7 +
      hill * Math.min(1, Math.max(0, (r - 9) / 12)) -
      Math.max(0, r - coast + 3) * 0.85,
  );
}
export function groundMesh() {
  const vertices: number[] = [],
    indices: number[] = [];
  for (let z = -94; z <= 94; z += 2)
    for (let x = -94; x <= 94; x += 2) {
      const i = vertices.length / 3;
      vertices.push(x, height(x, z), z);
      if (x < 94 && z < 94)
        indices.push(i, i + 95, i + 1, i + 1, i + 95, i + 96);
    }
  return {
    vertices: new Float32Array(vertices),
    indices: new Uint32Array(indices),
  };
}
export function onRoad(x: number, z: number) {
  const r = Math.hypot(x, z);
  return (
    r < 9 ||
    Math.abs(r - 48) < 2.1 ||
    Math.abs(r - 23) < 1.6 ||
    Math.abs(Math.sin(Math.atan2(z, x) * 4) * r) < 6
  );
}
export interface Landmark extends Point {
  radius: number;
  kind: "tree" | "stone" | "pillar" | "pagoda" | "crystal";
  size: number;
}
export function landmarks() {
  const list: Landmark[] = [],
    roll = randomStream(4510);
  function place(
    x: number,
    z: number,
    kind: Landmark["kind"],
    radius: number,
    size: number,
  ) {
    if (list.some((l) => separation(l, { x, z }) < l.radius + radius + 1.25))
      return;
    list.push({ x, z, kind, radius, size });
  }
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) * Math.PI) / 4;
    for (const r of [8, 38, 56]) {
      const x = r * Math.cos(a),
        z = r * Math.sin(a);
      if (r === 8) place(x, z, "pillar", 0.86, 1);
      else {
        place(x, z, r === 38 ? "pagoda" : "crystal", r === 38 ? 2.45 : 1, 1);
        for (const d of [-1, 1]) place(x + d * 4, z + 3, "pillar", 0.68, 0.8);
      }
    }
  }
  for (let i = 0; i < 600; i++) {
    const a = roll() * Math.PI * 2,
      r = Math.sqrt(roll()) * 81,
      x = r * Math.cos(a),
      z = r * Math.sin(a);
    if (r < 11 || onRoad(x, z) || height(x, z) < 1) continue;
    const size = 0.65 + roll() * 0.68,
      kind = roll() < 0.7 ? "tree" : roll() < 0.7 ? "stone" : "crystal";
    place(x, z, kind, size * (kind === "tree" ? 0.53 : 0.95), size);
  }
  return list;
}
export const scenery = landmarks();
export function clearPoint(p: Point, gap = 0.9) {
  return (
    height(p.x, p.z) > 0.6 &&
    !scenery.some((t) => separation(t, p) < t.radius + gap)
  );
}
export const drops = {
  frost: "Frost fan",
  flare: "Solar burst",
  robe: "Ward mantle",
  boots: "Gale boots",
  potion: "Life elixir",
  star: "Crown of dawn",
  moon: "Moonstone",
};
export type Drop = keyof typeof drops;
export type Loot = Point & { id: number; kind: Drop };
export type IslandSeat = {
  crowned?: boolean;
  id: string;
  name: string;
  wizard: CombatClass;
  companion?: string;
  bot?: boolean;
};
export type Wanderer = IslandSeat &
  Position & {
    team: number;
    hp: number;
    shield: number;
    kills: number;
    boots: boolean;
    spell: "frost" | "flare" | null;
    relic: "star" | "moon" | null;
    vx: number;
    vz: number;
    aimX: number;
    aimZ: number;
    cool: number;
    special: number;
    slow: number;
    flash: number;
    jump: number;
  };
export type Globule = Position & {
  id: number;
  owner: string;
  type: "bolt" | "frost" | "flare";
  vx: number;
  vz: number;
  vy: number;
  life: number;
};
export type WorldBoss = {
  hp: number;
  maxHp: number;
  phase: number;
  ends: number;
  attack: "meteors" | "nova" | "eclipse";
  castAt: number;
  pulse: number;
  targets: Point[];
  radius: number;
  damage: Record<string, number>;
};
export type BossLobby = {
  me: string;
  waiting: number;
  queued: boolean;
  opensIn: number;
  closesIn: number;
  launchIn: number | null;
  crowned: boolean;
};
export const bossPeriod = 900000,
  bossWindow = 300000;
export function bossSchedule(now: number) {
  const elapsed = now % bossPeriod;
  return {
    opensIn: elapsed < bossWindow ? 0 : bossPeriod - elapsed,
    closesIn: Math.max(0, bossWindow - elapsed),
  };
}
export type SkyFrame = {
  boss?: WorldBoss;
  players: Wanderer[];
  loot: Loot[];
  shots: Globule[];
  radius: number;
  time: number;
  winner: number | null;
  startCount: number;
  practice: boolean;
};
export type Fleet = {
  me: string;
  members: IslandSeat[];
  code: string;
  size: 1 | 2 | 4;
  queued: boolean;
  waiting: number;
  countdown: number;
};
export function stormRadius(ms: number) {
  return Math.max(0, islandRadius * (1 - Math.max(0, ms - 18000) / 145000));
}
export function islandInput(x: number, z: number) {
  const d = Math.max(1, Math.hypot(x, z));
  return { x: (x * 0.8 + z * 0.6) / d, z: (z * 0.8 - x * 0.6) / d };
}
export function nearDrop(p: Wanderer, loot: Loot[]) {
  return loot
    .filter(
      (l) =>
        separation(p, l) < 2.65 &&
        l.kind !== p.spell &&
        l.kind !== p.relic &&
        !(l.kind === "boots" && p.boots) &&
        !(l.kind === "potion" && p.hp >= 100) &&
        !(l.kind === "robe" && p.shield >= 50),
    )
    .sort((a, b) => separation(p, a) - separation(p, b))[0];
}
