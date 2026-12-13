import { getTeam, close } from "../fixtures/team.js";
import {
  test,
  expect,
  ensureAccount,
  type Page,
} from "../fixtures/authenticated.js";
const button = (p: Page, name: string | RegExp) =>
  p.getByRole("button", { name, exact: typeof name === "string" });
const shot = (p: Page, file: string) =>
  p.screenshot({
    path: "artifacts/companions/" + file + ".png",
    fullPage: true,
  });
test("companions hatch, customize, follow two connected wizards, evolve and enter solo play", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(130000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.getByRole("link", { name: "Companions", exact: true }).click();
  await expect(button(page, "Hatch free")).toBeEnabled();
  await expect(page.locator(".pet-grid button")).toHaveCount(4);
  await button(page, "Hatch free").click();
  await page.getByLabel("Companion name").fill("Ember");
  await button(page, "mint").click();
  await button(page, "Save style").click();
  await expect(page.getByRole("status")).toHaveText(/Ember/);
  await button(page, "wolf").click();
  await expect(button(page, "Rare egg needed")).toBeDisabled();
  await button(page, "dragon").click();
  await page.getByRole("link", { name: "Visit Arcane Kingdom" }).click();
  const canvas = page.locator(".king-stage canvas");
  await expect(canvas).toHaveAttribute("data-companion", "dragon", {
    timeout: 25000,
  });
  const context = await browser.newContext({ baseURL: baseURL! });
  try {
    await ensureAccount(context, baseURL!);
    const friend = await context.newPage();
    await friend.goto("/kingdom");
    await expect(friend.locator(".king-stage canvas")).toHaveAttribute(
      "data-companion",
      "dragon",
      { timeout: 25000 },
    );
    await expect(page.getByText(/2 here/)).toBeVisible();
    await page.bringToFront();
    await shot(page, "square");
  } finally {
    await context.close();
  }
  await button(page, /Guide/).click();
  await button(page, "Forest trail").click();
  await button(page, /Enter Moonroot/).click({ timeout: 20000 });
  await expect(page.locator(".king-stage")).toHaveAttribute(
    "data-region",
    "grotto",
  );
  await button(page, /Guide/).click();
  await button(page, "Treasure chest").click();
  await button(page, /Open chest/).click();
  await expect(button(page, /Claimed today/)).toBeVisible();
  await button(page, "Satchel").click();
  await expect(page.getByText("20 village marks")).toBeVisible();
  await page.getByRole("link", { name: "Companion Sanctuary" }).click();
  await button(page, "Evolve").click();
  await expect(page.getByText("Fully evolved")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Companion name")).toHaveValue("Ember");
  await expect(button(page, "mint")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(/\+6 extra marks/)).toBeVisible();
  await shot(page, "sanctuary");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(390);
  await shot(page, "mobile");
  await page.setViewportSize({ width: 1280, height: 720 });
  await button(page, "Let rest").click();
  await button(page, "Summon").click();
  await expect(button(page, "Let rest")).toBeEnabled();
  await page.getByRole("link", { name: "Lobby" }).click();
  await expect(
    page.getByRole("link", { name: "Companions", exact: true }),
  ).toContainText("Ember");
  await shot(page, "lobby");
  await page.getByRole("link", { name: "Solo exploration" }).click();
  await expect(
    page.locator('[data-testid="dungeon-stage"] canvas'),
  ).toHaveAttribute("data-companion", "dragon", { timeout: 25000 });
  await page.keyboard.down("d");
  await expect
    .poll(() =>
      page
        .locator('[data-testid="dungeon-stage"] canvas')
        .getAttribute("data-animation"),
    )
    .toMatch(/walk/);
  await page.keyboard.up("d");
  await shot(page, "solo");
  expect(errors).toEqual([]);
});

test("companions follow both members in a co-op dungeon", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(120000);
  const team = await getTeam(
    browser,
    baseURL!,
    ["ice", "fire"],
    async (p, index) => {
      await ensureAccount(p.context(), baseURL!);
      await p.goto("/companions");
      await button(p, index ? "spirit" : "phoenix").click();
      await button(p, "Hatch free").click();
      await expect(button(p, "Let rest")).toBeEnabled();
    },
  );
  try {
    for (const p of team.pages)
      await expect(
        p.getByTestId("online-stage").locator("canvas"),
      ).toHaveAttribute("data-companion", "phoenix spirit");
    await team.leader.bringToFront();
    if (process.env.M7_PRODUCTION !== "1") {
      const actor = team.leader
        .getByTestId("online-actor")
        .filter({ hasText: "ice" })
        .getByTestId("actor-position");
      const x = async () => Number((await actor.innerText()).split(",")[0]);
      const start = await x();
      await team.leader.keyboard.down("d");
      try {
        await expect.poll(x).toBeGreaterThan(start + 95);
      } finally {
        await team.leader.keyboard.up("d");
      }
      await team.leader.keyboard.press("F3");
    }
    await shot(team.leader, "coop");
  } finally {
    await close(team.contexts);
  }
});
