import { createEndpoint, createRouter, matchMaker } from "@colyseus/core";
import { resolveProfile } from "@obsidian/progression";
import {
  ARENA_ROOM,
  KINGDOM_ROOM,
  COOP_ROOM,
  partyRequestSchema,
} from "@obsidian/shared/coop";
import type { ArenaRoom } from "../rooms/ArenaRoom.js";
import type { KingdomRoom } from "../rooms/KingdomRoom.js";
import {
  createRequestLimit,
  isAllowedWebOrigin,
  type createGuestSessions,
} from "@obsidian/shared/guest";
import type { CoopDungeonRoom } from "../rooms/CoopDungeonRoom.js";
import { PartyError, type PartyDirectory } from "./directory.js";
import type { GameProgression } from "./progression.js";

type Guests = ReturnType<typeof createGuestSessions>;
const maxRooms = 64;
const maxBody = 1024;

async function readPartyBody(request: Request): Promise<unknown> {
  if (Number(request.headers.get("content-length")) > maxBody)
    throw new PartyError(413, "Team request is too large.");
  const reader = request.body?.getReader();
  if (!reader) return undefined;
  const data = new Uint8Array(maxBody);
  let length = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (length + value.length > maxBody) {
        void reader.cancel().catch(() => {});
        throw new PartyError(413, "Team request is too large.");
      }
      data.set(value, length);
      length += value.length;
    }
    return JSON.parse(
      new TextDecoder().decode(data.subarray(0, length)),
    ) as unknown;
  } catch (error) {
    if (error instanceof PartyError) throw error;
    throw new PartyError(400, "Invalid team request.");
  } finally {
    reader.releaseLock();
  }
}

export function partyRouter(
  directory: PartyDirectory,
  guests: Guests,
  webOrigin: string,
  progression?: GameProgression,
) {
  const allowGuest = createRequestLimit(16, 60_000, 4096);
  const allowTotal = createRequestLimit(360, 60_000, 1);
  let arena: Promise<ArenaRoom> | undefined;
  let kingdom: Promise<KingdomRoom> | undefined;

  return createRouter({
    health: createEndpoint("/health", { method: "GET" }, async () =>
      Response.json({ status: "up" }),
    ),
    ready: createEndpoint("/ready", { method: "GET" }, async () => {
      try {
        if (!progression) throw Error();
        await progression.db.$queryRaw`SELECT 1`;
        return Response.json({ status: "ready" });
      } catch {
        return Response.json({ status: "unavailable" }, { status: 503 });
      }
    }),
    partyConnect: createEndpoint(
      "/party/connect",
      { method: "POST", requireRequest: true, disableBody: true },
      async (ctx) => {
        const json = (body: unknown, status = 200) =>
          Response.json(body, {
            status,
            headers: { "Cache-Control": "no-store" },
          });
        const headers = ctx.request.headers;
        if (!isAllowedWebOrigin(headers.get("origin"), webOrigin))
          return json({ error: "This origin cannot enter teams." }, 403);
        const guest = guests.verify(headers.get("cookie"));
        if (!guest)
          return json({ error: "Start a valid guest session first." }, 401);
        if (!allowGuest(guest.guestId) || !allowTotal("party"))
          return json(
            { error: "Too many team requests. Try again shortly." },
            429,
          );
        const { guestId } = guest;
        if (directory.connecting.has(guestId))
          return json(
            { error: "A team connection is already in progress." },
            409,
          );
        directory.connecting.add(guestId);
        let profileLock: string | undefined;
        try {
          const request = partyRequestSchema.safeParse(
            await readPartyBody(ctx.request),
          );
          if (!request.success)
            throw new PartyError(400, "Invalid team code or wizard selection.");
          const data = request.data;
          const cookie = headers.get("cookie");
          if (!progression)
            throw new PartyError(503, "Account services are unavailable.");
          const profile = await resolveProfile(progression.db, cookie);
          if (!profile) throw new PartyError(401, "Sign in to enter a team.");
          if (data.action === "reconnect") {
            const room = directory.rooms.get(data.code);
            if (!room)
              throw new PartyError(
                404,
                "Team not found or the recovery window ended.",
              );
            return json(await room.reserveReconnect(guestId, profile?.id));
          }
          const existing = [...directory.rooms.values()].some((room) =>
            room.hasGuest(guestId),
          );
          if (existing)
            throw new PartyError(
              409,
              "You already have a team seat. Reconnect using its code.",
            );
          if (profile) {
            const key = "profile:" + profile.id;
            if (
              directory.connecting.has(key) ||
              [...directory.rooms.values()].some((room) =>
                room.hasProfile(profile.id),
              )
            )
              throw new PartyError(
                409,
                "This profile already has a team seat.",
              );
            directory.connecting.add(key);
            profileLock = key;
          }
          if (kingdom && (await kingdom).hasProfile(profile.id))
            throw new PartyError(
              409,
              "This account is visiting Arcane Kingdom.",
            );
          if (data.action === "arena") {
            arena ??= matchMaker
              .createRoom(ARENA_ROOM, {})
              .then(
                (listing) =>
                  matchMaker.getLocalRoomById(listing.roomId) as ArenaRoom,
              )
              .catch((error: unknown) => {
                arena = undefined;
                throw error;
              });
            return json(
              await (
                await arena
              ).reserve(guestId, {
                id: profile.id,
                displayName: profile.displayName,
              }),
            );
          }
          if (arena && (await arena).hasProfile(profile.id))
            throw new PartyError(
              409,
              "Leave the arena before entering a dungeon team.",
            );
          if (data.action === "kingdom") {
            kingdom ??= matchMaker
              .createRoom(KINGDOM_ROOM, {})
              .then(
                (listing) =>
                  matchMaker.getLocalRoomById(listing.roomId) as KingdomRoom,
              )
              .catch((error: unknown) => {
                kingdom = undefined;
                throw error;
              });
            const room = await kingdom;
            return json(
              await room.reserve(
                guestId,
                { id: profile.id, displayName: profile.displayName },
                data.wizard,
              ),
            );
          }
          if (data.action === "create") {
            if (directory.rooms.size + directory.creating >= maxRooms)
              throw new PartyError(503, "The team server is at capacity.");
            directory.creating++;
            try {
              const listing = await matchMaker.createRoom(COOP_ROOM, {
                dungeon: data.dungeon ?? "classic",
              });
              const room = matchMaker.getLocalRoomById(
                listing.roomId,
              ) as CoopDungeonRoom;
              return json(
                await room.reserveGuest(
                  guestId,
                  data.wizard,
                  profile ?? undefined,
                ),
              );
            } finally {
              directory.creating--;
            }
          }
          const room = directory.rooms.get(data.code);
          if (!room) throw new PartyError(404, "Team not found.");
          return json(
            await room.reserveGuest(guestId, data.wizard, profile ?? undefined),
          );
        } catch (error) {
          if (error instanceof PartyError)
            return json({ error: error.message }, error.status);
          console.error(
            "Private team request failed",
            error instanceof Error ? error.name : "unknown",
          );
          return json({ error: "The team is unavailable. Try again." }, 503);
        } finally {
          directory.connecting.delete(guestId);
          if (profileLock) directory.connecting.delete(profileLock);
        }
      },
    ),
  });
}
