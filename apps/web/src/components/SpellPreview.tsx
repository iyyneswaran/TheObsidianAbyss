import { useEffect, useRef, useState } from "react";
import { combatEffects, type PixelFxAtlas } from "@obsidian/game-assets";

export function SpellPreview({
  effect,
  name,
}: {
  effect: string;
  name: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const asset = combatEffects.get(effect);
    const abort = new AbortController();
    let frame = 0;
    let active = true;
    setFailed(false);
    if (!asset) {
      setFailed(true);
      return;
    }
    void (async () => {
      const response = await fetch("/" + asset.metadataPath, {
        signal: abort.signal,
      });
      if (!response.ok) throw new Error("Spell art unavailable");
      const atlas = (await response.json()) as PixelFxAtlas;
      const image = new Image();
      image.src = "/" + asset.texturePath;
      await image.decode();
      if (!active) return;
      const context = canvas.current?.getContext("2d");
      if (!context || !atlas.frames.length) return;
      const duration = atlas.frames.reduce((sum, f) => sum + f.duration, 0);
      const start = performance.now();
      const draw = (now: number) => {
        let time = playing ? (now - start) % (duration + 450) : duration * 0.45;
        const selected = atlas.frames.find((f) => {
          time -= f.duration;
          return time < 0;
        });
        context.clearRect(0, 0, 320, 180);
        if (selected) {
          const { x, y, w, h } = selected.frame;
          const scale = Math.min(280 / w, 160 / h);
          context.imageSmoothingEnabled = false;
          context.drawImage(
            image,
            x,
            y,
            w,
            h,
            (320 - w * scale) / 2,
            (180 - h * scale) / 2,
            w * scale,
            h * scale,
          );
        }
        if (playing) frame = requestAnimationFrame(draw);
      };
      draw(start);
    })().catch(() => {
      if (active) setFailed(true);
    });
    return () => {
      active = false;
      abort.abort();
      cancelAnimationFrame(frame);
    };
  }, [effect, playing]);
  return (
    <div className="spell-preview">
      <canvas
        ref={canvas}
        width={320}
        height={180}
        role="img"
        aria-label={name + " spell effect"}
      />
      {failed ? (
        <p>Spell preview unavailable</p>
      ) : (
        <button
          type="button"
          onClick={() => setPlaying((v) => !v)}
          aria-pressed={playing}
        >
          {playing ? "Pause preview" : "Preview spell"}
        </button>
      )}
    </div>
  );
}
