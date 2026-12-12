import Phaser from "phaser";
import {
  wizards,
  combatEffects,
  type PixelFxAtlas,
} from "@obsidian/game-assets";
import {
  arenaBounds,
  loadouts,
  type ArenaFrame,
  type WorldPoint,
} from "@obsidian/game-core";
import { createPhaserGame } from "./config/engine";
import { preloadWizard, createWizardActor } from "./characters/player";
import { audio } from "../audio/sound";
import { preferences } from "../settings/preferences";

export function startArena(
  parent: HTMLElement,
  me: string,
  initial: ArenaFrame,
  current: () => ArenaFrame | null,
  aim: (at: WorldPoint, cast: boolean) => void,
) {
  class Shrine extends Phaser.Scene {
    private drawFrame?: (frame: ArenaFrame, delta: number) => void;
    preload() {
      this.load.image("shrine", "/twilight-shrine.png");
      const effects = new Set<string>();
      for (const wizard of new Set(initial.players.map((p) => p.wizard))) {
        preloadWizard(this, wizards[wizard]);
        for (const spell of Object.values(loadouts[wizard].abilities))
          effects.add(spell.fx);
      }
      for (const fx of effects) {
        const asset = combatEffects.get(fx)!;
        this.load.aseprite(
          asset.key,
          "/" + asset.texturePath,
          "/" + asset.metadataPath,
        );
      }
    }
    create() {
      this.add
        .image(0, 0, "shrine")
        .setOrigin(0)
        .setDisplaySize(arenaBounds.width, arenaBounds.height);
      const bars = this.add.graphics().setDepth(800);
      const actors = initial.players.map((p) => ({
        actor: createWizardActor(this, wizards[p.wizard], (y) => 100 + y, p),
        label: this.add
          .text(0, 0, "", {
            font: "bold 12px Georgia",
            stroke: "#081127",
            strokeThickness: 3,
          })
          .setOrigin(0.5, 1)
          .setDepth(805),
        x: p.x,
        y: p.y,
      }));
      if (!preferences().reducedMotion) {
        for (let i = 0; i < 38; i++) {
          const x = (i * 137) % 960,
            y = i % 2 ? 80 + ((i * 29) % 70) : 456 + ((i * 11) % 80);
          const mote = this.add.circle(x, y, 1, 0xffea96, 0.85);
          this.tweens.add({
            targets: mote,
            x: x + 18,
            y: y - 24,
            alpha: 0,
            duration: 1600 + i * 75,
            delay: i * 83,
            yoyo: true,
            repeat: -1,
          });
        }
      }
      this.input.on("pointermove", (p: Phaser.Input.Pointer) =>
        aim({ x: p.x, y: p.y }, false),
      );
      this.input.on("pointerdown", (p: Phaser.Input.Pointer) =>
        aim({ x: p.x, y: p.y }, true),
      );
      const warnings = this.add.graphics().setDepth(38);
      let last: ArenaFrame | undefined;
      this.drawFrame = (frame, delta) => {
        bars.clear();
        for (const [i, p] of frame.players.entries()) {
          const a = actors[i]!;
          const smooth =
            last?.round === frame.round ? Math.min(1, delta / 50) : 1;
          a.x += (p.x - a.x) * smooth;
          a.y += (p.y - a.y) * smooth;
          const x = Math.round(a.x),
            y = Math.round(a.y);
          a.actor.render(
            { ...p, x, y },
            !p.hp,
            !p.hp ? "death" : p.hit ? "hit" : p.cast ? "cast" : undefined,
          );
          const color = p.side ? 0xff957e : 0x75efff;
          const tag = p.id === me ? "YOU" : p.name.slice(0, 12);
          a.label
            .setText(!p.hp ? "" : Object.keys(p.effects).join(" ") || tag)
            .setPosition(x, y - 80)
            .setColor(p.side ? "#ffb399" : "#9dfaff");
          if (!p.hp) continue;
          bars
            .lineStyle(p.id === me ? 2 : 1, color, 0.9)
            .strokeEllipse(x, y, 40, 12);
          bars
            .fillStyle(0x041323, 0.95)
            .fillRoundedRect(x - 25, y - 80, 50, 7, 2);
          bars
            .fillStyle(color)
            .fillRect(x - 24, y - 79, (48 * p.hp) / loadouts[p.wizard].hp, 5);
          if (p.shield)
            bars
              .fillStyle(0xffdf92)
              .fillRect(x - 24, y - 73, (48 * p.shield) / 73, 2);
        }
        if (frame === last) return;
        last = frame;
        parent.dataset.round = String(frame.round);
        warnings.clear();
        for (const s of frame.spells) {
          if (s.warning) {
            if (s.radius)
              warnings
                .lineStyle(2, 0xffbb89, 0.95)
                .strokeCircle(s.x, s.y, s.radius)
                .fillStyle(0xff743b, 0.18)
                .fillCircle(s.x, s.y, s.radius);
            else warnings.fillStyle(0xfff5b2, 0.9).fillCircle(s.x, s.y - 23, 5);
            continue;
          }
          const key = combatEffects.get(s.fx)?.key;
          if (!key || !this.textures.exists(key)) continue;
          const atlas = this.cache.json.get(key) as PixelFxAtlas;
          const { frameSize, pivot } = atlas.meta.pixelfx;
          if (!this.anims.exists(key))
            this.anims.create({
              key,
              frames: atlas.frames.map(({ filename }) => ({
                key,
                frame: filename,
              })),
              duration: 550,
            });
          const fx = this.add
            .sprite(
              s.x,
              s.y - (s.radius ? 0 : 20),
              key,
              atlas.frames[0]!.filename,
            )
            .setDepth(710)
            .setOrigin(pivot[0] / frameSize[0], pivot[1] / frameSize[1])
            .setScale(
              s.radius ? Math.max(1, (s.radius * 2) / frameSize[0]) : 1.6,
            );
          if (/breath|flamethrower|vine-whip/.test(s.fx))
            fx.setRotation(s.angle);
          if (s.from) {
            const dx = s.x - s.from.x,
              dy = s.y - s.from.y;
            fx.setPosition(s.from.x, s.from.y - 27)
              .setRotation(Math.atan2(dy, dx))
              .setScale(Math.hypot(dx, dy) / (frameSize[0] - pivot[0]), 1);
          }
          fx.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () =>
            fx.destroy(),
          );
          fx.play(key);
          audio.cue("cast:" + s.fx, "sfx", 0, 1);
        }
      };
    }
    override update(_time: number, delta: number) {
      const f = current();
      if (f) this.drawFrame?.(f, delta);
    }
  }
  return createPhaserGame(parent, [Shrine], {}, false, true, arenaBounds);
}
