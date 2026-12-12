import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
const captures = [];
page.on("pageerror", (error) => errors.push(error.message));
try {
  await mkdir("artifacts/pixel-proof/roster", { recursive: true });
  await page.goto("http://127.0.0.1:5173/art-proof");
  const canvas = page.locator('canvas[data-proof-ready="true"]');
  await canvas.waitFor();
  for (const [wizard, enemy] of [
    ["fire", "mage"],
    ["ice", "ghost-wisp"],
    ["lightning", "flying-skull"],
    ["earth", "overlord"],
    ["wind", "ghost-wisp"],
    ["healer", "overlord"],
    ["defense", "flying-skull"],
    ["fire", "shadow-mage"],
    ["ice", "shadow-guard"],
    ["defense", "soul-drainer"],
  ]) {
    await page.getByLabel("Wizard", { exact: true }).selectOption(wizard);
    await page.locator(`canvas[data-wizard="${wizard}"]`).waitFor();
    await page.getByLabel("Enemy", { exact: true }).selectOption(enemy);
    await page.locator(`canvas[data-opponent="${enemy}"]`).waitFor();
    await page.bringToFront();
    await canvas.click({ position: { x: 700, y: 500 } });
    await page.waitForTimeout(400);
    await page.screenshot({
      path: `artifacts/pixel-proof/roster/${wizard}-${enemy}.png`,
    });
    const frames = new Set();
    for (let i = 0; i < 5; i++) {
      frames.add(await canvas.getAttribute("data-frame"));
      await page.waitForTimeout(150);
    }
    await page.keyboard.down("q");
    await page.waitForFunction(
      () =>
        globalThis.document.querySelector("canvas")?.dataset.animation ===
        "cast0",
    );
    await page.keyboard.up("q");
    await page.screenshot({
      path: `artifacts/pixel-proof/roster/${wizard}-${enemy}-cast.png`,
    });
    captures.push({
      wizard,
      enemy,
      idleFrames: [...frames],
      castObserved: true,
    });
  }
  await writeFile(
    "artifacts/pixel-proof/roster/capture-report.json",
    JSON.stringify({ captures, errors }, null, 2) + "\n",
  );
  console.log(JSON.stringify({ captures: captures.length, errors }));
} finally {
  await browser.close();
}
