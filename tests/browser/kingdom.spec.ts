import {
  test,
  expect,
  ensureAccount,
  type Page,
} from "../fixtures/authenticated.js";
const button = (p: Page, name: string | RegExp) =>
  p.getByRole("button", { name, exact: typeof name === "string" });
async function walk(p: Page, name: string, arrival: RegExp) {
  await button(p, /Guide/).click();
  await button(p, name).click();
  await expect(button(p, arrival)).toBeVisible({ timeout: 22000 });
}
async function open(p: Page) {
  await p.goto("/");
  await p.getByRole("link", { name: "Arcane Kingdom" }).click();
  await expect(
    p.locator(".king-stage[data-region=village] canvas"),
  ).toBeVisible({ timeout: 25000 });
}
const snap = (p: Page, name: string) =>
  p.screenshot({ path: "artifacts/kingdom/" + name + ".png" });
test("kingdom shared square, fishing, crafting, both caves and portal", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(190000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await open(page);
  const c = await browser.newContext({ baseURL: baseURL! });
  try {
    await ensureAccount(c, baseURL!);
    const b = await c.newPage();
    await open(b);
    await expect(page.getByText(/2 here/)).toBeVisible();
    await button(b, /Local chat/).click();
    await b.getByLabel("Message").fill("Morning, wizards!");
    await button(b, "Send").click();
    await expect(page.getByText(/Morning, wizards!/)).toBeVisible();
    await page.bringToFront();
    await snap(page, "square");
    const field = page.locator(".king-stage");
    await page.keyboard.down("d");
    await expect
      .poll(async () => Number(await field.getAttribute("data-x")))
      .toBeGreaterThan(805);
    await page.keyboard.up("d");
    await walk(page, "Fishing pier", /Cast line/);
    await page.keyboard.press("g");
    await expect(button(page, /Reel in/)).toBeEnabled({ timeout: 8500 });
    await button(page, /Reel in/).click();
    await expect(page.getByRole("status")).toContainText(/moonfin/i);
    await snap(page, "pier");
    await walk(page, "Apothecary", /Elara/);
    await button(page, /Elara/).click();
    await button(page, /Brew swift/).click();
    await expect(page.getByLabel("Swift tonic 1")).toBeVisible();
    await snap(page, "apothecary");
    await button(page, "Close").click();
    await button(page, "Satchel").click();
    await button(page, /Drink tonic/).click();
    await expect(page.getByText(/Swift ·/)).toBeVisible();
    await button(page, "Close").click();
    for (const [trail, cave, name] of [
      ["Forest trail", /Enter Moonroot/, "grotto"],
      ["Tower trail", /Enter Sunken/, "vault"],
    ] as const) {
      await walk(page, trail, cave);
      await button(page, cave).click();
      await expect(field).toHaveAttribute("data-region", name);
      await walk(page, "Treasure chest", /Open chest/);
      await button(page, /Open chest/).click();
      await expect(button(page, /Claimed today/)).toBeVisible();
      await snap(page, name);
      await button(page, /Claimed today/).click();
      await expect(page.getByRole("status")).toHaveText(/refills/);
      await walk(page, "Village exit", /Return to village/);
      await button(page, /Return to village/).click();
      await expect(field).toHaveAttribute("data-region", "village");
    }
    await walk(page, "Forge", /Orin/);
    await button(page, /Orin/).click();
    await button(page, /Forge star/).click();
    await expect(page.getByLabel("Star pendant 1")).toBeVisible();
    await button(page, "Close").click();
    await walk(page, "Battle Arena", /G.*Battle Arena/);
    await snap(page, "portal");
    await button(page, /G.*Battle Arena/).click();
    await button(page, "Enter arena").click();
    await expect(button(page, "Create Duo")).toBeEnabled({ timeout: 18000 });
    await open(page);
    await button(page, "Satchel").click();
    await expect(
      page.locator(".king-row").filter({ hasText: "Star pendant" }),
    ).toContainText("1");
    expect(errors).toEqual([]);
  } finally {
    await c.close();
  }
});
test("kingdom consensual exchange, merchant and dungeon gate", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(100000);
  await open(page);
  const c = await browser.newContext({ baseURL: baseURL! });
  try {
    await ensureAccount(c, baseURL!);
    const b = await c.newPage();
    await open(b);
    await walk(page, "Star market", /Silas/);
    await button(page, /Silas/).click();
    await button(page, /Buy star/).click();
    await expect(page.getByLabel("Star crystal 1")).toBeVisible();
    await button(page, "Close").click();
    await walk(b, "Star market", /Silas/);
    await button(page, "Trade").click();
    await page.getByLabel("Give one").selectOption("shard");
    await page.getByLabel("Request one").selectOption("mint");
    await button(page, "Offer trade").click();
    await expect(button(b, "Accept trade")).toBeVisible();
    await b.bringToFront();
    await snap(b, "trade");
    await button(b, "Accept trade").click();
    await expect(page.getByRole("status")).toHaveText("Trade complete.");
    await button(b, "Satchel").click();
    await expect(
      b.locator(".king-row").filter({ hasText: "Star crystal" }),
    ).toContainText("1");
    await page.bringToFront();
    await button(page, "Satchel").click();
    await expect(
      page.locator(".king-row").filter({ hasText: "Wild mint" }),
    ).toContainText("2");
    await button(page, "Close").click();
    await walk(page, "Dungeon gate", /G.*Dungeon gate/);
    await button(page, /G.*Dungeon gate/).click();
    await button(page, "Dungeon teams").click();
    await expect(page).toHaveURL(/\/party$/);
  } finally {
    await c.close();
  }
});
