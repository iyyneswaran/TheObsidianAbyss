import { useCallback, useState } from "react";
import type { WizardClass } from "@obsidian/game-assets";
import { usePhaserStage } from "../hooks/usePhaserStage";
export function LobbyHero({ wizard }: { wizard: WizardClass }) {
  const [error, setError] = useState(false);
  const fail = useCallback(() => setError(true), []);
  const load = useCallback(async () => {
    const { createLobbyWizard } =
      await import("../game/characters/lobbyWizard");
    return (parent: HTMLElement) => createLobbyWizard(parent, wizard);
  }, [wizard]);
  const parent = usePhaserStage(load, fail);
  return (
    <button
      type="button"
      className="lobby-hero-display wizard-sprite-stage"
      aria-label={"Cast " + wizard.name + " lobby spell"}
      onClick={() => parent.current?.dispatchEvent(new Event("wizard-cast"))}
    >
      <div ref={parent} />
      <span className="hero-action-hint">
        {error ? "Wizard preview unavailable" : "Click to channel magic"}
      </span>
    </button>
  );
}
