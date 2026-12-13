import { expect, it } from "vitest";
import { eggReward, followPoint, bonus, species } from "../src/index.js";
it("awards on one roll out of five and guarantees the fifth victory after misses", () => {
  expect([0, 1, 2, 3, 4].map((roll) => eggReward(0, roll).eggs)).toEqual([
    1, 0, 0, 0, 0,
  ]);
  let dry = 0;
  for (let i = 1; i <= 4; i++) {
    dry = eggReward(dry, 1).dryWins;
    expect(dry).toBe(i);
  }
  expect(eggReward(dry, 3)).toEqual({ eggs: 1, dryWins: 0 });
});
it("keeps a stable follow distance across frame rates and snaps on a portal jump", () => {
  const start = { x: 0, y: 0 },
    goal = { x: 40, y: 20 };
  const one = followPoint(start, goal, 80);
  expect(one.x).toBeGreaterThan(0);
  expect(one.x).toBeLessThan(goal.x);
  expect(followPoint(followPoint(start, goal, 40), goal, 40).x).toBeCloseTo(
    one.x,
  );
  expect(followPoint(goal, { x: 600, y: 110 }, 10)).toEqual({ x: 600, y: 110 });
});
it("doubles only the active species ability on evolution", () => {
  for (const kind of species) {
    const pet = { kind, evolved: false };
    expect(bonus(pet, kind)).toBeGreaterThan(0);
    expect(bonus({ ...pet, evolved: true }, kind)).toBe(2 * bonus(pet, kind));
    for (const other of species)
      if (other !== kind) expect(bonus(pet, other)).toBe(0);
    expect(bonus(null, kind)).toBe(0);
  }
});
