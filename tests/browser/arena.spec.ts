import {
  test,
  expect,
  ensureAccount,
  type Page,
  type BrowserContext,
} from "../fixtures/authenticated.js";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
for (const size of [2, 4] as const) {
  const mode = size === 2 ? "Duo" : "Squad";
  test(
    "arena " +
      mode +
      " authenticated teams, " +
      (size === 2 ? "private code" : "automatic search"),
    async ({ page, browser, baseURL }) => {
      test.setTimeout(210000);
      const contexts: BrowserContext[] = [];
      const errors: string[] = [];
      try {
        const pages = [page];
        if (size === 2) {
          await page.goto("/companions");
          await button(page, "wolf").click();
          await button(page, "Hatch free").click();
          await expect(button(page, "Let rest")).toBeEnabled();
        }
        await page.goto("/");
        await page.getByRole("link", { name: "Battle Arena" }).click();
        await expect(button(page, "Create Duo")).toBeEnabled({
          timeout: 30000,
        });
        if (size === 2)
          await page.screenshot({ path: "artifacts/arena/lobby.png" });
        for (let i = 1; i < 2 * size; i++) {
          const c = await browser.newContext({
            baseURL: baseURL!,
            viewport: { width: 960, height: 540 },
            reducedMotion: "reduce",
          });
          contexts.push(c);
          await ensureAccount(c, baseURL!);
          const p = await c.newPage();
          pages.push(p);
          p.on("pageerror", (e) => errors.push(e.message));
          await p.goto("/arena");
          await expect(button(p, "Create Duo")).toBeEnabled({ timeout: 20000 });
        }
        page.on("pageerror", (e) => errors.push(e.message));
        const other = pages[size]!;
        for (const offset of [0, size]) {
          const captain = pages[offset]!;
          await button(
            captain,
            offset ? "Fire Wizard" : "Lightning Wizard",
          ).click();
          if (size === 4)
            await captain.getByRole("button", { name: /Squad/ }).click();
          await button(captain, "Create " + mode).click();
          const code = await captain.getByTestId("invite").innerText();
          await expect(button(captain, "Find match")).toBeDisabled();
          for (let i = 1; i < size; i++) {
            const p = pages[offset + i]!;
            await p.getByPlaceholder("Team code").fill(code);
            if (offset === size && i === 1) {
              await button(p, "Join team").click();
              await expect(p.getByRole("alert")).toContainText("taken");
            }
            await button(
              p,
              ["", "Ice Wizard", "Defense Wizard", "Healer Wizard"][i]!,
            ).click();
            await button(p, "Join team").click();
            await expect(p.getByTestId("invite")).toHaveText(code);
            await expect(button(p, "Find match")).toHaveCount(0);
          }
          await expect(button(captain, "Find match")).toBeEnabled();
        }
        await page.bringToFront();
        await button(page, "Find match").click();
        await button(page, "Cancel search").click();
        if (size === 2) {
          await button(page, "Host challenge").click();
          const challenge = await page.getByTestId("challenge").innerText();
          expect(challenge).not.toEqual(
            await page.getByTestId("invite").innerText(),
          );
          await other.getByPlaceholder("Challenge code").fill(challenge);
          await button(other, "Challenge").click();
        } else {
          await button(page, "Find match").click();
          await button(other, "Find match").click();
        }
        await expect(
          page.locator('.arena-stage[data-round="1"] canvas'),
        ).toBeVisible({ timeout: 35000 });
        await expect(button(page, "Zap")).toBeEnabled({ timeout: 12000 });
        await expect(other.getByTestId("arena-status")).toContainText("125 HP");
        if (size === 2) {
          await expect(other.locator(".arena-stage canvas")).toHaveAttribute(
            "data-companion",
            "wolf",
            { timeout: 25000 },
          );
          await page.screenshot({ path: "artifacts/companions/arena.png" });
        }
        await page.screenshot({ path: "artifacts/arena/" + mode + ".png" });
        await page.keyboard.down("d");
        await page.keyboard.down("Space");
        await expect(other.getByTestId("arena-status")).not.toContainText(
          "125 HP",
          { timeout: 14000 },
        );
        await page.keyboard.up("d");
        await page.keyboard.up("Space");
        await expect(async () => {
          await page.keyboard.press("q");
          await expect(page.getByTestId("arena-status")).not.toContainText(
            "112 MP",
            { timeout: 350 },
          );
        }).toPass({ timeout: 5000 });
        await expect(page.getByTestId("arena-status")).not.toContainText(
          "112 MP",
        );
        await page.screenshot({
          path: "artifacts/arena/" + mode + "-cast.png",
        });
        // Leave together so eight active renderers don't keep the first
        // clients waiting on the final player's confirmation.
        await Promise.all(
          pages.slice(size).map(async (p) => {
            await button(p, "Leave").click();
            await button(p, "Leave match").click();
          }),
        );
        await expect(
          page.getByRole("heading", { name: "Victory" }),
        ).toBeVisible({ timeout: 10000 });
        await button(page, "Return to team").click();
        await expect(button(page, "Find match")).toBeEnabled({
          timeout: 15000,
        });
        expect(errors).toEqual([]);
      } finally {
        await Promise.all(contexts.map((c) => c.close()));
      }
    },
  );
}
