import { Link } from "react-router-dom";
import { figurePosition } from "./courtArt";
import type { WizardClassId } from "@obsidian/game-assets";
import { WalletBadges, usePageData, type Balance } from "../progression/common";
export function Figure({
  id,
  portrait = false,
}: {
  id: WizardClassId;
  portrait?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={portrait ? "court-face" : "court-figure"}
    >
      <span
        style={{
          backgroundPosition: figurePosition(id),
        }}
        data-testid={portrait ? "wizard-preview-" + id : undefined}
      />
    </span>
  );
}
export function Purse() {
  const { data } = usePageData<Balance>("/wallet");
  return (
    <aside className="court-purse gilt">
      {data && <WalletBadges balance={data} />}
      <Link aria-label="Visit store" to="/store" className="rune">
        <span>+</span>
      </Link>
      <Link aria-label="View quests" to="/quests" className="rune">
        <span>!</span>
      </Link>
    </aside>
  );
}
export function Back({ label = "Home" }: { label?: string }) {
  return (
    <Link aria-label={label} to="/" className="rune">
      <span>«</span>
    </Link>
  );
}
export function Crest() {
  return (
    <h1 className="court-crest">
      <img src="/assets/court/logo.png" alt="The Obsidian Abyss" />
    </h1>
  );
}
export function Stat({
  label,
  value,
  max,
}: {
  label: string;
  value: number;
  max: number;
}) {
  return (
    <div className="court-stat">
      {label}
      <span>{value}</span>
      <progress aria-label={label} value={value} max={max} />
    </div>
  );
}
