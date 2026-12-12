import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { overlordClips, overlordFrame } from "@obsidian/game-assets";
it("maps twelve Overlord cues onto the packed six-pose atlas with stable endpoints", () => {
  const keys = Object.keys(overlordClips) as (keyof typeof overlordClips)[];
  expect(keys).toHaveLength(12);
  for (const key of keys) {
    const frames = overlordClips[key];
    expect(overlordFrame(key, -10, 100)).toBe(frames[0]);
    expect(overlordFrame(key, 200, 100)).toBe(frames.at(-1));
    for (const frame of frames) expect(frame).toBeLessThan(6);
  }
  const data = readFileSync(
    new URL("../public/assets/raid/overlord.webp", import.meta.url),
  );
  expect(data.toString("ascii", 8, 12)).toBe("WEBP");
});
