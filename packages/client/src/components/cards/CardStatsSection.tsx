import { useState } from "react";
import { Braces, Plus, X } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import {
  TRACKING_NOTE_MAX,
  defaultPersonaBars,
  isJsonRecord,
  normalizePersonaStatBarParts,
  normalizeRpgStatPools,
  personaFromCard,
  PERSONA_STAT_RANGE_LABEL_MAX,
  PERSONA_STAT_RANGES_MAX,
  type CardLibrary,
  type CharacterData,
  type CharacterTrackerCustomFieldDefault,
  type PersonaStatBar,
  type PersonaStatBarPart,
  type PersonaStatsConfig,
  type RPGStatsConfig,
  type TrackerCardColorConfig,
} from "@marinara-engine/shared";
import {
  getStatNameOccurrence,
  remapStatIconAssignments,
  resolveStatIconAssignment,
  setStatIconAssignment,
} from "../../lib/stat-icon-assignments";
import { layoutStateJson, stateValuesEqual } from "../../lib/state-editor/state-editor-json";
import { parseTrackerCardColorConfig } from "../../lib/tracker-card-colors";
import { CharacterCombatIconSection, PersonaCombatIconSection } from "../characters/GameModeIconSection";
import { ClassicCardSection } from "../overhaul/ClassicCardSection";
import { SettingsSwitch } from "../panels/settings/SettingControls";
import { parsePersonaBarsJson } from "../personas/persona-card-view";
import { RulesetSheetsSection } from "../rulesets/RulesetSheetsSection";
import { ColorField } from "../ui/ColorPicker";
import { DraftNumberInput } from "../ui/DraftNumberInput";
import { StateEditModeSwitch, type StateEditMode } from "../ui/state-editor/StateEditModeSwitch";
import { StateJsonError, StateJsonField } from "../ui/state-editor/StateJsonField";
import { StatIconPicker } from "../ui/StatIconPicker";
import { CardProseSectionHeader as SectionHeader } from "./CardProse";
import { CardRpgFields, DEFAULT_RPG_STATS } from "./CardRpgFields";
import { lowestPersonaBarMax, PersonaBarOptions } from "./PersonaBarOptions";
import { trackerWithStatIcons } from "./card-editor-fields";
import { extensionsOf } from "./card-editor-fields";

const PERSONA_STATS_HELP =
  "Status bars represent your persona's physical and mental state, such as hunger, energy, or mood. The Persona Stats agent adjusts values realistically based on what happens in the narrative. Bars are displayed in the HUD widget during chat with color-coded gradients. Values set here serve as the initial defaults for new conversations.";

const PERSONA_RPG_ATTRIBUTES_HELP =
  "HP is injected into the prompt so the AI knows your persona's current health. Attributes are custom stats, like STR or DEX, that define your persona's capabilities. The Character Tracker agent can adjust values based on combat, healing, and narrative events. Values set here serve as the initial/default state for new conversations.";

// The tab's view of a persona without stats (the RPG stats show their own defaults, unsaved).
const DEFAULT_PERSONA_STATS: PersonaStatsConfig = {
  enabled: false,
  bars: defaultPersonaBars(),
};

/** Why the Status Bars JSON can't use an optional part of a bar. */
const PERSONA_BAR_PART_ERRORS: Record<PersonaStatBarPart, string> = {
  min: "ui.personas.personastatstab.barsJsonBadMin",
  direction: "ui.personas.personastatstab.barsJsonBadDirection",
  trackingNote: "ui.personas.personastatstab.barsJsonBadTrackingNote",
  ranges: "ui.personas.personastatstab.barsJsonBadRanges",
};

/** The tracker fields a card starts with, in either library. Only Persona Stats reads tracking notes (#11940). */
function TrackerCustomFieldsCard({
  value,
  onChange,
  description,
  emptyText,
  withTrackingNotes = false,
}: {
  value: unknown;
  onChange: (fields: CharacterTrackerCustomFieldDefault[]) => void;
  description: string;
  emptyText: string;
  withTrackingNotes?: boolean;
}) {
  const { t: localizeUi } = useUiTranslation();
  // An imported card can carry rows that are not fields at all.
  const fields = Array.isArray(value)
    ? (value.filter(isJsonRecord) as Partial<CharacterTrackerCustomFieldDefault>[])
    : [];
  const save = (next: typeof fields) => onChange(next as CharacterTrackerCustomFieldDefault[]);
  const update = (index: number, patch: Partial<CharacterTrackerCustomFieldDefault>) =>
    save(fields.map((field, fieldIndex) => (fieldIndex === index ? { ...field, ...patch } : field)));

  return (
    <div className="mari-editor-card">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="mari-editor-card-title">{localizeUi("ui.characters.statstab.trackerCustomFields")}</h3>
          <p className="mt-0.5 text-[0.6875rem] leading-relaxed text-[var(--muted-foreground)]">{description}</p>
        </div>
        <button
          type="button"
          onClick={() => save([...fields, { name: "", value: "" }])}
          className="mari-chrome-accent-surface mari-accent-animated flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-[0.6875rem] font-medium transition-colors"
        >
          <Plus size="0.75rem" />
          {localizeUi("ui.characters.metadatatab.add")}
        </button>
      </div>

      {fields.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[var(--border)] px-3 py-4 text-center text-xs text-[var(--muted-foreground)]">
          {emptyText}
        </p>
      ) : (
        <div className="space-y-2">
          {fields.map((field, index) => (
            <div
              key={index}
              className="grid gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_auto] sm:items-center"
            >
              <input
                value={field.name ?? ""}
                onChange={(event) => update(index, { name: event.target.value })}
                className="min-w-0 rounded-lg border border-[var(--border)] bg-[var(--input)] px-2 py-1 text-xs font-medium"
                placeholder={localizeUi("ui.characters.statstab.trackerFieldName")}
                aria-label={localizeUi("ui.characters.statstab.trackerFieldName")}
              />
              <input
                value={field.value ?? ""}
                onChange={(event) => update(index, { value: event.target.value })}
                className="min-w-0 rounded-lg border border-[var(--border)] bg-[var(--input)] px-2 py-1 text-xs"
                placeholder={localizeUi("ui.characters.statstab.initialValue")}
                aria-label={localizeUi("ui.characters.statstab.initialValue")}
              />
              {withTrackingNotes && (
                <textarea
                  value={field.trackingNote ?? ""}
                  onChange={(event) => update(index, { trackingNote: event.target.value || undefined })}
                  rows={2}
                  maxLength={TRACKING_NOTE_MAX}
                  className="min-w-0 resize-y rounded-lg border border-[var(--border)] bg-[var(--input)] px-2 py-1 text-xs sm:col-span-full sm:row-start-2"
                  placeholder={localizeUi("ui.personas.personastatstab.trackingNotePlaceholder")}
                  aria-label={localizeUi("ui.personas.personastatstab.trackingNote")}
                />
              )}
              <button
                type="button"
                onClick={() => save(fields.filter((_, fieldIndex) => fieldIndex !== index))}
                className="rounded-lg p-1 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--primary)]/15 hover:text-[var(--primary)]"
                title={localizeUi("ui.characters.statstab.removeTrackerField")}
                aria-label={localizeUi("ui.characters.statstab.removeTrackerField")}
              >
                <X size="0.75rem" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Characters: RPG stats and the tracker's custom-field defaults. */
function CharacterStats({
  data,
  updateExtension,
  onDraftChange,
  onDraftCommit,
  cardId: characterId,
  avatarUrl,
}: {
  data: CharacterData;
  updateExtension: (key: string, value: unknown) => void;
  onDraftChange: () => void;
  onDraftCommit: () => void;
  cardId: string | null;
  avatarUrl: string | null;
}) {
  const { t: localizeUi } = useUiTranslation();
  const stats: RPGStatsConfig = (data.extensions.rpgStats as RPGStatsConfig) ?? DEFAULT_RPG_STATS;
  const pools = normalizeRpgStatPools(stats);
  const trackerCardAppearance = parseTrackerCardColorConfig(data.extensions.trackerCardColors);

  const updateStatIcons = (statIcons: NonNullable<typeof trackerCardAppearance.statIcons>) => {
    // Only the icons: the paint is saved in Tracker card settings and stays as stored.
    updateExtension("trackerCardColors", trackerWithStatIcons(data.extensions.trackerCardColors, statIcons, true));
  };

  const update = (patch: Partial<RPGStatsConfig>) => {
    updateExtension("rpgStats", { ...stats, ...patch });
  };

  return (
    <div className="mari-editor-stack">
      <SettingsSwitch
        label={<span className="font-medium">{localizeUi("ui.characters.statstab.enableRpgStats")}</span>}
        description={localizeUi("ui.characters.statstab.statsWillBeInjectedIntoThePromptAndTracked")}
        checked={stats.enabled}
        onChange={(checked) => update({ enabled: checked })}
        labelPosition="start"
        className="justify-between rounded-xl border border-[var(--border)] bg-[var(--card)] p-4"
        labelClassName="text-sm"
      />

      <div className="mari-editor-grid">
        <div className="mari-editor-stack">
          {stats.enabled && (
            <CardRpgFields
              attributes={stats.attributes}
              pools={pools}
              hp={stats.hp}
              onChange={update}
              poolNameMode="draft"
              onDraftChange={onDraftChange}
              onDraftCommit={onDraftCommit}
              labels={{
                pools: localizeUi("ui.characters.statstab.pools"),
                attributes: localizeUi("ui.characters.statstab.attributes"),
                add: localizeUi("ui.characters.metadatatab.add"),
                name: localizeUi("ui.characters.metadatatab.name"),
                poolFallback: localizeUi("ui.characters.statstab.pool"),
                removePoolFallback: localizeUi("ui.characters.statstab.pool_51a4b13"),
                removeAttributeFallback: localizeUi("ui.characters.statstab.attributeFallback"),
                poolAria: {
                  color: (value1) => localizeUi("ui.characters.statstab.value1Color", { value1 }),
                  value: (value1) => localizeUi("ui.characters.statstab.value1Value", { value1 }),
                  max: (value1) => localizeUi("ui.characters.statstab.value1Max", { value1 }),
                  remove: (value1) => localizeUi("ui.characters.statstab.removeValue1", { value1 }),
                },
              }}
              poolIcons={{
                render: (pool, index) => (
                  <StatIconPicker
                    value={resolveStatIconAssignment(
                      trackerCardAppearance.statIcons ?? [],
                      pool.name,
                      getStatNameOccurrence(pools, index),
                    )}
                    statName={pool.name}
                    onSelect={(icon) =>
                      updateStatIcons(
                        setStatIconAssignment(
                          trackerCardAppearance.statIcons ?? [],
                          pool.name,
                          getStatNameOccurrence(pools, index),
                          icon ?? undefined,
                        ),
                      )
                    }
                  />
                ),
                onRemap: (previousPools, nextPools, mapIndex) =>
                  updateStatIcons(
                    remapStatIconAssignments(trackerCardAppearance.statIcons ?? [], previousPools, nextPools, mapIndex),
                  ),
              }}
            />
          )}

          <CharacterCombatIconSection
            characterId={characterId}
            name={data.name}
            avatarUrl={avatarUrl}
            value={data.extensions.combatIcon}
            onChange={(choice) => updateExtension("combatIcon", choice ?? null)}
          />

          {/* MRPG: the card's starting tree and strong and weak stats for MRPG games. */}
          <ClassicCardSection
            value={data.extensions.classic}
            onChange={(classic) => updateExtension("classic", classic)}
            description={[data.description, data.personality].filter(Boolean).join(" ")}
          />
        </div>
        <div className="mari-editor-stack">
          <TrackerCustomFieldsCard
            value={data.extensions.trackerCustomFieldDefaults}
            onChange={(fields) => updateExtension("trackerCustomFieldDefaults", fields)}
            description={localizeUi("ui.characters.statstab.trackerCustomFieldsDescription")}
            emptyText={localizeUi("ui.characters.statstab.noTrackerCustomFields")}
          />

          <RulesetSheetsSection
            sheets={data.extensions.rulesetSheets as Record<string, unknown> | undefined}
            onChange={(sheets) => updateExtension("rulesetSheets", sheets)}
          />
        </div>
      </div>
    </div>
  );
}

/** Personas: MRPG class, status bars and RPG attributes; the persona setter keeps the parts-only write. */
function PersonaStats({
  cardId: personaId,
  data,
  updateExtension,
  avatarUrl,
}: {
  cardId: string | null;
  data: CharacterData;
  updateExtension: (key: string, value: unknown) => void;
  avatarUrl: string | null;
}) {
  const { t: localizeUi } = useUiTranslation();
  const [barsMode, setBarsMode] = useState<StateEditMode>("fields");
  /** The bars whose options are open, by position. */
  const [openBars, setOpenBars] = useState<number[]>([]);
  const [barsJson, setBarsJson] = useState<{ personaId: string | null; bars: unknown; text: string } | null>(null);
  // The persona's stats as the card projects them; the persona setter writes back only the parts that changed.
  const persona = personaFromCard({ ...data, extensions: extensionsOf(data) } as CharacterData);
  const trackerCardColors = parseTrackerCardColorConfig(persona.trackerCardColors);
  const parsed = persona.personaStats ?? DEFAULT_PERSONA_STATS;

  const save = (next: PersonaStatsConfig) => {
    updateExtension("personaStats", next);
  };

  const updateStatIcons = (statIcons: NonNullable<TrackerCardColorConfig["statIcons"]>) => {
    updateExtension("trackerCardColors", { ...trackerCardColors, statIcons });
  };

  const updateBar = (index: number, patch: Partial<PersonaStatBar>) => {
    const next = [...parsed.bars];
    const bar = normalizePersonaStatBarParts({ ...next[index]!, ...patch });
    next[index] = bar;
    if (bar.name !== parsed.bars[index]?.name) {
      updateStatIcons(
        remapStatIconAssignments(trackerCardColors.statIcons ?? [], parsed.bars, next, (nextIndex) => nextIndex),
      );
    }
    save({ ...parsed, bars: next });
  };

  const addBar = () => {
    save({
      ...parsed,
      bars: [...parsed.bars, { name: "New Stat", value: 100, max: 100, color: "#38bdf8" }],
    });
  };

  const removeBar = (index: number) => {
    const nextBars = parsed.bars.filter((_, i) => i !== index);
    setOpenBars(openBars.filter((open) => open !== index).map((open) => (open > index ? open - 1 : open)));
    updateStatIcons(
      remapStatIconAssignments(trackerCardColors.statIcons ?? [], parsed.bars, nextBars, (nextIndex) =>
        nextIndex < index ? nextIndex : nextIndex + 1,
      ),
    );
    save({ ...parsed, bars: nextBars });
  };

  // Status Bars as JSON (#10514): the typed text and the bars it sits on. It lasts until the bars change some other
  // way (Fields, another persona, a restored version) and is then dropped, so it can't come back if the bars later
  // match again; text that can't be used saves nothing and waits to be fixed.
  const barsDraftLive =
    barsJson !== null && barsJson.personaId === personaId && stateValuesEqual(barsJson.bars, parsed.bars);
  if (barsJson && !barsDraftLive) setBarsJson(null);
  const barsDraft = barsDraftLive ? barsJson.text : null;
  const barsDraftParse = barsDraft === null ? null : parsePersonaBarsJson(barsDraft);
  const barsError = barsDraftParse && !barsDraftParse.ok ? barsDraftParse : null;

  const editBarsJson = (text: string) => {
    const result = parsePersonaBarsJson(text);
    // Valid bars save the way the Fields view saves them; the icons stay with the bar names.
    if (result.ok && !stateValuesEqual(result.bars, parsed.bars)) save({ ...parsed, bars: result.bars });
    setBarsJson({ personaId, bars: result.ok ? result.bars : parsed.bars, text });
  };

  // RPG Attributes helpers
  const rpgStats: RPGStatsConfig = parsed.rpgStats ?? DEFAULT_RPG_STATS;
  const rpgPools = normalizeRpgStatPools(rpgStats);

  const updateRpg = (patch: Partial<RPGStatsConfig>) => {
    save({ ...parsed, rpgStats: { ...rpgStats, ...patch } });
  };

  return (
    <div className="space-y-6">
      {/* MRPG: the persona's starting tree and strong and weak stats for MRPG games. */}
      <ClassicCardSection
        value={parsed.classic}
        onChange={(classic) => {
          const { classic: _old, ...rest } = parsed;
          save(classic ? { ...rest, classic } : rest);
        }}
        description={data.description ?? ""}
      />
      <SectionHeader
        title={localizeUi("ui.personas.personastatstab.personaStatusBars")}
        subtitle={localizeUi("ui.personas.personastatstab.trackYourPersonaSPhysicalAndMentalNeedsThese")}
        helpText={PERSONA_STATS_HELP}
      />

      <SettingsSwitch
        label={<span className="font-medium">{localizeUi("ui.personas.personastatstab.enablePersonaStats")}</span>}
        description={localizeUi("ui.personas.personastatstab.trackedByThePersonaStatsAgentStatsAppearIn")}
        checked={parsed.enabled}
        onChange={(checked) => save({ ...parsed, enabled: checked })}
        labelPosition="start"
        className="justify-between rounded-xl border border-[var(--border)] bg-[var(--card)] p-4"
        labelClassName="text-sm"
      />

      {parsed.enabled && (
        <>
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">{localizeUi("ui.personas.personastatstab.statusBars")}</h3>
              <div className="flex items-center gap-2">
                <StateEditModeSwitch mode={barsMode} onChange={setBarsMode} />
                {barsMode === "fields" && !barsError && (
                  <button
                    type="button"
                    onClick={addBar}
                    className="mari-chrome-accent-surface mari-accent-animated flex items-center gap-1 rounded-lg px-2.5 py-1 text-[0.6875rem] font-medium transition-colors"
                  >
                    <Plus size="0.75rem" />
                    {localizeUi("ui.personas.personastatstab.add")}
                  </button>
                )}
              </div>
            </div>

            {barsError && (
              <StateJsonError
                message={
                  barsError.error === "json"
                    ? localizeUi("ui.stateEditor.editor.invalidJson")
                    : barsError.error === "notList"
                      ? localizeUi("ui.personas.personastatstab.barsJsonNotList")
                      : barsError.error === "bar"
                        ? localizeUi("ui.personas.personastatstab.barsJsonBadBar", { row: barsError.row })
                        : localizeUi(PERSONA_BAR_PART_ERRORS[barsError.part], {
                            row: barsError.row,
                            max: TRACKING_NOTE_MAX,
                            ranges: PERSONA_STAT_RANGES_MAX,
                            label: PERSONA_STAT_RANGE_LABEL_MAX,
                          })
                }
                detail={barsError.error === "json" ? barsError.detail : undefined}
              />
            )}

            {barsMode === "json" ? (
              <StateJsonField
                value={barsDraft ?? layoutStateJson(parsed.bars).text}
                onChange={editBarsJson}
                ariaLabel={localizeUi("ui.stateEditor.editor.ariaLabel", {
                  section: localizeUi("ui.personas.personastatstab.statusBars"),
                })}
                invalid={barsError !== null}
                rows={16}
              />
            ) : barsError ? (
              <button
                type="button"
                onClick={() => setBarsMode("json")}
                className="mari-chrome-accent-surface mari-accent-animated flex items-center gap-1 rounded-lg px-2.5 py-1 text-[0.6875rem] font-medium transition-colors"
              >
                <Braces size="0.75rem" />
                {localizeUi("ui.stateEditor.fields.fixInJson")}
              </button>
            ) : (
              <div className="space-y-2">
                {parsed.bars.map((bar, i) => (
                  <div key={i} className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-3 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <ColorField value={bar.color} onChange={(color) => updateBar(i, { color })} label={bar.name} />
                      <StatIconPicker
                        value={resolveStatIconAssignment(
                          trackerCardColors.statIcons ?? [],
                          bar.name,
                          getStatNameOccurrence(parsed.bars, i),
                        )}
                        statName={bar.name}
                        onSelect={(icon) =>
                          updateStatIcons(
                            setStatIconAssignment(
                              trackerCardColors.statIcons ?? [],
                              bar.name,
                              getStatNameOccurrence(parsed.bars, i),
                              icon ?? undefined,
                            ),
                          )
                        }
                      />
                      <input
                        value={bar.name}
                        onChange={(e) => updateBar(i, { name: e.target.value })}
                        className="min-w-32 flex-1 rounded-lg border border-[var(--border)] bg-[var(--input)] px-2 py-1 text-xs font-medium"
                        placeholder={localizeUi("ui.personas.personastatstab.statName")}
                      />
                      <div className="flex items-center gap-2">
                        <span className="text-[0.625rem] text-[var(--muted-foreground)]">
                          {localizeUi("ui.personas.personastatstab.max")}
                        </span>
                        <DraftNumberInput
                          value={bar.max}
                          min={lowestPersonaBarMax(bar)}
                          allowEmpty
                          commitOnValidChange
                          onCommit={(next) => updateBar(i, { max: next ?? lowestPersonaBarMax(bar) })}
                          className="w-14 rounded-lg border border-[var(--border)] bg-[var(--input)] px-2 py-1 text-center text-xs"
                        />
                        <button
                          type="button"
                          aria-label={localizeUi("ui.personas.personastatstab.removeValue1", {
                            value1: bar.name || localizeUi("ui.personas.personastatstab.barFallback"),
                          })}
                          onClick={() => removeBar(i)}
                          className="rounded-lg p-1 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--primary)]/15 hover:text-[var(--primary)]"
                        >
                          <X size="0.75rem" />
                        </button>
                      </div>
                    </div>
                    <PersonaBarOptions
                      bar={bar}
                      open={openBars.includes(i)}
                      onToggle={() =>
                        setOpenBars(openBars.includes(i) ? openBars.filter((open) => open !== i) : [...openBars, i])
                      }
                      onChange={(patch) => updateBar(i, patch)}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      <TrackerCustomFieldsCard
        value={data.extensions?.trackerCustomFieldDefaults}
        onChange={(fields) => updateExtension("trackerCustomFieldDefaults", fields)}
        description={localizeUi("ui.personas.personastatstab.trackerCustomFieldsDescription")}
        emptyText={localizeUi("ui.personas.personastatstab.noTrackerCustomFields")}
        withTrackingNotes
      />

      <div className="border-t border-[var(--border)] pt-6">
        <SectionHeader
          title={localizeUi("ui.personas.personastatstab.rpgAttributes")}
          subtitle={localizeUi("ui.personas.personastatstab.defineYourPersonaSRpgStatsStrDexEtc")}
          helpText={PERSONA_RPG_ATTRIBUTES_HELP}
        />

        <SettingsSwitch
          label={<span className="font-medium">{localizeUi("ui.personas.personastatstab.enableRpgAttributes")}</span>}
          description={localizeUi("ui.personas.personastatstab.attributesAreInjectedIntoThePromptAndTrackedVia")}
          checked={rpgStats.enabled}
          onChange={(checked) => updateRpg({ enabled: checked })}
          labelPosition="start"
          className="justify-between rounded-xl border border-[var(--border)] bg-[var(--card)] p-4"
          labelClassName="text-sm"
        />

        {rpgStats.enabled && (
          <CardRpgFields
            attributes={rpgStats.attributes}
            pools={rpgPools}
            hp={rpgStats.hp}
            onChange={updateRpg}
            poolNameMode="live"
            poolsClassName="mt-4 space-y-3"
            attributesClassName="mt-4 space-y-3"
            labels={{
              pools: localizeUi("ui.personas.personastatstab.pools"),
              attributes: localizeUi("ui.personas.personastatstab.attributes"),
              add: localizeUi("ui.personas.personastatstab.add"),
              name: localizeUi("ui.personas.personastatstab.name"),
              poolFallback: localizeUi("ui.personas.personastatstab.pool"),
              removePoolFallback: localizeUi("ui.personas.personastatstab.pool_51a4b13"),
              removeAttributeFallback: localizeUi("ui.personas.personastatstab.attributeFallback"),
              poolAria: {
                color: (value1) => localizeUi("ui.personas.personastatstab.value1Color", { value1 }),
                value: (value1) => localizeUi("ui.personas.personastatstab.value1Value", { value1 }),
                max: (value1) => localizeUi("ui.personas.personastatstab.value1Max", { value1 }),
                remove: (value1) => localizeUi("ui.personas.personastatstab.removeValue1", { value1 }),
              },
            }}
          />
        )}
      </div>

      <PersonaCombatIconSection
        personaId={personaId}
        name={data.name}
        avatarUrl={avatarUrl}
        value={parsed.combatIcon}
        onChange={(combatIcon) => {
          const { combatIcon: _previous, ...rest } = parsed;
          save(combatIcon ? { ...rest, combatIcon } : rest);
        }}
      />

      <RulesetSheetsSection
        sheets={parsed.rulesetSheets}
        onChange={(rulesetSheets) => {
          const { rulesetSheets: _previous, ...rest } = parsed;
          save(rulesetSheets ? { ...rest, rulesetSheets } : rest);
        }}
      />
    </div>
  );
}

/**
 * The card's stats, for either library. The two libraries keep different stats (characters: RPG stats and tracker
 * defaults; personas: status bars, RPG attributes and the MRPG class), so each has its own body.
 */
export function CardStatsSection({
  library,
  cardId,
  data,
  updateExtension,
  onDraftChange,
  onDraftCommit,
  avatarUrl,
}: {
  library: CardLibrary;
  cardId: string | null;
  data: CharacterData;
  updateExtension: (key: string, value: unknown) => void;
  /** Characters: a pool name typed but not yet committed (the editor holds the save). */
  onDraftChange?: () => void;
  onDraftCommit?: () => void;
  avatarUrl: string | null;
}) {
  if (library === "persona")
    return <PersonaStats cardId={cardId} data={data} updateExtension={updateExtension} avatarUrl={avatarUrl} />;
  return (
    <CharacterStats
      cardId={cardId}
      data={data}
      updateExtension={updateExtension}
      onDraftChange={onDraftChange ?? (() => {})}
      onDraftCommit={onDraftCommit ?? (() => {})}
      avatarUrl={avatarUrl}
    />
  );
}
