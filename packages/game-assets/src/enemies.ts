const small = (file: string) => ({
  file,
  width: 128,
  height: 128,
  foot: 118,
  columns: 8,
  scale: 0.5,
  barHeight: 60,
});
const elite = (file: string) => ({
  file,
  width: 128,
  height: 160,
  foot: 154,
  columns: 12,
  scale: 0.5,
  barHeight: 64,
});
const boss = {
  file: "overlord",
  width: 256,
  height: 256,
  foot: 246,
  columns: 12,
  scale: 0.75,
  barHeight: 140,
};
export const enemyArt = {
  shadow: small("shadow"),
  lava: small("lava"),
  mage: elite("shadow-mage"),
  servant: elite("shadow-guard"),
  illusion: boss,
  overlord: boss,
  "ghost-wisp": small("ghost-wisp"),
  "eye-beast": small("eye-beast"),
  "shadow-guard": elite("shadow-guard"),
  "soul-drainer": elite("soul-drainer"),
  "flying-skull": small("flying-skull"),
  "shadow-bat": small("shadow-bat"),
} as const;
export type EnemyArtId = keyof typeof enemyArt;
export type EnemyMotion = "idle" | "walk" | "attack" | "cast" | "hit" | "death";
export function enemyArtId(value: string): EnemyArtId {
  return Object.hasOwn(enemyArt, value) ? (value as EnemyArtId) : "shadow";
}
export function enemyAnimationFrames(
  id: EnemyArtId,
  facing: string,
  motion: EnemyMotion,
) {
  const art = enemyArt[id];
  const row = Math.max(0, ["down", "up", "left", "right"].indexOf(facing));
  const frames =
    art.columns === 12
      ? {
          idle: [0, 1],
          walk: [5, 3, 6, 3],
          attack: [7, 8],
          cast: [7, 9],
          hit: [10],
          death: [10, 11],
        }
      : {
          idle: [0, 1],
          walk: [2, 3],
          attack: [4, 5],
          cast: [4, 5],
          hit: [6],
          death: [6, 7],
        };
  return frames[motion].map((frame) => row * art.columns + frame);
}
