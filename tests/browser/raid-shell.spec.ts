import { expect, test } from "../fixtures/authenticated.js";
import { getTeam, close } from "../fixtures/team.js";
test("the raid fills each desktop viewport and exchanges verified private party messages", async ({
  browser,
  baseURL,
}) => {
  const team = await getTeam(browser, baseURL!, ["fire", "ice"]);
  try {
    const [leader, ally] = team.pages;
    for (const [width, height] of [
      [1280, 720],
      [1366, 768],
      [1440, 900],
      [1672, 941],
      [1920, 1080],
    ] as const) {
      await leader!.setViewportSize({ width, height });
      await expect
        .poll(async () =>
          Math.round((await leader!.locator("canvas").boundingBox())!.height),
        )
        .toBe(height);
      expect(
        await leader!.evaluate(
          () =>
            document.documentElement.scrollHeight <= innerHeight &&
            document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    await leader!
      .getByLabel("Party message", { exact: true })
      .fill("Guard the west arch.");
    await leader!.getByLabel("Send party message").click();
    await expect(ally!.getByRole("log")).toContainText("Guard the west arch.");
    await leader!.getByLabel("Party message", { exact: true }).focus();
    await leader!.keyboard.press("Escape");
    await leader!.keyboard.press("Escape");
    await expect(
      leader!.getByRole("dialog", { name: "Session settings" }),
    ).toBeVisible();
    await leader!.keyboard.press("Escape");
    await expect(leader!.getByTestId("online-code")).toHaveText(team.code);
  } finally {
    await close(team.contexts);
  }
});
