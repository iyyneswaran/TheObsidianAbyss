import { fixedClock } from "../party/fixedClock.js";
import { randomUUID } from "node:crypto";
import { matchMaker, Room, ServerError, type Client } from "@colyseus/core";
import { lockedEquipment } from "@obsidian/progression";
import {
  CombatRun,
  playerTerrain,
  speedFactor,
  type DungeonMap,
  type PlayerTransform,
} from "@obsidian/game-core";
import type { WizardClassId } from "@obsidian/game-assets";
import {
  castSchema,
  chatSchema,
  classSelectionSchema,
  CoopPlayer,
  CoopState,
  movementSchema,
  interactSchema,
  needsIncompleteConfirmation,
  PARTY_SIZE,
  PATCH_HZ,
  startSchema,
} from "@obsidian/shared/coop";
import { publishCombat } from "../party/combat.js";
import { RunProgression, type GameProgression } from "../party/progression.js";
import { PartyError, type PartyDirectory } from "../party/directory.js";
import {
  acceptInput,
  emptyInput,
  partySpawns,
  simulatePlayer,
  stepMs,
  type InputState,
} from "../party/simulation.js";

const seatTimeout = 8;
const dropWindowMs = 60_000;

export interface CoopRoomOptions {
  directory: PartyDirectory;
  dungeon?: "classic" | "expedition";
  expeditionMap?: DungeonMap;
  map: DungeonMap;
  spawns: PlayerTransform[];
  recoverySeconds: number;
  dropLimit: number;
  progression?: GameProgression;
}

interface Seat {
  guestId: string;
  playerId: string;
  wizard: WizardClassId;
  slot: number;
  profile?: { id: string; displayName: string; companion?: string };
}

interface Member extends Seat {
  client: Client;
  input: InputState;
  drops: number[];
  chatAfter?: number;
  disconnected?: { token: string; expires: number; retryAt: number };
}

export class CoopDungeonRoom extends Room<{ state: CoopState }> {
  override state = new CoopState();
  override maxClients = PARTY_SIZE;
  override maxMessagesPerSecond = 70;
  private options!: CoopRoomOptions;
  private pending = new Map<string, Seat>();
  private members = new Map<string, Member>();
  private chatSequence = 0;
  private run?: CombatRun;
  private progression?: RunProgression;
  private readonly stepCosts = new Float32Array(256);
  private readonly callbackLags = new Float32Array(256);
  private profileSamples = 0;
  timingSample() {
    const n = Math.min(this.profileSamples, this.stepCosts.length);
    const percentiles = (buffer: Float32Array) => {
      const data = buffer.slice(0, n).sort();
      return {
        median: data[Math.floor(n * 0.5)] ?? 0,
        p95: data[Math.floor(n * 0.95)] ?? 0,
      };
    };
    return {
      count: n,
      stepMs: percentiles(this.stepCosts),
      callbackLagMs: percentiles(this.callbackLags),
    };
  }

  static override async onAuth() {
    throw new ServerError(4215, "Use private team entry.");
  }

  override async onCreate(options: CoopRoomOptions) {
    this.options = options;
    if (options.dungeon === "expedition" && options.expeditionMap) {
      this.state.dungeon = "expedition";
      this.options = {
        ...options,
        map: options.expeditionMap,
        spawns: partySpawns(options.expeditionMap),
      };
    }
    this.state.code = options.directory.register(this);
    await this.setPrivate(true);
    this.seatReservationTimeout = seatTimeout;
    this.patchRate = 1000 / PATCH_HZ;
    const fixed = fixedClock(stepMs, () => this.simulate());
    let wall = performance.now(),
      ticks = 0,
      cost = 0,
      period = wall;
    this.setSimulationInterval(() => {
      const now = performance.now(),
        active = this.state.phase === "ACTIVE";
      const elapsed = now - wall;
      const count = fixed(elapsed);
      wall = now;
      if (active) {
        ticks += count;
        const duration = performance.now() - now;
        cost += duration;
        if (count) {
          const index = this.profileSamples++ % this.stepCosts.length;
          this.stepCosts[index] = duration / count;
          this.callbackLags[index] = Math.max(0, elapsed - stepMs);
        }
      }
      if (now - period >= 30000) {
        if (ticks && process.env.NODE_ENV === "production")
          console.info(
            JSON.stringify({
              event: "simulation.sample",
              room: this.roomId,
              ticks,
              meanStepMs: cost / ticks,
              intervalMs: now - period,
            }),
          );
        period = now;
        ticks = cost = 0;
      }
    }, stepMs);
    this.logEvent("room.created");

    this.onMessage("chat", (client, body: unknown) => {
      const member = this.owner(client);
      const message = chatSchema.safeParse(body);
      const player = member && this.state.players.get(member.playerId);
      if (
        !member ||
        !player ||
        !message.success ||
        this.state.phase !== "ACTIVE"
      )
        return;
      const now = performance.now();
      if (now < (member.chatAfter ?? 0)) {
        client.send(
          "chat_notice",
          "Wait a moment before sending another message.",
        );
        return;
      }
      member.chatAfter = now + 900;
      this.broadcast("chat", {
        id: ++this.chatSequence,
        name: player.name,
        slot: member.slot,
        text: message.data.text,
      });
    });
    this.onMessage("latency", (client, sent: unknown) => {
      if (
        this.owner(client) &&
        typeof sent === "number" &&
        Number.isFinite(sent)
      )
        client.send("latency", sent);
    });
    this.onMessage("move", (client, message: unknown) => {
      const member = this.owner(client);
      if (!member || this.state.phase !== "ACTIVE") return;
      if (this.run?.players.get(member.playerId)?.life === "DEAD") return;
      const input = movementSchema.safeParse(message);
      if (input.success)
        acceptInput(member.input, input.data, performance.now());
    });
    this.onMessage("wizard", (client, message: unknown) => {
      const member = this.owner(client);
      const selection = classSelectionSchema.safeParse(message);
      if (!member || this.state.phase !== "LOBBY" || !selection.success)
        return this.reject(client, "Class selection is unavailable.");
      const player = this.state.players.get(member.playerId)!;
      player.wizard = selection.data.wizard;
    });
    this.onMessage("start", (client, message: unknown) =>
      this.start(client, message),
    );
    this.onMessage("cast", (client, message: unknown) => {
      const member = this.owner(client);
      if (!member || this.state.phase !== "ACTIVE" || !this.run) return;
      const request = castSchema.safeParse(message);
      const error = request.success
        ? this.run.cast(member.playerId, request.data)
        : "Invalid cast.";
      if (error) client.send("cast_rejected", { message: error });
    });
    this.onMessage("interact", (client, message: unknown) => {
      const member = this.owner(client);
      if (
        !member ||
        this.state.phase !== "ACTIVE" ||
        !interactSchema.safeParse(message).success
      )
        return;
      if (
        !this.run?.interact(
          member.playerId,
          interactSchema.parse(message).revision,
        )
      )
        client.send("cast_rejected", {
          message: this.run?.expedition
            ? "Approach a marked mechanism or clear the remaining objectives."
            : "Clear the dungeon and approach the shadow gate.",
        });
    });
    this.onMessage("*", (client) =>
      this.reject(client, "Unsupported team command."),
    );
  }

  private logEvent(event: string) {
    if (process.env.NODE_ENV === "production")
      console.info(JSON.stringify({ event, room: this.roomId }));
  }
  hasGuest(guestId: string) {
    return [...this.members.values(), ...this.pending.values()].some(
      (member) => member.guestId === guestId,
    );
  }

  hasProfile(profileId: string) {
    return [...this.members.values(), ...this.pending.values()].some(
      (member) => member.profile?.id === profileId,
    );
  }

  async reserveGuest(
    guestId: string,
    wizard: WizardClassId,
    profile?: Seat["profile"],
  ) {
    if (this.state.phase !== "LOBBY")
      throw new PartyError(409, "The dungeon has already started.");
    if (this.hasGuest(guestId))
      throw new PartyError(409, "You already have a seat on this team.");
    const occupied = new Set(
      [...this.members.values(), ...this.pending.values()].map(
        ({ slot }) => slot,
      ),
    );
    const slot = Array.from({ length: PARTY_SIZE }, (_, i) => i).find(
      (i) => !occupied.has(i),
    );
    if (slot === undefined) throw new PartyError(409, "This team is full.");
    const sessionId = randomUUID();
    const seat = {
      guestId,
      playerId: randomUUID(),
      wizard,
      slot,
      ...(profile ? { profile } : {}),
    };
    this.pending.set(sessionId, seat);
    const expiration = this.clock.setTimeout(
      () => this.pending.delete(sessionId),
      seatTimeout * 1000,
    );
    try {
      const listing = await matchMaker.getRoomById(this.roomId);
      const reservation = await matchMaker.reserveSeatFor(
        listing,
        {},
        { sessionId },
      );
      return { ...reservation, playerId: seat.playerId, code: this.state.code };
    } catch {
      expiration.clear();
      this.pending.delete(sessionId);
      throw new PartyError(409, "A team seat is unavailable. Try again.");
    }
  }

  async reserveReconnect(guestId: string, profileId?: string) {
    const entry = [...this.members.values()].find(
      (member) => member.guestId === guestId,
    );
    if (!entry || entry.profile?.id !== profileId)
      throw new PartyError(403, "This guest does not own a seat on this team.");
    if (!entry.disconnected)
      throw new PartyError(409, "This seat is still connected.");
    const { token, expires, retryAt } = entry.disconnected;
    if (Date.now() >= expires)
      throw new PartyError(410, "The reconnect window ended.");
    if (Date.now() < retryAt)
      throw new PartyError(
        429,
        "Reconnect is cooling down. Try again shortly.",
      );
    try {
      const reservation = await matchMaker.reconnect(this.roomId, {
        reconnectionToken: token,
      });
      return {
        ...reservation,
        reconnectionToken: token,
        playerId: entry.playerId,
        code: this.state.code,
      };
    } catch {
      throw new PartyError(409, "The original seat is unavailable.");
    }
  }

  permitsSocket(sessionId: string, guestId: string, token: string | null) {
    if (token === null)
      return (
        this.state.phase === "LOBBY" &&
        this.pending.get(sessionId)?.guestId === guestId
      );
    const member = this.members.get(sessionId);
    const reservation = member?.disconnected;
    const now = Date.now();
    return (
      member?.guestId === guestId &&
      reservation?.token === token &&
      reservation.expires > now &&
      reservation.retryAt <= now
    );
  }

  socketProfile(sessionId: string) {
    return (this.pending.get(sessionId) ?? this.members.get(sessionId))?.profile
      ?.id;
  }

  override onJoin(client: Client) {
    const seat = this.pending.get(client.sessionId);
    this.pending.delete(client.sessionId);
    if (!seat || this.state.phase !== "LOBBY")
      throw new ServerError(4216, "The lobby has closed.");
    this.members.set(client.sessionId, {
      ...seat,
      client,
      input: emptyInput(),
      drops: [],
    });
    const player = new CoopPlayer();
    player.companion = seat.profile?.companion ?? "";
    player.name =
      seat.profile?.displayName ??
      `Guest ${seat.playerId.slice(0, 4).toUpperCase()}`;
    player.slot = seat.slot;
    player.wizard = seat.wizard;
    this.state.players.set(seat.playerId, player);
    if (!this.state.leaderId) this.state.leaderId = seat.playerId;
  }

  override onDrop(client: Client) {
    this.logEvent("seat.disconnected");
    const member = this.owner(client);
    if (!member) return;
    const now = Date.now();
    member.drops = member.drops.filter((time) => now - time < dropWindowMs);
    member.drops.push(now);
    const limited = member.drops.length > this.options.dropLimit;
    if (limited)
      console.warn("Co-op reconnect cooldown", {
        roomId: this.roomId,
        slot: member.slot,
      });
    member.disconnected = {
      token: client.reconnectionToken,
      expires: now + this.options.recoverySeconds * 1000,
      retryAt: limited
        ? now + Math.min(5000, this.options.recoverySeconds * 500)
        : now,
    };
    member.input.input = undefined;
    const player = this.state.players.get(member.playerId)!;
    player.acknowledged = member.input.lastSequence;
    player.moving = false;
    player.connection = "DISCONNECTED_PROTECTED";
    this.run?.setProtected(member.playerId, true);
    this.allowReconnection(client, this.options.recoverySeconds);
  }

  override onReconnect(client: Client) {
    this.logEvent("seat.reconnected");
    const member = this.members.get(client.sessionId);
    if (!member?.disconnected)
      throw new ServerError(4216, "The original seat is unavailable.");
    member.client = client;
    delete member.disconnected;
    this.state.players.get(member.playerId)!.connection = "CONNECTED";
    this.run?.setProtected(member.playerId, false);
    if (!this.state.leaderId && this.state.phase === "LOBBY")
      this.state.leaderId = member.playerId;
  }

  override onLeave(client: Client) {
    const member = this.members.get(client.sessionId);
    if (!member || member.client !== client) return;
    this.members.delete(client.sessionId);
    this.state.players.delete(member.playerId);
    this.run?.forfeit(member.playerId);
    this.finishRun();
    if (this.state.leaderId === member.playerId) {
      const next = [...this.members.values()]
        .filter((entry) => !entry.disconnected)
        .sort((a, b) => a.slot - b.slot)[0];
      this.state.leaderId = next?.playerId ?? "";
    }
    if (!this.members.size && this.state.phase !== "LOBBY") {
      this.logEvent("session.ended");
      this.state.phase = "ENDED";
    }
  }

  override onDispose() {
    this.logEvent("room.closed");
    this.finishRun();
    this.progression?.flush();
    this.logEvent("session.ended");
    this.state.phase = "ENDED";
    this.options.directory.rooms.delete(this.state.code);
  }

  private owner(client: Client) {
    const record = this.members.get(client.sessionId);
    return record?.client === client && !record.disconnected
      ? record
      : undefined;
  }

  private reject(client: Client, message: string) {
    client.send("party_error", { message });
  }

  private async start(client: Client, message: unknown) {
    const owner = this.owner(client);
    if (!owner || owner.playerId !== this.state.leaderId)
      return this.reject(client, "Only the team leader can start.");
    if (this.state.phase !== "LOBBY")
      return this.reject(client, "The dungeon has already started.");
    const request = startSchema.safeParse(message);
    const connected = [...this.members.values()].filter(
      (member) => !member.disconnected,
    ).length;
    if (
      !request.success ||
      (needsIncompleteConfirmation(connected) &&
        !request.data.confirmIncomplete)
    ) {
      return this.reject(client, "Confirm the incomplete team warning first.");
    }
    this.state.phase = "STARTING";
    const services = this.options.progression;
    const roster = [...this.members.values()].map((member) => ({
      member,
      player: this.state.players.get(member.playerId)!,
    }));
    const equipment = await Promise.all(
      roster.map(({ member, player }) =>
        services && member.profile
          ? lockedEquipment(services.db, member.profile.id, player.wizard)
          : undefined,
      ),
    ).catch(() => null);
    if (this.state.phase !== "STARTING") return;
    if (!equipment) {
      this.state.phase = "LOBBY";
      return this.reject(
        client,
        "The Vault is unavailable. Try starting again shortly.",
      );
    }
    const id = randomUUID();
    if (services)
      this.progression = new RunProgression(
        services,
        id,
        this.roomId,
        roster.map(({ member }) => [member.playerId, member.profile?.id]),
      );
    this.run = new CombatRun(id, this.options.map, (event) =>
      this.progression?.capture(event),
    );
    void this.lock().catch(() => this.disconnect());
    for (const [index, { member, player }] of roster.entries()) {
      Object.assign(player, this.options.spawns[member.slot]);
      this.run.addPlayer(
        member.playerId,
        player.name,
        player.wizard,
        player.slot,
        player,
        Boolean(member.disconnected),
        equipment[index],
      );
    }
    for (const { member } of roster)
      if (!this.members.has(member.client.sessionId))
        this.run.forfeit(member.playerId);
    publishCombat(this.state, this.run, () => {});
    this.clock.setTimeout(() => {
      if (this.state.phase === "STARTING") this.state.phase = "ACTIVE";
    }, 120);
  }

  private simulate() {
    const run = this.run;
    if (this.state.phase !== "ACTIVE" || !run) return;
    const now = performance.now();
    this.state.tick++;
    for (const member of this.members.values()) {
      const player = this.state.players.get(member.playerId)!;
      const combatant = run.players.get(member.playerId)!;
      if (member.disconnected || combatant.life !== "ALIVE" || run.ended)
        continue;
      const next = simulatePlayer(
        this.options.map,
        player,
        member.input,
        now,
        speedFactor(combatant),
      );
      Object.assign(player, next);
      player.hazardous = playerTerrain(this.options.map, next).hazardous;
      player.acknowledged = member.input.lastSequence;
    }
    run.step(stepMs);
    publishCombat(this.state, run, (event) => this.broadcast("combat", event));
    if (this.state.tick % 30 === 0) this.progression?.flush();
    this.finishRun();
  }

  private finishRun() {
    if (!this.run?.result || this.state.phase === "ENDED") return;
    this.logEvent("session.ended");
    this.state.phase = "ENDED";
    this.state.combat.result = JSON.stringify(this.run.result);
    const progression = this.progression;
    if (progression) {
      this.state.combat.settlement = "PENDING";
      progression.finish(this.run.result);
      let polling = false;
      const check = this.clock.setInterval(() => {
        if (polling) return;
        polling = true;
        void progression
          .hasSettled()
          .then((settled) => {
            if (settled) {
              this.state.combat.settlement = "SETTLED";
              check.clear();
            }
          })
          .catch(() => {})
          .finally(() => {
            polling = false;
          });
      }, 1500);
    }
    this.clock.setTimeout(() => void this.disconnect(), 120_000);
  }
}
