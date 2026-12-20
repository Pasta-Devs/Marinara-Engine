// The preset editor's Add Section button and its window: the shared picker (search, group headers, phone sheet)
// over a Prompt Block, the markers grouped by what they insert, and the installed agents' sections (#11148).
import type { MarkerConfig, MarkerType } from "@marinara-engine/shared";
import { BookOpen, History, MessageSquare, Plus, ScrollText, Sparkles, Users, type LucideIcon } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { useFieldWindow } from "../ui/PickerField";
import { PickerFolderList, type PickerFolderItem } from "../ui/PickerFolderList";
import { PickerWindow } from "../ui/PickerWindow";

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

const PROMPT_BLOCK_ID = "block";
const ICON_CLASS = "mari-chrome-accent-icon mari-accent-animated shrink-0";

export type AddSectionChoice = {
  isMarker?: boolean;
  markerType?: MarkerType;
  agentType?: string;
  agentName?: string;
};

export function AddSectionPicker({
  agents,
  placedMarkers,
  markerLabel,
  onAdd,
}: {
  agents: ReadonlyArray<{ type: string; name: string }>;
  /** The markers the preset has now, shown or hidden. */
  placedMarkers: ReadonlyArray<Pick<MarkerConfig, "type" | "agentType">>;
  markerLabel: (type: MarkerType) => string;
  onAdd: (choice?: AddSectionChoice) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const { open, triggerRef, close, toggle } = useFieldWindow(false);
  const label = localizeUi("ui.presets.sectionstab.addSection");

  const rows = (): Array<PickerFolderItem & { choice?: AddSectionChoice }> => {
    const placedTypes = new Set(
      placedMarkers.map((marker) => (marker.type === "recalled_messages" ? "recalled_scenes" : marker.type)),
    );
    const placedAgents = new Set(placedMarkers.map((marker) => marker.agentType));
    const inPreset = (
      <span className="ml-auto shrink-0 text-[0.625rem] text-foreground/50">
        {localizeUi("ui.presets.addsection.inPreset")}
      </span>
    );
    const blockHint = localizeUi("ui.presets.addsection.promptBlockHint");
    return [
      {
        id: PROMPT_BLOCK_ID,
        label: localizeUi("ui.presets.sectionstab.promptBlock"),
        subtitle: blockHint,
        searchText: blockHint,
        icon: <MessageSquare size="1rem" aria-hidden="true" className={ICON_CLASS} />,
      },
      ...(Object.keys(MARKERS) as OfferedMarker[]).map((type) => {
        const { labelKey, icon: Icon } = GROUPS[MARKERS[type].group];
        const group = localizeUi(labelKey);
        const hint = localizeUi(MARKERS[type].hintKey);
        return {
          id: `marker:${type}`,
          label: markerLabel(type),
          subtitle: hint,
          searchText: `${hint} ${group}`,
          icon: <Icon size="1rem" aria-hidden="true" className={ICON_CLASS} />,
          badge: placedTypes.has(type) ? inPreset : undefined,
          group,
          choice: { isMarker: true, markerType: type },
        };
      }),
      ...agents.map((agent) => ({
        id: `agent:${agent.type}`,
        label: agent.name,
        searchText: localizeUi("ui.presets.sectionstab.agentSections"),
        icon: <Sparkles size="1rem" aria-hidden="true" className={ICON_CLASS} />,
        badge: placedAgents.has(agent.type) ? inPreset : undefined,
        group: localizeUi("ui.presets.sectionstab.agentSections"),
        choice: { agentType: agent.type, agentName: agent.name },
      })),
    ];
  };

  const items = open ? rows() : [];
  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={toggle}
        className="mari-editor-action mari-editor-action--primary inline-flex"
      >
        <Plus size="0.8125rem" /> {label}
      </button>
      {open && (
        <PickerWindow title={label} anchorRef={triggerRef} onClose={close}>
          <PickerFolderList
            items={items}
            folders={[]}
            selectedIds={[]}
            onToggle={(id) => {
              close();
              onAdd(items.find((item) => item.id === id)?.choice);
            }}
            searchLabel={localizeUi("ui.select.search")}
            emptyLabel={localizeUi("ui.select.empty")}
            noMatchesLabel={localizeUi("ui.select.noMatches")}
          />
        </PickerWindow>
      )}
    </>
  );
}
