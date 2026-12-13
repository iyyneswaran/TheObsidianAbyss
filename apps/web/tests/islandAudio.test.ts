import { expect, it, vi } from "vitest";
import { effects, islandSounds } from "../src/audio/island.js";
import { soundBuffer } from "../src/audio/sound.js";
import type { SkyFrame } from "@obsidian/game-core";
const ctx = {
  createBuffer: (_: number, len: number) => {
    const data = new Float32Array(len);
    return { getChannelData: () => data };
  },
} as unknown as AudioContext;
it("synthesizes distinct, bounded battle cues with silent endpoints", () => {
  const signatures = new Set<number>();
  for (const name of Object.keys(effects)) {
    const data = soundBuffer(ctx, "isle:" + name, false).getChannelData(0);
    expect(data.every((v) => Number.isFinite(v) && Math.abs(v) <= 1)).toBe(
      true,
    );
    expect(Math.max(...data)).toBeGreaterThan(0.02);
    expect(Math.abs(data.at(-1)!)).toBeLessThan(0.01);
    signatures.add(data[125]!);
  }
  expect(signatures.size).toBe(Object.keys(effects).length);
});
it("uses confirmed transitions once and filters distant wizards", () => {
  const play = vi.fn();
  const p = {
    id: "w",
    team: 0,
    hp: 100,
    x: 0,
    z: 0,
    cool: 0,
    special: 0,
    jump: 0,
    shield: 0,
  };
  const old = {
    players: [p, { ...p, id: "e", x: 40 }],
    radius: 82,
    time: 18000,
    winner: null,
  } as SkyFrame;
  const now = {
    ...old,
    time: 18100,
    radius: 81,
    players: old.players.map((a) =>
      a.id === "w"
        ? { ...a, jump: 820, spell: "frost" as const, special: 4100 }
        : { ...a, cool: 500 },
    ),
  };
  islandSounds(old, now, "w", play);
  islandSounds(now, now, "w", play);
  expect(play.mock.calls.map((c) => c[0])).toEqual([
    "isle:storm",
    "isle:jump",
    "isle:pickup",
    "isle:frost",
  ]);
  islandSounds(now, { ...now, winner: 0, time: 18200 }, "w", play);
  expect(play).toHaveBeenLastCalledWith("isle:victory", "sfx", 0, 6);
});
