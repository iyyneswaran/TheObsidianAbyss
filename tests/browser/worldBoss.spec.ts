import { expect, test } from "../fixtures/authenticated.js";
test("royale world boss event queues and enters the 3D shrine with allies", async ({
  page,
}) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (m) => {
    if (m.type() === "error" && m.text().includes("THREE."))
      errors.push(m.text());
  });
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.goto("/");
  const model = page.waitForResponse(
    (r) => new URL(r.url()).pathname === "/assets/raid/veyra.glb",
  );
  await page.getByRole("link", { name: "World Boss", exact: true }).click();
  await expect(button("Join event queue")).toBeVisible({ timeout: 45000 });
  expect((await model).ok()).toBe(true);
  await page.screenshot({ path: "artifacts/world-boss/shrine.png" });
  await button("Join event queue").click();
  await expect(button("Leave queue")).toBeVisible({ timeout: 12000 });
  await button("Leave queue").click();
  await button("Practice with allies").click();
  await expect(page.locator(".sky-stage canvas")).toHaveAttribute(
    "data-players",
    "10",
    { timeout: 20000 },
  );
  await expect(page.getByText(/Battle begins in/)).toBeHidden({
    timeout: 18000,
  });
  await page.screenshot({ path: "artifacts/veyra/practice.png" });
  await page.mouse.move(640, 330);
  await page.mouse.down();
  try {
    await expect(page.getByText(/^[1-9]\d* damage$/)).toBeVisible({
      timeout: 9000,
    });
  } finally {
    await page.mouse.up();
  }
  await expect(page.getByText(/Meteors · Move/)).toBeVisible({
    timeout: 12000,
  });
  await page.screenshot({ path: "artifacts/world-boss/eclipse.png" });
  await page.mouse.wheel(0, -150);
  await page.mouse.wheel(0, -150);
  await page.screenshot({ path: "artifacts/veyra/meteors.png" });
  await expect(page.getByText(/Meteors · Move/)).toBeHidden({ timeout: 5000 });
  await page.screenshot({ path: "artifacts/veyra/after-cast.png" });
  await button("Leave").click();
  await button("Leave battle").click();
  await expect(button("Join event queue")).toBeVisible();
  expect(errors).toEqual([]);
});
