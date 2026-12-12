import { test, expect } from "../fixtures/authenticated.js";
for (const [width, height] of [
  [1600, 900],
  [390, 844],
] as const) {
  test("court showcase " + width, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const shot = async (name: string) => {
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map((i) => i.decode()));
      });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        name,
      ).toBeLessThanOrEqual(width);
      if (width === 1600)
        expect(
          await page.evaluate(() => document.documentElement.scrollHeight),
          name,
        ).toBeLessThanOrEqual(height);
      await page.screenshot({
        path: "artifacts/court/" + name + "-" + width + ".png",
        fullPage: true,
      });
    };
    await page.goto("/");
    await expect(page.getByTestId("wallet-coins")).toBeVisible();
    await shot("lobby");
    await page.getByRole("link", { name: "Change Wizard" }).click();
    await page.getByRole("button", { name: "Control", exact: true }).click();
    await expect(page.getByRole("radio")).toHaveCount(3);
    await page.getByRole("radio", { name: "Ice Wizard" }).check();
    await page.getByRole("button", { name: "All", exact: true }).click();
    await expect(page.getByRole("radio")).toHaveCount(7);
    await expect(page.getByTestId("wallet-coins")).toBeVisible();
    await shot("wizards");
    await page.getByRole("link", { name: "Home", exact: true }).click();
    await expect(page.getByTestId("wizard-preview-ice")).toHaveCount(1);
    await page.getByRole("link", { name: "Vault", exact: true }).click();
    await expect(page.getByLabel("Wizard class")).toHaveValue("ice");
    await expect(page.getByTestId("vault-slot")).toHaveCount(5);
    await page.getByTestId("vault-slot").nth(2).click();
    await page.getByRole("button", { name: "Save loadout" }).click();
    await expect(
      page.getByText("Loadout saved for future runs."),
    ).toBeVisible();
    await shot("inventory");
    await page.getByRole("link", { name: "Settings" }).click();
    await expect(page.getByLabel("Sound effects volume")).toBeVisible();
    await shot("settings");
    for (const tab of ["Video", "Audio", "Controls", "Input", "General"]) {
      const button = page.getByRole("button", { name: tab, exact: true });
      await button.click();
      await expect(
        page.getByRole("heading", { name: tab + " Settings" }),
      ).toBeVisible();
    }
  });
}
