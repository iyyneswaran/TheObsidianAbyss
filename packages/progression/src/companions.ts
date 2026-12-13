import { randomInt } from "node:crypto";
import { z } from "zod";
import {
  species,
  breeds,
  eggReward,
  type Sanctuary,
  type Companion,
} from "@obsidian/game-core";
import {
  ProgressionError,
  transaction,
  type Transaction,
  type createDatabase,
} from "./db.js";
type Database = ReturnType<typeof createDatabase>;
const kind = z.enum(species);
export const petCommand = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.enum(["hatch", "summon", "rest", "evolve"]),
    kind,
  }),
  z.strictObject({
    action: z.literal("style"),
    kind,
    name: z
      .string()
      .trim()
      .regex(/^[a-zA-Z0-9][a-zA-Z0-9 -]{0,15}$/),
    color: z.enum(["mint", "gold", "rose", "lilac"]),
  }),
]);
const fields = {
  kind: true,
  name: true,
  color: true,
  evolved: true,
  active: true,
};
export async function activeCompanion(db: Database, profileId: string) {
  return (await db.companion.findFirst({
    where: { profileId, active: true },
    select: fields,
  })) as Companion | null;
}
async function read(tx: Transaction, id: string): Promise<Sanctuary> {
  const { eggs, dryWins, kingdom, companions } =
    await tx.playerProfile.findUniqueOrThrow({
      where: { id },
      select: {
        eggs: true,
        dryWins: true,
        kingdom: { select: { marks: true, shard: true } },
        companions: { select: fields, orderBy: { kind: "asc" } },
      },
    });
  return {
    eggs,
    dryWins,
    marks: kingdom?.marks ?? 12,
    shard: kingdom?.shard ?? 0,
    pets: companions as Companion[],
  };
}
export function sanctuary(
  db: Database,
  id: string,
  command?: z.infer<typeof petCommand>,
) {
  return transaction(db, async (tx) => {
    if (!command) return read(tx, id);
    const { kind, action } = command;
    const where = { profileId_kind: { profileId: id, kind } };
    const current = await read(tx, id);
    const pet = current.pets.find((p) => p.kind === kind);
    if (action === "hatch") {
      if (pet)
        throw new ProgressionError("OWNED", "Already in your collection.");
      if (current.pets.length) {
        if (!current.eggs)
          throw new ProgressionError(
            "NO_EGG",
            "Win a boss egg to hatch another companion.",
          );
        await tx.playerProfile.update({
          where: { id },
          data: { eggs: { decrement: 1 } },
        });
      }
      await tx.companion.create({
        data: { profileId: id, kind, name: breeds[kind].name },
      });
    } else if (!pet)
      throw new ProgressionError("LOCKED", "Hatch this creature first.");
    if (action === "hatch" || action === "summon") {
      await tx.companion.updateMany({
        where: { profileId: id, active: true },
        data: { active: false },
      });
      await tx.companion.update({ where, data: { active: true } });
    } else if (action === "rest") {
      await tx.companion.update({ where, data: { active: false } });
    } else if (command.action === "style") {
      await tx.companion.update({
        where,
        data: { name: command.name, color: command.color },
      });
    } else {
      if (pet?.evolved)
        throw new ProgressionError("EVOLVED", "Already evolved.");
      const debit = await tx.kingdomBag.updateMany({
        where: { profileId: id, marks: { gte: 10 }, shard: { gte: 1 } },
        data: { marks: { decrement: 10 }, shard: { decrement: 1 } },
      });
      if (!debit.count)
        throw new ProgressionError(
          "MISSING",
          "Bring 10 marks and one star crystal from the kingdom.",
        );
      await tx.companion.update({ where, data: { evolved: true } });
    }
    return read(tx, id);
  });
}
export async function rollBossEgg(tx: Transaction, id: string) {
  const { eggs, dryWins, companions } =
    await tx.playerProfile.findUniqueOrThrow({
      where: { id },
      select: {
        eggs: true,
        dryWins: true,
        companions: { select: { kind: true } },
      },
    });
  if (eggs + Math.max(1, companions.length) >= species.length) return false;
  const reward = eggReward(dryWins, randomInt(5));
  await tx.playerProfile.update({
    where: { id },
    data: { eggs: { increment: reward.eggs }, dryWins: reward.dryWins },
  });
  return reward.eggs === 1;
}
