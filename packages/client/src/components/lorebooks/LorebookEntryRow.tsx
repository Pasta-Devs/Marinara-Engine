import { LorebookEntryImages } from "./LorebookEntryImages";
import { estimateTextTokens, type AvatarCrop } from "@marinara-engine/shared";
import { appendLorebookActivationKeys } from "../../lib/lorebook-keys";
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
import { cn, copyToClipboard } from "../../lib/utils";
import { formatCharacterNameWithTitle, parseCharacterDisplayData } from "../../lib/character-display";
import type { CharacterIdentityChoice } from "../../lib/character-identity-groups";
import { useCharacterListRows } from "../../hooks/use-characters";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { CharacterSelect } from "../characters/CharacterSelect";
import { DraftNumberInput } from "../ui/DraftNumberInput";
import { HelpTooltip } from "../ui/HelpTooltip";
import { Avatar } from "../ui/Avatar";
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
import { useLorebookEntryWand } from "../../hooks/use-lorebook-entry-wand";
import { formatNumber, uiLocale } from "../../lib/format";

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
  previewMatch?: "matched" | "constant";
  mapBacklinks?: Array<{ chatId: string; locationId: string; locationName: string }>;
  /** How often this entry fired in real generations (absent = never). */
  activationStat?: { count: number; lastActivatedAt: string | null };
  onUpdateEntry?: LorebookEntryUpdateHandler;
  /** Override only this row's enabled control; content edits keep their existing scope. */
  chatEnabled?: { enabled: boolean; onChange: (enabled: boolean) => Promise<unknown> };
}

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

/** Width of the token column, for six digits and their separator in any app font; the folder rows' counts use it too. */
export const TOKEN_COLUMN = "min-w-[calc(7ch+1.1875rem)] justify-end px-1 text-[0.625rem]";

// What fits beside the names, by the width of the entries list (not of one row, so rows in folders switch with the
// rest). Too narrow for the controls: the quick controls button, as on a phone. Too narrow for controls and tokens
// together: the controls. The Folder column moves both points up.
const ROW_COLUMNS = {
  controls: "@min-[40rem]/entries:flex",
  quickControls: "@min-[40rem]/entries:hidden",
  tokens: "@min-[30rem]/entries:inline-flex @min-[40rem]/entries:hidden @min-[45rem]/entries:inline-flex",
};
const ROW_COLUMNS_WITH_FOLDER = {
  controls: "@min-[48rem]/entries:flex",
  quickControls: "@min-[48rem]/entries:hidden",
  tokens: "@min-[30rem]/entries:inline-flex @min-[48rem]/entries:hidden @min-[53rem]/entries:inline-flex",
};

/** A compact lorebook-entry list row with inline-editable status / position / depth / order /
 *  probability / enable, plus an expandable drawer with the rest of the entry editor.
 */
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
}: Props) {
  const { t: localizeUi } = useUiTranslation();
  const updateEntry = useUpdateLorebookEntry();
  const deleteEntry = useDeleteLorebookEntry();
  const duplicateEntry = useDuplicateLorebookEntry();

  // Inline-control optimistic state
  // We keep a local mirror of the entry's fields so the inputs feel snappy
  // while the mutation flushes. React Query invalidation will reconcile.
  const [localEnabled, setLocalEnabled] = useState(entry.enabled && (chatEnabled?.enabled ?? true));
  const [localStatus, setLocalStatus] = useState<EntryStatus>(deriveStatus(entry));
  const [localPosition, setLocalPosition] = useState(entry.position);
  const [localDepth, setLocalDepth] = useState(entry.depth);
  const [localOrder, setLocalOrder] = useState(entry.order);
  const [localProbability, setLocalProbability] = useState<number>(entry.probability ?? 100);
  const [localName, setLocalName] = useState(entry.name);
  const [localUseRegex, setLocalUseRegex] = useState(entry.useRegex ?? false);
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
    const previousOutletName = upstreamOutletNameRef.current;
    upstreamOutletNameRef.current = entry.outletName;
    if (pendingOutletNameRef.current === previousOutletName) {
      pendingOutletNameRef.current = entry.outletName;
    }
    const previousImages = upstreamImagesRef.current;
    upstreamImagesRef.current = entry.images;
    if (pendingImagesRef.current === previousImages) pendingImagesRef.current = entry.images;
    setLocalStatus(deriveStatus(entry));
    setLocalPosition(entry.position);
    setLocalDepth(entry.depth);
    setLocalOrder(entry.order);
    setLocalProbability(entry.probability ?? 100);
    setLocalName(entry.name);
    setLocalUseRegex(entry.useRegex ?? false);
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
      if (onUpdateEntry) {
        void onUpdateEntry(entry.id, changes, changes).catch(() => options?.onError?.());
        return;
      }
      updateEntry.mutate({ lorebookId, entryId: entry.id, ...changes }, options);
    },
    [lorebookId, entry.id, onUpdateEntry, updateEntry],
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
      deleteEntry.mutate({ lorebookId, entryId: entry.id });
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
  const columns = folders.length > 0 ? ROW_COLUMNS_WITH_FOLDER : ROW_COLUMNS;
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

  return (
    <div
      className={cn(
        "mari-editor-panel mari-editor-panel--soft relative transition-all",
        isExpanded
          ? "border-[var(--marinara-editor-border-strong)]"
          : "hover:border-[var(--marinara-editor-border-strong)]",
        selectionMode && isSelected && "mari-chrome-accent-surface mari-accent-animated",
        isDragging && "opacity-40",
      )}
      ref={rowRef}
      data-lorebook-entry-row-id={entry.id}
      draggable={draggable && isDragReady}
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

      {/* Compact row */}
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
          <ChevronDown size="0.875rem" className={cn("transition-transform", isExpanded ? "rotate-0" : "-rotate-90")} />
        </button>

        <div
          className="-mx-1 shrink-0 sm:mx-0"
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <SettingsSwitch
            ariaLabel={
              chatEnabled
                ? localizeUi(
                    localEnabled
                      ? "chat.settings.inlineLorebook.disableForChat"
                      : "chat.settings.inlineLorebook.enableForChat",
                  )
                : localizeUi(
                    localEnabled
                      ? "ui.lorebooks.lorebookentryrow.disableEntry"
                      : "ui.lorebooks.lorebookentryrow.enableEntry",
                  )
            }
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
        {/* The name field. The marks only some entries have stand inside its box, at the end, so the box keeps the same
            edges in every row. */}
        <div
          className={cn(
            "@container flex min-h-7 min-w-0 flex-1 items-center gap-1 sm:min-h-6",
            // Chat settings' compact rows have no box around the name.
            !compact && "mari-editor-field p-0 pr-0.5",
          )}
          data-mari-field={`entries.${entry.id}.name`}
        >
          <div className="peer min-w-[3rem] flex-1" onClick={(e) => e.stopPropagation()}>
            <MariFieldReview field={`entries.${entry.id}.name`}>
              <input
                value={localName}
                onChange={(e) => setLocalName(e.target.value)}
                onBlur={handleNameCommit}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    (e.currentTarget as HTMLInputElement).blur();
                  }
                }}
                placeholder={localizeUi("ui.lorebooks.lorebookentryrow.untitledEntry")}
                className={cn(
                  "block w-full truncate bg-transparent px-1 text-sm font-medium outline-none",
                  compact &&
                    "rounded transition-colors hover:bg-[var(--accent)]/40 focus:bg-[var(--accent)]/40 focus:ring-1 focus:ring-[var(--ring)]",
                )}
              />
            </MariFieldReview>
          </div>
          {/* In a narrow box, marks that do not fit beside the name wrap out of sight, the last one first (the keyword
              test's chip repeats the accent at the row's left edge). They all make room while the user edits the name or
              reviews Professor Mari's. */}
          <div className="flex h-6 min-w-0 flex-wrap justify-end gap-1 overflow-hidden sm:h-5 @max-[16rem]:peer-focus-within:hidden @max-[16rem]:peer-has-[[class*=mari-field-review]]:hidden">
            {mapBacklinks.length > 0 && (
              <button
                type="button"
                className="inline-flex h-full shrink-0 items-center gap-1 rounded-md bg-sky-400/10 px-1.5 text-[0.625rem] font-medium text-sky-300 ring-1 ring-inset ring-sky-400/20 hover:bg-sky-400/15 focus-visible:-outline-offset-2 @max-[16rem]:px-1"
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
                <MapPin size="0.6875rem" />
                <span className="@max-[22rem]:sr-only">{localizeUi("ui.lorebooks.lorebookentryrow.usedBy")}</span>
                {mapBacklinks.length}
              </button>
            )}
            {/* Lock badge (display-only on the row; toggled inside the drawer) */}
            {entry.locked && (
              <span
                className="mari-editor-chip mari-editor-chip--accent aspect-square h-full shrink-0 justify-center rounded-md p-0"
                title={localizeUi("ui.lorebooks.lorebookentryrow.lockedEntry")}
                aria-label={localizeUi("ui.lorebooks.lorebookentryrow.lockedEntry")}
              >
                <Lock size="0.75rem" />
              </span>
            )}
            {activationStat && activationStat.count > 0 && (
              <span
                className="flex h-full shrink-0 items-center rounded px-1 text-[0.625rem] tabular-nums text-[var(--muted-foreground)]"
                title={localizeUi("lorebook.editor.stats.firedTitle", {
                  count: activationStat.count,
                  date: activationStat.lastActivatedAt
                    ? new Date(activationStat.lastActivatedAt).toLocaleString(uiLocale())
                    : "",
                })}
                aria-label={localizeUi("lorebook.editor.stats.firedTitle", {
                  count: activationStat.count,
                  date: activationStat.lastActivatedAt
                    ? new Date(activationStat.lastActivatedAt).toLocaleString(uiLocale())
                    : "",
                })}
              >
                {localizeUi("lorebook.editor.stats.firedShort", { count: activationStat.count })}
              </span>
            )}
            {previewMatch && (
              <span
                className={cn(
                  "inline-flex h-full shrink-0 items-center gap-1 rounded-full px-1.5 text-[0.625rem] font-medium ring-1 ring-inset",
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
                <span className="@max-[16rem]:sr-only">
                  {previewMatch === "matched"
                    ? localizeUi("ui.lorebooks.lorebookentryrow.wouldActivate")
                    : localizeUi("ui.lorebooks.lorebookentryrow.alwaysActive")}
                </span>
              </span>
            )}
          </div>
        </div>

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
          className={cn("relative shrink-0", !compact && columns.quickControls)}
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

        {/* Inline editable controls cluster */}
        {/* Hidden where the list has no room for them; the quick controls button above opens them there. */}
        <div
          className={cn("hidden shrink-0 items-center gap-0.5", !compact && columns.controls)}
          onClick={(e) => e.stopPropagation()}
        >
          {/* One cell for position and depth, so the depth field does not move the columns after it. */}
          <div className="flex w-36 gap-0.5">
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
              className="flex-1"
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
          </div>
          <CompactNumber
            value={localOrder}
            onCommit={(n) => {
              setLocalOrder(n);
              patch({ order: n });
            }}
            title={localizeUi("ui.lorebooks.lorebookentryrow.insertionOrderWhenMultipleEntriesActivateLowerEarlierIn")}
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
            ariaLabel={localizeUi("ui.lorebooks.lorebookentryrow.triggerProbability")}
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
              className="w-[6.25rem]"
            />
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <span
            className={cn(
              "hidden items-center gap-0.5 py-0.5 tabular-nums text-[var(--muted-foreground)]",
              TOKEN_COLUMN,
              !compact && columns.tokens,
            )}
            title={localizeUi("ui.lorebooks.lorebookentryrow.estimatedTokens", {
              count: estimateTextTokens(entry.content),
              tokens: formatNumber(estimateTextTokens(entry.content)),
            })}
          >
            <Hash size="0.5625rem" />
            {formatNumber(estimateTextTokens(entry.content))}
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

      {isExpanded && (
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
        />
      )}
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
  return (
    <label
      className="mari-editor-field mari-chrome-field--compact flex h-6 min-h-0 items-center gap-px px-1 py-0"
      title={title}
    >
      {prefix && <span className="text-[var(--muted-foreground)]">{prefix}:</span>}
      <DraftNumberInput
        ariaLabel={ariaLabel}
        value={value}
        min={min}
        max={max}
        onCommit={(next) => {
          if (next !== value) onCommit(next);
        }}
        className="w-8 bg-transparent text-right tabular-nums outline-none"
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
  return (
    <label className="grid grid-cols-[5.75rem_minmax(0,1fr)] items-center gap-2 text-[0.6875rem]">
      <span className="text-[var(--muted-foreground)]">{label}</span>
      <span className="mari-editor-field mari-chrome-field--compact flex h-9 min-w-0 items-center">
        <DraftNumberInput
          value={value}
          min={min}
          max={max}
          onCommit={(next) => {
            if (next !== value) onCommit(next);
          }}
          className="w-full min-w-0 bg-transparent text-right tabular-nums outline-none"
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
function FilterCharacterAvatar({ src, crop }: { src?: string | null; crop?: AvatarCrop | null }) {
  return <Avatar src={src} crop={crop} size="xs" loading="lazy" className="bg-foreground/15" />;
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
}: {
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
  const [form, setForm] = useState<Partial<LorebookEntry>>(() => ({ ...entry }));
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
  const formRef = useRef<Partial<LorebookEntry>>({ ...entry });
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
  }, [clearAutosaveTimer, lorebookId, mutateEntryAsync, onUpdateEntry, queueAutosave]);

  useEffect(() => {
    saveNowRef.current = saveNow;
  }, [saveNow]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearAutosaveTimer();
      if (dirtyRef.current) {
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
  }, [clearAutosaveTimer, lorebookId, mutateEntry, onUpdateEntry]);

  // If the underlying entry changes (e.g. due to an inline-control patch), refresh
  // the drawer form unless the user is in the middle of editing.
  useEffect(() => {
    const switched = loadedEntryIdRef.current !== entry.id;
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
  }, [entry, lorebookId, mutateEntry, onUpdateEntry]);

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
      queueAutosave();
    },
    [queueAutosave],
  );

  const flushAutosave = useCallback(() => {
    void saveNowRef.current();
  }, []);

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

      {/* Toggles row. Enable, regex and trigger mode are on the row header. */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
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
                ? localizeUi("ui.lorebooks.expandeddrawer.autosaving")
                : localizeUi("ui.lorebooks.expandeddrawer.savedAutomatically")}
        </span>
      </div>
    </div>
  );
}
