import { Link, useLocation } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import {
  spellNames,
  spellMana,
  type DescentView,
  type Explorer,
} from "@obsidian/game-core";
import { connectArena } from "../multiplayer/party";
import { readWizardSelection } from "../game/characters/selection";
import { iconStyle } from "../components/courtArt";
import type { dungeonView } from "../game/descent/view";

type Room = Awaited<ReturnType<typeof connectArena>>;
const keys = ["1", "Q", "E", "R", "F"];
function Status({ player, local }: { player: Explorer; local: boolean }) {
  return (
    <div
      className={"d3-member" + (local ? " d3-self" : "")}
      title={player.name + (player.bot ? " · AI" : "")}
    >
      <div>
        <img
          src={"/assets/raid/" + player.wizard + "-portrait.webp"}
          alt={player.wizard}
        />
      </div>
      <span>
        <i style={{ width: (player.hp / player.max) * 100 + "%" }} />
      </span>
      {local && (
        <span>
          <i style={{ width: player.mana + "%" }} />
        </span>
      )}
    </div>
  );
}
export function DescentPage() {
  const { state } = useLocation(),
    [wizard] = useState(() => readWizardSelection(state)?.id ?? "fire");
  const area = useRef<HTMLDivElement>(null),
    room = useRef<Room | null>(null);
  const [ready, loaded] = useState(false);
  const [frame, set] = useState<DescentView>(),
    [menu, show] = useState(false),
    [message, say] = useState(""),
    [failure, fail] = useState("");
  const [invite, code] = useState(""),
    [bearing, turn] = useState(0);
  const held = useRef(new Set<string>()),
    skill = useRef(-1),
    paused = useRef(false);
  function open(value: boolean) {
    paused.current = value;
    show(value);
    held.current.clear();
    skill.current = -1;
    if (value && document.pointerLockElement) document.exitPointerLock();
  }
  useEffect(() => {
    let live = true,
      view: ReturnType<typeof dungeonView> | undefined,
      latest: DescentView | undefined;
    const approach = -0.184;
    let yaw = approach,
      frameGate = true,
      pitch = 0.012,
      jump = false,
      firing = false;
    const down = held.current;
    const node = area.current!;
    const lost = () =>
      fail(
        "The 3D dungeon needs WebGL 2. Check hardware acceleration and reopen it.",
      );
    function look(x: number, y: number) {
      if (x || y) frameGate = false;
      yaw = Math.atan2(Math.sin(yaw + x), Math.cos(yaw + x));
      pitch = Math.min(0.63, Math.max(-0.85, pitch - y));
      view?.camera(yaw, pitch);
    }
    const start = setTimeout(() => {
      void import("../game/descent/view")
        .then(({ dungeonView }) => {
          if (!live) return;
          view = dungeonView(node, lost, () => {
            if (live) loaded(true);
          });
          look(0, 0);
          if (latest) view.set(latest);
        })
        .catch(lost);
      void connectArena()
        .then((connection) => {
          if (!live) {
            void connection.leave();
            return;
          }
          room.current = connection;
          connection.onMessage("notice", say);
          connection.onMessage("descent", (f: DescentView) => {
            if (!live) return;
            if (
              latest &&
              (latest.code !== f.code ||
                (latest.world.result && !f.world.result))
            ) {
              open(false);
              look((f.world.engaged ? 0 : approach) - yaw, pitch - 0.012);
              frameGate = !f.world.engaged;
              say("");
            }
            if (f.world.result) {
              open(false);
              firing = false;
              if (document.pointerLockElement) document.exitPointerLock();
            }
            latest = f;
            set(f);
            view?.set(f);
          });
          connection.onLeave(() => {
            if (live)
              fail("Connection lost. Return to the lobby to reconnect.");
          });
          connection.send("descent", { action: "start", wizard });
        })
        .catch((err: unknown) => {
          if (live)
            fail(err instanceof Error ? err.message : "Unable to connect.");
        });
    }, 0);
    const input = setInterval(() => {
      if (!latest || latest.world.result) return;
      const k = (s: string) => Number(down.has(s));
      look(
        (k("arrowright") - k("arrowleft")) * 0.087,
        (k("arrowdown") - k("arrowup")) * 0.05,
      );
      // Start at the gorge, then ease onto the path until the player takes the camera.
      if (frameGate && latest.world.engaged) {
        yaw *= 0.719;
        if (Math.abs(yaw) < 0.001) {
          yaw = 0;
          frameGate = false;
        }
        view?.camera(yaw, pitch);
      }
      turn(yaw);
      room.current?.send("descent", {
        action: "input",
        input: {
          forward: k("w") - k("s"),
          side: k("d") - k("a"),
          run: down.has("shift"),
          yaw,
          pitch,
          jump,
          skill:
            skill.current >= 0
              ? skill.current
              : firing || down.has("1")
                ? 0
                : -1,
        },
      });
      jump = false;
      skill.current = -1;
    }, 50);
    function reset() {
      down.clear();
      jump = false;
      firing = false;
      skill.current = -1;
    }
    function key(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement && e.key !== "Escape") return;
      if (e.altKey || e.ctrlKey || e.metaKey || latest?.world.result) return;
      const key = e.key.toLowerCase();
      if (key === "escape" || key === "p") {
        if (!e.repeat) {
          reset();
          open(!paused.current);
        }
        return;
      }
      if (paused.current) return;
      if (key === " " || key.startsWith("arrow")) e.preventDefault();
      down.add(key);
      if (e.repeat) return;
      if (key === " ") jump = true;
      const index = keys.indexOf(key.toUpperCase());
      if (index >= 0) skill.current = index;
    }
    function release(e: KeyboardEvent) {
      down.delete(e.key.toLowerCase());
    }
    function aim(e: MouseEvent) {
      if (
        !paused.current &&
        (document.pointerLockElement === node || e.buttons === 2)
      )
        look(e.movementX * 0.0027, e.movementY * 0.0025);
    }
    function click(e: MouseEvent) {
      if (paused.current || latest?.world.result) return;
      if (e.button === 0) {
        skill.current = 0;
        firing = true;
      }
      if (e.button === 0 && !document.pointerLockElement)
        void node.requestPointerLock?.()?.catch(() => {});
    }
    function stop() {
      firing = false;
    }
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", release);
    window.addEventListener("blur", reset);
    document.addEventListener("mousemove", aim);
    node.addEventListener("mousedown", click);
    window.addEventListener("mouseup", stop);
    return () => {
      live = false;
      clearInterval(input);
      clearTimeout(start);
      void room.current?.leave();
      room.current = null;
      view?.dispose();
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", release);
      window.removeEventListener("blur", reset);
      document.removeEventListener("mousemove", aim);
      node.removeEventListener("mousedown", click);
      window.removeEventListener("mouseup", stop);
      if (document.pointerLockElement === node) document.exitPointerLock();
    };
  }, [wizard]);
  const w = frame?.world,
    p = w?.party[frame!.slot];
  return (
    <main className="d3" onContextMenu={(e) => e.preventDefault()}>
      <div
        className="d3-world"
        ref={area}
        data-location={p?.z.toFixed(1)}
        data-humans={w?.party.filter((a) => !a.bot).length}
        data-phase={w?.result || (w?.gate ? "throne" : "bridge")}
      >
        {w?.foes.map((a, i) => (
          <div
            className="d3-hp"
            key={i}
            data-foe={i}
            hidden
            aria-label={a.kind + " health"}
            data-value={a.hp}
          >
            <i style={{ width: (a.hp / a.max) * 100 + "%" }} />
          </div>
        ))}
      </div>
      {failure || !ready || !frame || !w || !p ? (
        <div className="d3-modal gilt">
          <h2>{failure || "Entering the Abyss…"}</h2>
          <Link to="/" className="plaque">
            Lobby
          </Link>
        </div>
      ) : (
        <>
          <aside className="d3-team">
            <Status player={p} local />
            {w.party.map(
              (a, i) =>
                i !== frame.slot && <Status key={i} player={a} local={false} />,
            )}
          </aside>
          <div className="d3-compass">
            <b />
            {["N", "E", "S", "W"].map((a, i) => {
              const diff = (i * Math.PI) / 2 - bearing,
                d = Math.atan2(Math.sin(diff), Math.cos(diff));
              return Math.abs(d) < 1.34 ? (
                <span key={a} style={{ left: 50 + d * 36 + "%" }}>
                  {a}
                </span>
              ) : null;
            })}
            <i
              style={{
                left:
                  50 +
                  Math.max(
                    -46,
                    Math.min(46, (Math.atan2(-p.x, p.z + 49) - bearing) * 36),
                  ) +
                  "%",
              }}
            />
          </div>
          <div className="d3-goal">
            <div className="d3-map">
              <div className="d3-floor" />
              {[...w.party, ...w.foes].map((b, i) =>
                b.hp ? (
                  <i
                    key={i}
                    className={i === frame.slot ? "you" : i >= 4 ? "enemy" : ""}
                    style={{
                      left: 50 + b.x * 2.66 + "%",
                      top: 83 + b.z * 1.38 + "%",
                      transform:
                        i === frame.slot
                          ? "rotate(" + bearing + "rad)"
                          : undefined,
                    }}
                  />
                ) : null,
              )}
            </div>
            <h2>The Obsidian Abyss</h2>
            <div>
              {w.gate
                ? "Defeat the Shadow Overlord"
                : "Reach the Shadow Throne"}
            </div>
          </div>
          <div className="d3-cross">
            <i />
            <i />
            <i />
            <i />
          </div>
          <button className="d3-invite" onClick={() => open(true)}>
            Party · {frame.code} <kbd>P</kbd>
          </button>
          <div className="d3-bar">
            {keys.map((key, i) => (
              <button
                key={key}
                style={iconStyle(p.wizard, i)}
                aria-label={spellNames[i]}
                title={spellNames[i] + " · " + spellMana[i] + " MP"}
                onClick={() => (skill.current = i)}
                disabled={!p.hp || p.cool[i]! > 0 || p.mana < spellMana[i]!}
              >
                {!!p.cool[i] && i !== 0 && (
                  <strong>{Math.ceil(p.cool[i]!)}</strong>
                )}
                <kbd>{key}</kbd>
              </button>
            ))}
          </div>
          {!p.hp && !w.result && (
            <div className="d3-fallen">Fallen · Your allies fight on</div>
          )}
          {(menu || w.result) && (
            <div className="d3-modal gilt" role="dialog">
              {w.result ? (
                <>
                  <h2>
                    {w.result === "victory"
                      ? "The throne is yours"
                      : "Party defeated"}
                  </h2>
                  <button
                    className="plaque"
                    onClick={() =>
                      room.current?.send("descent", { action: "restart" })
                    }
                  >
                    Play again
                  </button>
                </>
              ) : (
                <>
                  <h2>Party · {frame.code}</h2>
                  {w.party.map((a, i) => (
                    <div key={i}>
                      {a.name} · {a.wizard}
                      {a.bot ? " · AI" : ""}
                    </div>
                  ))}
                  <p>
                    Share your code to replace an AI ally. The battle continues
                    while this menu is open.
                  </p>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      room.current?.send("descent", {
                        action: "join",
                        wizard,
                        code: invite,
                      });
                    }}
                  >
                    <input
                      aria-label="Party code"
                      value={invite}
                      onChange={(e) =>
                        code(e.target.value.trim().toUpperCase())
                      }
                      maxLength={6}
                      placeholder="Invite code"
                    />
                    <button disabled={invite.length !== 6}>Join party</button>
                  </form>
                  {message && <p role="alert">{message}</p>}
                  <p>
                    WASD to move · Shift to run · Space to jump
                    <br />
                    Left click to cast and capture the mouse. Aim with the mouse
                    or arrows. Press Esc to release.
                  </p>
                  <small>
                    1 Bolt · Q Nova · E Blink · R Aegis · F Starfall
                  </small>
                  <button className="plaque" onClick={() => open(false)}>
                    Continue
                  </button>
                </>
              )}
              <Link to="/" className="plaque">
                Return to lobby
              </Link>
            </div>
          )}
        </>
      )}
    </main>
  );
}
