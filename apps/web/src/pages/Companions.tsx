import { useState } from "react";
import { Link } from "react-router-dom";
import {
  species,
  breeds,
  bonus,
  ribbons,
  type Sanctuary,
  type Companion,
  type Species,
  type Ribbon,
} from "@obsidian/game-core";
import {
  familiarImage,
  firstPose,
  poses,
} from "../game/characters/familiarAtlas";
import { usePageData } from "../progression/common";
import { api } from "../progression/api";
function Portrait({
  kind,
  evolved = false,
}: {
  kind: Species;
  evolved?: boolean;
}) {
  const [x, y, w, h] = poses[firstPose(kind, evolved)]!;
  return (
    <span
      aria-hidden="true"
      className="pet-art"
      style={{
        aspectRatio: w / h,
        backgroundImage: "url(" + familiarImage + ")",
        backgroundPosition:
          (x / (1254 - w)) * 100 + "% " + (y / (1254 - h)) * 100 + "%",
        backgroundSize: (1254 / w) * 100 + "% " + (1254 / h) * 100 + "%",
      }}
    />
  );
}
export function CompanionLink() {
  const { data } = usePageData<Sanctuary>("/companions");
  const pet = data?.pets.find((p) => p.active);
  return (
    <Link to="/companions" aria-label="Companions" className="court-pet gilt">
      <Portrait kind={pet?.kind ?? "dragon"} evolved={!!pet?.evolved} />
      <span>
        Companions
        <small>
          {pet?.name ??
            (data?.pets.length ? "Summon a friend" : "Choose your first pet")}
          {data?.eggs ? " · " + data.eggs + " eggs" : ""}
        </small>
      </span>
    </Link>
  );
}
function Style({
  pet,
  save,
  busy,
}: {
  pet: Companion;
  save: (c: object) => void;
  busy: boolean;
}) {
  const [name, setName] = useState(pet.name),
    [color, setColor] = useState<Ribbon>(pet.color);
  return (
    <form
      className="pet-style"
      onSubmit={(e) => {
        e.preventDefault();
        save({ action: "style", kind: pet.kind, name, color });
      }}
    >
      <label>
        Companion name
        <input
          aria-label="Companion name"
          style={{ color: ribbons[color] }}
          required
          pattern="[A-Za-z0-9][A-Za-z0-9 \-]{0,15}"
          title="Start with a letter or digit. Use letters, digits, spaces or hyphens."
          maxLength={16}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <fieldset>
        <legend>Nameplate</legend>
        {(Object.keys(ribbons) as Ribbon[]).map((c) => (
          <button
            type="button"
            className="rune"
            key={c}
            aria-label={c}
            aria-pressed={color === c}
            onClick={() => setColor(c)}
            style={{ backgroundColor: ribbons[c] }}
          />
        ))}
      </fieldset>
      <button
        className="plaque"
        disabled={busy || (name === pet.name && color === pet.color)}
      >
        Save style
      </button>
    </form>
  );
}
export function Companions() {
  const { data, setData, error, setError } =
    usePageData<Sanctuary>("/companions");
  const [selection, select] = useState<Species>(),
    [preview, show] = useState(false),
    [busy, lock] = useState(false),
    [note, say] = useState("");
  const kind = selection ?? data?.pets.find((p) => p.active)?.kind ?? "dragon";
  const pet = data?.pets.find((p) => p.kind === kind),
    info = breeds[kind],
    grown = !!pet?.evolved || preview;
  async function send(cmd: object) {
    if (busy) return;
    lock(true);
    setError("");
    say("");
    try {
      const next = await api<Sanctuary>("/companions", cmd);
      setData(next);
      select(kind);
      show(false);
      const p = next.pets.find((p) => p.kind === kind)!;
      say(p.name + (p.active ? " will follow you." : " is resting."));
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to reach the sanctuary.",
      );
    } finally {
      lock(false);
    }
  }
  return (
    <main className="sanctuary">
      <header>
        <Link to="/" className="plaque">
          Lobby
        </Link>
        <h1>Companion Sanctuary</h1>
        <span>
          {data?.eggs ?? 0} rare {data?.eggs === 1 ? "egg" : "eggs"}
        </span>
      </header>
      {data && (
        <div className="pet-layout">
          <section className="pet-collection gilt">
            <h2>Collection · {data.pets.length}/4</h2>
            <div className="pet-grid">
              {species.map((k) => {
                const p = data.pets.find((x) => x.kind === k);
                return (
                  <button
                    key={k}
                    aria-pressed={kind === k}
                    aria-label={k}
                    disabled={busy}
                    onClick={() => {
                      select(k);
                      show(false);
                      say("");
                      setError("");
                    }}
                  >
                    <Portrait kind={k} evolved={!!p?.evolved} />
                    <strong>{p?.name ?? breeds[k].name}</strong>
                    <small>
                      {p?.active
                        ? "Following"
                        : p
                          ? "Resting"
                          : data.pets.length
                            ? "Unhatched"
                            : "Starter"}
                    </small>
                  </button>
                );
              })}
            </div>
            {data.pets.length < 4 && (
              <p>
                {!data.pets.length && "Choose your first companion free. "}Each
                eligible dungeon boss victory has a 20% chance to drop an egg.
                After four misses, the next win guarantees one.
              </p>
            )}
            {data.pets.length < 4 && (
              <p>{data.dryWins} / 4 wins without an egg</p>
            )}
          </section>
          <section className="pet-hero" aria-label="Companion preview">
            <h2 style={{ color: ribbons[pet?.color ?? "gold"] }}>
              {pet?.name ?? info.name}
            </h2>
            <p>{grown ? info.adult : info.young}</p>
            <Portrait kind={kind} evolved={grown} />
            {!pet?.evolved && (
              <button className="pet-preview" onClick={() => show(!preview)}>
                {preview ? "Show young form" : "Preview evolution"}
              </button>
            )}
            {pet ? (
              <button
                className="plaque"
                disabled={busy}
                onClick={() =>
                  void send({ action: pet.active ? "rest" : "summon", kind })
                }
              >
                {pet.active ? "Let rest" : "Summon"}
              </button>
            ) : (
              <button
                className="plaque"
                disabled={busy || (!!data.pets.length && !data.eggs)}
                onClick={() => void send({ action: "hatch", kind })}
              >
                {!data.pets.length
                  ? "Hatch free"
                  : data.eggs
                    ? "Hatch rare egg"
                    : "Rare egg needed"}
              </button>
            )}
          </section>
          <section className="pet-care gilt">
            <h2>{info.gift}</h2>
            <p>
              {grown && !pet?.evolved ? "Evolved preview · " : ""}+
              {bonus({ kind, evolved: grown }, kind)} {info.effect} in Arcane
              Kingdom.
            </p>
            {pet && (
              <Style
                key={kind}
                pet={pet}
                save={(c) => void send(c)}
                busy={busy}
              />
            )}
            {!pet?.evolved ? (
              <>
                <p>
                  Evolution costs 10 marks and 1 star crystal. You have{" "}
                  {data.marks} marks and {data.shard} crystals.
                </p>
                {pet && (
                  <button
                    className="plaque"
                    disabled={busy || data.marks < 10 || !data.shard}
                    onClick={() => void send({ action: "evolve", kind })}
                  >
                    Evolve
                  </button>
                )}
              </>
            ) : (
              <p>Fully evolved</p>
            )}
            <Link to="/kingdom">Visit Arcane Kingdom</Link>
          </section>
        </div>
      )}
      {error ? (
        <p className="pet-note" role="alert">
          {error}
        </p>
      ) : (
        <p className="pet-note" role="status">
          {data ? note : "Opening sanctuary…"}
        </p>
      )}
    </main>
  );
}
