import {
  test,
  expect,
  ensureAccount,
  type Page,
} from "../fixtures/authenticated.js";
const capture = (p: Page, name: string) =>
  p.screenshot({ path: "artifacts/descent/" + name + ".png" });
const ready = (p: Page) =>
  expect(p.locator(".d3-world canvas")).toHaveAttribute("data-ready", "true", {
    timeout: 30000,
  });
test("3D dungeon bridge, magic, movement, private party and exit", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(140000);
  const errors: string[] = [];
  const watch = (p: Page) => {
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (e) => {
      if (e.type() === "error") {
        errors.push(e.text());
        console.log(e.text().slice(0, 800));
      }
    });
  };
  watch(page);
  await page.setViewportSize({ width: 1440, height: 810 });
  await page.goto("/");
  await page.getByRole("link", { name: "3D Dungeon" }).click();
  await ready(page);
  const assets = await page.evaluate(() =>
    performance
      .getEntriesByType("resource")
      .map((e) => new URL(e.name).pathname)
      .filter((path) => path.startsWith("/assets/descent/")),
  );
  expect(assets.filter((url) => url.endsWith(".glb")).sort()).toEqual(
    ["arcanist", "overlord", "sentinel", "vigil"].map(
      (name) => "/assets/descent/" + name + ".glb",
    ),
  );
  expect(assets.filter((url) => url.endsWith("_1k.jpg"))).toHaveLength(9);
  await capture(page, "bridge");
  const compass = page.locator(".d3-compass span").first();
  const bearing = await compass.getAttribute("style");
  await page.keyboard.down("ArrowLeft");
  await expect(compass).not.toHaveAttribute("style", bearing!);
  await page.keyboard.up("ArrowLeft");
  await capture(page, "gorge");
  await page.keyboard.down("ArrowRight");
  await expect
    .poll(async () =>
      parseFloat(
        await compass.evaluate((el) => (el as HTMLElement).style.left),
      ),
    )
    .toBeLessThan(52);
  await page.keyboard.up("ArrowRight");
  // Key release can land several simulation frames after a compass update.
  // Fine-aim with the same right drag a player uses before blinking north.
  const north = await compass.evaluate((el) =>
    parseFloat((el as HTMLElement).style.left),
  );
  await page.mouse.move(720, 405);
  await page.mouse.down({ button: "right" });
  await page.mouse.move(720 + (north - 50) / (36 * 0.0027), 405);
  await page.mouse.up({ button: "right" });
  await expect
    .poll(async () =>
      Math.abs(
        50 -
          (await compass.evaluate((el) =>
            parseFloat((el as HTMLElement).style.left),
          )),
      ),
    )
    .toBeLessThan(2);
  const world = page.locator(".d3-world");
  const guard = page.locator('[data-foe="0"]');
  await page.keyboard.down("1");
  await expect(guard).not.toHaveAttribute("data-value", "260", {
    timeout: 12000,
  });
  await capture(page, "battle");
  await page.keyboard.up("1");
  await page.keyboard.press("r");
  await expect(page.getByRole("button", { name: "Aegis" })).toBeDisabled();
  await page.keyboard.press("e");
  await expect(world).toHaveAttribute("data-location", /-4\./);
  await page.keyboard.down("w");
  await expect(world).not.toHaveAttribute("data-location", /-4\./);
  await page.keyboard.up("w");
  await page.keyboard.press("p");
  const invite = (
    await page.getByRole("dialog").getByRole("heading").innerText()
  ).split(" · ")[1]!;
  const ctx = await browser.newContext({
    baseURL: baseURL!,
    viewport: { width: 850, height: 480 },
  });
  try {
    await ensureAccount(ctx, baseURL!);
    const guest = await ctx.newPage();
    watch(guest);
    await guest.addInitScript(() =>
      localStorage.setItem("abyss.wizard", "lightning"),
    );
    await guest.goto("/descent");
    await ready(guest);
    await guest.keyboard.press("p");
    await guest.getByLabel("Party code").fill(invite);
    await guest.getByRole("button", { name: "Join party" }).click();
    await expect(world).toHaveAttribute("data-humans", "2", { timeout: 10000 });
    await expect(guest.locator(".d3-world")).toHaveAttribute(
      "data-humans",
      "2",
    );
    await expect(page.locator('.d3-team img[alt="lightning"]')).toHaveCount(1);
    await expect(guest.locator(".d3-self img")).toHaveAttribute(
      "alt",
      "lightning",
    );
    await capture(guest, "coop");
  } finally {
    await ctx.close();
  }
  await expect(world).toHaveAttribute("data-humans", "1", { timeout: 10000 });
  await page.getByRole("link", { name: "Return to lobby" }).click();
  await expect(page).toHaveURL("/");
  expect(errors).toEqual([]);
});

test("3D dungeon opens the seal, fights the Overlord and restarts after victory", async ({
  page,
}) => {
  test.setTimeout(110000);
  await page.setViewportSize({ width: 1120, height: 660 });
  await page.goto("/descent");
  await ready(page);
  const world = page.locator(".d3-world");
  await page.keyboard.press("f");
  await page.keyboard.down("1");
  await expect(world).toHaveAttribute("data-phase", "throne", {
    timeout: 18000,
  });
  await page.keyboard.down("Shift");
  await page.keyboard.down("w");
  await expect
    .poll(async () => Number(await world.getAttribute("data-location")), {
      timeout: 18000,
      intervals: [90],
    })
    .toBeLessThan(-36);
  await page.keyboard.up("w");
  await page.keyboard.up("Shift");
  await capture(page, "throne");
  // Shield through the first strike. Spend mana again when Starfall is ready.
  await page.keyboard.press("r");
  await expect(page.getByRole("button", { name: "Aegis" })).toBeDisabled();
  const nova = page.getByRole("button", { name: "Nova" });
  const starfall = page.getByRole("button", { name: "Starfall" });
  await expect(starfall).toBeEnabled({ timeout: 14000 });
  await page.keyboard.press("f");
  await expect(starfall).toBeDisabled();
  await expect(nova).toBeEnabled();
  await page.keyboard.press("q");
  await expect(world).toHaveAttribute("data-phase", "victory", {
    timeout: 32000,
  });
  await page.keyboard.up("1");
  await page.getByRole("button", { name: "Play again" }).click();
  await expect(world).toHaveAttribute("data-phase", "bridge");
  await expect(page.locator('[data-foe="0"]')).toHaveAttribute(
    "data-value",
    "260",
  );
});
