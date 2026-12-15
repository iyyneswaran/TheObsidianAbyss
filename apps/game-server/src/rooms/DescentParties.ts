import type { Client } from "@colyseus/core";
import { Descent, type CombatClass } from "@obsidian/game-core";
import { descentCommand } from "@obsidian/shared/coop";
import { generateTeamCode } from "../party/directory.js";
type Peer = { id: string; client: Client; profile: { displayName: string } };
type Team = {
  code: string;
  game: Descent;
  members: Map<string, { slot: number; peer: Peer }>;
};
export class DescentParties {
  private teams = new Map<string, Team>();
  private active = new Map<string, Team>();
  has(id: string) {
    return this.active.has(id);
  }
  handle(peer: Peer, body: unknown) {
    const request = descentCommand.safeParse(body);
    if (!request.success) return;
    const cmd = request.data,
      existing = this.active.get(peer.id);
    if (cmd.action === "input") {
      if (existing)
        existing.game.input(existing.members.get(peer.id)!.slot, cmd.input);
      return;
    }
    if (cmd.action === "restart") {
      if (existing?.game.world.result) {
        const old = existing.game;
        existing.game = new Descent();
        for (const { slot, peer: p } of existing.members.values())
          existing.game.join(
            slot,
            old.world.party[slot]!.wizard,
            p.profile.displayName,
          );
      }
      return;
    }
    if (cmd.action === "join") {
      const target = this.teams.get(cmd.code);
      if (
        !target ||
        target === existing ||
        target.members.size >= 4 ||
        target.game.world.result
      ) {
        peer.client.send(
          "notice",
          "That invite is unavailable. Check the party code.",
        );
        return;
      }
      const slot = target.game.world.party.findIndex((a) => a.bot && a.hp > 0);
      if (slot < 0) {
        peer.client.send("notice", "No living wizard slots left.");
        return;
      }
      this.leave(peer.id);
      this.add(target, slot, peer, cmd.wizard);
    } else if (!existing) {
      const code = generateTeamCode((key) => this.teams.has(key));
      const team = { code, game: new Descent(), members: new Map() };
      this.teams.set(code, team);
      this.add(team, 0, peer, cmd.wizard);
    }
  }
  private add(team: Team, slot: number, peer: Peer, wizard: CombatClass) {
    this.active.set(peer.id, team);
    team.members.set(peer.id, { slot, peer });
    team.game.join(slot, wizard, peer.profile.displayName);
  }
  leave(id: string) {
    const team = this.active.get(id);
    if (!team) return;
    team.game.leave(team.members.get(id)!.slot);
    team.members.delete(id);
    this.active.delete(id);
    if (!team.members.size) this.teams.delete(team.code);
  }
  step() {
    for (const { game, members, code } of this.teams.values()) {
      if (game.world.result) continue;
      game.step();
      for (const { peer, slot } of members.values())
        peer.client.send("descent", { slot, code, world: game.world });
    }
  }
}
