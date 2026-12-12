import { mkdir } from "node:fs/promises";
import { expect, test } from "../fixtures/authenticated.js";
import { getTeam, close } from "../fixtures/team.js";

test("new enemy army renders in the online dungeon", async ({
  browser,
  baseURL,
}) => {
  const loaded: string[] = [];
  const team = await getTeam(browser, baseURL!, ["defense"], async (page) => {
    page.on("response", (response) => {
      if (response.url().includes("/assets/enemies-v2/") && response.ok())
        loaded.push(response.url());
    });
  });
  try {
    await mkdir("artifacts/enemy-integration", { recursive: true });
    expect(new Set(loaded.map((url) => new URL(url).pathname)).size).toBe(10);
    await team.leader.keyboard.press("F3");
    await team.leader.screenshot({
      path: "artifacts/enemy-integration/online-entrance.png",
    });
    const stage = new URL(
      `http://127.0.0.1:${process.env.COMBAT_FIXTURE_PORT}/stage`,
    );
    stage.searchParams.set("team", team.code);
    stage.searchParams.set("area", "raid-portrait");
    const response = await team.leader.request.post(stage.href, {
      headers: { "x-combat-fixture-key": process.env.COMBAT_FIXTURE_KEY! },
    });
    expect(response.status()).toBe(200);
    await expect(team.leader.getByTestId("boss-hud")).toBeVisible();
    await team.leader.waitForTimeout(1900);
    await team.leader.screenshot({
      path: "artifacts/enemy-integration/online-boss.png",
    });
    expect(team.errors).toEqual([]);
  } finally {
    await close(team.contexts);
  }
});
