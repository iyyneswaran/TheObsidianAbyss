import {
  height,
  separation,
  type WorldBoss,
  type SkyFrame,
  type Wanderer,
} from "@obsidian/game-core";

export function eclipse(players: number): WorldBoss {
  const hp = players * 5000;
  return {
    hp,
    maxHp: hp,
    phase: 1,
    ends: 180000,
    attack: "meteors",
    castAt: 4300,
    pulse: 0,
    targets: [],
    radius: 3,
    damage: {},
  };
}
// Hazards lock onto positions once. Players have the whole warning interval to react.
export function resolveEclipse(f: SkyFrame, kill: (id: string) => void) {
  const b = f.boss!;
  if (!b.hp) {
    f.winner = 0;
    return;
  }
  if (f.time >= b.ends) {
    f.winner = 1;
    return;
  }
  b.phase = b.hp > b.maxHp * 0.65 ? 1 : b.hp > b.maxHp * 0.3 ? 2 : 3;
  const remaining = b.castAt - f.time;
  if (remaining <= 2050 - b.phase * 200 && !b.targets.length) {
    b.targets =
      b.attack === "meteors"
        ? f.players.filter((p) => p.hp > 0).map(({ x, z }) => ({ x, z }))
        : [{ x: 0, z: 0 }];
    b.radius =
      b.attack === "meteors"
        ? 2.55 + b.phase * 0.45
        : b.attack === "eclipse"
          ? 8
          : 18;
  }
  if (remaining > 0) return;
  for (const p of f.players) {
    if (!p.hp) continue;
    const hit =
      b.attack === "nova"
        ? p.y - height(p.x, p.z) < 0.68
        : b.attack === "eclipse"
          ? Math.hypot(p.x, p.z) > 8
          : b.targets.some((t) => separation(p, t) <= b.radius);
    if (!hit) continue;
    const amount = 28 + b.phase * 8,
      absorbed = Math.min(p.shield, amount);
    p.shield -= absorbed;
    p.hp = Math.max(0, p.hp - amount + absorbed);
    p.flash = 200;
    if (!p.hp) kill(p.id);
  }
  b.targets = [];
  b.pulse++;
  b.attack = (["meteors", "nova", "meteors", "eclipse"] as const)[b.pulse % 4]!;
  b.castAt = f.time + 5000 - b.phase * 700;
}

export function practiceAlly(p: Wanderer, b: WorldBoss, time: number) {
  const r = Math.hypot(p.x, p.z) || 1,
    ax = -p.x / r,
    az = -p.z / r;
  const danger = b.targets.length && b.attack === "meteors";
  const distance = danger
    ? 15.5
    : b.attack === "eclipse" && b.targets.length
      ? 6
      : 10;
  const seek = Math.max(-1, Math.min(1, (r - distance) * 0.75));
  return {
    action: "input" as const,
    seq: 1,
    x: ax * seek,
    z: az * seek,
    ax,
    az,
    jump: b.attack === "nova" && b.castAt - time <= 350,
    take: true,
    cast: (!p.special ? "special" : "bolt") as "special" | "bolt",
  };
}
