import { useEffect, useRef, useState } from "react";
import { wizards } from "@obsidian/game-assets";
import { type ExpeditionView } from "@obsidian/game-core";
import { party, type PartySnapshot } from "../multiplayer/party";
import { usePageData, type Balance } from "../progression/common";

export function ResourceBar({
  label,
  value,
  max,
  id,
}: {
  label: string;
  value: number;
  max: number;
  id?: string | undefined;
}) {
  const percent = Math.min(100, (100 * value) / Math.max(1, max));
  return (
    <div
      className={"raid-meter meter-" + label.toLowerCase()}
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      data-testid={id}
      data-value={value}
      data-max={max}
    >
      <i style={{ width: percent + "%" }} />
      <span>
        {value.toLocaleString()} / {max.toLocaleString()}
        {label === "Boss HP" && " (" + percent.toFixed(1) + "%)"}
      </span>
    </div>
  );
}

export function RaidRoster({ session }: { session: PartySnapshot }) {
  return (
    <ul className="raid-roster" aria-label="Team roster">
      {session.members.map((m) => (
        <li key={m.id} data-testid="party-member">
          <div className="portrait">
            <img
              src={"/assets/wizards-v2/" + m.wizard + "-portrait.png"}
              alt={wizards[m.wizard].name}
            />
          </div>
          <div className="raid-member">
            <div className="member-title">
              <strong>{wizards[m.wizard].name}</strong>
              <small>
                {m.id === session.leaderId ? "Host" : "P" + (m.slot + 1)}
              </small>
            </div>
            <p title={m.name}>
              {m.name} {m.id === session.playerId ? "· You" : ""}{" "}
              {m.connection !== "CONNECTED"
                ? "· Disconnected"
                : m.life === "DEAD"
                  ? "· Fallen"
                  : ""}
            </p>
            <ResourceBar
              label="HP"
              value={m.hp}
              max={m.maxHp}
              id={m.id === session.playerId ? "local-hp" : undefined}
            />
            <ResourceBar
              label="MP"
              value={m.mp}
              max={m.maxMp}
              id={m.id === session.playerId ? "local-mp" : undefined}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function RaidProgress({ settlement }: { settlement: string }) {
  const { data } = usePageData<{
    level: number;
    levelXp: number;
    levelTarget: number;
    wallet: Balance;
  }>("/profile", settlement === "SAVING" ? 2000 : 30000);
  return (
    <>
      <div className="raid-wallet" aria-label="Wallet">
        <span title="Coins">
          <i className="coin" /> {data?.wallet.coins.toLocaleString() ?? "—"}
        </span>
        <span title="Gems">
          <i className="gem" /> {data?.wallet.gems.toLocaleString() ?? "—"}
        </span>
      </div>
      <div className="raid-xp" aria-label="Experience">
        <b>{data ? "Lv. " + data.level : "Level —"}</b>
        <div>
          <i
            style={{
              width:
                (data
                  ? (100 * data.levelXp) / Math.max(1, data.levelTarget)
                  : 0) + "%",
            }}
          />
          <span>
            {data
              ? "XP " +
                data.levelXp.toLocaleString() +
                " / " +
                data.levelTarget.toLocaleString()
              : "Progression unavailable"}
          </span>
        </div>
      </div>
    </>
  );
}

export function RaidChat({ session }: { session: PartySnapshot }) {
  const [tab, setTab] = useState<"Party" | "System">("Party");
  const [draft, setDraft] = useState("");
  const input = useRef<HTMLInputElement>(null),
    log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.key === "Enter" &&
        !(
          e.target instanceof Element &&
          e.target.closest("input,textarea,select,button,a,dialog")
        ) &&
        !document.querySelector("dialog[open],[aria-modal=true]")
      ) {
        e.preventDefault();
        setTab("Party");
        input.current?.focus();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [session.chat, tab, session.chatNotice]);
  return (
    <section className="raid-chat raid-frame" aria-label="Team chat">
      <div className="chat-tabs">
        {(["Party", "System"] as const).map((t) => (
          <button key={t} aria-pressed={t === tab} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      <div className="chat-log" ref={log} role="log">
        {tab === "Party" ? (
          <>
            {session.chat.length === 0 && (
              <p>Private channel · {session.code}</p>
            )}
            {session.chat.map((m) => (
              <p key={m.id}>
                <b
                  style={{
                    color: ["#ff9479", "#8dcfff", "#edce7b", "#94efbb"][m.slot],
                  }}
                >
                  {m.name}
                </b>{" "}
                {m.text}
              </p>
            ))}
            {session.chatNotice && <p>{session.chatNotice}</p>}
          </>
        ) : (
          <>
            <p>
              Team {session.code} · {session.connection}
            </p>
            <p>
              {session.encounter} · {session.cleared} encounters cleared
            </p>
          </>
        )}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (draft.trim()) {
            party.say(draft.trim());
            setDraft("");
          }
          input.current?.blur();
        }}
      >
        <input
          ref={input}
          aria-label="Party message"
          placeholder="Enter to chat…"
          maxLength={240}
          value={draft}
          onFocus={() => setTab("Party")}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              input.current?.blur();
            }
          }}
        />
        <button
          aria-label="Send party message"
          disabled={!draft.trim() || session.connection !== "connected"}
        >
          Send
        </button>
      </form>
    </section>
  );
}

export function RaidObjectives({ session }: { session: PartySnapshot }) {
  const chart: ExpeditionView | null = session.exploration
    ? JSON.parse(session.exploration)
    : null;
  const objectives = chart?.objectives ?? [
    {
      id: "clear",
      title: "Clear the three chambers",
      done: session.cleared >= 3,
    },
    {
      id: "gate",
      title: "Enter the Shadow Throne",
      done: !!session.boss || !!session.result,
    },
    {
      id: "win",
      title: "Defeat the Shadow Overlord",
      done: session.result?.outcome === "VICTORY",
    },
  ];
  return (
    <section
      className="raid-objectives raid-frame"
      aria-label="Expedition objectives"
    >
      <h2>Expedition objectives</h2>
      <ul>
        {objectives.map((o) => (
          <li key={o.id}>
            <i aria-label={o.done ? "Complete" : "Open"}>
              {o.done ? "✓" : "◇"}
            </i>
            {o.title}
          </li>
        ))}
      </ul>
      <footer>
        {session.cleared} / {chart?.total ?? 3} encounters cleared
      </footer>
    </section>
  );
}
