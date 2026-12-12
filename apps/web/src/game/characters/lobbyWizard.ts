import Phaser from "phaser";
import type { WizardClass } from "@obsidian/game-assets";
import { createWizardActor, preloadWizard } from "./player";
export function createLobbyWizard(parent: HTMLElement, wizard: WizardClass) {
  class Lobby extends Phaser.Scene {
    private actor?: ReturnType<typeof createWizardActor>;
    private castingUntil = 0;
    preload() {
      preloadWizard(this, wizard);
    }
    create() {
      this.actor = createWizardActor(
        this,
        wizard,
        () => 40,
        { x: 128, y: 310, facing: "down", moving: false },
        2,
      );
      const cast = () => {
        this.castingUntil = this.time.now + 650;
      };
      parent.addEventListener("wizard-cast", cast);
      this.events.once("shutdown", () =>
        parent.removeEventListener("wizard-cast", cast),
      );
      this.game.canvas.dataset.wizard = wizard.id;
      this.game.canvas.dataset.spritePath = wizard.spritePath;
    }
    override update(time: number) {
      this.actor?.render(
        { x: 128, y: 310, facing: "down", moving: false },
        false,
        time < this.castingUntil ? "cast" : undefined,
      );
      this.game.canvas.dataset.animation = this.actor?.animation;
      this.game.canvas.dataset.frame = String(this.actor?.frame ?? "");
    }
  }
  return new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: 256,
    height: 320,
    transparent: true,
    pixelArt: true,
    roundPixels: true,
    antialias: false,
    audio: { noAudio: true },
    scene: Lobby,
  });
}
