import { test, expect } from "../fixtures/authenticated.js";
test("royale renders an island, casts collected spells, jumps and leaves a practice match", async ({
  page,
}) => {
  test.setTimeout(105000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && m.text().includes("THREE."))
      errors.push(m.text().slice(0, 600));
  });
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const shot = (name: string) =>
    page.screenshot({ path: "artifacts/royale/" + name + ".png" });
  // Tap the SFX bus independently of UI clicks and music.
  await page.addInitScript(() => {
    const create = AudioContext.prototype.createGain;
    let count = 0;
    AudioContext.prototype.createGain = function () {
      const gain = create.call(this);
      if (++count === 4) {
        const meter = this.createAnalyser();
        meter.fftSize = 16384;
        gain.connect(meter);
        Reflect.set(window, "islandMeter", meter);
      }
      return gain;
    };
  });
  const peak = () =>
    page.evaluate(() => {
      const meter = Reflect.get(window, "islandMeter") as AnalyserNode;
      const data = new Float32Array(meter.fftSize);
      meter.getFloatTimeDomainData(data);
      return Math.max(...data.map(Math.abs));
    });
  await page.goto("/");
  await page.getByRole("link", { name: "Wizard Battle Royale" }).click();
  await expect(button("Create Solo")).toBeVisible({ timeout: 40000 });
  await shot("landing");
  await button("Create Solo").click();
  await button("Find online match").click();
  await expect(page.getByText(/Searching · 1/)).toBeVisible();
  await button("Cancel search").click();
  await button("Practice with bots").click();
  const canvas = page.locator(".sky-stage canvas");
  await expect(canvas).toHaveAttribute("data-players", "16", {
    timeout: 15000,
  });
  await expect(page.getByText("E · Frost fan")).toBeVisible({ timeout: 14000 });
  await shot("spawn");
  await page.keyboard.press("e");
  await expect(page.getByText("Q · Frost fan")).toBeVisible();
  const read = async (field: string) =>
    Number(await canvas.getAttribute("data-" + field));
  const x = await read("x"),
    y = await read("y");
  await page.keyboard.press("Space");
  await expect
    .poll(() => read("y"), { intervals: [50] })
    .toBeGreaterThan(y + 0.55);
  await page.keyboard.down("a");
  try {
    await expect.poll(() => read("x")).toBeLessThan(x - 2);
  } finally {
    await page.keyboard.up("a");
  }
  await page.mouse.move(480, 240);
  await page.mouse.down();
  await expect.poll(() => read("cooldown")).toBeGreaterThan(0);
  await page.mouse.up();
  await page.keyboard.press("q");
  await expect(page.getByText(/Q · [0-9]/)).toBeVisible();
  await expect.poll(peak, { intervals: [20] }).toBeGreaterThan(0.005);
  await shot("field");
  await page.mouse.wheel(0, 300);
  await button("Leave").click();
  await button("Leave battle").click();
  await expect.poll(peak).toBe(0);
  await button("Duo").click();
  await button("Create Duo").click();
  await expect(page.getByTestId("sky-code")).toHaveText(/^[A-Z0-9]{6}$/);
  await expect(button("Find online match")).toBeDisabled();
  await button("Leave party").click();
  await button("Squad").click();
  await button("Create Squad").click();
  await expect(page.getByText("Squad · 1 / 4")).toBeVisible();
  await page.getByRole("link", { name: "Lobby" }).click();
  expect(errors).toEqual([]);
});
