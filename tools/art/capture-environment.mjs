import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await mkdir("artifacts/environment", { recursive: true });
try {
  await page.goto("http://127.0.0.1:5173/art-proof");
  await page.locator('canvas[data-proof-ready="true"]').waitFor();
  await page.waitForTimeout(400);
  await page.screenshot({ path: "artifacts/environment/assembled-room.png" });
  await page.evaluate(() => localStorage.setItem("abyss.wizard", "ice"));
  await page.goto("http://127.0.0.1:5173/dungeon/play");
  await page.getByTestId("active-wizard").waitFor();
  const canvas = page.locator("canvas");
  await canvas.click({ position: { x: 700, y: 500 } });
  await page.waitForTimeout(300);
  await page.screenshot({ path: "artifacts/environment/playable-dungeon.png" });
  await page.keyboard.down("d");
  await page.waitForTimeout(450);
  await page.keyboard.up("d");
  await page.screenshot({
    path: "artifacts/environment/playable-dungeon-movement.png",
  });
  const report = {
    errors,
    architectureCount: await canvas.getAttribute("data-architecture-count"),
    screenshots: 3,
  };
  await writeFile(
    "artifacts/environment/report.json",
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(JSON.stringify(report));
} finally {
  await browser.close();
}
