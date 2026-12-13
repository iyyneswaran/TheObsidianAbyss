import { randomUUID } from "node:crypto";
import { afterAll, expect, it } from "vitest";
import { createDatabase, exchangeGoods, visitKingdom } from "../src/index.js";
import { isolatedTestDatabase } from "../../../tests/fixtures/progression.js";

const url = isolatedTestDatabase();
const db = url ? createDatabase(url) : undefined;
afterAll(async () => {
  await db?.$disconnect();
});
async function villager() {
  const { id } = await db!.playerProfile.create({
    data: { guestId: randomUUID(), displayName: "Wanderer" },
  });
  await visitKingdom(db!, id);
  return id;
}
it.skipIf(!db)(
  "settles one offer when two trades need the same last crystal",
  async () => {
    const [a, b] = (await Promise.all([villager(), villager()])) as [
      string,
      string,
    ];
    await visitKingdom(db!, a, "buyShard");
    await visitKingdom(db!, b, "buyMint");
    const trade = () => exchangeGoods(db!, a, b, "shard", "mint");
    const results = await Promise.allSettled([trade(), trade()]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await visitKingdom(db!, a)).toMatchObject({ shard: 0, mint: 2 });
    expect(await visitKingdom(db!, b)).toMatchObject({ shard: 1, mint: 1 });
    await expect(
      exchangeGoods(db!, b, b, "shard", "mint"),
    ).rejects.toMatchObject({ code: "INVALID" });
  },
);
it.skipIf(!db)(
  "limits simultaneous treasure claims per cave and resets at UTC midnight",
  async () => {
    const a = await villager();
    const claim = () => visitKingdom(db!, a, "grotto", 86399999);
    const results = await Promise.allSettled([claim(), claim()]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await visitKingdom(db!, a, "vault", 86399999)).toMatchObject({
      shard: 3,
      marks: 25,
    });
    expect(await visitKingdom(db!, a, "grotto", 86400000)).toMatchObject({
      shard: 5,
      marks: 30,
    });
  },
);
it.skipIf(!db)(
  "prevents overdrafts and profitable merchant-only crafting loops",
  async () => {
    const a = await villager();
    await visitKingdom(db!, a, "buyShard");
    await visitKingdom(db!, a, "buyShard");
    await expect(visitKingdom(db!, a, "buyMint")).rejects.toMatchObject({
      code: "MISSING",
    });
    await visitKingdom(db!, a, "forge");
    expect(await visitKingdom(db!, a, "sellCharm")).toMatchObject({
      marks: 10,
      mint: 1,
      shard: 0,
      charm: 0,
    });
  },
);
