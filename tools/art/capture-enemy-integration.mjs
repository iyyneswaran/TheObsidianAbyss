/* global window, document */
import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1280, height: 1280 } });
const errors = [],
  requests = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("request", (r) => {
  if (r.url().includes("/assets/")) requests.push(r.url());
});
await mkdir("artifacts/enemy-integration", { recursive: true });
try {
  await page.goto("http://127.0.0.1:5173");
  await page.evaluate(async () => {
    const { createPhaserGame } = await import("/src/game/config/engine.ts");
    const { preloadCombat, createCombatPresentation } =
      await import("/src/game/combat/presentation.ts");
    const { preloadArchitecture, createBasaltFloor, basaltFrame } =
      await import("/src/game/dungeon/architecture.ts");
    document.body.innerHTML =
      '<div id="review" style="width:1280px;height:1280px"></div>';
    const ids = [
      "shadow",
      "lava",
      "mage",
      "servant",
      "ghost-wisp",
      "eye-beast",
      "shadow-guard",
      "soul-drainer",
      "flying-skull",
      "shadow-bat",
      "overlord",
      "illusion",
    ];
    const enemies = new Map(
      ids.map((id, i) => [
        id,
        {
          kind:
            id === "overlord"
              ? "overlord"
              : id === "illusion"
                ? "illusion"
                : "shadow",
          appearance: id,
          x: 65 + (i % 5) * 125,
          y: i < 10 ? 180 + Math.floor(i / 5) * 135 : 590,
          facing: "down",
          moving: false,
          statuses: "",
          hp: 100,
          maxHp: 100,
        },
      ]),
    );
    enemies.get("overlord").x = 310;
    enemies.get("illusion").x = 550;
    const party = {
      world: {
        players: new Map(),
        combat: {
          phase: 0,
          enemies,
          telegraphs: new Map(),
          projectiles: new Map(),
          gateOpen: false,
        },
      },
      combatEvents: [],
      getSnapshot: () => ({ playerId: "review" }),
      cast() {},
      interact() {},
    };
    let present;
    const game = createPhaserGame(
      document.getElementById("review"),
      [
        {
          preload() {
            preloadCombat(this, ["defense"]);
            preloadArchitecture(this);
            this.load.spritesheet(
              "review-wizard",
              "/assets/wizards-v2/defense.png",
              { frameWidth: 128, frameHeight: 160 },
            );
          },
          create() {
            createBasaltFloor(
              this,
              Array.from({ length: 24 }, (_, y) =>
                Array.from({ length: 32 }, (_, x) => basaltFrame(x, y)),
              ),
            );
            this.add
              .text(24, 20, "ENEMY ARMY — LIVE COMBAT RENDERER", {
                font: "20px Georgia",
                color: "#ffe6ab",
              })
              .setDepth(200);
            this.add
              .text(
                24,
                49,
                "Staged roster • production textures, scale and animations",
                { font: "12px Georgia", color: "#ffffff" },
              )
              .setDepth(200);
            present = createCombatPresentation(
              this,
              {
                zones: [
                  {
                    kind: "boss_gate",
                    x: 10000,
                    y: 10000,
                    width: 1,
                    height: 1,
                  },
                ],
              },
              party,
              (y) => 40 + y / 1000,
            );
            for (const [id, e] of enemies)
              this.add
                .text(e.x, e.y + 14, id, {
                  font: "12px Georgia",
                  color: "#ffe6ab",
                  stroke: "#160e21",
                  strokeThickness: 3,
                })
                .setOrigin(0.5)
                .setDepth(200);
            this.add
              .sprite(100, 590, "review-wizard")
              .setOrigin(0.5, 154 / 160)
              .setScale(0.5)
              .setDepth(45);
            this.add
              .text(100, 604, "Defense (scale reference)", {
                font: "11px Georgia",
                color: "#ffffff",
              })
              .setOrigin(0.5)
              .setDepth(200);
            window.enemyReview = { game, scene: this, enemies, party, ids };
          },
          update(t, d) {
            present?.step(d);
          },
        },
      ],
      {},
      true,
    );
  });
  await page.waitForFunction(
    () =>
      window.enemyReview?.scene.children.list.filter((o) =>
        o.getData?.("enemyArt"),
      ).length === 12,
  );
  await page.waitForTimeout(500);
  const initial = await page.evaluate(() =>
    window.enemyReview.scene.children.list
      .filter((o) => o.getData?.("enemyArt"))
      .map((o) => ({
        id: o.getData("enemyArt"),
        key: o.texture.key,
        frame: o.frame.name,
        scale: o.scaleX,
      })),
  );
  assert.equal(initial.length, 12);
  await page.screenshot({ path: "artifacts/enemy-integration/army-front.png" });
  const checks = [];
  for (const facing of ["down", "up", "left", "right"]) {
    await page.evaluate((f) => {
      for (const e of window.enemyReview.enemies.values()) {
        e.facing = f;
        e.moving = true;
      }
    }, facing);
    await page.waitForTimeout(180);
    const before = await page.evaluate(() =>
      window.enemyReview.scene.children.list
        .filter((o) => o.getData?.("enemyArt"))
        .map((o) => o.frame.name),
    );
    await page.waitForTimeout(135);
    const after = await page.evaluate(() =>
      window.enemyReview.scene.children.list
        .filter((o) => o.getData?.("enemyArt"))
        .map((o) => o.frame.name),
    );
    assert.equal(after.filter((f, i) => f !== before[i]).length, 12);
    checks.push({ facing, animated: 12 });
    await page.screenshot({
      path: `artifacts/enemy-integration/army-${facing}.png`,
    });
  }
  await page.evaluate(() => {
    let id = 1;
    for (const [source, e] of window.enemyReview.enemies) {
      e.moving = false;
      e.facing = "down";
      window.enemyReview.party.combatEvents.push({
        id: id++,
        kind: "warning",
        source,
        x: e.x,
        y: e.y,
        duration: 1800,
      });
    }
  });
  await page.waitForTimeout(200);
  assert.equal(
    await page.evaluate(
      () =>
        window.enemyReview.scene.children.list.filter(
          (o) =>
            o.getData?.("enemyArt") &&
            /:(attack|cast)$/.test(o.anims.currentAnim?.key),
        ).length,
    ),
    12,
  );
  await page.screenshot({
    path: "artifacts/enemy-integration/army-casting.png",
  });
  await page.evaluate(() => {
    let id = 100;
    for (const [target, e] of window.enemyReview.enemies)
      window.enemyReview.party.combatEvents.push({
        id: id++,
        kind: "death",
        target,
        x: e.x,
        y: e.y,
      });
    window.enemyReview.enemies.clear();
  });
  await page.waitForTimeout(100);
  assert.equal(
    await page.evaluate(
      () =>
        window.enemyReview.scene.children.list.filter(
          (o) =>
            o.getData?.("enemyArt") &&
            o.anims.currentAnim?.key.endsWith(":death"),
        ).length,
    ),
    12,
  );
  await page.waitForTimeout(850);
  assert.equal(
    await page.evaluate(
      () =>
        window.enemyReview.scene.children.list.filter((o) =>
          o.getData?.("enemyArt"),
        ).length,
    ),
    0,
  );
  assert.deepEqual(errors, []);
  assert.equal(
    requests.filter((r) =>
      /assets\/raid\/(overlord|shadow|lava|mage|servant|ghost-wisp|eye-beast|shadow-guard|soul-drainer|flying-skull|shadow-bat)\.webp/.test(
        r,
      ),
    ).length,
    0,
  );
  await writeFile(
    "artifacts/enemy-integration/report.json",
    JSON.stringify(
      {
        stagedProductionRenderer: true,
        attacks: 12,
        deaths: 12,
        deathCleanup: true,
        initial,
        checks,
        errors,
        enemyRequests: requests.filter((r) => r.includes("enemies-v2")),
      },
      null,
      2,
    ),
  );
  console.log(
    JSON.stringify({ appearances: 12, directionalChecks: checks, errors }),
  );
} finally {
  await browser.close();
}
