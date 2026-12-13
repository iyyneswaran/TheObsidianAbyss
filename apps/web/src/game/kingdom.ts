import Phaser from "phaser";
import { wizards } from "@obsidian/game-assets";
import {
  places,
  stops,
  locations,
  worldTime,
  type Region,
  type KingdomFrame,
  type WorldPoint,
} from "@obsidian/game-core";
import { createPhaserGame } from "./config/engine";
import { preloadWizard, createWizardActor } from "./characters/player";
import { preferences } from "../settings/preferences";

export function createKingdom(
  parent: HTMLElement,
  id: string,
  read: () => KingdomFrame | null,
  go: (point: WorldPoint) => void,
  ready: () => void,
) {
  class Village extends Phaser.Scene {
    private paint?: (f: KingdomFrame, delta: number) => void;
    preload() {
      for (const zone of ["village", "grotto", "vault", "items"])
        this.load.image(zone, "/assets/kingdom/" + zone + ".png");
      for (const wizard of Object.values(wizards)) preloadWizard(this, wizard);
    }
    create() {
      const camera = this.cameras.main;
      const items = this.textures.get("items");
      items.add("blue", 0, 887, 444, 444, 443);
      items.add("purple", 0, 1331, 444, 443, 443);
      items.add("charm", 0, 0, 444, 443, 443);
      const depth = (y: number) => 200 + Math.round(y);
      const village = this.add.image(0, 0, "village").setOrigin(0);
      const cave = this.add
        .image(0, 0, "grotto")
        .setOrigin(0)
        .setDisplaySize(836, 470)
        .setVisible(false);
      const names = (x: number, y: number, text: string, color: string) =>
        this.add
          .text(x, y, text, {
            font: "bold 12px Georgia",
            color,
            backgroundColor: "#061c26e0",
            padding: { x: 5, y: 2 },
          })
          .setOrigin(0.5, 1)
          .setDepth(1800);
      const merchants: ReturnType<typeof createWizardActor>[] = [];
      const signs = locations("village").flatMap((k) => {
        if (k === "grotto" || k === "vault") return [];
        const place = places[k];
        if ("wizard" in place)
          merchants.push(
            createWizardActor(this, wizards[place.wizard], depth, {
              x: place.x,
              y: place.y,
              facing: "down",
              moving: false,
            }),
          );
        const portal = k === "gate" || k === "arena";
        const objects: (Phaser.GameObjects.Image | Phaser.GameObjects.Text)[] =
          [];
        if (portal) {
          const sprite = this.add
            .image(place.x, place.y, "items", k === "gate" ? "blue" : "purple")
            .setDisplaySize(88, 102)
            .setOrigin(0.5, 1)
            .setDepth(depth(place.y));
          if (!preferences().reducedMotion)
            this.tweens.add({
              targets: sprite,
              alpha: 0.73,
              duration: 1100,
              repeat: -1,
              yoyo: true,
            });
          objects.push(sprite);
        }
        const tag = names(
          place.x,
          place.y - (portal ? 101 : "wizard" in place ? 70 : 45),
          place.name,
          "#ffe3a2",
        );
        tag
          .setInteractive({ useHandCursor: true })
          .on(
            "pointerdown",
            (
              _p: unknown,
              _x: number,
              _y: number,
              event: Phaser.Types.Input.EventData,
            ) => {
              event.stopPropagation();
              go(stops[k]);
            },
          );
        objects.push(tag);
        return objects;
      });
      const chest = names(416, 61, "Treasure chest", "#ffe4aa");
      const exit = names(416, 449, "Village", "#ffe4aa");
      const shadow = this.add
        .rectangle(0, 0, 1586, 992, 0x0c1443)
        .setOrigin(0)
        .setDepth(1450);
      const air = this.add.graphics().setDepth(1550);
      const circles = this.add.graphics().setDepth(70);
      const pointer = this.add.graphics().setDepth(80);
      const boosts = new Map<string, Phaser.GameObjects.Image>();
      function actor(scene: Phaser.Scene, p: KingdomFrame["players"][number]) {
        return {
          x: p.x,
          y: p.y,
          model: createWizardActor(scene, wizards[p.wizard], depth, p),
          label: names(
            p.x,
            p.y,
            p.id === id
              ? "You"
              : p.name.length > 11
                ? p.name.slice(0, 10) + "…"
                : p.name,
            p.id === id ? "#9affee" : "#fff6dc",
          ),
        };
      }
      const actors = new Map<string, ReturnType<typeof actor>>();
      let region: Region | undefined;
      this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
        const at = camera.getWorldPoint(p.x, p.y);
        go({ x: Math.round(at.x), y: Math.round(at.y) });
        pointer
          .clear()
          .lineStyle(2, 0xffedab, 0.85)
          .strokeEllipse(at.x, at.y, 26, 12)
          .setAlpha(1);
        this.tweens.add({ targets: pointer, alpha: 0, duration: 760 });
      });
      const lights = [
        [714, 169],
        [873, 169],
        [671, 830],
        [911, 830],
        [793, 368],
        [300, 458],
        [1279, 430],
        [1369, 734],
      ];
      this.paint = (frame, delta) => {
        const me = frame.players.find((p) => p.id === id);
        if (!me) return;
        const outdoors = me.zone === "village",
          time = frame.time,
          sky = worldTime(time),
          motion = !preferences().reducedMotion;
        const changed = region !== me.zone;
        if (changed) {
          if (!region) ready();
          region = me.zone;
          parent.dataset.region = region;
          village.setVisible(outdoors);
          shadow.setVisible(outdoors);
          for (const npc of merchants) npc.setVisible(outdoors);
          for (const obj of signs) obj.setVisible(outdoors);
          chest.setVisible(!outdoors);
          exit.setVisible(!outdoors);
          cave.setVisible(!outdoors);
          if (!outdoors) cave.setTexture(me.zone).setDisplaySize(836, 470);
          camera.setBounds(
            0,
            0,
            outdoors ? 1586 : 836,
            outdoors ? 992 : 470,
            true,
          );
          pointer.clear();
        }
        air.clear();
        circles.clear();
        const night = outdoors ? sky.night : 0;
        shadow.setAlpha(night * 0.44 + (sky.weather === "Rain" ? 0.17 : 0));
        if (outdoors) {
          for (const [x, y] of lights as [number, number][]) {
            for (let r = 4; r < 47; r += 7)
              air.fillStyle(0xffcb57, 0.055 * night).fillCircle(x, y, r);
          }
          if (motion) {
            const pulse = (time % 1800) / 1800;
            for (const [x, y] of [
              [793, 455],
              [228, 778],
              [142, 814],
            ] as const)
              air
                .lineStyle(1, 0xc6fcff, 0.7 * (1 - pulse))
                .strokeEllipse(x, y, 16 + 47 * pulse, 6 + 18 * pulse);
          }
        }
        if (motion && outdoors && sky.weather === "Rain") {
          air.lineStyle(1, 0xbbeafd, 0.49);
          for (let i = 0; i < 320; i++) {
            const x = (i * 83 + 1600 - (time % 16000) / 10) % 1600,
              y = (i * 127 + (time % 2000) / 2) % 1000;
            air.lineBetween(x, y, x - 3, y + 13);
          }
        } else if (
          motion &&
          (!outdoors || sky.weather === "Fireflies" || night > 0.35)
        ) {
          for (let i = 0; i < 100; i++) {
            const t = time / 1100 + i;
            air
              .fillStyle(0xffed85, 0.52 + 0.43 * Math.sin(t))
              .fillCircle(
                ((i * 97) % (outdoors ? 1586 : 836)) + 10 * Math.cos(t),
                ((i * 53) % (outdoors ? 992 : 470)) + 9 * Math.sin(t),
                1.45,
              );
          }
        }
        for (const [key, a] of actors)
          if (!frame.players.some((p) => p.id === key)) {
            a.model.destroy();
            a.label.destroy();
            boosts.get(key)?.destroy();
            boosts.delete(key);
            actors.delete(key);
          }
        for (const p of frame.players) {
          const a = actors.get(p.id) ?? actor(this, p);
          actors.set(p.id, a);
          const t = changed ? 1 : Math.min(1, delta / 48);
          a.x += (p.x - a.x) * t;
          a.y += (p.y - a.y) * t;
          const x = Math.round(a.x),
            y = Math.round(a.y);
          a.model.setVisible(true);
          a.model.render({ ...p, x, y }, false, p.fishing ? "cast" : undefined);
          a.label.setDepth(p.id === id ? 1850 : 1801).setPosition(x, y - 69);
          if (p.id === id) {
            camera.centerOn(x, y);
            circles.lineStyle(2, 0x87ffef, 0.95).strokeEllipse(x, y, 42, 13);
            parent.dataset.x = String(x);
            parent.dataset.y = String(y);
          }
          if (p.charm) {
            const star =
              boosts.get(p.id) ??
              this.add
                .image(x, y, "items", "charm")
                .setDisplaySize(23, 23)
                .setDepth(1600);
            star.setPosition(
              x + 26,
              y - 47 + (motion ? Math.sin(time / 500) * 4 : 0),
            );
            boosts.set(p.id, star);
          } else {
            boosts.get(p.id)?.destroy();
            boosts.delete(p.id);
          }
          if (p.fishing) {
            air.lineStyle(1, 0xfff4d0).lineBetween(x, y - 34, 253, 769);
            air.fillStyle(0xff7968).fillCircle(253, 769, 4);
            air.lineStyle(2, 0xbaffff, 0.84).strokeEllipse(253, 770, 22, 9);
          }
        }
      };
    }
    override update(_time: number, delta: number) {
      const f = read();
      if (f) this.paint?.(f, delta);
    }
  }
  return createPhaserGame(parent, [Village], {}, false, true, {
    width: 836,
    height: 470,
  });
}
