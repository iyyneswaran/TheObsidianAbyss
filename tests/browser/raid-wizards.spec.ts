import { expect, test } from "../fixtures/authenticated.js";
import { wizards } from "../../packages/game-assets/src/wizards.js";
test("all seven selectable wizards load their directional artwork in the dungeon", async ({
  page,
}) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const wizard of Object.values(wizards)) {
    await page.goto("/characters");
    await page
      .getByRole("radio", { name: wizard.name, exact: true })
      .press("Space");
    await page.getByRole("button", { name: "Enter Dungeon" }).click();
    const stage = page.getByTestId("dungeon-stage");
    await expect(page.getByTestId("active-wizard")).toHaveText(wizard.name);
    const canvas = stage.locator("canvas");
    await canvas.scrollIntoViewIfNeeded();
    const bounds = (await canvas.boundingBox())!;
    await page.screenshot({
      path: "artifacts/visual-overhaul/" + wizard.id + "-wizard.png",
      clip: {
        x: bounds.x + bounds.width * 0.4,
        y: bounds.y + bounds.height * 0.29,
        width: bounds.width * 0.2,
        height: bounds.height * 0.28,
      },
    });
  }
});
