import { randomUUID } from "node:crypto";
import { afterAll, expect, it } from "vitest";
import {
  createDatabase,
  sanctuary,
  activeCompanion,
  settleRun,
  visitKingdom,
  petCommand,
  type Settlement,
} from "../src/index.js";
import { isolatedTestDatabase } from "../../../tests/fixtures/progression.js";
const url = isolatedTestDatabase();
const db = url ? createDatabase(url) : undefined;
afterAll(async () => {
  await db?.$disconnect();
});
async function player(dryWins = 0) {
  return (
    await db!.playerProfile.create({
      data: {
        displayName: "Keeper",
        guestId: randomUUID(),
        wallet: { create: {} },
        dryWins,
      },
    })
  ).id;
}
it("rejects client-authored drops, abilities, and invalid nameplates", () => {
  for (const command of [
    { action: "hatch", kind: "dragon", eggs: 1 },
    { action: "summon", kind: "wolf", evolved: true },
    { action: "style", kind: "spirit", name: "<script>", color: "rose" },
  ])
    expect(petCommand.safeParse(command).success).toBe(false);
});
it.skipIf(!db)(
  "allows exactly one starter under concurrent hatches and spends evolution materials once",
  async () => {
    const id = await player();
    const results = await Promise.allSettled([
      sanctuary(db!, id, { action: "hatch", kind: "wolf" }),
      sanctuary(db!, id, { action: "hatch", kind: "dragon" }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const { kind } = (await activeCompanion(db!, id))!;
    const evolve = () => sanctuary(db!, id, { action: "evolve", kind });
    await expect(evolve()).rejects.toMatchObject({ code: "MISSING" });
    await visitKingdom(db!, id, "grotto");
    await expect(evolve()).resolves.toMatchObject({
      marks: 7,
      shard: 1,
      pets: [{ kind, evolved: true }],
    });
    await expect(evolve()).rejects.toMatchObject({ code: "EVOLVED" });
    expect(await sanctuary(db!, id)).toMatchObject({ marks: 7, shard: 1 });
  },
);
it.skipIf(!db)(
  "settles a guaranteed boss egg exactly once, excludes forfeits and switches active companions",
  async () => {
    const a = await player(4),
      b = await player(4);
    await sanctuary(db!, a, { action: "hatch", kind: "phoenix" });
    const now = Date.now();
    const run: Settlement = {
      version: 1,
      partyId: "pet-test",
      profiles: { a, b },
      started: now - 60000,
      ended: now,
      result: {
        id: randomUUID(),
        outcome: "VICTORY",
        bossDefeated: true,
        qualifies: true,
        monsters: 1,
        durationMs: 60000,
        participants: ["a", "b"].map((id, slot) => ({
          id,
          slot,
          name: "Keeper",
          wizard: "ice",
          status: slot ? "Forfeited" : "Survived",
          damage: 80,
          healing: 0,
          kills: 1,
          mitigation: 0,
          protectedAtEnd: false,
        })),
      },
    };
    await settleRun(db!, run);
    expect(
      (
        await db!.runParticipant.findUniqueOrThrow({
          where: { runId_slot: { runId: run.result.id, slot: 0 } },
        })
      ).egg,
    ).toBe(true);
    await settleRun(db!, run);
    expect(await sanctuary(db!, a)).toMatchObject({ eggs: 1, dryWins: 0 });
    expect(await sanctuary(db!, b)).toMatchObject({ eggs: 0, dryWins: 4 });
    const nest = await sanctuary(db!, a, { action: "hatch", kind: "spirit" });
    expect(nest.eggs).toBe(0);
    expect(nest.pets.filter((p) => p.active).map((p) => p.kind)).toEqual([
      "spirit",
    ]);
    const fish = await visitKingdom(
      db!,
      a,
      "doubleCatch",
      now,
      await activeCompanion(db!, a),
    );
    expect(fish.fish).toBe(3);
    await visitKingdom(db!, a, "brew");
    await sanctuary(db!, a, { action: "summon", kind: "phoenix" });
    expect(
      (await visitKingdom(db!, a, "drink", now, await activeCompanion(db!, a)))
        .swiftUntil,
    ).toBe(now + 90000);
    await sanctuary(db!, a, { action: "rest", kind: "phoenix" });
    expect(await activeCompanion(db!, a)).toBeNull();
  },
);
