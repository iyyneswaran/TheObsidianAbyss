import {
  loadouts,
  abilitySlots,
  type Ability,
  type AbilitySlot,
  type CombatClass,
  type Status,
} from "./combat/balance.js";
import { distance, directionTo, type CastInput } from "./combat/rules.js";
import {
  playerFacing,
  normalizeMovement,
  playerSpeed,
  type WorldPoint,
  type PlayerTransform,
} from "./movement.js";

export const arenaBounds = {
  width: 960,
  height: 540,
  left: 102,
  right: 858,
  top: 145,
  bottom: 451,
};
export type Side = 0 | 1;
type Roster = {
  companion?: string;
  id: string;
  name: string;
  wizard: CombatClass;
};
export interface Duelist extends Roster, PlayerTransform {
  side: Side;
  hp: number;
  mp: number;
  cooldowns: Partial<Record<AbilitySlot, number>>;
  effects: Partial<Record<Status, number>>;
  shield: number;
  block: number;
  charge: number;
  cast: number;
  hit: number;
}
export interface ArenaFrame {
  players: Duelist[];
  score: [number, number];
  phase: "prepare" | "fight" | "break" | "over";
  remaining: number;
  winner: Side | null;
  round: number;
  spells: (WorldPoint & {
    fx: string;
    angle: number;
    radius: number;
    warning: boolean;
    from?: WorldPoint;
  })[];
}
type Spell = {
  source: Duelist;
  ability: Ability;
  origin: WorldPoint;
  point: WorldPoint;
  direction: WorldPoint;
  target?: Duelist;
  wait: number;
  count: number;
  bonus: number;
};
const position = ({ x, y }: WorldPoint) => ({ x, y });
function displace(p: Duelist, d: WorldPoint, length: number) {
  const b = arenaBounds;
  p.x = Math.max(b.left, Math.min(b.right, p.x + d.x * length));
  p.y = Math.max(b.top, Math.min(b.bottom, p.y + d.y * length));
}
function damage(p: Duelist, amount: number) {
  const incoming = Math.round(
    amount * (1 - (p.effects.Blocking ? p.block : 0)),
  );
  const absorbed = Math.min(p.shield, incoming);
  p.shield -= absorbed;
  p.hp = Math.max(0, p.hp - incoming + absorbed);
  p.hit = 180;
  if (!p.hp) p.moving = false;
}
const frozen = (p: Duelist) => p.effects.Frozen || p.effects.Stunned;
const tick = (n: number, ms: number) => Math.max(0, n - ms);
function spawn(
  player: Roster,
  side: Side,
  index: number,
  size: number,
): Duelist {
  const { id, name, wizard } = player;
  const { hp, mp } = loadouts[wizard];
  return {
    id,
    name,
    wizard,
    companion: player.companion ?? "",
    side,
    x: side ? 770 + (index % 2) * 72 : 190 - (index % 2) * 72,
    y: 298 + (index - (size - 1) / 2) * 82,
    facing: side ? "left" : "right",
    moving: false,
    hp,
    mp,
    cooldowns: {},
    effects: {},
    shield: 0,
    block: 0,
    charge: 0,
    cast: 0,
    hit: 0,
  };
}

/** Server simulation. Only the frame, never inputs or account ids, travels to clients. */
export class ArenaMatch {
  readonly frame: ArenaFrame;
  private readonly motion = new Map<
    string,
    { direction: WorldPoint; lease: number }
  >();
  private pending: Spell[] = [];
  private readonly gone = new Set<string>();
  constructor(left: Roster[], right: Roster[]) {
    if (
      left.length !== right.length ||
      ![2, 4].includes(left.length) ||
      [left, right].some(
        (team) => new Set(team.map((p) => p.wizard)).size !== team.length,
      ) ||
      new Set([...left, ...right].map((p) => p.id)).size !== left.length * 2
    )
      throw Error("Invalid arena teams");
    this.frame = {
      players: [
        ...left.map((p, i) => spawn(p, 0, i, left.length)),
        ...right.map((p, i) => spawn(p, 1, i, right.length)),
      ],
      score: [0, 0],
      round: 1,
      phase: "prepare",
      remaining: 4000,
      winner: null,
      spells: [],
    };
  }
  disconnect(id: string) {
    const f = this.frame,
      p = f.players.find((a) => a.id === id);
    if (!p || f.phase === "over") return;
    this.gone.add(id);
    p.hp = 0;
    p.moving = false;
    if (f.players.every((a) => a.side !== p.side || this.gone.has(a.id))) {
      f.phase = "over";
      f.winner = p.side ? 0 : 1;
      f.score[f.winner] = 3;
      f.remaining = 0;
    }
  }
  private active(id: string) {
    return this.frame.phase === "fight"
      ? this.frame.players.find((p) => p.id === id && p.hp > 0)
      : undefined;
  }
  move(id: string, x: number, y: number) {
    if (this.active(id))
      this.motion.set(id, {
        direction: normalizeMovement({ x, y }),
        lease: 300,
      });
  }
  cast(id: string, input: CastInput) {
    const p = this.active(id);
    if (!p || frozen(p) || p.cast > 110 || p.cooldowns[input.slot]) return;
    const a = loadouts[p.wizard].abilities[input.slot];
    if (!a || p.mp < a.mana) return;
    const enemies = this.frame.players.filter(
      (t) => t.hp && t.side !== p.side && distance(t, p) <= a.range,
    );
    const target = enemies.sort(
      (u, v) =>
        Number(!!v.effects.Taunting) - Number(!!u.effects.Taunting) ||
        distance(u, input) - distance(v, input),
    )[0];
    if (
      ["auto", "enemy", "halo"].includes(a.aim) &&
      !target &&
      a.aim !== "halo"
    )
      return;
    const aim =
      a.aim === "self"
        ? p
        : a.aim === "auto" || a.aim === "enemy" || a.aim === "halo"
          ? (target ?? p)
          : input;
    const direction = directionTo(p, aim);
    const reach = Math.min(a.range, distance(p, aim));
    const point = {
      x: p.x + direction.x * reach,
      y: p.y + direction.y * reach,
    };
    p.facing = playerFacing(direction, p.facing);
    p.mp -= a.mana;
    p.cooldowns[input.slot] = a.cooldownMs;
    p.cast = 350;
    const bonus = a.damage && p.effects.Charged ? p.charge : 0;
    if (bonus) delete p.effects.Charged;
    if (a.shield) {
      p.shield = a.shield;
      p.effects.Shielded = a.buffMs!;
    }
    if (a.block) {
      p.block = a.block;
      p.effects.Blocking = a.buffMs!;
    }
    if (a.taunt) p.effects.Taunting = a.buffMs!;
    if (a.charge) {
      p.charge = a.charge;
      p.effects.Charged = a.buffMs!;
    }
    if (a.shape === "dash") displace(p, direction, a.range);
    this.pending.push({
      source: p,
      ability: a,
      origin: position(p),
      point,
      direction,
      ...(target ? { target } : {}),
      wait: a.delayMs ?? (a.speed ? (reach / a.speed) * 1000 : 0),
      count: a.pulses ?? 1,
      bonus,
    });
  }
  private resolve(s: Spell) {
    const { source: p, ability: a, origin, point, direction, target } = s;
    const players = this.frame.players.filter((t) => t.hp > 0);
    const opponents = players.filter((t) => t.side !== p.side);
    const angle = Math.atan2(direction.y, direction.x);
    const flash = (at: WorldPoint, from = origin) =>
      this.frame.spells.push({
        ...position(at),
        angle,
        fx: a.fx,
        radius: a.shape === "radius" ? (a.radius ?? 0) : 0,
        ...(a.shape === "chain" ? { from: position(from) } : {}),
        warning: false,
      });
    if (a.heal) {
      const allies = players
        .filter(
          (t) =>
            t.side === p.side && distance(origin, t) <= (a.radius ?? a.range),
        )
        .sort(
          (u, v) => u.hp / loadouts[u.wizard].hp - v.hp / loadouts[v.wizard].hp,
        );
      for (const ally of a.aim === "halo" ? allies.slice(0, 1) : allies)
        ally.hp = Math.min(loadouts[ally.wizard].hp, ally.hp + a.heal);
    }
    let hits: Duelist[] = [];
    if (a.shape === "radius") {
      hits = opponents.filter((t) => distance(point, t) <= a.radius!);
      flash(point);
    } else if (a.shape === "cone") {
      hits = opponents.filter((t) => {
        const d = directionTo(origin, t);
        return (
          distance(origin, t) <= a.range &&
          d.x * direction.x + d.y * direction.y >= 0.65
        );
      });
      flash({
        x: origin.x + (direction.x * a.range) / 2,
        y: origin.y + (direction.y * a.range) / 2,
      });
    } else if (a.aim === "self" || a.shape === "dash") flash(p);
    else if (a.shape === "projectile") {
      flash(point);
      hits = opponents.filter((t) => distance(point, t) <= 32).slice(0, 1);
    } else if (target?.hp) {
      flash(target);
      hits = [target];
      while (hits.length < (a.jumps ?? 1)) {
        const last = hits[hits.length - 1]!;
        const next = opponents
          .filter((t) => !hits.includes(t) && distance(t, last) <= a.radius!)
          .sort((u, v) => distance(last, u) - distance(last, v))[0];
        if (!next) break;
        flash(next, last);
        hits.push(next);
      }
    } else flash(p);
    for (const t of hits) {
      if (a.damage) damage(t, a.damage + s.bonus);
      if (a.status) t.effects[a.status] = a.statusMs!;
      if (a.push) displace(t, directionTo(origin, t), a.push);
    }
  }
  step(ms: number) {
    const f = this.frame;
    if (f.phase === "over") return;
    f.spells = [];
    f.remaining = tick(f.remaining, ms);
    if (f.phase === "prepare") {
      if (!f.remaining) {
        f.phase = "fight";
        f.remaining = 90000;
      }
      return;
    }
    if (f.phase === "break") {
      if (!f.remaining) {
        const size = f.players.length / 2;
        f.players = f.players.map((p, i) => {
          const next = spawn(p, p.side, i % size, size);
          if (this.gone.has(p.id)) next.hp = 0;
          return next;
        });
        this.motion.clear();
        this.pending = [];
        f.phase = "prepare";
        f.remaining = 3000;
        if (f.winner !== null) f.round++;
        f.winner = null;
      }
      return;
    }
    for (const p of f.players) {
      if (!p.hp) continue;
      const input = this.motion.get(p.id);
      p.moving = false;
      if (input && input.lease > 0 && !frozen(p)) {
        const d = input.direction;
        p.moving = !!(d.x || d.y);
        p.facing = playerFacing(d, p.facing);
        displace(
          p,
          d,
          (playerSpeed *
            (p.effects.Slowed ? 0.56 : 1) *
            Math.min(ms, input.lease)) /
            1000,
        );
      }
      if (input) input.lease -= ms;
      p.mp = Math.min(loadouts[p.wizard].mp, p.mp + ms * 0.006);
      p.cast = tick(p.cast, ms);
      p.hit = tick(p.hit, ms);
      for (const slot of abilitySlots)
        if (p.cooldowns[slot]) p.cooldowns[slot] = tick(p.cooldowns[slot]!, ms);
      for (const key of Object.keys(p.effects) as Status[]) {
        const old = p.effects[key]!,
          next = tick(old, ms);
        if (key === "Burning" && Math.floor(old / 600) > Math.floor(next / 600))
          damage(p, 4);
        if (next) p.effects[key] = next;
        else delete p.effects[key];
      }
      if (!p.effects.Shielded) p.shield = 0;
    }
    this.pending = this.pending.filter((s) => {
      s.wait -= ms;
      if (s.wait > 0) {
        const projectile = s.ability.speed;
        f.spells.push({
          x: s.point.x - (s.direction.x * s.wait * (projectile ?? 0)) / 1000,
          y: s.point.y - (s.direction.y * s.wait * (projectile ?? 0)) / 1000,
          angle: Math.atan2(s.direction.y, s.direction.x),
          fx: s.ability.fx,
          radius: s.ability.radius ?? 0,
          warning: true,
        });
        return true;
      }
      this.resolve(s);
      s.bonus = 0;
      s.wait += s.ability.pulseMs ?? 0;
      return --s.count > 0;
    });
    const health = (side: Side) =>
      f.players
        .filter((p) => p.side === side)
        .reduce((n, p) => n + p.hp / loadouts[p.wizard].hp, 0);
    const left = health(0),
      right = health(1);
    if (!left || !right || !f.remaining) {
      f.winner = left === right ? null : left > right ? 0 : 1;
      if (f.winner !== null) f.score[f.winner]++;
      f.phase = f.score.includes(3) ? "over" : "break";
      f.remaining = f.phase === "over" ? 0 : 2600;
      for (const p of f.players) p.moving = false;
    }
  }
}
