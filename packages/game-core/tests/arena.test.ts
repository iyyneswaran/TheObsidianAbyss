import { describe, expect, it } from "vitest";
import {
  ArenaMatch,
  arenaBounds,
  loadouts,
  abilitySlots,
  type CombatClass,
  type AbilitySlot,
} from "../src/index.js";
const roster = (side: string, ...wizards: CombatClass[]) =>
  wizards.map((wizard, i) => ({ wizard, name: wizard, id: side + i }));
function duo(a: CombatClass = "lightning", b: CombatClass = "fire") {
  return new ArenaMatch(
    roster("a", a, a === "healer" ? "ice" : "healer"),
    roster("b", b, b === "ice" ? "earth" : "ice"),
  );
}
function cast(
  m: ArenaMatch,
  slot: AbilitySlot = "BASIC",
  id = "a0",
  x = 365,
  y = 257,
) {
  m.cast(id, { slot, x, y, sequence: 1 });
}
function advance(m: ArenaMatch, ms: number) {
  for (let t = 0; t < ms; t += 50) m.step(50);
}
describe("Twilight Shrine Village", () => {
  it.each([2, 4])(
    "finishes a match with teams of %i through movement and spell damage alone",
    (size) => {
      const team: CombatClass[] = ["lightning", "ice", "fire", "earth"];
      const m = new ArenaMatch(
        roster("a", ...team.slice(0, size)),
        roster("b", ...team.slice(0, size)),
      );
      for (let tick = 0; tick < 1800 && m.frame.phase !== "over"; tick++) {
        for (const p of m.frame.players.filter((player) => player.side === 0)) {
          const target = m.frame.players.find((t) => t.side === 1 && t.hp > 0);
          if (!target) continue;
          const x = target.x - p.x,
            y = target.y - p.y;
          if (Math.hypot(x, y) > 125) m.move(p.id, Math.sign(x), Math.sign(y));
          else m.move(p.id, 0, 0);
          cast(m, "BASIC", p.id, target.x, target.y);
        }
        m.step(50);
      }
      expect(m.frame).toMatchObject({
        phase: "over",
        score: [3, 0],
        round: 3,
        winner: 0,
      });
    },
  );
  it("rejects incomplete, mixed-size, duplicate class and duplicate player rosters", () => {
    const a = roster("a", "fire", "ice");
    for (const invalid of [
      a,
      roster("b", "earth"),
      roster("b", "ice", "ice"),
      roster("b", "earth", "fire", "ice", "wind"),
    ])
      expect(() => new ArenaMatch(a, invalid)).toThrow();
  });
  it("gates movement during countdown, normalizes input, expires held keys and clamps to the river", () => {
    const m = duo(),
      p = m.frame.players[0]!;
    m.move(p.id, 1, 0);
    cast(m, "SKILL_3");
    advance(m, 4000);
    expect(p.x).toBe(190);
    expect(p.mp).toBe(112);
    m.move(p.id, 1, 1);
    advance(m, 1000);
    expect(Math.hypot(p.x - 190, p.y - 257)).toBeCloseTo(43.2);
    expect(p.moving).toBe(false);
    for (let i = 0; i < 8; i++) {
      m.move(p.id, -1, -1);
      advance(m, 300);
    }
    expect(p.x).toBe(arenaBounds.left);
    expect(p.y).toBe(arenaBounds.top);
  });
  it("enforces range, cooldowns, no friendly fire and team healing without resurrection", () => {
    const m = duo(),
      [p, h, t] = m.frame.players;
    advance(m, 4000);
    cast(m);
    expect(p!.cooldowns.BASIC).toBeUndefined();
    t!.x = 365;
    cast(m);
    advance(m, 250);
    cast(m);
    advance(m, 50);
    expect(t!.hp).toBe(108);
    expect(h!.hp).toBe(130);
    p!.hp = 60;
    cast(m, "SKILL_2", "a1");
    advance(m, 50);
    expect(p!.hp).toBe(92);
    p!.hp = 0;
    advance(m, 300);
    cast(m, "ULTIMATE", "a1");
    advance(m, 50);
    expect(p!.hp).toBe(0);
    m.move("a0", 1, 0);
    cast(m);
    advance(m, 100);
    expect(p!.x).toBe(190);
    expect(t!.hp).toBe(108);
  });
  it("resolves a five-round series with resets and no late changes", () => {
    const m = duo();
    advance(m, 4000);
    for (const side of [1, 0, 1, 0, 1]) {
      for (const p of m.frame.players) {
        expect(p.hp).toBe(loadouts[p.wizard].hp);
        if (p.side === side) p.hp = 0;
      }
      advance(m, 5650);
    }
    m.disconnect("a0");
    advance(m, 10000);
    expect(m.frame).toMatchObject({
      round: 5,
      phase: "over",
      score: [3, 2],
      winner: 0,
    });
  });
  it("replays ties, scores timeouts by remaining health and handles disconnects", () => {
    const m = duo();
    advance(m, 4000);
    m.step(90000);
    expect(m.frame.score).toEqual([0, 0]);
    advance(m, 5600);
    m.disconnect("a1");
    m.step(90000);
    expect(m.frame.score).toEqual([0, 1]);
    advance(m, 5600);
    expect(m.frame.players[1]?.hp).toBe(0);
    m.disconnect("a0");
    expect(m.frame).toMatchObject({ phase: "over", score: [0, 3], winner: 1 });
  });
  it("allows dodging delayed attacks, applies shields and freezes movement", () => {
    const m = duo("ice", "defense"),
      p = m.frame.players[2]!;
    advance(m, 4000);
    p.x = 365;
    cast(m, "SKILL_1", "b0");
    cast(m, "SKILL_1");
    m.step(50);
    expect(p.shield).toBe(33);
    m.move(p.id, 1, 0);
    advance(m, 200);
    expect(p.x).toBe(365);
    advance(m, 1600);
    cast(m, "SKILL_3");
    advance(m, 100);
    expect(m.frame.spells.some((s) => s.warning)).toBe(true);
    expect(p.shield).toBe(20);
    p.x = 620;
    advance(m, 3000);
    expect(p.hp).toBe(170);
  });
  for (const wizard of Object.keys(loadouts) as CombatClass[]) {
    it(
      "casts the five default " + wizard + " abilities using the class budget",
      () => {
        for (const slot of abilitySlots) {
          const m = duo(wizard),
            spell = loadouts[wizard].abilities[slot];
          advance(m, 4000);
          m.frame.players[2]!.x = 245;
          cast(m, slot);
          const p = m.frame.players[0]!;
          expect(p.mp).toBe(loadouts[wizard].mp - spell.mana);
          expect(p.cooldowns[slot]).toBe(spell.cooldownMs);
          const art = new Set<string>();
          for (let i = 0; i < 20; i++) {
            m.step(50);
            for (const s of m.frame.spells) art.add(s.fx);
          }
          expect(art.has(spell.fx)).toBe(true);
        }
      },
    );
  }
});
