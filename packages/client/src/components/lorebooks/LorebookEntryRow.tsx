import { estimateTextTokens, lorebookPromptPlacement } from "@marinara-engine/shared";
import { LorebookEntryImages } from "./LorebookEntryImages";
import { useOverhaulLook, useOverhaulMobile } from "../../stores/overhaul.store";
import { appendLorebookActivationKeys } from "../../lib/lorebook-keys";
import { OvChipInput, OvNum, OvSeg, OvToggle } from "../overhaul/LoreEntryParts";
import { OvmDrill, OvmDrillGroup } from "../overhaul/MobileDrill";
// ──────────────────────────────────────────────
// Lorebook Entry Row
//
// Compact one-line row with inline controls + expandable drawer, after SillyTavern's World Info
// card layout.
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
  type MouseEvent as ReactMouseEvent,
  type TouchEvent as ReactTouchEvent,
} from "react";
import { createPortal } from "react-dom";
import { useIsMutating } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Ban,
  ChevronDown,
  CheckCircle2,
  CheckSquare2,
  CircleDashed,
  Copy,
  FileText,
  GripVertical,
  Hash,
  Key,
  Lock,
  MapPin,
  MoreHorizontal,
  Regex,
  Settings2,
  Sparkles,
  Square,
  Trash2,
} from "lucide-react";
import { cn, copyToClipboard, getAvatarCropStyle } from "../../lib/utils";
import { formatCharacterNameWithTitle, parseCharacterDisplayData } from "../../lib/character-display";
import type { CharacterIdentityChoice } from "../../lib/character-identity-groups";
import { useCharacterListRows } from "../../hooks/use-characters";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { CharacterSelect } from "../characters/CharacterSelect";
import { HelpTooltip } from "../ui/HelpTooltip";
import { PickerListField } from "../ui/PickerField";
import {
  lorebookKeys,
  useUpdateLorebookEntry,
  useDeleteLorebookEntry,
  useDuplicateLorebookEntry,
} from "../../hooks/use-lorebooks";
import { isCapabilityPackageAvailable, useInstalledCapabilityPackages } from "../../hooks/use-capability-packages";
import { useUIStore } from "../../stores/ui.store";
import { Select } from "../ui/Select";
import { MacroTextarea } from "../ui/MacroTextarea";
import { DecisionStatementNote } from "../ui/DecisionStatementNote";
import { LorebookDecisionPictureFields } from "./LorebookDecisionPictureFields";
import { SettingsSwitch } from "../panels/settings/SettingControls";
import type {
  LorebookEntry,
  LorebookEntryImage,
  LorebookFilterMode,
  LorebookFolder,
  LorebookMatchingSource,
  SelectiveLogic,
} from "@marinara-engine/shared";
import { ExpandableTextarea, FieldGroup, KeysEditor, NumberField, ToggleButton } from "./LorebookFormFields";
import { useTranslation as useUiTranslation } from "react-i18next";
import { CardFieldWand } from "../characters/CardFieldWand";
import { MariFieldReview } from "../characters/MariFieldReview";
import { toastDeleted } from "../../lib/deleted-toast";
import { formatNumber } from "../../lib/format";
import { useLorebookEntryWand } from "../../hooks/use-lorebook-entry-wand";

/** The open entry drawer's unsaved form, for Professor Mari's in-field review in the lorebook editor. */
export interface LorebookEntryDraft {
  entryId: string;
  form: () => Partial<LorebookEntry>;
  /** Fields edited since the last save. */
  changed: () => Partial<LorebookEntry>;
  update: (patch: Partial<LorebookEntry>) => void;
  /** Takes the saved entry as the base and keeps the unsaved edits. */
  rebase: (fresh: LorebookEntry) => void;
  /** Saves pending edits now; false when they are still unsaved. */
  flush: () => Promise<boolean>;
}
export const LorebookEntryDraftContext = createContext<{ current: LorebookEntryDraft | null } | null>(null);

/**
 * UI overhaul: the lorebook saves like every other editor, with its Save button. Entry edits wait
 * here (per entry) instead of autosaving, survive switching between entries, and Save sends them.
 */
export interface LorebookEntryDrafts {
  get: (entryId: string) => Partial<LorebookEntry> | undefined;
  set: (entryId: string, changes: Partial<LorebookEntry>) => void;
  /** Saves this entry's waiting edits now; false when they could not be saved. */
  save: (entryId: string) => Promise<boolean>;
}
export const LorebookEntryDraftsContext = createContext<LorebookEntryDrafts | null>(null);

interface Props {
  entry: LorebookEntry;
  lorebookId: string;
  isExpanded: boolean;
  onToggleExpand: () => void;
  /** Drawer-friendly layout: hides wide inline controls and stacks expanded fields. */
  compact?: boolean;
  characterTags: string[];
  /**
   * All folders in the parent lorebook. Used to populate the folder selector
   * on the row. May be empty — when empty, the selector is hidden because
   * "(none)" → "(none)" is meaningless.
   */
  folders: LorebookFolder[];
  // Drag-and-drop wiring (lifted in the parent because cross-row state).
  draggable: boolean;
  isDragging: boolean;
  isDragReady: boolean;
  onDragHandleMouseDown: () => void;
  onDragHandleMouseUp: () => void;
  onDragStart: (e: ReactDragEvent<HTMLDivElement>) => void;
  onDragOver: (e: ReactDragEvent<HTMLDivElement>) => void;
  onDrop: (e: ReactDragEvent<HTMLDivElement>) => void;
  onDragEnd: () => void;
  onDragHandleTouchStart?: (e: ReactTouchEvent<HTMLButtonElement>, sourceElement: HTMLDivElement | null) => void;
  selectionMode?: boolean;
  isSelected?: boolean;
  /** Receives the click so the editor can extend the selection with Shift. */
  onToggleSelected?: (event?: { shiftKey: boolean }) => void;
  /**
   * When the editor's "Keyword test" panel has text in it, the editor
   * computes which entries that text would activate and passes the verdict
   * down per-row. `"matched"` = the entry's keys would trigger; `"constant"`
   * = the entry activates regardless (no keys required). `undefined` = no
   * preview active. Adds a side accent + chip; does not change behavior.
   */
  /** Up/Down on the name (QC Nov 22 AX3): move focus to the next row, or with Alt move the entry itself. */
  onKeyboardNavigate?: (entryId: string, offset: -1 | 1, reorder: boolean) => void;
  previewMatch?: "matched" | "constant";
  mapBacklinks?: Array<{ chatId: string; locationId: string; locationName: string }>;
  /** How often this entry fired in real generations (absent = never). */
  activationStat?: { count: number; lastActivatedAt: string | null };
  onUpdateEntry?: LorebookEntryUpdateHandler;
  /** Override only this row's enabled control; content edits keep their existing scope. */
  chatEnabled?: { enabled: boolean; onChange: (enabled: boolean) => Promise<unknown> };
}

/** Row-owned fields the overhaul drawer edits (they live on the row header in the classic layout). */
type OvEntryControls = {
  name: string;
  setName: (name: string) => void;
  commitName: () => void;
  status: EntryStatus;
  setStatus: (status: EntryStatus) => void;
  setPosition: (position: LorebookEntry["position"]) => void;
  depth: number;
  setDepth: (depth: number) => void;
  /** Insertion order: the list row shows it, and the open entry needs it too (the row is a name rail then). */
  order: number;
  setOrder: (order: number) => void;
  probability: number;
  setProbability: (probability: number) => void;
  folderId: string | null;
  folders: LorebookFolder[];
  setFolder: (folderId: string | null) => void;
  useRegex: boolean;
  setUseRegex: (next: boolean) => void;
  onDuplicate: (event: ReactMouseEvent) => void;
  onDelete: (event: ReactMouseEvent) => void;
  duplicateDisabled: boolean;
};

type LorebookEntryUpdateHandler = (
  entryId: string,
  changes: Partial<LorebookEntry>,
  changedFields: Partial<LorebookEntry>,
) => Promise<unknown>;

/** Maps the (constant, selective) boolean pair into a single status enum for the inline select. */
type EntryStatus = "constant" | "selective" | "normal";

function deriveStatus(entry: LorebookEntry): EntryStatus {
  if (entry.constant) return "constant";
  if (entry.selective) return "selective";
  return "normal";
}

function statusToFlags(status: EntryStatus): { constant: boolean; selective: boolean } {
  switch (status) {
    case "constant":
      return { constant: true, selective: false };
    case "selective":
      return { constant: false, selective: true };
    case "normal":
    default:
      return { constant: false, selective: false };
  }
}

const STATUS_LABEL: Record<EntryStatus, string> = {
  constant: "lorebook.editor.scanTest.why.constant",
  selective: "ui.chat.mariediteasyviewer.modeSelective",
  normal: "ui.lorebooks.lorebookentryrow.statusNormal",
};

const STATUS_DOT_COLOR: Record<EntryStatus, string> = {
  constant: "bg-yellow-300",
  selective: "bg-red-400",
  normal: "bg-emerald-400",
};

function isHeaderInlineControlTarget(target: EventTarget | null) {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest('button, input, select, textarea, a, [role="button"], [role="menuitem"], [role="menuitemradio"]'),
  );
}

const SELECTIVE_LOGIC_OPTIONS: Array<{ value: SelectiveLogic; label: string }> = [
  { value: "and", label: "ui.lorebooks.lorebookentryrow.logicAndAny" },
  { value: "and_all", label: "ui.lorebooks.lorebookentryrow.logicAndAll" },
  { value: "not", label: "ui.lorebooks.lorebookentryrow.logicNotAny" },
  { value: "not_all", label: "ui.lorebooks.lorebookentryrow.logicNotAll" },
];

const STATUS_GUIDE: Array<{ status: EntryStatus; description: string }> = [
  { status: "normal", description: "ui.lorebooks.lorebookentryrow.statusNormalDescription" },
  { status: "constant", description: "ui.lorebooks.lorebookentryrow.statusConstantDescription" },
  { status: "selective", description: "ui.lorebooks.lorebookentryrow.statusSelectiveDescription" },
];

const ENTRY_AUTOSAVE_DELAY_MS = 850;
const ENTRY_STATUS_MENU_WIDTH = 224;
const ENTRY_STATUS_MENU_ESTIMATED_HEIGHT = 126;
const ENTRY_STATUS_MENU_MARGIN = 10;
const ENTRY_STATUS_MENU_GAP = 6;

// Stored values stay any / include / exclude; "any" means the filter is off (the scanner ignores the list).
const FILTER_MODE_LABEL_KEY: Record<LorebookFilterMode, string> = {
  any: "ui.lorebooks.contextfilters.modeOff",
  include: "ui.lorebooks.contextfilters.modeOnly",
  exclude: "ui.lorebooks.contextfilters.modeExcept",
};

const MATCHING_SOURCE_OPTIONS: Array<{ value: LorebookMatchingSource; label: string }> = [
  { value: "character_name", label: "ui.lorebooks.lorebookentryrow.sourceCharacterName" },
  { value: "character_description", label: "ui.lorebooks.lorebookentryrow.sourceCharacterDescription" },
  { value: "character_personality", label: "chat.settings.inlineEditor.fields.personality" },
  { value: "character_scenario", label: "chat.settings.inlineEditor.fields.scenario" },
  { value: "character_tags", label: "ui.lorebooks.lorebookentryrow.sourceCharacterTags" },
  { value: "persona_description", label: "ui.lorebooks.lorebookentryrow.sourcePersonaDescription" },
  { value: "persona_tags", label: "ui.lorebooks.lorebookentryrow.sourcePersonaTags" },
];

// The triggers the server sends (lorebook-generation-runtime.ts, prepare-dry-run.ts, lorebooks.routes.ts test
// scan, game.routes.ts setup). `key` names `ui.lorebooks.contextfilters.trigger<Key>` and its `…Help` line.
// "lorebook_assistant" was listed here but is never sent; a saved one still shows so it can be removed.
const GENERATION_TRIGGER_OPTIONS: Array<{ value: string; key: string }> = [
  { value: "conversation", key: "Conversation" },
  { value: "roleplay", key: "Roleplay" },
  { value: "game", key: "Game" },
  { value: "chat", key: "Chat" },
  { value: "continue", key: "Continue" },
  { value: "autonomous", key: "Autonomous" },
  { value: "swipe", key: "Swipe" },
  { value: "impersonate", key: "Impersonate" },
  { value: "prompt_preview", key: "PromptPreview" },
  { value: "test_scan", key: "TestScan" },
  { value: "game_setup", key: "GameSetup" },
];

// Triggers sent by downloadable packages. They only show while a package that sends them is
// installed and usable; a saved value stays on the entry when its package is removed.
// Slurp Legacy (`slurp`) sends the "noodle" trigger, like the Noodle it was forked from.
const PACKAGE_GENERATION_TRIGGER_OPTIONS: Array<{ value: string; key: string; packageIds: string[] }> = [
  { value: "noodle", key: "Noodle", packageIds: ["noodle", "slurp"] },
  { value: "slurp", key: "Slurp", packageIds: ["slurp2"] },
];

// Triggers that were offered but are no longer sent. Only a saved one shows, greyed out, so it can be removed.
const RETIRED_GENERATION_TRIGGER_OPTIONS: Array<{ value: string; key: string }> = [
  { value: "lorebook_assistant", key: "LorebookAssistant" },
];

/** Field look of the filter pickers' triggers, matching the drawer's other fields. */
const FILTER_PICKER_TRIGGER = "mari-editor-field min-h-9 w-full px-2.5 py-1.5 text-xs max-md:min-h-11";

/** A compact lorebook-entry list row with inline-editable status / position / depth / order /
 *  probability / enable, plus an expandable drawer with the rest of the entry editor.
 */
/** UI overhaul lorebook viewer: where an open entry's editor renders (the right column), if anywhere else. */
export const OvLoreDetailTarget = createContext<HTMLElement | null>(null);

export function LorebookEntryRow({
  entry,
  lorebookId,
  isExpanded,
  onToggleExpand,
  compact = false,
  characterTags,
  folders,
  draggable,
  isDragging,
  isDragReady,
  onDragHandleMouseDown,
  onDragHandleMouseUp,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  onDragHandleTouchStart,
  selectionMode = false,
  isSelected = false,
  onToggleSelected,
  previewMatch,
  activationStat,
  mapBacklinks = [],
  onUpdateEntry,
  chatEnabled,
  onKeyboardNavigate,
}: Props) {
  const { t: localizeUi } = useUiTranslation();
  const overhaul = useOverhaulLook();
  const ovDetailTarget = useContext(OvLoreDetailTarget);
  const drafts = useContext(LorebookEntryDraftsContext);
  const updateEntry = useUpdateLorebookEntry();
  const deleteEntry = useDeleteLorebookEntry();
  const duplicateEntry = useDuplicateLorebookEntry();

  // Inline-control optimistic state
  // We keep a local mirror of the entry's fields so the inputs feel snappy
  // while the mutation flushes. React Query invalidation will reconcile.
  // A row that remounts (search, folders) shows the edits still waiting for Save.
  const waitingEdits = drafts?.get(entry.id);
  const shownEntry = waitingEdits ? { ...entry, ...waitingEdits } : entry;
  const [localEnabled, setLocalEnabled] = useState(shownEntry.enabled && (chatEnabled?.enabled ?? true));
  const [localStatus, setLocalStatus] = useState<EntryStatus>(deriveStatus(shownEntry));
  const [localPosition, setLocalPosition] = useState(shownEntry.position);
  const [localDepth, setLocalDepth] = useState(shownEntry.depth);
  const [localOrder, setLocalOrder] = useState(shownEntry.order);
  const [localProbability, setLocalProbability] = useState<number>(shownEntry.probability ?? 100);
  const [localName, setLocalName] = useState(shownEntry.name);
  const [localUseRegex, setLocalUseRegex] = useState(shownEntry.useRegex ?? false);
  const [showVectorStatus, setShowVectorStatus] = useState(false);
  const [showMobileControls, setShowMobileControls] = useState(false);
  const [showStatusMenu, setShowStatusMenu] = useState(false);
  const [statusMenuPosition, setStatusMenuPosition] = useState({ top: 0, left: 0, width: ENTRY_STATUS_MENU_WIDTH });
  const mobileControlsRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const statusButtonRef = useRef<HTMLButtonElement>(null);
  const statusMenuRef = useRef<HTMLDivElement>(null);
  const upstreamOutletNameRef = useRef(entry.outletName);
  const pendingOutletNameRef = useRef(entry.outletName);
  const upstreamImagesRef = useRef(entry.images);
  const pendingImagesRef = useRef(entry.images);
  const changingImages =
    useIsMutating({ mutationKey: lorebookKeys.imageChange(lorebookId, entry.id), exact: true }) > 0;

  // Re-sync local state when the upstream entry changes (e.g. after refetch)
  // so we don't show stale values, but avoid clobbering an in-flight edit.
  const lastSyncedRef = useRef(entry);
  useEffect(() => {
    if (lastSyncedRef.current === entry) return;
    lastSyncedRef.current = entry;
    // Edits still waiting for Save stay on screen over the refetched entry.
    const waiting = drafts?.get(entry.id);
    const shown = waiting ? { ...entry, ...waiting } : entry;
    const previousOutletName = upstreamOutletNameRef.current;
    upstreamOutletNameRef.current = entry.outletName;
    if (pendingOutletNameRef.current === previousOutletName) {
      pendingOutletNameRef.current = entry.outletName;
    }
    const previousImages = upstreamImagesRef.current;
    upstreamImagesRef.current = entry.images;
    if (pendingImagesRef.current === previousImages) pendingImagesRef.current = entry.images;
    setLocalStatus(deriveStatus(shown));
    setLocalPosition(shown.position);
    setLocalDepth(shown.depth);
    setLocalOrder(shown.order);
    setLocalProbability(shown.probability ?? 100);
    setLocalName(shown.name);
    setLocalUseRegex(shown.useRegex ?? false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- drafts is a stable store
  }, [entry]);

  useEffect(() => {
    setLocalEnabled(entry.enabled && (chatEnabled?.enabled ?? true));
  }, [entry.enabled, chatEnabled?.enabled]);

  useEffect(() => {
    if (!showMobileControls) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (!mobileControlsRef.current?.contains(event.target as Node)) {
        setShowMobileControls(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setShowMobileControls(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showMobileControls]);

  useLayoutEffect(() => {
    if (!showStatusMenu) return;

    const updateMenuPosition = () => {
      const button = statusButtonRef.current;
      if (!button) return;

      const rect = button.getBoundingClientRect();
      const width = Math.min(ENTRY_STATUS_MENU_WIDTH, window.innerWidth - ENTRY_STATUS_MENU_MARGIN * 2);
      const menuHeight = statusMenuRef.current?.getBoundingClientRect().height ?? ENTRY_STATUS_MENU_ESTIMATED_HEIGHT;
      const left = Math.min(
        Math.max(rect.left, ENTRY_STATUS_MENU_MARGIN),
        Math.max(ENTRY_STATUS_MENU_MARGIN, window.innerWidth - width - ENTRY_STATUS_MENU_MARGIN),
      );
      const top = Math.max(ENTRY_STATUS_MENU_MARGIN, rect.top - ENTRY_STATUS_MENU_GAP - menuHeight);

      setStatusMenuPosition({ top, left, width });
    };

    updateMenuPosition();
    window.addEventListener("resize", updateMenuPosition);
    window.addEventListener("scroll", updateMenuPosition, true);
    return () => {
      window.removeEventListener("resize", updateMenuPosition);
      window.removeEventListener("scroll", updateMenuPosition, true);
    };
  }, [showStatusMenu]);

  useEffect(() => {
    if (!showStatusMenu) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (
        target instanceof Node &&
        !statusButtonRef.current?.contains(target) &&
        !statusMenuRef.current?.contains(target)
      ) {
        setShowStatusMenu(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setShowStatusMenu(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showStatusMenu]);

  const patch = useCallback(
    (changes: Partial<LorebookEntry>, options?: { onError?: () => void }) => {
      if (drafts) {
        drafts.set(entry.id, changes);
        return;
      }
      if (onUpdateEntry) {
        void onUpdateEntry(entry.id, changes, changes).catch(() => options?.onError?.());
        return;
      }
      updateEntry.mutate({ lorebookId, entryId: entry.id, ...changes }, options);
    },
    [lorebookId, entry.id, onUpdateEntry, updateEntry, drafts],
  );

  const handleStatusChange = useCallback(
    (next: EntryStatus) => {
      const previous = localStatus;
      setLocalStatus(next);
      setShowStatusMenu(false);
      patch(statusToFlags(next), { onError: () => setLocalStatus(previous) });
    },
    [localStatus, patch],
  );

  const handleStatusMenuToggle = useCallback((e: ReactMouseEvent) => {
    e.stopPropagation();
    setShowStatusMenu((current) => !current);
  }, []);

  const handleEnabledChange = useCallback(
    (next: boolean) => {
      const previous = localEnabled;
      setLocalEnabled(next);
      if (chatEnabled) void chatEnabled.onChange(next).catch(() => setLocalEnabled(previous));
      else patch({ enabled: next }, { onError: () => setLocalEnabled(previous) });
    },
    [localEnabled, patch, chatEnabled],
  );

  const handleUseRegexToggle = useCallback(
    (e: ReactMouseEvent) => {
      e.stopPropagation();
      const previous = localUseRegex;
      const next = !localUseRegex;
      setLocalUseRegex(next);
      patch({ useRegex: next }, { onError: () => setLocalUseRegex(previous) });
    },
    [localUseRegex, patch],
  );

  const handleHeaderClick = useCallback(
    (e: ReactMouseEvent<HTMLDivElement>) => {
      if (isHeaderInlineControlTarget(e.target)) return;
      if (selectionMode) {
        onToggleSelected?.(e);
        return;
      }
      onToggleExpand();
    },
    [onToggleExpand, onToggleSelected, selectionMode],
  );

  const handleNameCommit = useCallback(() => {
    if (localName.trim() && localName !== entry.name) {
      const previous = entry.name;
      const next = localName.trim();
      setLocalName(next);
      patch({ name: next }, { onError: () => setLocalName(previous) });
    } else if (!localName.trim()) {
      // Don't allow empty names — revert.
      setLocalName(entry.name);
    }
  }, [localName, entry.name, patch]);

  const handleDelete = useCallback(
    async (e: ReactMouseEvent) => {
      e.stopPropagation();
      if (
        !(await showConfirmDialog({
          title: localizeUi("ui.lorebooks.lorebookentryrow.deleteEntry_46ca45b"),
          message: localizeUi("dialog.delete.namedPermanent", {
            name: entry.name,
          }),
          confirmLabel: localizeUi("lorebook.editor.batch.delete"),
          tone: "destructive",
        }))
      ) {
        return;
      }
      deleteEntry.mutate({ lorebookId, entryId: entry.id }, { onSuccess: () => toastDeleted(entry.name) });
    },
    [deleteEntry, entry.id, entry.name, localizeUi, lorebookId],
  );

  const duplicateDisabled = duplicateEntry.isPending || updateEntry.isPending || changingImages;
  const handleImagesDraftChange = useCallback((images: LorebookEntryImage[]) => {
    pendingImagesRef.current = images;
  }, []);
  const handleOutletNameDraftChange = useCallback((outletName: string) => {
    pendingOutletNameRef.current = outletName;
  }, []);

  const handleDuplicate = useCallback(
    (e: ReactMouseEvent) => {
      e.stopPropagation();
      if (duplicateDisabled) return;
      // Clone from the row's current inline state (not the prop snapshot) so an edit made
      // just before duplicating isn't dropped while its update/refetch is still in flight.
      const { constant, selective } = statusToFlags(localStatus);
      duplicateEntry.mutate({
        lorebookId,
        entry: {
          ...entry,
          name: localName.trim() || entry.name,
          // Keep pending shared edits, but do not copy this chat's override into the shared book.
          enabled: chatEnabled ? entry.enabled : localEnabled,
          constant,
          selective,
          position: localPosition,
          depth: localDepth,
          order: localOrder,
          probability: localProbability === 100 ? null : localProbability,
          useRegex: localUseRegex,
          outletName: pendingOutletNameRef.current,
          images: pendingImagesRef.current ?? [],
        },
      });
    },
    [
      lorebookId,
      entry,
      chatEnabled,
      localEnabled,
      localName,
      localStatus,
      localPosition,
      localDepth,
      localOrder,
      localProbability,
      localUseRegex,
      duplicateEntry,
      duplicateDisabled,
    ],
  );

  const showDepthInput = localPosition === 2;
  const isVectorExcluded = entry.excludeFromVectorization === true;
  const isVectorized = Array.isArray(entry.embedding) && entry.embedding.length > 0;
  const vectorStatusLabel = isVectorExcluded
    ? localizeUi("ui.chat.mariediteasyviewer.vectorExcluded")
    : isVectorized
      ? localizeUi("ui.chat.mariediteasyviewer.vectorized")
      : localizeUi("ui.chat.mariediteasyviewer.notVectorized");
  const vectorStatusTitle = isVectorExcluded
    ? localizeUi("ui.lorebooks.lorebookentryrow.thisEntryIsExcludedFromVectorization")
    : isVectorized
      ? localizeUi("ui.lorebooks.lorebookentryrow.thisEntryHasBeenVectorized")
      : localizeUi("ui.lorebooks.lorebookentryrow.thisEntryHasNotBeenVectorizedYet");

  const expandedDrawer = (
    <ExpandedDrawer
      entry={entry}
      name={localName}
      constant={localStatus === "constant"}
      useRegex={localUseRegex}
      position={localPosition}
      lorebookId={lorebookId}
      characterTags={characterTags}
      compact={compact}
      onUpdateEntry={onUpdateEntry}
      onOutletNameDraftChange={handleOutletNameDraftChange}
      onImagesDraftChange={handleImagesDraftChange}
      ov={
        overhaul
          ? {
              name: localName,
              setName: setLocalName,
              commitName: handleNameCommit,
              status: localStatus,
              setStatus: handleStatusChange,
              setPosition: (n) => {
                setLocalPosition(n);
                patch({ position: n });
              },
              depth: localDepth,
              setDepth: (n) => {
                setLocalDepth(n);
                patch({ depth: n });
              },
              order: localOrder,
              setOrder: (n) => {
                setLocalOrder(n);
                patch({ order: n });
              },
              probability: localProbability,
              setProbability: (n) => {
                setLocalProbability(n);
                patch({ probability: n === 100 ? null : n });
              },
              folderId: entry.folderId ?? null,
              folders,
              setFolder: (id) => patch({ folderId: id }),
              useRegex: localUseRegex,
              setUseRegex: (next) => {
                const previous = localUseRegex;
                setLocalUseRegex(next);
                patch({ useRegex: next }, { onError: () => setLocalUseRegex(previous) });
              },
              onDuplicate: handleDuplicate,
              onDelete: handleDelete,
              duplicateDisabled,
            }
          : undefined
      }
    />
  );

  return (
    <div
      className={cn(
        "mari-editor-panel mari-editor-panel--soft relative transition-all",
        overhaul && "ov-lore-row",
        overhaul && isExpanded && "is-open",
        isExpanded
          ? "border-[var(--marinara-editor-border-strong)]"
          : "hover:border-[var(--marinara-editor-border-strong)]",
        selectionMode && isSelected && "mari-chrome-accent-surface mari-accent-animated",
        isDragging && "opacity-40",
      )}
      ref={rowRef}
      data-lorebook-entry-row-id={entry.id}
      draggable={draggable && (isDragReady || overhaul)}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
    >
      {/* Keyword-test side accent. Absolute-positioned so it overlays the
          left edge without competing with the row's ring or border-radius. */}
      {previewMatch && (
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-y-0 left-0 w-[3px] rounded-l-xl",
            previewMatch === "matched" ? "bg-emerald-400" : "mari-chrome-accent-progress mari-accent-animated",
          )}
        />
      )}

      {overhaul ? (
        <div
          className={cn("group ov-lrow", !localEnabled && "is-disabled")}
          onClick={handleHeaderClick}
          onMouseDown={(e) => {
            if (selectionMode && e.shiftKey && !isHeaderInlineControlTarget(e.target)) e.preventDefault();
          }}
        >
          {!compact ? (
            <button
              type="button"
              // Mouse and touch only: the keyboard moves a row with Alt+Up/Down on its name (QC Nov 22 AX3).
              tabIndex={-1}
              aria-hidden="true"
              className={cn("ov-lrow__grip", !draggable && "is-off")}
              title={
                draggable
                  ? localizeUi("ui.lorebooks.lorebookentryrow.dragToReorder")
                  : localizeUi("ui.lorebooks.lorebookentryrow.useOrderSortAndClearSearchToReorder")
              }
              onClick={(e) => e.stopPropagation()}
              onMouseDown={(e) => {
                e.stopPropagation();
                if (draggable) onDragHandleMouseDown();
              }}
              onMouseUp={(e) => {
                e.stopPropagation();
                onDragHandleMouseUp();
              }}
              onTouchStart={(e) => {
                e.stopPropagation();
                if (draggable) onDragHandleTouchStart?.(e, rowRef.current);
              }}
            >
              <GripVertical size="0.8125rem" />
            </button>
          ) : null}
          {selectionMode ? (
            <button
              type="button"
              className={cn("ov-lrow__check", isSelected && "is-on")}
              aria-label={
                isSelected
                  ? localizeUi("ui.lorebooks.lorebookentryrow.deselectEntry")
                  : localizeUi("ui.lorebooks.lorebookentryrow.selectEntry")
              }
              onClick={(e) => {
                e.stopPropagation();
                onToggleSelected?.(e);
              }}
            >
              {isSelected ? <CheckSquare2 size="0.875rem" /> : <Square size="0.875rem" />}
            </button>
          ) : null}
          <button
            type="button"
            role="switch"
            aria-checked={localEnabled}
            disabled={!!chatEnabled && !entry.enabled}
            // Named after the entry; on/off is aria-checked alone, so it is not read twice (QC Nov 22 K10).
            aria-label={localizeUi("ui.lorebooks.lorebookentryrow.useEntry", {
              name: entry.name?.trim() || localizeUi("ui.lorebooks.lorebookentryrow.untitledEntry"),
            })}
            title={localizeUi(
              localEnabled ? "ui.lorebooks.lorebookentryrow.disableEntry" : "ui.lorebooks.lorebookentryrow.enableEntry",
            )}
            className={cn("ov-switch", localEnabled && "is-on")}
            onClick={(e) => {
              e.stopPropagation();
              handleEnabledChange(!localEnabled);
            }}
          >
            <span />
          </button>
          {/* QC Nov 22 AX3: the name is the row's keyboard stop (Enter opens the entry, Up/Down move between rows,
              Alt+Up/Down reorder). A span with role="button" so the row still drags by its name. */}
          <span
            className="ov-lrow__name"
            role="button"
            tabIndex={0}
            data-lorebook-entry-open={entry.id}
            aria-current={!selectionMode && isExpanded ? "true" : undefined}
            aria-pressed={selectionMode ? !!isSelected : undefined}
            aria-keyshortcuts={onKeyboardNavigate ? "ArrowUp ArrowDown Alt+ArrowUp Alt+ArrowDown" : undefined}
            onClick={(e) => {
              e.stopPropagation();
              if (selectionMode) onToggleSelected?.(e);
              else onToggleExpand();
            }}
            onKeyDown={(e) => {
              if ((e.key === "Enter" || e.key === " ") && !e.altKey && !e.ctrlKey && !e.metaKey) {
                e.preventDefault();
                if (selectionMode) onToggleSelected?.(e);
                else onToggleExpand();
                return;
              }
              if ((e.key === "ArrowUp" || e.key === "ArrowDown") && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
                if (!onKeyboardNavigate) return;
                e.preventDefault();
                onKeyboardNavigate(entry.id, e.key === "ArrowUp" ? -1 : 1, e.altKey);
              }
            }}
          >
            <span
              className={cn("ov-lrow__dot", STATUS_DOT_COLOR[localStatus])}
              data-status={localStatus}
              title={localizeUi(STATUS_LABEL[localStatus])}
            />
            <span className="truncate">{localName || localizeUi("ui.lorebooks.lorebookentryrow.untitledEntry")}</span>
            {entry.locked ? (
              <Lock size="0.6875rem" aria-label={localizeUi("ui.lorebooks.expandeddrawer.locked")} />
            ) : null}
            {previewMatch ? (
              <small className="ov-lrow__match">
                {previewMatch === "matched"
                  ? localizeUi("ui.lorebooks.lorebookentryrow.wouldActivate_f8a3766")
                  : localizeUi("ui.lorebooks.lorebookentryrow.always")}
              </small>
            ) : null}
          </span>
          <span className="ov-lrow__keys" title={(entry.keys ?? []).join(", ")}>
            {localStatus === "constant" ? (
              <em>{localizeUi("ui.lorebooks.lorebookentryrow.alwaysActive")}</em>
            ) : (
              <>
                {(entry.keys ?? []).slice(0, 4).map((key, index) => (
                  <code key={`${key}-${index}`}>{key}</code>
                ))}
                {(entry.keys ?? []).length > 4 ? <small>+{(entry.keys ?? []).length - 4}</small> : null}
              </>
            )}
          </span>
          {/* The side-by-side list's compact marker of where the entry lands in the prompt, with its Order:
              Order only ranks entries at the same spot, so a Before 400 still sits above an After 100. */}
          <span className="ov-lrow__spot" data-spot={lorebookPromptPlacement({ position: localPosition })}>
            {localPosition === 2
              ? localizeUi("lorebook.editor.promptSpot.depth", { depth: localDepth })
              : localizeUi(`lorebook.editor.promptSpot.${lorebookPromptPlacement({ position: localPosition })}`)}
            {/* Named, not a bare number (QC panel 7, p3-08). */}
            <small
              title={localizeUi(
                "ui.lorebooks.lorebookentryrow.insertionOrderWhenMultipleEntriesActivateLowerEarlierIn",
              )}
            >
              {localizeUi("ui.lorebooks.lorebookentryrow.orderValue", { value: localOrder })}
            </small>
          </span>
          <span className="ov-lrow__pos">
            {localPosition === 0
              ? localizeUi("ui.lorebooks.lorebookentryrow.beforeCompact")
              : localPosition === 1
                ? localizeUi("ui.lorebooks.lorebookentryrow.afterCompact")
                : localPosition === 2
                  ? localizeUi("ui.lorebooks.lorebookentryrow.depthValue1", { value1: localDepth })
                  : localizeUi("ui.lorebooks.lorebookentryrow.outlet")}
          </span>
          <OvNum
            live={!!drafts}
            className="ov-lrow__order"
            label={localizeUi("ui.lorebooks.lorebookentryrow.order")}
            value={localOrder}
            onCommit={(n) => {
              if (n === null) return;
              setLocalOrder(n);
              patch({ order: n });
            }}
          />
          <span className="ov-lrow__tokens">{estimateTextTokens(entry.content).toLocaleString()}</span>
          <span className="ov-lrow__acts">
            <button
              type="button"
              aria-label={localizeUi("ui.lorebooks.lorebookentryrow.duplicateEntry")}
              title={localizeUi("ui.lorebooks.lorebookentryrow.duplicateEntry")}
              disabled={duplicateDisabled}
              onClick={handleDuplicate}
            >
              <Copy size="0.75rem" />
            </button>
            <button
              type="button"
              aria-label={localizeUi("ui.lorebooks.lorebookentryrow.deleteEntry")}
              title={localizeUi("ui.lorebooks.lorebookentryrow.deleteEntry")}
              onClick={handleDelete}
            >
              <Trash2 size="0.75rem" />
            </button>
          </span>
        </div>
      ) : (
        /* ── Compact row ── */
        <div
          className="group flex min-w-0 cursor-pointer items-center gap-0.5 px-1.5 py-1.5 sm:gap-2 sm:px-2"
          onClick={handleHeaderClick}
          onMouseDown={(e) => {
            // Shift+click range selection: stop the browser from also highlighting text across rows.
            if (selectionMode && e.shiftKey && !isHeaderInlineControlTarget(e.target)) e.preventDefault();
          }}
        >
          {/* Drag handle */}
          <button
            type="button"
            className={cn(
              "flex h-6 w-4 shrink-0 items-center justify-center rounded p-0 text-[var(--muted-foreground)] transition-colors sm:h-auto sm:w-auto sm:p-0.5",
              compact && "hidden",
              draggable
                ? "cursor-grab hover:bg-[var(--accent)] hover:text-[var(--foreground)] active:cursor-grabbing"
                : "cursor-not-allowed opacity-40",
            )}
            title={
              draggable
                ? localizeUi("ui.lorebooks.lorebookentryrow.dragToReorder")
                : localizeUi("ui.lorebooks.lorebookentryrow.useOrderSortAndClearSearchToReorder")
            }
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => {
              e.stopPropagation();
              if (draggable) onDragHandleMouseDown();
            }}
            onMouseUp={(e) => {
              e.stopPropagation();
              onDragHandleMouseUp();
            }}
            onTouchStart={(e) => {
              e.stopPropagation();
              if (draggable) onDragHandleTouchStart?.(e, rowRef.current);
            }}
          >
            <GripVertical size="0.875rem" />
          </button>

          {selectionMode && (
            <button
              type="button"
              aria-label={
                isSelected
                  ? localizeUi("ui.lorebooks.lorebookentryrow.deselectEntry")
                  : localizeUi("ui.lorebooks.lorebookentryrow.selectEntry")
              }
              title={
                isSelected
                  ? localizeUi("ui.lorebooks.lorebookentryrow.deselectEntry")
                  : localizeUi("ui.lorebooks.lorebookentryrow.selectEntry")
              }
              onClick={(e) => {
                e.stopPropagation();
                onToggleSelected?.(e);
              }}
              className={cn(
                "flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--ring)] sm:h-7 sm:w-7",
                isSelected
                  ? "mari-chrome-accent-surface mari-accent-animated ring-1"
                  : "text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]",
              )}
            >
              {isSelected ? <CheckSquare2 size="0.875rem" /> : <Square size="0.875rem" />}
            </button>
          )}

          {/* Expand chevron */}
          <button
            type="button"
            aria-label={
              isExpanded
                ? localizeUi("ui.lorebooks.lorebookentryrow.collapseEntry")
                : localizeUi("ui.lorebooks.lorebookentryrow.expandEntry")
            }
            className="flex h-6 w-4 shrink-0 items-center justify-center rounded p-0 text-[var(--muted-foreground)] transition-transform hover:bg-[var(--accent)] hover:text-[var(--foreground)] sm:h-auto sm:w-auto sm:p-0.5"
            onClick={(e) => {
              e.stopPropagation();
              onToggleExpand();
            }}
          >
            <ChevronDown
              size="0.875rem"
              className={cn("transition-transform", isExpanded ? "rotate-0" : "-rotate-90")}
            />
          </button>

          <div
            className="-mx-1 shrink-0 sm:mx-0"
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <SettingsSwitch
              ariaLabel={localizeUi("ui.lorebooks.lorebookentryrow.useEntry", {
                name: entry.name?.trim() || localizeUi("ui.lorebooks.lorebookentryrow.untitledEntry"),
              })}
              title={
                chatEnabled && !entry.enabled
                  ? localizeUi("chat.settings.inlineLorebook.globallyDisabled")
                  : chatEnabled
                    ? localizeUi("chat.settings.inlineLorebook.chatScope")
                    : localEnabled
                      ? localizeUi("ui.lorebooks.lorebookentryrow.entryEnabled")
                      : localizeUi("ui.lorebooks.lorebookentryrow.entryDisabled")
              }
              checked={localEnabled}
              disabled={!!chatEnabled && !entry.enabled}
              onChange={handleEnabledChange}
              className="p-0 hover:bg-transparent"
            />
          </div>

          {/* Regex key matching toggle */}
          <button
            type="button"
            aria-label={
              localUseRegex
                ? localizeUi("ui.lorebooks.lorebookentryrow.disableRegexKeyMatching")
                : localizeUi("ui.lorebooks.lorebookentryrow.enableRegexKeyMatching")
            }
            title={
              localUseRegex
                ? localizeUi("ui.lorebooks.lorebookentryrow.regexKeyMatchingEnabled")
                : localizeUi("ui.lorebooks.lorebookentryrow.plainTextKeyMatching")
            }
            onClick={handleUseRegexToggle}
            className={cn(
              "ml-1 shrink-0 rounded p-0 transition-colors sm:ml-0 sm:p-0.5",
              localUseRegex
                ? "bg-orange-400/15 text-orange-300 ring-1 ring-orange-400/25"
                : "text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]",
            )}
          >
            <Regex size="0.875rem" />
          </button>

          {/* Status dot + name */}
          <button
            ref={statusButtonRef}
            type="button"
            onClick={handleStatusMenuToggle}
            className={cn(
              "flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)] sm:h-7 sm:w-7",
              showStatusMenu && "bg-[var(--accent)]",
            )}
            aria-label={localizeUi("ui.lorebooks.lorebookentryrow.entryTypeValue1ChooseEntryType", {
              value1: localizeUi(STATUS_LABEL[localStatus]),
            })}
            aria-haspopup="menu"
            aria-expanded={showStatusMenu}
          >
            <span className={cn("h-2.5 w-2.5 rounded-full", STATUS_DOT_COLOR[localStatus])} />
          </button>
          {showStatusMenu &&
            createPortal(
              <div
                ref={statusMenuRef}
                role="menu"
                aria-label={localizeUi("ui.lorebooks.lorebookentryrow.chooseEntryType")}
                className="mari-menu fixed z-[120] p-1"
                style={{
                  left: statusMenuPosition.left,
                  top: statusMenuPosition.top,
                  width: statusMenuPosition.width,
                }}
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
              >
                {STATUS_GUIDE.map(({ status, description }) => {
                  const selected = localStatus === status;
                  return (
                    <button
                      key={status}
                      type="button"
                      role="menuitemradio"
                      aria-checked={selected}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleStatusChange(status);
                      }}
                      className={cn(
                        "flex w-full items-start gap-1.5 rounded-md px-1.5 py-1.5 text-left transition-colors focus:outline-none focus:ring-1 focus:ring-[var(--ring)]",
                        selected
                          ? "bg-foreground/10 text-[var(--foreground)]"
                          : "text-[var(--popover-foreground)] hover:bg-foreground/[0.06]",
                      )}
                    >
                      <span className={cn("mt-1 h-2 w-2 shrink-0 rounded-full", STATUS_DOT_COLOR[status])} />
                      <span className="min-w-0">
                        <span className="block text-[0.6875rem] font-semibold leading-tight">
                          {localizeUi(STATUS_LABEL[status])}
                        </span>
                        <span className="mt-0.5 block text-[0.625rem] leading-snug text-[var(--marinara-editor-muted)]">
                          {localizeUi(description)}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>,
              document.body,
            )}
          {previewMatch && (
            <span
              className={cn(
                "inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[0.625rem] font-medium ring-1",
                previewMatch === "matched"
                  ? "bg-emerald-400/12 text-emerald-300 ring-emerald-400/30"
                  : "mari-editor-chip mari-editor-chip--accent",
              )}
              title={
                previewMatch === "matched"
                  ? localizeUi("ui.lorebooks.lorebookentryrow.thisEntrySKeysMatchTheKeywordTestText")
                  : localizeUi("ui.lorebooks.lorebookentryrow.thisEntryIsConstantAndWouldActivateRegardlessOf")
              }
            >
              <Sparkles size="0.625rem" />
              {previewMatch === "matched"
                ? localizeUi("ui.lorebooks.lorebookentryrow.wouldActivate")
                : localizeUi("ui.lorebooks.lorebookentryrow.alwaysActive")}
            </span>
          )}
          <div
            className="min-w-0 flex-1 sm:min-w-[7rem]"
            data-mari-field={`entries.${entry.id}.name`}
            onClick={(e) => e.stopPropagation()}
          >
            <MariFieldReview field={`entries.${entry.id}.name`}>
              <input
                value={localName}
                onChange={(e) => setLocalName(e.target.value)}
                onBlur={handleNameCommit}
                aria-label={localizeUi("ui.lorebooks.lorebookentryrow.name", { defaultValue: "Name" })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    (e.currentTarget as HTMLInputElement).blur();
                  }
                }}
                placeholder={localizeUi("ui.lorebooks.lorebookentryrow.untitledEntry")}
                className="w-full truncate rounded bg-transparent px-1 text-sm font-medium outline-none transition-colors hover:bg-[var(--accent)]/40 focus:bg-[var(--accent)]/40 focus:ring-1 focus:ring-[var(--ring)]"
              />
            </MariFieldReview>
          </div>

          {activationStat && activationStat.count > 0 && (
            <span
              className="shrink-0 rounded px-1 text-[0.625rem] tabular-nums text-[var(--muted-foreground)]"
              title={localizeUi("lorebook.editor.stats.firedTitle", {
                count: activationStat.count,
                date: activationStat.lastActivatedAt ? new Date(activationStat.lastActivatedAt).toLocaleString() : "",
              })}
              aria-label={localizeUi("lorebook.editor.stats.firedTitle", {
                count: activationStat.count,
                date: activationStat.lastActivatedAt ? new Date(activationStat.lastActivatedAt).toLocaleString() : "",
              })}
            >
              {localizeUi("lorebook.editor.stats.firedShort", { count: activationStat.count })}
            </span>
          )}
          {mapBacklinks.length > 0 && (
            <button
              type="button"
              className="inline-flex min-h-7 shrink-0 items-center gap-1 rounded-md bg-sky-400/10 px-1.5 text-[0.625rem] font-medium text-sky-300 ring-1 ring-sky-400/20 hover:bg-sky-400/15"
              title={localizeUi("ui.lorebooks.lorebookentryrow.usedByValue1", {
                value1: mapBacklinks.map((backlink) => backlink.locationName).join(", "),
              })}
              aria-label={localizeUi("ui.lorebooks.lorebookentryrow.openHierarchicalMapUsedByValue1", {
                value1: mapBacklinks.map((backlink) => backlink.locationName).join(", "),
              })}
              onClick={(event) => {
                event.stopPropagation();
                useUIStore.getState().openSpatialMapDetail(mapBacklinks[0]!.chatId);
              }}
            >
              <MapPin size="0.6875rem" /> {localizeUi("ui.lorebooks.lorebookentryrow.usedBy")} {mapBacklinks.length}
            </button>
          )}

          <button
            type="button"
            className={cn(
              "relative inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[0.625rem] ring-1 transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--ring)] sm:h-6 sm:w-6",
              isVectorExcluded
                ? "bg-[var(--destructive)]/10 text-[var(--destructive)] ring-[var(--destructive)]/20"
                : isVectorized
                  ? "bg-emerald-400/10 text-emerald-400 ring-emerald-400/20"
                  : "bg-[var(--background)]/55 text-[var(--muted-foreground)] ring-[var(--border)] hover:text-[var(--foreground)]",
            )}
            title={vectorStatusTitle}
            aria-label={vectorStatusTitle}
            onMouseEnter={() => setShowVectorStatus(true)}
            onMouseLeave={() => setShowVectorStatus(false)}
            onFocus={() => setShowVectorStatus(true)}
            onBlur={() => setShowVectorStatus(false)}
            onClick={(e) => {
              e.stopPropagation();
              setShowVectorStatus(true);
            }}
          >
            {isVectorExcluded ? (
              <Ban size="0.75rem" />
            ) : isVectorized ? (
              <CheckCircle2 size="0.75rem" />
            ) : (
              <CircleDashed size="0.75rem" />
            )}
            {showVectorStatus && (
              <span className="mari-menu pointer-events-none absolute left-1/2 top-full z-20 mt-1 -translate-x-1/2 whitespace-nowrap px-2 py-1 text-[0.625rem] font-medium">
                {vectorStatusLabel}
              </span>
            )}
          </button>

          <div
            ref={mobileControlsRef}
            className={cn("relative shrink-0", !compact && "md:hidden")}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label={localizeUi("ui.lorebooks.lorebookentryrow.entryQuickControls")}
              aria-expanded={showMobileControls}
              title={localizeUi("ui.lorebooks.lorebookentryrow.entryQuickControls")}
              onClick={() => setShowMobileControls((current) => !current)}
              className={cn(
                "flex h-6 w-6 items-center justify-center rounded-md text-[var(--muted-foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)] sm:h-7 sm:w-7",
                showMobileControls && "bg-[var(--accent)] text-[var(--foreground)]",
              )}
            >
              <MoreHorizontal size="0.875rem" />
            </button>

            {showMobileControls && (
              <div className="mari-menu absolute right-0 top-full z-30 mt-1 w-64 max-w-[calc(100vw-2rem)] space-y-2 p-3">
                <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-2">
                  <p className="text-[0.6875rem] font-semibold">
                    {localizeUi("ui.lorebooks.lorebookentryrow.entryControls")}
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowMobileControls(false)}
                    className="rounded px-1.5 py-0.5 text-[0.625rem] text-[var(--muted-foreground)] hover:bg-foreground/[0.06] hover:text-[var(--foreground)]"
                  >
                    {localizeUi("lorebook.editor.batch.done")}
                  </button>
                </div>

                <MobileSelect
                  label={localizeUi("ui.lorebooks.lorebookentryrow.position")}
                  value={String(localPosition)}
                  onChange={(v) => {
                    const n = Number(v) as LorebookEntry["position"];
                    setLocalPosition(n);
                    patch({ position: n });
                  }}
                  options={[
                    { value: "0", label: localizeUi("ui.lorebooks.lorebookentryrow.beforeCharacter") },
                    { value: "1", label: localizeUi("ui.lorebooks.lorebookentryrow.afterCharacter") },
                    { value: "2", label: localizeUi("ui.lorebooks.lorebookentryrow.atDepth") },
                    { value: "7", label: localizeUi("ui.lorebooks.lorebookentryrow.outlet") },
                  ]}
                />
                {showDepthInput && (
                  <MobileNumber
                    label={localizeUi("ui.lorebooks.lorebookentryrow.depth")}
                    value={localDepth}
                    onCommit={(n) => {
                      setLocalDepth(n);
                      patch({ depth: n });
                    }}
                    min={0}
                    max={9999}
                  />
                )}
                <MobileNumber
                  label={localizeUi("ui.lorebooks.lorebookentryrow.order")}
                  value={localOrder}
                  onCommit={(n) => {
                    setLocalOrder(n);
                    patch({ order: n });
                  }}
                />
                <MobileNumber
                  label={localizeUi("ui.lorebooks.lorebookentryrow.probability")}
                  value={localProbability}
                  onCommit={(n) => {
                    const clamped = Math.max(0, Math.min(100, n));
                    setLocalProbability(clamped);
                    patch({ probability: clamped === 100 ? null : clamped });
                  }}
                  min={0}
                  max={100}
                  suffix="%"
                />
                {folders.length > 0 && (
                  <MobileSelect
                    label={localizeUi("ui.lorebooks.lorebookentryrow.folder")}
                    value={entry.folderId ?? ""}
                    onChange={(v) => patch({ folderId: v === "" ? null : v })}
                    options={[
                      { value: "", label: localizeUi("ui.lorebooks.lorebookentryrow.noFolder") },
                      ...folders.map((f) => ({ value: f.id, label: f.name })),
                    ]}
                  />
                )}
              </div>
            )}
          </div>

          {/* Lock badge (display-only on the row; toggled inside the drawer) */}
          {entry.locked && (
            <span
              className="mari-editor-chip mari-editor-chip--accent h-6 w-6 shrink-0 justify-center rounded-md p-0"
              title={localizeUi("ui.lorebooks.lorebookentryrow.lockedEntry")}
              aria-label={localizeUi("ui.lorebooks.lorebookentryrow.lockedEntry")}
            >
              <Lock size="0.75rem" />
            </span>
          )}

          {/* ── Inline editable controls cluster ── */}
          {/* Hidden on very narrow viewports to keep the row from overflowing.
            Users on mobile can expand the drawer to access them. */}
          <div
            className={cn("hidden shrink-0 items-center gap-0.5", !compact && "md:flex")}
            onClick={(e) => e.stopPropagation()}
          >
            <CompactSelect
              label={localizeUi("ui.lorebooks.lorebookentryrow.position")}
              value={String(localPosition)}
              onChange={(v) => {
                const n = Number(v) as LorebookEntry["position"];
                setLocalPosition(n);
                patch({ position: n });
              }}
              title={localizeUi("ui.lorebooks.lorebookentryrow.positionInThePromptBeforeCharacterAfterCharacterOr")}
              options={[
                { value: "0", label: localizeUi("ui.lorebooks.lorebookentryrow.beforeCompact") },
                { value: "1", label: localizeUi("ui.lorebooks.lorebookentryrow.afterCompact") },
                { value: "2", label: localizeUi("ui.lorebooks.lorebookentryrow.depthCompact") },
                { value: "7", label: localizeUi("ui.lorebooks.lorebookentryrow.outlet") },
              ]}
              className="w-[4.75rem]"
            />
            {showDepthInput && (
              <CompactNumber
                value={localDepth}
                onCommit={(n) => {
                  setLocalDepth(n);
                  patch({ depth: n });
                }}
                title={localizeUi("ui.lorebooks.lorebookentryrow.depthMessagesBackFromTheLatestWhereThisEntry")}
                ariaLabel={localizeUi("ui.lorebooks.lorebookentryrow.depth")}
                prefix="d"
                min={0}
                max={9999}
              />
            )}
            <CompactNumber
              value={localOrder}
              onCommit={(n) => {
                setLocalOrder(n);
                patch({ order: n });
              }}
              title={localizeUi(
                "ui.lorebooks.lorebookentryrow.insertionOrderWhenMultipleEntriesActivateLowerEarlierIn",
              )}
              ariaLabel={localizeUi("ui.lorebooks.lorebookentryrow.order")}
              prefix="ord"
            />
            <CompactNumber
              value={localProbability}
              onCommit={(n) => {
                const clamped = Math.max(0, Math.min(100, n));
                setLocalProbability(clamped);
                // null = always-fire is the schema default. Save 100 as null
                // for parity with how new entries are created.
                patch({ probability: clamped === 100 ? null : clamped });
              }}
              title={localizeUi("ui.lorebooks.lorebookentryrow.triggerProbability0100100AlwaysFiresWhenKeys")}
              ariaLabel={localizeUi("ui.overhaul.text.triggerProbability")}
              prefix="p"
              suffix="%"
              min={0}
              max={100}
            />
            {folders.length > 0 && (
              <CompactSelect
                label={localizeUi("ui.lorebooks.lorebookentryrow.folder")}
                value={entry.folderId ?? ""}
                onChange={(v) => patch({ folderId: v === "" ? null : v })}
                title={localizeUi("ui.lorebooks.lorebookentryrow.moveThisEntryToADifferentFolderNoneRoot")}
                options={[
                  { value: "", label: localizeUi("ui.lorebooks.lorebookentryrow.noFolder") },
                  ...folders.map((f) => ({ value: f.id, label: f.name })),
                ]}
                className="w-[5.5rem] sm:w-[6.25rem]"
              />
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1" onClick={(e) => e.stopPropagation()}>
            {/* Token estimate (compact) */}
            <span
              className={cn(
                "hidden items-center gap-0.5 rounded px-1 py-0.5 text-[0.625rem] text-[var(--muted-foreground)]",
                !compact && "lg:inline-flex",
              )}
              title={localizeUi("ui.lorebooks.lorebookentryrow.estimatedTokens", {
                count: estimateTextTokens(entry.content),
                tokens: estimateTextTokens(entry.content).toLocaleString(),
              })}
            >
              <Hash size="0.5625rem" />
              {estimateTextTokens(entry.content).toLocaleString()}
            </span>
          </div>

          {/* Duplicate button (visible on hover, always on mobile) */}
          <button
            type="button"
            aria-label={localizeUi("ui.lorebooks.lorebookentryrow.duplicateEntry")}
            title={localizeUi("ui.lorebooks.lorebookentryrow.duplicateEntry")}
            disabled={duplicateDisabled}
            onClick={handleDuplicate}
            className="shrink-0 rounded p-0.5 text-[var(--muted-foreground)] opacity-0 transition-all hover:bg-[var(--accent)] hover:text-[var(--foreground)] group-hover:opacity-100 disabled:cursor-not-allowed max-md:opacity-100 sm:p-1"
          >
            <Copy size="0.75rem" />
          </button>

          {/* Delete button (visible on hover, always on mobile) */}
          <button
            type="button"
            aria-label={localizeUi("ui.lorebooks.lorebookentryrow.deleteEntry")}
            onClick={handleDelete}
            className="shrink-0 rounded p-0.5 text-[var(--muted-foreground)] opacity-0 transition-all hover:bg-[var(--accent)] hover:text-[var(--foreground)] group-hover:opacity-100 max-md:opacity-100 sm:p-1"
          >
            <Trash2 size="0.75rem" />
          </button>
        </div>
      )}

      {/* ── Expanded drawer ── */}
      {isExpanded && (ovDetailTarget ? createPortal(expandedDrawer, ovDetailTarget) : expandedDrawer)}
    </div>
  );
}

// Sub-components

function CompactSelect({
  value,
  onChange,
  options,
  label,
  title,
  className,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
  title?: string;
  className?: string;
}) {
  return (
    <Select
      value={value}
      title={title}
      label={label}
      onChange={(next) => onChange(next)}
      options={options}
      className={cn("mari-editor-field mari-chrome-field--compact h-6 min-h-0 min-w-0 truncate px-1 py-0", className)}
    />
  );
}

function CompactNumber({
  value,
  onCommit,
  title,
  ariaLabel,
  prefix,
  suffix,
  min,
  max,
}: {
  value: number;
  onCommit: (v: number) => void;
  title?: string;
  ariaLabel: string;
  prefix?: string;
  suffix?: string;
  min?: number;
  max?: number;
}) {
  const [draft, setDraft] = useState(String(value));
  // Keep draft synced when external value changes
  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const commit = () => {
    const parsed = parseInt(draft, 10);
    if (Number.isNaN(parsed)) {
      setDraft(String(value));
      return;
    }
    let clamped = parsed;
    if (min !== undefined && clamped < min) clamped = min;
    if (max !== undefined && clamped > max) clamped = max;
    if (clamped !== value) {
      setDraft(String(clamped));
      onCommit(clamped);
    } else if (clamped !== parsed) {
      setDraft(String(clamped));
    }
  };

  return (
    <label
      className="mari-editor-field mari-chrome-field--compact flex h-6 min-h-0 items-center gap-px px-1 py-0"
      title={title}
    >
      {prefix && <span className="text-[var(--muted-foreground)]">{prefix}:</span>}
      <input
        type="number"
        aria-label={ariaLabel}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            (e.currentTarget as HTMLInputElement).blur();
          }
        }}
        min={min}
        max={max}
        className="w-8 bg-transparent text-right tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      {suffix && <span className="text-[var(--muted-foreground)]">{suffix}</span>}
    </label>
  );
}

function MobileSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <div className="grid grid-cols-[5.75rem_minmax(0,1fr)] items-center gap-2 text-[0.6875rem]">
      <span className="text-[var(--muted-foreground)]">{label}</span>
      <Select
        value={value}
        onChange={(next) => onChange(next)}
        label={label}
        options={options}
        className="mari-editor-field mari-chrome-field--compact h-9 w-full min-w-0"
      />
    </div>
  );
}

function MobileNumber({
  label,
  value,
  onCommit,
  min,
  max,
  suffix,
}: {
  label: string;
  value: number;
  onCommit: (v: number) => void;
  min?: number;
  max?: number;
  suffix?: string;
}) {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const commit = () => {
    const parsed = parseInt(draft, 10);
    if (Number.isNaN(parsed)) {
      setDraft(String(value));
      return;
    }

    let clamped = parsed;
    if (min !== undefined && clamped < min) clamped = min;
    if (max !== undefined && clamped > max) clamped = max;
    setDraft(String(clamped));
    if (clamped !== value) {
      onCommit(clamped);
    }
  };

  return (
    <label className="grid grid-cols-[5.75rem_minmax(0,1fr)] items-center gap-2 text-[0.6875rem]">
      <span className="text-[var(--muted-foreground)]">{label}</span>
      <span className="mari-editor-field mari-chrome-field--compact flex h-9 min-w-0 items-center">
        <input
          type="number"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              (e.currentTarget as HTMLInputElement).blur();
            }
          }}
          min={min}
          max={max}
          className="w-full min-w-0 bg-transparent text-right tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
        {suffix && <span className="pl-1 text-[var(--muted-foreground)]">{suffix}</span>}
      </span>
    </label>
  );
}

function toggleStringValue(values: string[] | undefined, value: string) {
  const current = values ?? [];
  return current.includes(value) ? current.filter((item) => item !== value) : [...current, value];
}

// Saves send only the fields the user changed (`changedFieldsRef`), so an unsaved form cannot write a
// refetched server change (an approved Professor Mari edit) back.
function buildEntrySavePayload(form: Partial<LorebookEntry>) {
  const payload = {
    content: form.content,
    description: form.description,
    keys: form.keys,
    secondaryKeys: form.secondaryKeys,
    selectiveLogic: form.selectiveLogic,
    matchWholeWords: form.matchWholeWords,
    caseSensitive: form.caseSensitive,
    characterFilterMode: form.characterFilterMode,
    characterFilterIds: form.characterFilterIds,
    characterTagFilterMode: form.characterTagFilterMode,
    characterTagFilters: form.characterTagFilters,
    generationTriggerFilterMode: form.generationTriggerFilterMode,
    generationTriggerFilters: form.generationTriggerFilters,
    additionalMatchingSources: form.additionalMatchingSources,
    outletName: form.outletName,
    role: form.role,
    sticky: form.sticky,
    cooldown: form.cooldown,
    delay: form.delay,
    ephemeral: form.ephemeral,
    group: form.group,
    tag: form.tag,
    locked: form.locked,
    preventRecursion: form.preventRecursion,
    excludeRecursion: form.excludeRecursion,
    delayUntilRecursion: form.delayUntilRecursion,
    excludeFromVectorization: form.excludeFromVectorization,
    decisionStatement: form.decisionStatement,
    decisionMode: form.decisionMode,
    decisionPictures: form.decisionPictures,
    decisionMediaWithin: form.decisionMediaWithin,
    scanDepth: form.scanDepth,
    groupWeight: form.groupWeight,
    activationConditions: form.activationConditions,
    schedule: form.schedule,
  };
  return Object.fromEntries(Object.entries(payload).filter(([, value]) => value !== undefined)) as typeof payload;
}

function FilterModeSelect({
  value,
  onChange,
  label,
}: {
  value: LorebookFilterMode;
  onChange: (value: LorebookFilterMode) => void;
  label: string;
}) {
  const { t: localizeUi } = useUiTranslation();
  return (
    <Select
      value={value}
      onChange={(next) => onChange(next as LorebookFilterMode)}
      label={label}
      className="mari-editor-field mari-chrome-field--compact"
      options={(["any", "include", "exclude"] as LorebookFilterMode[]).map((mode) => ({
        value: mode,
        label: localizeUi(FILTER_MODE_LABEL_KEY[mode]),
      }))}
    />
  );
}

/** A picked character's picture in the filter's rows, like the character picker's trigger avatars. */
function FilterCharacterAvatar({ src, crop }: { src?: string | null; crop?: unknown }) {
  return (
    <span
      aria-hidden="true"
      className="relative flex h-5 w-5 shrink-0 items-center justify-center overflow-hidden rounded-full bg-foreground/15"
    >
      {src && (
        <img
          src={src}
          alt=""
          loading="lazy"
          className="h-full w-full object-cover"
          style={getAvatarCropStyle(crop as Parameters<typeof getAvatarCropStyle>[0])}
        />
      )}
    </span>
  );
}

/** One context filter: its name, the Off / Only / Except select, a line saying what the mode does, and
 *  the picker. While the filter is Off the picker stays usable but dimmed (its picks are ignored then), and
 *  comes back to full strength under the pointer or keyboard focus. */
function ContextFilter({
  title,
  mode,
  onModeChange,
  hints,
  children,
}: {
  title: string;
  mode: LorebookFilterMode;
  onModeChange: (mode: LorebookFilterMode) => void;
  /** What each mode means for this filter, one line each. */
  hints: Record<LorebookFilterMode, string>;
  children: React.ReactNode;
}) {
  return (
    <div className="mari-editor-panel mari-editor-panel--soft min-w-0 space-y-2 p-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[0.6875rem] font-medium">{title}</span>
        <FilterModeSelect label={title} value={mode} onChange={onModeChange} />
      </div>
      <p className="text-[0.625rem] text-[var(--muted-foreground)]">{hints[mode]}</p>
      <div
        className={cn("transition-opacity", mode === "any" && "opacity-50 hover:opacity-100 focus-within:opacity-100")}
      >
        {children}
      </div>
    </div>
  );
}

function FilterPills({
  values,
  selected,
  onChange,
  emptyLabel,
}: {
  values: Array<{ value: string; label: string }>;
  selected: string[];
  onChange: (next: string[]) => void;
  emptyLabel: string;
}) {
  if (values.length === 0) {
    return <p className="text-[0.625rem] text-[var(--muted-foreground)]">{emptyLabel}</p>;
  }

  return (
    <div className="flex max-h-20 flex-wrap items-start gap-1 overflow-y-auto p-px pr-1.5">
      {values.map((item) => {
        const active = selected.includes(item.value);
        return (
          <button
            key={item.value}
            type="button"
            onClick={() => onChange(toggleStringValue(selected, item.value))}
            className={cn(
              "mari-editor-chip min-h-6 max-w-full px-2 py-1 text-[0.625rem] leading-none transition-colors",
              active
                ? "mari-editor-chip--accent mari-chrome-accent-surface mari-accent-animated"
                : "text-[var(--marinara-editor-muted)] hover:text-[var(--marinara-editor-text)]",
            )}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

// Expanded drawer — keys, content, advanced toggles, timing, group/tag.
// Autosaves heavier fields after edits, with immediate flushes when focus
// leaves the drawer or fullscreen editor closes.

function ExpandedDrawer({
  entry,
  name,
  constant,
  useRegex,
  position,
  lorebookId,
  characterTags,
  compact,
  onUpdateEntry,
  onOutletNameDraftChange,
  onImagesDraftChange,
  ov,
}: {
  ov?: OvEntryControls;
  entry: LorebookEntry;
  name: string;
  constant: boolean;
  useRegex: boolean;
  position: number;
  lorebookId: string;
  characterTags: string[];
  compact: boolean;
  onUpdateEntry?: LorebookEntryUpdateHandler;
  onOutletNameDraftChange: (outletName: string) => void;
  onImagesDraftChange: (images: LorebookEntryImage[]) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const fieldClass = cn("mari-editor-field w-full", compact && "mari-chrome-field--compact");
  const { mutate: mutateEntry, mutateAsync: mutateEntryAsync } = useUpdateLorebookEntry();
  const { data: installedCapabilities = [] } = useInstalledCapabilityPackages();
  const availableTriggerItems = useMemo(
    () =>
      [
        ...GENERATION_TRIGGER_OPTIONS,
        ...PACKAGE_GENERATION_TRIGGER_OPTIONS.filter((option) =>
          option.packageIds.some((packageId) => isCapabilityPackageAvailable(installedCapabilities, packageId)),
        ),
      ].map((option) => {
        const help = localizeUi(`ui.lorebooks.contextfilters.trigger${option.key}Help`);
        return {
          id: option.value,
          label: localizeUi(`ui.lorebooks.contextfilters.trigger${option.key}`),
          subtitle: help,
          searchText: help,
        };
      }),
    [installedCapabilities, localizeUi],
  );
  const characterTagItems = useMemo(() => characterTags.map((tag) => ({ id: tag, label: tag })), [characterTags]);
  // An Only / Except list with nothing picked limits nothing (the scanner skips an empty list), so say so.
  const filterHints = (
    filter: "characters" | "tags" | "generation",
    picked: readonly string[] | undefined,
  ): Record<LorebookFilterMode, string> => {
    const nothingPicked = (picked?.length ?? 0) === 0 ? localizeUi("ui.lorebooks.contextfilters.nothingPicked") : null;
    return {
      any: localizeUi(`ui.lorebooks.contextfilters.${filter}Off`),
      include: nothingPicked ?? localizeUi(`ui.lorebooks.contextfilters.${filter}Only`),
      exclude: nothingPicked ?? localizeUi(`ui.lorebooks.contextfilters.${filter}Except`),
    };
  };
  const drafts = useContext(LorebookEntryDraftsContext);
  const [form, setForm] = useState<Partial<LorebookEntry>>(() => ({ ...entry, ...drafts?.get(entry.id) }));
  // The picked characters' rows: avatar and "Name - Title". A deleted card still lists, so it can be removed.
  // Light rows, the same cached list the character picker reads. A saved id missing there may be a built-in
  // character (the picker doesn't list those), so only then fetch the list with built-ins to name it.
  const pickedCharacterKey = (form.characterFilterIds ?? []).join("\u0000");
  const { data: libraryCharacters } = useCharacterListRows();
  const needsBuiltInCharacters =
    !!libraryCharacters &&
    (form.characterFilterIds ?? []).some((id) => !libraryCharacters.some((candidate) => candidate.id === id));
  const { data: charactersWithBuiltIn } = useCharacterListRows({
    includeBuiltIn: true,
    enabled: needsBuiltInCharacters,
  });
  const characterFilterItems = useMemo(() => {
    // Library rows first, so known names show while the built-in list loads (or if it fails).
    const library = (libraryCharacters ?? []) as CharacterIdentityChoice[];
    const withBuiltIn = (charactersWithBuiltIn ?? []) as CharacterIdentityChoice[];
    // "Deleted character" only once every list that could hold the id has loaded; until then, the raw id.
    const allLoaded = needsBuiltInCharacters ? !!charactersWithBuiltIn : !!libraryCharacters;
    return (form.characterFilterIds ?? []).map((id) => {
      const character =
        library.find((candidate) => candidate.id === id) ?? withBuiltIn.find((candidate) => candidate.id === id);
      if (!character) {
        return { id, label: allLoaded ? localizeUi("ui.lorebooks.contextfilters.missingCharacter") : id };
      }
      const display = parseCharacterDisplayData(character);
      return {
        id,
        label: formatCharacterNameWithTitle(display),
        smallIcon: <FilterCharacterAvatar src={character.avatarPath} crop={display.avatarCrop} />,
      };
    });
    // The picked list's joined text is the real dependency; the array is rebuilt on every edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [charactersWithBuiltIn, libraryCharacters, localizeUi, needsBuiltInCharacters, pickedCharacterKey]);
  // Saved triggers that can't be picked now (package removed, retired, unknown) keep their name and say why,
  // greyed out, so they can still be removed.
  const savedTriggerKey = (form.generationTriggerFilters ?? []).join("\u0000");
  const generationTriggerItems = useMemo(() => {
    const unavailable = (form.generationTriggerFilters ?? [])
      .filter((value) => !availableTriggerItems.some((item) => item.id === value))
      .map((value) => {
        const packaged = PACKAGE_GENERATION_TRIGGER_OPTIONS.find((option) => option.value === value);
        const retired = RETIRED_GENERATION_TRIGGER_OPTIONS.find((option) => option.value === value);
        const known = packaged ?? retired;
        return {
          id: value,
          label: known ? localizeUi(`ui.lorebooks.contextfilters.trigger${known.key}`) : value,
          disabledReason: localizeUi(
            packaged
              ? "ui.lorebooks.contextfilters.triggerPackageMissing"
              : retired
                ? "ui.lorebooks.contextfilters.triggerRetired"
                : "ui.lorebooks.contextfilters.triggerUnknown",
          ),
        };
      });
    return [...availableTriggerItems, ...unavailable];
    // The saved list's joined text is the real dependency; the array is rebuilt on every edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availableTriggerItems, localizeUi, savedTriggerKey]);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const loadedEntryIdRef = useRef(entry.id);
  const formRef = useRef<Partial<LorebookEntry>>({ ...entry, ...drafts?.get(entry.id) });
  const dirtyRef = useRef(false);
  const changedFieldsRef = useRef<Partial<LorebookEntry>>({});
  const savingRef = useRef(false);
  const inFlightSaveRef = useRef<Promise<void> | null>(null);
  const changeVersionRef = useRef(0);
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);
  const saveNowRef = useRef<() => Promise<void>>(async () => {});

  const clearAutosaveTimer = useCallback(() => {
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
  }, []);

  const queueAutosave = useCallback(
    (delay = ENTRY_AUTOSAVE_DELAY_MS) => {
      clearAutosaveTimer();
      autosaveTimerRef.current = setTimeout(() => {
        void saveNowRef.current();
      }, delay);
    },
    [clearAutosaveTimer],
  );

  const saveNow = useCallback(async () => {
    clearAutosaveTimer();
    if (drafts) {
      // Overhaul: nothing saves on its own; this only runs for an explicit save (Professor Mari).
      if (dirtyRef.current && (await drafts.save(loadedEntryIdRef.current))) {
        dirtyRef.current = false;
        changedFieldsRef.current = {};
        if (mountedRef.current) setDirty(false);
      }
      return;
    }
    if (!dirtyRef.current || savingRef.current) return;

    const versionAtStart = changeVersionRef.current;
    const entryIdAtStart = loadedEntryIdRef.current;
    const changedFieldsAtStart = { ...changedFieldsRef.current };
    savingRef.current = true;
    let settle = () => {};
    inFlightSaveRef.current = new Promise((resolve) => (settle = resolve));
    if (mountedRef.current) {
      setSaving(true);
      setSaveError(false);
    }

    try {
      const sourceChanges = buildEntrySavePayload(changedFieldsAtStart);
      if (onUpdateEntry) {
        await onUpdateEntry(entryIdAtStart, sourceChanges, changedFieldsAtStart);
      } else {
        await mutateEntryAsync({
          lorebookId,
          entryId: entryIdAtStart,
          ...sourceChanges,
        });
      }

      if (!mountedRef.current) return;
      for (const [field, value] of Object.entries(changedFieldsAtStart)) {
        const key = field as keyof LorebookEntry;
        if (Object.is(changedFieldsRef.current[key], value)) {
          delete changedFieldsRef.current[key];
        }
      }
      if (changeVersionRef.current === versionAtStart) {
        dirtyRef.current = false;
        setDirty(false);
      } else {
        queueAutosave();
      }
    } catch {
      if (!mountedRef.current) return;
      dirtyRef.current = true;
      setDirty(true);
      setSaveError(true);
    } finally {
      savingRef.current = false;
      inFlightSaveRef.current = null;
      settle();
      if (mountedRef.current) setSaving(false);
    }
  }, [clearAutosaveTimer, drafts, lorebookId, mutateEntryAsync, onUpdateEntry, queueAutosave]);

  useEffect(() => {
    saveNowRef.current = saveNow;
  }, [saveNow]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearAutosaveTimer();
      if (dirtyRef.current && !drafts) {
        const sourceChanges = buildEntrySavePayload(changedFieldsRef.current);
        if (onUpdateEntry) {
          void onUpdateEntry(loadedEntryIdRef.current, sourceChanges, changedFieldsRef.current).catch(() => undefined);
        } else {
          mutateEntry({
            lorebookId,
            entryId: loadedEntryIdRef.current,
            ...sourceChanges,
          });
        }
      }
    };
  }, [clearAutosaveTimer, drafts, lorebookId, mutateEntry, onUpdateEntry]);

  // If the underlying entry changes (e.g. due to an inline-control patch), refresh
  // the drawer form unless the user is in the middle of editing.
  useEffect(() => {
    const switched = loadedEntryIdRef.current !== entry.id;
    if (drafts) {
      // The waiting edits live in the lorebook's drafts; show them over the (re)loaded entry.
      const waiting = drafts.get(entry.id);
      const next = { ...entry, ...waiting };
      formRef.current = next;
      changedFieldsRef.current = { ...waiting };
      dirtyRef.current = Boolean(waiting && Object.keys(waiting).length);
      setForm(next);
      setDirty(dirtyRef.current);
      setSaveError(false);
      loadedEntryIdRef.current = entry.id;
      return;
    }
    if (switched && dirtyRef.current) {
      const sourceChanges = buildEntrySavePayload(changedFieldsRef.current);
      if (onUpdateEntry) {
        void onUpdateEntry(loadedEntryIdRef.current, sourceChanges, changedFieldsRef.current).catch(() => undefined);
      } else {
        mutateEntry({
          lorebookId,
          entryId: loadedEntryIdRef.current,
          ...sourceChanges,
        });
      }
      dirtyRef.current = false;
      changedFieldsRef.current = {};
      setDirty(false);
    }

    if (switched || (!dirtyRef.current && !savingRef.current)) {
      const next = { ...entry };
      formRef.current = next;
      changedFieldsRef.current = {};
      setForm(next);
      setDirty(false);
      setSaveError(false);
      loadedEntryIdRef.current = entry.id;
    }
  }, [entry, drafts, lorebookId, mutateEntry, onUpdateEntry]);

  const update = useCallback(
    (patch: Partial<LorebookEntry>) => {
      changeVersionRef.current += 1;
      dirtyRef.current = true;
      setDirty(true);
      setSaveError(false);
      const next = { ...formRef.current, ...patch };
      formRef.current = next;
      changedFieldsRef.current = { ...changedFieldsRef.current, ...patch };
      setForm(next);
      if (drafts) drafts.set(loadedEntryIdRef.current, patch);
      else queueAutosave();
    },
    [drafts, queueAutosave],
  );

  const flushAutosave = useCallback(() => {
    if (drafts) return;
    void saveNowRef.current();
  }, [drafts]);
  const overhaulMobile = useOverhaulMobile();

  const contentWand = useLorebookEntryWand({
    lorebookId,
    entryId: entry.id,
    name,
    constant,
    useRegex,
    form,
    formRef,
    update,
  });

  const draftSlot = useContext(LorebookEntryDraftContext);
  useEffect(() => {
    if (!draftSlot) return;
    const draft: LorebookEntryDraft = {
      entryId: entry.id,
      form: () => formRef.current,
      changed: () => changedFieldsRef.current,
      update,
      rebase: (fresh) => {
        const next = { ...fresh, ...changedFieldsRef.current };
        formRef.current = next;
        setForm(next);
      },
      flush: async () => {
        await inFlightSaveRef.current;
        await saveNow();
        return !dirtyRef.current;
      },
    };
    draftSlot.current = draft;
    return () => {
      if (draftSlot.current === draft) draftSlot.current = null;
    };
  }, [draftSlot, entry.id, update, saveNow]);

  if (ov) {
    const conditions = form.activationConditions ?? [];
    const schedule = form.schedule ?? { activeTimes: [], activeDates: [], activeLocations: [] };
    const setSchedule = (patch: Partial<NonNullable<LorebookEntry["schedule"]>>) => {
      const next = { ...schedule, ...patch };
      const empty = !next.activeTimes.length && !next.activeDates.length && !next.activeLocations.length;
      update({ schedule: empty ? null : next });
    };
    const filterModes = (["any", "include", "exclude"] as LorebookFilterMode[]).map((mode) => ({
      value: mode,
      label: localizeUi(FILTER_MODE_LABEL_KEY[mode]),
    }));
    const sources = form.additionalMatchingSources ?? [];
    const restSources = MATCHING_SOURCE_OPTIONS.filter((option) => !sources.includes(option.value));
    // Each count says what it counts, and an empty one says it is off (QC panel 7, p3-08).
    const timing = (
      [
        ["sticky", localizeUi("ui.lorebooks.expandeddrawer.sticky"), "messages", "timingStickyHelp"],
        ["cooldown", localizeUi("ui.lorebooks.expandeddrawer.cooldown"), "messages", "timingCooldownHelp"],
        ["delay", localizeUi("ui.lorebooks.expandeddrawer.delay"), "messages", "timingDelayHelp"],
        ["ephemeral", localizeUi("ui.lorebooks.expandeddrawer.ephemeral"), "activations", "timingEphemeralHelp"],
      ] as const
    ).map(([key, label, unit, help]) => {
      const named = localizeUi("ui.lorebooks.expandeddrawer.withUnit", {
        label,
        unit: localizeUi(`ui.lorebooks.expandeddrawer.unit.${unit}`),
      });
      return (
        <label key={key} className="ov-lf" title={localizeUi(`ui.lorebooks.expandeddrawer.${help}`)}>
          <span>{named}</span>
          <OvNum
            live={!!drafts}
            label={named}
            value={form[key] ?? null}
            allowEmpty
            min={0}
            placeholder={localizeUi("ui.lorebooks.expandeddrawer.timingOff")}
            onCommit={(next) => update({ [key]: next || null })}
          />
        </label>
      );
    });

    const secondaryKeysField = (
      <div className="ov-lf">
        <span>{localizeUi("ui.lorebooks.expandeddrawer.secondaryKeys")}</span>
        <OvChipInput
          label={localizeUi("ui.lorebooks.expandeddrawer.secondaryKeys")}
          values={form.secondaryKeys ?? []}
          onChange={(keys) => update({ secondaryKeys: keys })}
          parse={appendLorebookActivationKeys}
          placeholder={localizeUi("ui.lorebooks.expandeddrawer.key")}
        />
      </div>
    );
    const matchSummary =
      [
        // With secondary keys, the logic that joins them ("AND Any") leads, so the drill names the whole trigger.
        (form.secondaryKeys ?? []).length
          ? localizeUi(
              (
                SELECTIVE_LOGIC_OPTIONS.find((option) => option.value === form.selectiveLogic) ??
                SELECTIVE_LOGIC_OPTIONS[0]!
              ).label,
            )
          : null,
        ov.useRegex ? "Regex" : null,
        form.matchWholeWords ? "Whole words" : null,
        form.caseSensitive ? "Case" : null,
      ]
        .filter(Boolean)
        .join(" · ") || "Default";
    // The switches that are on, by the names they wear in the drill: it read "Default" with Prevent recursion
    // turned off, or No vector on (QC Dec 6, p5-08).
    const behaviourSummary =
      [
        form.locked ? localizeUi("ui.lorebooks.expandeddrawer.locked") : null,
        (form.preventRecursion ?? true) ? localizeUi("ui.lorebooks.expandeddrawer.preventRecursion") : null,
        form.excludeRecursion ? localizeUi("ui.lorebooks.expandeddrawer.excludeRecursion") : null,
        form.delayUntilRecursion ? localizeUi("ui.lorebooks.expandeddrawer.delayUntilRecursion") : null,
        form.excludeFromVectorization ? localizeUi("ui.lorebooks.expandeddrawer.noVector") : null,
      ]
        .filter(Boolean)
        .join(" · ") || localizeUi("ui.lorebooks.expandeddrawer.behaviourAllOff");
    const timingSummary =
      (["sticky", "cooldown", "delay", "ephemeral"] as const)
        .filter((key) => form[key])
        .map((key) => `${key[0]!.toUpperCase()}${key.slice(1)} ${form[key]}`)
        .join(" · ") || "None";
    const positionLabel =
      position === 0
        ? localizeUi("ui.lorebooks.lorebookentryrow.beforeCharacter")
        : position === 1
          ? localizeUi("ui.lorebooks.lorebookentryrow.afterCharacter")
          : position === 2
            ? `${localizeUi("ui.lorebooks.lorebookentryrow.atDepth")} ${ov.depth ?? ""}`
            : localizeUi("ui.lorebooks.lorebookentryrow.outlet");
    const filterCount =
      (form.characterFilterIds ?? []).length +
      (form.characterTagFilters ?? []).length +
      (form.generationTriggerFilters ?? []).length;
    const scheduleCount =
      conditions.length + schedule.activeTimes.length + schedule.activeDates.length + schedule.activeLocations.length;
    const placementBlock = (
      <>
        <div className="ov-lentry__row ov-lentry__row--wide">
          <div className="ov-lf">
            <span>{localizeUi("ui.lorebooks.lorebookentryrow.position")}</span>
            <Select
              className="ov-lsel"
              label={localizeUi("ui.lorebooks.lorebookentryrow.position")}
              value={String(position) as "0" | "1" | "2" | "7"}
              onChange={(next) => ov.setPosition(Number(next) as LorebookEntry["position"])}
              options={[
                { value: "0", label: localizeUi("ui.lorebooks.lorebookentryrow.beforeCharacter") },
                { value: "1", label: localizeUi("ui.lorebooks.lorebookentryrow.afterCharacter") },
                { value: "2", label: localizeUi("ui.lorebooks.lorebookentryrow.atDepth") },
                { value: "7", label: localizeUi("ui.lorebooks.lorebookentryrow.outlet") },
              ]}
            />
          </div>
          {position === 2 ? (
            <label className="ov-lf">
              <span>{localizeUi("ui.lorebooks.lorebookentryrow.depth")}</span>
              <OvNum
                live={!!drafts}
                label={localizeUi("ui.lorebooks.lorebookentryrow.depth")}
                value={ov.depth}
                min={0}
                max={9999}
                onCommit={(n) => n !== null && ov.setDepth(n)}
              />
            </label>
          ) : null}
          <label className="ov-lf" data-ov-entry-order="">
            <span>{localizeUi("ui.lorebooks.lorebookentryrow.order")}</span>
            <OvNum
              live={!!drafts}
              label={localizeUi("ui.lorebooks.lorebookentryrow.order")}
              value={ov.order}
              onCommit={(n) => n !== null && ov.setOrder(n)}
            />
          </label>
        </div>
        <div className="ov-lentry__row ov-lentry__row--3">
          <div className="ov-lf">
            <span>{localizeUi("ui.lorebooks.expandeddrawer.role")}</span>
            <Select
              className="ov-lsel"
              label={localizeUi("ui.lorebooks.expandeddrawer.role")}
              value={form.role ?? "system"}
              onChange={(role) => update({ role })}
              options={[
                { value: "system", label: localizeUi("ui.lorebooks.expandeddrawer.system") },
                { value: "user", label: localizeUi("ui.lorebooks.expandeddrawer.user") },
                { value: "assistant", label: localizeUi("ui.lorebooks.expandeddrawer.assistant") },
              ]}
            />
          </div>
          <label className="ov-lf">
            <span>{localizeUi("ui.lorebooks.lorebookentryrow.probability")} %</span>
            <OvNum
              live={!!drafts}
              label={localizeUi("ui.lorebooks.lorebookentryrow.probability")}
              value={ov.probability}
              min={0}
              max={100}
              onCommit={(n) => ov.setProbability(n ?? 100)}
            />
          </label>
          <label
            className="ov-lf"
            title={localizeUi("ui.lorebooks.expandeddrawer.messagesToScanForThisEntryEmptyUsesThe")}
          >
            <span>
              {localizeUi("ui.lorebooks.expandeddrawer.withUnit", {
                label: localizeUi("ui.lorebooks.expandeddrawer.scanDepth"),
                unit: localizeUi("ui.lorebooks.expandeddrawer.unit.messages"),
              })}
            </span>
            <OvNum
              live={!!drafts}
              label={localizeUi("ui.lorebooks.expandeddrawer.withUnit", {
                label: localizeUi("ui.lorebooks.expandeddrawer.scanDepth"),
                unit: localizeUi("ui.lorebooks.expandeddrawer.unit.messages"),
              })}
              value={form.scanDepth ?? null}
              allowEmpty
              min={0}
              placeholder={localizeUi("ui.lorebooks.expandeddrawer.book")}
              onCommit={(n) => update({ scanDepth: n })}
            />
          </label>
        </div>
        <div className="ov-lentry__row">
          {ov.folders.length > 0 ? (
            <div className="ov-lf">
              <span>{localizeUi("ui.lorebooks.lorebookentryrow.folder")}</span>
              <Select
                className="ov-lsel"
                label={localizeUi("ui.lorebooks.lorebookentryrow.folder")}
                value={ov.folderId ?? ""}
                onChange={(next) => ov.setFolder(next || null)}
                options={[
                  { value: "", label: localizeUi("ui.lorebooks.expandeddrawer.root") },
                  ...ov.folders.map((folder) => ({ value: folder.id, label: folder.name })),
                ]}
              />
            </div>
          ) : null}
          {position === 7 ? (
            <label className="ov-lf">
              <span>{localizeUi("ui.lorebooks.expandeddrawer.outletName")}</span>
              <input
                value={form.outletName ?? ""}
                maxLength={200}
                onChange={(event) => {
                  onOutletNameDraftChange(event.target.value);
                  update({ outletName: event.target.value });
                }}
                placeholder={localizeUi("ui.lorebooks.expandeddrawer.outletNamePlaceholder")}
              />
            </label>
          ) : null}
        </div>
      </>
    );
    const groupBlock = (
      <>
        <p className="ov-lentry__eyebrow">{localizeUi("ui.lorebooks.expandeddrawer.groupTag")}</p>
        <div className="ov-lentry__row ov-lentry__row--3">
          <label className="ov-lf">
            <span>{localizeUi("ui.lorebooks.expandeddrawer.group")}</span>
            <input
              value={form.group ?? ""}
              onChange={(e) => update({ group: e.target.value })}
              placeholder={localizeUi("ui.lorebooks.expandeddrawer.groupName")}
            />
          </label>
          <label className="ov-lf">
            <span>{localizeUi("ui.lorebooks.expandeddrawer.weight")}</span>
            <OvNum
              live={!!drafts}
              label={localizeUi("ui.lorebooks.expandeddrawer.groupWeight")}
              value={form.groupWeight ?? null}
              allowEmpty
              min={0}
              placeholder="100"
              onCommit={(n) => update({ groupWeight: n })}
            />
          </label>
          <label className="ov-lf">
            <span>{localizeUi("ui.lorebooks.expandeddrawer.tag")}</span>
            <input
              value={form.tag ?? ""}
              onChange={(e) => update({ tag: e.target.value })}
              placeholder={localizeUi("ui.lorebooks.expandeddrawer.location")}
            />
          </label>
        </div>
      </>
    );
    // Each filter: its name and Off / Only / Except, then a line saying what the mode does and the picker
    // (#10085). The picker stays usable while Off, dimmed, since its picks are ignored then.
    const filterPick = (mode: LorebookFilterMode, hint: string, picker: React.ReactNode) => (
      <div className={cn("ov-lentry__filterpick", mode === "any" && "is-off")}>
        <p className="ov-lentry__filterhint">{hint}</p>
        {picker}
      </div>
    );
    const characterMode = form.characterFilterMode ?? "any";
    const tagMode = form.characterTagFilterMode ?? "any";
    const generationMode = form.generationTriggerFilterMode ?? "any";
    const filtersBlock = (
      <>
        <p className="ov-lentry__eyebrow">
          {localizeUi("ui.lorebooks.expandeddrawer.contextFilters")}
          <span className="ml-1 inline-flex align-middle">
            <HelpTooltip text={localizeUi("ui.lorebooks.contextfilters.modesHelp")} />
          </span>
        </p>
        <div className="ov-lentry__filters">
          <span>{localizeUi("navigation.topbar.characters")}</span>
          <OvSeg
            label={localizeUi("chat.presence.characters")}
            value={characterMode}
            onChange={(value) => update({ characterFilterMode: value })}
            options={filterModes}
          />
          {filterPick(
            characterMode,
            filterHints("characters", form.characterFilterIds)[characterMode],
            <PickerListField
              items={characterFilterItems}
              selectedIds={form.characterFilterIds ?? []}
              onToggle={(id) =>
                update({ characterFilterIds: toggleStringValue(formRef.current.characterFilterIds, id) })
              }
              onAdd={(ids) => update({ characterFilterIds: [...(formRef.current.characterFilterIds ?? []), ...ids] })}
              title={localizeUi("navigation.topbar.characters")}
              triggerLabel={localizeUi("ui.lorebooks.contextfilters.chooseCharacters")}
              triggerClassName={FILTER_PICKER_TRIGGER}
              ariaLabel={localizeUi("ui.lorebooks.contextfilters.chooseCharacters")}
              removeLabel={(name) => localizeUi("ui.lorebooks.contextfilters.remove", { name })}
              searchLabel={localizeUi("ui.chat.chatsettingsdrawer.searchCharacters")}
              emptyLabel={localizeUi("ui.lorebooks.contextfilters.noCharacters")}
              noMatchesLabel={localizeUi("ui.lorebooks.linkedresourcepicker.noMatches")}
              renderWindow={({ anchorRef, onClose }) => (
                <CharacterSelect
                  kind="character"
                  multiple
                  variant="controlled"
                  open
                  onOpenChange={(open) => {
                    if (!open) onClose();
                  }}
                  anchorRef={anchorRef}
                  title={localizeUi("navigation.topbar.characters")}
                  value={formRef.current.characterFilterIds ?? []}
                  onChange={(ids) => update({ characterFilterIds: ids })}
                  onPickGroup={(ids) =>
                    update({
                      characterFilterIds: [
                        ...(formRef.current.characterFilterIds ?? []),
                        ...ids.filter((id) => !(formRef.current.characterFilterIds ?? []).includes(id)),
                      ],
                    })
                  }
                />
              )}
            />,
          )}
          <span>{localizeUi("ui.lorebooks.expandeddrawer.characterTags")}</span>
          <OvSeg
            label={localizeUi("ui.lorebooks.expandeddrawer.characterTags")}
            value={tagMode}
            onChange={(value) => update({ characterTagFilterMode: value })}
            options={filterModes}
          />
          {filterPick(
            tagMode,
            filterHints("tags", form.characterTagFilters)[tagMode],
            <PickerListField
              items={characterTagItems}
              selectedIds={form.characterTagFilters ?? []}
              onToggle={(id) =>
                update({ characterTagFilters: toggleStringValue(formRef.current.characterTagFilters, id) })
              }
              onAdd={(ids) => update({ characterTagFilters: [...(formRef.current.characterTagFilters ?? []), ...ids] })}
              title={localizeUi("ui.lorebooks.expandeddrawer.characterTags")}
              triggerLabel={localizeUi("ui.lorebooks.contextfilters.chooseTags")}
              triggerClassName={FILTER_PICKER_TRIGGER}
              ariaLabel={localizeUi("ui.lorebooks.contextfilters.chooseTags")}
              removeLabel={(name) => localizeUi("ui.lorebooks.contextfilters.remove", { name })}
              keepMissing
              searchLabel={localizeUi("ui.lorebooks.contextfilters.searchTags")}
              emptyLabel={localizeUi("ui.lorebooks.contextfilters.noTags")}
              noMatchesLabel={localizeUi("ui.lorebooks.linkedresourcepicker.noMatches")}
            />,
          )}
          <span>{localizeUi("ui.lorebooks.expandeddrawer.generation")}</span>
          <OvSeg
            label={localizeUi("ui.lorebooks.expandeddrawer.generation")}
            value={generationMode}
            onChange={(value) => update({ generationTriggerFilterMode: value })}
            options={filterModes}
          />
          {filterPick(
            generationMode,
            filterHints("generation", form.generationTriggerFilters)[generationMode],
            <PickerListField
              items={generationTriggerItems}
              selectedIds={form.generationTriggerFilters ?? []}
              onToggle={(id) =>
                update({ generationTriggerFilters: toggleStringValue(formRef.current.generationTriggerFilters, id) })
              }
              onAdd={(ids) =>
                update({ generationTriggerFilters: [...(formRef.current.generationTriggerFilters ?? []), ...ids] })
              }
              title={localizeUi("ui.lorebooks.expandeddrawer.generation")}
              triggerLabel={localizeUi("ui.lorebooks.contextfilters.chooseGenerations")}
              triggerClassName={FILTER_PICKER_TRIGGER}
              ariaLabel={localizeUi("ui.lorebooks.contextfilters.chooseGenerations")}
              removeLabel={(name) => localizeUi("ui.lorebooks.contextfilters.remove", { name })}
              searchLabel={localizeUi("ui.lorebooks.contextfilters.searchGenerations")}
              emptyLabel={localizeUi("ui.lorebooks.contextfilters.noGenerations")}
              noMatchesLabel={localizeUi("ui.lorebooks.linkedresourcepicker.noMatches")}
            />,
          )}
        </div>
      </>
    );
    const additionalSources = (
      <>
        <p className="ov-lentry__eyebrow">{localizeUi("ui.lorebooks.expandeddrawer.additionalMatchingSources")}</p>
        <div className="ov-lentry__sources">
          {sources.map((source) => (
            <span key={source} className="ov-chipbox__chip">
              {localizeUi(MATCHING_SOURCE_OPTIONS.find((option) => option.value === source)?.label ?? source)}
              <button
                type="button"
                aria-label={localizeUi("ui.lorebooks.expandeddrawer.removeSource")}
                onClick={() => update({ additionalMatchingSources: sources.filter((item) => item !== source) })}
              >
                ×
              </button>
            </span>
          ))}
          {restSources.length ? (
            // An "add one" picker: nothing stays picked, each pick adds a source.
            <span className="ov-addselect-wrap">
              <Select
                className="ov-lsel ov-addselect"
                label={localizeUi("ui.lorebooks.expandeddrawer.addMatchingSource")}
                placeholder={localizeUi("ui.characters.dialoguetab.add")}
                value={null}
                onChange={(next) => update({ additionalMatchingSources: [...sources, next as LorebookMatchingSource] })}
                options={restSources.map((option) => ({ value: option.value, label: localizeUi(option.label) }))}
              />
            </span>
          ) : null}
        </div>
      </>
    );
    const scheduleBlock = (
      <>
        <p className="ov-lentry__eyebrow">{localizeUi("ui.lorebooks.expandeddrawer.activationConditionsSchedule")}</p>
        <div className="ov-lentry__cols">
          <div className="ov-lentry__main">
            <span className="ov-lentry__label">
              {localizeUi("game.ruleset.sheet.conditions")}{" "}
              <small>{localizeUi("ui.lorebooks.expandeddrawer.allMustBeTrue")}</small>
            </span>
            {conditions.map((condition, index) => (
              <div key={index} className="ov-lentry__cond">
                <input
                  value={condition.field}
                  placeholder={localizeUi("ui.lorebooks.expandeddrawer.fieldEGLocation")}
                  aria-label={localizeUi("ui.chat.homeprofessormarichat.contextFacetField")}
                  onChange={(event) =>
                    update({
                      activationConditions: conditions.map((item, i) =>
                        i === index ? { ...item, field: event.target.value } : item,
                      ),
                    })
                  }
                />
                <Select
                  className="ov-lsel"
                  label={localizeUi("ui.lorebooks.expandeddrawer.operator")}
                  value={condition.operator}
                  onChange={(operator) =>
                    update({
                      activationConditions: conditions.map((item, i) => (i === index ? { ...item, operator } : item)),
                    })
                  }
                  options={[
                    { value: "equals", label: localizeUi("ui.lorebooks.expandeddrawer.equals") },
                    { value: "not_equals", label: localizeUi("ui.lorebooks.expandeddrawer.doesNotEqual") },
                    { value: "contains", label: localizeUi("ui.lorebooks.expandeddrawer.contains") },
                    { value: "not_contains", label: localizeUi("ui.lorebooks.expandeddrawer.doesNotContain") },
                    { value: "gt", label: localizeUi("ui.lorebooks.expandeddrawer.greaterThan") },
                    { value: "lt", label: localizeUi("ui.lorebooks.expandeddrawer.lessThan") },
                  ]}
                />
                <input
                  value={condition.value}
                  placeholder={localizeUi("ui.chatSettings.chatvariablessection.value")}
                  aria-label={localizeUi("settings.customGenerationParameters.value")}
                  onChange={(event) =>
                    update({
                      activationConditions: conditions.map((item, i) =>
                        i === index ? { ...item, value: event.target.value } : item,
                      ),
                    })
                  }
                />
                <button
                  type="button"
                  aria-label={localizeUi("ui.lorebooks.expandeddrawer.removeCondition")}
                  onClick={() => update({ activationConditions: conditions.filter((_, i) => i !== index) })}
                >
                  ×
                </button>
              </div>
            ))}
            <button
              type="button"
              className="ov-lentry__add"
              onClick={() =>
                update({ activationConditions: [...conditions, { field: "", operator: "equals", value: "" }] })
              }
            >
              {localizeUi("ui.lorebooks.expandeddrawer.condition")}
            </button>
          </div>
          <div className="ov-lentry__side">
            <div className="ov-lf">
              <span>{localizeUi("ui.lorebooks.expandeddrawer.activeTimes")}</span>
              <OvChipInput
                label={localizeUi("ui.lorebooks.expandeddrawer.activeTimes")}
                values={schedule.activeTimes}
                onChange={(activeTimes) => setSchedule({ activeTimes })}
                placeholder={localizeUi("ui.lorebooks.expandeddrawer.time")}
              />
            </div>
            <div className="ov-lf">
              <span>{localizeUi("ui.lorebooks.expandeddrawer.activeDates")}</span>
              <OvChipInput
                label={localizeUi("ui.lorebooks.expandeddrawer.activeDates")}
                values={schedule.activeDates}
                onChange={(activeDates) => setSchedule({ activeDates })}
                placeholder={localizeUi("ui.lorebooks.expandeddrawer.date")}
              />
            </div>
            <div className="ov-lf">
              <span>{localizeUi("ui.lorebooks.expandeddrawer.activeLocations")}</span>
              <OvChipInput
                label={localizeUi("ui.lorebooks.expandeddrawer.activeLocations")}
                values={schedule.activeLocations}
                onChange={(activeLocations) => setSchedule({ activeLocations })}
                placeholder={localizeUi("ui.lorebooks.expandeddrawer.location_2302a51")}
              />
            </div>
          </div>
        </div>
      </>
    );
    const placementDrill = (
      <OvmDrill
        title={localizeUi("ui.lorebooks.expandeddrawer.placement")}
        summary={`${positionLabel} · ${localizeUi("ui.lorebooks.lorebookentryrow.order")} ${ov.order}`}
      >
        {placementBlock}
      </OvmDrill>
    );
    const groupDrill = (
      <OvmDrill title={localizeUi("ui.lorebooks.expandeddrawer.groupTag")} summary={form.group || form.tag || "None"}>
        {groupBlock}
      </OvmDrill>
    );
    const filtersDrill = (
      <OvmDrill
        title={localizeUi("ui.lorebooks.expandeddrawer.contextFilters")}
        summary={filterCount ? `${filterCount} set` : "All chats"}
      >
        {filtersBlock}
      </OvmDrill>
    );
    const scheduleDrill = (
      <OvmDrill
        title={localizeUi("ui.lorebooks.expandeddrawer.conditionsSchedule")}
        summary={scheduleCount ? `${scheduleCount} set` : "Always"}
      >
        {scheduleBlock}
      </OvmDrill>
    );

    const matchOptions = (
      <OvmDrill title={localizeUi("ui.lorebooks.expandeddrawer.matchOptions")} summary={matchSummary}>
        <div className="ov-lentry__inline">
          <div className="ov-lf">
            <span>{localizeUi("ui.lorebooks.expandeddrawer.secondaryLogic")}</span>
            <Select
              className="ov-lsel"
              label={localizeUi("ui.lorebooks.expandeddrawer.secondaryLogic")}
              value={(form.selectiveLogic === "or" ? "and" : (form.selectiveLogic ?? "and")) as SelectiveLogic}
              onChange={(selectiveLogic) => update({ selectiveLogic })}
              options={SELECTIVE_LOGIC_OPTIONS.map((option) => ({
                value: option.value as SelectiveLogic,
                label: localizeUi(option.label),
              }))}
            />
          </div>
          <div className="ov-lentry__switches">
            <OvToggle
              label={localizeUi("ui.lorebooks.expandeddrawer.regexKeys")}
              on={ov.useRegex}
              onChange={ov.setUseRegex}
            />
            <OvToggle
              label={localizeUi("ui.lorebooks.expandeddrawer.wholeWords")}
              on={form.matchWholeWords ?? false}
              onChange={(v) => update({ matchWholeWords: v })}
            />
            <OvToggle
              label={localizeUi("ui.lorebooks.expandeddrawer.caseSensitive")}
              on={form.caseSensitive ?? false}
              onChange={(v) => update({ caseSensitive: v })}
            />
          </div>
        </div>
      </OvmDrill>
    );

    return (
      <div
        className="ov-lentry"
        onBlurCapture={(event) => {
          const nextTarget = event.relatedTarget;
          if (nextTarget instanceof Node && event.currentTarget.contains(nextTarget)) return;
          flushAutosave();
        }}
      >
        <div className="ov-lentry__cols">
          <div className="ov-lentry__main">
            <div className="ov-lentry__row ov-lentry__row--name">
              <label className="ov-lf">
                <span>{localizeUi("ui.lorebooks.lorebookentryrow.name", { defaultValue: "Name" })}</span>
                <input
                  value={ov.name}
                  onChange={(event) => ov.setName(event.target.value)}
                  onBlur={ov.commitName}
                  onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
                  placeholder={localizeUi("ui.lorebooks.lorebookentryrow.untitledEntry")}
                />
              </label>
              <div className="ov-lf">
                <span>{localizeUi("ui.lorebooks.expandeddrawer.entryType")}</span>
                <OvSeg
                  label={localizeUi("ui.lorebooks.expandeddrawer.entryType")}
                  value={ov.status}
                  onChange={ov.setStatus}
                  options={STATUS_GUIDE.map((item) => ({
                    value: item.status,
                    label: localizeUi(STATUS_LABEL[item.status]),
                  }))}
                />
              </div>
            </div>
            <div className="ov-lentry__row">
              <div className="ov-lf">
                <span>{localizeUi("ui.lorebooks.expandeddrawer.primaryKeys")}</span>
                <OvChipInput
                  label={localizeUi("ui.lorebooks.expandeddrawer.primaryKeys")}
                  values={form.keys ?? []}
                  onChange={(keys) => update({ keys })}
                  parse={appendLorebookActivationKeys}
                  placeholder={localizeUi("ui.lorebooks.expandeddrawer.key")}
                />
              </div>
              {/* Secondary keys sit beside the primary ones on every device, so an entry's whole trigger reads at a
                  glance on a phone too (QC panel 5, p3-11). */}
              {secondaryKeysField}
            </div>
            {/* Keys right under Name, before Content (QC panel 8, V-86 option A): keys and content are edited together,
                and SillyTavern lists keys first. On a computer the match options follow the keys. */}
            {overhaulMobile ? null : matchOptions}
            <div className="ov-lf ov-lf--content">
              <span className="ov-lf__wandline flex items-center justify-between gap-2">
                <span className="min-w-0">
                  {localizeUi("ui.lorebooks.expandeddrawer.content")}{" "}
                  <small>
                    {localizeUi("ui.tokens.estimate", {
                      count: estimateTextTokens(form.content ?? ""),
                      tokens: estimateTextTokens(form.content ?? "").toLocaleString(),
                    })}
                  </small>
                </span>
                <CardFieldWand {...contentWand} />
              </span>
              <ExpandableTextarea
                value={form.content ?? ""}
                onChange={(v) => update({ content: v })}
                onBlur={flushAutosave}
                onCommit={flushAutosave}
                rows={5}
                placeholder={localizeUi("ui.lorebooks.expandeddrawer.theContentThatWillBeInjectedIntoThePrompt")}
                title={localizeUi("ui.lorebooks.expandeddrawer.editContent")}
                showMacroReference
              />
            </div>
            <label className="ov-lf">
              <span>{localizeUi("chat.settings.inlineEditor.fields.description")}</span>
              <input
                value={form.description ?? ""}
                onChange={(event) => update({ description: event.target.value })}
                placeholder={localizeUi("ui.lorebooks.expandeddrawer.briefSummaryForRouting")}
              />
            </label>
            <LorebookEntryImages
              key={entry.id}
              lorebookId={lorebookId}
              entryId={entry.id}
              images={entry.images ?? []}
              onDraftChange={onImagesDraftChange}
              hasWardrobeKey={(form.keys ?? []).some((key) => key.toLowerCase() === "wardrobe")}
              onAddWardrobeKey={() =>
                update({ keys: appendLorebookActivationKeys(formRef.current.keys ?? [], "wardrobe") })
              }
            />
            <OvmDrillGroup label={localizeUi("ui.lorebooks.expandeddrawer.matching")} />
            {overhaulMobile ? matchOptions : null}
            <OvmDrill
              title={localizeUi("ui.lorebooks.expandeddrawer.additionalMatchingSources")}
              summary={sources.length ? `${sources.length}` : "None"}
            >
              {overhaulMobile ? additionalSources : null}
            </OvmDrill>

            <OvmDrillGroup label={localizeUi("ui.lorebooks.expandeddrawer.whenAndWhere")} />
            {overhaulMobile ? placementDrill : null}
            <OvmDrill title={localizeUi("ui.lorebooks.expandeddrawer.behaviour")} summary={behaviourSummary}>
              <p className="ov-lentry__eyebrow">{localizeUi("ui.lorebooks.expandeddrawer.behaviour")}</p>
              <div className="ov-lentry__switches">
                <OvToggle
                  label={localizeUi("ui.lorebooks.expandeddrawer.locked")}
                  on={form.locked ?? false}
                  onChange={(v) => update({ locked: v })}
                  help={localizeUi("ui.lorebooks.expandeddrawer.preventsTheLorebookKeeperAgentFromModifyingThisEntry")}
                />
                <OvToggle
                  label={localizeUi("ui.lorebooks.expandeddrawer.preventRecursion")}
                  on={form.preventRecursion ?? true}
                  onChange={(v) => update({ preventRecursion: v })}
                  help={localizeUi("ui.lorebooks.expandeddrawer.thisEntrySContentWonTTriggerOtherEntries")}
                />
                <OvToggle
                  label={localizeUi("ui.lorebooks.expandeddrawer.excludeRecursion")}
                  on={form.excludeRecursion ?? false}
                  onChange={(v) => update({ excludeRecursion: v })}
                  help={localizeUi("ui.lorebooks.expandeddrawer.thisEntryCanTBeActivatedByRecursiveScanning")}
                />
                <OvToggle
                  label={localizeUi("ui.lorebooks.expandeddrawer.delayUntilRecursion")}
                  on={form.delayUntilRecursion ?? false}
                  onChange={(v) => update({ delayUntilRecursion: v })}
                  help={localizeUi("ui.lorebooks.expandeddrawer.thisEntryOnlyActivatesDuringRecursiveScanning")}
                />
                <OvToggle
                  label={localizeUi("ui.lorebooks.expandeddrawer.noVector")}
                  on={form.excludeFromVectorization ?? false}
                  onChange={(v) => update({ excludeFromVectorization: v })}
                  help={localizeUi("ui.lorebooks.expandeddrawer.bulkVectorizationSkipsThisEntryAndRemovesAnyStored")}
                />
              </div>
            </OvmDrill>

            <OvmDrill title={localizeUi("ui.lorebooks.expandeddrawer.timing")} summary={timingSummary}>
              <p className="ov-lentry__eyebrow">{localizeUi("ui.lorebooks.expandeddrawer.timing")}</p>
              <div className="ov-lentry__grid4">{timing}</div>
            </OvmDrill>

            <OvmDrill
              title={localizeUi("ui.lorebooks.expandeddrawer.decision")}
              summary={
                (form.decisionMode ?? "off") === "off"
                  ? "Off"
                  : localizeUi(
                      form.decisionMode === "require"
                        ? "ui.lorebooks.expandeddrawer.decisionModeRequire"
                        : "ui.lorebooks.expandeddrawer.decisionModeTrigger",
                    )
              }
            >
              <p className="ov-lentry__eyebrow">{localizeUi("ui.lorebooks.expandeddrawer.decision")}</p>
              <div className="ov-lentry__inline">
                <OvSeg
                  label={localizeUi("ui.lorebooks.expandeddrawer.decision")}
                  value={form.decisionMode ?? "off"}
                  onChange={(mode) => update({ decisionMode: mode })}
                  options={[
                    { value: "off", label: localizeUi("ui.lorebooks.expandeddrawer.decisionModeOff") },
                    { value: "require", label: localizeUi("ui.lorebooks.expandeddrawer.decisionModeRequire") },
                    { value: "trigger", label: localizeUi("ui.lorebooks.expandeddrawer.decisionModeTrigger") },
                  ]}
                />
                {(form.decisionMode ?? "off") !== "off" ? (
                  <input
                    className="ov-lentry__grow"
                    value={form.decisionStatement ?? ""}
                    maxLength={500}
                    onChange={(event) => update({ decisionStatement: event.target.value })}
                    aria-label={localizeUi("ui.lorebooks.expandeddrawer.decisionStatement")}
                    placeholder={localizeUi("ui.lorebooks.expandeddrawer.decisionStatementPlaceholder")}
                  />
                ) : (
                  <small className="ov-lentry__hint">{localizeUi("ui.lorebooks.expandeddrawer.decisionHelp")}</small>
                )}
              </div>
              {(form.decisionMode ?? "off") !== "off" ? (
                <>
                  <DecisionStatementNote
                    active={(form.decisionStatement ?? "").trim().length > 0}
                    message={localizeUi("ui.lorebooks.expandeddrawer.decisionModelMissing")}
                  />
                  <LorebookDecisionPictureFields
                    variant="overhaul"
                    pictures={form.decisionPictures ?? 0}
                    mediaWithin={form.decisionMediaWithin ?? null}
                    onChange={update}
                  />
                </>
              ) : null}
            </OvmDrill>
            {overhaulMobile ? (
              <>
                <OvmDrillGroup label={localizeUi("ui.lorebooks.expandeddrawer.limits")} />
                {groupDrill}
                {filtersDrill}
                {scheduleDrill}
              </>
            ) : null}
          </div>

          {overhaulMobile ? null : (
            <div className="ov-lentry__side">
              {placementBlock}
              {groupBlock}
              {filtersBlock}
              {additionalSources}
            </div>
          )}
        </div>

        {overhaulMobile ? null : scheduleBlock}
        <div className="ov-lentry__foot">
          <span className={cn("ov-lentry__saved", saveError && "is-error")}>
            {saveError
              ? localizeUi("ui.lorebooks.expandeddrawer.autosaveFailedYourEditsAreStillHereAndWill")
              : saving
                ? localizeUi("chat.settings.inlineEditor.saving")
                : dirty
                  ? localizeUi(drafts ? "editor.save.unsaved" : "ui.lorebooks.expandeddrawer.autosaving")
                  : localizeUi(
                      drafts ? "chat.settings.inlineEditor.saved" : "ui.lorebooks.expandeddrawer.savedAutomatically",
                    )}
          </span>
          <button type="button" disabled={ov.duplicateDisabled} onClick={ov.onDuplicate}>
            <Copy size={12} aria-hidden="true" />
            {localizeUi("ui.lorebooks.lorebookentryrow.duplicateEntry")}
          </button>
          <button type="button" className="is-danger" onClick={ov.onDelete}>
            <Trash2 size={12} aria-hidden="true" />
            {localizeUi("lorebook.editor.batch.delete")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="space-y-3 border-t border-[var(--marinara-editor-divider)] px-3 py-3 sm:px-4"
      onBlurCapture={(event) => {
        const nextTarget = event.relatedTarget;
        if (nextTarget instanceof Node && event.currentTarget.contains(nextTarget)) return;
        flushAutosave();
      }}
    >
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--secondary)]/70 px-3 py-2">
        <span className="text-[0.625rem] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
          {localizeUi("ui.lorebooks.lorebookentryrow.entryId")}
        </span>
        <code className="min-w-0 flex-1 break-all rounded-lg bg-[var(--background)] px-2 py-1 text-[0.6875rem] text-[var(--foreground)]">
          {entry.id}
        </code>
        <button
          type="button"
          onClick={async () => {
            const copied = await copyToClipboard(entry.id);
            if (copied) toast.success(localizeUi("ui.lorebooks.lorebookentryrow.entryIdCopied"));
            else toast.error(localizeUi("ui.lorebooks.lorebookentryrow.couldNotCopyEntryId"));
          }}
          className="mari-editor-action inline-flex h-8 px-2 text-[0.6875rem]"
          aria-label={localizeUi("ui.lorebooks.lorebookentryrow.copyEntryId")}
          title={localizeUi("ui.lorebooks.lorebookentryrow.copyEntryId")}
        >
          <Copy size="0.75rem" />
          {localizeUi("lorebook.editor.batch.copy")}
        </button>
      </div>

      <div
        className={cn(
          "grid items-start gap-3",
          !compact && "lg:grid-cols-[minmax(12rem,0.9fr)_minmax(13rem,1fr)_minmax(14rem,1.1fr)]",
        )}
      >
        <FieldGroup
          label={localizeUi("chat.settings.inlineEditor.fields.description")}
          icon={FileText}
          help={localizeUi("ui.lorebooks.expandeddrawer.briefSummaryOfWhatThisEntryIsAboutUsed")}
          mariField={`entries.${entry.id}.description`}
        >
          <MariFieldReview field={`entries.${entry.id}.description`}>
            <MacroTextarea
              value={form.description ?? ""}
              onChange={(value) => update({ description: value })}
              onBlur={flushAutosave}
              rows={3}
              compact={compact}
              className="mari-editor-field"
              placeholder={localizeUi("ui.lorebooks.expandeddrawer.briefSummaryForRouting")}
              title={localizeUi("ui.lorebooks.expandeddrawer.editDescription")}
              showMarkdownPreview
            />
          </MariFieldReview>
        </FieldGroup>

        <FieldGroup
          label={localizeUi("ui.lorebooks.expandeddrawer.primaryKeys")}
          icon={Key}
          help={localizeUi("ui.lorebooks.expandeddrawer.keywordsThatTriggerThisEntryWhenAnyOfThese")}
          mariField={`entries.${entry.id}.keys`}
        >
          <KeysEditor compact={compact} keys={form.keys ?? []} onChange={(keys) => update({ keys })} />
        </FieldGroup>

        <FieldGroup
          label={localizeUi("ui.lorebooks.expandeddrawer.secondaryKeys")}
          icon={Key}
          help={localizeUi("ui.lorebooks.expandeddrawer.secondaryKeysHelp")}
          mariField={`entries.${entry.id}.secondaryKeys`}
        >
          <KeysEditor
            compact={compact}
            keys={form.secondaryKeys ?? []}
            onChange={(keys) => update({ secondaryKeys: keys })}
          />
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <label className="text-[0.6875rem] text-[var(--muted-foreground)]">
              {localizeUi("ui.lorebooks.expandeddrawer.logic")}
            </label>
            {SELECTIVE_LOGIC_OPTIONS.map((option) => (
              <button
                key={option.value}
                onClick={() => update({ selectiveLogic: option.value })}
                className={cn(
                  "rounded-md px-2 py-0.5 text-[0.6875rem] font-medium transition-colors",
                  (form.selectiveLogic === "or" ? "and" : form.selectiveLogic) === option.value
                    ? "mari-chrome-accent-surface mari-accent-animated"
                    : "text-[var(--muted-foreground)] hover:bg-[var(--marinara-editor-control-bg-hover)]",
                )}
              >
                {localizeUi(option.label)}
              </button>
            ))}
          </div>
        </FieldGroup>

        {/* Decision activation (#6570) */}
        <FieldGroup
          label={localizeUi("ui.lorebooks.expandeddrawer.decision")}
          icon={Sparkles}
          help={localizeUi("ui.lorebooks.expandeddrawer.decisionHelp")}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ["off", localizeUi("ui.lorebooks.expandeddrawer.decisionModeOff")],
                ["require", localizeUi("ui.lorebooks.expandeddrawer.decisionModeRequire")],
                ["trigger", localizeUi("ui.lorebooks.expandeddrawer.decisionModeTrigger")],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                aria-pressed={(form.decisionMode ?? "off") === mode}
                onClick={() => update({ decisionMode: mode })}
                className={cn(
                  "rounded-md px-2 py-0.5 text-[0.6875rem] font-medium transition-colors",
                  (form.decisionMode ?? "off") === mode
                    ? "mari-chrome-accent-surface mari-accent-animated"
                    : "text-[var(--muted-foreground)] hover:bg-[var(--marinara-editor-control-bg-hover)]",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          {(form.decisionMode ?? "off") !== "off" && (
            <>
              <textarea
                value={form.decisionStatement ?? ""}
                onChange={(event) => update({ decisionStatement: event.target.value })}
                onBlur={flushAutosave}
                maxLength={500}
                rows={2}
                aria-label={localizeUi("ui.lorebooks.expandeddrawer.decisionStatement")}
                className={cn(fieldClass, "mt-2")}
                placeholder={localizeUi("ui.lorebooks.expandeddrawer.decisionStatementPlaceholder")}
              />
              <p className="mt-1 text-[0.625rem] text-[var(--muted-foreground)]">
                {form.decisionMode === "trigger"
                  ? localizeUi("ui.lorebooks.expandeddrawer.decisionTriggerHint")
                  : localizeUi("ui.lorebooks.expandeddrawer.decisionRequireHint")}
              </p>
              <DecisionStatementNote
                active={(form.decisionStatement ?? "").trim().length > 0}
                message={localizeUi("ui.lorebooks.expandeddrawer.decisionModelMissing")}
              />
              <LorebookDecisionPictureFields
                variant="classic"
                compact={compact}
                pictures={form.decisionPictures ?? 0}
                mediaWithin={form.decisionMediaWithin ?? null}
                onChange={update}
              />
            </>
          )}
        </FieldGroup>
      </div>

      <details className="mari-editor-panel mari-editor-panel--soft px-3 py-2">
        <summary className="cursor-pointer text-xs font-medium text-[var(--foreground)]">
          {localizeUi("ui.lorebooks.expandeddrawer.contextFiltersMatchingSources")}
          {/* A click on the help must not fold the section: cancel the summary's toggle, not the tip. */}
          <span className="ml-1 inline-flex align-middle" onClick={(event) => event.preventDefault()}>
            <HelpTooltip text={localizeUi("ui.lorebooks.contextfilters.modesHelp")} />
          </span>
        </summary>
        <div className="mt-3 space-y-3">
          <p className="text-[0.625rem] text-[var(--muted-foreground)]">
            {localizeUi("ui.lorebooks.contextfilters.intro")}
          </p>
          <div className={cn("grid gap-3", !compact && "lg:grid-cols-3")}>
            <ContextFilter
              title={localizeUi("navigation.topbar.characters")}
              mode={form.characterFilterMode ?? "any"}
              onModeChange={(value) => update({ characterFilterMode: value })}
              hints={filterHints("characters", form.characterFilterIds)}
            >
              {/* The tags/generation field, opening the character picker (folders, avatars, titles); the picked
                  rows say "Name - Title", so two cards with the same name stay apart (#10085). */}
              <PickerListField
                items={characterFilterItems}
                selectedIds={form.characterFilterIds ?? []}
                onToggle={(id) =>
                  update({ characterFilterIds: toggleStringValue(formRef.current.characterFilterIds, id) })
                }
                onAdd={(ids) => update({ characterFilterIds: [...(formRef.current.characterFilterIds ?? []), ...ids] })}
                title={localizeUi("navigation.topbar.characters")}
                triggerLabel={localizeUi("ui.lorebooks.contextfilters.chooseCharacters")}
                triggerClassName={cn(fieldClass, "max-md:min-h-11")}
                ariaLabel={localizeUi("ui.lorebooks.contextfilters.chooseCharacters")}
                removeLabel={(name) => localizeUi("ui.lorebooks.contextfilters.remove", { name })}
                searchLabel={localizeUi("ui.chat.chatsettingsdrawer.searchCharacters")}
                emptyLabel={localizeUi("ui.lorebooks.contextfilters.noCharacters")}
                noMatchesLabel={localizeUi("ui.lorebooks.linkedresourcepicker.noMatches")}
                renderWindow={({ anchorRef, onClose }) => (
                  <CharacterSelect
                    kind="character"
                    multiple
                    variant="controlled"
                    open
                    onOpenChange={(open) => {
                      if (!open) onClose();
                    }}
                    anchorRef={anchorRef}
                    title={localizeUi("navigation.topbar.characters")}
                    value={formRef.current.characterFilterIds ?? []}
                    onChange={(ids) => update({ characterFilterIds: ids })}
                    onPickGroup={(ids) =>
                      update({
                        characterFilterIds: [
                          ...(formRef.current.characterFilterIds ?? []),
                          ...ids.filter((id) => !(formRef.current.characterFilterIds ?? []).includes(id)),
                        ],
                      })
                    }
                  />
                )}
              />
            </ContextFilter>

            <ContextFilter
              title={localizeUi("ui.lorebooks.expandeddrawer.characterTags")}
              mode={form.characterTagFilterMode ?? "any"}
              onModeChange={(value) => update({ characterTagFilterMode: value })}
              hints={filterHints("tags", form.characterTagFilters)}
            >
              <PickerListField
                items={characterTagItems}
                selectedIds={form.characterTagFilters ?? []}
                onToggle={(id) =>
                  update({ characterTagFilters: toggleStringValue(formRef.current.characterTagFilters, id) })
                }
                onAdd={(ids) =>
                  update({ characterTagFilters: [...(formRef.current.characterTagFilters ?? []), ...ids] })
                }
                title={localizeUi("ui.lorebooks.expandeddrawer.characterTags")}
                triggerLabel={localizeUi("ui.lorebooks.contextfilters.chooseTags")}
                triggerClassName={cn(fieldClass, "max-md:min-h-11")}
                ariaLabel={localizeUi("ui.lorebooks.contextfilters.chooseTags")}
                removeLabel={(name) => localizeUi("ui.lorebooks.contextfilters.remove", { name })}
                keepMissing
                searchLabel={localizeUi("ui.lorebooks.contextfilters.searchTags")}
                emptyLabel={localizeUi("ui.lorebooks.contextfilters.noTags")}
                noMatchesLabel={localizeUi("ui.lorebooks.linkedresourcepicker.noMatches")}
              />
            </ContextFilter>

            <ContextFilter
              title={localizeUi("ui.lorebooks.expandeddrawer.generation")}
              mode={form.generationTriggerFilterMode ?? "any"}
              onModeChange={(value) => update({ generationTriggerFilterMode: value })}
              hints={filterHints("generation", form.generationTriggerFilters)}
            >
              <PickerListField
                items={generationTriggerItems}
                selectedIds={form.generationTriggerFilters ?? []}
                onToggle={(id) =>
                  update({ generationTriggerFilters: toggleStringValue(formRef.current.generationTriggerFilters, id) })
                }
                onAdd={(ids) =>
                  update({ generationTriggerFilters: [...(formRef.current.generationTriggerFilters ?? []), ...ids] })
                }
                title={localizeUi("ui.lorebooks.expandeddrawer.generation")}
                triggerLabel={localizeUi("ui.lorebooks.contextfilters.chooseGenerations")}
                triggerClassName={cn(fieldClass, "max-md:min-h-11")}
                ariaLabel={localizeUi("ui.lorebooks.contextfilters.chooseGenerations")}
                removeLabel={(name) => localizeUi("ui.lorebooks.contextfilters.remove", { name })}
                searchLabel={localizeUi("ui.lorebooks.contextfilters.searchGenerations")}
                emptyLabel={localizeUi("ui.lorebooks.contextfilters.noGenerations")}
                noMatchesLabel={localizeUi("ui.lorebooks.linkedresourcepicker.noMatches")}
              />
            </ContextFilter>
          </div>

          <div className="mari-editor-panel mari-editor-panel--soft space-y-2 p-2">
            <div>
              <p className="text-[0.6875rem] font-medium">
                {localizeUi("ui.lorebooks.expandeddrawer.additionalMatchingSources")}
              </p>
              <p className="text-[0.625rem] text-[var(--muted-foreground)]">
                {localizeUi("ui.lorebooks.expandeddrawer.optionalCardFieldsToScanForThisEntryS")}
              </p>
            </div>
            <FilterPills
              values={MATCHING_SOURCE_OPTIONS.map((option) => ({ ...option, label: localizeUi(option.label) }))}
              selected={form.additionalMatchingSources ?? []}
              onChange={(next) => update({ additionalMatchingSources: next as LorebookMatchingSource[] })}
              emptyLabel={localizeUi("ui.lorebooks.lorebookentryrow.noSourcesAvailable")}
            />
          </div>
        </div>
      </details>

      {position === 7 && (
        <FieldGroup
          label={localizeUi("ui.lorebooks.expandeddrawer.outletName")}
          icon={MapPin}
          help={localizeUi("ui.lorebooks.expandeddrawer.outletNameHelp", { macro: "{{outlet::name}}" })}
        >
          <input
            type="text"
            value={form.outletName ?? ""}
            onChange={(event) => {
              onOutletNameDraftChange(event.target.value);
              update({ outletName: event.target.value });
            }}
            onBlur={flushAutosave}
            maxLength={200}
            className={fieldClass}
            placeholder={localizeUi("ui.lorebooks.expandeddrawer.outletNamePlaceholder")}
            aria-label={localizeUi("ui.lorebooks.expandeddrawer.outletName")}
          />
        </FieldGroup>
      )}

      <FieldGroup
        label={localizeUi("ui.lorebooks.expandeddrawer.content")}
        icon={FileText}
        help={localizeUi("ui.lorebooks.expandeddrawer.theTextThatGetsInjectedIntoTheAiS")}
        action={<CardFieldWand {...contentWand} />}
        mariField={`entries.${entry.id}.content`}
      >
        <MariFieldReview field={`entries.${entry.id}.content`}>
          <ExpandableTextarea
            compact={compact}
            value={form.content ?? ""}
            onChange={(v) => update({ content: v })}
            onBlur={flushAutosave}
            onCommit={flushAutosave}
            rows={5}
            placeholder={localizeUi("ui.lorebooks.expandeddrawer.theContentThatWillBeInjectedIntoThePrompt")}
            title={localizeUi("ui.lorebooks.expandeddrawer.editContent")}
            showMacroReference
          />
        </MariFieldReview>
        <LorebookEntryImages
          key={entry.id}
          lorebookId={lorebookId}
          entryId={entry.id}
          images={entry.images ?? []}
          onDraftChange={onImagesDraftChange}
          hasWardrobeKey={(form.keys ?? []).some((key) => key.toLowerCase() === "wardrobe")}
          onAddWardrobeKey={() =>
            update({ keys: appendLorebookActivationKeys(formRef.current.keys ?? [], "wardrobe") })
          }
        />
        <p className="mt-1 flex items-center gap-1 text-[0.625rem] text-[var(--muted-foreground)]">
          <Hash size="0.5625rem" />
          {localizeUi("ui.tokens.estimate", {
            count: estimateTextTokens(form.content ?? ""),
            tokens: formatNumber(estimateTextTokens(form.content ?? "")),
          })}
        </p>
      </FieldGroup>

      {/* Toggles row — note: enable / regex / trigger mode are now on the row header,
          so they are intentionally omitted from this block to avoid duplication. */}
      <div className="ov-lore-toggles grid grid-cols-2 gap-2 sm:grid-cols-5">
        <ToggleButton
          label={localizeUi("ui.lorebooks.expandeddrawer.wholeWords")}
          value={form.matchWholeWords ?? false}
          onChange={(v) => update({ matchWholeWords: v })}
        />
        <ToggleButton
          label={localizeUi("ui.lorebooks.expandeddrawer.caseSensitive")}
          value={form.caseSensitive ?? false}
          onChange={(v) => update({ caseSensitive: v })}
        />
        <ToggleButton
          label={localizeUi("ui.lorebooks.expandeddrawer.locked")}
          value={form.locked ?? false}
          onChange={(v) => update({ locked: v })}
          tooltip={localizeUi("ui.lorebooks.lorebookentryrow.lockedTooltip")}
        />
        <ToggleButton
          label={localizeUi("ui.lorebooks.expandeddrawer.recursion")}
          value={!(form.preventRecursion ?? true)}
          onChange={(v) => update({ preventRecursion: !v })}
          tooltip={localizeUi("ui.lorebooks.lorebookentryrow.recursionTooltip")}
        />
        <ToggleButton
          label={localizeUi("ui.lorebooks.expandeddrawer.noVector")}
          value={form.excludeFromVectorization ?? false}
          onChange={(v) => update({ excludeFromVectorization: v })}
          tooltip={localizeUi("ui.lorebooks.lorebookentryrow.noVectorTooltip")}
        />
      </div>

      <div
        className={cn(
          "grid items-start gap-3",
          !compact && "lg:grid-cols-[minmax(8rem,0.65fr)_minmax(18rem,1.5fr)_minmax(16rem,1.15fr)]",
        )}
      >
        {/* Role (position/depth/order/probability live on the row header). */}
        <FieldGroup
          label={localizeUi("ui.lorebooks.expandeddrawer.role")}
          icon={Settings2}
          help={localizeUi("ui.lorebooks.expandeddrawer.whichRoleThisEntrySContentIsAttributedTo")}
        >
          <Select
            value={form.role ?? "system"}
            onChange={(next) => update({ role: next as "system" | "user" | "assistant" })}
            label={localizeUi("ui.lorebooks.expandeddrawer.role")}
            className={fieldClass}
            options={[
              { value: "system", label: localizeUi("ui.lorebooks.expandeddrawer.system") },
              { value: "user", label: localizeUi("ui.lorebooks.expandeddrawer.user") },
              { value: "assistant", label: localizeUi("ui.lorebooks.expandeddrawer.assistant") },
            ]}
          />
        </FieldGroup>

        <FieldGroup
          label={localizeUi("ui.lorebooks.expandeddrawer.timing")}
          icon={Settings2}
          help={localizeUi("ui.lorebooks.expandeddrawer.stickyStaysActiveForNMessagesAfterTriggeringCooldown")}
        >
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:gap-1.5">
            <NumberField
              compact={compact}
              label={localizeUi("ui.lorebooks.expandeddrawer.sticky")}
              value={form.sticky ?? 0}
              onChange={(v) => update({ sticky: v || null })}
              min={0}
            />
            <NumberField
              compact={compact}
              label={localizeUi("ui.lorebooks.expandeddrawer.cooldown")}
              value={form.cooldown ?? 0}
              onChange={(v) => update({ cooldown: v || null })}
              min={0}
            />
            <NumberField
              compact={compact}
              label={localizeUi("ui.lorebooks.expandeddrawer.delay")}
              value={form.delay ?? 0}
              onChange={(v) => update({ delay: v || null })}
              min={0}
            />
            <NumberField
              compact={compact}
              label={localizeUi("ui.lorebooks.expandeddrawer.ephemeral")}
              value={form.ephemeral ?? 0}
              onChange={(v) => update({ ephemeral: v || null })}
              min={0}
            />
          </div>
        </FieldGroup>

        <FieldGroup
          label={localizeUi("ui.lorebooks.expandeddrawer.groupTag")}
          icon={Settings2}
          help={localizeUi("ui.lorebooks.expandeddrawer.groupEntriesTogetherSoOnlyOneFromTheGroup")}
        >
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:gap-1.5">
            <div>
              <label className="mb-1 block text-[0.6875rem] text-[var(--muted-foreground)]">
                {localizeUi("ui.lorebooks.expandeddrawer.group")}
              </label>
              <input
                value={form.group ?? ""}
                onChange={(e) => update({ group: e.target.value })}
                onBlur={flushAutosave}
                className={fieldClass}
                placeholder={localizeUi("ui.lorebooks.expandeddrawer.groupName")}
              />
            </div>
            <div>
              <label className="mb-1 block text-[0.6875rem] text-[var(--muted-foreground)]">
                {localizeUi("ui.lorebooks.expandeddrawer.tag")}
              </label>
              <input
                value={form.tag ?? ""}
                onChange={(e) => update({ tag: e.target.value })}
                onBlur={flushAutosave}
                className={fieldClass}
                placeholder={localizeUi("ui.lorebooks.expandeddrawer.eGLocationItemLore")}
              />
            </div>
          </div>
        </FieldGroup>
      </div>

      <div className="flex items-center justify-end border-t border-[var(--marinara-editor-divider)] pt-3">
        <span
          className={cn("text-[0.6875rem]", saveError ? "text-[var(--destructive)]" : "text-[var(--muted-foreground)]")}
        >
          {saveError
            ? localizeUi("ui.lorebooks.expandeddrawer.autosaveFailedYourEditsAreStillHereAndWill")
            : saving
              ? localizeUi("chat.settings.inlineEditor.saving")
              : dirty
                ? localizeUi(drafts ? "editor.save.unsaved" : "ui.lorebooks.expandeddrawer.autosaving")
                : localizeUi(
                    drafts ? "chat.settings.inlineEditor.saved" : "ui.lorebooks.expandeddrawer.savedAutomatically",
                  )}
        </span>
      </div>
    </div>
  );
}
