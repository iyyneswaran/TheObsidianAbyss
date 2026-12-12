import { createServer } from "node:http";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDatabase, ProgressionOutbox } from "@obsidian/progression";
import { isolatedTestDatabase } from "../../../tests/fixtures/progression.js";
import {
  bodyAt,
  center,
  clearSight,
  safePoint,
  type CombatRun,
  type WorldPoint,
} from "@obsidian/game-core";
import { readConfig } from "../src/config/env.js";
// The staging controller remains outside both production images and listeners.
const serverModule =
  process.env.M7_PRODUCTION === "1" ? "../dist/server.js" : "../src/server.js";
const { createGameServer } = (await import(
  serverModule
)) as typeof import("../src/server.js");

if (process.env.NODE_ENV !== "test" || !process.env.COMBAT_FIXTURE_KEY)
  throw new Error("The Playwright harness is available only in test runs.");

const env = readConfig();
const url = isolatedTestDatabase();
const db = url ? createDatabase(url) : undefined;
const progression = db
  ? {
      db,
      outbox: new ProgressionOutbox(
        db,
        await mkdtemp(join(tmpdir(), "obsidian-test-outbox-")),
      ),
    }
  : undefined;
const { server, directory } = createGameServer(true, {
  ...(progression ? { progression } : {}),
  secret: process.env.GUEST_SESSION_SECRET!,
  webOrigin: env.WEB_ORIGIN,
  recoverySeconds: env.PARTY_RECOVERY_SECONDS,
  dropLimit: env.PARTY_DROP_LIMIT,
});

const stages = [
  "boss-party",
  "entrance-fight",
  "guard",
  "approach",
  "bridge-entry",
  "bridge",
  "shrine",
  "arena-shrine",
  "gate",
  "boss",
  "mage",
  "guard-fight",
  "lava",
] as const;
type Stage = (typeof stages)[number];

function pointFor(
  run: CombatRun,
  stage: Stage,
  slot = 0,
): WorldPoint | undefined {
  if (stage === "guard") return { x: 1808, y: 626 };
  if (stage === "approach") return { x: 1112, y: 1358 };
  if (stage === "bridge-entry") return { x: 1968, y: 555 };
  if (stage === "bridge") return { x: 2049, y: 555 };
  if (stage === "shrine") return { x: 1239, y: 1426 };
  if (stage === "arena-shrine") return { x: 2123, y: 1674 };
  if (stage === "gate") return center(run.encounters.gate);
  if (stage === "lava") return { x: 2050, y: 512 };
  const target = [...run.monsters.values()].find(
    ({ kind }) =>
      kind ===
      (stage === "mage"
        ? "mage"
        : stage === "entrance-fight"
          ? "shadow"
          : stage === "guard-fight"
            ? "lava"
            : "overlord"),
  );
  if (!target) return undefined;
  const rangedParty =
    stage === "boss-party" || stage === "guard-fight" || stage === "mage";
  const options = rangedParty
    ? Array.from({ length: 24 }, (_, i) => {
        const angle =
          ((i + slot * 6 + Math.floor(run.time / 570)) * Math.PI) / 12;
        const radius = slot === 3 ? 55 : 150;
        return { x: radius * Math.cos(angle), y: radius * Math.sin(angle) };
      })
    : [
        { x: 42, y: 0 },
        { x: -43, y: 0 },
        { x: 0, y: 44 },
        { x: 0, y: -47 },
        { x: 37, y: 40 },
        { x: -42, y: -37 },
        { x: 83, y: 0 },
        { x: -83, y: 0 },
        { x: 0, y: 83 },
        { x: 0, y: -83 },
      ];
  const reachable = options
    .slice(slot)
    .concat(options.slice(0, slot))
    .map(({ x, y }) => ({ x: target.body.x + x, y: target.body.y + y }))
    .filter(
      (p) => safePoint(run.map, p) && clearSight(run.map, p, target.body),
    );
  if (stage !== "boss" && !rangedParty) return reachable[0];
  return (
    reachable.find((p) =>
      [...run.areas.values()].every((area) => {
        if (!area.hostile) return true;
        if (!area.width)
          return (
            Math.hypot(p.x - area.point.x, p.y - area.point.y) > area.radius + 9
          );
        const dx = p.x - area.origin.x;
        const dy = p.y - area.origin.y;
        const aligned = dx * Math.cos(area.angle) + dy * Math.sin(area.angle);
        const across = dx * Math.sin(area.angle) - dy * Math.cos(area.angle);
        return (
          aligned < 0 ||
          aligned > area.radius ||
          Math.abs(across) > area.width / 2 + 7
        );
      }),
    ) ?? reachable[0]
  );
}

// The production entry point never imports this server. Staging moves test
// actors into reach and leaves the real simulator responsible for all outcomes.
const controlledRooms = new WeakSet<object>();
const fixture = createServer((req, reply) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (
    req.method !== "POST" ||
    url.pathname !== "/stage" ||
    req.headers["x-combat-fixture-key"] !== process.env.COMBAT_FIXTURE_KEY
  ) {
    reply.writeHead(404).end();
    return;
  }
  const stage = stages.find((item) => item === url.searchParams.get("area"));
  const room = directory.rooms.get(url.searchParams.get("team") ?? "");
  const run = (room as unknown as { run?: CombatRun } | undefined)?.run;
  const simulator = room as unknown as { simulate(): void };
  if (run?.expedition) {
    const world = run.expedition;
    const action = url.searchParams.get("area") ?? "";
    // During boss photography, browser rendering must not consume combat turns.
    if (room && run.encounters.bossStarted && !controlledRooms.has(room)) {
      room.setSimulationInterval(() => {}, 1000 / 30);
      controlledRooms.add(room);
    }
    if (room && controlledRooms.has(room) && run.ended) simulator.simulate();
    if (action === "inspect") {
      reply.writeHead(200, { "content-type": "application/json" }).end(
        JSON.stringify({
          view: world.view(),
          time: run.time,
          tick: room!.state.tick,
          timing: room!.timingSample(),
          phase: run.bossPhase,
          mobs: [...run.monsters.values()]
            .filter((m) => !m.lifetime)
            .map((m) => ({ hp: m.hp, id: m.id, encounter: m.encounter })),
          team: [...run.players.values()].map((p) => ({
            slot: p.slot,
            id: p.id,
            hp: p.hp,
            mp: p.mp,
            protected: p.protected,
            x: p.body.x,
            y: p.body.y,
          })),
        }),
      );
      return;
    }
    if (action === "advance") {
      const ticks = Number(url.searchParams.get("ticks"));
      if (!Number.isInteger(ticks) || ticks < 1 || ticks > 600) {
        reply.writeHead(400).end();
        return;
      }
      for (let i = 0; i < ticks && !run.ended; i++) {
        if (room && controlledRooms.has(room)) simulator.simulate();
        else run.step(1000 / 30);
      }
      reply.writeHead(200).end();
      return;
    }
    if (run.ended) {
      reply.writeHead(409).end();
      return;
    }
    const marker = world.objects.find((z) => z.id === action);
    const target = [...run.monsters.values()].find((m) => m.id === action);
    if (marker || target) {
      if (
        marker &&
        (world.objects.some(
          (r) =>
            r.properties.secret &&
            (r.id === marker.id || r.id === marker.properties.room) &&
            !world.secrets.has(r.id),
        ) ||
          ((marker.properties.room === "shadow-throne" ||
            marker.id === "shadow-throne") &&
            !run.encounters.bossStarted))
      ) {
        reply.writeHead(409).end();
        return;
      }
      for (const p of run.players.values()) {
        const slot = url.searchParams.get("slot");
        if (
          p.life !== "ALIVE" ||
          p.protected ||
          p.forfeited ||
          (slot !== null && Number(slot) !== p.slot)
        )
          continue;
        let point;
        if (marker) {
          const c = center(marker);
          const dx = slot === null ? (p.slot % 2) * 16 : 0,
            dy = slot === null ? Math.floor(p.slot / 2) * 12 : 0;
          point = { x: c.x + dx, y: c.y + dy };
          if (
            marker.kind === "lava_hazard" ||
            marker.kind === "flame_vent" ||
            marker.kind === "arcane_trap"
          )
            point = c;
          else if (!safePoint(run.map, point)) {
            reply.writeHead(409).end();
            return;
          }
        } else if (target) {
          // Keep a clear firing lane while allowing the live AI to attack and telegraph normally.
          const radii =
            target.kind === "overlord"
              ? [106, 82, 64, 48, 32, 20, 156, 183]
              : [183, 156, 128, 96, 64, 48, 32, 20];
          const choices = radii
            .flatMap((radius) =>
              Array.from({ length: 32 }, (_, index) => {
                const angle =
                  ((index + p.slot * 5 + Math.floor(run.time / 380)) *
                    Math.PI) /
                  16;
                return {
                  x: target.body.x + Math.cos(angle) * radius,
                  y: target.body.y + Math.sin(angle) * radius,
                };
              }),
            )
            .filter(
              (q) =>
                safePoint(run.map, q) && clearSight(run.map, q, target.body),
            );
          const outsideWarning = (q: WorldPoint) =>
            [...run.areas.values()].every((a) => {
              if (!a.hostile) return true;
              if (!a.width)
                return (
                  Math.hypot(a.point.x - q.x, a.point.y - q.y) > a.radius + 12
                );
              const dx = q.x - a.origin.x,
                dy = q.y - a.origin.y;
              const along = dx * Math.cos(a.angle) + dy * Math.sin(a.angle);
              return (
                along < 0 ||
                along > a.radius ||
                Math.abs(dy * Math.cos(a.angle) - dx * Math.sin(a.angle)) >
                  a.width / 2 + 9
              );
            });
          const otherMobs = [...run.monsters.values()].filter(
            (m) => m.id !== target.id && m.life === "ALIVE",
          );
          const clearTarget = (q: WorldPoint) =>
            otherMobs.every(
              (m) =>
                Math.hypot(m.body.x - q.x, m.body.y - q.y) >
                Math.hypot(target.body.x - q.x, target.body.y - q.y) + 3,
            );
          point =
            choices.find((q) => outsideWarning(q) && clearTarget(q)) ??
            choices.find(outsideWarning) ??
            choices[0];
        }
        if (!point) {
          reply.writeHead(409).end();
          return;
        }
        Object.assign(p.body, bodyAt(point));
      }
      reply.writeHead(200).end();
      return;
    }
    reply.writeHead(409).end();
    return;
  }
  // In the reward scenario, browser scheduling must not advance an unattended
  // fight. Keep the room clock and real socket patches active for settlement.
  const control = url.searchParams.get("area");
  // Isolated art direction fixture. Actor stats and subsequent casts use CombatRun.
  if (
    room &&
    run &&
    control === "raid-portrait" &&
    !run.expedition &&
    !run.encounters.bossStarted
  ) {
    const origin = run.encounters.bossSpawn;
    for (const zone of run.encounters.regions) zone.state = "clear";
    const leader = [...run.players.values()][0]!;
    Object.assign(leader.body, bodyAt(center(run.encounters.gate)));
    if (!run.encounters.enter(leader)) {
      reply.writeHead(409).end();
      return;
    }
    const formation = [
      [-137, 54],
      [-95, 108],
      [125, 66],
      [10, 117],
    ] as const;
    for (const player of run.players.values()) {
      const [dx, dy] = formation[player.slot]!;
      const point = { x: origin.x + dx, y: origin.y + dy };
      if (!safePoint(run.map, point)) {
        reply.writeHead(409).end();
        return;
      }
      Object.assign(player.body, bodyAt(point), {
        facing: dx < 0 ? "right" : "left",
      });
    }
    for (const [i, look] of (
      ["shadow-guard", "mage", "shadow-bat", "eye-beast"] as const
    ).entries()) {
      const offset = [
        [-120, -24],
        [123, 11],
        [-174, 47],
        [97, 117],
      ][i]!;
      const point = [0, 12, 24, 36, 48]
        .flatMap((radius) =>
          Array.from({ length: 8 }, (_, n) => ({
            x: origin.x + offset[0]! + radius * Math.cos((n * Math.PI) / 4),
            y: origin.y + offset[1]! + radius * Math.sin((n * Math.PI) / 4),
          })),
        )
        .find((q) => safePoint(run.map, q));
      if (!point || !run.summon("servant", point, "boss", 22000, look)) {
        reply.writeHead(409).end();
        return;
      }
    }
    simulator.simulate();
    room.setSimulationInterval(() => {}, 1000 / 30);
    controlledRooms.add(room);
    reply.writeHead(200).end();
    return;
  }
  if (room && run && control === "manual-clock" && !run.ended) {
    room.setSimulationInterval(() => {}, 1000 / 30);
    controlledRooms.add(room);
    reply.writeHead(200).end();
    return;
  }
  if (room && controlledRooms.has(room) && control === "step-clock") {
    const ticks = Number(url.searchParams.get("ticks"));
    if (!Number.isInteger(ticks) || ticks < 1 || ticks > 90) {
      reply.writeHead(400).end();
      return;
    }
    for (let i = 0; i < ticks; i++) simulator.simulate();
    reply.writeHead(200).end();
    return;
  }
  if (!run || !stage || run.result) {
    reply.writeHead(409).end();
    return;
  }
  const point = pointFor(run, stage!);
  if (!point) {
    reply.writeHead(409).end();
    return;
  }
  const slot = url.searchParams.get("slot");
  for (const player of run.players.values()) {
    if (slot !== null && String(player.slot) !== slot) continue;
    if (player.life !== "ALIVE" || player.protected || player.forfeited)
      continue;
    const spread =
      slot === null && stage !== "lava" ? (player.slot % 2) * 17 : 0;
    const next = {
      x: point.x + spread,
      y: point.y + (slot === null && player.slot >= 2 ? 15 : 0),
    };
    Object.assign(
      player.body,
      bodyAt(
        stage === "boss" ||
          stage === "boss-party" ||
          stage === "guard-fight" ||
          stage === "mage"
          ? (pointFor(run, stage, player.slot) ?? next)
          : next,
      ),
    );
  }
  if (room && controlledRooms.has(room)) simulator.simulate();
  reply.writeHead(200, { "content-type": "application/json" }).end(
    JSON.stringify(
      [...run.players.values()].map(({ slot, hp, body }) => ({
        slot,
        hp,
        x: body.x,
        y: body.y,
      })),
    ),
  );
});

fixture.listen(Number(process.env.COMBAT_FIXTURE_PORT), "127.0.0.1");
await server.listen(env.GAME_PORT, "127.0.0.1");
