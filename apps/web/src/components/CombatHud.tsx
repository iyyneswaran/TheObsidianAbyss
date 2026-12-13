import { useEffect, useState } from "react";
import { api } from "../progression/api";
import { usePageData } from "../progression/common";
import {
  abilitySlots,
  equippedAbilities,
  type RunResult,
} from "@obsidian/game-core";
import { Link } from "react-router-dom";
import { wizards } from "@obsidian/game-assets";
import type { PartySnapshot } from "../multiplayer/party";

import { preferences } from "../settings/preferences";
const bossPhases = ["", "The Watcher", "The Summoner", "Eclipse"];

import { iconStyle } from "./courtArt";
import { ResourceBar } from "./RaidPanels";
export function CombatHud({
  session,
  watch,
  onWatch,
}: {
  session: PartySnapshot;
  watch: string;
  onWatch(id: string): void;
}) {
  const member = session.members.find(({ id }) => id === session.playerId);
  const local = session.local;
  if (!member || !local) return null;
  const { boss } = session;
  const abilities = equippedAbilities(member.wizard, local.equipment);
  const dead = member.life === "DEAD";
  const options = session.members.filter(
    ({ life, connection }) => life === "ALIVE" && connection === "CONNECTED",
  );
  const watching = options.find(({ id }) => id === watch)?.id ?? options[0]?.id;
  return (
    <section aria-label="Combat controls">
      {boss && (
        <header
          className="raid-boss"
          data-testid="boss-hud"
          data-phase={boss.phase}
        >
          <h2>
            <span aria-hidden="true">♛</span> Shadow Overlord
          </h2>
          <ResourceBar
            label="Boss HP"
            value={boss.hp}
            max={boss.maxHp}
            id="boss-health"
          />
          <small>
            Phase {boss.phase} · {bossPhases[boss.phase]}
          </small>
          {!!boss.warnings && (
            <p data-testid="boss-warning">Attack incoming · Move clear</p>
          )}
        </header>
      )}
      <div className="raid-actions">
        {dead ? (
          <div data-testid="spectator-mode">
            <p className="font-serif text-xl text-rose-200">
              Your wizard has fallen
            </p>
            <div
              className="mt-2 flex flex-wrap gap-2"
              aria-label="Spectate teammates"
            >
              {options.map((player) => (
                <button
                  key={player.id}
                  className="action text-xs"
                  aria-pressed={player.id === watching}
                  onClick={() => onWatch(player.id)}
                >
                  Watch {player.name}
                </button>
              ))}
              {options.length === 0 && (
                <p className="text-xs text-slate-300">
                  Waiting for a surviving teammate to reconnect.
                </p>
              )}
            </div>
          </div>
        ) : (
          <ul
            className="raid-hotbar"
            aria-label={wizards[member.wizard].name + " abilities"}
            data-testid="ability-bar"
          >
            {abilitySlots.map((slot, i) => {
              const ability = abilities[slot];
              const remaining = (local.cooldowns[slot] ?? 0) / 10;
              const depleted = ability.mana > local.mp;
              return (
                <li
                  key={slot}
                  className="raid-skill"
                  title={ability.name + " · " + ability.mana + " MP"}
                  data-testid="ability-slot"
                  data-slot={slot}
                  data-cooldown={remaining}
                  data-depleted={depleted}
                >
                  <button
                    type="button"
                    aria-label={ability.name}
                    onClick={() =>
                      window.dispatchEvent(
                        new CustomEvent("raid-cast", { detail: slot }),
                      )
                    }
                  >
                    <i
                      className="skill-art"
                      style={iconStyle(member.wizard, i)}
                    />
                    <span className="skill-name">{ability.name}</span>
                    {remaining > 0 && (
                      <span className="skill-cooling">
                        {remaining.toFixed(1)}s
                      </span>
                    )}
                    <kbd>
                      {slot === "BASIC" && preferences().keys.BASIC === "Space"
                        ? "LMB"
                        : preferences().keys[slot]}
                    </kbd>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-2 text-xs text-slate-300">
          {session.gateOpen && !boss ? " · Press G at the shadow gate" : ""}
          {local.statuses && (
            <span className="ml-2 text-[#d0bdff]" data-testid="local-status">
              {local.statuses}
            </span>
          )}
          {session.castError && (
            <span
              className="ml-2 text-rose-200"
              role="status"
              data-testid="cast-feedback"
            >
              {session.castError}
            </span>
          )}
        </p>
      </div>
    </section>
  );
}

function Spoils({ id }: { id: string }) {
  const { data, error } = usePageData<{
    runs: {
      egg: boolean;
      runId: string;
      coins: number;
      gems: number;
      xp: number;
    }[];
  }>("/wallet");
  const earned = data?.runs.find((run) => run.runId === id);
  if (!earned)
    return (
      <p>
        {error ||
          (data ? "See your profile for reward history." : "Loading rewards…")}
      </p>
    );
  return (
    <>
      {earned.egg && (
        <p role="status">
          Rare egg found! Hatch it in the Companion Sanctuary.
        </p>
      )}
      <div className="court-rewards">
        {(
          [
            ["coins", "coin", "Coins", "Unlock new skills"],
            ["xp", "prism", "Experience", "Advance your level"],
            ["gems", "gem", "Gems", "Unlock ultimate spells"],
          ] as const
        ).map(([key, icon, title, detail]) => (
          <article key={key} className="gilt">
            <div className="rune">
              <span>
                <img
                  src={
                    icon === "prism"
                      ? "/assets/court/prism.svg"
                      : "/assets/raid/" + icon + ".webp"
                  }
                  alt=""
                />
              </span>
            </div>
            <h4>
              {title} × {earned[key]}
            </h4>
            <p>{detail}</p>
          </article>
        ))}
      </div>
    </>
  );
}

// A room can close before its last state patch reaches the client. Only an
// account history entry matching this run may confirm a pending settlement.
function useSettlement(runId: string, live: string) {
  const [confirmed, setConfirmed] = useState("");
  useEffect(() => {
    if (live !== "PENDING" || confirmed === runId) return;
    let active = true;
    let attempts = 0;
    let timer = window.setTimeout(check, 3000);
    async function check() {
      try {
        const history = await api<{ runs: { runId: string }[] }>("/wallet");
        if (active && history.runs.some((r) => r.runId === runId)) {
          setConfirmed(runId);
          return;
        }
      } catch {
        // The normal server update still has authority during a network interruption.
      }
      if (active && ++attempts < 12) timer = window.setTimeout(check, 4000);
    }
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [confirmed, live, runId]);
  return confirmed === runId ? "SETTLED" : live;
}
export function RunSummary({
  result,
  settlement: live,
  onReturn,
}: {
  result: RunResult;
  settlement: string;
  onReturn(): void;
}) {
  const settlement = useSettlement(result.id, live);
  const win = result.outcome === "VICTORY";
  const allSurvived = result.participants.every((p) => p.status === "Survived");
  const duration = Math.floor(result.durationMs / 1000);
  return (
    <section
      className="summary-overlay"
      data-testid="run-result"
      data-outcome={result.outcome}
      data-run-id={result.id}
    >
      <div className="court-result gilt">
        <h2 className="plaque">{win ? "Victory" : "Defeat"}</h2>
        <div
          className="stars"
          aria-hidden
          title={
            win
              ? "Victory earns two stars. Keep everyone alive for a third."
              : undefined
          }
        >
          {[0, 1, 2].map((i) => (
            <i key={i} className={win && (i < 2 || allSurvived) ? "lit" : ""} />
          ))}
        </div>
        <hr />
        <h3>Rewards</h3>
        {settlement === "SETTLED" && <Spoils id={result.id} />}
        <p className="mt-2 text-sm text-slate-200">
          {win ? "The Shadow Overlord fell." : "The Shadow Overlord endures."} ·{" "}
          {result.monsters} monsters defeated · {Math.floor(duration / 60)}m{" "}
          {duration % 60}s
        </p>
        <ul className="my-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {result.participants.map((player) => (
            <li
              key={player.id}
              className="rounded border border-iris/30 bg-[#171728] px-3 py-2 text-sm"
              data-testid="result-participant"
            >
              <p className="font-semibold">
                {player.name} · {player.status}
              </p>
              <p className="text-xs text-iris">{wizards[player.wizard].name}</p>
              <p className="mt-1 text-xs text-slate-300">
                {player.damage} damage · {player.healing} healing
              </p>
            </li>
          ))}
        </ul>

        {settlement && (
          <p
            className="mt-3 text-sm text-slate-200"
            data-testid="settlement"
            data-status={settlement}
          >
            {settlement === "SETTLED" ? (
              <>
                Progression saved.{" "}
                <Link className="text-gold underline" to="/profile">
                  Open profile
                </Link>
              </>
            ) : (
              "Saving dungeon progression…"
            )}
          </p>
        )}
      </div>
      <button
        className="plaque"
        aria-label="Return to Private Teams"
        onClick={onReturn}
      >
        Continue
      </button>
    </section>
  );
}
