import type { Client } from "@colyseus/core";
import type { Fleet, IslandSeat } from "@obsidian/game-core";
import { islandCommand } from "@obsidian/shared/coop";
import { generateTeamCode } from "../party/directory.js";
import { IslandMatch, prepareIsland } from "./islandMatch.js";
interface Player extends IslandSeat {
  client: Client;
}
interface Party {
  code: string;
  members: Player[];
  size: 1 | 2 | 4;
  queued: boolean;
  match?: IslandMatch;
}
interface Guest {
  id: string;
  client: Client;
  profile: { displayName: string; companion?: string; crowned?: boolean };
}
export class IslandQueue {
  private parties = new Map<string, Party>();
  private players = new Map<string, Party>();
  private matches = new Set<IslandMatch>();
  private deadlines = new Map<number, number>();
  private elapsed = 0;
  private ready = false;
  private preparing = false;
  has(id: string) {
    return this.players.has(id);
  }
  private notify(t: Party) {
    const waiting = this.waiting(t.size).length * t.size;
    const countdown = Math.max(
      0,
      (this.deadlines.get(t.size) ?? 0) - this.elapsed,
    );
    for (const p of t.members)
      p.client.send("fleet", {
        code: t.code,
        me: p.id,
        members: t.members.map((m) => ({
          name: m.name,
          id: m.id,
          wizard: m.wizard,
        })),
        size: t.size,
        queued: t.queued,
        waiting,
        countdown,
      } satisfies Fleet);
  }
  private waiting(size: number) {
    return [...this.parties.values()].filter(
      (t) => t.size === size && t.queued,
    );
  }
  private refresh(size: 1 | 2 | 4) {
    const teams = this.waiting(size);
    if (teams.length * size < 16) this.deadlines.delete(size);
    else if (!this.deadlines.has(size))
      this.deadlines.set(size, this.elapsed + 12000);
    for (const team of teams) this.notify(team);
  }
  leave(id: string) {
    const t = this.players.get(id);
    if (!t) return;
    this.players.delete(id);
    t.members = t.members.filter((m) => m.id !== id);
    t.match?.disconnect(id);
    t.queued = false;
    if (!t.members.length) this.parties.delete(t.code);
    else if (!t.match) this.notify(t);
    this.refresh(t.size);
  }
  private start(teams: Party[], practice: boolean) {
    const match = new IslandMatch(
      teams.map((t) =>
        t.members.map((m) => ({
          name: m.name,
          wizard: m.wizard,
          id: m.id,
          crowned: !!m.crowned,
          companion: m.companion ?? "",
        })),
      ),
      teams[0]!.size,
      practice,
    );
    this.matches.add(match);
    for (const t of teams) {
      t.match = match;
      t.queued = false;
      this.notify(t);
    }
    this.refresh(teams[0]!.size);
  }
  handle(u: Guest, raw: unknown) {
    const data = islandCommand.safeParse(raw);
    if (!data.success) return;
    const c = data.data,
      t = this.players.get(u.id),
      say = (msg: string) => u.client.send("notice", msg);
    if (c.action === "input") {
      t?.match?.input(u.id, c);
      return;
    }
    if (c.action === "leave") {
      this.leave(u.id);
      u.client.send("fleet", null);
      return;
    }
    if (c.action === "create" || c.action === "join") {
      if (t) return say("Leave the current party first.");
      const team: Party | undefined =
        c.action === "join"
          ? this.parties.get(c.code)
          : {
              code: generateTeamCode((s) => this.parties.has(s)),
              size: c.size,
              members: [],
              queued: false,
            };
      if (
        !team ||
        team.match ||
        team.queued ||
        team.members.length >= team.size
      )
        return say("Party unavailable. Check the invite code.");
      team.members.push({
        id: u.id,
        client: u.client,
        wizard: c.wizard,
        name: u.profile.displayName,
        crowned: !!u.profile.crowned,
        companion: u.profile.companion ?? "",
      });
      this.parties.set(team.code, team);
      this.players.set(u.id, team);
      this.notify(team);
      if (!this.ready && !this.preparing) {
        this.preparing = true;
        void prepareIsland()
          .then(() => {
            this.ready = true;
          })
          .catch(() => {
            this.preparing = false;
            say("Island physics unavailable.");
          });
      }
      return;
    }
    if (!t) return;
    if (t.match) {
      if (c.action === "return" && t.match.frame.winner !== null) {
        delete t.match;
        this.notify(t);
      }
      return;
    }
    if (t.members[0]?.id !== u.id)
      return say("Only the captain can start a match.");
    if (c.action === "cancel") {
      t.queued = false;
      this.refresh(t.size);
      this.notify(t);
      return;
    }
    if (!this.ready) {
      if (!this.preparing) return say("Island physics unavailable.");
      void prepareIsland()
        .then(() => {
          if (this.players.get(u.id) === t && this.ready) this.handle(u, c);
        })
        .catch(() => say("Island physics unavailable."));
      return;
    }
    if (t.queued) return;
    if (c.action === "practice") {
      this.start([t], true);
      return;
    }
    if (c.action === "search") {
      if (t.members.length !== t.size)
        return say("Fill your party before searching.");
      t.queued = true;
      this.refresh(t.size);
    }
  }
  step() {
    this.elapsed += 50;
    if (this.elapsed % 1000 === 0)
      for (const size of [1, 2, 4] as const) {
        const teams = this.waiting(size);
        if (
          teams.length * size >= 32 ||
          (this.deadlines.get(size) ?? Infinity) <= this.elapsed
        ) {
          this.deadlines.delete(size);
          this.start(teams.slice(0, 32 / size), false);
        } else for (const t of teams) this.notify(t);
      }
    for (const match of this.matches) {
      const parties = [...this.parties.values()].filter(
        (t) => t.match === match,
      );
      if (parties.length) {
        match.step();
        if (this.elapsed % 100 === 0 || match.frame.winner !== null) {
          for (const t of parties)
            for (const p of t.members)
              p.client.send("island", match.view(p.id));
        }
      }
      if (!parties.length || match.frame.winner !== null) {
        match.dispose();
        this.matches.delete(match);
      }
    }
  }
  dispose() {
    for (const match of this.matches) match.dispose();
    this.matches.clear();
  }
}
