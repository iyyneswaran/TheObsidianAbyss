import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { wizards, type WizardClassId } from "@obsidian/game-assets";
import {
  abilitySlots,
  loadouts,
  type AbilitySlot,
  type ArenaFrame,
  type WorldPoint,
} from "@obsidian/game-core";
import type { ArenaLobby, ArenaCommand } from "@obsidian/shared/coop";
import { connectArena } from "../multiplayer/party";
import { Figure, Back } from "../components/Court";
import { iconStyle } from "../components/courtArt";
import { readWizardSelection } from "../game/characters/selection";
import { usePhaserStage } from "../hooks/usePhaserStage";
import { gameInput, preferences, keyName } from "../settings/preferences";

type Connection = Awaited<ReturnType<typeof connectArena>>;
const modes = { 2: "Duo", 4: "Squad" } as const;
function CodeForm({
  challenge = false,
  onSubmit,
}: {
  challenge?: boolean;
  onSubmit: (code: string) => void;
}) {
  const [code, setCode] = useState("");
  const label = challenge ? "Challenge code" : "Team code";
  return (
    <form
      className="arena-code"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(code);
      }}
    >
      <input
        aria-label={label}
        placeholder={label}
        value={code}
        autoComplete="off"
        maxLength={6}
        onChange={(e) => setCode(e.target.value.trim().toUpperCase())}
      />
      <button disabled={code.length !== 6}>
        {challenge ? "Challenge" : "Join team"}
      </button>
    </form>
  );
}

export function Arena() {
  const [room, setRoom] = useState<Connection | null>(null);
  const [lobby, setLobby] = useState<ArenaLobby | null>(null);
  const [frame, setFrame] = useState<ArenaFrame | null>(null);
  const [notice, setNotice] = useState("");
  const [wizard, setWizard] = useState<WizardClassId>(
    () => readWizardSelection(null)?.id ?? "fire",
  );
  const [size, setSize] = useState<2 | 4>(2);
  const current = useRef<ArenaFrame | null>(null);
  const serial = useRef(0);
  useEffect(() => {
    let active = true,
      connection: Connection | undefined;
    const timer = setTimeout(() => {
      // Load the renderer while the team forms, before the round clock starts.
      void import("../game/arena").catch(() => undefined);
      void connectArena()
        .then((r) => {
          if (!active) {
            void r.leave();
            return;
          }
          connection = r;
          r.onMessage("notice", (s: string) => setNotice(s));
          r.onMessage("lobby", (state: ArenaLobby | null) => {
            setLobby(state);
            setNotice("");
            if (state?.queue !== "battle") {
              current.current = null;
              setFrame(null);
            }
          });
          r.onMessage("frame", (f: ArenaFrame) => {
            current.current = f;
            setFrame(f);
          });
          r.onLeave(() => {
            if (active) {
              setRoom(null);
              setLobby(null);
              setFrame(null);
              setNotice("Connection lost. Return home to rejoin the arena.");
            }
          });
          setRoom(r);
        })
        .catch((e: unknown) => {
          if (active)
            setNotice(
              e instanceof Error ? e.message : "Could not reach the arena.",
            );
        });
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
      void connection?.leave();
    };
  }, []);
  function send(cmd: ArenaCommand) {
    setNotice("");
    room?.send("team", cmd);
  }
  if (room && lobby && frame)
    return <Battle {...{ room, lobby, frame, current, serial }} />;
  const self = lobby?.members.find((m) => m.id === lobby.me);
  const selected = self?.wizard ?? wizard;
  const captain = lobby?.members[0]?.id === lobby?.me;
  const full = lobby?.members.length === lobby?.size;
  const open = !lobby || lobby.queue === "open";
  return (
    <main className="arena-hall">
      <header>
        <Back />
        <div>
          <small>Battle Arena</small>
          <h1>Twilight Shrine Village</h1>
        </div>
      </header>
      <div className="arena-layout">
        <section className="arena-panel gilt">
          <h2>
            {lobby
              ? modes[lobby.size] +
                " · " +
                lobby.members.length +
                " / " +
                lobby.size
              : "Select your wizard"}
          </h2>
          {lobby && (
            <>
              <p>
                Team invite <strong data-testid="invite">{lobby.code}</strong>
              </p>
              <ol>
                {lobby.members.map((m, i) => (
                  <li key={m.id}>
                    <Figure id={m.wizard} portrait />
                    <span>
                      {m.name}
                      {m.id === lobby.me ? " · You" : ""}
                      <small>
                        {wizards[m.wizard].name}
                        {i === 0 ? " · Captain" : ""}
                      </small>
                    </span>
                  </li>
                ))}
              </ol>
            </>
          )}
          <div className="arena-picks">
            {Object.values(wizards).map((w) => (
              <button
                key={w.id}
                type="button"
                disabled={
                  !open ||
                  lobby?.members.some(
                    (m) => m.wizard === w.id && m.id !== lobby.me,
                  )
                }
                aria-label={w.name}
                title={w.name}
                aria-pressed={selected === w.id}
                onClick={() => {
                  setWizard(w.id);
                  setNotice("");
                  if (lobby) send({ action: "wizard", wizard: w.id });
                }}
              >
                <Figure id={w.id} portrait />
              </button>
            ))}
          </div>
          <p>One of each class per team · Default spells</p>
        </section>
        <div className="arena-hero">
          <Figure id={selected} />
          <h2 className="plaque">{wizards[selected].name}</h2>
        </div>
        <section className="arena-panel gilt">
          {!lobby ? (
            <>
              <h2>Form a team</h2>
              <div className="arena-modes">
                {([2, 4] as const).map((n) => (
                  <button
                    key={n}
                    aria-pressed={size === n}
                    onClick={() => setSize(n)}
                  >
                    {modes[n]}
                    <small>
                      {n}v{n}
                    </small>
                  </button>
                ))}
              </div>
              <button
                className="plaque"
                disabled={!room}
                onClick={() => send({ action: "create", size, wizard })}
              >
                {!room && !notice ? "Connecting…" : "Create " + modes[size]}
              </button>
              <p>Have a teammate’s invite?</p>
              <CodeForm
                onSubmit={(code) => send({ action: "join", code, wizard })}
              />
            </>
          ) : (
            <>
              <h2>
                {lobby.queue === "auto"
                  ? "Finding opponents"
                  : lobby.queue === "private"
                    ? "Private challenge"
                    : "Matchmaking"}
              </h2>
              {!full ? (
                <p>
                  Share the team invite with {lobby.size - lobby.members.length}{" "}
                  more{" "}
                  {lobby.size - lobby.members.length === 1
                    ? "wizard"
                    : "wizards"}
                  .
                </p>
              ) : lobby.queue === "private" ? (
                <p>
                  Give the opposing captain this challenge code{" "}
                  <strong data-testid="challenge">{lobby.challenge}</strong>
                </p>
              ) : lobby.queue === "auto" ? (
                <p>Searching for another {modes[lobby.size].toLowerCase()}…</p>
              ) : !captain ? (
                <p>Waiting for your captain to find a match.</p>
              ) : null}
              {captain &&
                (open ? (
                  <fieldset disabled={!full}>
                    <button
                      className="plaque"
                      onClick={() => send({ action: "find" })}
                    >
                      Find match
                    </button>
                    <button
                      className="plaque"
                      onClick={() => send({ action: "host" })}
                    >
                      Host challenge
                    </button>
                    <CodeForm
                      challenge
                      onSubmit={(code) => send({ action: "challenge", code })}
                    />
                  </fieldset>
                ) : (
                  <button
                    className="plaque"
                    onClick={() => send({ action: "cancel" })}
                  >
                    Cancel search
                  </button>
                ))}
              <button onClick={() => send({ action: "leave" })}>
                Leave team
              </button>
            </>
          )}
          {notice && <p role="alert">{notice}</p>}
        </section>
      </div>
      <footer>
        Best of five <b>·</b> One life per round <b>·</b> First to three wins
      </footer>
    </main>
  );
}
type Cell<T> = { current: T };
function Battle({
  room,
  lobby,
  frame,
  current,
  serial,
}: {
  room: Connection;
  lobby: ArenaLobby;
  frame: ArenaFrame;
  current: Cell<ArenaFrame | null>;
  serial: Cell<number>;
}) {
  const me = lobby.me;
  const local = frame.players.find((p) => p.id === me)!;
  const kit = loadouts[local.wizard];
  const keys = preferences().keys;
  const pointer = useRef<WorldPoint | null>(null);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const cast = useCallback(
    (slot: AbilitySlot) => {
      const f = current.current;
      if (f?.phase !== "fight") return;
      const p = f.players.find((a) => a.id === me);
      if (!p?.hp) return;
      const at =
        pointer.current ??
        f.players.find((a) => a.side !== p.side && a.hp) ??
        p;
      room.send("cast", {
        slot,
        x: Math.max(0, at.x),
        y: Math.max(0, at.y),
        sequence: ++serial.current,
      });
    },
    [current, me, room, serial],
  );
  const load = useCallback(async () => {
    const { startArena } = await import("../game/arena");
    return (parent: HTMLElement) =>
      startArena(
        parent,
        me,
        current.current!,
        () => current.current,
        (point, attack) => {
          pointer.current = point;
          if (attack) cast("BASIC");
        },
      );
  }, [current, me, cast]);
  const fail = useCallback(
    () => setError("Could not load battlefield art."),
    [],
  );
  const parent = usePhaserStage(load, fail);
  useEffect(() => {
    const held = new Set<string>();
    function down(e: KeyboardEvent) {
      if (!gameInput(e)) return;
      const key = keyName(e);
      held.add(key);
      const slot = abilitySlots.find((s) => keys[s] === key);
      if (slot) {
        e.preventDefault();
        cast(slot);
      }
      if (key === "Escape") setConfirm((v) => !v);
    }
    function up(e: KeyboardEvent) {
      held.delete(keyName(e));
    }
    function clear() {
      held.clear();
    }
    const pressed = (key: string, arrow: string) =>
      Number(held.has(key) || held.has(arrow));
    const timer = setInterval(() => {
      if (current.current?.phase !== "fight") return;
      const horizontal =
        pressed(keys.right, "ArrowRight") - pressed(keys.left, "ArrowLeft");
      const vertical =
        pressed(keys.down, "ArrowDown") - pressed(keys.up, "ArrowUp");
      room.send("move", { horizontal, vertical, sequence: ++serial.current });
      if (held.has(keys.BASIC)) cast("BASIC");
    }, 70);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    return () => {
      clearInterval(timer);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
    };
  }, [cast, keys, room, current, serial]);
  const over = frame.phase === "over";
  const result =
    frame.winner === null
      ? "Draw"
      : frame.winner === local.side
        ? over
          ? "Victory"
          : "Round won"
        : over
          ? "Defeat"
          : "Round lost";
  return (
    <main className="arena-game">
      <div className="arena-stage" ref={parent} />
      <div className="arena-score gilt">
        <b>Moon {frame.score[0]}</b>
        <span>
          Round {frame.round}
          <small>
            {frame.phase === "fight"
              ? Math.ceil(frame.remaining / 1000) + "s"
              : modes[lobby.size]}
          </small>
        </span>
        <b>{frame.score[1]} Sun</b>
      </div>
      <div className="arena-status" data-testid="arena-status">
        {local.side ? "Sun" : "Moon"} · {Math.ceil(local.hp)} HP ·{" "}
        {Math.floor(local.mp)} MP
      </div>
      {!over && (
        <button className="arena-exit" onClick={() => setConfirm(!confirm)}>
          Leave
        </button>
      )}
      {confirm && !over && (
        <div className="arena-dialog arena-panel gilt">
          <h2>Leave the match?</h2>
          <p>You’ll forfeit your seat for the rest of this match.</p>
          <button onClick={() => setConfirm(false)}>Stay</button>
          <button onClick={() => room.send("team", { action: "leave" })}>
            Leave match
          </button>
        </div>
      )}
      {!confirm && !over && (
        <div className="arena-banner">
          {error ||
            (frame.phase === "prepare"
              ? "Get ready · " + Math.ceil(frame.remaining / 1000)
              : frame.phase === "break"
                ? result
                : !local.hp
                  ? "Eliminated · Spectating"
                  : "")}
        </div>
      )}
      {over ? (
        <section className="arena-dialog arena-panel gilt">
          <h2>{result}</h2>
          <p>
            Moon {frame.score[0]} &nbsp; · &nbsp; {frame.score[1]} Sun
          </p>
          <button
            className="plaque"
            onClick={() => room.send("team", { action: "return" })}
          >
            Return to team
          </button>
          <Link to="/">Home</Link>
        </section>
      ) : (
        <div className="arena-belt">
          {abilitySlots.map((slot, i) => {
            const spell = kit.abilities[slot],
              cool = local.cooldowns[slot] ?? 0;
            return (
              <button
                key={slot}
                aria-label={spell.name}
                title={spell.name + " · " + spell.mana + " MP"}
                disabled={
                  !local.hp ||
                  frame.phase !== "fight" ||
                  cool > 0 ||
                  local.mp < spell.mana
                }
                onClick={() => cast(slot)}
              >
                <span
                  className="skill-art"
                  style={iconStyle(local.wizard, i)}
                />
                <kbd>{cool ? Math.ceil(cool / 1000) : keys[slot]}</kbd>
              </button>
            );
          })}
        </div>
      )}
      <small className="arena-hint">
        {keys.up}
        {keys.left}
        {keys.down}
        {keys.right} to move · Aim with mouse · Hold {keys.BASIC} to attack
      </small>
    </main>
  );
}
