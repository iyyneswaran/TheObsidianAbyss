import { randomUUID } from "node:crypto";
import type { Client } from "@colyseus/core";
import {
  bossSchedule,
  type BossLobby,
  type IslandSeat,
} from "@obsidian/game-core";
import { bossCommand } from "@obsidian/shared/coop";
import type { GameProgression } from "../party/progression.js";
import { IslandMatch, prepareIsland } from "./islandMatch.js";

type Database = GameProgression["db"];
interface Guest {
  id: string;
  client: Client;
  profile: {
    id: string;
    displayName: string;
    companion?: string;
    crowned?: boolean;
  };
}
interface Battle {
  match: IslandMatch;
  seats: Guest[];
}
export const crownKey = (profile: string) => "eclipse-crown:" + profile;
export async function awardCrowns(db: Database, profiles: string[]) {
  const runId = randomUUID();
  await db.processedGameEvent.createMany({
    data: profiles.map((profileId) => ({
      id: crownKey(profileId),
      profileId,
      runId,
      kind: "ECLIPSE_CROWN",
    })),
    skipDuplicates: true,
  });
}
export class BossEvents {
  private watchers = new Map<string, Guest>();
  private queue = new Map<Guest, IslandSeat>();
  private active = new Map<string, Battle>();
  private battles = new Set<Battle>();
  private launch = 0;
  private ticks = 0;
  private ready = false;
  private opening = new Set<Guest>();
  constructor(
    private db: Database,
    private clock = Date.now,
  ) {}
  has(id: string) {
    return this.watchers.has(id);
  }
  private publish(g: Guest) {
    if (this.active.has(g.id)) return;
    const now = this.clock();
    g.client.send("bossLobby", {
      me: g.id,
      queued: this.queue.has(g),
      waiting: this.queue.size,
      ...bossSchedule(now),
      launchIn: this.launch ? Math.max(0, this.launch - now) : null,
      crowned: !!g.profile.crowned,
    } satisfies BossLobby);
  }
  private refresh() {
    if (this.queue.size < 10) this.launch = 0;
    for (const g of this.watchers.values()) this.publish(g);
  }
  leave(g: Guest) {
    this.watchers.delete(g.id);
    this.opening.delete(g);
    const removed = this.queue.delete(g);
    const b = this.active.get(g.id);
    if (b) {
      b.match.disconnect(g.id);
      b.seats = b.seats.filter((p) => p.id !== g.id);
      this.active.delete(g.id);
    }
    if (removed) this.refresh();
  }
  handle(g: Guest, raw: unknown) {
    const request = bossCommand.safeParse(raw);
    if (!request.success) return;
    const c = request.data;
    if (c.action === "watch") {
      this.watchers.set(g.id, g);
      this.publish(g);
      return;
    }
    if (!this.has(g.id)) return;
    const b = this.active.get(g.id);
    if (c.action === "leave") {
      this.leave(g);
      this.watchers.set(g.id, g);
      this.publish(g);
      return;
    }
    if (c.action === "input") {
      b?.match.input(g.id, c);
      return;
    }
    if (b) return;
    if (c.action === "cancel") {
      this.opening.delete(g);
      this.queue.delete(g);
      this.refresh();
      return;
    }
    if (c.action !== "queue" && c.action !== "practice") return;
    if (this.queue.has(g)) return;
    if (!this.ready) {
      if (this.opening.has(g)) return;
      this.opening.add(g);
      void prepareIsland()
        .then(() => {
          this.ready = true;
          if (this.opening.delete(g) && this.has(g.id)) this.handle(g, c);
        })
        .catch(() => g.client.send("notice", "Unable to open the shrine."))
        .finally(() => {
          this.opening.delete(g);
        });
      return;
    }
    const seat = {
      id: g.id,
      name: g.profile.displayName,
      wizard: c.wizard,
      companion: g.profile.companion ?? "",
      crowned: !!g.profile.crowned,
    };
    if (c.action === "practice") this.start([[g, seat]], true);
    else {
      this.queue.set(g, seat);
      this.refresh();
    }
  }
  private start(entries: [Guest, IslandSeat][], practice: boolean) {
    const match = new IslandMatch(
      entries.map(([, p]) => [p]),
      1,
      practice,
      undefined,
      true,
    );
    const battle = { match, seats: entries.map(([g]) => g) };
    this.battles.add(battle);
    for (const guest of battle.seats) {
      this.active.set(guest.id, battle);
      this.queue.delete(guest);
    }
  }
  private async finish(b: Battle) {
    const f = b.match.frame;
    const qualified = b.seats.filter(
      (g) => (f.boss!.damage[g.id] ?? 0) >= 1000,
    );
    let saved = false;
    if (!f.practice && f.winner === 0 && qualified.length) {
      for (let attempt = 0; attempt < 3 && !saved; attempt++) {
        try {
          await awardCrowns(
            this.db,
            qualified.map((p) => p.profile.id),
          );
          saved = true;
          for (const g of qualified) g.profile.crowned = true;
        } catch {
          if (attempt === 2) console.error("Eclipse crown settlement failed");
        }
      }
    }
    for (const g of b.seats) {
      if (this.active.get(g.id) !== b) continue;
      g.client.send("island", b.match.view(g.id));
      if (!f.practice && f.winner === 0)
        g.client.send(
          "notice",
          !qualified.includes(g)
            ? "1,000 damage required for the crown."
            : saved
              ? "Eclipsebreaker title and Astral Crown unlocked."
              : "Reward save failed.",
        );
    }
  }
  step() {
    this.ticks++;
    if (this.ticks % 20 === 0 && this.watchers.size) {
      const now = this.clock();
      if (this.queue.size >= 10 && !bossSchedule(now).opensIn && !this.launch)
        this.launch = now + 20000;
      if (this.launch && (this.launch <= now || this.queue.size >= 20)) {
        this.start([...this.queue].slice(0, 20), false);
        this.launch = 0;
      }
      this.refresh();
    }
    for (const b of this.battles) {
      const match = b.match;
      if (b.seats.length) match.step();
      if (!b.seats.length || match.frame.winner !== null) {
        this.battles.delete(b);
        match.dispose();
        if (b.seats.length) void this.finish(b);
      } else if (this.ticks % 2 === 0)
        for (const g of b.seats) g.client.send("island", match.view(g.id));
    }
  }
  dispose() {
    for (const b of this.battles) b.match.dispose();
    this.battles.clear();
  }
}
