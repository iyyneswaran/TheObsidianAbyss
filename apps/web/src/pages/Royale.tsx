import { islandSounds } from "../audio/island";
import { audio } from "../audio/sound";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { wizards, type WizardClassId } from "@obsidian/game-assets";
import {
  height,
  onRoad,
  scenery,
  drops,
  islandInput,
  nearDrop,
  type BossLobby,
  type Fleet,
  type SkyFrame,
  type Wanderer,
} from "@obsidian/game-core";
import type { BossCommand, IslandCommand } from "@obsidian/shared/coop";
import type { renderIsland } from "../game/island/render";
import { connectArena } from "../multiplayer/party";
import { readWizardSelection } from "../game/characters/selection";
import { iconStyle } from "../components/courtArt";
type Room = Awaited<ReturnType<typeof connectArena>>;
const modes = { 1: "Solo", 2: "Duo", 4: "Squad" };
const portrait = (w: WizardClassId) => "/assets/raid/" + w + "-portrait.webp";
function IslandMap() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current!.getContext("2d");
    if (!ctx) return;
    for (let i = -86; i < 86; i++)
      for (let j = -86; j < 86; j++) {
        const x = i * 0.8 + j * 0.6,
          z = j * 0.8 - i * 0.6;
        const h = height(x, z);
        ctx.fillStyle =
          h <= 0
            ? "#103c59"
            : h < 1
              ? "#c19073"
              : onRoad(x, z)
                ? "#cdb484"
                : h > 3.5
                  ? "#497e63"
                  : "#346652";
        ctx.fillRect(i + 86, j + 86, 1, 1);
      }
    for (const l of scenery) {
      if (l.kind !== "tree" && l.kind !== "pagoda" && l.kind !== "pillar")
        continue;
      const big = l.kind === "pagoda";
      ctx.fillStyle = big
        ? "#ffb06e"
        : l.kind === "tree"
          ? "#22443b"
          : "#563253";
      ctx.beginPath();
      ctx.arc(
        86 + 0.8 * l.x - 0.6 * l.z,
        86 + 0.6 * l.x + 0.8 * l.z,
        big ? 3.4 : 1.45,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  }, []);
  return <canvas ref={ref} width={172} height={172} aria-hidden="true" />;
}
function Compass({ p, world }: { p: Wanderer; world: SkyFrame }) {
  return (
    <div className="sky-compass" aria-label="Storm map">
      <IslandMap />
      <div
        className="sky-eye"
        style={{ width: (world.radius / 86) * 100 + "%" }}
      />
      {world.players
        .filter((a) => a.team === p.team && a.hp > 0)
        .map((a) => (
          <i
            key={a.id}
            style={{
              left: 50 + (0.8 * a.x - 0.6 * a.z) / 1.72 + "%",
              top: 50 + (0.6 * a.x + 0.8 * a.z) / 1.72 + "%",
              background: a === p ? "#ffe472" : "#92fff0",
            }}
          />
        ))}
    </div>
  );
}

function clock(ms: number) {
  const seconds = Math.ceil(ms / 1000);
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}
export function Royale({ raid = false }: { raid?: boolean }) {
  const [event, setEvent] = useState<BossLobby | null>(null);
  const channel = raid ? "raid" : "island";
  const node = useRef<HTMLDivElement>(null),
    view = useRef<ReturnType<typeof renderIsland> | null>(null);
  const live = useRef<SkyFrame | null>(null),
    identity = useRef(""),
    seq = useRef(0);
  const [room, connect] = useState<Room | null>(null),
    [fleet, party] = useState<Fleet | null>(null),
    [frame, update] = useState<SkyFrame | null>(null);
  const [error, fail] = useState(""),
    [notice, say] = useState(""),
    [ready, setReady] = useState(false);
  const [wizard, choose] = useState<WizardClassId>(
    () => readWizardSelection(null)?.id ?? "fire",
  );
  const [size, mode] = useState<1 | 2 | 4>(1),
    [invite, code] = useState("");
  const [confirm, ask] = useState(false);
  useEffect(() => {
    let active = true,
      connection: Room | undefined;
    function lost() {
      if (active)
        fail(
          "The island needs WebGL 2. Enable hardware acceleration and reopen the mode.",
        );
    }
    const timer = setTimeout(() => {
      void import("../game/island/render")
        .then(({ renderIsland }) => {
          if (active && node.current)
            view.current = renderIsland(
              node.current,
              () => live.current,
              () => identity.current,
              () => setReady(true),
              lost,
              raid,
            );
        })
        .catch(lost);
      void connectArena()
        .then((r) => {
          if (!active) {
            void r.leave();
            return;
          }
          connection = r;
          if (raid) {
            r.onMessage("bossLobby", (data: BossLobby) => {
              if (!active) return;
              identity.current = data.me;
              setEvent(data);
              if (live.current) {
                audio.leave();
                live.current = null;
                update(null);
                ask(false);
                say("");
              }
            });
            r.send("raid", { action: "watch" });
          }
          r.onMessage("notice", (s: string) => say(s));
          r.onMessage("fleet", (f: Fleet | null) => {
            identity.current = f?.me ?? "";
            party(f);
            say("");
            ask(false);
            if (live.current) audio.leave();
            live.current = null;
            update(null);
          });
          r.onMessage("island", (f: SkyFrame) => {
            if (!active) return;
            islandSounds(
              live.current,
              f,
              identity.current,
              audio.cue.bind(audio),
            );
            live.current = f;
            update(f);
          });
          r.onLeave(() => {
            if (active) fail("Connection lost. Return to the lobby to rejoin.");
          });
          connect(r);
        })
        .catch((e: unknown) => {
          if (active)
            fail(e instanceof Error ? e.message : "Island unavailable.");
        });
    }, 0);
    return () => {
      active = false;
      audio.leave();
      clearTimeout(timer);
      view.current?.destroy();
      view.current = null;
      void connection?.leave();
    };
  }, [raid]);
  function send(c: IslandCommand | BossCommand) {
    room?.send(channel, c);
  }
  const p = frame?.players.find((q) => q.id === (event?.me ?? fleet?.me));
  const fighting = !!p && p.hp > 0 && frame?.winner === null && !confirm;
  useEffect(() => {
    if (!fighting || !room) return;
    const keys = new Set<string>();
    let mouse = false,
      jump = false,
      take = false,
      special = false;
    const reset = () => {
      keys.clear();
      mouse = false;
      jump = false;
      take = false;
      special = false;
    };
    const pulse = () => {
      const self = live.current?.players.find((a) => a.id === identity.current);
      if (!self || !view.current) return;
      const held = (a: string, b: string) => Number(keys.has(a) || keys.has(b));
      const { x, z } = islandInput(
        held("KeyD", "ArrowRight") - held("KeyA", "ArrowLeft"),
        held("KeyS", "ArrowDown") - held("KeyW", "ArrowUp"),
      );
      const aim = view.current.target(self);
      room.send(channel, {
        action: "input",
        seq: ++seq.current,
        x,
        z,
        ax: aim.x,
        az: aim.z,
        jump,
        take,
        cast: special ? "special" : mouse ? "bolt" : "none",
      } satisfies IslandCommand);
      take = jump = special = false;
    };
    function down(e: KeyboardEvent) {
      if (e.repeat) return;
      keys.add(e.code);
      if (e.code === "KeyE") take = true;
      if (e.code === "Space") {
        e.preventDefault();
        jump = true;
      }
      if (e.code === "KeyQ") special = true;
      if (e.code === "Escape") ask(true);
      if (take || jump || special) pulse();
    }
    const up = (e: KeyboardEvent) => keys.delete(e.code);
    const press = (e: PointerEvent) => {
      if (
        e.target === node.current?.querySelector("canvas") &&
        e.button === 0
      ) {
        mouse = true;
        pulse();
      }
    };
    const release = () => {
      mouse = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("pointerdown", press);
    window.addEventListener("pointerup", release);
    window.addEventListener("blur", reset);
    const tick = setInterval(pulse, 70);
    return () => {
      clearInterval(tick);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("pointerdown", press);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("blur", reset);
    };
  }, [fighting, room, channel]);
  const captain = fleet?.me === fleet?.members[0]?.id;
  const loot = p && frame ? nearDrop(p, frame.loot) : null;
  return (
    <main className="sky">
      <div className="sky-stage" ref={node} />
      {error ? (
        <section className="sky-panel gilt">
          <p role="alert">{error}</p>
          <Link className="plaque" to="/">
            Lobby
          </Link>
        </section>
      ) : !frame || !p ? (
        <>
          <Link className="sky-back plaque" to="/">
            Lobby
          </Link>
          <section className="sky-panel gilt">
            <p className="sky-kicker">The Obsidian Abyss</p>
            <h1>{raid ? "World Boss" : "Wizard Battle Royale"}</h1>
            <h2>{raid ? "Veyra, the Eclipse Wyrm" : "Skyfall Isle"}</h2>
            {!room || !ready || (raid && !event) ? (
              <p role="status">Opening the island…</p>
            ) : !fleet ? (
              <>
                <div className="sky-portraits">
                  {Object.values(wizards).map((w) => (
                    <button
                      key={w.id}
                      title={w.name}
                      aria-label={w.name}
                      disabled={event?.queued}
                      aria-pressed={wizard === w.id}
                      onClick={() => choose(w.id)}
                    >
                      <img alt="" src={portrait(w.id)} />
                    </button>
                  ))}
                </div>
                <p>{wizards[wizard].name}</p>
                {event ? (
                  <>
                    <p>
                      {event.crowned
                        ? "Eclipsebreaker · Astral Crown"
                        : "10–20 wizards · One life each"}
                    </p>
                    <p role="status">
                      {event.launchIn !== null
                        ? "Battle begins in " + clock(event.launchIn)
                        : event.opensIn
                          ? "Next event in " + clock(event.opensIn)
                          : "Event open · " +
                            clock(event.closesIn) +
                            " left"}{" "}
                      · {event.waiting} waiting
                    </p>
                    {event.queued ? (
                      <button
                        className="plaque"
                        onClick={() => send({ action: "cancel" })}
                      >
                        Leave queue
                      </button>
                    ) : (
                      <>
                        <button
                          className="plaque"
                          onClick={() => send({ action: "queue", wizard })}
                        >
                          Join event queue
                        </button>
                        <button
                          className="plaque"
                          onClick={() => send({ action: "practice", wizard })}
                        >
                          Practice with allies
                        </button>
                      </>
                    )}
                    <p>Every 15 minutes · Practice gives no rewards</p>
                  </>
                ) : (
                  <>
                    <div className="sky-modes">
                      {([1, 2, 4] as const).map((n) => (
                        <button
                          key={n}
                          aria-pressed={n === size}
                          onClick={() => mode(n)}
                        >
                          {modes[n]}
                        </button>
                      ))}
                    </div>
                    <button
                      className="plaque"
                      onClick={() => send({ action: "create", size, wizard })}
                    >
                      Create {modes[size]}
                    </button>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        send({ action: "join", code: invite, wizard });
                      }}
                    >
                      <input
                        aria-label="Invite code"
                        placeholder="Invite code"
                        maxLength={6}
                        value={invite}
                        onChange={(e) =>
                          code(e.target.value.trim().toUpperCase())
                        }
                      />
                      <button disabled={!/^[A-HJ-NP-Z2-9]{6}$/.test(invite)}>
                        Join party
                      </button>
                    </form>
                    <p>16–32 wizards · Last team standing wins</p>
                  </>
                )}
              </>
            ) : (
              <>
                <h3>
                  {modes[fleet.size]} · {fleet.members.length} / {fleet.size}
                </h3>
                {fleet.size > 1 && (
                  <p>
                    Party code <b data-testid="sky-code">{fleet.code}</b>
                  </p>
                )}
                {fleet.members.map((m) => (
                  <div className="sky-member" key={m.id}>
                    <img src={portrait(m.wizard)} alt="" />
                    {m.name} · {wizards[m.wizard].name}
                  </div>
                ))}
                {fleet.queued ? (
                  <>
                    <p>Searching · {fleet.waiting} / 32 wizards</p>
                    <p>
                      {fleet.countdown
                        ? "Launch in " + Math.ceil(fleet.countdown / 1000) + "s"
                        : "Waiting for 16 players"}
                    </p>
                    {captain && (
                      <button
                        className="plaque"
                        onClick={() => send({ action: "cancel" })}
                      >
                        Cancel search
                      </button>
                    )}
                  </>
                ) : captain ? (
                  <>
                    <button
                      className="plaque"
                      disabled={fleet.members.length !== fleet.size}
                      onClick={() => send({ action: "search" })}
                    >
                      Find online match
                    </button>
                    <button
                      className="plaque"
                      onClick={() => send({ action: "practice" })}
                    >
                      Practice with bots
                    </button>
                    <p>
                      Practice fills 16 seats with AI. Online matches require
                      full parties.
                    </p>
                  </>
                ) : (
                  <p>Waiting for the captain</p>
                )}
                <button onClick={() => send({ action: "leave" })}>
                  Leave party
                </button>
              </>
            )}
            {notice && <p role="alert">{notice}</p>}
          </section>
          <aside className="sky-tips gilt">
            {raid ? (
              <>
                <h2>Astral Crown</h2>
                <p>
                  Deal 1,000 damage in a live victory to earn the crown and
                  Eclipsebreaker title. Dodge red circles, jump the golden blast
                  and run inside the inner ring during Eclipse.
                </p>
              </>
            ) : (
              <>
                <h2>The storm closes in</h2>
                <p>
                  Gather spells and equipment along the paths. Search the inner
                  ring for hidden relics. Stay inside the violet storm wall.
                </p>
              </>
            )}
          </aside>
        </>
      ) : (
        <>
          <section className="sky-stats gilt">
            <img src={portrait(p.wizard)} alt="" />
            <div>
              <b>
                {p.hp} HP · {p.shield} ward
              </b>
              <meter max="100" value={p.hp} />
              <p>
                {frame.boss
                  ? (frame.boss.damage[p.id] ?? 0) + " damage"
                  : p.kills + " eliminations"}
                {p.boots ? " · Gale boots" : ""}
                {p.relic
                  ? " · " +
                    drops[p.relic] +
                    (p.relic === "star"
                      ? " (+35% power)"
                      : " (−30% damage taken)")
                  : ""}
              </p>
            </div>
          </section>
          {frame.boss ? (
            <div className="sky-count gilt boss-count">
              <b>
                Veyra · Phase {frame.boss.phase} ·{" "}
                {clock(frame.boss.ends - Math.max(frame.time, 0))}
              </b>
              <meter
                aria-label="Veyra health"
                value={frame.boss.hp}
                max={frame.boss.maxHp}
              />
              <p>
                {frame.boss.hp.toLocaleString()} HP ·{" "}
                {frame.players.filter((a) => a.hp).length} allies alive
                {frame.practice ? " · Practice" : ""}
              </p>
              {frame.boss.targets.length > 0 && (
                <strong role="alert">
                  {frame.boss.attack === "nova"
                    ? "Nova · Jump"
                    : frame.boss.attack === "meteors"
                      ? "Meteors · Move"
                      : "Eclipse · Get inside"}{" "}
                  · {((frame.boss.castAt - frame.time) / 1000).toFixed(1)}s
                </strong>
              )}
            </div>
          ) : (
            <div className="sky-count gilt">
              {frame.practice ? "Practice" : "Skyfall Isle"} ·{" "}
              {frame.players.filter((q) => q.hp > 0).length} alive
              <p>
                {frame.time < 18000
                  ? "Storm in " + Math.ceil((18000 - frame.time) / 1000) + "s"
                  : "Storm radius · " + Math.ceil(frame.radius) + " m"}
              </p>
            </div>
          )}
          <aside className="sky-map">
            {!raid && <Compass p={p} world={frame} />}
            <button className="plaque" onClick={() => ask(true)}>
              Leave
            </button>
          </aside>
          <div className="sky-bar">
            {p.hp <= 0 ? (
              <h2>Spectating</h2>
            ) : frame.time < 0 ? (
              <h2>Battle begins in {Math.ceil(-frame.time / 1000)}</h2>
            ) : (
              <>
                {Math.hypot(p.x, p.z) > frame.radius && (
                  <h2>Return to the circle!</h2>
                )}
                {loot && (
                  <strong>
                    E · {drops[loot.kind]}
                    {loot.kind === "star" || loot.kind === "moon"
                      ? " · Legendary"
                      : ""}
                  </strong>
                )}
                <div className="sky-spells">
                  <span>
                    <i style={iconStyle(p.wizard, 0)} />
                    Click · Arc bolt
                  </span>
                  <span>
                    {p.spell && (
                      <i
                        style={iconStyle(
                          p.spell === "flare" ? "fire" : "ice",
                          1,
                        )}
                      />
                    )}
                    Q ·{" "}
                    {p.special > 0
                      ? (p.special / 1000).toFixed(1) + "s"
                      : p.spell
                        ? drops[p.spell]
                        : "Find a spell"}
                  </span>
                </div>
                <p>WASD · Move / Space · Jump / E · Collect / Wheel · Zoom</p>
              </>
            )}
          </div>
          {(confirm || frame.winner !== null) && (
            <section className="sky-panel sky-end gilt">
              {frame.winner !== null ? (
                <>
                  <h1>
                    {frame.winner < 0
                      ? "Draw"
                      : frame.winner === p.team
                        ? "Victory"
                        : "Defeat"}
                  </h1>
                  {raid && notice && <strong>{notice}</strong>}
                  <p>
                    {frame.boss
                      ? (frame.boss.damage[p.id] ?? 0) + " damage"
                      : p.kills + " eliminations"}{" "}
                    · {frame.startCount} wizards
                  </p>
                  <button
                    className="plaque"
                    onClick={() => send({ action: raid ? "leave" : "return" })}
                  >
                    {raid ? "Return to shrine" : "Return to party"}
                  </button>
                </>
              ) : (
                <>
                  <h2>Leave the island?</h2>
                  <p>Leaving eliminates your wizard.</p>
                  <button className="plaque" onClick={() => ask(false)}>
                    Resume
                  </button>
                  <button onClick={() => send({ action: "leave" })}>
                    Leave battle
                  </button>
                </>
              )}
              <Link to="/">Lobby</Link>
            </section>
          )}
        </>
      )}
    </main>
  );
}
