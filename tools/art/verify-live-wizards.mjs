import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [],
  results = [];
page.on("pageerror", (error) => errors.push(error.message));
await mkdir("artifacts/live-wizards", { recursive: true });
try {
  await page.goto("http://127.0.0.1:5173");
  for (const wizard of [
    "fire",
    "ice",
    "lightning",
    "earth",
    "wind",
    "healer",
    "defense",
  ]) {
    await page.evaluate(
      (id) => localStorage.setItem("abyss.wizard", id),
      wizard,
    );
    await page.goto("http://127.0.0.1:5173");
    const canvas = page.locator(`canvas[data-wizard="${wizard}"]`);
    await canvas.waitFor();
    assert.equal(
      await canvas.getAttribute("data-sprite-path"),
      `assets/wizards-v2/${wizard}.png`,
    );
    await page.locator(".wizard-sprite-stage").click();
    await page.waitForFunction(() =>
      globalThis.document
        .querySelector("canvas")
        ?.dataset.animation?.includes(".cast."),
    );
    await page.waitForTimeout(700);
    await page.screenshot({
      path: `artifacts/live-wizards/${wizard}-lobby.png`,
    });
    await page.goto("http://127.0.0.1:5173/dungeon/play");
    await page.getByTestId("active-wizard").waitFor();
    await canvas.waitFor();
    assert.equal(
      await canvas.getAttribute("data-sprite-path"),
      `assets/wizards-v2/${wizard}.png`,
    );
    await canvas.click({ position: { x: 700, y: 500 } });
    await page.keyboard.down("d");
    await page.waitForFunction(() =>
      globalThis.document
        .querySelector("canvas")
        ?.dataset.animation?.includes(".walk.right"),
    );
    await page.keyboard.up("d");
    await page.waitForTimeout(200);
    await page.screenshot({
      path: `artifacts/live-wizards/${wizard}-dungeon.png`,
    });
    results.push({
      wizard,
      lobbyCast: true,
      dungeonWalk: true,
      newSheet: true,
    });
  }
  assert.deepEqual(errors, []);
  await writeFile(
    "artifacts/live-wizards/report.json",
    JSON.stringify({ results, errors }, null, 2) + "\n",
  );
  console.log(JSON.stringify({ passed: results.length, failed: 0, errors }));
} finally {
  await browser.close();
}
