import R from "@dimforge/rapier3d-compat";
import { eclipse, practiceAlly, resolveEclipse } from "./eclipse.js";
import {
  clearPoint,
  groundMesh,
  height,
  nearDrop,
  scenery,
  separation,
  stormRadius,
  randomStream,
  type Globule,
  type IslandSeat,
  type SkyFrame,
  type Wanderer,
  type Drop,
} from "@obsidian/game-core";
import type { IslandCommand } from "@obsidian/shared/coop";
import { randomInt } from "node:crypto";
type Input = Extract<IslandCommand, { action: "input" }>;
let physics: Promise<void> | undefined;
export const prepareIsland = () => (physics ??= R.init());
const classes = [
  "ice",
  "earth",
  "lightning",
  "wind",
  "healer",
  "defense",
  "fire",
] as const;
const names = [
  "Ash",
  "Moss",
  "Briar",
  "Frost",
  "Vesper",
  "Gale",
  "Ember",
  "Juno",
  "Silk",
  "Fern",
  "Ivy",
  "Echo",
  "Rowan",
  "Sage",
  "Thorn",
  "Sol",
];
const supplies: Drop[] = ["frost", "boots", "flare", "robe", "potion"];
const stepMs = 50;
export class IslandMatch {
  private world = new R.World({ x: 0, y: -24, z: 0 });
  private bodies = new Map<string, R.RigidBody>();
  private inputs = new Map<string, { cmd: Input; time: number }>();
  private serial = 0;
  readonly frame: SkyFrame;
  constructor(
    groups: IslandSeat[][],
    size: 1 | 2 | 4,
    practice = false,
    seed = randomInt(1, 10000000),
    raid = false,
  ) {
    const teams = groups.map((g) => [...g]);
    if (practice) {
      let b = 0;
      while (teams.length * size < (raid ? 10 : 16)) teams.push([]);
      for (const t of teams)
        while (t.length < size) {
          t.push({
            id: "bot-" + b,
            name: names[b]!,
            wizard: classes[b % 7]!,
            bot: true,
          });
          b++;
        }
    }
    const count = teams.length * size;
    if (
      count < (raid ? 10 : 16) ||
      count > (raid ? 20 : 32) ||
      (raid && size !== 1) ||
      teams.some((g) => g.length !== size) ||
      new Set(teams.flat().map((p) => p.id)).size !== count
    )
      throw Error("Invalid island roster");
    const rng = randomStream(seed);
    this.world.timestep = 0.025;
    const mesh = groundMesh();
    this.world.createCollider(
      R.ColliderDesc.trimesh(mesh.vertices, mesh.indices).setFriction(0),
    );
    for (const t of scenery) {
      if (raid && Math.hypot(t.x, t.z) < 19) continue;
      const h = t.kind === "stone" ? 1.5 : 6;
      this.world.createCollider(
        R.ColliderDesc.cylinder(h / 2 + 0.25, t.radius)
          .setTranslation(t.x, height(t.x, t.z) + h / 2 - 0.25, t.z)
          .setFriction(0),
      );
    }
    this.frame = {
      ...(raid ? { boss: eclipse(count) } : {}),
      time: -6000,
      players: [],
      radius: raid ? 17 : 82,
      loot: [],
      shots: [],
      winner: null,
      startCount: count,
      practice,
    };
    if (raid)
      this.world.createCollider(
        R.ColliderDesc.cylinder(7, 3).setTranslation(0, 6, 0),
      );
    const offset = raid
      ? Math.atan2(0.8, 0.6)
      : practice
        ? 0
        : rng() * Math.PI * 2;
    teams.forEach((g, team) =>
      g.forEach((seat, i) => {
        const angle =
          offset +
          (team * Math.PI * 2) / teams.length +
          (i - (size - 1) / 2) * 0.051;
        const x = (raid ? 10 : 48) * Math.cos(angle),
          z = (raid ? 10 : 48) * Math.sin(angle),
          y = height(x, z);
        const p: Wanderer = {
          ...seat,
          x,
          z,
          y,
          team: raid ? 0 : team,
          hp: 100,
          kills: 0,
          shield: 0,
          boots: false,
          spell: raid ? (team % 2 ? "flare" : "frost") : null,
          relic: null,
          vx: 0,
          vz: 0,
          aimX: -x / 48,
          aimZ: -z / 48,
          cool: 0,
          special: 0,
          slow: 0,
          flash: 0,
          jump: 0,
        };
        this.frame.players.push(p);
        const body = this.world.createRigidBody(
          R.RigidBodyDesc.dynamic()
            .setTranslation(x, y + 1, z)
            .lockRotations()
            .setCcdEnabled(true),
        );
        this.world.createCollider(
          R.ColliderDesc.capsule(0.48, 0.42).setFriction(0),
          body,
        );
        this.bodies.set(p.id, body);
        if (raid) return;
        this.frame.loot.push({
          id: this.serial++,
          x: x * 0.979,
          z: z * 0.979,
          kind: team % 2 ? "flare" : "frost",
        });
      }),
    );
    if (raid) {
      for (let i = 0; i < count; i++) {
        const a = offset + ((i + 0.5) * 2 * Math.PI) / count;
        this.frame.loot.push({
          id: this.serial++,
          kind: i % 2 ? "potion" : "robe",
          x: 14 * Math.cos(a),
          z: 14 * Math.sin(a),
        });
      }
      return;
    }
    for (let i = 0; i < 220; i++) {
      const a = rng() * Math.PI * 2,
        r = 4 + Math.sqrt(rng()) * 70,
        x = Math.cos(a) * r,
        z = Math.sin(a) * r;
      if (
        !clearPoint({ x, z }) ||
        this.frame.loot.some((l) => separation(l, { x, z }) < 3)
      )
        continue;
      this.frame.loot.push({
        id: this.serial++,
        x,
        z,
        kind: supplies[i % supplies.length]!,
      });
    }
    for (let i = 0; i < 6; i++) {
      const a = ((i + rng() * 0.75) * Math.PI) / 3;
      this.frame.loot.push({
        id: this.serial++,
        x: 23 * Math.cos(a),
        z: 23 * Math.sin(a),
        kind: i % 2 ? "star" : "moon",
      });
    }
  }
  dispose() {
    this.world.free();
  }
  view(id: string) {
    const f = this.frame,
      p = f.players.find((q) => q.id === id)!;
    const focus =
      p.hp > 0
        ? p
        : (f.players.find((q) => q.team === p.team && q.hp > 0) ??
          f.players.find((q) => q.hp > 0) ??
          p);
    return {
      ...f,
      loot: f.loot.filter(
        (l) =>
          separation(focus, l) <
          (l.kind === "star" || l.kind === "moon" ? 6 : 29),
      ),
    };
  }
  input(id: string, cmd: Input) {
    if (this.frame.winner !== null) return;
    const old = this.inputs.get(id);
    if (old && old.cmd.seq >= cmd.seq) return;
    this.inputs.set(id, {
      cmd: {
        ...cmd,
        cast: cmd.cast === "none" ? (old?.cmd.cast ?? "none") : cmd.cast,
        take: cmd.take || !!old?.cmd.take,
        jump: cmd.jump || !!old?.cmd.jump,
      },
      time: this.frame.time,
    });
  }
  disconnect(id: string) {
    const p = this.frame.players.find((p) => p.id === id);
    if (p && this.frame.winner === null) {
      p.hp = 0;
      this.bodies.get(id)?.setEnabled(false);
    }
  }
  private bot(p: Wanderer): Input {
    if (this.frame.boss)
      return practiceAlly(p, this.frame.boss, this.frame.time);
    const f = this.frame,
      d = Math.hypot(p.x, p.z);
    const enemy = f.players
      .filter((q) => q.team !== p.team && q.hp > 0)
      .sort((a, b) => separation(p, a) - separation(p, b))[0];
    const range = enemy ? separation(p, enemy) : Infinity;
    const loot = f.loot.find(
      (l) =>
        separation(p, l) < 7 &&
        ((l.kind === "robe" && !p.shield) ||
          (l.kind === "boots" && !p.boots) ||
          (!p.relic && (l.kind === "star" || l.kind === "moon"))),
    );
    const aim = enemy ?? { x: 0, z: 0 };
    const target = d > f.radius - 6 && d > 2 ? { x: 0, z: 0 } : (loot ?? aim);
    const direction = Math.atan2(target.z - p.z, target.x - p.x);
    const phase = p.team * 6 + f.time / 850;
    const turn = direction + Math.sin(phase) * 0.78;
    const seek = target === aim && range < 9 ? 0.3 : 1;
    const fire =
      Math.atan2(aim.z - p.z, aim.x - p.x) + Math.sin(phase * 1.6) * 0.14;
    return {
      action: "input",
      seq: 1,
      x: Math.cos(turn) * seek,
      z: Math.sin(turn) * seek,
      ax: Math.cos(fire),
      az: Math.sin(fire),
      take: true,
      jump: false,
      cast: range < 17 ? (p.spell && !p.special ? "special" : "bolt") : "none",
    };
  }
  private pickup(p: Wanderer) {
    const l = nearDrop(p, this.frame.loot);
    if (!l) return;
    switch (l.kind) {
      case "boots":
        if (p.boots) return;
        p.boots = true;
        break;
      case "potion":
        if (p.hp >= 100) return;
        p.hp = Math.min(100, p.hp + 38);
        break;
      case "robe":
        if (p.shield >= 50) return;
        p.shield = 50;
        break;
      case "star":
      case "moon":
        if (p.relic === l.kind) return;
        p.relic = l.kind;
        break;
      default:
        if (p.spell === l.kind) return;
        p.spell = l.kind;
        p.special = 0;
    }
    this.frame.loot.splice(this.frame.loot.indexOf(l), 1);
  }
  private cast(p: Wanderer, c: Input) {
    const type = c.cast === "special" ? p.spell : "bolt";
    if (!type || c.cast === "none" || (type === "bolt" ? p.cool : p.special))
      return;
    if (type === "bolt") p.cool = p.bot ? 1300 : 570;
    else p.special = 4200;
    const angle = Math.atan2(p.aimZ, p.aimX);
    for (const a of type === "frost"
      ? [angle - 0.22, angle, angle + 0.22]
      : [angle]) {
      const speed = type === "flare" ? 17 : 23;
      this.frame.shots.push({
        id: this.serial++,
        owner: p.id,
        x: p.x,
        y: p.y + 1.05,
        z: p.z,
        type,
        vx: speed * Math.cos(a),
        vz: speed * Math.sin(a),
        vy: type === "flare" ? 6 : 0,
        life: type === "flare" ? 950 : 850,
      });
    }
  }
  private strike(p: Wanderer, shot: Globule, owner: Wanderer) {
    const n = Math.round(
      (shot.type === "flare" ? 38 : shot.type === "frost" ? 17 : 24) *
        (owner.relic === "star" ? 1.35 : 1) *
        (owner.bot ? 0.67 : 1) *
        (p.relic === "moon" ? 0.7 : 1),
    );
    const absorb = Math.min(n, p.shield);
    p.shield -= absorb;
    p.hp = Math.max(0, p.hp - n + absorb);
    p.flash = 200;
    if (shot.type === "frost") p.slow = 1800;
    if (!p.hp) {
      owner.kills++;
      this.bodies.get(p.id)?.setEnabled(false);
    } else
      this.bodies
        .get(p.id)
        ?.applyImpulse({ x: shot.vx * 0.16, y: 1.4, z: shot.vz * 0.16 }, true);
  }
  private advance(shot: Globule) {
    const owner = this.frame.players.find((q) => q.id === shot.owner)!;
    const foes = this.frame.players.filter(
      (q) => q.hp > 0 && q.team !== owner.team,
    );
    for (let i = 0; i < 3; i++) {
      shot.x += shot.vx / 60;
      shot.z += shot.vz / 60;
      const ground = height(shot.x, shot.z);
      if (shot.type === "flare") {
        shot.vy -= 16 / 60;
        shot.y += shot.vy / 60;
      } else shot.y += (ground + 1 - shot.y) * 0.25;
      const boss = this.frame.boss;
      if (boss && Math.hypot(shot.x, shot.z) < 3.55) {
        const damage = Math.min(
          boss.hp,
          shot.type === "bolt" ? 24 : shot.type === "flare" ? 51 : 17,
        );
        boss.hp -= damage;
        boss.damage[owner.id] = (boss.damage[owner.id] ?? 0) + damage;
        return false;
      }
      const hit = foes.find(
        (q) => separation(q, shot) < 0.85 && Math.abs(shot.y - q.y - 1) < 1.2,
      );
      if (
        hit ||
        shot.y <= ground ||
        shot.life <= 0 ||
        scenery.some(
          (t) =>
            (!boss || Math.hypot(t.x, t.z) >= 19) &&
            separation(t, shot) < t.radius &&
            shot.y < height(t.x, t.z) + (t.kind === "stone" ? 1.5 : 6),
        )
      ) {
        if (shot.type === "flare") {
          for (const q of foes)
            if (separation(q, shot) < 4) this.strike(q, shot, owner);
        } else if (hit) this.strike(hit, shot, owner);
        return false;
      }
    }
    shot.life -= stepMs;
    return true;
  }
  step() {
    const f = this.frame;
    if (f.winner !== null) return;
    f.time += stepMs;
    if (!f.boss) f.radius = stormRadius(f.time);
    if (f.time < 0) return;
    for (const p of f.players) {
      if (p.hp <= 0) continue;
      const b = this.bodies.get(p.id)!;
      for (const k of ["cool", "special", "flash", "slow", "jump"] as const)
        p[k] = Math.max(0, p[k] - stepMs);
      const input = this.inputs.get(p.id);
      const c = p.bot
        ? this.bot(p)
        : input && f.time - input.time < 320
          ? input.cmd
          : undefined;
      if (c) {
        if (c.take) {
          this.pickup(p);
          c.take = false;
        }
        if (c.ax || c.az) {
          p.aimX = c.ax;
          p.aimZ = c.az;
        }
        this.cast(p, c);
        c.cast = "none";
      }
      const speed =
        (p.boots ? 8 : 6.1) * (p.slow ? 0.55 : 1) * (p.bot ? 0.78 : 1);
      const vel = b.linvel(),
        x = c?.x ?? 0,
        z = c?.z ?? 0,
        k = speed / Math.max(1, Math.hypot(x, z));
      const hop =
        c?.jump &&
        !p.jump &&
        p.y - height(p.x, p.z) < 0.24 &&
        Math.abs(vel.y) < 3;
      if (c) c.jump = false;
      if (hop) p.jump = 820;
      b.setLinvel(
        {
          x: vel.x * 0.27 + x * k * 0.73,
          y: hop ? 9 : vel.y,
          z: vel.z * 0.27 + z * k * 0.73,
        },
        true,
      );
    }
    this.world.step();
    this.world.step();
    for (const p of f.players) {
      if (!p.hp) continue;
      const b = this.bodies.get(p.id)!,
        v = b.linvel(),
        pt = b.translation();
      p.x = pt.x;
      p.y = pt.y - 0.9;
      p.z = pt.z;
      p.vx = v.x;
      p.vz = v.z;
      if (p.y < -0.85 || Math.hypot(p.x, p.z) > 93) p.hp = 0;
      if (
        f.time > 0 &&
        (f.radius === 0 || Math.hypot(p.x, p.z) > f.radius) &&
        f.time % 500 === 0
      )
        p.hp = Math.max(0, p.hp - (f.radius < 10 ? 9 : 4));
      if (!p.hp) b.setEnabled(false);
    }
    f.shots = f.shots.filter((s) => this.advance(s));
    if (f.boss) {
      resolveEclipse(f, (id) => this.disconnect(id));
      if (!f.players.some((p) => p.hp > 0)) f.winner = 1;
      return;
    }
    const alive = new Set(f.players.filter((p) => p.hp > 0).map((p) => p.team));
    if (alive.size < 2) f.winner = alive.values().next().value ?? -1;
  }
}
