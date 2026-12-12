import { Back, Figure } from "../components/Court";
import { readWizardSelection } from "../game/characters/selection";
import { useState } from "react";
import { SpellPreview } from "../components/SpellPreview";
import { iconStyle } from "../components/courtArt";
import { Link } from "react-router-dom";
import { wizards, type WizardClassId } from "@obsidian/game-assets";
import {
  abilitySlots,
  alternate,
  catalog,
  defaultEquipment,
  equippedAbilities,
  loadouts,
  type Equipment,
} from "@obsidian/game-core";
import { PartyConfirm } from "../components/PartyConfirm";
import { api } from "./api";
import {
  Feedback,
  field,
  PageShell,
  panel,
  usePageData,
  WalletBadges,
  type Balance,
} from "./common";

type Item = (typeof catalog)[number] & { owned: boolean };
interface StoreData {
  wallet: Balance;
  items: Item[];
}
interface VaultData {
  owned: string[];
  loadouts: (Equipment & { wizard: string; revision: number })[];
}

function WizardSelect({
  value,
  all,
  onChange,
}: {
  value: string;
  all?: boolean;
  onChange(value: string): void;
}) {
  return (
    <label className="block max-w-xs text-sm">
      Wizard class
      <select
        value={value}
        className={field}
        onChange={(event) => onChange(event.target.value)}
      >
        {all && <option value="">All wizards</option>}
        {Object.values(wizards).map((w) => (
          <option key={w.id} value={w.id}>
            {w.name}
          </option>
        ))}
      </select>
    </label>
  );
}

import { preferences } from "../settings/preferences";
export function Store() {
  const { data, setData, error, setError } = usePageData<StoreData>("/store");
  const [wizard, setWizard] = useState("");
  const [currency, setCurrency] = useState<"COINS" | "GEMS">("COINS");
  const [confirm, setConfirm] = useState<{ item: Item; requestKey: string }>();
  const [purchasing, setPurchasing] = useState(false);
  const [notice, setNotice] = useState("");
  async function buy() {
    if (!confirm || purchasing) return;
    setPurchasing(true);
    setError("");
    setNotice("");
    try {
      setData(
        await api<StoreData>("/store/purchase", {
          itemId: confirm.item.id,
          requestKey: confirm.requestKey,
        }),
      );
      setNotice(confirm.item.name + " is now in your Vault.");
      setConfirm(undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Purchase failed.");
      setConfirm(undefined);
    } finally {
      setPurchasing(false);
    }
  }
  return (
    <PageShell
      title="The Store"
      detail="Trade earned coins for a Skill 3 alternative or gems for an ultimate."
      badge={data && <WalletBadges balance={data.wallet} />}
    >
      <div className="mb-4 flex flex-wrap items-end gap-4">
        <WizardSelect value={wizard} onChange={setWizard} all />
        <div className="flex gap-2" aria-label="Ability categories">
          <button
            className="action"
            aria-pressed={currency === "COINS"}
            onClick={() => setCurrency("COINS")}
          >
            Skills
          </button>
          <button
            className="action"
            aria-pressed={currency === "GEMS"}
            onClick={() => setCurrency("GEMS")}
          >
            Ultimates
          </button>
        </div>
        <Link className="action ml-auto" to="/vault">
          Open Vault
        </Link>
      </div>
      <Feedback error={error} waiting={!data} />
      {notice && (
        <p
          role="status"
          data-testid="purchase-success"
          className="my-3 text-emerald-200"
        >
          {notice}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {data?.items
          .filter(
            (item) =>
              item.currency === currency && (!wizard || item.wizard === wizard),
          )
          .map((item) => {
            const available =
              item.currency === "COINS" ? data.wallet.coins : data.wallet.gems;
            return (
              <article
                className={panel}
                data-testid="store-item"
                data-item-id={item.id}
                key={item.id}
              >
                <SpellPreview
                  effect={alternate(item.wizard, item.slot, item.id)?.fx ?? ""}
                  name={item.name}
                />
                <p
                  className="text-xs uppercase tracking-wider"
                  style={{ color: wizards[item.wizard].primaryColor }}
                >
                  {wizards[item.wizard].name}
                </p>
                <h2 className="mt-1 font-serif text-2xl text-gold">
                  {item.name}
                </h2>
                <p className="mt-2 min-h-10 text-sm text-slate-300">
                  {item.description}
                </p>
                <p className="mt-2 text-xs text-iris">
                  {item.mana} MP · {(item.cooldownMs / 1000).toFixed(1)} s
                  cooldown
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm text-gold">
                    {item.price} {item.currency.toLowerCase()}
                  </span>
                  <button
                    className="action"
                    disabled={item.owned || available < item.price}
                    onClick={() =>
                      setConfirm({ item, requestKey: crypto.randomUUID() })
                    }
                  >
                    {item.owned
                      ? "Owned"
                      : available < item.price
                        ? "Insufficient funds"
                        : "Purchase"}
                  </button>
                </div>
              </article>
            );
          })}
      </div>
      {confirm && (
        <PartyConfirm
          title={confirm.item.name}
          detail={`Spend ${confirm.item.price} ${confirm.item.currency.toLowerCase()} to own this ability and equip it in the Vault.`}
          confirm={purchasing ? "Purchasing…" : "Confirm purchase"}
          onCancel={() => {
            if (!purchasing) setConfirm(undefined);
          }}
          onConfirm={() => void buy()}
        />
      )}
    </PageShell>
  );
}

export function Vault() {
  const { data, setData, error, setError } = usePageData<VaultData>("/vault");
  const [wizard, setWizard] = useState<WizardClassId>(
    () => readWizardSelection(null)?.id ?? "fire",
  );
  const [edits, setEdits] = useState<Partial<Record<WizardClassId, Equipment>>>(
    {},
  );
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const persisted =
    data?.loadouts.find((entry) => entry.wizard === wizard) ?? defaultEquipment;
  const draft = edits[wizard] ?? persisted;
  const effective = equippedAbilities(wizard, draft);

  const coin = catalog.find(
    (item) => item.wizard === wizard && item.slot === "SKILL_3",
  )!;
  const gem = catalog.find(
    (item) => item.wizard === wizard && item.slot === "ULTIMATE",
  )!;
  async function save() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      setData(
        await api<VaultData>("/vault/equip", {
          wizard,
          skill3: draft.skill3,
          ultimate: draft.ultimate,
        }),
      );
      setNotice("Loadout saved for future runs.");
      setEdits((all) => {
        const next = { ...all };
        delete next[wizard];
        return next;
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Save failed.");
    } finally {
      setBusy(false);
    }
  }

  const [index, choose] = useState(0);
  const [filter, filterBy] = useState("All");
  const slot = abilitySlots[index]!,
    ability = effective[slot];
  return (
    <main className="court-screen armory">
      <nav className="court-tabs" aria-label="Vault sections">
        <Back />
        <h1 aria-current="page">
          Inventory<span className="sr-only"> · The Vault</span>
        </h1>
        <Link to="/store" aria-label="Open Store">
          Store
        </Link>
        <Link to="/characters">Wizards</Link>
        <Link to="/quests">Quests</Link>
        <Link to="/profile">Profile</Link>
      </nav>
      <div className="select-body">
        <nav className="court-filters" aria-label="Ability type">
          {["All", "Basic", "Skills", "Ultimates"].map((name, i) => (
            <button
              key={name}
              className="rune"
              aria-label={name}
              title={name}
              aria-pressed={filter === name}
              onClick={() => filterBy(name)}
            >
              <span
                className="filter-mark"
                style={{
                  backgroundPosition:
                    "5.85% " + [19.6, 30.8, 41.55, 52.9][i] + "%",
                }}
              />
            </button>
          ))}
        </nav>
        <div className="spell-list">
          {Object.values(wizards).map(({ id, name }) => {
            const spells = equippedAbilities(
              id,
              edits[id] ??
                data?.loadouts.find((x) => x.wizard === id) ??
                defaultEquipment,
            );
            return abilitySlots.map((key, i) =>
              filter === "All" ||
              filter ===
                (i === 0
                  ? "Basic"
                  : key === "ULTIMATE"
                    ? "Ultimates"
                    : "Skills") ? (
                <button
                  key={id + key}
                  title={name + " · " + spells[key].name}
                  aria-label={name + " · " + spells[key].name}
                  aria-pressed={id === wizard && i === index}
                  onClick={() => {
                    choose(i);
                    setWizard(id);
                    setNotice("");
                  }}
                >
                  <i style={iconStyle(id, i)} />
                </button>
              ) : null,
            );
          })}
        </div>
        <Figure id={wizard} />
        <section className="court-info gilt">
          <i style={iconStyle(wizard, index)} />
          <h2>{ability.name}</h2>
          <p>
            {ability.mana} MP · {ability.cooldownMs / 1000} s cooldown
          </p>
          <Feedback error={error} waiting={!data} />
          <WizardSelect
            value={wizard}
            onChange={(v) => {
              setWizard(v as WizardClassId);
              setNotice("");
            }}
          />
          <label className="mb-4 block text-sm">
            Skill 3 ({preferences().keys.SKILL_3})
            <select
              className={field}
              value={draft.skill3 ?? ""}
              onChange={(event) =>
                setEdits({
                  ...edits,
                  [wizard]: { ...draft, skill3: event.target.value || null },
                })
              }
            >
              <option value="">
                {loadouts[wizard].abilities.SKILL_3.name} · Default
              </option>
              <option value={coin.id} disabled={!data?.owned.includes(coin.id)}>
                {coin.name}
                {data?.owned.includes(coin.id) ? "" : " · Locked"}
              </option>
            </select>
          </label>
          <label className="block text-sm">
            Ultimate ({preferences().keys.ULTIMATE})
            <select
              className={field}
              value={draft.ultimate ?? ""}
              onChange={(event) =>
                setEdits({
                  ...edits,
                  [wizard]: { ...draft, ultimate: event.target.value || null },
                })
              }
            >
              <option value="">
                {loadouts[wizard].abilities.ULTIMATE.name} · Default
              </option>
              <option value={gem.id} disabled={!data?.owned.includes(gem.id)}>
                {gem.name}
                {data?.owned.includes(gem.id) ? "" : " · Locked"}
              </option>
            </select>
          </label>
          <button
            className="action mt-4"
            disabled={!data || busy}
            onClick={() => void save()}
          >
            Save loadout
          </button>
          {notice && (
            <p role="status" className="mt-3 text-sm text-emerald-200">
              {notice}
            </p>
          )}
        </section>
      </div>
      <footer className="court-actions">
        <Link to="/">Back</Link>
        <div className="equipped">
          {abilitySlots.map((key, i) => {
            const alt =
              key === "SKILL_3"
                ? alternate(wizard, key, draft.skill3)
                : key === "ULTIMATE"
                  ? alternate(wizard, key, draft.ultimate)
                  : undefined;
            return (
              <button
                key={key}
                data-testid="vault-slot"
                data-slot={key}
                title={effective[key].name}
                aria-pressed={key === slot}
                onClick={() => choose(i)}
              >
                <i style={iconStyle(wizard, i)} />
                <span className="sr-only">
                  {effective[key].name} {alt ? "Alternate" : ""}
                </span>
              </button>
            );
          })}
        </div>
        <Link to="/settings">Settings</Link>
      </footer>
    </main>
  );
}
