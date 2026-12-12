import { expect, test } from "../fixtures/authenticated.js";
import { getTeam, close } from "../fixtures/team.js";
import { writeFile } from "node:fs/promises";

test("four occupied seats render the Shadow Throne and cast from the illustrated hotbar", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(240000);
  const team = await getTeam(browser, baseURL!, [
    "fire",
    "ice",
    "lightning",
    "healer",
  ]);
  const dir = "artifacts/visual-overhaul/";
  try {
    const { leader, pages, code } = team;
    const stage = async (area: string, ticks?: number) => {
      const url = new URL(
        "http://127.0.0.1:" + process.env.COMBAT_FIXTURE_PORT + "/stage",
      );
      url.searchParams.set("team", code);
      url.searchParams.set("area", area);
      if (ticks) url.searchParams.set("ticks", String(ticks));
      expect(
        (
          await leader.request.post(url.href, {
            headers: {
              "x-combat-fixture-key": process.env.COMBAT_FIXTURE_KEY!,
            },
          })
        ).status(),
      ).toBe(200);
    };
    await leader.setViewportSize({ width: 1672, height: 941 });
    await stage("raid-portrait");
    await expect(leader.getByTestId("boss-hud")).toBeVisible();
    for (const page of pages) {
      await page.keyboard.press("F3");
      await expect(page.getByTestId("online-actor")).toHaveCount(0);
    }
    await leader.bringToFront();
    await leader
      .getByLabel("Party message", { exact: true })
      .fill("Casting from the west flank.");
    await leader.getByLabel("Send party message").click();
    await expect(pages[1]!.getByRole("log")).toContainText("west flank");
    // Wait for the arrival effects to finish before photographing the settled formation.
    await leader.waitForTimeout(1600);
    await leader.screenshot({ path: dir + "shadow-throne-arena.png" });
    await leader.keyboard.press("F3");
    const camera = leader.getByTestId("combat-camera");
    await expect(camera).toBeAttached();
    const cx = Number(await camera.getAttribute("data-x")),
      cy = Number(await camera.getAttribute("data-y"));
    const bounds = (await leader.locator("canvas").boundingBox())!;
    const scale =
      (bounds.width / 640) * Number(await camera.getAttribute("data-zoom"));
    const shots = [];
    for (const [look, name, height] of [
      ["overlord", "shadow-overlord-idle", 164],
      ["shadow-guard", "shadow-guards", 61],
      ["mage", "dark-mage", 61],
    ] as const) {
      const enemy = leader
        .locator('[data-testid="combat-enemy"][data-appearance="' + look + '"]')
        .first();
      await expect(enemy, look).toBeAttached();
      const x = Number(await enemy.getAttribute("data-x")),
        y = Number(await enemy.getAttribute("data-y"));
      const left = Math.max(
          0,
          bounds.width / 2 + (x - cx - height * 0.5) * scale,
        ),
        top = Math.max(0, bounds.height / 2 + (y - cy - height) * scale);
      shots.push({
        name,
        clip: {
          x: left,
          y: top,
          width: Math.min(height * scale, bounds.width - left),
          height: Math.min((height + 8) * scale, bounds.height - top),
        },
      });
    }
    await leader.keyboard.press("F3");
    await expect(camera).toHaveCount(0);
    for (const shot of shots)
      await leader.screenshot({
        path: dir + shot.name + ".png",
        clip: shot.clip,
      });
    await Promise.all(
      pages.map(async (page, i) => {
        await page.mouse.move(
          page.viewportSize()!.width * 0.52,
          page.viewportSize()!.height * 0.43,
        );
        await page.keyboard.press(i === 3 ? "e" : "q");
      }),
    );
    await stage("step-clock", 4);
    await expect(leader.getByTestId("local-mp")).not.toHaveAttribute(
      "data-value",
      "105",
    );
    const frame = await leader.screenshot({ path: dir + "after.png" });
    await writeFile(dir + "four-player-boss-fight.png", frame);
    await pages[2]!.screenshot({ path: dir + "lightning-effect.png" });
    for (const [name, selector] of Object.entries({
      "party-panel": ".raid-roster",
      "boss-hud": ".raid-boss",
      "currency-bar": ".raid-wallet",
      minimap: ".classic-map",
      "objective-tracker": ".raid-objectives",
      "chat-panel": ".raid-chat",
      "ability-hotbar": ".raid-hotbar",
      "xp-bar": ".raid-xp",
    }))
      await leader.locator(selector).screenshot({ path: dir + name + ".png" });
    await leader.bringToFront();
    const sample = await leader.evaluate(
      () =>
        new Promise<{ medianMs: number; p95Ms: number; fps: number }>(
          (resolve) => {
            const frames: number[] = [];
            let last = performance.now();
            function frame(now: number) {
              frames.push(now - last);
              last = now;
              if (frames.length < 120) {
                requestAnimationFrame(frame);
                return;
              }
              frames.sort((a, b) => a - b);
              resolve({
                medianMs: frames[60]!,
                p95Ms: frames[114]!,
                fps: 120000 / frames.reduce((a, b) => a + b, 0),
              });
            }
            requestAnimationFrame(frame);
          },
        ),
    );
    const regions = await leader.evaluate(() =>
      Object.fromEntries(
        [
          ".raid-stage",
          ".raid-roster",
          ".raid-boss",
          ".raid-wallet",
          ".classic-map",
          ".raid-objectives",
          ".raid-chat",
          ".raid-hotbar",
          ".raid-xp",
          ".raid-network",
        ].map((selector) => {
          const { x, y, width, height } = document
            .querySelector(selector)!
            .getBoundingClientRect();
          return [
            selector,
            {
              x: Math.round(x),
              y: Math.round(y),
              width: Math.round(width),
              height: Math.round(height),
            },
          ];
        }),
      ),
    );
    await writeFile(
      dir + "layout.json",
      JSON.stringify(regions, null, 2) + "\n",
    );
    const canvasMetrics = await leader
      .locator("canvas")
      .evaluate((el) => ({ ...el.dataset }));
    const cdp = await leader.context().newCDPSession(leader);
    const heap = await cdp.send("Runtime.getHeapUsage");
    await cdp.detach();
    await writeFile(
      dir + "boss-performance.json",
      JSON.stringify(
        { ...sample, canvasMetrics, heapBytes: heap.usedSize },
        null,
        2,
      ) + "\n",
    );
    await leader.getByTestId("ability-bar").getByRole("button").first().click();
    await stage("step-clock", 5);
    await expect
      .poll(
        async () => {
          await stage("step-clock", 6);
          return leader.getByTestId("boss-warning").isVisible();
        },
        { timeout: 15000, intervals: [80] },
      )
      .toBe(true);
    await leader.screenshot({ path: dir + "shadow-overlord-casting.png" });
    await stage("step-clock", 24);
    await leader.screenshot({ path: dir + "shadow-magic.png" });
    expect(team.errors).toEqual([]);
  } finally {
    await close(team.contexts);
  }
});
