import { species, type Species } from "@obsidian/game-core";
export const familiarImage = "/assets/companions/familiars.png";
// Bounds in the original 1254px alpha atlas. Pairs share a foot or hover anchor.
export const poses = [
  [14, 53, 282, 228],
  [326, 51, 248, 229],
  [614, 0, 322, 280],
  [941, 0, 302, 280],
  [9, 337, 303, 260],
  [323, 342, 252, 255],
  [603, 299, 341, 323],
  [945, 304, 303, 318],
  [22, 628, 268, 303],
  [349, 639, 236, 292],
  [599, 624, 346, 311],
  [946, 626, 298, 309],
  [15, 970, 279, 241],
  [318, 978, 272, 233],
  [599, 939, 340, 285],
  [941, 940, 305, 284],
] as const;
export const firstPose = (kind: Species, evolved: boolean) =>
  species.indexOf(kind) * 4 + Number(evolved) * 2;
