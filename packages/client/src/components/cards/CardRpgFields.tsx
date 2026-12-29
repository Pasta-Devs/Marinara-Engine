import { useState, type ReactNode } from "react";
import { Plus, X } from "lucide-react";

import {
  createDefaultRpgStatPools,
  syncRpgHpFromPools,
  type RPGStatsConfig,
  type RPGStatPool,
} from "@marinara-engine/shared";
import { ColorField } from "../ui/ColorPicker";
import { DraftNumberInput } from "../ui/DraftNumberInput";
import { translate } from "../../localization/i18n";

export const DEFAULT_RPG_STATS: RPGStatsConfig = {
  enabled: false,
  attributes: [
    { name: "STR", value: 10 },
    { name: "DEX", value: 10 },
    { name: "CON", value: 10 },
    { name: "INT", value: 10 },
    { name: "WIS", value: 10 },
    { name: "CHA", value: 10 },
  ],
  hp: { value: 100, max: 100 },
  pools: createDefaultRpgStatPools(),
};

export interface CardRpgFieldsLabels {
  pools: string;
  attributes: string;
  add: string;
  name: string;
  poolFallback: string;
  removePoolFallback: string;
  removeAttributeFallback: string;
  poolAria: {
    color: (name: string) => string;
    value: (name: string) => string;
    max: (name: string) => string;
    remove: (name: string) => string;
  };
}

export interface CardRpgPoolIcons {
  render: (pool: RPGStatPool, index: number) => ReactNode;
  onRemap?: (previousPools: RPGStatPool[], nextPools: RPGStatPool[], mapIndex: (nextIndex: number) => number) => void;
}

export interface CardRpgFieldsProps {
  attributes: RPGStatsConfig["attributes"];
  pools: RPGStatPool[];
  hp: RPGStatsConfig["hp"];
  onChange: (patch: Partial<RPGStatsConfig>) => void;
  labels: CardRpgFieldsLabels;
  /** Character commits a trimmed name on blur; Persona edits live. */
  poolNameMode?: "draft" | "live";
  onDraftChange?: () => void;
  /** A draft pool name was committed (its blur): the typed text is in the stats now. */
  onDraftCommit?: () => void;
  poolIcons?: CardRpgPoolIcons;
  poolsClassName?: string;
  attributesClassName?: string;
}

function createNewRpgPool(existing: readonly RPGStatPool[]): RPGStatPool {
  const used = new Set(existing.map((pool) => pool.name.trim().toLowerCase()).filter(Boolean));
  let index = existing.length + 1;
  let name = translate("ui.cards.cardrpgfields.poolNumber", { number: index });
  while (used.has(name.toLowerCase())) {
    name = translate("ui.cards.cardrpgfields.poolNumber", { number: ++index });
  }
  return { name, value: 100, max: 100, color: "#a78bfa" };
}

export function CardRpgFields({
  attributes,
  pools,
  hp,
  onChange,
  labels,
  poolNameMode = "live",
  onDraftChange,
  onDraftCommit,
  poolIcons,
  poolsClassName = "space-y-3",
  attributesClassName = "space-y-3",
}: CardRpgFieldsProps) {
  // A pool's maximum input keeps its own text while focused (a cleared field shows empty, not 1). Each valid keystroke
  // writes the maximum and clamps the value the pool had before the edit (`value`), not the current one: typing "200"
  // over 100 passes through 2 and 20, and clamping the current value would leave 2 behind. The draft stays within its
  // maximum at every keystroke, so a save mid-typing sends a valid pool. Until the first keystroke the field shows the
  // pool's maximum as it is (a refetch shows through). A value that changed from elsewhere (it isn't
  // the one this input last wrote) becomes the new value to keep.
  const [maxEdit, setMaxEdit] = useState<{
    index: number;
    text: string;
    typed: boolean;
    value: number;
    wrote: number | null;
  } | null>(null);

  const replacePools = (nextPools: RPGStatPool[]) => {
    onChange({ pools: nextPools, hp: syncRpgHpFromPools(nextPools, hp) });
  };

  const addPool = () => {
    replacePools([...pools, createNewRpgPool(pools)]);
  };

  const updatePool = (index: number, patch: Partial<RPGStatPool>) => {
    const nextPools = pools.map((pool, poolIndex) => (poolIndex === index ? { ...pool, ...patch } : pool));
    if (typeof patch.name === "string" && patch.name !== pools[index]?.name) {
      poolIcons?.onRemap?.(pools, nextPools, (nextIndex) => nextIndex);
    }
    replacePools(nextPools);
  };

  const removePool = (index: number) => {
    const nextPools = pools.filter((_, poolIndex) => poolIndex !== index);
    poolIcons?.onRemap?.(pools, nextPools, (nextIndex) => (nextIndex < index ? nextIndex : nextIndex + 1));
    replacePools(nextPools);
  };

  const updateAttributeName = (index: number, name: string) => {
    onChange({
      attributes: attributes.map((attribute, attributeIndex) =>
        attributeIndex === index ? { ...attribute, name } : attribute,
      ),
    });
  };

  const updateAttributeValue = (index: number, value: number) => {
    onChange({
      attributes: attributes.map((attribute, attributeIndex) =>
        attributeIndex === index ? { ...attribute, value } : attribute,
      ),
    });
  };

  const addAttribute = () => {
    onChange({ attributes: [...attributes, { name: "NEW", value: 10 }] });
  };

  const removeAttribute = (index: number) => {
    onChange({ attributes: attributes.filter((_, attributeIndex) => attributeIndex !== index) });
  };

  return (
    <>
      <div className={poolsClassName}>
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">{labels.pools}</h3>
          <button
            type="button"
            onClick={addPool}
            className="mari-chrome-accent-surface mari-accent-animated flex items-center gap-1 rounded-lg px-2.5 py-1 text-[0.6875rem] font-medium transition-colors"
          >
            <Plus size="0.75rem" />
            {labels.add}
          </button>
        </div>
        <div className="space-y-2">
          {pools.map((pool, i) => (
            <div
              key={i}
              className={
                poolIcons
                  ? "grid gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 sm:grid-cols-[auto_2rem_minmax(0,1fr)_5rem_5rem_auto] sm:items-center"
                  : "grid gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 sm:grid-cols-[auto_minmax(0,1fr)_5rem_5rem_auto] sm:items-center"
              }
            >
              <ColorField
                value={pool.color}
                onChange={(color) => updatePool(i, { color })}
                label={labels.poolAria.color(pool.name || labels.poolFallback)}
              />
              {poolIcons?.render(pool, i)}
              {poolNameMode === "draft" ? (
                <input
                  key={pool.name}
                  defaultValue={pool.name}
                  onChange={onDraftChange}
                  onBlur={(e) => {
                    const name = e.currentTarget.value.trim() || pool.name;
                    e.currentTarget.value = name;
                    if (name !== pool.name) updatePool(i, { name });
                    onDraftCommit?.();
                  }}
                  className="min-w-0 rounded-lg border border-[var(--border)] bg-[var(--input)] px-2 py-1 text-xs font-medium"
                  placeholder={labels.name}
                />
              ) : (
                <input
                  value={pool.name}
                  onChange={(e) => updatePool(i, { name: e.target.value })}
                  className="min-w-0 rounded-lg border border-[var(--border)] bg-[var(--input)] px-2 py-1 text-xs font-medium"
                  placeholder={labels.name}
                />
              )}
              <DraftNumberInput
                value={pool.value}
                // The card route refuses a value above the maximum.
                min={0}
                max={pool.max}
                allowEmpty
                commitOnValidChange
                onCommit={(next) => updatePool(i, { value: next ?? 0 })}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--input)] px-2 py-1 text-center text-xs"
                ariaLabel={labels.poolAria.value(pool.name || labels.poolFallback)}
              />
              <input
                type="number"
                value={maxEdit?.index === i && maxEdit.typed ? maxEdit.text : pool.max}
                onFocus={() =>
                  setMaxEdit({ index: i, text: String(pool.max), typed: false, value: pool.value, wrote: null })
                }
                onChange={(e) => {
                  const text = e.target.value;
                  const current = maxEdit?.index === i ? maxEdit : { value: pool.value, wrote: null };
                  const value = pool.value === (current.wrote ?? current.value) ? current.value : pool.value;
                  const parsed = parseInt(text);
                  if (!Number.isFinite(parsed) || parsed < 1) {
                    setMaxEdit({ index: i, text, typed: true, value, wrote: current.wrote });
                    return;
                  }
                  const next = Math.min(value, parsed);
                  setMaxEdit({ index: i, text, typed: true, value, wrote: next });
                  updatePool(i, { max: parsed, value: next });
                }}
                onBlur={() => setMaxEdit(null)}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--input)] px-2 py-1 text-center text-xs"
                min={1}
                aria-label={labels.poolAria.max(pool.name || labels.poolFallback)}
              />
              <button
                type="button"
                onClick={() => removePool(i)}
                className="rounded-lg p-1 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--primary)]/15 hover:text-[var(--primary)]"
                aria-label={labels.poolAria.remove(pool.name || labels.removePoolFallback)}
              >
                <X size="0.75rem" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className={attributesClassName}>
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">{labels.attributes}</h3>
          <button
            type="button"
            onClick={addAttribute}
            className="mari-chrome-accent-surface mari-accent-animated flex items-center gap-1 rounded-lg px-2.5 py-1 text-[0.6875rem] font-medium transition-colors"
          >
            <Plus size="0.75rem" />
            {labels.add}
          </button>
        </div>

        <div className="space-y-2">
          {attributes.map((attr, i) => (
            <div
              key={i}
              className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2"
            >
              <input
                value={attr.name}
                onChange={(e) => updateAttributeName(i, e.target.value)}
                className="w-20 rounded-lg border border-[var(--border)] bg-[var(--input)] px-2 py-1 text-xs font-medium"
                placeholder={labels.name}
              />
              <DraftNumberInput
                value={attr.value}
                allowEmpty
                commitOnValidChange
                onCommit={(next) => updateAttributeValue(i, next ?? 0)}
                className="w-16 rounded-lg border border-[var(--border)] bg-[var(--input)] px-2 py-1 text-center text-xs"
              />
              <button
                type="button"
                aria-label={labels.poolAria.remove(attr.name || labels.removeAttributeFallback)}
                onClick={() => removeAttribute(i)}
                className="rounded-lg p-1 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--primary)]/15 hover:text-[var(--primary)]"
              >
                <X size="0.75rem" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
