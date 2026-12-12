import Phaser from "phaser";
import {
  preloadArchitecture,
  createBasaltFloor,
  basaltFrame,
  placeArchitecture,
} from "../dungeon/architecture";
import {
  enemySheet,
  type ProofWizard,
  type ProofEnemy,
} from "./pixelProofRoster";

const clips = {
  idle: [0, 1],
  walk: [2, 3, 4, 3],
  run: [5, 6],
  attack: [7, 8],
  cast: [7, 9],
  hit: [10],
  death: [10, 11],
};
export function createPixelProof(
  parent: HTMLElement,
  wizard: ProofWizard = "fire",
  opponent: ProofEnemy = "mage",
) {
  const enemyLayout = enemySheet(opponent);
  const effect = {
    fire: "fire/flame-pillar",
    ice: "ice/frost-nova",
    lightning: "lightning/lightning-strike",
    earth: "nature/earth-spike",
    wind: "nature/tornado",
    healer: "holy/heal-aoe",
    defense: "holy/divine-shield",
  }[wizard];
  class Proof extends Phaser.Scene {
    private hero!: Phaser.GameObjects.Sprite;
    private enemy!: Phaser.GameObjects.Sprite;
    private spell!: Phaser.GameObjects.Sprite;
    private keys!: Record<string, Phaser.Input.Keyboard.Key>;
    private direction = 0;
    private lockedUntil = 0;
    preload() {
      preloadArchitecture(this);
      this.load.spritesheet("hero", "/assets/pixel-proof/" + wizard + ".png", {
        frameWidth: 128,
        frameHeight: 160,
      });
      this.load.spritesheet(
        "enemy",
        "/assets/pixel-proof/" + opponent + ".png",
        {
          frameWidth: enemyLayout.width,
          frameHeight: enemyLayout.height,
        },
      );
      this.load.image("stone", "/assets/pixel-proof/terrain.png");
      this.load.atlas(
        "flame",
        "/assets/fx/" + effect + ".png",
        "/assets/fx/" + effect + ".json",
      );
    }
    create() {
      const data = Array.from({ length: 12 }, (_, y) =>
        Array.from({ length: 16 }, (_, x) => {
          if (y === 0) return 8 + (x % 4);
          if (x < 2 || x > 13) return 12 + ((x + y) % 4);
          if (x === 8 && y === 5) return 5;
          const hash = ((x * 73856093) ^ (y * 19349663)) >>> 0;
          return hash % 4;
        }),
      );
      const map = this.make.tilemap({ data, tileWidth: 64, tileHeight: 64 });
      const tiles = map.addTilesetImage("stone", "stone", 64, 64)!;
      map.createLayer(0, tiles, 0, 0);
      createBasaltFloor(
        this,
        Array.from({ length: 24 }, (_, y) =>
          Array.from({ length: 32 }, (_, x) =>
            x >= 4 && x < 28 && y >= 5 && y < 23 ? basaltFrame(x, y) : -1,
          ),
        ),
      );
      for (const x of [192, 320, 704, 832])
        placeArchitecture(this, 2, x, 230, 230);
      placeArchitecture(this, 1, 512, 236, 236);
      for (const x of [184, 840]) {
        for (const y of [270, 480, 720]) placeArchitecture(this, 0, x, y, y);
        placeArchitecture(this, 4, x, 620, 620);
      }
      placeArchitecture(this, 5, 350, 280, 280);
      placeArchitecture(this, 5, 674, 280, 280);
      placeArchitecture(this, 6, 260, 670, 670);
      placeArchitecture(this, 7, 512, 305, 305);
      for (let row = 0; row < 4; row++)
        for (const [name, frames] of Object.entries(clips)) {
          this.anims.create({
            key: name + row,
            frames: frames.map((frame) => ({
              key: "hero",
              frame: row * 12 + frame,
            })),
            frameRate: name === "run" ? 10 : name === "idle" ? 3 : 7,
            repeat: ["idle", "walk", "run"].includes(name) ? -1 : 0,
          });
        }
      this.anims.create({
        key: "enemy-idle",
        frames: (enemyLayout.columns === 12 ? [0, 1] : [0, 1, 2, 1]).map(
          (frame) => ({ key: "enemy", frame }),
        ),
        frameRate: 5,
        repeat: -1,
      });
      if (opponent !== "mage") {
        const enemyClips =
          enemyLayout.columns === 12
            ? clips
            : {
                idle: [0, 1, 2, 1],
                walk: [1, 3, 2, 3],
                run: [1, 3, 2, 3],
                attack: [4, 5],
                cast: [4, 5],
                hit: [6],
                death: [6, 7],
              };
        for (let row = 0; row < enemyLayout.rows; row++)
          for (const [name, frames] of Object.entries(enemyClips))
            this.anims.create({
              key: "enemy-" + name + row,
              frames: frames.map((frame) => ({
                key: "enemy",
                frame: row * enemyLayout.columns + frame,
              })),
              frameRate: name === "idle" ? 4 : 7,
              repeat: ["idle", "walk", "run"].includes(name) ? -1 : 0,
            });
      }
      this.anims.create({
        key: "flame-cast",
        frames: this.anims.generateFrameNames("flame"),
        frameRate: 30,
        repeat: 0,
      });
      this.hero = this.add
        .sprite(440, 500, "hero")
        .setOrigin(0.5, 154 / 160)
        .play("idle0");
      this.enemy = this.add
        .sprite(680, 390, "enemy")
        .setOrigin(0.5, enemyLayout.foot / enemyLayout.height)
        .play("enemy-idle");
      this.spell = this.add
        .sprite(620, 450, "flame")
        .setOrigin(0.5, 1)
        .setVisible(false);
      this.spell.on("animationcomplete", () => this.spell.setVisible(false));
      this.keys = this.input.keyboard!.addKeys(
        "W,A,S,D,SHIFT,SPACE,Q,H,K,R",
      ) as Record<string, Phaser.Input.Keyboard.Key>;
      const resize = () => {
        const zoom = Math.max(
          1,
          Math.floor(
            Math.min(parent.clientWidth / 640, parent.clientHeight / 480),
          ),
        );
        this.cameras.main.setZoom(zoom).centerOn(512, 400).setRoundPixels(true);
      };
      this.scale.on("resize", resize);
      resize();
      this.events.once("shutdown", () => this.scale.off("resize", resize));
      this.game.canvas.dataset.proofReady = "true";
      this.game.canvas.dataset.wizard = wizard;
      this.game.canvas.dataset.opponent = opponent;
    }
    override update(time: number, delta: number) {
      if (!this.hero) return;
      const k = this.keys;
      if (Phaser.Input.Keyboard.JustDown(k.R!)) this.lockedUntil = 0;
      if (time >= this.lockedUntil) {
        const x = Number(k.D!.isDown) - Number(k.A!.isDown),
          y = Number(k.S!.isDown) - Number(k.W!.isDown);
        if (x || y) {
          this.direction = x < 0 ? 2 : x > 0 ? 3 : y < 0 ? 1 : 0;
          const speed =
            ((k.SHIFT!.isDown ? 170 : 90) * Math.min(delta, 50)) /
            1000 /
            Math.hypot(x, y);
          this.hero.x = Phaser.Math.Clamp(this.hero.x + x * speed, 180, 840);
          this.hero.y = Phaser.Math.Clamp(this.hero.y + y * speed, 240, 710);
        }
        this.hero.play(
          (x || y ? (k.SHIFT!.isDown ? "run" : "walk") : "idle") +
            this.direction,
          true,
        );
        for (const [key, clip] of [
          ["SPACE", "attack"],
          ["Q", "cast"],
          ["H", "hit"],
          ["K", "death"],
        ] as const) {
          if (Phaser.Input.Keyboard.JustDown(k[key]!)) {
            this.hero.play(clip + this.direction);
            this.lockedUntil = clip === "death" ? Infinity : time + 650;
            if (clip === "cast" || clip === "attack")
              this.spell
                .setPosition(this.hero.x + 120, this.hero.y)
                .setVisible(true)
                .play("flame-cast");
          }
        }
      }
      this.hero.setDepth(Math.round(this.hero.y));
      if (opponent !== "mage" && this.hero.anims.currentAnim) {
        const enemyClip = "enemy-" + this.hero.anims.currentAnim.key;
        if (this.enemy.anims.currentAnim?.key !== enemyClip)
          this.enemy.play(enemyClip);
      }
      this.enemy.setDepth(Math.round(this.enemy.y));
      this.spell.setDepth(Math.round(this.spell.y) + 1);
      this.game.canvas.dataset.animation = this.hero.anims.currentAnim?.key;
      this.game.canvas.dataset.frame = String(this.hero.frame.name);
      this.game.canvas.dataset.enemyAnimation =
        this.enemy.anims.currentAnim?.key;
      this.game.canvas.dataset.enemyFrame = String(this.enemy.frame.name);
    }
  }
  return new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: "#100b18",
    pixelArt: true,
    roundPixels: true,
    antialias: false,
    audio: { noAudio: true },
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: parent.clientWidth,
      height: parent.clientHeight,
    },
    scene: Proof,
  });
}
