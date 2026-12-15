import { CompanionLink } from "./Companions";
import { Figure, Purse, Crest } from "../components/Court";
import { usePageData } from "../progression/common";
import { loadouts } from "@obsidian/game-core";
import { useEffect, useState } from "react";
import { findWizard, wizards } from "@obsidian/game-assets";

import {
  readWizardSelection,
  saveWizardSelection,
} from "../game/characters/selection";
import { Link } from "react-router-dom";

export function Landing() {
  const [previous] = useState(() => readWizardSelection(null));
  const { data } = usePageData<{
    displayName: string;
    level: number;
    wizard: string;
  }>("/profile");
  const saved = findWizard(data?.wizard ?? "");
  const wizard = previous ?? saved ?? wizards.fire;
  useEffect(() => {
    if (!previous && saved) saveWizardSelection(saved.id);
  }, [previous, saved]);
  const kit = loadouts[wizard.id];
  return (
    <main className="court-home">
      <Link className="court-profile" to="/profile" aria-label="Profile">
        <div className="court-avatar">
          <Figure id={wizard.id} portrait />
          <small>
            <span>{data?.level}</span>
          </small>
        </div>
        <div>
          <i title={"Health " + kit.hp} />
          <i title={"Mana " + kit.mp} />
          <strong>{data?.displayName}</strong>
        </div>
      </Link>
      <Purse />
      <CompanionLink />
      <Crest />
      <nav aria-label="Adventures" className="court-events">
        <h2 className="plaque">Adventures</h2>
        <Link className="gilt" to="/quests">
          Quest Board
        </Link>
        <Link className="gilt" to="/vault">
          Vault
        </Link>
        <Link className="gilt" to="/store">
          Store
        </Link>
      </nav>
      <nav aria-label="Main menu" className="court-menu">
        <Link
          className="plaque"
          to="/descent"
          state={{ wizardClassId: wizard.id }}
        >
          3D Dungeon
        </Link>
        <Link
          to="/kingdom"
          state={{ wizardClassId: wizard.id }}
          className="plaque"
        >
          Arcane Kingdom
        </Link>
        <Link
          to="/dungeon/play"
          state={{ wizardClassId: wizard.id }}
          className="plaque"
        >
          Solo exploration
        </Link>
        <Link
          to="/party"
          state={{ wizardClassId: wizard.id, dungeon: "expedition" }}
          className="plaque"
        >
          Multiplayer
        </Link>
        <Link to="/world-boss" className="plaque">
          World Boss
        </Link>
        <Link to="/royale" className="plaque">
          Wizard Battle Royale
        </Link>
        <Link to="/arena" className="plaque">
          Battle Arena
        </Link>
        <Link to="/characters" className="plaque">
          Change Wizard
        </Link>
        <Link to="/settings" className="plaque">
          Settings
        </Link>
      </nav>
      <div className="court-links">
        <Link to="/dungeon">Explore dungeon</Link>
        <Link to="/playground">Open playground</Link>
      </div>
    </main>
  );
}
