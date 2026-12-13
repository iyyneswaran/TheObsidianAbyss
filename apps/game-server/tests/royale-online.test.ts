import { awardCrowns, crownKey } from "../src/rooms/BossEvents.js";
import { resolveProfile } from "@obsidian/progression";
import type { BossLobby } from "@obsidian/game-core";
import { mkdtemp } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomBytes, randomUUID } from "node:crypto";
import { Client, type Room } from "@colyseus/sdk";
import { expect, it } from "vitest";
import {
  registerAccount,
  accountCookie,
  createDatabase,
  ProgressionOutbox,
} from "@obsidian/progression";
import type { Fleet, SkyFrame } from "@obsidian/game-core";
import type { PartySeat } from "@obsidian/shared/coop";
import { isolatedTestDatabase } from "../../../tests/fixtures/progression.js";
import { createApi } from "../../api/src/app.js";
import { createGameServer } from "../src/server.js";

const database = isolatedTestDatabase();
it.skipIf(!database)(
  "matches eight authenticated squads over 32 real connections and awards the only remaining party",
  async () => {
    const secret = randomBytes(32).toString("hex"),
      origin = "http://localhost:5173";
    const db = createDatabase(database!);
    const api = createApi(origin, false, secret, database);
    const { server, transport } = createGameServer(false, {
      secret,
      webOrigin: origin,
      recoverySeconds: 2,
      dropLimit: 2,
      progression: {
        db,
        outbox: new ProgressionOutbox(
          db,
          await mkdtemp(join(tmpdir(), "isle-test-")),
        ),
      },
    });
    const rooms: Room[] = [];
    try {
      await server.listen(0, "127.0.0.1");
      const address = transport.server?.address();
      if (!address || typeof address === "string")
        throw Error("Missing server");
      const host = "127.0.0.1:" + address.port;
      const seat = (cookie: string) =>
        fetch("http://" + host + "/party/connect", {
          method: "POST",
          headers: { cookie, origin, "content-type": "application/json" },
          body: JSON.stringify({ action: "arena" }),
        });
      expect((await seat("")).status).toBe(401);

      async function connect() {
        const token = await registerAccount(
          db,
          "sky_" + randomUUID().slice(0, 8),
          randomUUID(),
        );
        const guest = await api.inject({
          method: "POST",
          url: "/session/guest",
          remoteAddress: "192.0.2." + (rooms.length + 1),
          headers: { origin },
        });
        expect(guest.statusCode).toBe(204);
        const cookie =
          accountCookie(token, false).split(";")[0] +
          "; " +
          String(guest.headers["set-cookie"]).split(";")[0];
        return reserve(cookie);
      }
      async function reserve(cookie: string) {
        const response = await seat(cookie);
        expect(response.status).toBe(200);
        const reservation = (await response.json()) as PartySeat;
        const room = await new Client("ws://" + host, {
          headers: { cookie, origin },
        }).consumeSeatReservation(reservation);
        rooms.push(room);

        const peer = {
          cookie,
          event: null as BossLobby | null,
          room,
          fleet: null as Fleet | null,
          frame: null as SkyFrame | null,
          notice: "",
        };
        room.onMessage("bossLobby", (e: BossLobby) => (peer.event = e));
        room.onMessage("fleet", (f: Fleet | null) => (peer.fleet = f));
        room.onMessage("notice", (s: string) => (peer.notice = s));
        room.onMessage("island", (f: SkyFrame) => (peer.frame = f));
        return peer;
      }
      const peers: Awaited<ReturnType<typeof connect>>[] = [];
      for (let i = 0; i < 32; i++) peers.push(await connect());
      const captains = peers.filter((_, i) => i % 4 === 0);
      for (const a of captains)
        a.room.send("island", { action: "create", size: 4, wizard: "ice" });
      await expect
        .poll(() => captains.every((p) => p.fleet?.size === 4))
        .toBe(true);
      for (const [i, p] of peers.entries())
        if (i % 4)
          p.room.send("island", {
            action: "join",
            code: captains[Math.floor(i / 4)]!.fleet!.code,
            wizard: "defense",
          });
      await expect
        .poll(() => peers.every((p) => p.fleet?.members.length === 4))
        .toBe(true);
      peers[1]!.room.send("island", { action: "search" });
      await expect.poll(() => peers[1]!.notice).toContain("captain");
      for (const p of captains) p.room.send("island", { action: "search" });
      await expect
        .poll(() => peers.every((p) => p.frame?.players.length === 32), {
          timeout: 15000,
        })
        .toBe(true);
      const lead = peers[0]!;
      const world = lead.frame!;
      expect(world.practice).toBe(false);
      expect(world.players.some((w) => w.bot)).toBe(false);
      const team = world.players.find((w) => w.id === lead.fleet!.me)!.team;
      expect(
        world.players
          .filter((w) => w.team === team)
          .map((w) => w.id)
          .sort(),
      ).toEqual(
        peers
          .slice(0, 4)
          .map((p) => p.fleet!.me)
          .sort(),
      );
      await Promise.all(peers.slice(4).map((p) => p.room.leave()));
      await expect
        .poll(() => lead.frame?.winner, { timeout: 12000 })
        .toBe(team);
      lead.fleet = null;
      lead.room.send("island", { action: "return" });
      await expect.poll(() => lead.fleet?.members.length).toBe(4);
      // Reuse ten disconnected accounts for a live event queue. A repeated
      // settlement for the same account must still give one permanent crown.
      const accounts = peers.slice(4, 14);
      const profile = (await resolveProfile(db, accounts[0]!.cookie))!;
      await awardCrowns(db, [profile.id]);
      await awardCrowns(db, [profile.id]);
      expect(
        await db.processedGameEvent.count({
          where: { id: crownKey(profile.id) },
        }),
      ).toBe(1);
      const raiders = await Promise.all(accounts.map((p) => reserve(p.cookie)));
      for (const p of raiders) {
        p.room.send("raid", { action: "watch" });
        p.room.send("raid", { action: "queue", wizard: "fire" });
      }
      await expect
        .poll(
          () => raiders.every((p) => p.event?.queued && p.event.waiting === 10),
          { timeout: 8000 },
        )
        .toBe(true);
      expect(raiders.map((p) => p.event?.crowned)).toEqual([
        true,
        ...Array(9).fill(false),
      ]);
      await raiders[2]!.room.leave();
      await expect.poll(() => raiders[0]!.event?.waiting).toBe(9);
    } finally {
      await Promise.allSettled(
        rooms.filter((r) => r.connection.isOpen).map((r) => r.leave()),
      );
      await server.gracefullyShutdown(false);
      await api.close();
    }
  },
  120000,
);
