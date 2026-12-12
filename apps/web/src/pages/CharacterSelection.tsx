import { Back, Figure, Purse, Stat } from "../components/Court";
import { loadouts } from "@obsidian/game-core";
import { usePageData } from "../progression/common";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { wizards } from "@obsidian/game-assets";
import {
  readWizardSelection,
  saveWizardSelection,
  type WizardSelection,
} from "../game/characters/selection";

export function CharacterSelection() {
  const location = useLocation();
  const [selected, setSelected] = useState(() =>
    readWizardSelection(location.state),
  );
  const navigate = useNavigate();

  function enterDungeon() {
    if (selected) {
      navigate("/dungeon/play", {
        state: { wizardClassId: selected.id } satisfies WizardSelection,
      });
    }
  }

  const [role, setRole] = useState("All");
  const current = selected ?? wizards.fire,
    kit = loadouts[current.id];
  const { data } = usePageData<{ level: number }>("/profile");
  return (
    <main className="court-screen">
      <header className="select-head">
        <Back />
        <h1>Select Wizard</h1>
        <Purse />
      </header>
      <div className="select-body">
        <nav className="court-filters" aria-label="Filter by role">
          {["All", "Damage", "Control", "Support", "Tank"].map((name, i) => (
            <button
              type="button"
              className="rune"
              aria-label={name}
              title={name}
              aria-pressed={name === role}
              onClick={() => setRole(name)}
              key={name}
            >
              <span
                className="filter-mark"
                style={{
                  backgroundPosition:
                    "5.85% " + [19.6, 30.8, 41.55, 52.9, 63.8][i] + "%",
                }}
              />
            </button>
          ))}
        </nav>
        <fieldset className="court-select">
          <legend className="sr-only">Wizard class</legend>
          {Object.values(wizards)
            .filter((w) => role === "All" || w.role === role)
            .map((w) => (
              <label title={w.name} key={w.id}>
                <input
                  type="radio"
                  className="sr-only"
                  name="wizard"
                  aria-label={w.name}
                  value={w.id}
                  checked={selected?.id === w.id}
                  onChange={() => {
                    setSelected(w);
                    saveWizardSelection(w.id);
                  }}
                />
                <Figure id={w.id} portrait />
              </label>
            ))}
        </fieldset>
        <Figure id={current.id} />
        <section className="wizard-details">
          <h2>{current.name}</h2>
          <p>
            {current.role} <span>Lv. {data?.level}</span>
          </p>
          <hr />
          {current.description}
          <p className="wizard-skill">{kit.abilities.ULTIMATE.name}</p>
          <Stat label="Health" value={kit.hp} max={200} />
          <Stat label="Mana" value={kit.mp} max={180} />
          <Stat
            label="Basic damage"
            value={kit.abilities.BASIC.damage ?? 0}
            max={32}
          />
          <Stat
            label="Spell range"
            value={kit.abilities.BASIC.range}
            max={350}
          />
        </section>
      </div>
      <footer className="court-actions">
        <Link to="/">Return to lobby</Link>
        <button className="plaque" disabled={!selected} onClick={enterDungeon}>
          Enter Dungeon
        </button>
        <button
          disabled={!selected}
          onClick={() =>
            selected &&
            navigate("/party", { state: { wizardClassId: selected.id } })
          }
        >
          Play Online
        </button>
      </footer>
    </main>
  );
}
