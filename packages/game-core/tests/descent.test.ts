import { expect, it } from "vitest";
import { Descent, elevation, type DescentInput } from "../src/descent.js";
function start() {
  const g = new Descent();
  g.join(0, "fire", "Ash");
  const p = g.world.party[0]!;
  function step(n: number, input: Partial<DescentInput> = {}) {
    for (let i = 0; i < n; i++) {
      g.input(0, {
        side: 0,
        forward: 0,
        yaw: 0,
        pitch: 0,
        jump: false,
        run: false,
        skill: -1,
        ...input,
      });
      g.step();
    }
  }
  return { g, p, step, w: g.world };
}
it("crosses the bridge with gravity, stair and locked gate collision and input expiry", () => {
  const { g, p, step, w } = start();
  step(1, { jump: true, forward: 1, run: true });
  expect(p.vy).toBeGreaterThan(0);
  for (let i = 0; i < 25; i++) g.step();
  expect(p.y).toBe(0);
  expect(p.z).toBeGreaterThan(-3);
  step(40, { side: -1 });
  expect(p.x).toBeGreaterThan(-5.5);
  p.x = 0;
  p.hp = 1000;
  step(120, { forward: 1, run: true });
  expect(w.gate).toBe(false);
  expect(p.z).toBeCloseTo(-28.8, 0);
  expect(p.y).toBe(elevation(-29));
});
it("retains a shield cast between basic attack packets for exactly one tick", () => {
  const { g, p, step } = start();
  const held = {
    side: 0,
    forward: 0,
    yaw: 0,
    pitch: 0,
    jump: false,
    run: false,
    skill: 0,
  };
  g.input(0, held);
  g.input(0, { ...held, skill: 3 });
  step(1, held);
  expect(p.ward).toBe(3.5);
  expect(p.cool[0]).toBe(0);
  step(1, held);
  expect(p.cool[0]).toBeGreaterThan(0);
  expect(p.ward).toBeLessThan(3.5);
});
it("denies duplicate casts and charges only a legal spell", () => {
  const { p, step, w } = start();
  step(1, { skill: 4 });
  step(1, { skill: 4 });
  expect(w.marks).toHaveLength(1);
  expect(p.mana).toBeCloseTo(68.3);
  expect(w.marks[0]?.x).toBeCloseTo(0.25);
  p.mana = 0;
  step(1, { skill: 3 });
  expect(p.ward).toBe(0);
  step(15);
  expect(w.foes[0]!.hp).toBeLessThan(260);
});
it("supports a live handover without resetting stats and ends an abandoned run", () => {
  const { p, g, w } = start();
  g.join(1, "healer", "Sol");
  w.party[1]!.hp = 42;
  g.leave(1);
  g.join(1, "ice", "Frost");
  expect(w.party[1]!.hp).toBe(42);
  p.hp = 0;
  g.step();
  expect(w.result).toBe("");
  g.leave(1);
  g.step();
  expect(w.result).toBe("defeat");
});
it("defeats the guard and wisps, unseals the throne and wins the boss encounter", () => {
  const { w, p, step } = start();
  for (let i = 0; i < 1000 && !w.result; i++) {
    const target = w.foes.find((f) => f.hp > 0)!;
    const dx = target.x - p.x,
      dz = p.z - target.z;
    const approach = w.gate && p.z > -39;
    const yaw = approach ? 0 : Math.atan2(dx, dz);
    const skill = approach
      ? -1
      : p.cool[4] === 0
        ? 4
        : p.cool[1] === 0 && Math.hypot(dx, dz) < 6
          ? 1
          : p.hp < 110 && !p.cool[3]
            ? 3
            : 0;
    step(1, { yaw, forward: approach ? 1 : 0, run: true, skill });
  }
  expect(w.gate).toBe(true);
  expect(p.z).toBeLessThan(-38);
  expect(w.result).toBe("victory");
});
