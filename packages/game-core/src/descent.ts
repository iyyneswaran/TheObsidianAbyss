import type { CombatClass } from "./combat/index.js";

export const shoulderCamera = {
  height: 1.57,
  offset: 1.48,
  distance: 3.27,
} as const;
export const spellTimes = [0.54, 4, 3, 10, 12] as const;
export const spellMana = [0, 16, 8, 18, 32] as const;
export const spellNames = ["Arcane bolt", "Nova", "Blink", "Aegis", "Starfall"];
export type DescentInput = {
  forward: number;
  side: number;
  yaw: number;
  pitch: number;
  run: boolean;
  jump: boolean;
  skill: number;
};
export type Walker = {
  x: number;
  z: number;
  y: number;
  hp: number;
  max: number;
  yaw: number;
  hit: number;
  cast: number;
  moving: boolean;
};
export type Explorer = Walker & {
  name: string;
  wizard: CombatClass;
  bot: boolean;
  mana: number;
  cool: number[];
  ward: number;
  vy: number;
  speed: number;
};
export type Guardian = Walker & {
  kind: "guard" | "wisp" | "overlord";
  timer: number;
};
export type Missile = {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  owner: number;
  life: number;
  power: number;
};
export type Sigil = {
  x: number;
  z: number;
  radius: number;
  delay: number;
  owner: number;
};
export type Expedition3D = {
  party: Explorer[];
  foes: Guardian[];
  bolts: Missile[];
  marks: Sigil[];
  time: number;
  gate: boolean;
  result: "victory" | "defeat" | "";
  engaged: boolean;
};
export type DescentView = { code: string; slot: number; world: Expedition3D };
export const pillars = [
  [-5.3, -4, 1],
  [5.5, -3, 0.91],
  [-5.2, -14, 0.89],
  [5.2, -14, 1.12],
  [-4, -26, 0.85],
  [4, -26, 0.85],
  [-6, -39, 1.26],
  [6, -39, 1.26],
  [-6, -50, 1.26],
  [6, -50, 1.26],
] as const;
export function elevation(z: number) {
  return Math.min(3.6, Math.max(0, (-z - 18) * 0.45));
}
export function widthAt(z: number) {
  return z > -18 ? 5.5 : z > -26 ? 4.7 : z > -28 ? 4.5 : z > -33 ? 2.95 : 8.5;
}
const length = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  Math.hypot(a.x - b.x, a.z - b.z);
const clamp = (x: number, bound: number) =>
  Math.min(bound, Math.max(-bound, x));
function walk(w: Walker, dx: number, dz: number, gate: boolean) {
  const clear = (x: number, z: number) =>
    Math.abs(x) < widthAt(z) - 0.34 &&
    z <= 5 &&
    z >= (gate ? -53 : -28.9) &&
    pillars.every(([a, b, r]) => Math.hypot(x - a, z - b) > r + 0.3);
  if (clear(w.x + dx, w.z)) w.x += dx;
  if (clear(w.x, w.z + dz)) w.z += dz;
  w.moving = Math.abs(dx) + Math.abs(dz) > 0.001;
}
const body = (x: number, z: number, hp: number) => ({
  x,
  z,
  y: elevation(z),
  hp,
  max: hp,
  yaw: 0,
  cast: 0,
  hit: 0,
  moving: false,
});
function ally(
  wizard: CombatClass,
  x: number,
  z: number,
  name: string,
): Explorer {
  return {
    ...body(x, z, 160),
    name,
    wizard,
    bot: true,
    mana: 100,
    cool: [0, 0, 0, 0, 0],
    ward: 0,
    vy: 0,
    speed: 0,
  };
}
function foe(
  kind: Guardian["kind"],
  x: number,
  z: number,
  hp: number,
  timer: number,
): Guardian {
  return { ...body(x, z, hp), yaw: Math.PI, kind, timer };
}
const rest: DescentInput = {
  forward: 0,
  side: 0,
  run: false,
  jump: false,
  skill: -1,
  yaw: 0,
  pitch: 0,
};
const tick = 0.05;
function hurt(w: Walker, power: number) {
  if ("ward" in w && Number(w.ward) > 0) return;
  w.hp = Math.max(0, w.hp - power);
  w.hit = 0.19;
}
export class Descent {
  world: Expedition3D = {
    party: [
      ally("fire", -1.35, 0, "Sol"),
      ally("ice", 3, -3.9, "Lyra"),
      ally("healer", 4, -15.4, "Elowen"),
      ally("defense", -4.5, 2.6, "Bram"),
    ],
    foes: [
      foe("guard", 0.25, -9, 260, 2.2),
      foe("wisp", -1.97, -10.8, 62, 2.9),
      foe("wisp", 2.23, -11, 62, 3.7),
      foe("overlord", 0, -47, 780, 2.3),
    ],
    bolts: [],
    marks: [],
    gate: false,
    result: "",
    time: 0,
    engaged: false,
  };
  private inputs = new Map<number, { value: DescentInput; expires: number }>();
  private serial = 0;
  join(i: number, wizard: CombatClass, name: string) {
    const p = this.world.party[i]!;
    p.wizard = wizard;
    p.name = name;
    p.bot = false;
  }
  leave(i: number) {
    this.inputs.delete(i);
    this.world.party[i]!.bot = true;
  }
  input(i: number, value: DescentInput) {
    const pending = this.inputs.get(i);
    const old =
      pending && pending.expires > this.world.time ? pending.value : undefined;
    // Several input packets can arrive in one server tick. A held basic
    // attack must yield to a spell pressed during that tick.
    const keepSpell = value.skill === 0 && old && old.skill > 0;
    this.inputs.set(i, {
      value: {
        ...value,
        skill: value.skill < 0 || keepSpell ? (old?.skill ?? -1) : value.skill,
        jump: value.jump || !!old?.jump,
      },
      expires: this.world.time + 0.35,
    });
  }
  private bolt(
    p: Walker,
    owner: number,
    yaw: number,
    pitch: number,
    power: number,
  ) {
    const speed = owner >= 0 ? 16 : 7,
      side = owner >= 0 ? 0.54 : 0;
    this.world.bolts.push({
      id: ++this.serial,
      x: p.x + side * Math.cos(yaw) + 0.57 * Math.sin(yaw),
      z: p.z + side * Math.sin(yaw) - 0.57 * Math.cos(yaw),
      y: p.y + 1.3,
      vx: speed * Math.sin(yaw),
      vz: -speed * Math.cos(yaw),
      vy: speed * Math.tan(pitch),
      power,
      life: owner >= 0 ? 1.33 : 3,
      owner,
    });
  }
  private player(p: Explorer, i: number, v: DescentInput) {
    const w = this.world;
    p.yaw = v.yaw;
    const co = Math.cos(v.yaw),
      si = Math.sin(v.yaw);
    p.speed = (v.run ? 6.9 : 4.1) / Math.max(1, Math.hypot(v.side, v.forward));
    walk(
      p,
      (si * v.forward + co * v.side) * p.speed * tick,
      (si * v.side - co * v.forward) * p.speed * tick,
      w.gate,
    );
    if (v.jump && p.y <= elevation(p.z) + 0.01) p.vy = 6.6;
    if (p.moving || v.skill >= 0 || v.jump) w.engaged = true;
    const k = v.skill;
    if (k < 0 || p.cool[k] !== 0 || spellMana[k]! > p.mana) return;
    p.cool[k] = spellTimes[k]!;
    p.mana -= spellMana[k]!;
    p.cast = 0.43;
    // The camera orbits off the right shoulder. Aim the hand ray at its crosshair.
    const targets = w.foes.filter(
      (f) => f.hp && (w.gate || f.kind !== "overlord") && length(f, p) < 20,
    );
    function error(f: Guardian) {
      const dx = f.x - p.x,
        dz = f.z - p.z,
        along = dx * si - dz * co;
      if (along < -0.5) return Infinity;
      return Math.hypot(
        dx * co + dz * si - shoulderCamera.offset,
        f.y +
          (f.kind === "overlord" ? 2 : 1.3) -
          p.y -
          shoulderCamera.height -
          (along + shoulderCamera.distance) * Math.tan(v.pitch),
      );
    }
    const nearest = targets.sort((a, b) => error(a) - error(b))[0];
    const aim = nearest && error(nearest) < 1.95 ? nearest : null;
    if (k === 0) {
      const x = aim
        ? aim.x - p.x - 0.54 * co
        : si * 14 + (shoulderCamera.offset - 0.54) * co;
      const z = aim
        ? aim.z - p.z - 0.54 * si
        : -co * 14 + (shoulderCamera.offset - 0.54) * si;
      this.bolt(
        p,
        i,
        Math.atan2(x, -z),
        aim
          ? Math.atan2(
              aim.y - p.y + (aim.kind === "overlord" ? 0.65 : 0),
              Math.hypot(x, z),
            )
          : v.pitch,
        36,
      );
    }
    if (k === 1) {
      for (const f of targets) if (length(p, f) <= 6) hurt(f, 86);
      w.marks.push({ owner: i, x: p.x, z: p.z, radius: 6, delay: -0.01 });
    }
    if (k === 2)
      for (let j = 0; j < 24; j++) walk(p, 0.18 * si, -0.18 * co, w.gate);
    if (k === 3) {
      p.ward = 3.5;
      for (const a of w.party)
        if (a.hp && length(a, p) < 7) a.hp = Math.min(a.max, a.hp + 25);
    }
    if (k === 4)
      w.marks.push({
        x: aim?.x ?? p.x + si * 10,
        z: aim?.z ?? p.z - co * 10,
        radius: 4,
        delay: 0.7,
        owner: i,
      });
  }
  step() {
    const w = this.world;
    if (w.result) return;
    w.time += tick;
    const live = w.party.filter((p) => !p.bot && p.hp > 0);
    if (!live.length) {
      w.result = "defeat";
      return;
    }
    const lead = live.reduce((a, b) => (a.z < b.z ? a : b));
    const targets = w.foes.filter(
      (f) => f.hp && (f.kind !== "overlord" || w.gate),
    );
    for (const [i, p] of w.party.entries()) {
      if (!p.hp) continue;
      p.cool = p.cool.map((t) => Math.max(0, t - tick));
      p.mana = Math.min(100, p.mana + tick * 6);
      p.ward = Math.max(0, p.ward - tick);
      p.hit = Math.max(0, p.hit - tick);
      p.cast = Math.max(0, p.cast - tick);
      if (!p.bot) {
        const cmd = this.inputs.get(i);
        const v =
          cmd && cmd.expires > w.time ? cmd.value : { ...rest, yaw: p.yaw };
        this.player(p, i, v);
        v.jump = false;
        v.skill = -1;
      } else if (w.engaged) {
        const dest = {
          x: clamp(lead.x + (i % 2 ? 2 : -2), 2.4),
          z: lead.z + (i < 2 ? 0.85 : 2.35),
        };
        const dist = length(dest, p);
        p.speed = 5.9;
        walk(
          p,
          dist > 0.4 ? ((dest.x - p.x) * 0.29) / dist : 0,
          dist > 0.4 ? ((dest.z - p.z) * 0.29) / dist : 0,
          w.gate,
        );
        const f = targets
          .filter((t) => t.hp && length(t, p) < 14)
          .sort((a, b) => length(a, p) - length(b, p))[0];
        p.yaw = f
          ? Math.atan2(f.x - p.x, p.z - f.z)
          : Math.atan2(dest.x - p.x, p.z - dest.z);
        if (f && !p.cool[0]) {
          p.cool[0] = 1.9 + i * 0.14;
          p.cast = 0.46;
          this.bolt(p, i, p.yaw, Math.atan2(f.y - p.y, length(p, f)), 9);
        }
      }
      const floor = elevation(p.z);
      if (p.vy || p.y > floor + 0.1) {
        p.vy -= 18 * tick;
        p.y += p.vy * tick;
        if (p.y <= floor) {
          p.y = floor;
          p.vy = 0;
        }
      } else p.y = floor;
    }
    for (const f of targets) {
      const boss = f.kind === "overlord",
        ghost = f.kind === "wisp";
      f.hit = Math.max(0, f.hit - tick);
      f.cast = Math.max(0, f.cast - tick);
      if (!w.engaged || !f.hp) continue;
      const dest = live.reduce((a, b) => (length(a, f) < length(b, f) ? a : b));
      const d = length(f, dest);
      if (d > 21 || (boss && dest.z > -31)) continue;
      f.yaw = Math.atan2(dest.x - f.x, f.z - dest.z);
      const speed =
        d > (boss ? 4 : ghost ? 7 : 2.1)
          ? (boss ? 1.78 : ghost ? 1.22 : 2.04) * tick
          : 0;
      walk(f, Math.sin(f.yaw) * speed, -Math.cos(f.yaw) * speed, w.gate);
      f.y = elevation(f.z);
      f.timer -= tick;
      if (f.timer <= 0) {
        f.timer = boss ? 1.8 : ghost ? 3 : 2.45;
        f.cast = 0.55;
        if (boss || (!ghost && d < 3)) {
          for (const a of boss ? live : [dest])
            w.marks.push({
              owner: -1,
              x: a.x,
              z: a.z,
              delay: boss ? 1.1 : 0.74,
              radius: boss ? 2.75 : 1.64,
            });
        } else
          this.bolt(f, -1, f.yaw, Math.atan2(dest.y - f.y, d), ghost ? 9 : 14);
      }
    }
    w.marks = w.marks.filter((m) => {
      if (m.delay > 0 && m.delay <= tick) {
        for (const p of m.owner < 0 ? w.party : targets)
          if (p.hp && length(p, m) < m.radius && p.y - elevation(p.z) < 0.92)
            hurt(p, m.owner < 0 ? 32 : 132);
      }
      m.delay -= tick;
      return m.delay > -0.38;
    });
    w.bolts = w.bolts.filter((b) => {
      b.life -= tick;
      for (let j = 0; j < 3; j++) {
        b.x += (b.vx * tick) / 3;
        b.z += (b.vz * tick) / 3;
        b.y += (b.vy * tick) / 3;
        if (
          b.life <= 0 ||
          b.y < elevation(b.z) ||
          Math.abs(b.x) > widthAt(b.z) ||
          (!w.gate && b.z < -30) ||
          pillars.some(([x, z, r]) => Math.hypot(b.x - x, b.z - z) < r)
        )
          return false;
        for (const f of b.owner < 0 ? w.party : targets) {
          const large = "kind" in f && f.kind === "overlord";
          if (
            !f.hp ||
            length(f, b) > (large ? 1.55 : b.owner < 0 ? 0.54 : 0.94) ||
            b.y < f.y ||
            b.y > f.y + (large ? 4.65 : 2.38)
          )
            continue;
          hurt(f, b.power);
          return false;
        }
      }
      return true;
    });
    w.gate = w.foes.slice(0, 3).every((f) => !f.hp);
    if (!w.foes[3]!.hp) w.result = "victory";
  }
}
