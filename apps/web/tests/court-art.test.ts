import { expect, it } from "vitest";
import { wizards } from "@obsidian/game-assets";
import { abilitySlots } from "@obsidian/game-core";
import { figurePosition, iconStyle } from "../src/components/courtArt.js";
it("assigns a distinct painted cell to each wizard and reserves the last cell", () => {
  const poses = Object.values(wizards).map((w) => figurePosition(w.id));
  expect(new Set(poses).size).toBe(7);
  expect(poses).not.toContain("100% 100%");
  expect(figurePosition("wind")).toBe("0% 100%");
});
it("keeps every equipped spell within the illustrated atlas", () => {
  for (const { id } of Object.values(wizards)) {
    abilitySlots.forEach((_, i) => {
      const [x, y] = iconStyle(id, i)
        .backgroundPosition.split(" ")
        .map(parseFloat);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(100);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(100);
    });
  }
});
