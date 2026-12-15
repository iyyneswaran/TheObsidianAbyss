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
import type { DescentView } from "@obsidian/game-core";
import type { PartySeat } from "@obsidian/shared/coop";
import { isolatedTestDatabase } from "../../../tests/fixtures/progression.js";
import { createApi } from "../../api/src/app.js";
import { createGameServer } from "../src/server.js";

const database = isolatedTestDatabase();
it.skipIf(!database)(
  "joins four authenticated 3D dungeon players, rejects overflow and isolates authoritative state",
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
          await mkdtemp(join(tmpdir(), "descent-test-")),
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
          "step_" + randomUUID().slice(0, 8),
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

        const peer = { room, view: null as DescentView | null, notice: "" };
        room.onMessage("descent", (v: DescentView) => (peer.view = v));
        room.onMessage("notice", (s: string) => (peer.notice = s));
        room.send("descent", { action: "start", wizard: "fire" });
        await expect.poll(() => peer.view?.slot).toBe(0);
        return peer;
      }
      const leader = await connect(),
        code = leader.view!.code;
      const join = { action: "join", code, wizard: "ice" };
      for (let i = 1; i < 4; i++) {
        const peer = await connect();
        peer.room.send("descent", join);
        await expect.poll(() => peer.view?.slot).toBe(i);
      }
      const extra = await connect();
      extra.room.send("descent", join);
      await expect.poll(() => extra.notice).toContain("unavailable");
      expect(extra.view!.code).not.toBe(code);
      expect(leader.view!.world.party.every((p) => !p.bot)).toBe(true);
      const move = {
        forward: 1,
        side: 0,
        skill: 2,
        run: false,
        jump: false,
        yaw: 0,
        pitch: 0,
      };
      rooms[2]!.send("descent", {
        action: "input",
        input: { ...move, z: -52 },
      });
      rooms[2]!.send("descent", { action: "input", input: move });
      await expect.poll(() => leader.view!.world.party[2]!.z).toBeLessThan(-19);
      expect(leader.view!.world.party[2]!.z).toBeGreaterThan(-24);
      expect(extra.view!.world.engaged).toBe(false);
      await rooms[2]!.leave();
      await expect.poll(() => leader.view!.world.party[2]!.bot).toBe(true);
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
