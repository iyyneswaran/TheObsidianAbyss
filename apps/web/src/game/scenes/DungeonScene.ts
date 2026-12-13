import Phaser from "phaser";
import { wizards, type WizardClass } from "@obsidian/game-assets";
import {
  createOnlineActors,
  type OnlineConnection,
} from "../characters/onlineActors";
import { createPlayer, preloadWizard } from "../characters/player";
import {
  createCombatPresentation,
  preloadCombat,
} from "../combat/presentation";
import { sortDungeonOccluders } from "../dungeon/actorDepth";
import {
  dungeonCombatMap,
  dungeonPreviewMap,
  expeditionMap,
} from "../dungeon/assets";
import { createDungeonCamera } from "../dungeon/camera";
import { setupDungeonDebug } from "../dungeon/debug";
import { expeditionMarkers } from "../dungeon/expeditionMarkers";
import { createEnvironment } from "../dungeon/environment";
import { preloadArchitecture, decorateDungeon } from "../dungeon/architecture";
import {
  dungeonLightKey,
  loadDungeon,
  preloadDungeon,
} from "../dungeon/loadDungeon";
import type { DungeonPreviewEvents } from "../dungeon/preview";

import { preferences, gameInput, keyName } from "../../settings/preferences";
import { audio } from "../../audio/sound";
const { R } = Phaser.Input.Keyboard.KeyCodes;

export class DungeonScene extends Phaser.Scene {
  private step?: (delta: number) => void;

  constructor(
    private readonly eventsOut: DungeonPreviewEvents,
    private readonly wizard?: WizardClass,
    private readonly online?: OnlineConnection,
  ) {
    super("dungeon");
  }

  preload() {
    preloadArchitecture(this);
    this.load.on("progress", (value: number) =>
      this.eventsOut.onProgress?.(value),
    );
    this.load.once("loaderror", () =>
      this.eventsOut.onError(new Error("Dungeon asset unavailable.")),
    );
    preloadDungeon(
      this,
      this.online?.world?.dungeon === "expedition"
        ? expeditionMap
        : this.online
          ? dungeonCombatMap
          : dungeonPreviewMap,
    );
    if (this.wizard) preloadWizard(this, this.wizard);
    if (this.online) {
      const classes = new Set(
        this.online.getSnapshot().members.map(({ wizard }) => wizard),
      );
      for (const id of classes) preloadWizard(this, wizards[id]);
      preloadCombat(this, classes);
    }
  }

  create() {
    try {
      this.startDungeon();
    } catch (error) {
      this.eventsOut.onError(error);
    }
  }

  private startDungeon() {
    const asset =
      this.online?.world?.dungeon === "expedition"
        ? expeditionMap
        : this.online
          ? dungeonCombatMap
          : dungeonPreviewMap;
    const { data, tilemap, layers, tilesets } = loadDungeon(this, asset);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => tilemap.destroy());
    if (this.online && asset === dungeonCombatMap && this.eventsOut.onMap) {
      const chart = document.createElement("canvas");
      chart.width = data.width;
      chart.height = data.height;
      const ctx = chart.getContext("2d")!;
      for (let y = 0; y < data.height; y++)
        for (let x = 0; x < data.width; x++) {
          const { terrain } = data.atTile(x, y);
          if (terrain === "solid" || terrain === "void") continue;
          ctx.fillStyle = terrain === "lava" ? "#df7739" : "#9476ac";
          ctx.fillRect(x, y, 1, 1);
        }
      this.eventsOut.onMap(chart.toDataURL());
    }

    const rooms = data.zones.flatMap(({ id, kind, properties }) => {
      const { title, cameraX, cameraY } = properties;
      if (
        kind !== "room" ||
        typeof title !== "string" ||
        typeof cameraX !== "number" ||
        typeof cameraY !== "number"
      )
        return [];
      return [{ id, title, x: cameraX, y: cameraY }];
    });
    if (!rooms[0])
      throw new Error("Dungeon needs at least one room focus point.");

    const occluders =
      this.wizard || this.online
        ? sortDungeonOccluders(
            this,
            tilemap,
            layers,
            data.zones.filter((z) => z.kind === "world_zone"),
            true,
          )
        : undefined;
    const depthAt = occluders?.depthAt;
    decorateDungeon(
      this,
      data,
      depthAt ?? ((y) => 40 + (y / (data.worldHeight + 1)) * 14),
      layers.find((layer) => layer.layer.name === "Walls")!,
    );
    const player =
      this.wizard && depthAt
        ? createPlayer(
            this,
            data,
            this.wizard,
            depthAt,
            this.eventsOut.companion,
          )
        : undefined;
    const online =
      this.online && depthAt
        ? createOnlineActors(this, data, depthAt, this.online)
        : undefined;
    online?.step(0, 0, 0);
    const camera = this.cameras.main.setBounds(
      0,
      0,
      data.worldWidth,
      data.worldHeight,
    );
    const view = createDungeonCamera(
      camera,
      { width: data.worldWidth, height: data.worldHeight },
      player?.transform ?? online?.localPosition ?? rooms[0],
      player || online ? 1 : 0.5,
    );
    const keyboard = this.input.keyboard;
    if (!keyboard)
      throw new Error("Dungeon keyboard controls could not initialize.");

    const held = new Set<string>();
    const down = (e: KeyboardEvent) => {
      if (!gameInput(e)) return;
      const key = keyName(e);
      if (
        (["up", "left", "down", "right"] as const).some(
          (a) => preferences().keys[a] === key,
        ) ||
        key.startsWith("Arrow")
      ) {
        held.add(key);
        e.preventDefault();
      }
    };
    const up = (e: KeyboardEvent) => {
      held.delete(keyName(e));
    };
    const clear = () => held.clear();
    keyboard.on("keydown", down);
    keyboard.on("keyup", up);
    window.addEventListener("blur", clear);
    document.addEventListener("focusin", clear);
    const removeKeys = () => {
      keyboard.off("keydown", down);
      keyboard.off("keyup", up);
      window.removeEventListener("blur", clear);
      document.removeEventListener("focusin", clear);
    };
    this.events.once(Phaser.Scenes.Events.DESTROY, removeKeys);
    if (!player && !online) keyboard.addKey(R).on("down", () => view.reset());

    const zoom = (
      _pointer: Phaser.Input.Pointer,
      _objects: unknown,
      _dx: number,
      dy: number,
    ) => {
      if (dy) view.zoomBy(dy < 0 ? 1 : -1);
    };
    this.input.on("wheel", zoom);

    const animate = createEnvironment(
      this,
      data,
      layers,
      tilesets,
      dungeonLightKey(asset),
      occluders?.refresh,
    );
    const debug = import.meta.env.DEV
      ? setupDungeonDebug(
          this,
          data,
          camera,
          view,
          this.eventsOut.onDebug,
          this.wizard,
          player,
          online,
        )
      : undefined;

    let lastX = NaN;
    let lastY = NaN;
    let lastZoom = NaN;
    const positionCamera = () => {
      const { x, y, zoom } = view.state;
      const pixelX = Math.round(x * zoom) / zoom;
      const pixelY = Math.round(y * zoom) / zoom;
      if (pixelX === lastX && pixelY === lastY && zoom === lastZoom) return;
      camera.setZoom(zoom).centerOn(pixelX, pixelY);
      lastX = pixelX;
      lastY = pixelY;
      lastZoom = zoom;
    };
    positionCamera();
    const combat =
      this.online && depthAt
        ? createCombatPresentation(this, data, this.online, depthAt)
        : undefined;

    const updateMarkers =
      this.online && asset === expeditionMap
        ? expeditionMarkers(this, data, this.online)
        : undefined;
    let elapsed = 0;
    let lastStep = 0;
    let lastFoot = { x: NaN, y: NaN };
    let wasHazardous = false;
    let lastChart = "";
    let zone = "forsaken-entrance";
    audio.scene(zone);
    this.step = (delta) => {
      const { keys } = preferences();
      const x =
        Number(held.has(keys.right) || held.has("ArrowRight")) -
        Number(held.has(keys.left) || held.has("ArrowLeft"));
      const y =
        Number(held.has(keys.down) || held.has("ArrowDown")) -
        Number(held.has(keys.up) || held.has("ArrowUp"));
      const step = Math.min(delta, 50);
      if (player) {
        player.step({ x, y }, step);
        view.follow(player.transform, step);
      } else if (online) {
        online.step(x, y, step);
        if (online.localPosition) {
          if (
            Math.hypot(
              view.state.x - online.localPosition.x,
              view.state.y - online.localPosition.y,
            ) > 640
          )
            view.focus(online.localPosition);
          else {
            const world = this.online?.world;
            const boss =
              world?.combat?.phase &&
              [...world.combat.enemies.values()].find(
                (e) => e.kind === "overlord",
              );
            const local = online.localPosition;
            if (
              boss &&
              Math.hypot(boss.x - local.x, boss.y - local.y) < 370 &&
              world?.players.get(this.online!.getSnapshot().playerId)?.life ===
                "ALIVE"
            ) {
              view.follow(
                {
                  x: local.x * 0.14 + boss.x * 0.86,
                  y: local.y * 0.36 + boss.y * 0.64 - 24,
                },
                step,
              );
            } else view.follow(local, step);
          }
        }
      } else {
        view.pan(x, y, step);
      }
      positionCamera();
      combat?.step(step);
      elapsed += delta;
      const snapshot = this.online?.getSnapshot();
      if (snapshot?.exploration && lastChart !== snapshot.exploration) {
        const chart = JSON.parse(snapshot.exploration) as { zone: string };
        if (lastChart && zone !== chart.zone) audio.cue("gate:transition");
        zone = chart.zone;
        lastChart = snapshot.exploration;
      }
      audio.scene(snapshot?.result ? "" : snapshot?.boss ? "overlord" : zone);
      const actor = this.online?.world?.players.get(snapshot?.playerId ?? "");
      const pos = actor ?? player?.transform;
      if (pos && elapsed - lastStep > 360) {
        if (
          (x || y) &&
          Math.hypot(pos.x - lastFoot.x, pos.y - lastFoot.y) > 1 &&
          (!actor || actor.life === "ALIVE")
        )
          audio.cue("step");
        if (actor?.hazardous && !wasHazardous) audio.cue("environment:lava");
        wasHazardous = !!actor?.hazardous;
        lastStep = elapsed;
        lastFoot = { x: pos.x, y: pos.y };
      }
      animate(elapsed);
      updateMarkers?.();
      if (
        import.meta.env.DEV &&
        this.online &&
        Math.floor(elapsed / 1000) !== Math.floor((elapsed - delta) / 1000)
      ) {
        const canvas = this.game.canvas;
        canvas.dataset.objects = String(this.children.length);
        const textures = this.textures
          .getTextureKeys()
          .map((key) => this.textures.get(key));
        canvas.dataset.textures = String(textures.length);
        canvas.dataset.decodedTextureBytes = String(
          textures.reduce(
            (total, texture) =>
              total +
              texture.source.reduce(
                (sum, source) => sum + source.width * source.height * 4,
                0,
              ),
            0,
          ),
        );
        canvas.dataset.listeners = String(
          this.events
            .eventNames()
            .reduce((n, event) => n + this.events.listenerCount(event), 0),
        );
        canvas.dataset.voices = String(audio.diagnostics.voices);
        canvas.dataset.score = audio.diagnostics.score;
        canvas.dataset.patchHz = String(this.online?.updateRate ?? 0);
        canvas.dataset.inputSequence = String(actor?.acknowledged ?? 0);
        canvas.dataset.fps = String(this.game.loop.actualFps.toFixed(1));
      }
      const combatState = debug && this.online?.world?.combat;
      debug?.(
        elapsed,
        combat && combatState
          ? () => ({
              ...combat.sample(),
              projectiles: combatState.projectiles.size,
              targets: [...combatState.enemies.entries()].map(
                ([id, enemy]) => ({
                  id,
                  kind: enemy.kind,
                  appearance: enemy.appearance,
                  x: enemy.x,
                  y: enemy.y,
                  hp: enemy.hp,
                  maxHp: enemy.maxHp,
                  action: enemy.action,
                  statuses: enemy.statuses,
                  target: enemy.target,
                }),
              ),
            })
          : undefined,
      );
    };

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.online?.sendMovement(0, 0, performance.now());
      audio.leave();
      removeKeys();
      this.input.off("wheel", zoom);
      delete this.step;
    });

    if (player || online) this.eventsOut.onReady({ mode: "play" });
    else {
      this.eventsOut.onReady({
        mode: "inspect",
        rooms: rooms.map(({ id, title }) => ({ id, title })),
        focusRoom(id) {
          const room = rooms.find((entry) => entry.id === id);
          if (room) view.focus(room);
        },
      });
    }
  }

  override update(_time: number, delta: number) {
    this.step?.(delta);
  }
}
