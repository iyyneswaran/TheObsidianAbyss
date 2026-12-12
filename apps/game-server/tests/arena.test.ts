import { mkdtemp } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomBytes, randomUUID } from "node:crypto";
import { Client, type Room } from "@colyseus/sdk";
import { expect, it } from "vitest";
import { createDatabase, ProgressionOutbox } from "@obsidian/progression";
import {
  arenaCommand,
  type ArenaLobby,
  type PartySeat,
} from "@obsidian/shared/coop";
import { isolatedTestDatabase } from "../../../tests/fixtures/progression.js";
import { createApi } from "../../api/src/app.js";
import { createGameServer } from "../src/server.js";

it("accepts only arena sizes, valid codes and default class choices", () => {
  for (const cmd of [
    { action: "create", size: 3, wizard: "fire" },
    { action: "join", code: "BAD", wizard: "ice" },
    { action: "wizard", wizard: "earth", ultimate: "custom" },
    { action: "find", score: 3 },
  ]) {
    expect(arenaCommand.safeParse(cmd).success).toBe(false);
  }
});
const database = isolatedTestDatabase();
it.skipIf(!database)(
  "binds arena seats to accounts, separates queues by size and cancels searches on disconnect",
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
          await mkdtemp(join(tmpdir(), "shrine-test-")),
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
      // Keep registration below the API's concurrent hashing limit.
      async function connect() {
        const account = await api.inject({
          method: "POST",
          url: "/auth/register",
          headers: { origin },
          payload: {
            username: "pvp_" + randomUUID().slice(0, 8),
            password: randomUUID(),
          },
        });
        expect(account.statusCode).toBe(201);
        const guest = await api.inject({
          method: "POST",
          url: "/session/guest",
          headers: { origin },
        });
        const cookie = [account, guest]
          .map((r) => String(r.headers["set-cookie"]).split(";")[0])
          .join("; ");
        const response = await seat(cookie);
        expect(response.status).toBe(200);
        const reservation = (await response.json()) as PartySeat;
        const room = await new Client("ws://" + host, {
          headers: { cookie, origin },
        }).consumeSeatReservation(reservation);
        rooms.push(room);
        const peer = {
          room,
          cookie,
          lobby: null as ArenaLobby | null,
          error: "",
          frames: 0,
        };
        room.onMessage(
          "lobby",
          (data: ArenaLobby | null) => (peer.lobby = data),
        );
        room.onMessage("notice", (s: string) => (peer.error = s));
        room.onMessage("frame", () => peer.frames++);
        return peer;
      }
      const peers = await Promise.all([connect(), connect(), connect()]);
      peers.push(...(await Promise.all([connect(), connect(), connect()])));
      const a = peers[0]!,
        b = peers[2]!;
      expect((await seat(a.cookie)).status).toBe(409);
      for (const start of [0, 2]) {
        const host = peers[start]!,
          size = start ? 4 : 2;
        host.room.send("team", { action: "create", size, wizard: "fire" });
        await expect.poll(() => host.lobby?.members.length).toBe(1);
        host.room.send("team", { action: "find" });
        await expect.poll(() => host.error).toContain("Fill");
        for (let i = 1; i < size; i++)
          peers[start + i]!.room.send("team", {
            action: "join",
            code: host.lobby!.code,
            wizard: ["", "ice", "earth", "wind"][i],
          });
        await expect.poll(() => host.lobby?.members.length).toBe(size);
      }
      peers[1]!.room.send("team", { action: "find" });
      await expect.poll(() => peers[1]!.error).toContain("captain");
      a.room.send("team", { action: "host" });
      await expect.poll(() => a.lobby?.queue).toBe("private");
      b.room.send("team", { action: "challenge", code: a.lobby!.challenge });
      await expect.poll(() => b.error).toContain("size");
      a.room.send("team", { action: "cancel" });
      for (const p of [a, b]) {
        p.room.send("team", { action: "find" });
        await expect.poll(() => p.lobby?.queue).toBe("auto");
      }
      await a.room.leave();
      await expect.poll(() => peers[1]!.lobby?.queue).toBe("open");
      expect(peers[1]!.lobby?.members[0]?.id).toBe(peers[1]!.lobby?.me);
      expect(b.lobby?.queue).toBe("auto");
      expect(peers.every((p) => p.frames === 0)).toBe(true);
    } finally {
      await Promise.allSettled(
        rooms.filter((r) => r.connection.isOpen).map((r) => r.leave()),
      );
      await server.gracefullyShutdown(false);
      await api.close();
    }
  },
  30000,
);
