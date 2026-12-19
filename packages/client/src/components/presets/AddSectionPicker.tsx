// The preset editor's Add section list (#11148): a Prompt Block, the markers grouped by what they insert, and the
// installed agents' sections, with a search box and an "In preset" mark. The overhaul shows it in the page under the
// toolbar, in place of a floating window (mobile QC m1 L12), so this renders the list only; the editor owns the button.
import type { MarkerConfig, MarkerType } from "@marinara-engine/shared";
import { BookOpen, History, MessageSquare, ScrollText, Search, Sparkles, Users, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslation as useUiTranslation } from "react-i18next";

/** Markers the list offers: agent sections have their own rows, and Recalled Messages is an old name of Recalled Scenes. */
type OfferedMarker = Exclude<MarkerType, "agent_data" | "recalled_messages">;

type MarkerGroup = "cast" | "lorebooks" | "history" | "memory";

const GROUPS: Record<MarkerGroup, { labelKey: string; icon: LucideIcon }> = {
  cast: { labelKey: "ui.presets.addsection.groupCast", icon: Users },
  lorebooks: { labelKey: "ui.presets.addsection.groupLorebooks", icon: BookOpen },
  history: { labelKey: "ui.presets.addsection.groupHistory", icon: History },
  memory: { labelKey: "ui.presets.addsection.groupMemory", icon: ScrollText },
};

/** Every offered marker in list order. Typed by marker, so a new one can't be left out of the list. */
const MARKERS: Record<OfferedMarker, { group: MarkerGroup; hintKey: string }> = {
  character: { group: "cast", hintKey: "ui.presets.addsection.characterHint" },
  persona: { group: "cast", hintKey: "ui.presets.addsection.personaHint" },
  dialogue_examples: { group: "cast", hintKey: "ui.presets.addsection.dialogueExamplesHint" },
  other_public_faces: { group: "cast", hintKey: "ui.presets.addsection.otherPublicFacesHint" },
  id_macro_cards: { group: "cast", hintKey: "ui.presets.addsection.idMacroCardsHint" },
  current_wardrobe: { group: "cast", hintKey: "ui.presets.addsection.currentWardrobeHint" },
  lorebook: { group: "lorebooks", hintKey: "ui.presets.addsection.lorebookHint" },
  world_info_before: { group: "lorebooks", hintKey: "ui.presets.addsection.lorebookBeforeHint" },
  world_info_after: { group: "lorebooks", hintKey: "ui.presets.addsection.lorebookAfterHint" },
  chat_history: { group: "history", hintKey: "ui.presets.addsection.chatHistoryHint" },
  recent_history: { group: "history", hintKey: "ui.presets.addsection.recentHistoryHint" },
  chat_summary: { group: "memory", hintKey: "ui.presets.addsection.chatSummaryHint" },
  older_summaries: { group: "memory", hintKey: "ui.presets.addsection.olderSummariesHint" },
  memory_recall: { group: "memory", hintKey: "ui.presets.addsection.memoryRecallHint" },
  current_scene_summary: { group: "memory", hintKey: "ui.presets.addsection.currentSceneSummaryHint" },
  recalled_scenes: { group: "memory", hintKey: "ui.presets.addsection.recalledScenesHint" },
};

const ICON_CLASS = "mari-chrome-accent-icon mari-accent-animated mt-0.5 shrink-0";
const ROW_CLASS =
  "flex min-h-9 w-full touch:min-h-11 items-start gap-2 rounded-lg px-3 py-1.5 text-left text-xs text-[var(--marinara-editor-text)] hover:bg-[var(--marinara-editor-control-bg-hover)]";
const HEADING_CLASS = "col-span-full px-3 pb-1 pt-2 text-[0.625rem] font-medium text-[var(--muted-foreground)]";

export type AddSectionChoice = {
  isMarker?: boolean;
  markerType?: MarkerType;
  agentType?: string;
  agentName?: string;
};

type Row = { id: string; label: string; hint?: string; icon: ReactNode; placed?: boolean; choice?: AddSectionChoice };

export function AddSectionList({
  id,
  agents,
  placedMarkers,
  markerLabel,
  onAdd,
}: {
  id: string;
  agents: ReadonlyArray<{ type: string; name: string }>;
  /** The markers the preset has now, shown or hidden. */
  placedMarkers: ReadonlyArray<Pick<MarkerConfig, "type" | "agentType">>;
  markerLabel: (type: MarkerType) => string;
  onAdd: (choice?: AddSectionChoice) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const [query, setQuery] = useState("");
  // Opening the list puts the cursor in its search, as a picker does. Not on touch screens: the keyboard would
  // cover the list.
  const searchRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    if (window.matchMedia?.("(pointer: fine)").matches) searchRef.current?.focus({ preventScroll: true });
  }, []);

  const groups = useMemo(() => {
    const placedTypes = new Set(
      placedMarkers.map((marker) => (marker.type === "recalled_messages" ? "recalled_scenes" : marker.type)),
    );
    const placedAgents = new Set(placedMarkers.map((marker) => marker.agentType));
    const list: Array<{ key: string; heading?: string; rows: Row[]; searchText: string }> = [
      {
        key: "block",
        searchText: "",
        rows: [
          {
            id: "block",
            label: localizeUi("ui.presets.sectionstab.promptBlock"),
            hint: localizeUi("ui.presets.addsection.promptBlockHint"),
            icon: <MessageSquare size="0.8125rem" aria-hidden="true" className={ICON_CLASS} />,
          },
        ],
      },
    ];
    for (const group of Object.keys(GROUPS) as MarkerGroup[]) {
      const { labelKey, icon: Icon } = GROUPS[group];
      const heading = localizeUi(labelKey);
      list.push({
        key: group,
        heading,
        searchText: heading,
        rows: (Object.keys(MARKERS) as OfferedMarker[])
          .filter((type) => MARKERS[type].group === group)
          .map((type) => ({
            id: `marker:${type}`,
            label: markerLabel(type),
            hint: localizeUi(MARKERS[type].hintKey),
            icon: <Icon size="0.8125rem" aria-hidden="true" className={ICON_CLASS} />,
            placed: placedTypes.has(type),
            choice: { isMarker: true, markerType: type },
          })),
      });
    }
    if (agents.length > 0) {
      const heading = localizeUi("ui.presets.sectionstab.agentSections");
      list.push({
        key: "agents",
        heading,
        searchText: heading,
        rows: agents.map((agent) => ({
          id: `agent:${agent.type}`,
          label: agent.name,
          icon: <Sparkles size="0.8125rem" aria-hidden="true" className={ICON_CLASS} />,
          placed: placedAgents.has(agent.type),
          choice: { agentType: agent.type, agentName: agent.name },
        })),
      });
    }
    return list;
  }, [agents, localizeUi, markerLabel, placedMarkers]);

  const needle = query.trim().toLocaleLowerCase();
  const shown = needle
    ? groups
        .map((group) => ({
          ...group,
          rows: group.rows.filter((row) =>
            `${row.label} ${row.hint ?? ""} ${group.searchText}`.toLocaleLowerCase().includes(needle),
          ),
        }))
        .filter((group) => group.rows.length > 0)
    : groups;

  return (
    <div
      id={id}
      role="group"
      aria-label={localizeUi("ui.presets.sectionstab.addSection")}
      data-preset-add-section
      className="mari-editor-panel mb-2 grid grid-cols-1 p-1 @lg/preset-order:grid-cols-2"
    >
      <label className="col-span-full flex items-center gap-2 px-2 py-1">
        <Search size="0.8125rem" aria-hidden="true" className="shrink-0 text-[var(--muted-foreground)]" />
        <input
          ref={searchRef}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={localizeUi("ui.select.search")}
          aria-label={localizeUi("ui.select.search")}
          className="mari-chrome-field min-w-0 flex-1 bg-transparent px-1 py-1 text-xs outline-none"
        />
      </label>
      {shown.length === 0 && (
        <p className="col-span-full px-3 py-2 text-xs text-[var(--muted-foreground)]">
          {localizeUi("ui.select.noMatches")}
        </p>
      )}
      {shown.map((group) => (
        <div key={group.key} role="presentation" className="contents">
          {group.heading && <p className={HEADING_CLASS}>{group.heading}</p>}
          {group.rows.map((row) => (
            <button key={row.id} type="button" onClick={() => onAdd(row.choice)} className={ROW_CLASS}>
              {row.icon}
              <span className="min-w-0 flex-1">
                <span className="block">{row.label}</span>
                {row.hint && (
                  <span className="block text-[0.625rem] leading-snug text-[var(--marinara-editor-muted)]">
                    {row.hint}
                  </span>
                )}
              </span>
              {row.placed && (
                <span className="ml-2 mt-0.5 shrink-0 text-[0.625rem] text-[var(--marinara-editor-muted)]">
                  {localizeUi("ui.presets.addsection.inPreset")}
                </span>
              )}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
