import { beforeAll, expect, it, vi } from "vitest";
import type { Client } from "@colyseus/core";
import {
  bossSchedule,
  type SkyFrame,
  type BossLobby,
} from "@obsidian/game-core";
import { IslandMatch, prepareIsland } from "../src/rooms/islandMatch.js";
import { practiceAlly } from "../src/rooms/eclipse.js";
import { BossEvents } from "../src/rooms/BossEvents.js";
import type { GameProgression } from "../src/party/progression.js";

beforeAll(async () => {
  await prepareIsland();
});
function players(n: number) {
  return Array.from({ length: n }, (_, i) => [
    { id: "p" + i, name: "Wizard" + i, wizard: "fire" as const },
  ]);
}
it("opens for five minutes every quarter hour and rejects rosters outside the limits", () => {
  expect(bossSchedule(0)).toEqual({ opensIn: 0, closesIn: 300000 });
  expect(bossSchedule(300000)).toEqual({ opensIn: 600000, closesIn: 0 });
  expect(bossSchedule(1799999).opensIn).toBe(1);
  for (const n of [9, 21])
    expect(() => new IslandMatch(players(n), 1, false, 4, true)).toThrow(
      "Invalid island roster",
    );
});
it("wipes stationary wizards and ends a timed-out raid", () => {
  const match = new IslandMatch(players(20), 1, false, 4, true);
  try {
    for (let i = 0; i < 600; i++) match.step();
    expect(match.frame.winner).toBe(1);
    expect(match.frame.players.every((p) => p.hp === 0)).toBe(true);
  } finally {
    match.dispose();
  }
  const timer = new IslandMatch(players(10), 1, false, 5, true);
  try {
    timer.frame.time = 179950;
    timer.step();
    expect(timer.frame.winner).toBe(1);
  } finally {
    timer.dispose();
  }
});
it("scales health with the group and can be beaten by dodging and sustained fire", () => {
  for (const n of [10, 20]) {
    const match = new IslandMatch(players(n), 1, false, 1, true);
    const f = match.frame;
    try {
      expect(f.boss!.hp).toBe(n * 5000);
      const phases = new Set<number>();
      for (let i = 1; i <= 3750 && f.winner === null; i++) {
        for (const p of f.players) {
          const cmd = practiceAlly(p, f.boss!, f.time);
          match.input(p.id, { ...cmd, seq: i });
        }
        match.step();
        phases.add(f.boss!.phase);
      }
      expect([...phases]).toEqual([1, 2, 3]);
      expect(f.winner).toBe(0);
      expect(f.boss!.hp).toBe(0);
      expect(f.time).toBeGreaterThan(85000);
    } finally {
      match.dispose();
    }
  }
}, 30000);
it("keeps queued players separate, cancels below ten and caps at twenty", async () => {
  let now = 899000;
  const save = vi.fn();
  const events = new BossEvents(
    {
      processedGameEvent: { createMany: save },
    } as unknown as GameProgression["db"],
    () => now,
  );
  const guests = players(21)
    .flat()
    .map(({ id }) => {
      const status: { lobby?: BossLobby; frame?: SkyFrame } = {};
      const client = {
        send(kind: string, data: unknown) {
          if (kind === "bossLobby") status.lobby = data as BossLobby;
          if (kind === "island") status.frame = data as SkyFrame;
        },
      } as unknown as Client;
      return { id, profile: { id, displayName: id }, client, status };
    });
  const join = (g: (typeof guests)[number]) =>
    events.handle(g, { action: "queue", wizard: "ice" });
  const tick = () => {
    for (let i = 0; i < 20; i++) events.step();
  };
  try {
    for (const g of guests) {
      events.handle(g, { action: "watch" });
      join(g);
    }
    await prepareIsland();
    tick();
    expect(guests[0]!.status.lobby?.waiting).toBe(21);
    expect(guests[0]!.status.frame).toBeUndefined();
    for (const g of guests.slice(10)) events.handle(g, { action: "cancel" });
    now += 1000;
    tick();
    expect(guests[1]!.status.lobby?.launchIn).toBe(20000);
    events.leave(guests[0]!);
    tick();
    expect(guests[1]!.status.lobby?.launchIn).toBeNull();
    for (const g of guests.slice(10)) join(g);
    tick();
    expect(guests[1]!.status.frame?.players.length).toBe(20);
    expect(guests[1]!.status.frame?.practice).toBe(false);
    expect(guests[0]!.status.frame).toBeUndefined();
    expect(save).not.toHaveBeenCalled();
    // The first active player stays idle. The other 19 play every tick from
    // the latest broadcast. Check the actual win path, including qualification.
    for (let i = 1; i <= 3750; i++) {
      const f = guests[1]!.status.frame!;
      if (f.winner !== null) break;
      for (const g of guests.slice(2)) {
        const p = f.players.find((a) => a.id === g.id)!;
        const cmd = practiceAlly(p, f.boss!, f.time);
        events.handle(g, { ...cmd, seq: i });
      }
      events.step();
    }
    await Promise.resolve();
    await Promise.resolve();
    expect(guests[1]!.status.frame!.winner).toBe(0);
    expect(save).toHaveBeenCalledTimes(1);
    const awards = save.mock.calls[0]![0].data as { profileId: string }[];
    expect(awards.map((a) => a.profileId)).not.toContain(guests[1]!.profile.id);
    expect(awards.length).toBeGreaterThan(10);
  } finally {
    events.dispose();
  }
}, 45000);
