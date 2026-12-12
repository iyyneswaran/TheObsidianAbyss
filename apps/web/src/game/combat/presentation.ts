import { preloadEnemyArt, createEnemySprite, animateEnemy } from "./enemyArt";
import Phaser from "phaser";
import { createCastArt } from "./castArt";
import {
  enemyArt,
  enemyArtId,
  type EnemyMotion,
  type OverlordClip,
} from "@obsidian/game-assets";
import { audio, combatCue } from "../../audio/sound";
import { preferences, gameInput, keyName } from "../../settings/preferences";
import { combatEffects, type PixelFxAtlas } from "@obsidian/game-assets";
import {
  alternatives,
  center,
  loadouts,
  type AbilitySlot,
  type CombatClass,
  type CombatEvent,
  type DungeonMap,
} from "@obsidian/game-core";
import type { OnlineConnection } from "../characters/onlineActors";

const sharedEffects = [
  "fire/fire-breath",
  "shadow/void-orb",
  "shadow/shadow-tendrils",
  "shadow/grasping-hands",
  "shadow/soul-drain",
  "shadow/dark-explosion",
  "arcane/arcane-beam",
  "arcane/mana-burst",
  "arcane/portal",
  "spawn/disintegrate",
  "spawn/summon-rise",
  "explosions/big-explosion",
];
const directional = new Set([
  "fire/fire-breath",
  "fire/flamethrower",
  "ice/frost-breath",
  "nature/vine-whip",
  "arcane/arcane-beam",
]);

export function preloadCombat(
  scene: Phaser.Scene,
  classes: Iterable<CombatClass>,
) {
  const base = import.meta.env.BASE_URL;
  scene.load.spritesheet("raid-magic", base + "assets/raid/magic.webp", {
    frameWidth: 128,
    frameHeight: 128,
  });
  const ids = new Set(sharedEffects);
  for (const wizard of classes) {
    for (const { fx } of Object.values(loadouts[wizard].abilities)) ids.add(fx);
    for (const item of alternatives)
      if (item.wizard === wizard) ids.add(item.fx);
  }
  for (const id of ids) {
    const asset = combatEffects.get(id)!;
    scene.load.aseprite(
      asset.key,
      base + asset.texturePath,
      base + asset.metadataPath,
    );
  }
  preloadEnemyArt(scene);
}

export function createCombatPresentation(
  scene: Phaser.Scene,
  map: DungeonMap,
  party: OnlineConnection,
  depthAt: (y: number) => number,
) {
  const camera = scene.cameras.main;
  const paintCast = createCastArt(scene);
  const gate = center(map.zones.find(({ kind }) => kind === "boss_gate")!);
  const warnings = scene.add.graphics().setDepth(68);
  const bars = scene.add.graphics().setDepth(89);
  const monsters = new Map<string, Phaser.GameObjects.Sprite>();
  const shots = new Map<string, Phaser.GameObjects.Sprite>();
  const effects = new Set<Phaser.GameObjects.Sprite>();
  const floats = new Set<Phaser.GameObjects.Text>();
  const tags = new Map<string, Phaser.GameObjects.Text>();
  const sigil = scene.add.graphics().setDepth(32);
  const recentHits = new Map<string, number>();
  const attacks = new Map<string, number>();
  let bossPose: { clip: OverlordClip; start: number; duration: number } = {
    clip: "idle",
    start: 0,
    duration: 0,
  };
  const bossRoles = new Set<string>();
  let lastEvent = 0;
  let renderedFx = 0;
  let lastFx = "";
  const seenEffects = new Set<string>();

  const effect = (
    id: string,
    x: number,
    y: number,
    angle = 0,
    projectile = false,
  ) => {
    const key = combatEffects.get(id)?.key;
    if (!key || !scene.textures.exists(key)) return undefined;
    const atlas = scene.cache.json.get(key) as PixelFxAtlas | undefined;
    if (!atlas?.frames.length) return undefined;
    const { frameSize, pivot } = atlas.meta.pixelfx;
    const first = projectile ? Math.floor(atlas.frames.length * 0.25) : 0;
    const sprite = scene.add
      .sprite(x, y, key, atlas.frames[first]!.filename)
      .setOrigin(pivot[0] / frameSize[0], pivot[1] / frameSize[1])
      .setScale(projectile ? 1.2 : id === "ice/frost-nova" ? 1 : 1.8)
      .setDepth(projectile ? 85 : 87);
    if (projectile || directional.has(id)) sprite.setRotation(angle);
    if (projectile) return sprite;
    if (!scene.anims.exists(key)) {
      scene.anims.create({
        key,
        frames: atlas.frames.map(({ filename }) => ({ key, frame: filename })),
        duration: Math.min(1550, Math.max(380, atlas.frames.length * 16)),
      });
    }
    if (
      effects.size >= { low: 10, medium: 20, high: 32 }[preferences().quality]
    ) {
      const oldest = effects.values().next().value;
      if (oldest) {
        effects.delete(oldest);
        oldest.destroy();
      }
    }
    effects.add(sprite);
    sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      effects.delete(sprite);
      sprite.destroy();
    });
    sprite.play(key);
    renderedFx++;
    lastFx = id;
    seenEffects.add(id);
    return sprite;
  };

  const play = (event: CombatEvent) => {
    if (event.id <= lastEvent) return;
    lastEvent = event.id;
    if (
      event.source &&
      (event.kind === "cast" ||
        (bossRoles.has(event.source) && event.kind === "impact"))
    ) {
      paintCast(
        event,
        party.world?.players.get(event.source) ??
          party.world?.combat.enemies.get(event.source),
      );
    }
    if (
      event.source &&
      ["cast", "warning", "projectile", "impact"].includes(event.kind)
    )
      attacks.set(event.source, scene.time.now + (event.duration ?? 450));
    let clip: OverlordClip | undefined;
    if (event.kind === "phase") clip = "phase";
    else if (
      event.kind === "damage" &&
      event.target &&
      bossRoles.has(event.target)
    )
      clip = "hit";
    else if (event.fx === "spawn/summon-rise" && party.world?.combat.phase)
      clip = "summon";
    else if (event.source && bossRoles.has(event.source)) {
      if (event.kind === "teleport") {
        const old = monsters.get(event.source);
        if (old && !preferences().reducedMotion) {
          const echo = scene.add
            .sprite(old.x, old.y, old.texture.key, old.frame.name)
            .setOrigin(old.originX, old.originY)
            .setScale(old.scaleX, old.scaleY)
            .setDepth(old.depth);
          scene.tweens.add({
            targets: echo,
            alpha: 0,
            duration: 230,
            onComplete: () => echo.destroy(),
          });
        }
        clip = "arrival";
      } else if (event.kind === "warning") clip = "charge";
      else if (event.fx === "arcane/arcane-beam") clip = "release";
      else if (event.fx === "shadow/soul-drain") clip = "drain";
      else if (event.kind === "projectile" || event.kind === "impact")
        clip = "projectile";
    }
    if (clip)
      bossPose = {
        clip,
        start: scene.time.now,
        duration: event.duration ?? (clip === "hit" ? 145 : 580),
      };
    if (event.kind === "death" && event.target && monsters.has(event.target)) {
      const old = monsters.get(event.target)!;
      const death = createEnemySprite(
        scene,
        String(old.getData("enemyArt")),
        event.x,
        event.y,
      ).setDepth(depthAt(event.y));
      animateEnemy(
        scene,
        death,
        String(old.getData("facing") ?? "down"),
        "death",
      );
      scene.tweens.add({
        targets: death,
        alpha: 0,
        duration: 760,
        onComplete: () => death.destroy(),
      });
    }
    const distance = Math.hypot(
      camera.midPoint.x - event.x,
      camera.midPoint.y - event.y,
    );
    const major = event.kind === "phase" || event.kind === "outcome";
    audio.cue(
      combatCue(event),
      "sfx",
      major ? 0 : distance,
      major ? 4 : event.kind === "warning" ? 3 : 1,
    );
    const prefs = preferences();
    if (
      event.kind === "damage" &&
      event.target === party.getSnapshot().playerId &&
      prefs.shake &&
      !prefs.reducedMotion &&
      !camera.shakeEffect.isRunning
    )
      camera.shake(85, 0.0014);
    if (event.fx && event.kind !== "projectile")
      effect(event.fx, event.x, event.y, event.angle);
    if (event.kind !== "damage" && event.kind !== "heal") return;
    if (event.kind === "damage" && event.target)
      recentHits.set(event.target, scene.time.now + 130);
    if (!prefs.numbers || floats.size >= 26) return;
    const healing = event.kind === "heal";
    const message = scene.add
      .text(event.x, event.y - 27, (healing ? "+" : "−") + event.amount, {
        fontFamily: "Georgia",
        fontSize: "12px",
        fontStyle: "bold",
        color: healing ? "#9ffbb9" : "#ffe4b1",
        stroke: "#160f23",
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(93);
    floats.add(message);
    scene.tweens.add({
      targets: message,
      y: message.y - (prefs.reducedMotion ? 0 : 18),
      alpha: 0,
      duration: 720,
      onComplete: () => {
        floats.delete(message);
        message.destroy();
      },
    });
  };

  const ability = (slot: AbilitySlot, pointer: Phaser.Input.Pointer) => {
    const target = camera.getWorldPoint(pointer.x, pointer.y);
    party.cast(slot, target.x, target.y);
  };
  const pointerDown = (pointer: Phaser.Input.Pointer) => {
    if (pointer.button === 0) ability("BASIC", pointer);
  };
  scene.input.on("pointerdown", pointerDown);
  let lastWorldAim: { x: number; y: number } | undefined;
  const trackAim = (pointer: Phaser.Input.Pointer) => {
    if (scene.game.canvas.matches(":hover"))
      lastWorldAim = camera.getWorldPoint(pointer.x, pointer.y);
  };
  scene.input.on("pointermove", trackAim);
  const castFromBar = (event: Event) => {
    const member = party.world?.players.get(party.getSnapshot().playerId);
    if (!member) return;
    const target = lastWorldAim ?? {
      x:
        member.x +
        (member.facing === "left" ? -80 : member.facing === "right" ? 80 : 0),
      y:
        member.y +
        (member.facing === "up" ? -80 : member.facing === "down" ? 80 : 0),
    };
    party.cast((event as CustomEvent<AbilitySlot>).detail, target.x, target.y);
  };
  window.addEventListener("raid-cast", castFromBar);
  const keyDown = (event: KeyboardEvent) => {
    if (!gameInput(event)) return;
    const key = keyName(event),
      { keys } = preferences();
    if (key === keys.interact) party.interact();
    else {
      const slot = (
        ["BASIC", "SKILL_1", "SKILL_2", "SKILL_3", "ULTIMATE"] as const
      ).find((s) => keys[s] === key);
      if (!slot) return;
      if (
        key === "Space" &&
        event.target instanceof Element &&
        event.target.closest("button,a")
      )
        return;
      ability(slot, scene.input.activePointer);
    }
    event.preventDefault();
  };
  scene.input.keyboard!.on("keydown", keyDown);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.input.off("pointermove", trackAim);
    window.removeEventListener("raid-cast", castFromBar);
    scene.input.off("pointerdown", pointerDown);
    scene.input.keyboard?.off("keydown", keyDown);
  });

  function healthBar(
    x: number,
    y: number,
    width: number,
    ratio: number,
    color: number,
  ) {
    bars
      .fillStyle(0x1b1326, 0.94)
      .fillRect(x - width / 2 - 1, y - 1, width + 2, 5);
    bars.fillStyle(color, 1).fillRect(x - width / 2, y, width * ratio, 3);
  }

  return {
    sample: () => ({
      renderedFx,
      lastFx,
      seenEffects: [...seenEffects],
      aim: camera.getWorldPoint(
        scene.input.activePointer.x,
        scene.input.activePointer.y,
      ),
    }),
    step(delta: number) {
      const world = party.world;
      if (!world?.combat) return;
      for (const event of party.combatEvents) play(event);
      const data = world.combat;
      const mix = 1 - Math.exp(-delta / 66);
      sigil.clear();
      if (data.phase) {
        const king = [...data.enemies.values()].find(
          (e) => e.kind === "overlord",
        );
        if (king) {
          const t =
            preferences().reducedMotion || preferences().quality === "low"
              ? 0
              : scene.time.now / 2600;
          for (const radius of [
            64 + data.phase * 4,
            79 + data.phase * 4,
            82 + data.phase * 4,
          ]) {
            sigil
              .lineStyle(0.8, 0xe087ff, 0.32 + data.phase * 0.13)
              .strokeEllipse(king.x, king.y, radius * 2, radius * 0.83);
          }
          for (let i = 0; i < 12; i++) {
            const a = (i * Math.PI) / 6 + t;
            const x = king.x + Math.cos(a) * 80,
              y = king.y + Math.sin(a) * 33;
            sigil
              .lineStyle(1, 0xf9aaff, 0.75)
              .strokeTriangle(x - 2, y, x + 2, y, x, y - 3);
          }
        }
      }
      warnings.clear();
      bars.clear();
      for (const [id, till] of recentHits)
        if (till <= scene.time.now) recentHits.delete(id);
      data.telegraphs.forEach((warning) => {
        if (!warning.hostile) {
          warnings
            .lineStyle(1, 0xe9c97e, 0.4)
            .strokeCircle(warning.x, warning.y, Math.min(warning.radius, 140));
          return;
        }
        if (warning.width) {
          warnings
            .lineStyle(warning.width, 0x8e275e, 0.3)
            .lineBetween(warning.fromX, warning.fromY, warning.x, warning.y);
          warnings
            .lineStyle(2, 0xff9c9e, 0.88)
            .lineBetween(warning.fromX, warning.fromY, warning.x, warning.y);
        } else {
          warnings
            .fillStyle(0x9e244f, 0.27)
            .fillCircle(warning.x, warning.y, warning.radius);
          warnings
            .lineStyle(2, 0xff929b, 0.95)
            .strokeCircle(warning.x, warning.y, warning.radius);
        }
      });
      for (const [id, sprite] of monsters) {
        if (!data.enemies.has(id)) {
          sprite.destroy();
          monsters.delete(id);
        }
      }
      data.enemies.forEach((enemy, id) => {
        let sprite = monsters.get(id);
        const boss = enemy.kind === "overlord";
        if (!sprite) {
          audio.cue(
            "enemy:" + enemy.kind,
            "sfx",
            Math.hypot(
              camera.midPoint.x - enemy.x,
              camera.midPoint.y - enemy.y,
            ),
            boss ? 4 : 1,
          );
          sprite = createEnemySprite(
            scene,
            enemy.appearance || enemy.kind,
            enemy.x,
            enemy.y,
          );
          if (boss) bossRoles.add(id);
          if (enemy.kind === "illusion") sprite.setAlpha(0.6);
          monsters.set(id, sprite);
        }
        const moved = Math.hypot(enemy.x - sprite.x, enemy.y - sprite.y);
        const smoothing = moved > 90 ? 1 : mix;
        sprite.x += (enemy.x - sprite.x) * smoothing;
        sprite.y += (enemy.y - sprite.y) * smoothing;
        let motion: EnemyMotion = enemy.moving ? "walk" : "idle";
        if ((attacks.get(id) ?? 0) > scene.time.now) motion = "attack";
        else attacks.delete(id);
        if (boss && scene.time.now - bossPose.start < bossPose.duration) {
          motion =
            bossPose.clip === "hit"
              ? "hit"
              : ["projectile", "release"].includes(bossPose.clip)
                ? "attack"
                : "cast";
        }
        if (recentHits.has(id)) motion = "hit";
        sprite.setData("facing", enemy.facing);
        animateEnemy(scene, sprite, enemy.facing, motion);
        if (enemy.statuses.includes("Frozen")) sprite.anims.pause();
        else sprite.anims.resume();
        const depth = depthAt(sprite.y);
        if (sprite.depth !== depth) sprite.setDepth(depth);
        if (recentHits.has(id)) sprite.setTint(0xffc2d5);
        else if (enemy.statuses.includes("Frozen")) sprite.setTint(0x96dbff);
        else sprite.clearTint();
        healthBar(
          sprite.x,
          sprite.y -
            enemyArt[enemyArtId(enemy.appearance || enemy.kind)].barHeight,
          boss ? 74 : 32,
          enemy.hp / enemy.maxHp,
          boss ? 0xc668c7 : 0xdc6b85,
        );
      });
      for (const [id, shot] of shots) {
        if (!data.projectiles.has(id)) {
          shot.destroy();
          shots.delete(id);
        }
      }
      data.projectiles.forEach((projectile, id) => {
        let sprite = shots.get(id);
        if (!sprite) {
          sprite = effect(
            projectile.fx,
            projectile.x,
            projectile.y,
            projectile.angle,
            true,
          );
          if (sprite) {
            shots.set(id, sprite);
            renderedFx++;
            lastFx = projectile.fx;
            seenEffects.add(projectile.fx);
          }
        }
        sprite?.setPosition(projectile.x, projectile.y - 12);
        bars
          .fillStyle(projectile.hostile ? 0xfb7bab : 0xffc280, 0.86)
          .fillCircle(projectile.x, projectile.y - 10, 2);
      });
      for (const [id, tag] of tags)
        if (world.players.get(id)?.life !== "ALIVE") {
          tag.destroy();
          tags.delete(id);
        }

      world.players.forEach((player, id) => {
        if (player.life === "DEAD" || !player.maxHp) return;
        if (recentHits.has(id))
          bars.fillStyle(0xee6963, 0.4).fillCircle(player.x, player.y - 12, 12);
        let tag = tags.get(id);
        if (!tag) {
          tag = scene.add
            .text(0, 0, "P" + (player.slot + 1), {
              fontFamily: "Georgia",
              fontSize: "8px",
              color: "#ffedb7",
              backgroundColor: "#301b41",
              padding: { x: 2, y: 0 },
            })
            .setOrigin(0.5, 1)
            .setDepth(90);
          tags.set(id, tag);
        }
        tag.setPosition(player.x, player.y - 54);
        if (player.maxHp)
          healthBar(
            player.x,
            player.y - 48,
            23,
            player.hp / player.maxHp,
            0x83d5a5,
          );
      });
      warnings
        .lineStyle(2, data.gateOpen ? 0xc891ff : 0x625176, 0.9)
        .strokeEllipse(gate.x, gate.y, 37, 23);
      if (data.gateOpen && !data.phase)
        warnings.fillStyle(0x8e55da, 0.22).fillEllipse(gate.x, gate.y, 36, 22);
    },
  };
}
