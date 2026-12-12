export const overlordClips = {
  idle: [0, 0, 0, 1],
  pulse: [0, 1, 0],
  projectile: [1, 3, 1],
  charge: [1, 2, 2],
  release: [2, 3, 3],
  drain: [1, 4, 1],
  summon: [2, 4, 4],
  departure: [0, 5],
  arrival: [5, 1, 0],
  phase: [1, 2, 4, 2],
  hit: [5, 0],
  death: [2, 5, 5],
} as const;
export type OverlordClip = keyof typeof overlordClips;
export function overlordFrame(
  clip: OverlordClip,
  elapsed: number,
  duration: number,
) {
  const frames = overlordClips[clip];
  return frames[
    Math.min(
      frames.length - 1,
      Math.floor(
        (Math.max(0, elapsed) / Math.max(1, duration)) * frames.length,
      ),
    )
  ]!;
}
