export const proofWizards = [
  "fire",
  "ice",
  "lightning",
  "earth",
  "wind",
  "healer",
  "defense",
] as const;
export const proofEnemies = [
  "mage",
  "overlord",
  "ghost-wisp",
  "flying-skull",
  "shadow-mage",
  "shadow-guard",
  "soul-drainer",
] as const;
export type ProofWizard = (typeof proofWizards)[number];
export type ProofEnemy = (typeof proofEnemies)[number];

export function enemySheet(name: ProofEnemy) {
  if (name === "overlord")
    return { width: 256, height: 256, foot: 246, columns: 12, rows: 4 };
  if (name === "mage")
    return { width: 128, height: 160, foot: 154, columns: 8, rows: 1 };
  if (["shadow-mage", "shadow-guard", "soul-drainer"].includes(name))
    return { width: 128, height: 160, foot: 154, columns: 12, rows: 4 };
  return { width: 128, height: 128, foot: 118, columns: 8, rows: 4 };
}
