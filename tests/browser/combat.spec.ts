import { writeFile } from "node:fs/promises";
import { expect, test, type Page } from "../fixtures/authenticated.js";
import { randomUUID } from "node:crypto";
import { createDatabase } from "../../packages/progression/src/index.js";
import { isolatedTestDatabase } from "../fixtures/progression.js";
import {
  verifyAccount,
  verifyReward,
  visitMarket,
  verifyEquippedCombat,
  progressionCapture,
} from "../fixtures/progressionJourney.js";

import { getTeam, close } from "../fixtures/team.js";
const artifacts = "artifacts/milestone-4/";

test.use({ actionTimeout: 12_000 });
const canvas = (page: Page) =>
  page.getByTestId("online-stage").locator("canvas");
const mob = (page: Page, kind: string) =>
  page.locator(`[data-testid="combat-enemy"][data-kind="${kind}"]`).first();
const hp = (page: Page) => page.getByTestId("local-hp");
const mp = (page: Page) => page.getByTestId("local-mp");
const number = async (locator: ReturnType<Page["locator"]>, attr: string) =>
  Number(await locator.getAttribute("data-" + attr, { timeout: 4500 }));
const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

async function capture(page: Page, file: string) {
  const ids: Record<string, string> = {
    "four-player-combat": "four-player-hud",
    "fire-combat": "combat-feedback",
    "boss-phase-3": "boss-phase-3",
    "victory-screen": "victory-screen-polished",
    "spectator-mode": "spectator-mode-polished",
    "defeat-screen": "defeat-screen-polished",
  };
  const screenshot = await page.screenshot({
    path: artifacts + file + ".png",
    fullPage: true,
  });
  if (ids[file])
    await writeFile("artifacts/milestone-7/" + ids[file] + ".png", screenshot);
}

async function stage(page: Page, code: string, area: string, slot?: number) {
  const target = new URL(
    "http://127.0.0.1:" + process.env.COMBAT_FIXTURE_PORT + "/stage",
  );
  target.searchParams.set("team", code);
  target.searchParams.set("area", area);
  if (slot !== undefined) target.searchParams.set("slot", String(slot));
  const response = await page.request.post(target.href, {
    headers: { "x-combat-fixture-key": process.env.COMBAT_FIXTURE_KEY! },
  });
  if (
    response.status() === 409 &&
    [
      "boss",
      "boss-party",
      "mage",
      "guard-fight",
      "entrance-fight",
      "arena-shrine",
    ].includes(area)
  )
    return [];
  expect(response.status()).toBe(200);
  const players = (await response.json()) as {
    slot: number;
    hp: number;
    x: number;
    y: number;
  }[];
  if (slot !== undefined)
    expect(
      players.find((player) => player.slot === slot)?.hp,
      `Player ${slot} must still be alive at ${area}. ${JSON.stringify(players)}`,
    ).toBeGreaterThan(0);
  await wait(260);
  return players;
}

async function aim(
  page: Page,
  target: ReturnType<Page["locator"]>,
  foreground = true,
) {
  if (foreground) await page.bringToFront();
  const bounds = (await canvas(page).boundingBox())!;
  const camera = page.getByTestId("combat-camera");
  const [point, cx, cy, zoom] = await Promise.all([
    target.evaluateAll(
      ([element]) =>
        element && {
          x: Number(element.getAttribute("data-x")),
          y: Number(element.getAttribute("data-y")),
        },
    ),
    number(camera, "x"),
    number(camera, "y"),
    number(camera, "zoom"),
  ]);
  if (!point) return false;
  const { x, y } = point;
  const scale = (bounds.width / 640) * zoom;
  await page.mouse.move(
    bounds.x + bounds.width / 2 + (x - cx) * scale,
    bounds.y + bounds.height / 2 + (y - cy) * scale,
  );
  return true;
}

async function fire(page: Page, count = 1) {
  await page.bringToFront();
  const map = canvas(page);
  for (let i = 0; i < count; i++) {
    const enemy = page.getByTestId("combat-enemy").first();
    if (await enemy.count()) await aim(page, enemy);
    else await map.hover({ position: { x: 500, y: 300 } });
    await page.keyboard.press("Space");
    if (i < count - 1) await wait(585);
  }
}

async function killRegular(
  team: Awaited<ReturnType<typeof getTeam>>,
  kind: string,
  region: string,
) {
  const { leader, code, pages } = team;
  await stage(leader, code, region);
  const enemy = mob(leader, kind);
  await expect(enemy).toHaveCount(1);
  const engagement = kind === "mage" ? "mage" : "guard-fight";
  for (let round = 0; round < 50 && (await enemy.count()); round++) {
    const members = await stage(leader, code, engagement);
    if (!members.length) break;
    await Promise.all(
      pages.map(async (page, index) => {
        if (!members.some((p) => p.slot === index && p.hp > 0)) return;
        if (!(await aim(page, mob(page, kind), false))) return;
        if (index === 2) {
          await page.keyboard.press("e");
          await page.keyboard.press("f");
        }
        await page.keyboard.press("q");
        await page.keyboard.press("Space");
        await page.mouse.down();
        await page.mouse.up();
      }),
    );
  }
  await expect(enemy).toHaveCount(0);
}

async function partyVolley(
  pages: Page[],
  roster: { slot: number; hp: number }[],
  kind: string,
) {
  await Promise.all(
    pages.map(async (page, index) => {
      if (!roster.some((player) => player.slot === index && player.hp > 0))
        return;
      if (!(await aim(page, mob(page, kind), false))) return;
      for (const key of ["q", "e", "r", "f"]) await page.keyboard.press(key);
      await page.mouse.down();
      await page.mouse.up();
    }),
  );
}

async function combatClock(leader: Page, code: string, ticks?: number) {
  const url = new URL(
    "http://127.0.0.1:" + process.env.COMBAT_FIXTURE_PORT + "/stage",
  );
  url.searchParams.set("team", code);
  url.searchParams.set("area", ticks ? "step-clock" : "manual-clock");
  if (ticks) url.searchParams.set("ticks", String(ticks));
  const response = await leader.request.post(url.href, {
    headers: { "x-combat-fixture-key": process.env.COMBAT_FIXTURE_KEY! },
  });
  expect(response.status()).toBe(200);
}

async function completeEncounter(team: Awaited<ReturnType<typeof getTeam>>) {
  const { pages, code, errors } = team;
  const [a, b, c, d] = pages as [Page, Page, Page, Page];
  const shadow = mob(a, "shadow");
  await expect(shadow).toHaveCount(1);
  await expect(shadow).toHaveAttribute("data-appearance", "ghost-wisp");
  await capture(a, "monster-encounter");
  await fire(a);
  await expect.poll(() => number(shadow, "hp")).toBeLessThan(103);
  await expect(a.getByTestId("combat-fx")).toHaveAttribute(
    "data-rendered",
    /fire\/fireball/,
  );
  expect(await number(mp(a), "value")).toBe(105);
  await capture(a, "fire-combat");
  const remoteShadow = mob(b, "shadow");
  await aim(b, remoteShadow);
  await b.keyboard.press("q");
  await expect
    .poll(() => remoteShadow.getAttribute("data-status"))
    .toContain("Frozen");
  const frozen = await number(remoteShadow, "y");
  await wait(210);
  expect(await number(remoteShadow, "y")).toBe(frozen);
  await capture(b, "ice-freeze");
  await d.bringToFront();
  await d.keyboard.press("q");
  await expect(d.getByTestId("local-status")).toContainText("Shielded");
  await d.keyboard.press("q");
  await expect(d.getByTestId("cast-feedback")).toContainText("cooling down");
  await capture(d, "defense-shield");
  await expect
    .poll(() => number(hp(a), "value"), { timeout: 10000 })
    .toBeLessThan(125);
  const beforeHealing = await number(hp(a), "value");
  await c.bringToFront();
  await c.keyboard.press("e");
  await expect
    .poll(() => number(hp(a), "value"))
    .toBeGreaterThan(beforeHealing);
  await capture(c, "healer-healing");
  await capture(a, "four-player-combat");
  for (let round = 0; round < 20 && (await shadow.count()); round++) {
    const members = await stage(a, code, "entrance-fight");
    if (!members.length) break;
    await partyVolley(pages, members, "shadow");
    await wait(585);
  }
  await expect(shadow).toHaveCount(0);

  await killRegular(team, "lava", "guard");
  await killRegular(team, "mage", "approach");
  await combatClock(a, code);
  await stage(a, code, "arena-shrine");
  for (
    let round = 0;
    round < 8 && (await number(hp(a), "value")) < 65;
    round++
  ) {
    await c.keyboard.press("e");
    await c.keyboard.press("f");
    await combatClock(a, code, 75);
  }
  await combatClock(a, code, 90);
  await a.bringToFront();
  await a.keyboard.press("q");
  await combatClock(a, code, 2);
  await stage(a, code, "bridge-entry", 0);
  await a.bringToFront();
  const row = a.getByTestId("online-actor").filter({ hasText: "fire" });
  const zones = row.getByTestId("actor-zones");
  await expect(zones).not.toContainText("bridge");
  await a.keyboard.down("d");
  try {
    await expect
      .poll(async () => {
        await combatClock(a, code, 3);
        return zones.innerText();
      })
      .toContain("bridge");
  } finally {
    await a.keyboard.up("d");
  }
  await stage(a, code, "bridge", 0);
  const safeHp = await number(hp(a), "value");
  await a.keyboard.down("w");
  await wait(80);
  await combatClock(a, code, 8);
  await a.keyboard.up("w");
  await expect(row).toContainText("Lava");
  await expect
    .poll(
      async () => {
        await combatClock(a, code, 12);
        return number(hp(a), "value");
      },
      { timeout: 15000, intervals: [100, 200] },
    )
    .toBeLessThan(safeHp);
  await capture(a, "lava-damage");
  const preShrine = await number(mp(a), "value");
  await stage(a, code, "shrine", 0);
  await a.keyboard.down("s");
  await wait(80);
  await combatClock(a, code, 13);
  await a.keyboard.up("s");
  await expect(row.getByTestId("actor-zones")).toContainText(
    "mana_restoration_zone",
  );
  await expect
    .poll(async () => {
      await combatClock(a, code, 6);
      return number(mp(a), "value");
    })
    .toBeGreaterThan(preShrine);
  await capture(a, "mana-restoration");
  await a.keyboard.press("g");
  await expect(a.getByTestId("cast-feedback")).toContainText("approach");
  await combatClock(a, code);
  await stage(a, code, "gate");
  await c.bringToFront();
  await c.keyboard.press("e");
  await a.bringToFront();
  await a.keyboard.press("g");
  await combatClock(a, code, 2);
  const hud = a.getByTestId("boss-hud");
  for (const page of pages)
    await expect(page.getByTestId("boss-hud")).toHaveAttribute(
      "data-phase",
      "1",
    );
  await expect(hud).toContainText("The Watcher");
  await capture(a, "boss-phase-1");

  const warning = a.getByTestId("boss-warning");
  await expect
    .poll(
      async () => {
        await stage(a, code, "boss-party");
        await combatClock(a, code, 6);
        return warning.isVisible();
      },
      { timeout: 30000 },
    )
    .toBe(true);
  await a.screenshot({ path: "artifacts/milestone-7/boss-telegraph.png" });
  for (const phase of [2, 3, 4]) {
    for (let round = 0; round < 80; round++) {
      const visiblePhase = Number(
        await hud.getAttribute("data-phase", { timeout: 400 }).catch(() => "4"),
      );
      if (visiblePhase >= phase) break;
      if (round % 3 === 0) {
        await stage(a, code, "arena-shrine");
        await c.keyboard.press("e");
        await c.keyboard.press("f");
        await combatClock(a, code, 45);
      }
      const team = await stage(a, code, "boss-party");
      if (!team.length) break;
      await partyVolley(pages, team, "overlord");
      await combatClock(a, code, 18);
      await wait(100);
    }
    if (phase < 4) {
      for (const page of pages)
        await expect(page.getByTestId("boss-hud")).toHaveAttribute(
          "data-phase",
          String(phase),
        );
      await capture(a, "boss-phase-" + phase);
      if (phase === 2) {
        // Keep a living target in range while the boss's next summoning turn runs.
        await stage(a, code, "boss-party");
        await expect
          .poll(
            async () => {
              await combatClock(a, code, 6);
              return a.locator('[data-appearance="shadow-guard"]').count();
            },
            { timeout: 20000 },
          )
          .toBeGreaterThan(0);
        for (const appearance of [
          "shadow-guard",
          "soul-drainer",
          "flying-skull",
          "shadow-bat",
        ]) {
          await expect(
            a.locator(
              `[data-testid="combat-enemy"][data-appearance="${appearance}"]`,
            ),
          ).toHaveCount(1, { timeout: 15000 });
        }
        await capture(a, "shadow-army");
      }
      const atShrine = await stage(a, code, "arena-shrine");
      const living = atShrine.find((player) => player.hp > 0)!;
      const recipient = pages[living.slot]!;
      const initialMana = await number(mp(recipient), "value");
      const maxMana = await number(mp(recipient), "max");
      await c.bringToFront();
      await c.keyboard.press("e");
      await c.keyboard.press("f");
      await combatClock(a, code, 75);
      await expect
        .poll(() => number(mp(recipient), "value"), { timeout: 15000 })
        .toBeGreaterThanOrEqual(Math.min(maxMana, initialMana + 28));
    }
  }
  for (const page of pages) {
    await expect(page.getByTestId("run-result")).toHaveAttribute(
      "data-outcome",
      "VICTORY",
    );
    await expect(page.getByTestId("result-participant")).toHaveCount(4);
    const result = page.getByTestId("run-result");
    if (process.env.TEST_DATABASE_URL) {
      await expect(result.getByTestId("settlement")).toHaveAttribute(
        "data-status",
        "SETTLED",
        { timeout: 20000 },
      );
      await expect(result.getByRole("article")).toHaveText([
        /Coins × 60/,
        /Experience × 100/,
        /Gems × 3/,
      ]);
    } else {
      await expect(result).not.toContainText(/coins|gems/i);
    }
  }
  await capture(a, "victory-screen");
  expect(errors).toEqual([]);
}

const partyClasses = ["fire", "ice", "healer", "defense"];

async function fightForRewards({
  leader,
  pages,
  code,
}: Awaited<ReturnType<typeof getTeam>>) {
  // Each trip moves existing actors into reach. All attacks, HP, mana,
  // encounters and victory still come from normal game input and simulation.
  await expect(mob(leader, "shadow")).toHaveCount(1);
  await combatClock(leader, code);
  async function battle(kind: string, area: string) {
    const enemy = mob(leader, kind);
    await expect(enemy).toHaveCount(1);
    for (let round = 0; round < 100 && (await enemy.count()); round++) {
      if (round % 3 === 0) {
        const party = await stage(leader, code, "arena-shrine");
        if (party.some((p) => p.slot === 2 && p.hp > 0)) {
          await pages[2]!.keyboard.press("e");
          await pages[2]!.keyboard.press("f");
        }
        await combatClock(leader, code, 45);
      }
      const attackers = await stage(leader, code, area);
      if (!attackers.length) break;
      expect(
        attackers.some((p) => p.hp > 0),
        "The party was defeated",
      ).toBe(true);
      await partyVolley(pages, attackers, kind);
      await combatClock(leader, code, 18);
      await wait(100);
    }
    await expect(enemy).toHaveCount(0);
  }
  await battle("shadow", "entrance-fight");
  await stage(leader, code, "guard", 0);
  await battle("lava", "guard-fight");
  await stage(leader, code, "approach", 0);
  await battle("mage", "mage");
  await stage(leader, code, "gate");
  await leader.bringToFront();
  await leader.keyboard.press("g");
  await combatClock(leader, code, 2);
  await battle("overlord", "boss-party");
  for (const page of pages)
    await expect(page.getByTestId("run-result")).toHaveAttribute(
      "data-outcome",
      "VICTORY",
    );
}

test("four real browsers fight together, cross lava and shrine, and win all three boss phases", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(440000);
  const team = await getTeam(browser, baseURL!, partyClasses);
  try {
    await completeEncounter(team);
  } finally {
    await close(team.contexts);
  }
});

test("four accounts earn two boss victories, purchase and equip both alternates and claim a quest", async ({
  browser,
  baseURL,
}) => {
  test.skip(
    !process.env.TEST_DATABASE_URL,
    "Requires an isolated PostgreSQL schema",
  );
  test.setTimeout(440000);
  const accounts = partyClasses.map(() => "mage_" + randomUUID().slice(0, 8));
  if (process.env.M5_SMOKE_USER) accounts[0] = process.env.M5_SMOKE_USER;
  const password = process.env.M5_SMOKE_PASSWORD ?? randomUUID();
  for (const round of [1, 2]) {
    const team = await getTeam(
      browser,
      baseURL!,
      partyClasses,
      async (page, i) => {
        await verifyAccount(page, accounts[i]!, password, round === 1, i === 0);
        // Seed only the prior miss counter in the isolated schema. The actual
        // boss victory must settle the egg and expose it to the correct player.
        if (round === 1 && i === 0) {
          const db = createDatabase(isolatedTestDatabase()!);
          try {
            await db.playerAccount.update({
              where: { username: accounts[0]!.toLowerCase() },
              data: { profile: { update: { dryWins: 4 } } },
            });
          } finally {
            await db.$disconnect();
          }
        }
      },
    );
    try {
      await fightForRewards(team);
      if (round === 1) {
        await expect(team.leader.getByText(/Rare egg found!/)).toBeVisible({
          timeout: 30000,
        });
        await team.leader.screenshot({ path: "artifacts/companions/egg.png" });
      }
      for (const [index, page] of team.pages.entries()) {
        await verifyReward(page, round, index === 0);
      }
      if (round === 2) await visitMarket(team.leader);
    } finally {
      await close(team.contexts);
    }
  }
  const team = await getTeam(browser, baseURL!, ["fire"], async (page) => {
    await verifyAccount(page, accounts[0]!, password, false, false);
    await page.goto("/vault");
    await expect(page.getByLabel("Skill 3 (R)")).toHaveValue("meteor");
    await expect(page.getByLabel("Ultimate (F)")).toHaveValue("inferno-core");
  });
  try {
    const page = team.leader;
    await verifyEquippedCombat(page);
    const target = mob(page, "shadow");
    await aim(page, target);
    await page.keyboard.press("r");
    await expect.poll(() => number(target, "hp")).toBeLessThan(103);
    await progressionCapture(page, "equipped-skill-combat");
    await page.keyboard.press("f");
    await expect(mp(page)).toHaveAttribute("data-value", "35");
    await expect(target).toHaveCount(0);
    await progressionCapture(page, "equipped-ultimate-combat");
  } finally {
    await close(team.contexts);
  }
});

test("three-player teams retain fixed starting stats and reject a locked gate", async ({
  browser,
  baseURL,
}) => {
  const { leader, pages, contexts, code } = await getTeam(browser, baseURL!, [
    "fire",
    "ice",
    "defense",
  ]);
  try {
    expect(await number(hp(leader), "max")).toBe(125);
    expect(await number(hp(pages[1]!), "max")).toBe(123);
    expect(await number(hp(pages[2]!), "max")).toBe(170);
    expect(await number(mob(leader, "shadow"), "max")).toBe(103);
    await stage(leader, code, "gate", 0);
    await leader.bringToFront();
    await leader.keyboard.press("g");
    await expect(leader.getByTestId("cast-feedback")).toContainText(
      "Clear the dungeon",
    );
    await expect(leader.getByTestId("boss-hud")).toHaveCount(0);
    // A lost graphics context must rebuild the scene without leaving the party.
    await canvas(leader).evaluate((el) => {
      el.setAttribute("data-old-context", "true");
      el.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
    });
    await expect(leader.locator("[data-old-context]")).toHaveCount(0);
    await expect(leader.getByTestId("online-stage")).toHaveAttribute(
      "data-ready",
      "true",
      { timeout: 30000 },
    );
    expect(
      await canvas(leader).evaluate((el) =>
        Boolean((el as HTMLCanvasElement).getContext("2d")),
      ),
    ).toBe(true);
    await expect(leader.getByTestId("online-code")).toHaveText(code);
  } finally {
    await close(contexts);
  }
});

test("two browsers observe permanent death, reload into spectating, and receive the same defeat", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(150000);
  const { leader, pages, contexts, code } = await getTeam(browser, baseURL!, [
    "lightning",
    "earth",
  ]);
  const earth = pages[1]!;
  try {
    await fire(leader);
    await expect(leader.getByTestId("combat-fx")).toHaveAttribute(
      "data-rendered",
      /lightning\/zap-hit/,
    );
    await capture(leader, "lightning-attack");
    await fire(earth);
    await expect(earth.getByTestId("combat-fx")).toHaveAttribute(
      "data-rendered",
      /nature\/boulder/,
    );
    await capture(earth, "earth-attack");
    await stage(leader, code, "lava", 0);
    await expect(leader.getByTestId("spectator-mode")).toBeVisible({
      timeout: 50000,
    });
    await expect(hp(leader)).toHaveAttribute("data-value", "0");
    await capture(leader, "player-death");
    await leader.getByRole("button", { name: /^Watch / }).click();
    await leader.reload();
    await expect(leader.getByTestId("spectator-mode")).toBeVisible();
    await expect(leader.getByRole("button", { name: /^Watch / })).toBeVisible();
    await leader.bringToFront();
    await expect(leader.getByTestId("online-stage")).toHaveAttribute(
      "data-ready",
      "true",
      { timeout: 25000 },
    );
    await leader.keyboard.press("F3");
    const survivor = leader.getByTestId("online-actor").filter({
      has: leader.getByTestId("actor-wizard").filter({ hasText: /^earth$/ }),
    });
    const [x, y] = (await survivor.getByTestId("actor-position").innerText())
      .split(",")
      .map(Number);
    const spectatorCamera = leader.getByTestId("combat-camera");
    await expect
      .poll(async () =>
        Math.hypot(
          (await number(spectatorCamera, "x")) - x!,
          (await number(spectatorCamera, "y")) - y!,
        ),
      )
      .toBeLessThan(12);
    await capture(leader, "spectator-mode");
    await stage(earth, code, "lava", 1);
    for (const page of pages)
      await expect(page.getByTestId("run-result")).toHaveAttribute(
        "data-outcome",
        "DEFEAT",
        { timeout: 50000 },
      );
    await capture(leader, "defeat-screen");
    await leader
      .getByRole("button", { name: "Return to Private Teams" })
      .click();
    await expect(leader.locator("canvas")).toHaveCount(0);
  } finally {
    await close(contexts);
  }
});

test("a solo wind wizard casts, consumes mana, and keeps combat state after reload", async ({
  browser,
  baseURL,
}) => {
  const { leader, contexts } = await getTeam(browser, baseURL!, ["wind"]);
  try {
    await fire(leader);
    await expect(leader.getByTestId("combat-fx")).toHaveAttribute(
      "data-rendered",
      /nature\/leaf-storm/,
    );
    await capture(leader, "wind-attack");
    await aim(leader, mob(leader, "shadow"));
    await leader.keyboard.press("q");
    await expect(mp(leader)).toHaveAttribute("data-value", "98");
    await leader.reload();
    await expect(mp(leader)).toHaveAttribute("data-value", "98");
    await expect(canvas(leader)).toHaveCount(1);
  } finally {
    await close(contexts);
  }
});
