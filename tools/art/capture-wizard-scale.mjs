import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";

// Static screenshots only. Directional movement review is intentionally manual
// per the user's December 11 request.
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.setDefaultTimeout(30000);
const errors = [],
  captures = [];
page.on("pageerror", (error) => errors.push(error.message));
await mkdir("artifacts/wizard-scale", { recursive: true });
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
    await page.goto("http://127.0.0.1:5173/dungeon/play");
    await page.getByTestId("active-wizard").waitFor();
    const canvas = page.locator(`canvas[data-wizard="${wizard}"]`);
    await canvas.waitFor();
    await page.waitForTimeout(250);
    await page.screenshot({ path: `artifacts/wizard-scale/${wizard}.png` });
    captures.push(wizard);
  }
  assert.deepEqual(errors, []);
  await writeFile(
    "artifacts/wizard-scale/report.json",
    JSON.stringify({ captures, errors, movementTested: false }, null, 2) + "\n",
  );
  console.log(
    JSON.stringify({
      captures: captures.length,
      errors,
      movementTested: false,
    }),
  );
} finally {
  await browser.close();
}
