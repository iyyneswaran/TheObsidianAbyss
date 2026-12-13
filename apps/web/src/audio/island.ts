import { separation, type SkyFrame } from "@obsidian/game-core";
import type { Soundscape } from "./sound.js";

// Durations and frequencies are in seconds and Hz. Each gesture combines a
// swept fundamental, a softer overtone, filtered noise and optional bell notes.
type Patch = [
  duration: number,
  start: number,
  end: number,
  noise: number,
  gain: number,
  ...bells: number[],
];
export const effects = {
  roar: [1.05, 163, 38, 0.64, 0.56, 89, 75],
  crash: [0.72, 110, 33, 0.75, 0.52],
  tick: [0.15, 725, 650, 0, 0.29],
  begin: [0.72, 196, 294, 0.08, 0.48, 392, 587, 784],
  step: [0.11, 115, 55, 0.67, 0.19],
  jump: [0.31, 185, 630, 0.32, 0.35],
  land: [0.18, 132, 39, 0.49, 0.36],
  bolt: [0.32, 900, 140, 0.26, 0.41],
  frost: [0.55, 1820, 420, 0.38, 0.36, 1175, 1568, 1975],
  flare: [0.61, 340, 52, 0.59, 0.48],
  hit: [0.19, 228, 59, 0.54, 0.39],
  ward: [0.32, 720, 380, 0.18, 0.32, 988],
  pickup: [0.45, 460, 930, 0.04, 0.32, 784, 1175],
  relic: [0.99, 330, 660, 0.09, 0.39, 659, 988, 1318, 1976],
  storm: [1.25, 163, 66, 0.49, 0.49, 147, 110],
  burn: [0.38, 122, 49, 0.61, 0.32],
  elimination: [0.54, 224, 449, 0.16, 0.32, 587, 880],
  death: [0.75, 234, 51, 0.25, 0.45, 220, 165],
  victory: [1.5, 196, 392, 0.04, 0.45, 392, 494, 587, 784, 988],
  defeat: [1.35, 220, 73, 0.12, 0.47, 330, 294, 220, 147],
} satisfies Record<string, Patch>;
type Effect = keyof typeof effects;
export function islandBuffer(ctx: AudioContext, effect: Effect) {
  const [duration, from, to, noise, gain, ...notes] = effects[effect];
  const rate = 22050,
    buffer = ctx.createBuffer(1, Math.ceil(duration * rate), rate);
  const data = buffer.getChannelData(0);
  let seed = 707,
    wind = 0;
  for (let i = 0; i < data.length; i++) {
    const t = i / rate,
      progress = t / duration;
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    wind = wind * 0.72 + (seed / 2147483648) * 0.28;
    const phase = 2 * Math.PI * t * (from + (to - from) * progress * 0.5);
    const env = Math.min(1, t * 240) * Math.exp(-4 * progress);
    let v =
      env *
      ((Math.sin(phase) + 0.22 * Math.sin(phase * 2.01)) * (1 - noise) +
        noise * wind * 2.6);
    for (const [j, hz] of notes.entries()) {
      const age = t - (j * duration * 0.54) / notes.length;
      if (age > 0)
        v +=
          0.6 *
          Math.sin(2 * Math.PI * hz * age) *
          Math.min(1, age * 170) *
          Math.exp((-age * 8) / duration);
    }
    data[i] = Math.tanh(v * gain) * Math.min(1, (duration - t) * 80);
  }
  return buffer;
}

export function islandSounds(
  before: SkyFrame | null,
  now: SkyFrame,
  id: string,
  play: Soundscape["cue"],
) {
  if (!before || before.winner !== null || now.time <= before.time) return;
  const me = now.players.find((p) => p.id === id),
    old = before.players.find((p) => p.id === id);
  if (!me || !old) return;
  const cue = (name: Effect, dist = 0, priority = 3) =>
    play("isle:" + name, "sfx", dist, priority);
  if (now.winner !== null) {
    cue(me.team === now.winner ? "victory" : "defeat", 0, 6);
    return;
  }
  if (before.time < 0) {
    if (now.time >= 0) cue("begin");
    else if (
      now.time >= -3000 &&
      Math.ceil(-now.time / 1000) !== Math.ceil(-before.time / 1000)
    )
      cue("tick");
  }
  if (now.boss && before.boss) {
    if (now.boss.targets.length && !before.boss.targets.length) cue("roar");
    if (now.boss.pulse > before.boss.pulse) cue("crash");
  }
  if (now.radius < 82 && before.radius >= 82) cue("storm");
  const focus = me.hp
    ? me
    : (now.players.find((a) => a.hp && a.team === me.team) ??
      now.players.find((a) => a.hp) ??
      me);
  const prev = new Map(before.players.map((p) => [p.id, p]));
  const nearest = new Map<Effect, number>();
  if (me.kills > old.kills) cue("elimination");
  if (me.hp && old.hp) {
    if (me.jump > old.jump) cue("jump");
    else if (!me.jump && old.jump) cue("land");
    else if (
      !me.jump &&
      Math.hypot(me.vx, me.vz) > 1 &&
      Math.floor(now.time / 310) !== Math.floor(before.time / 310)
    )
      cue("step", 0, 1);
    if (me.relic !== old.relic) cue("relic");
    else if (
      me.spell !== old.spell ||
      me.shield > old.shield ||
      me.hp > old.hp ||
      me.boots !== old.boots
    )
      cue("pickup");
  }
  for (const p of now.players) {
    const last = prev.get(p.id);
    if (!last?.hp) continue;
    const distance = p === me ? 0 : separation(p, focus) * 33 + 125;
    if (distance >= 720) continue;
    const add = (key: Effect) =>
      nearest.set(key, Math.min(distance, nearest.get(key) ?? Infinity));
    if (p.cool > last.cool) add("bolt");
    if (p.special > last.special && p.spell) add(p.spell);
    if (!p.hp) add("death");
    else if (p.shield < last.shield) add("ward");
    else if (p.hp < last.hp) {
      if (p.flash) add("hit");
      else if (p === me) add("burn");
    }
  }
  for (const [key, d] of nearest) cue(key, d, d ? 1 : 4);
}
