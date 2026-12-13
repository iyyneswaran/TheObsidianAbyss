export const species = ["dragon", "phoenix", "spirit", "wolf"] as const;
export type Species = (typeof species)[number];
export const ribbons = {
  gold: "#ffe094",
  mint: "#88ffe0",
  lilac: "#d6b1ff",
  rose: "#ff9fc5",
};
export type Ribbon = keyof typeof ribbons;
export type Companion = {
  kind: Species;
  name: string;
  color: Ribbon;
  evolved: boolean;
  active: boolean;
};
export type Sanctuary = {
  eggs: number;
  dryWins: number;
  marks: number;
  shard: number;
  pets: Companion[];
};
export const breeds = {
  dragon: {
    young: "Jade hatchling",
    adult: "Emerald dragon",
    name: "Beryl",
    gift: "Treasure sense",
    effect: "extra marks per cave chest",
    value: 3,
  },
  phoenix: {
    young: "Flame chick",
    adult: "Solar phoenix",
    name: "Sol",
    gift: "Second wind",
    effect: "extra seconds per swift tonic",
    value: 30,
  },
  spirit: {
    young: "Moon wisp",
    adult: "Lunar spirit",
    name: "Lumi",
    gift: "Moon tide",
    effect: "extra moonfin per catch",
    value: 1,
  },
  wolf: {
    young: "Frost pup",
    adult: "Glacier wolf",
    name: "Skye",
    gift: "Snow stride",
    effect: "extra movement units per second",
    value: 20,
  },
};
export function bonus(
  pet: Pick<Companion, "kind" | "evolved"> | null,
  kind: Species,
) {
  return pet?.kind === kind ? breeds[kind].value * (pet.evolved ? 2 : 1) : 0;
}
export function eggReward(dryWins: number, roll: number) {
  const found = roll === 0 || dryWins >= 4;
  return { eggs: Number(found), dryWins: found ? 0 : dryWins + 1 };
}
export function followPoint(
  from: { x: number; y: number },
  to: { x: number; y: number },
  ms: number,
) {
  const d = Math.hypot(to.x - from.x, to.y - from.y);
  const fraction =
    d > 115 ? 1 : 1 - Math.exp(-Math.min(100, Math.max(0, ms)) / 115);
  return {
    x: from.x + (to.x - from.x) * fraction,
    y: from.y + (to.y - from.y) * fraction,
  };
}
