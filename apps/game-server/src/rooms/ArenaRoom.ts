import { DescentParties } from "./DescentParties.js";
import { BossEvents, crownKey } from "./BossEvents.js";
import type { GameProgression } from "../party/progression.js";
import { IslandQueue } from "./IslandQueue.js";
import { randomUUID } from "node:crypto";
import { matchMaker, Room, ServerError, type Client } from "@colyseus/core";
import { ArenaMatch } from "@obsidian/game-core";
import {
  arenaCommand,
  castSchema,
  movementSchema,
  type ArenaCommand,
  type ArenaLobby,
  type ArenaMember,
} from "@obsidian/shared/coop";
import { PartyError, generateTeamCode } from "../party/directory.js";
import { fixedClock } from "../party/fixedClock.js";

type Seat = {
  guestId: string;
  profile: {
    id: string;
    displayName: string;
    companion?: string;
    crowned?: boolean;
  };
};
interface User extends Seat {
  id: string;
  client: Client;
  team?: Team;
  move: number;
  cast: number;
}
interface Team {
  code: string;
  size: 2 | 4;
  queue: ArenaLobby["queue"];
  challenge: string;
  members: ArenaMember[];
  match?: ArenaMatch;
}

/** Private, single-process arena directory. No room broadcasts or shared client state. */
export class ArenaRoom extends Room {
  override maxClients = 256;
  override maxMessagesPerSecond = 60;
  private descent = new DescentParties();
  private islands = new IslandQueue();
  private pending = new Map<string, Seat>();
  private users = new Map<string, User>();
  private teams = new Map<string, Team>();
  private waiting = new Set<Team>();
  private battles = new Set<ArenaMatch>();
  static override async onAuth() {
    throw new ServerError(4215, "Use arena entry.");
  }
  private events?: BossEvents;
  private database?: GameProgression["db"];
  override async onCreate({ db }: { db?: GameProgression["db"] } = {}) {
    if (db) {
      this.database = db;
      this.events = new BossEvents(db);
    }
    this.onMessage("descent", (client, body: unknown) => {
      const u = this.users.get(client.sessionId);
      if (u && !u.team && !this.islands.has(u.id) && !this.events?.has(u.id))
        this.descent.handle(u, body);
    });
    this.onMessage("raid", (client, body: unknown) => {
      const u = this.users.get(client.sessionId);
      if (u && !u.team && !this.descent.has(u.id) && !this.islands.has(u.id))
        this.events?.handle(u, body);
    });
    this.autoDispose = false;
    await this.setPrivate(true);
    this.seatReservationTimeout = 8;
    this.onMessage("island", (client, body: unknown) => {
      const u = this.users.get(client.sessionId);
      if (u && !u.team && !this.descent.has(u.id) && !this.events?.has(u.id))
        this.islands.handle(u, body);
    });
    this.onMessage("team", (client, body: unknown) => {
      const u = this.users.get(client.sessionId),
        request = arenaCommand.safeParse(body);
      if (
        !u ||
        this.descent.has(u.id) ||
        this.events?.has(u.id) ||
        this.islands.has(u.id) ||
        !request.success
      )
        return;
      const message = this.command(u, request.data);
      if (message) client.send("notice", message);
    });
    this.onMessage("move", (client, body: unknown) => {
      const u = this.users.get(client.sessionId),
        request = movementSchema.safeParse(body);
      if (
        !u?.team?.match ||
        !request.success ||
        request.data.sequence <= u.move
      )
        return;
      const { sequence, horizontal, vertical } = request.data;
      u.move = sequence;
      u.team.match.move(u.id, horizontal, vertical);
    });
    this.onMessage("cast", (client, body: unknown) => {
      const u = this.users.get(client.sessionId),
        request = castSchema.safeParse(body);
      if (
        !u?.team?.match ||
        !request.success ||
        request.data.sequence <= u.cast
      )
        return;
      u.cast = request.data.sequence;
      u.team.match.cast(u.id, request.data);
    });
    const advance = fixedClock(50, () => {
      this.descent.step();
      this.islands.step();
      this.events?.step();
      for (const match of this.battles) {
        match.step(50);
        for (const u of this.users.values())
          if (u.team?.match === match) u.client.send("frame", match.frame);
        if (match.frame.phase === "over") this.battles.delete(match);
      }
    });
    this.setSimulationInterval(advance, 50);
  }
  hasProfile(id: string) {
    return [...this.pending.values(), ...this.users.values()].some(
      (s) => s.profile.id === id,
    );
  }
  async reserve(guestId: string, profile: Seat["profile"]) {
    if (this.hasProfile(profile.id))
      throw new PartyError(409, "This account is already in the arena.");
    const sessionId = randomUUID();
    this.pending.set(sessionId, { guestId, profile });
    if (this.database) {
      try {
        profile.crowned = !!(await this.database.processedGameEvent.findUnique({
          where: { id: crownKey(profile.id) },
          select: { id: true },
        }));
      } catch {
        this.pending.delete(sessionId);
        throw new PartyError(503, "Unable to load arena rewards.");
      }
    }
    this.clock.setTimeout(() => this.pending.delete(sessionId), 8000);
    try {
      return await matchMaker.reserveSeatFor(
        await matchMaker.getRoomById(this.roomId),
        {},
        { sessionId },
      );
    } catch {
      this.pending.delete(sessionId);
      throw new PartyError(409, "The arena is full.");
    }
  }
  permitsSocket(sessionId: string, guestId: string, token: string | null) {
    return token === null && this.pending.get(sessionId)?.guestId === guestId;
  }
  socketProfile(sessionId: string) {
    return this.pending.get(sessionId)?.profile.id;
  }
  override onJoin(client: Client) {
    const seat = this.pending.get(client.sessionId);
    this.pending.delete(client.sessionId);
    if (!seat) throw new ServerError(4216, "Arena reservation expired.");
    const { guestId, profile } = seat;
    this.users.set(client.sessionId, {
      guestId,
      profile,
      id: randomUUID(),
      client,
      move: 0,
      cast: 0,
    });
  }
  override onLeave(client: Client) {
    const u = this.users.get(client.sessionId);
    if (!u) return;
    this.descent.leave(u.id);
    this.events?.leave(u);
    this.islands.leave(u.id);
    this.users.delete(client.sessionId);
    this.leave(u);
  }
  override onDispose() {
    this.events?.dispose();
    this.islands.dispose();
  }
  private publish(team: Team) {
    const { code, size, queue, challenge, members } = team;
    for (const u of this.users.values())
      if (u.team === team)
        u.client.send("lobby", {
          me: u.id,
          code,
          size,
          queue,
          challenge,
          members,
        } satisfies ArenaLobby);
  }
  private reset(team: Team) {
    this.waiting.delete(team);
    team.challenge = "";
    team.queue = "open";
    delete team.match;
  }
  private leave(u: User) {
    const t = u.team;
    if (!t) return;
    delete u.team;
    t.members = t.members.filter((m) => m.id !== u.id);
    if (t.match) t.match.disconnect(u.id);
    else this.reset(t);
    if (!t.members.length) this.teams.delete(t.code);
    else this.publish(t);
  }
  private pair(a: Team, b: Team) {
    const match = new ArenaMatch(a.members, b.members);
    this.battles.add(match);
    for (const team of [a, b]) {
      this.reset(team);
      team.match = match;
      team.queue = "battle";
      this.publish(team);
    }
  }
  private command(u: User, cmd: ArenaCommand) {
    const t = u.team;
    if (cmd.action === "leave") {
      this.leave(u);
      u.client.send("lobby", null);
      return;
    }
    if (cmd.action === "create" || cmd.action === "join") {
      if (t) return "Leave your current team first.";
      const team: Team | undefined =
        cmd.action === "join"
          ? this.teams.get(cmd.code)
          : {
              code: this.newCode(),
              members: [],
              queue: "open",
              size: cmd.size,
              challenge: "",
            };
      if (!team || team.queue !== "open" || team.members.length >= team.size)
        return "Team unavailable. Check the invite code or team size.";
      if (team.members.some((m) => m.wizard === cmd.wizard))
        return "That wizard is taken. Choose another class.";
      team.members.push({
        name: u.profile.displayName,
        companion: u.profile.companion ?? "",
        id: u.id,
        wizard: cmd.wizard,
      });
      this.teams.set(team.code, team);
      u.team = team;
      this.publish(team);
      return;
    }
    if (!t) return "Join a team first.";
    if (t.match) {
      if (t.match.frame.phase === "over" && cmd.action === "return") {
        this.reset(t);
        this.publish(t);
      }
      return;
    }
    if (cmd.action === "wizard" && t.queue === "open") {
      if (t.members.some((m) => m.wizard === cmd.wizard))
        return "That wizard is already selected.";
      t.members.find((m) => m.id === u.id)!.wizard = cmd.wizard;
      this.publish(t);
      return;
    }
    if (t.members[0]?.id !== u.id)
      return "Only the captain can start matchmaking.";
    if (cmd.action === "cancel") {
      this.reset(t);
      this.publish(t);
      return;
    }
    if (t.queue !== "open") return "Cancel your current search first.";
    if (t.members.length !== t.size)
      return "Fill every team slot before searching.";
    if (cmd.action === "find") {
      const other = [...this.waiting].find((team) => team.size === t.size);
      if (other) {
        this.pair(other, t);
        return;
      }
      t.queue = "auto";
      this.waiting.add(t);
    } else if (cmd.action === "host") {
      t.queue = "private";
      t.challenge = this.newCode();
    } else if (cmd.action === "challenge") {
      const other = [...this.teams.values()].find(
        (team) =>
          team.queue === "private" &&
          team.challenge === cmd.code &&
          team.size === t.size,
      );
      if (!other) return "No challenge with that code and team size.";
      this.pair(other, t);
      return;
    }
    this.publish(t);
  }
  private newCode() {
    return generateTeamCode(
      (code) =>
        this.teams.has(code) ||
        [...this.teams.values()].some((t) => t.challenge === code),
    );
  }
}
