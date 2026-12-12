import { useCallback } from "react";
import { Link } from "react-router-dom";
import { usePhaserStage } from "../hooks/usePhaserStage";
import { useState } from "react";
import {
  proofWizards,
  proofEnemies,
  type ProofWizard,
  type ProofEnemy,
} from "../game/config/pixelProofRoster";

export function PixelProof() {
  const [error, setError] = useState(false);
  const [wizard, setWizard] = useState<ProofWizard>("fire");
  const [opponent, setOpponent] = useState<ProofEnemy>("mage");
  const fail = useCallback(() => setError(true), []);
  const load = useCallback(async () => {
    const { createPixelProof } =
      await import("../game/config/createPixelProof");
    return (parent: HTMLElement) => createPixelProof(parent, wizard, opponent);
  }, [wizard, opponent]);
  const parent = usePhaserStage(load, fail);
  return (
    <main className="pixel-proof">
      <div ref={parent} className="pixel-proof-stage" />
      <aside>
        <Link to="/">Return to lobby</Link>
        <strong>Pixel art proof · candidate</strong>
        <label>
          Wizard{" "}
          <select
            aria-label="Wizard"
            value={wizard}
            onChange={(event) => {
              setError(false);
              setWizard(event.target.value as ProofWizard);
            }}
          >
            {proofWizards.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Enemy{" "}
          <select
            aria-label="Enemy"
            value={opponent}
            onChange={(event) => {
              setError(false);
              setOpponent(event.target.value as ProofEnemy);
            }}
          >
            {proofEnemies.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <p>
          WASD move · Shift run · Space attack · Q cast · H hit · K death · R
          recover
        </p>
        {error && <p role="alert">Proof scene failed to load.</p>}
      </aside>
    </main>
  );
}
