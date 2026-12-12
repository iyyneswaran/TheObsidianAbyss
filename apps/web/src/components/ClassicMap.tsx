import { useEffect, useState } from "react";
import { party } from "../multiplayer/party";
import { gameInput, keyName, preferences } from "../settings/preferences";

export function ClassicMap({ image }: { image: string }) {
  const [expanded, setExpanded] = useState(false),
    [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((v) => v + 1), 350);
    function key(e: KeyboardEvent) {
      if (gameInput(e) && keyName(e) === preferences().keys.map)
        setExpanded((v) => !v);
    }
    window.addEventListener("keydown", key);
    return () => {
      clearInterval(t);
      window.removeEventListener("keydown", key);
    };
  }, []);
  return (
    <aside
      aria-label="Expedition map"
      className={"raid-frame classic-map " + (expanded ? "expanded" : "")}
    >
      <button aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        <strong>The Obsidian Abyss</strong>
        <small>
          {party.getSnapshot().boss ? "Shadow Throne" : "Classic dungeon"} ·{" "}
          {preferences().keys.map}
        </small>
      </button>
      <svg
        role="img"
        aria-label="Dungeon terrain and live party"
        viewBox="0 0 80 64"
      >
        <image
          href={image}
          width="80"
          height="64"
          style={{ imageRendering: "pixelated" }}
        />
        {[...(party.world?.players ?? [])].map(([id, p]) => (
          <circle
            key={id}
            cx={p.x / 32}
            cy={p.y / 32}
            r={1.6}
            fill={id === party.getSnapshot().playerId ? "#ffda70" : "#97fff6"}
          />
        ))}
      </svg>
    </aside>
  );
}
