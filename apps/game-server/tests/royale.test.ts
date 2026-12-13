import type { Client } from "@colyseus/core";
import { IslandQueue } from "../src/rooms/IslandQueue.js";
import { beforeAll, it, expect } from "vitest";
import { islandCommand } from "@obsidian/shared/coop";
import {
  islandInput,
  stormRadius,
  height,
  clearPoint,
  separation,
  scenery,
} from "@obsidian/game-core";
import { prepareIsland, IslandMatch } from "../src/rooms/islandMatch.js";
beforeAll(async () => {
  await prepareIsland();
});
function roster(count: number, size: number) {
  return Array.from({ length: count / size }, (_, i) =>
    Array.from({ length: size }, (_, j) => ({
      id: "w" + (i * size + j),
      wizard: "ice" as const,
      name: "Mage",
    })),
  );
}
const idle = {
  action: "input",
  seq: 1,
  x: 0,
  z: 0,
  ax: 1,
  az: 0,
  cast: "none",
  take: false,
  jump: false,
} as const;
function advance(m: IslandMatch, n: number) {
  for (let i = 0; i < n; i++) m.step();
}
it("normalizes isometric movement and rejects forged spell and health inputs", () => {
  const d = islandInput(1, -1);
  expect(Math.hypot(d.x, d.z)).toBeCloseTo(1);
  expect(d.z).toBeLessThan(0);
  for (const patch of [
    { hp: 200 },
    { ax: 2 },
    { seq: -1 },
    { x: NaN },
    { cast: "star" },
  ])
    expect(islandCommand.safeParse({ ...idle, ...patch }).success).toBe(false);
  expect(stormRadius(1000)).toBe(82);
  expect(stormRadius(80000)).toBeLessThan(60);
  expect(stormRadius(163000)).toBe(0);
});
it("holds spawn, picks up the starter drop, jumps and lands on the 3D mesh", () => {
  const m = new IslandMatch(roster(1, 1), 1, true, 44);
  try {
    const p = m.frame.players[0]!;
    advance(m, 119);
    expect(p.x).toBe(48);
    expect(m.view(p.id).loot[0]?.kind).toBe("frost");
    m.input(p.id, { ...idle, take: true, jump: true, z: 1 });
    advance(m, 6);
    expect(p.spell).toBe("frost");
    expect(p.z).toBeGreaterThan(1);
    expect(p.y - height(p.x, p.z)).toBeGreaterThan(0.7);
    m.input(p.id, { ...idle, seq: 2, cast: "special" });
    m.input(p.id, { ...idle, seq: 3 });
    m.input(p.id, { ...idle, seq: 1, x: -1 });
    m.step();
    expect(m.frame.shots.filter((s) => s.owner === p.id)).toHaveLength(3);
    advance(m, 20);
    expect(p.y).toBeCloseTo(height(p.x, p.z), 1);
    expect(p.x).toBeCloseTo(48, 0);
  } finally {
    m.dispose();
  }
});
it("hides legendary drops until nearby and awards the last surviving squad", () => {
  const m = new IslandMatch(roster(32, 4), 4, false, 8);
  try {
    const p = m.frame.players[0]!;
    expect(m.frame.players.every((a) => clearPoint(a, 0.42))).toBe(true);
    expect(m.view(p.id).loot.some((l) => l.kind === "star")).toBe(false);
    m.frame.loot.push({ kind: "star", id: 9000, x: p.x, z: p.z });
    expect(m.view(p.id).loot.some((l) => l.kind === "star")).toBe(true);
    expect(m.view("w24").loot.some((l) => l.id === 9000)).toBe(false);
    advance(m, 120);
    m.input(p.id, { ...idle, take: true });
    m.step();
    expect(p.relic).toBe("star");
    for (const q of m.frame.players.slice(4)) m.disconnect(q.id);
    m.step();
    expect(m.frame.winner).toBe(0);
  } finally {
    m.dispose();
  }
});
it("blocks a moving wizard against a solid landmark and resolves storm damage", () => {
  const m = new IslandMatch(roster(16, 2), 2, false, 2);
  try {
    const p = m.frame.players[0]!;
    const landmark = scenery
      .filter((t) => t.kind === "pagoda")
      .sort((a, b) => separation(a, p) - separation(b, p))[0]!;
    advance(m, 120);
    for (let i = 1; i <= 90; i++) {
      const a = Math.atan2(landmark.z - p.z, landmark.x - p.x);
      m.input(p.id, { ...idle, seq: i, x: Math.cos(a), z: Math.sin(a) });
      m.step();
      expect(separation(p, landmark)).toBeGreaterThan(landmark.radius + 0.3);
    }
    expect(separation(p, landmark)).toBeLessThan(landmark.radius + 1);
    m.frame.time = 163000;
    advance(m, 10);
    expect(p.hp).toBe(91);
  } finally {
    m.dispose();
  }
});
it("simulates combat through a complete practice battle", () => {
  const m = new IslandMatch([], 1, true, 46);
  try {
    advance(m, 3600);
    expect(m.frame.winner).not.toBeNull();
    expect(m.frame.players.filter((p) => p.hp > 0).length).toBeLessThanOrEqual(
      1,
    );
    expect(m.frame.players.some((p) => p.kills > 0)).toBe(true);
  } finally {
    m.dispose();
  }
}, 30000);

it("resets the 16-player countdown on departure and launches after twelve seconds at quorum", async () => {
  const q = new IslandQueue();
  const frames: number[] = [];
  const seats = roster(16, 1)
    .flat()
    .map((p) => ({
      id: p.id,
      profile: { displayName: p.name },
      client: {
        send(type: string, data: { startCount: number }) {
          if (type === "island") frames.push(data.startCount);
        },
      } as Client,
    }));
  try {
    const join = (p: (typeof seats)[number]) =>
      q.handle(p, { action: "create", size: 1, wizard: "wind" });
    seats.forEach(join);
    await prepareIsland();
    seats.forEach((p) => q.handle(p, { action: "search" }));
    const tick = (seconds: number) => {
      for (let i = 0; i < seconds * 20; i++) q.step();
    };
    tick(10);
    q.leave(seats[0]!.id);
    tick(4);
    expect(frames).toHaveLength(0);
    join(seats[0]!);
    q.handle(seats[0]!, { action: "search" });
    tick(11);
    expect(frames).toHaveLength(0);
    tick(1);
    expect(frames).toEqual(Array(16).fill(16));
  } finally {
    q.dispose();
  }
});
