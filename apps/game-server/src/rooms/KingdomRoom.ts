import { randomUUID, randomInt } from "node:crypto";
import { matchMaker, Room, ServerError, type Client } from "@colyseus/core";
import {
  bonus,
  type Companion,
  distanceBetween,
  inReach,
  locations,
  pathTo,
  places,
  spawnVillage,
  walk,
  worldTime,
  type Bag,
  type Villager,
  type Offer,
  type Place,
  type WorldPoint,
  type CombatClass,
} from "@obsidian/game-core";
import {
  visitKingdom,
  exchangeGoods,
  ProgressionError,
  type VillageAction,
} from "@obsidian/progression";
import {
  movementSchema,
  kingdomCommand,
  chatSchema,
  type KingdomCommand,
} from "@obsidian/shared/coop";
import { PartyError } from "../party/directory.js";
import type { GameProgression } from "../party/progression.js";
import { fixedClock } from "../party/fixedClock.js";

type Seat = {
  guestId: string;
  profile: { id: string; displayName: string; companion?: string };
  wizard: CombatClass;
  playerId: string;
};
type User = {
  client: Client;
  profile: string;
  body: Villager;
  pet: Companion | null;
  items: Bag;
  input: WorldPoint;
  last: number;
  seq: number;
  path: WorldPoint[];
  busy: boolean;
  nextWalk: number;
  nextChat: number;
  bite: number;
  offer?: Offer;
};
const stations: Partial<Record<VillageAction, Place>> = {
  buyMint: "herbalist",
  buyShard: "trader",
  sellFish: "trader",
  sellTonic: "herbalist",
  sellCharm: "trader",
  brew: "herbalist",
  forge: "forge",
};
const visitorRange = (a: User, b: User) =>
  a.body.zone === b.body.zone && distanceBetween(a.body, b.body) <= 130;
const idle = () => ({ x: 0, y: 0 });
export class KingdomRoom extends Room {
  override maxClients = 32;
  override maxMessagesPerSecond = 50;
  private pending = new Map<string, Seat>();
  private users = new Map<string, User>();
  private db!: GameProgression["db"];
  static override async onAuth() {
    throw new ServerError(4215, "Use the kingdom gate.");
  }
  override async onCreate({ db }: Pick<GameProgression, "db">) {
    this.db = db;
    this.autoDispose = false;
    this.seatReservationTimeout = 8;
    await this.setPrivate(true);
    this.onMessage("sync", (client) => {
      const u = this.users.get(client.sessionId);
      if (u) client.send("items", u.items);
    });
    this.onMessage("move", (client, body: unknown) => {
      const u = this.users.get(client.sessionId),
        request = movementSchema.safeParse(body);
      if (!u || !request.success || request.data.sequence <= u.seq) return;
      u.seq = request.data.sequence;
      u.last = Date.now();
      u.input = { x: request.data.horizontal, y: request.data.vertical };
      u.path = [];
    });
    this.onMessage("chat", (client, body: unknown) => {
      const u = this.users.get(client.sessionId),
        r = chatSchema.safeParse(body);
      if (!u || !r.success || Date.now() < u.nextChat) return;
      u.nextChat = Date.now() + 800;
      for (const other of this.users.values())
        if (u.body.zone === other.body.zone)
          other.client.send("chat", { name: u.body.name, text: r.data.text });
    });
    this.onMessage("act", (client, body: unknown) => {
      const u = this.users.get(client.sessionId),
        r = kingdomCommand.safeParse(body);
      if (!u || !r.success || u.busy) return;
      void this.act(u, r.data)
        .catch((e: unknown) =>
          client.send(
            "notice",
            e instanceof ProgressionError
              ? e.message
              : "Unable to complete the action.",
          ),
        )
        .finally(() => {
          u.busy = false;
        });
    });
    const step = fixedClock(50, () => this.tick(Date.now()));
    this.setSimulationInterval(step, 50);
  }
  hasProfile(id: string) {
    return (
      [...this.pending.values()].some((s) => s.profile.id === id) ||
      [...this.users.values()].some((u) => u.profile === id)
    );
  }
  async reserve(
    guestId: string,
    profile: Seat["profile"],
    wizard: CombatClass,
  ) {
    if (this.hasProfile(profile.id))
      throw new PartyError(409, "You are already visiting the kingdom.");
    const sessionId = randomUUID(),
      playerId = randomUUID();
    this.pending.set(sessionId, { guestId, profile, wizard, playerId });
    this.clock.setTimeout(() => this.pending.delete(sessionId), 8000);
    try {
      return {
        ...(await matchMaker.reserveSeatFor(
          await matchMaker.getRoomById(this.roomId),
          {},
          { sessionId },
        )),
        playerId,
      };
    } catch {
      this.pending.delete(sessionId);
      throw new PartyError(409, "The village is full.");
    }
  }
  permitsSocket(sessionId: string, guestId: string, token: string | null) {
    return token === null && this.pending.get(sessionId)?.guestId === guestId;
  }
  socketProfile(sessionId: string) {
    return this.pending.get(sessionId)?.profile.id;
  }
  override async onJoin(client: Client) {
    const seat = this.pending.get(client.sessionId);
    if (!seat) throw new ServerError(4216, "Village reservation expired.");
    const items = await visitKingdom(this.db, seat.profile.id);
    if (!this.pending.delete(client.sessionId))
      throw new ServerError(4216, "Village reservation expired.");
    const body: Villager = {
      ...spawnVillage,
      id: seat.playerId,
      name: seat.profile.displayName,
      companion: seat.profile.companion ?? "",
      wizard: seat.wizard,
      zone: "village",
      facing: "down",
      moving: false,
      charm: !!items.charm,
      fishing: false,
    };
    body.x += [0, 100, -100, 60, -60][this.users.size % 5] ?? 0;
    body.y += [0, -30, -30, 42, 42][this.users.size % 5] ?? 0;
    this.users.set(client.sessionId, {
      body,
      pet: seat.profile.companion ? JSON.parse(seat.profile.companion) : null,
      client,
      items,
      profile: seat.profile.id,
      input: idle(),
      path: [],
      last: 0,
      seq: 0,
      busy: false,
      nextWalk: 0,
      nextChat: 0,
      bite: 0,
    });
  }
  override onLeave(client: Client) {
    const u = this.users.get(client.sessionId);
    if (u?.offer) this.clearOffer(u.offer, "Trade closed.");
    this.users.delete(client.sessionId);
  }
  private clearOffer(offer: Offer, message: string) {
    for (const u of this.users.values())
      if (u.offer === offer) {
        delete u.offer;
        u.client.send("offer", null);
        if (message) u.client.send("notice", message);
      }
  }
  private tick(time: number) {
    if (!this.users.size) return;
    for (const u of this.users.values()) {
      const p = u.body,
        target = u.path[0];
      const d = target
        ? { x: target.x - p.x, y: target.y - p.y }
        : time - u.last < 300
          ? u.input
          : idle();
      const speed =
        (u.items.swiftUntil > time ? 13 : 9) + bonus(u.pet, "wolf") / 20;
      walk(p, d, target ? Math.min(speed, Math.hypot(d.x, d.y)) : speed);
      if (target) {
        if (distanceBetween(p, target) < 0.1) u.path.shift();
        else if (!p.moving) u.path = [];
      }
      if (u.bite && (!inReach(p, "angler") || time > u.bite + 3500)) {
        u.bite = 0;
        p.fishing = false;
        u.client.send("bite", 0);
        u.client.send("notice", "The fish slipped away.");
      }
      if (u.offer && u.offer.expires < time)
        this.clearOffer(u.offer, "Trade expired.");
    }
    const players = [...this.users.values()].map((u) => u.body);
    for (const u of this.users.values())
      u.client.send("world", {
        time,
        players: players.filter((p) => p.zone === u.body.zone),
      });
  }
  private update(u: User, items: Bag) {
    u.items = items;
    u.body.charm = !!items.charm;
    u.client.send("items", items);
  }
  private async act(u: User, cmd: KingdomCommand) {
    const p = u.body,
      now = Date.now(),
      tell = (msg: string) => u.client.send("notice", msg);
    if (cmd.action === "walk") {
      if (now < u.nextWalk) return;
      u.nextWalk = now + 120;
      u.input = idle();
      u.path = pathTo(p.zone, p, cmd);
      if (!u.path.length) tell("Choose a spot on the path.");
      return;
    }
    if (cmd.action === "offer") {
      const other = [...this.users.values()].find(
        (v) => v.body.id === cmd.target,
      );
      if (!other || other === u || !visitorRange(u, other))
        return tell("Stand closer to the other wizard.");
      if (other.busy || other.offer || u.offer)
        return tell("A trade is already pending.");
      if (!u.items[cmd.give] || cmd.give === cmd.want)
        return tell("Choose an item you own and a different request.");
      const offer = {
        id: randomUUID(),
        give: cmd.give,
        want: cmd.want,
        from: p.id,
        to: other.body.id,
        expires: now + 30000,
      };
      for (const v of [u, other]) {
        v.offer = offer;
        v.client.send("offer", offer);
      }
      return;
    }
    if (cmd.action === "cancel" || cmd.action === "accept") {
      const offer = u.offer;
      if (!offer || offer.id !== cmd.id) return;
      if (cmd.action === "cancel")
        return this.clearOffer(offer, "Trade cancelled.");
      if (offer.to !== p.id) return;
      const from = [...this.users.values()].find(
        (v) => v.body.id === offer.from,
      );
      if (!from || from.busy || offer.expires <= now || !visitorRange(u, from))
        return this.clearOffer(offer, "Trade unavailable.");
      this.clearOffer(offer, "");
      u.busy = from.busy = true;
      try {
        const result = await exchangeGoods(
          this.db,
          from.profile,
          u.profile,
          offer.give,
          offer.want,
        );
        this.update(from, result.sender);
        this.update(u, result.recipient);
        from.client.send("notice", "Trade complete.");
        tell("Trade complete.");
      } catch (e) {
        from.client.send("notice", "Trade failed.");
        throw e;
      } finally {
        from.busy = false;
      }
      return;
    }
    if (cmd.action === "enter") {
      const cave =
        p.zone === "village"
          ? locations("village").find(
              (k) => (k === "grotto" || k === "vault") && inReach(p, k),
            )
          : p.zone;
      if (cave !== "grotto" && cave !== "vault")
        return tell("Find a cave entrance.");
      if (p.zone !== "village" && !inReach(p, "exit"))
        return tell("Walk to the south exit.");
      if (u.offer) this.clearOffer(u.offer, "Trade closed.");
      if (p.zone === "village")
        Object.assign(p, { zone: cave, x: 416, y: 365, facing: "up" });
      else
        Object.assign(p, {
          zone: "village",
          x: places[cave].x,
          y: places[cave].y,
          facing: "down",
        });
      u.input = idle();
      u.path = [];
      return;
    }
    if (cmd.action === "travel" || cmd.action === "store") {
      const destination =
        cmd.action === "store"
          ? inReach(p, "trader")
            ? "/store"
            : null
          : inReach(p, "gate")
            ? "/party"
            : inReach(p, "arena")
              ? "/arena"
              : null;
      if (destination) u.client.send("travel", destination);
      return;
    }
    let action: VillageAction;
    if (cmd.action === "fish" || cmd.action === "reel") {
      if (!inReach(p, "angler")) return tell("Stand on the fishing pier.");
      if (cmd.action === "fish") {
        if (u.bite) return;
        u.bite = now + randomInt(1700, 3600);
        p.fishing = true;
        u.client.send("bite", u.bite);
        return;
      }
      const bite = u.bite;
      u.bite = 0;
      p.fishing = false;
      u.client.send("bite", 0);
      if (!bite || now < bite || now > bite + 3500)
        return tell("Missed the bite. Cast again.");
      action = worldTime(now).weather === "Rain" ? "doubleCatch" : "catch";
    } else if (cmd.action === "loot") {
      if (p.zone === "village" || !inReach(p, "chest"))
        return tell("Move closer to the chest.");
      action = p.zone;
    } else {
      action = cmd.action;
      const station = stations[action];
      if (station && !inReach(p, station))
        return tell("Move closer to the merchant.");
    }
    u.busy = true;
    const updated = await visitKingdom(this.db, u.profile, action, now, u.pet);
    const marks = updated.marks - u.items.marks,
      fish = updated.fish - u.items.fish;
    this.update(u, updated);
    tell(
      (
        {
          catch: "Caught " + fish + " moonfin!",
          doubleCatch: "Rain catch · " + fish + " moonfin!",
          grotto: "Two crystals and " + marks + " marks found!",
          vault: "One crystal and " + marks + " marks found!",
          drink:
            "Swift feet for " + (60 + bonus(u.pet, "phoenix")) + " seconds.",
          brew: "Swift tonic brewed.",
          forge: "Star pendant forged. Its light follows you.",
        } as Partial<Record<VillageAction, string>>
      )[action] ?? "Satchel updated.",
    );
  }
}
