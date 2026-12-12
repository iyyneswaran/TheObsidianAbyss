import type { WizardClassId } from "@obsidian/game-assets";
const positions: Record<WizardClassId, number> = {
  fire: 0,
  ice: 1,
  lightning: 2,
  earth: 3,
  wind: 4,
  healer: 5,
  defense: 6,
};
export function figurePosition(id: WizardClassId) {
  const index = positions[id];
  return ((index % 4) * 100) / 3 + "% " + (index < 4 ? 0 : 100) + "%";
}
// The illustrated atlas is 480px square. Its five rows have unequal gutters.
const offsets: Record<WizardClassId, number> = {
  fire: 4,
  ice: 100,
  lightning: 191,
  earth: 281,
  wind: 281,
  healer: 373,
  defense: 373,
};
export function iconStyle(wizard: WizardClassId, slot: number) {
  const column =
    wizard === "wind"
      ? [4, 3, 0, 2, 3][slot]!
      : wizard === "defense"
        ? [0, 3, 4, 2, 3][slot]!
        : slot;
  return {
    backgroundSize: "500% " + (480 / 88) * 100 + "%",
    backgroundPosition:
      column * 25 + "% " + (offsets[wizard] / (480 - 88)) * 100 + "%",
  };
}
