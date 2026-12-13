import {
  useState,
  useRef,
  useEffect,
  useCallback,
  useEffectEvent,
} from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  stops,
  closestPlace,
  places,
  worldTime,
  goods,
  zones,
  distanceBetween,
  type KingdomFrame,
  type Good,
  type Place,
  type Offer,
  type Bag,
  type WorldPoint,
} from "@obsidian/game-core";
import type { KingdomCommand } from "@obsidian/shared/coop";
import { connectKingdom } from "../multiplayer/party";
import { gameInput, keyName, preferences } from "../settings/preferences";
import { readWizardSelection } from "../game/characters/selection";
import { usePhaserStage } from "../hooks/usePhaserStage";

type Room = Awaited<ReturnType<typeof connectKingdom>>["room"];
type Panel = "guide" | "satchel" | "trade" | "talk" | "chat" | null;
const items = Object.keys(goods) as Good[];
const labels: Record<Place, string> = {
  herbalist: "Apothecary",
  trader: "Star market",
  forge: "Forge",
  garden: "Herb garden",
  angler: "Fishing pier",
  arena: "Battle Arena",
  gate: "Dungeon gate",
  grotto: "Forest trail",
  vault: "Tower trail",
  exit: "Village exit",
  chest: "Treasure chest",
};
function Icon({ item }: { item: Good | "bag" }) {
  const n = item === "bag" ? 5 : items.indexOf(item);
  return (
    <i
      aria-hidden="true"
      className="king-icon"
      style={{
        backgroundPosition:
          ((n % 4) * 100) / 3 + "% " + (n > 3 ? 100 : 0) + "%",
      }}
    />
  );
}
function Inventory({ bag }: { bag: Bag }) {
  return (
    <div className="king-items">
      {items.map((k) => (
        <span key={k} title={goods[k]} aria-label={goods[k] + " " + bag[k]}>
          <Icon item={k} />
          {bag[k]}
        </span>
      ))}
    </div>
  );
}
export function Kingdom() {
  const { state } = useLocation();
  const [wizard] = useState(() => readWizardSelection(state)?.id ?? "fire");
  const navigate = useNavigate();
  const connection = useRef<Room | null>(null);
  const current = useRef<KingdomFrame | null>(null);
  const [frame, setFrame] = useState<KingdomFrame | null>(null);
  const [id, setId] = useState("");
  const [bag, setBag] = useState<Bag | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [notice, setNotice] = useState("");
  const [failure, setFailure] = useState("");
  const [chat, setChat] = useState<{ name: string; text: string }[]>([]);
  const [offer, setOffer] = useState<Offer | null>(null);
  const [bite, setBite] = useState(0);
  const [give, setGive] = useState<Good>("mint"),
    [want, setWant] = useState<Good>("fish");
  const [peer, setPeer] = useState("");
  const [ready, setReady] = useState(false);
  const toast = useCallback((message: string) => setNotice(message), []);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 3900);
    return () => clearTimeout(t);
  }, [notice]);
  useEffect(() => {
    let live = true;
    const start = setTimeout(() => {
      void connectKingdom(wizard)
        .then(({ room, id }) => {
          if (!live) {
            void room.leave();
            return;
          }
          connection.current = room;
          setId(id);
          room.onMessage("world", (f: KingdomFrame) => {
            current.current = f;
            setFrame(f);
          });
          room.onMessage("items", (data: Bag) => setBag(data));
          room.onMessage("notice", toast);
          room.onMessage("bite", (time: number) => setBite(time));
          room.onMessage("chat", (msg: { name: string; text: string }) =>
            setChat((c) => [...c.slice(-19), msg]),
          );
          room.onMessage("offer", (trade: Offer | null) => {
            setOffer(trade);
            setPanel(trade ? "trade" : null);
          });
          room.onMessage("travel", async (to: string) => {
            if (!["/arena", "/party", "/store"].includes(to)) return;
            connection.current = null;
            await room.leave();
            if (live)
              void navigate(to, {
                state: { wizardClassId: wizard, dungeon: "expedition" },
              });
          });
          room.onLeave(() => {
            if (live && connection.current)
              setFailure("Connection lost. Return home and enter again.");
          });
          room.send("sync");
        })
        .catch((error: unknown) => {
          if (live)
            setFailure(
              error instanceof Error
                ? error.message
                : "Could not enter the kingdom.",
            );
        });
    }, 0);
    return () => {
      live = false;
      clearTimeout(start);
      void connection.current?.leave();
      connection.current = null;
    };
  }, [wizard, navigate, toast]);
  const send = useCallback(
    (cmd: KingdomCommand) => connection.current?.send("act", cmd),
    [],
  );
  const go = useCallback(
    ({ x, y }: WorldPoint) => {
      send({ action: "walk", x, y });
      setPanel(null);
    },
    [send],
  );
  const load = useCallback(async () => {
    const { createKingdom } = await import("../game/kingdom");
    return (element: HTMLElement) =>
      createKingdom(
        element,
        id,
        () => current.current,
        go,
        () => setReady(true),
      );
  }, [id, go]);
  const fail = useCallback(
    () => setFailure("The kingdom artwork could not load."),
    [],
  );
  const parent = usePhaserStage(load, fail);
  const me = frame?.players.find((p) => p.id === id);
  const near = me ? closestPlace(me) : undefined;
  const keys = preferences().keys;
  const interact = useCallback(() => {
    if (!near) return;
    if (["vault", "grotto", "exit"].includes(near)) {
      send({ action: "enter" });
      setPanel(null);
    } else if (near === "chest") send({ action: "loot" });
    else if (near === "angler") send({ action: bite ? "reel" : "fish" });
    else setPanel("talk");
  }, [near, send, bite]);
  const sequence = useRef(0);
  const interactNearby = useEffectEvent(interact);
  useEffect(() => {
    const held = new Set<string>();
    let moving = false;
    function down(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setPanel(null);
        return;
      }
      if (!gameInput(e)) return;
      const key = keyName(e);
      if (key === keys.map) {
        setPanel((v) => (v === "guide" ? null : "guide"));
        return;
      }
      if (panel) return;
      if (e.key === "Enter") {
        e.preventDefault();
        setPanel("chat");
        return;
      }
      if (key === keys.interact) {
        interactNearby();
        return;
      }
      held.add(key);
    }
    function up(e: KeyboardEvent) {
      held.delete(keyName(e));
    }
    function clear() {
      held.clear();
    }
    const heldKey = (key: string, arrow: string) =>
      Number(held.has(key) || held.has(arrow));
    const timer = setInterval(() => {
      const horizontal =
        heldKey(keys.right, "ArrowRight") - heldKey(keys.left, "ArrowLeft");
      const vertical =
        heldKey(keys.down, "ArrowDown") - heldKey(keys.up, "ArrowUp");
      if (moving || horizontal || vertical)
        connection.current?.send("move", {
          horizontal,
          vertical,
          sequence: ++sequence.current,
        });
      moving = !!(horizontal || vertical);
    }, 50);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    return () => {
      clearInterval(timer);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
    };
  }, [keys, panel]);
  const visitors =
    frame?.players.filter(
      (p) => me && p.id !== id && distanceBetween(p, me) <= 130,
    ) ?? [];
  const target = visitors.find((p) => p.id === peer) ?? visitors[0];
  const now = frame?.time ?? 0;
  const sky = worldTime(now);
  const zone = me?.zone ?? "village";
  const hint =
    near === "angler"
      ? bite
        ? now >= bite
          ? "Reel in!"
          : "Waiting for a bite…"
        : "Cast line"
      : near === "chest"
        ? zone !== "village" && bag && bag[zone] >= Math.floor(now / 86400000)
          ? "Claimed today"
          : "Open chest"
        : near === "exit"
          ? "Return to village"
          : near === "grotto" || near === "vault"
            ? "Enter " + zones[near]
            : near
              ? places[near].name
              : "";
  const act = (
    action: Exclude<
      KingdomCommand["action"],
      "walk" | "offer" | "accept" | "cancel"
    >,
  ) => send({ action });
  const pick = (title: string, item: Good, onChange: (i: Good) => void) => (
    <label>
      {title}
      <select value={item} onChange={(e) => onChange(e.target.value as Good)}>
        {items.map((k) => (
          <option key={k} value={k}>
            {goods[k]}
          </option>
        ))}
      </select>
    </label>
  );
  const close = () => setPanel(null);
  return (
    <main className="kingdom">
      <div className="king-stage" ref={parent} />
      <header className="king-head gilt">
        <Link to="/" aria-label="Home">
          «
        </Link>
        <div>
          <h1>{zones[zone]}</h1>
          <small>
            {zone === "village"
              ? String(sky.hour).padStart(2, "0") + ":00 · " + sky.weather
              : "Underground"}{" "}
            · {frame?.players.length ?? 0} here
          </small>
        </div>
      </header>
      <nav className="king-nav">
        <button onClick={() => setPanel("guide")}>
          Guide <kbd>{keys.map}</kbd>
        </button>
        <button onClick={() => setPanel("trade")}>
          {offer ? "Trade offer" : "Trade"}
        </button>
        <button onClick={() => setPanel("satchel")}>
          <Icon item="bag" />
          Satchel
        </button>
      </nav>
      {!failure && (!me || !bag || !ready) && (
        <p className="king-loading">Entering Arcane Kingdom…</p>
      )}
      {failure && (
        <section className="king-window gilt">
          <p role="alert">{failure}</p>
          <Link className="plaque" to="/">
            Home
          </Link>
        </section>
      )}
      {ready && me && bag && !failure && (
        <>
          <aside className="king-chat">
            {panel !== "chat" &&
              chat.slice(-2).map((m, i) => (
                <p key={i}>
                  <b>{m.name}</b> {m.text}
                </p>
              ))}
            <button onClick={() => setPanel("chat")}>
              Local chat <kbd>Enter</kbd>
            </button>
          </aside>
          <div className="king-prompt">
            {near && !panel ? (
              <button
                className="plaque"
                onClick={interact}
                disabled={!!bite && now < bite}
              >
                <kbd>{keys.interact}</kbd> {hint}
              </button>
            ) : (
              !panel && (
                <span>
                  Click to walk · {keys.up}
                  {keys.left}
                  {keys.down}
                  {keys.right} · {keys.map} Guide
                </span>
              )
            )}
          </div>
          <div className="king-wallet">
            {bag.swiftUntil > now && (
              <small>Swift · {Math.ceil((bag.swiftUntil - now) / 1000)}s</small>
            )}
            <span>{bag.marks} marks</span>
          </div>
          {panel && (
            <section
              className="king-window gilt"
              role="dialog"
              aria-label={panel}
            >
              <button className="king-close" aria-label="Close" onClick={close}>
                ×
              </button>
              {panel === "guide" && (
                <>
                  <h2>Travel guide</h2>
                  <p>
                    Choose a path to walk. Press {keys.interact} when you
                    arrive.
                  </p>
                  <div className="king-grid">
                    {(zone === "village"
                      ? ([
                          "herbalist",
                          "trader",
                          "forge",
                          "garden",
                          "angler",
                          "gate",
                          "arena",
                          "grotto",
                          "vault",
                        ] as const)
                      : (["chest", "exit"] as const)
                    ).map((k) => (
                      <button key={k} onClick={() => go(stops[k])}>
                        {labels[k]}
                      </button>
                    ))}
                  </div>
                  <small>
                    {zone === "village"
                      ? "Look beneath the great tree and inside the broken tower."
                      : "Chests refill every day at midnight UTC."}
                  </small>
                </>
              )}
              {panel === "satchel" && (
                <>
                  <h2>Travel satchel</h2>
                  <p>{bag.marks} village marks</p>
                  <Link to="/companions">Companion Sanctuary</Link>
                  {items.map((k) => (
                    <div key={k} className="king-row">
                      <Icon item={k} />
                      {goods[k]}
                      <b>{bag[k]}</b>
                    </div>
                  ))}
                  <button disabled={!bag.tonic} onClick={() => act("drink")}>
                    Drink tonic · 60s speed boost
                  </button>
                  <small>
                    Carrying a star pendant summons a light beside your wizard.
                  </small>
                </>
              )}
              {panel === "chat" && (
                <>
                  <h2>Local chat</h2>
                  <div className="king-messages">
                    {chat.length ? (
                      chat.slice(-6).map((m, i) => (
                        <p key={i}>
                          <b>{m.name}</b> {m.text}
                        </p>
                      ))
                    ) : (
                      <p>Say hello to other wizards in {zones[zone]}.</p>
                    )}
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const text = String(
                        new FormData(e.currentTarget).get("message"),
                      ).trim();
                      if (text) {
                        connection.current?.send("chat", { text });
                        e.currentTarget.reset();
                        close();
                      }
                    }}
                  >
                    <input
                      autoFocus
                      name="message"
                      aria-label="Message"
                      maxLength={240}
                      placeholder="Message nearby wizards"
                    />
                    <button>Send</button>
                  </form>
                </>
              )}
              {panel === "trade" && (
                <>
                  <h2>Wizard exchange</h2>
                  <Inventory bag={bag} />
                  {offer ? (
                    <>
                      <p>
                        {offer.from === id ? "Waiting for " : "Offer from "}
                        {frame?.players.find(
                          (p) =>
                            p.id ===
                            (offer.from === id ? offer.to : offer.from),
                        )?.name ?? "a wizard"}
                      </p>
                      <p>
                        Give 1{" "}
                        {goods[offer.from === id ? offer.give : offer.want]} ·
                        Receive 1{" "}
                        {goods[offer.from === id ? offer.want : offer.give]}
                      </p>
                      {offer.to === id && (
                        <button
                          disabled={!bag[offer.want]}
                          onClick={() =>
                            send({ action: "accept", id: offer.id })
                          }
                        >
                          Accept trade
                        </button>
                      )}
                      <button
                        onClick={() => send({ action: "cancel", id: offer.id })}
                      >
                        Cancel trade ·{" "}
                        {Math.max(0, Math.ceil((offer.expires - now) / 1000))}s
                      </button>
                    </>
                  ) : target ? (
                    <>
                      <label>
                        Nearby wizard
                        <select
                          value={target.id}
                          onChange={(e) => setPeer(e.target.value)}
                        >
                          {visitors.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      {pick("Give one", give, setGive)}
                      {pick("Request one", want, setWant)}
                      <button
                        disabled={give === want || !bag[give]}
                        onClick={() =>
                          send({
                            action: "offer",
                            target: target.id,
                            give,
                            want,
                          })
                        }
                      >
                        Offer trade
                      </button>
                    </>
                  ) : (
                    <p>Stand near another wizard to exchange items.</p>
                  )}
                </>
              )}
              {panel === "talk" &&
                (near ? (
                  <>
                    <h2>{places[near].name}</h2>
                    {near === "gate" || near === "arena" ? (
                      <>
                        <p>
                          {near === "gate"
                            ? "Beyond this gate lie five zones of the Obsidian Abyss."
                            : "Challenge another Duo or Squad at Twilight Shrine Village."}
                        </p>
                        <button
                          className="plaque"
                          onClick={() => act("travel")}
                        >
                          {near === "gate" ? "Dungeon teams" : "Enter arena"}
                        </button>
                      </>
                    ) : (
                      <>
                        <Inventory bag={bag} />
                        {near === "trader" && (
                          <>
                            <p>
                              “Crystal for the forge? I take fresh moonfin too.”
                            </p>
                            <button onClick={() => act("buyShard")}>
                              Buy star crystal · 6 marks
                            </button>
                            <button
                              disabled={!bag.fish}
                              onClick={() => act("sellFish")}
                            >
                              Sell moonfin · 4 marks
                            </button>
                            <button
                              disabled={!bag.charm}
                              onClick={() => act("sellCharm")}
                            >
                              Sell pendant · 10 marks
                            </button>
                            <button onClick={() => act("store")}>
                              Browse spell store
                            </button>
                          </>
                        )}
                        {near === "herbalist" && (
                          <>
                            <p>
                              “A sprig of mint and a moonfin will put the wind
                              at your back.”
                            </p>
                            <button onClick={() => act("buyMint")}>
                              Buy wild mint · 2 marks
                            </button>
                            <button
                              disabled={!bag.mint || !bag.fish}
                              onClick={() => act("brew")}
                            >
                              Brew swift tonic · 1 mint + 1 moonfin
                            </button>
                            <button
                              disabled={!bag.tonic}
                              onClick={() => act("sellTonic")}
                            >
                              Sell tonic · 8 marks
                            </button>
                          </>
                        )}
                        {near === "forge" && (
                          <>
                            <p>
                              “Two crystals will hold a spark of starlight.”
                            </p>
                            <button
                              disabled={bag.shard < 2}
                              onClick={() => act("forge")}
                            >
                              Forge star pendant · 2 crystals
                            </button>
                          </>
                        )}
                        {near === "garden" && (
                          <>
                            <p>
                              “You'll catch two moonfin at once in rain. Look
                              under the old roots north of my garden for
                              crystals.”
                            </p>
                            <button onClick={() => go(stops.angler)}>
                              Walk to the pier
                            </button>
                          </>
                        )}
                      </>
                    )}
                  </>
                ) : (
                  <p>Walk closer to interact.</p>
                ))}
            </section>
          )}
          {notice && (
            <p className="king-notice" role="status">
              {notice}
            </p>
          )}
        </>
      )}
    </main>
  );
}
