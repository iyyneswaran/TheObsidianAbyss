import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { localPorts } from "../../packages/shared/src/index.js";

const api = () =>
  "http://localhost:" + (process.env.API_PORT ?? localPorts.api);
test("account gateway blocks anonymous routes and guest API access", async ({
  page,
  baseURL,
}) => {
  for (const route of [
    "/",
    "/characters",
    "/party",
    "/dungeon/play",
    "/dungeon/online",
    "/store",
    "/vault",
    "/quests",
    "/profile",
    "/settings",
    "/art-proof",
    "/playground",
  ]) {
    await page.goto(route);
    await expect(page).toHaveURL(/\/login$/);
    await expect(
      page.getByRole("heading", { name: "Welcome back" }),
    ).toBeVisible();
    await expect(page.locator("canvas")).toHaveCount(0);
    await expect(
      page.getByRole("navigation", { name: "Game navigation" }),
    ).toHaveCount(0);
  }
  await page.request.post(api() + "/session/guest", {
    headers: { origin: baseURL! },
  });
  expect(
    await (await page.request.get(api() + "/auth/session")).json(),
  ).toBeNull();
  for (const route of ["/profile", "/wallet", "/store", "/vault", "/quests"])
    expect((await page.request.get(api() + route)).status()).toBe(401);
  for (const route of ["/store/purchase", "/vault/equip", "/quests/claim"])
    expect(
      (
        await page.request.post(api() + route, {
          headers: { origin: baseURL! },
          data: {},
        })
      ).status(),
    ).toBe(401);
  expect(
    (
      await page.request.get(api() + "/profile", {
        headers: { cookie: "obsidian_account=" + "x".repeat(43) },
      })
    ).status(),
  ).toBe(401);
  const game = "http://localhost:" + (process.env.GAME_PORT ?? localPorts.game);
  const team = await page.request.post(game + "/party/connect", {
    headers: { origin: baseURL! },
    data: { action: "create", wizard: "fire", dungeon: "classic" },
  });
  expect(team.status()).toBe(401);
  await mkdir("artifacts/auth-entry", { recursive: true });
  await page.screenshot({ path: "artifacts/auth-entry/login-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "artifacts/auth-entry/login-mobile.png" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
});

test("account gateway signs up, restores a session, logs out and signs in to the lobby", async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const username = "entry_" + randomUUID().slice(0, 8),
    password = randomUUID();
  await page.goto("/register");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password").fill(password + "wrong");
  await page.getByRole("button", { name: "Register", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("do not match");
  await page.getByLabel("Confirm password").fill(password);
  await mkdir("artifacts/auth-entry", { recursive: true });
  await page.screenshot({ path: "artifacts/auth-entry/register.png" });
  await page.getByRole("button", { name: "Register", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole("link", { name: /Change Wizard/i }).first(),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("link", { name: /Change Wizard/i }).first(),
  ).toBeVisible();
  await page.screenshot({
    path: "artifacts/auth-entry/authenticated-lobby.png",
  });
  const signed = (await context.cookies()).find(
    (c) => c.name === "obsidian_account",
  )!;
  expect(signed.httpOnly).toBe(true);
  expect(signed.sameSite).toBe("Lax");
  await page.goto("/profile");
  await expect(page.getByTestId("profile-name")).toHaveText(username);
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect(
    (
      await page.request.get(api() + "/profile", {
        headers: { cookie: "obsidian_account=" + signed.value },
      })
    ).status(),
  ).toBe(401);
  await page.goto("/dungeon/play");
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill("incorrect password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("incorrect");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/login");
  await expect(page).toHaveURL(/\/$/);
  await context.clearCookies();
  await page.goto("/vault");
  await expect(page).toHaveURL(/\/login$/);
  expect(errors).toEqual([]);
});
