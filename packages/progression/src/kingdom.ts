import {
  bonus,
  type Companion,
  type Bag,
  type Good,
} from "@obsidian/game-core";
import {
  transaction,
  type createDatabase,
  type Transaction,
  ProgressionError,
} from "./db.js";

type Database = ReturnType<typeof createDatabase>;
const prices = {
  buyMint: { marks: -2, mint: 1 },
  buyShard: { marks: -6, shard: 1 },
  sellFish: { fish: -1, marks: 4 },
  sellTonic: { tonic: -1, marks: 8 },
  sellCharm: { charm: -1, marks: 10 },
  brew: { fish: -1, mint: -1, tonic: 1 },
  forge: { shard: -2, charm: 1 },
  drink: { tonic: -1 },
  catch: { fish: 1 },
  doubleCatch: { fish: 2 },
  grotto: { shard: 2, marks: 5 },
  vault: { shard: 1, marks: 8 },
};
export type VillageAction = keyof typeof prices;
async function bag(tx: Transaction, id: string): Promise<Bag> {
  const { swiftUntil, ...items } = await tx.kingdomBag.upsert({
    omit: { profileId: true },
    where: { profileId: id },
    create: { profileId: id },
    update: {},
  });
  return { ...items, swiftUntil: swiftUntil?.getTime() ?? 0 };
}
function write(tx: Transaction, id: string, items: Bag) {
  return tx.kingdomBag.update({
    where: { profileId: id },
    data: {
      ...items,
      swiftUntil: items.swiftUntil ? new Date(items.swiftUntil) : null,
    },
  });
}
export function visitKingdom(
  db: Database,
  id: string,
  action?: VillageAction,
  now = Date.now(),
  pet: Companion | null = null,
) {
  return transaction(db, async (tx) => {
    const items = await bag(tx, id);
    if (!action) return items;
    if (action === "grotto" || action === "vault") {
      const day = Math.floor(now / 86400000);
      if (items[action] >= day)
        throw new ProgressionError(
          "CLAIMED",
          "This chest refills at midnight UTC.",
        );
      items[action] = day;
      items.marks += bonus(pet, "dragon");
    }
    for (const [key, n] of Object.entries(prices[action])) {
      const item = key as Good | "marks";
      if (items[item] + n < 0)
        throw new ProgressionError("MISSING", "Not enough materials or marks.");
      items[item] += n;
    }
    if (action === "catch" || action === "doubleCatch")
      items.fish += bonus(pet, "spirit");
    if (action === "drink")
      items.swiftUntil =
        Math.max(items.swiftUntil, now) + 60000 + 1000 * bonus(pet, "phoenix");
    await write(tx, id, items);
    return items;
  });
}
export function exchangeGoods(
  db: Database,
  a: string,
  b: string,
  give: Good,
  want: Good,
) {
  return transaction(db, async (tx) => {
    if (a === b || give === want)
      throw new ProgressionError(
        "INVALID",
        "Choose two different items and a nearby trader.",
      );
    const [first, second] = a < b ? [a, b] : [b, a];
    const left = await bag(tx, first),
      right = await bag(tx, second);
    const [sender, recipient] = a < b ? [left, right] : [right, left];
    if (!sender[give] || !recipient[want])
      throw new ProgressionError(
        "MISSING",
        "One of the offered items is no longer available.",
      );
    sender[give]--;
    sender[want]++;
    recipient[want]--;
    recipient[give]++;
    await write(tx, first, left);
    await write(tx, second, right);
    return { sender, recipient };
  });
}
