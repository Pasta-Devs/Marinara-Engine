// Game: Journal Viewer
//
// Browsable auto-journal panel showing
// NPC notes, locations, inventory, and events —
// all assembled from committed snapshots, no LLM.
import {
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
  type ComponentProps,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import {
  X,
  MapPin,
  Swords,
  ScrollText,
  Package,
  Users,
  PenLine,
  BookOpen,
  Trash2,
  Wand2,
  Check,
  Globe2,
  Download,
  Palette,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { GAME_WINDOW_CONTENT_CLASS } from "../../lib/chat-widget-colors";
import { api } from "../../lib/api-client";
import { toastError } from "../../lib/error-text";
import { formatNumber } from "../../lib/format";
import { translate } from "../../localization/i18n";
import { downloadJsonFile } from "../../lib/download-json";
import { useWorldJournal } from "../../hooks/use-game";
import { toast } from "sonner";
import { cleanNpcAvatarDisplayName, normalizeNpcAvatarName } from "../../lib/game-npc-avatar";
import { applyInlineMarkdown, renderMarkdownBlocks } from "../../lib/markdown";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { AnimatedText } from "./AnimatedText";
import { GameMakeWorld } from "./GameMakeWorld";
import { useOverworldGamesEnabled } from "../../hooks/use-world-library";
import { StoryClockDial } from "./StoryClockDial";
import { GameVoicePicker } from "./GameVoicePicker";
import { useUpdateChatMetadata } from "../../hooks/use-chats";
import { GameRulesetUpdate } from "./GameRulesetUpdate";

import type {
  GameBondPair,
  GameMemoryPerson,
  GameNpc,
  GameNpcVoice,
  WorldFile,
  WorldJournal,
} from "@marinara-engine/shared";
import { useTranslation as useUiTranslation } from "react-i18next";
import { MarinaraLegacyUpgrade } from "./MarinaraLegacyUpgrade";
import { Spinner } from "../ui/Spinner";
import { Input, Textarea } from "../ui/Input";
import { isPhoneWindowLayout } from "../../stores/floating-window.store";

interface JournalEntry {
  timestamp: string;
  type: "location" | "npc" | "combat" | "quest" | "item" | "event" | "note";
  title: string;
  content: string;
  readableType?: "note" | "book";
  sourceMessageId?: string;
  sourceSegmentIndex?: number;
}

interface QuestEntry {
  id: string;
  name: string;
  status: "active" | "completed" | "failed";
  description: string;
  objectives: string[];
}

interface Journal {
  entries: JournalEntry[];
  quests: QuestEntry[];
  locations: string[];
  npcLog: Array<{ npcName: string; interactions: string[] }>;
  inventoryLog: Array<{
    item: string;
    action: "acquired" | "used" | "lost" | "removed" | "sold";
    quantity: number;
    timestamp: string;
  }>;
}

interface GameJournalProps {
  chatId: string;
  gmVoice?: GameNpcVoice | null;
  /** The game's ruleset pin (`gameRuleset`), so the Journal can offer a newer stored version of it. */
  rulesetPin?: unknown;
  npcs?: GameNpc[];
  onClose: () => void;
  onNpcPortraitClick?: (npcName: string) => void;
  onNpcPortraitGenerate?: (npcName: string) => void;
  npcPortraitGenerationEnabled?: boolean;
  generatingNpcPortraitNames?: Set<string>;
  /** Saves the player's own look for an NPC (`imageAppearance`); empty text clears it. Rejects when it fails. */
  onNpcImageAppearanceSave?: (npcName: string, imageAppearance: string) => Promise<void>;
  onNpcRemove?: (npcName: string) => Promise<void> | void;
  /** Saves the voice picked for an NPC, or null for the automatic voice (#10907). */
  onNpcVoiceChange?: (npcName: string, voice: GameNpcVoice | null) => Promise<void> | void;
  embedded?: boolean;
  /** The game has a generated world, so the journal has a World tab. */
  hasWorld?: boolean;
  /** The latest turn as shown (its swipe too), so the World tab reads the world again after it. */
  worldTurnKey?: string | null;
  /** A game made without a world may be given one, from the World tab, when the player asks;
   *  with what the model writes it for. */
  canMakeWorld?: boolean;
  worldRequest?: ComponentProps<typeof GameMakeWorld>["request"];
  /** The setting kit the game was made with, when it has one: its world is made in it. */
  worldKit?: ComponentProps<typeof GameMakeWorld>["ownKit"];
}

type TabId = "all" | "npcs" | "locations" | "inventory" | "library" | "notes" | "world";

const TABS: Array<{ id: TabId; labelKey: string; icon: typeof ScrollText }> = [
  { id: "all", labelKey: "ui.game.gamejournal.tabTimeline", icon: ScrollText },
  { id: "npcs", labelKey: "ui.game.gamejournal.tabNpcs", icon: Users },
  // Not "Map" and "Items": the game pane has Map and Inventory tabs of its own right above (QC panel 6, p8-06).
  { id: "locations", labelKey: "ui.game.gamejournal.places", icon: MapPin },
  { id: "inventory", labelKey: "ui.game.gamejournal.itemLog", icon: Package },
  { id: "library", labelKey: "ui.game.gamejournal.tabLibrary", icon: BookOpen },
  { id: "notes", labelKey: "ui.game.gamejournal.tabNotes", icon: PenLine },
  { id: "world", labelKey: "ui.game.gamejournal.world", icon: Globe2 },
];

const TYPE_ICONS: Record<string, typeof ScrollText> = {
  location: MapPin,
  combat: Swords,
  quest: ScrollText,
  item: Package,
  npc: Users,
  event: ScrollText,
  note: ScrollText,
};

function normalizeNpcName(value: string): string {
  return normalizeNpcAvatarName(value);
}

function cleanNpcDisplayName(value: string): string {
  return cleanNpcAvatarDisplayName(value);
}

function normalizeNpcEntryTitle(value: string): string {
  const title = value.replace(/^[^\p{L}\p{N}]+/u, "").trim();
  return normalizeNpcName(cleanNpcDisplayName(title));
}

function dedupeNpcInteractions(interactions: string[]): string[] {
  const seen = new Set<string>();
  const deduped: string[] = [];
  for (const interaction of interactions) {
    const trimmed = interaction.trim();
    const key = trimmed.toLowerCase();
    if (!trimmed || seen.has(key)) continue;
    seen.add(key);
    deduped.push(trimmed);
  }
  return deduped;
}

function pruneJournalNpc(journal: Journal, npcName: string): Journal {
  const target = normalizeNpcName(cleanNpcDisplayName(npcName));
  return {
    ...journal,
    npcLog: journal.npcLog.filter((entry) => normalizeNpcName(cleanNpcDisplayName(entry.npcName)) !== target),
    entries: journal.entries.filter((entry) => {
      if (entry.type !== "npc") return true;
      const title = entry.title.replace(/^[^\p{L}\p{N}]+/u, "").trim();
      return normalizeNpcName(cleanNpcDisplayName(title)) !== target;
    }),
  };
}

/** The look being written for one NPC in the NPCs tab. */
type NpcLookDraft = { key: string; name: string; value: string };

function shouldShowNpcDescription(npc: GameNpc): boolean {
  const source = (npc as GameNpc & { descriptionSource?: string }).descriptionSource;
  return (source === "model" || source === "world") && !!npc.description?.trim();
}

function shouldShowJournalNpc(npc: GameNpc): boolean {
  const source = (npc as GameNpc & { descriptionSource?: string }).descriptionSource;
  const hasReputationChange = Number.isFinite(npc.reputation) && npc.reputation !== 0;
  const hasRelationshipNotes = Array.isArray(npc.notes) && npc.notes.some((note) => !!note.trim());
  // An NPC the player gave a look to stays listed, so the look can be changed again.
  const hasImageAppearance = !!npc.imageAppearance?.trim();
  return source === "model" || source === "world" || hasReputationChange || hasRelationshipNotes || hasImageAppearance;
}

function isDuplicateInventoryEntry(
  left: { item: string; action: string; quantity: number; timestamp: string },
  right: { item: string; action: string; quantity: number; timestamp: string },
): boolean {
  if (normalizeNpcName(left.item) !== normalizeNpcName(right.item)) return false;
  if (left.action !== right.action || left.quantity !== right.quantity) return false;
  const leftTime = Date.parse(left.timestamp);
  const rightTime = Date.parse(right.timestamp);
  if (!Number.isFinite(leftTime) || !Number.isFinite(rightTime)) return true;
  return Math.abs(leftTime - rightTime) <= 10_000;
}

function JournalMarkdown({ text, className }: { text: string; className?: string }) {
  const rendered = useMemo(() => renderMarkdownBlocks(text, applyInlineMarkdown, "game-journal"), [text]);
  return <div className={cn("mari-message-content whitespace-pre-wrap", className)}>{rendered}</div>;
}

function dedupeAdjacentInventoryEntries<
  T extends { item: string; action: string; quantity: number; timestamp: string },
>(items: T[]): T[] {
  const deduped: T[] = [];
  for (const item of items) {
    const previous = deduped[deduped.length - 1];
    if (previous && isDuplicateInventoryEntry(previous, item)) continue;
    deduped.push(item);
  }
  return deduped;
}

export function GameJournal({
  chatId,
  gmVoice,
  rulesetPin,
  npcs,
  onClose,
  onNpcPortraitClick,
  onNpcPortraitGenerate,
  npcPortraitGenerationEnabled = false,
  generatingNpcPortraitNames,
  onNpcImageAppearanceSave,
  onNpcRemove,
  onNpcVoiceChange,
  embedded = false,
  hasWorld = false,
  worldTurnKey = null,
  canMakeWorld = false,
  worldRequest = null,
  worldKit = null,
}: GameJournalProps) {
  const [makingWorld, setMakingWorld] = useState(false);
  const updateMetadata = useUpdateChatMetadata({ serialize: true });
  // Overworld games locked on this server: the World tab says so and cannot make a world.
  const overworldEnabled = useOverworldGamesEnabled();
  const { t: localizeUi } = useUiTranslation();
  const [journal, setJournal] = useState<Journal | null>(null);
  const [bonds, setBonds] = useState<GameBondPair[]>([]);
  const [memories, setMemories] = useState<GameMemoryPerson[]>([]);
  const memoriesSavedRef = useRef(0);
  const [activeTab, setActiveTab] = useState<TabId>("all");
  const [playerNotes, setPlayerNotes] = useState("");
  const [notesSaved, setNotesSaved] = useState(true);
  const [removingNpcName, setRemovingNpcName] = useState<string | null>(null);
  // Kept here, not in the NPCs tab, so another tab and back still shows the look being written and its save.
  const [editingLook, setEditingLook] = useState<NpcLookDraft | null>(null);
  const [savingLook, setSavingLook] = useState(false);
  const [editingEntry, setEditingEntry] = useState<{
    index: number;
    title: string;
    content: string;
  } | null>(null);
  const [entrySaving, setEntrySaving] = useState(false);
  const [deletingEntryIndex, setDeletingEntryIndex] = useState<number | null>(null);
  const [entrySaveFailed, setEntrySaveFailed] = useState(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestNotesRef = useRef("");

  // Only the newest read of the bonds is shown: a slow first read never puts back bonds a turn has moved since.
  const bondsReadRef = useRef(0);

  useEffect(() => {
    const read = ++bondsReadRef.current;
    api
      .get<{ journal: Journal; playerNotes?: string; bonds?: GameBondPair[]; memories?: GameMemoryPerson[] }>(
        `/game/${chatId}/journal`,
      )
      .then((res) => {
        setJournal(res.journal);
        if (read === bondsReadRef.current) {
          setBonds(Array.isArray(res.bonds) ? res.bonds : []);
          setMemories(Array.isArray(res.memories) ? res.memories : []);
        }
        if (res.playerNotes) setPlayerNotes(res.playerNotes);
      })
      .catch((error) => toastError(error, translate("ui.game.gamejournal.loadFailed")));
  }, [chatId]);

  // A turn can move a bond: read the bonds again after each one, leaving the entries and notes being edited alone.
  // The first read above already has the bonds of the turn the Journal opens on.
  const openedOnTurnRef = useRef(worldTurnKey);
  useEffect(() => {
    if (!worldTurnKey || worldTurnKey === openedOnTurnRef.current) return;
    openedOnTurnRef.current = worldTurnKey;
    const read = ++bondsReadRef.current;
    // A memory saved while this read was on its way is newer than what it brings.
    const memoriesSaved = memoriesSavedRef.current;
    api
      .get<{ bonds?: GameBondPair[]; memories?: GameMemoryPerson[] }>(`/game/${chatId}/journal`)
      .then((res) => {
        if (read !== bondsReadRef.current) return;
        setBonds(Array.isArray(res.bonds) ? res.bonds : []);
        if (memoriesSaved === memoriesSavedRef.current) setMemories(Array.isArray(res.memories) ? res.memories : []);
      })
      .catch(() => undefined);
  }, [chatId, worldTurnKey]);

  const saveNotes = useCallback(
    (text: string) => {
      api
        .put(`/game/${chatId}/notes`, { notes: text })
        .then(() => setNotesSaved(true))
        .catch(() => {
          // The label stays on Saving…, and the next edit sends the notes again.
        });
    },
    [chatId],
  );

  const handleNotesChange = useCallback(
    (text: string) => {
      setPlayerNotes(text);
      latestNotesRef.current = text;
      setNotesSaved(false);
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => saveNotes(text), 800);
    },
    [saveNotes],
  );

  // Flush unsaved notes on unmount
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
        saveNotes(latestNotesRef.current);
      }
    };
  }, [saveNotes]);

  const handleRemoveNpc = useCallback(
    async (npcName: string) => {
      if (!onNpcRemove) return;
      setRemovingNpcName(npcName);
      try {
        await onNpcRemove(npcName);
        setJournal((prev) => (prev ? pruneJournalNpc(prev, npcName) : prev));
      } finally {
        setRemovingNpcName(null);
      }
    },
    [onNpcRemove],
  );

  const saveLook = useCallback(async () => {
    if (!editingLook || !onNpcImageAppearanceSave || savingLook) return;
    setSavingLook(true);
    try {
      await onNpcImageAppearanceSave(editingLook.name, editingLook.value);
      setEditingLook(null);
    } catch {
      // The handler says what failed; the draft stays open to try again.
    } finally {
      setSavingLook(false);
    }
  }, [editingLook, onNpcImageAppearanceSave, savingLook]);

  const beginEditingEntry = useCallback(
    (entry: JournalEntry) => {
      const index = journal?.entries.indexOf(entry) ?? -1;
      if (index < 0) return;
      setEntrySaveFailed(false);
      setEditingEntry({ index, title: entry.title, content: entry.content });
    },
    [journal],
  );

  const saveJournalEntry = useCallback(async () => {
    if (!editingEntry || !editingEntry.title.trim() || entrySaving) return;
    setEntrySaving(true);
    setEntrySaveFailed(false);
    try {
      const result = await api.put<{ journal: Journal }>(`/game/${chatId}/journal/entries/${editingEntry.index}`, {
        title: editingEntry.title,
        content: editingEntry.content,
      });
      setJournal(result.journal);
      setEditingEntry(null);
    } catch {
      setEntrySaveFailed(true);
    } finally {
      setEntrySaving(false);
    }
  }, [chatId, editingEntry, entrySaving]);

  const deleteJournalEntry = useCallback(
    async (entry: JournalEntry) => {
      const index = journal?.entries.indexOf(entry) ?? -1;
      if (index < 0 || deletingEntryIndex !== null) return;
      const confirmed = await showConfirmDialog({
        title: localizeUi("ui.game.gamejournal.deleteJournalEntry"),
        message: localizeUi("ui.game.gamejournal.deleteJournalEntryConfirmation", { title: entry.title }),
        confirmLabel: localizeUi("ui.game.gamejournal.deleteEntry"),
        tone: "destructive",
        chatStyle: true,
      });
      if (!confirmed) return;

      setDeletingEntryIndex(index);
      try {
        const result = await api.delete<{ journal: Journal }>(`/game/${chatId}/journal/entries/${index}`);
        setJournal(result.journal);
        toast.success(localizeUi("ui.game.gamejournal.entryDeleted"));
      } catch {
        toast.error(localizeUi("ui.game.gamejournal.entryDeleteFailed"));
      } finally {
        setDeletingEntryIndex(null);
      }
    },
    [chatId, deletingEntryIndex, journal, localizeUi],
  );

  const journalNpcs = useMemo(() => (npcs ?? []).filter(shouldShowJournalNpc), [npcs]);

  const trackedNpcNames = useMemo(() => {
    const names = new Set<string>();
    for (const npc of journalNpcs) {
      const key = normalizeNpcName(cleanNpcDisplayName(npc.name));
      if (key) names.add(key);
    }
    return names;
  }, [journalNpcs]);

  const visibleEntries = useMemo(
    () =>
      (journal?.entries ?? []).filter(
        (entry) => entry.type !== "npc" || trackedNpcNames.has(normalizeNpcEntryTitle(entry.title)),
      ),
    [journal?.entries, trackedNpcNames],
  );

  if (!journal) {
    return (
      <div
        data-game-section="journal"
        className={cn(
          GAME_WINDOW_CONTENT_CLASS,
          embedded
            ? "flex min-h-40 items-center justify-center"
            : "absolute inset-0 z-40 flex items-center justify-center bg-black/70 backdrop-blur-sm",
        )}
      >
        <div className="text-sm text-[var(--muted-foreground)]">{localizeUi("ui.game.gamejournal.loadingJournal")}</div>
      </div>
    );
  }

  return (
    <div
      data-game-section="journal"
      className={cn(
        GAME_WINDOW_CONTENT_CLASS,
        embedded
          ? "relative flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-transparent"
          : "absolute inset-0 z-40 flex min-h-0 flex-col overflow-hidden bg-black/85 backdrop-blur-md",
      )}
    >
      {/* Header */}
      {!embedded && (
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <h2 className="text-sm font-bold text-white/90">{localizeUi("ui.game.gamejournal.adventureJournal")}</h2>
          <button
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-white/60 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X size={14} />
          </button>
        </div>
      )}

      <GameRulesetUpdate chatId={chatId} pin={rulesetPin} />

      {/* Tabs — horizontally scrollable on mobile */}
      <div className="overflow-x-auto border-b border-white/10 px-4 py-2 scrollbar-hide [-webkit-overflow-scrolling:touch]">
        {/* In the game pane the seven tabs don't fit one line of its width. They were cut off with no sign the row
            scrolls (game panel 6, L7), then shown as bare icons (phone panel p8-09): now every tab keeps its
            word and the row wraps onto a second line there. */}
        <div className={cn("flex gap-1", embedded ? "flex-wrap" : "w-max min-w-full")}>
          {TABS.filter((tab) => tab.id !== "world" || hasWorld || canMakeWorld).map((tab) => {
            const Icon = tab.icon;
            const label = localizeUi(tab.labelKey);
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                aria-pressed={activeTab === tab.id}
                className={cn(
                  "ov-hit-y",
                  "flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[0.625rem] font-medium transition-colors",
                  activeTab === tab.id
                    ? "bg-white/10 text-white/85"
                    : "text-white/50 hover:bg-white/5 hover:text-white/70",
                )}
              >
                <Icon size={12} aria-hidden="true" />
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Content */}
      <div
        data-game-journal-scroll
        className="relative min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-y-contain p-4 [-webkit-overflow-scrolling:touch]"
      >
        {activeTab === "all" && (
          <GameVoicePicker
            gmVoice={gmVoice}
            onChange={(voice) =>
              updateMetadata.mutate(
                { id: chatId, gameGmVoice: voice },
                { onError: (error) => toastError(error, localizeUi("ui.game.gmVoice.saveFailed")) },
              )
            }
          />
        )}
        {activeTab === "all" && <MarinaraLegacyUpgrade chatId={chatId} />}
        {activeTab === "all" && (
          <TimelineView
            entries={visibleEntries}
            onEdit={beginEditingEntry}
            onDelete={deleteJournalEntry}
            deletingEntryIndex={deletingEntryIndex}
            allEntries={journal.entries}
          />
        )}
        {activeTab === "npcs" && bonds.length > 0 && <BondsView bonds={bonds} />}
        {activeTab === "npcs" && memories.length > 0 && (
          <MemoriesView
            chatId={chatId}
            people={memories}
            onChange={(update) => {
              memoriesSavedRef.current += 1;
              setMemories(update);
            }}
          />
        )}
        {activeTab === "npcs" && (
          <NpcsView
            npcLog={journal.npcLog}
            npcs={journalNpcs}
            onNpcPortraitClick={onNpcPortraitClick}
            onNpcPortraitGenerate={onNpcPortraitGenerate}
            npcPortraitGenerationEnabled={npcPortraitGenerationEnabled}
            generatingNpcPortraitNames={generatingNpcPortraitNames}
            onSaveLook={onNpcImageAppearanceSave ? saveLook : undefined}
            editingLook={editingLook}
            onEditingLookChange={setEditingLook}
            savingLook={savingLook}
            onNpcRemove={onNpcRemove ? handleRemoveNpc : undefined}
            removingNpcName={removingNpcName}
            onNpcVoiceChange={onNpcVoiceChange}
          />
        )}
        {activeTab === "locations" && <LocationsView locations={journal.locations} />}
        {activeTab === "inventory" && <InventoryView items={journal.inventoryLog} />}
        {activeTab === "library" && (
          <LibraryView
            entries={visibleEntries.filter((e) => e.type === "note")}
            onEdit={beginEditingEntry}
            onDelete={deleteJournalEntry}
            deletingEntryIndex={deletingEntryIndex}
            allEntries={journal.entries}
          />
        )}
        {activeTab === "notes" && <NotesView notes={playerNotes} onChange={handleNotesChange} saved={notesSaved} />}
        {activeTab === "world" && hasWorld && <WorldView chatId={chatId} turnKey={worldTurnKey} />}
        {activeTab === "world" && !hasWorld && canMakeWorld && (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <p className="max-w-sm text-xs leading-relaxed text-white/60">{localizeUi("ui.game.makeworld.intro")}</p>
            {!overworldEnabled && (
              <p role="note" className="max-w-sm text-xs leading-relaxed text-white/60">
                {localizeUi("game.worldKit.setup.overworldLocked")}
              </p>
            )}
            <button
              type="button"
              onClick={() => setMakingWorld(true)}
              disabled={!overworldEnabled}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3 py-2 text-xs font-semibold text-[var(--primary-foreground)] transition-opacity disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Globe2 size={13} />
              {localizeUi("ui.game.makeworld.open")}
            </button>
          </div>
        )}
      </div>

      {makingWorld && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <GameMakeWorld
            chatId={chatId}
            request={worldRequest}
            ownKit={worldKit}
            onClose={() => setMakingWorld(false)}
          />
        </div>
      )}

      {editingEntry && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="flex max-h-full w-full max-w-xl flex-col gap-3 rounded-xl border border-white/15 bg-[var(--background)] p-4 shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-[var(--foreground)]">
                {localizeUi("ui.game.gamejournal.editJournalEntry")}
              </h3>
              <button
                type="button"
                onClick={() => setEditingEntry(null)}
                disabled={entrySaving}
                aria-label={localizeUi("ui.game.gamejournal.cancelEntryEdit")}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--muted-foreground)] transition-colors hover:bg-[var(--secondary)] hover:text-[var(--foreground)] disabled:opacity-50"
              >
                <X size={14} />
              </button>
            </div>
            <label className="flex flex-col gap-1 text-xs text-[var(--muted-foreground)]">
              {localizeUi("ui.game.gamejournal.entryTitle")}
              <Input
                value={editingEntry.title}
                onChange={(event) =>
                  setEditingEntry((current) => (current ? { ...current, title: event.target.value } : current))
                }
                maxLength={500}
              />
            </label>
            <label className="flex min-h-0 flex-1 flex-col gap-1 text-xs text-[var(--muted-foreground)]">
              {localizeUi("ui.game.gamejournal.entryContent")}
              <Textarea
                value={editingEntry.content}
                onChange={(event) =>
                  setEditingEntry((current) => (current ? { ...current, content: event.target.value } : current))
                }
                maxLength={20_000}
                className="min-h-48"
              />
            </label>
            {entrySaveFailed && (
              <p className="text-xs text-[var(--destructive)]">{localizeUi("ui.game.gamejournal.entrySaveFailed")}</p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingEntry(null)}
                disabled={entrySaving}
                className="rounded-lg px-3 py-2 text-xs font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--secondary)] hover:text-[var(--foreground)] disabled:opacity-50"
              >
                {localizeUi("ui.game.gamejournal.cancelEntryEdit")}
              </button>
              <button
                type="button"
                onClick={() => void saveJournalEntry()}
                disabled={entrySaving || !editingEntry.title.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3 py-2 text-xs font-semibold text-[var(--primary-foreground)] transition-opacity disabled:opacity-50"
              >
                {entrySaving ? <Spinner size="sm" /> : <Check size={13} />}
                {entrySaving
                  ? localizeUi("ui.game.gamejournal.savingEntry")
                  : localizeUi("ui.game.gamejournal.saveEntry")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function TimelineView({
  entries,
  onEdit,
  onDelete,
  deletingEntryIndex,
  allEntries,
}: {
  entries: JournalEntry[];
  onEdit: (entry: JournalEntry) => void;
  onDelete: (entry: JournalEntry) => void;
  deletingEntryIndex: number | null;
  allEntries: JournalEntry[];
}) {
  const { t: localizeUi } = useUiTranslation();
  if (entries.length === 0) {
    return (
      <div className="text-center text-xs text-white/40">{localizeUi("ui.game.timelineview.noJournalEntriesYet")}</div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {[...entries].reverse().map((entry, i) => {
        const Icon = TYPE_ICONS[entry.type] ?? ScrollText;
        return (
          <div key={i} className="group relative flex gap-3 rounded-lg border border-white/5 bg-white/3 px-3 py-2">
            <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10">
              <Icon size={12} className="text-white/60" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="pr-14 text-xs font-medium text-white/80 touch:pr-24">{entry.title}</div>
              <AnimatedText html={entry.content} className="mt-0.5 text-[0.625rem] text-white/50" />
            </div>
            <div className="absolute right-2 top-2 flex items-center gap-0.5 touch:right-1 touch:top-1 touch:gap-1 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
              {/* 44 px on a touch screen, Delete inside and Edit at the corner where a thumb lands (QC panel 6, p8-03). */}
              <button
                type="button"
                onClick={() => onDelete(entry)}
                disabled={deletingEntryIndex === allEntries.indexOf(entry)}
                title={localizeUi("ui.game.gamejournal.deleteEntry")}
                aria-label={localizeUi("ui.game.gamejournal.deleteEntry")}
                className="flex h-6 w-6 touch:h-11 touch:w-11 items-center justify-center rounded-md text-[var(--destructive)]/70 transition-colors hover:bg-[var(--destructive)]/10 hover:text-[var(--destructive)] disabled:opacity-40"
              >
                {deletingEntryIndex === allEntries.indexOf(entry) ? <Spinner size="sm" /> : <Trash2 size={12} />}
              </button>
              <button
                type="button"
                onClick={() => onEdit(entry)}
                title={localizeUi("ui.game.gamejournal.editEntry")}
                aria-label={localizeUi("ui.game.gamejournal.editEntry")}
                className="flex h-6 w-6 touch:h-11 touch:w-11 items-center justify-center rounded-md text-white/45 transition-colors hover:bg-white/10 hover:text-white"
              >
                <PenLine size={12} />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// Thresholds must match getReputationTier in packages/server/src/services/game/reputation.service.ts
function reputationLabel(rep: number): { text: string; color: string } {
  if (rep >= 80) return { text: translate("ui.game.gamejournal.reputationDevoted"), color: "text-emerald-300" };
  if (rep >= 50) return { text: translate("ui.game.gamejournal.reputationAllied"), color: "text-emerald-400" };
  if (rep >= 20) return { text: translate("ui.game.gamejournal.reputationFriendly"), color: "text-green-400" };
  if (rep >= -20) return { text: translate("ui.game.gamejournal.reputationNeutral"), color: "text-gray-400" };
  if (rep >= -50) return { text: translate("ui.game.gamejournal.reputationUnfriendly"), color: "text-amber-400" };
  if (rep >= -80) return { text: translate("ui.game.gamejournal.reputationHostile"), color: "text-orange-400" };
  return { text: translate("ui.game.gamejournal.reputationEnemy"), color: "text-red-400" };
}

// How the party and the player get on (game-bonds.ts), above the people met.
const BOND_BAND_STYLE: Record<GameBondPair["band"], string> = {
  devoted: "text-emerald-300",
  close: "text-emerald-400",
  friendly: "text-green-400",
  new: "text-gray-400",
  wary: "text-amber-400",
  odds: "text-orange-400",
  feuding: "text-red-400",
};

function BondsView({ bonds }: { bonds: GameBondPair[] }) {
  const { t: localizeUi } = useUiTranslation();
  return (
    <div className="mb-3 flex flex-col gap-1.5">
      <div className="text-[0.65rem] font-semibold uppercase tracking-wide text-white/50">
        {localizeUi("ui.game.gamejournal.bondsTitle")}
      </div>
      {bonds.map((bond) => (
        <div key={`${bond.a}|${bond.b}`} className="rounded-lg border border-white/5 bg-white/3 px-3 py-1.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-white/85">
              {bond.a} &amp; {bond.b}
              {bond.word ? <span className="text-white/50"> · {bond.word}</span> : null}
            </span>
            <span className={cn("shrink-0 text-[0.65rem]", BOND_BAND_STYLE[bond.band])}>
              {localizeUi(`ui.game.gamejournal.bond.${bond.band}`)} ({bond.value > 0 ? "+" : ""}
              {formatNumber(bond.value)})
            </span>
          </div>
          {bond.why ? <div className="mt-0.5 text-[0.65rem] text-white/45">{bond.why}</div> : null}
        </div>
      ))}
    </div>
  );
}

// What each person remembers (game-memories.ts), newest first. The player can correct a memory or delete it.
function MemoriesView({
  chatId,
  people,
  onChange,
}: {
  chatId: string;
  people: GameMemoryPerson[];
  onChange: Dispatch<SetStateAction<GameMemoryPerson[]>>;
}) {
  const { t: localizeUi } = useUiTranslation();
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  // Each memory's save is its own: one pending save never frees or closes another memory's editor.
  const [savingIds, setSavingIds] = useState<ReadonlySet<string>>(() => new Set());
  const save = (id: string, text: string | null) => {
    setSavingIds((current) => new Set(current).add(id));
    api
      .put(`/game/${chatId}/memories`, { id, text })
      .then(() => {
        onChange((current) =>
          current
            .map((person) => ({
              ...person,
              memories: person.memories.flatMap((memory) =>
                memory.id !== id ? [memory] : text ? [{ ...memory, text }] : [],
              ),
            }))
            .filter((person) => person.memories.length > 0),
        );
        // only the memory just saved leaves its editor; one being edited meanwhile keeps its words
        setEditing((current) => (current?.id === id ? null : current));
      })
      .catch((error) => toastError(error, translate("ui.game.gamejournal.memorySaveFailed")))
      .finally(() =>
        setSavingIds((current) => {
          const next = new Set(current);
          next.delete(id);
          return next;
        }),
      );
  };
  const remove = async (id: string) => {
    const confirmed = await showConfirmDialog({
      title: localizeUi("ui.game.gamejournal.deleteMemory"),
      message: localizeUi("ui.game.gamejournal.deleteMemoryConfirmation"),
      confirmLabel: localizeUi("ui.game.gamejournal.deleteMemory"),
      tone: "destructive",
      chatStyle: true,
    });
    if (confirmed) save(id, null);
  };
  return (
    <div className="mb-3 flex flex-col gap-1.5">
      <div className="text-[0.65rem] font-semibold uppercase tracking-wide text-white/50">
        {localizeUi("ui.game.gamejournal.memoriesTitle")}
      </div>
      {people.map((person) => (
        <div key={person.name} className="rounded-lg border border-white/5 bg-white/3 px-3 py-1.5 text-xs">
          <div className="text-white/85">{person.name}</div>
          <ul className="mt-1 flex flex-col gap-1">
            {person.memories.map((memory) => (
              <li key={memory.id} className="group flex items-start gap-1.5 text-[0.65rem] text-white/60">
                {editing?.id === memory.id ? (
                  <form
                    className="flex min-w-0 flex-1 items-center gap-1"
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (editing.text.trim()) save(memory.id, editing.text.trim());
                    }}
                  >
                    <Input
                      compact
                      value={editing.text}
                      maxLength={240}
                      autoFocus
                      readOnly={savingIds.has(memory.id)}
                      aria-label={localizeUi("ui.game.gamejournal.editMemory")}
                      onChange={(event) => setEditing({ id: memory.id, text: event.target.value })}
                      className="min-w-0 flex-1"
                    />
                    <button
                      type="submit"
                      disabled={savingIds.has(memory.id) || !editing.text.trim()}
                      className="rounded px-1.5 py-0.5 pointer-coarse:min-h-9 pointer-coarse:px-2.5 text-white/80 hover:bg-white/10 disabled:opacity-40"
                    >
                      {localizeUi("ui.game.gamejournal.saveEntry")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditing(null)}
                      className="rounded px-1.5 py-0.5 pointer-coarse:min-h-9 pointer-coarse:px-2.5 text-white/50 hover:bg-white/10"
                    >
                      {localizeUi("ui.game.gamejournal.cancelEntryEdit")}
                    </button>
                  </form>
                ) : (
                  <>
                    <span className="min-w-0 flex-1">
                      {memory.day !== undefined ? (
                        <span className="text-white/40">
                          {localizeUi("ui.game.gamejournal.memoryDay", { day: formatNumber(memory.day) })}{" "}
                        </span>
                      ) : null}
                      {memory.text}
                    </span>
                    <span className="flex shrink-0 items-center gap-0.5 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
                      <button
                        type="button"
                        onClick={() => setEditing({ id: memory.id, text: memory.text })}
                        title={localizeUi("ui.game.gamejournal.editMemory")}
                        aria-label={localizeUi("ui.game.gamejournal.editMemory")}
                        className="flex h-5 w-5 pointer-coarse:h-9 pointer-coarse:w-9 items-center justify-center rounded-md text-white/45 hover:bg-white/10 hover:text-white"
                      >
                        <PenLine size={11} className="pointer-coarse:size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void remove(memory.id)}
                        disabled={savingIds.has(memory.id)}
                        title={localizeUi("ui.game.gamejournal.deleteMemory")}
                        aria-label={localizeUi("ui.game.gamejournal.deleteMemory")}
                        className="flex h-5 w-5 pointer-coarse:h-9 pointer-coarse:w-9 items-center justify-center rounded-md text-[var(--destructive)]/70 hover:bg-[var(--destructive)]/10 hover:text-[var(--destructive)] disabled:opacity-40"
                      >
                        {savingIds.has(memory.id) ? (
                          <Spinner size="sm" />
                        ) : (
                          <Trash2 size={11} className="pointer-coarse:size-3.5" />
                        )}
                      </button>
                    </span>
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function NpcsView({
  npcLog,
  npcs,
  onNpcPortraitClick,
  onNpcPortraitGenerate,
  npcPortraitGenerationEnabled,
  generatingNpcPortraitNames,
  onSaveLook,
  editingLook,
  onEditingLookChange: setEditingLook,
  savingLook,
  onNpcRemove,
  removingNpcName,
  onNpcVoiceChange,
}: {
  npcLog: Array<{ npcName: string; interactions: string[] }>;
  npcs?: GameNpc[];
  onNpcPortraitClick?: (npcName: string) => void;
  onNpcPortraitGenerate?: (npcName: string) => void;
  npcPortraitGenerationEnabled?: boolean;
  generatingNpcPortraitNames?: Set<string>;
  /** Saves `editingLook`; without it the NPCs have no look to edit. */
  onSaveLook?: () => Promise<void>;
  editingLook: NpcLookDraft | null;
  onEditingLookChange: Dispatch<SetStateAction<NpcLookDraft | null>>;
  savingLook: boolean;
  onNpcRemove?: (npcName: string) => void;
  removingNpcName?: string | null;
  onNpcVoiceChange?: (npcName: string, voice: GameNpcVoice | null) => Promise<void> | void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const trackedNpcs = npcs ?? [];
  const hasContent = trackedNpcs.length > 0;
  const [mobilePortraitActionsNpc, setMobilePortraitActionsNpc] = useState<string | null>(null);

  const handleNpcPortraitAvatarClick = useCallback(
    (npcName: string) => {
      if (isPhoneWindowLayout() && onNpcPortraitGenerate && npcPortraitGenerationEnabled === true) {
        const normalizedName = normalizeNpcName(npcName);
        setMobilePortraitActionsNpc((current) => (current === normalizedName ? null : normalizedName));
        return;
      }

      onNpcPortraitClick?.(npcName);
    },
    [npcPortraitGenerationEnabled, onNpcPortraitClick, onNpcPortraitGenerate],
  );

  if (!hasContent) {
    return (
      <div className="text-center text-xs text-white/40">{localizeUi("ui.game.npcsview.noNpcsEncounteredYet")}</div>
    );
  }

  const npcMap = new Map<string, { npc: GameNpc; interactions: string[]; displayName: string; originalName: string }>();
  for (const n of trackedNpcs) {
    const displayName = cleanNpcDisplayName(n.name);
    const key = normalizeNpcName(displayName);
    if (!key) continue;
    npcMap.set(key, { npc: n, interactions: [], displayName, originalName: n.name });
  }
  for (const entry of npcLog) {
    const displayName = cleanNpcDisplayName(entry.npcName);
    const key = normalizeNpcName(displayName);
    if (!key) continue;
    const existing = npcMap.get(key);
    const interactions = dedupeNpcInteractions(entry.interactions);
    if (existing) {
      existing.interactions = dedupeNpcInteractions([...existing.interactions, ...interactions]);
    }
  }
  const entries = [...npcMap.values()].sort((left, right) => {
    const repDelta = Math.abs(right.npc.reputation) - Math.abs(left.npc.reputation);
    if (repDelta !== 0) return repDelta;
    return left.displayName.localeCompare(right.displayName);
  });

  return (
    <div className="flex flex-col gap-2">
      {entries.map((entry) => {
        const name = cleanNpcDisplayName(entry.npc.name);
        const rep = reputationLabel(entry.npc.reputation);
        const showReputation = entry.npc.reputation !== 0;
        const canUploadPortrait = !!onNpcPortraitClick;
        const canGeneratePortrait = !!onNpcPortraitGenerate && npcPortraitGenerationEnabled === true;
        const portraitGenerating = generatingNpcPortraitNames?.has(normalizeNpcName(entry.npc.name)) ?? false;
        const isRemoving = removingNpcName
          ? normalizeNpcName(cleanNpcDisplayName(removingNpcName)) === normalizeNpcName(name)
          : false;
        const lookDraft = editingLook?.key === normalizeNpcName(name) ? editingLook : null;
        const savedLook = entry.npc.imageAppearance?.trim() ?? "";
        return (
          <div key={normalizeNpcName(name)} className="rounded-lg border border-white/5 bg-white/3 px-3 py-2">
            <div className="flex items-center gap-2">
              {canUploadPortrait ? (
                <div className="group/journal-avatar relative shrink-0">
                  <button
                    type="button"
                    onClick={() => handleNpcPortraitAvatarClick(entry.npc.name)}
                    className="rounded-full transition-transform hover:scale-[1.05] focus:outline-none focus:ring-2 focus:ring-white/20"
                    title={localizeUi("ui.game.npcsview.uploadOrReplaceNpcPortrait")}
                  >
                    {entry.npc.avatarUrl ? (
                      <img
                        src={entry.npc.avatarUrl}
                        alt={name}
                        className="h-6 w-6 rounded-full object-cover ring-1 ring-white/10 transition-colors hover:ring-white/25"
                      />
                    ) : (
                      <div className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-[0.6rem] font-semibold text-white/60 ring-1 ring-white/10 transition-colors hover:ring-white/25">
                        {name[0]?.toUpperCase() ?? "?"}
                      </div>
                    )}
                  </button>
                  {canGeneratePortrait && (
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        onNpcPortraitGenerate?.(entry.npc.name);
                      }}
                      disabled={portraitGenerating}
                      className={cn(
                        "absolute -right-1 -top-1 inline-flex h-4 w-4 items-center justify-center rounded-full bg-black/75 text-white/75 opacity-0 ring-1 ring-white/15 transition-opacity disabled:cursor-wait md:group-hover/journal-avatar:opacity-100",
                        (portraitGenerating || mobilePortraitActionsNpc === normalizeNpcName(entry.npc.name)) &&
                          "max-md:opacity-100",
                      )}
                      title={localizeUi("ui.game.npcsview.generateNpcPortrait")}
                    >
                      {portraitGenerating ? <Spinner size="sm" /> : <Wand2 size="0.6rem" />}
                    </button>
                  )}
                </div>
              ) : entry.npc.avatarUrl ? (
                <img src={entry.npc.avatarUrl} alt={name} className="h-6 w-6 shrink-0 rounded-full object-cover" />
              ) : (
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-[0.6rem] font-semibold text-white/60">
                  {name[0]?.toUpperCase() ?? "?"}
                </div>
              )}
              <span className="flex-1 text-xs font-medium text-white/80">
                {entry.npc.emoji ? localizeUi("ui.game.npcsview.value1", { value1: entry.npc.emoji }) : ""}
                {name}
              </span>
              {showReputation && <span className={cn("text-[10px] font-medium", rep.color)}>{rep.text}</span>}
              {onSaveLook && (
                <button
                  type="button"
                  onClick={() =>
                    setEditingLook(
                      lookDraft ? null : { key: normalizeNpcName(name), name: entry.originalName, value: savedLook },
                    )
                  }
                  disabled={savingLook}
                  aria-expanded={!!lookDraft}
                  title={localizeUi("ui.game.npcsview.editImageAppearance")}
                  aria-label={localizeUi("ui.game.npcsview.editImageAppearance")}
                  className="flex h-6 w-6 items-center justify-center rounded-md text-white/45 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-40"
                >
                  <Palette size={12} />
                </button>
              )}
              {onNpcRemove && (
                <button
                  type="button"
                  onClick={() => onNpcRemove(entry.originalName)}
                  disabled={isRemoving}
                  title={localizeUi("ui.game.npcsview.removeThisNpcFromTheJournal")}
                  className="rounded p-1 text-white/35 transition-colors hover:bg-[var(--marinara-app-accent-static)]/15 hover:text-[var(--marinara-app-accent-static)] disabled:opacity-40"
                >
                  <Trash2 size={11} />
                </button>
              )}
            </div>
            {shouldShowNpcDescription(entry.npc) && (
              <div className="mt-1 text-[0.6rem] text-white/40">{entry.npc.description}</div>
            )}
            {savedLook && !lookDraft && (
              <div className="mt-1 text-[0.6rem] text-white/50">
                {localizeUi("ui.game.npcsview.imageAppearanceValue", { value: savedLook })}
              </div>
            )}
            {lookDraft && (
              <div className="mt-2 flex flex-col gap-1.5">
                <label className="flex flex-col gap-1 text-[0.625rem] text-white/50">
                  {localizeUi("ui.game.npcsview.imageAppearance")}
                  <Textarea
                    value={lookDraft.value}
                    onChange={(event) =>
                      setEditingLook((current) => (current ? { ...current, value: event.target.value } : current))
                    }
                    disabled={savingLook}
                    rows={3}
                    placeholder={localizeUi("ui.game.npcsview.imageAppearancePlaceholder")}
                    compact
                  />
                </label>
                <p className="text-[0.6rem] text-white/35">{localizeUi("ui.game.npcsview.imageAppearanceHint")}</p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingLook(null)}
                    disabled={savingLook}
                    className="rounded-lg px-3 py-2 text-xs font-medium text-white/55 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-50"
                  >
                    {localizeUi("ui.game.npcsview.cancelImageAppearance")}
                  </button>
                  <button
                    type="button"
                    onClick={() => void onSaveLook?.()}
                    disabled={savingLook}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3 py-2 text-xs font-semibold text-[var(--primary-foreground)] transition-opacity disabled:opacity-50"
                  >
                    {savingLook ? <Spinner size="sm" /> : <Check size={13} />}
                    {localizeUi("ui.game.npcsview.saveImageAppearance")}
                  </button>
                </div>
              </div>
            )}
            {entry.npc?.location && <div className="mt-0.5 text-[0.6rem] text-white/30">📍 {entry.npc.location}</div>}
            {onNpcVoiceChange && (
              <GameVoicePicker
                npc={entry.npc}
                name={name}
                onChange={(voice) => onNpcVoiceChange(entry.originalName, voice)}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

/** The world as the party knows it: read from the replies when the tab opens and after
 *  each turn, and only ever for the game and turn it was asked for. */
function WorldView({ chatId, turnKey }: { chatId: string; turnKey: string | null }) {
  const { t: localizeUi } = useUiTranslation();
  const world = useWorldJournal(chatId, turnKey);
  // The game's world as a share file: its kit, and its world with its hand edits.
  const downloadWorld = async () => {
    try {
      const file = await api.get<WorldFile>(`/game/${chatId}/world/file`);
      downloadJsonFile(file, `${file.name.replace(/[^\w.-]+/g, "_")}.world.json`);
    } catch {
      toast.error(localizeUi("ui.game.worldview.downloadFailed"));
    }
  };
  // Another game's or turn's world is never shown while this one's is read.
  const shown: WorldJournal | null | undefined = world.isError ? null : world.data;
  if (shown === undefined) {
    return (
      <div className="flex justify-center py-6 text-white/40">
        <Spinner size="sm" />
      </div>
    );
  }
  if (shown === null) {
    return <div className="text-center text-xs text-white/40">{localizeUi("ui.game.worldview.noWorld")}</div>;
  }
  const nothing = <div className="text-xs text-white/40">{localizeUi("ui.game.worldview.nothingYet")}</div>;
  const row = "rounded-lg border border-white/5 bg-white/3 px-3 py-2 text-xs text-white/70";
  const section = (title: string, body: ReactNode) => (
    <section className="flex flex-col gap-2">
      <h3 className="text-[0.625rem] font-semibold uppercase tracking-wide text-white/50">{title}</h3>
      {body}
    </section>
  );
  return (
    <div className="flex flex-col gap-4">
      {shown.clocks?.length
        ? section(
            localizeUi("ui.game.worldview.clocks"),
            shown.clocks.map((clock) => (
              <div key={clock.flag} className={cn(row, "flex items-center gap-3")}>
                <StoryClockDial clock={clock} size={32} decorative />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-white/85">{clock.title}</span>
                    <span className="shrink-0 text-white/45">
                      {localizeUi("ui.game.worldview.clockFilled", { filled: clock.filled, segments: clock.segments })}
                    </span>
                  </div>
                  <div className="text-white/60">{clock.text}</div>
                </div>
              </div>
            )),
          )
        : null}
      {shown.story?.length
        ? section(
            localizeUi("ui.game.worldview.story"),
            shown.story.map((each) => (
              <div key={each.flag} className={cn(row, each.done && "text-white/45")}>
                <div className="flex items-center justify-between gap-2">
                  <span className={cn("font-medium text-white/85", each.done && "line-through text-white/45")}>
                    {each.title}
                  </span>
                  <span className="shrink-0 text-white/45">
                    {each.done
                      ? localizeUi("ui.game.worldview.storyDone")
                      : each.progress
                        ? localizeUi("ui.game.worldview.storyProgress", each.progress)
                        : null}
                  </span>
                </div>
                <div>{each.text}</div>
              </div>
            )),
          )
        : null}
      {section(
        localizeUi("ui.game.worldview.where"),
        <div className={row}>
          {shown.where.join(" › ")}
          <div className="mt-1 text-white/45">{localizeUi(`ui.game.worldview.renown.${shown.renown}`)}</div>
        </div>,
      )}
      {section(
        localizeUi("ui.game.worldview.standing"),
        shown.standing.length
          ? shown.standing.map((each) => (
              <div key={each.group} className={cn(row, "flex items-center justify-between gap-2")}>
                <span>{each.group}</span>
                <span className="text-white/45">{localizeUi(`ui.game.worldview.standingBands.${each.band}`)}</span>
              </div>
            ))
          : nothing,
      )}
      {section(
        localizeUi("ui.game.worldview.news"),
        shown.news.length
          ? shown.news.map((each, index) => (
              <div key={index} className={row}>
                <div className="flex gap-2 text-white/45">
                  <span>
                    {each.ago <= 0
                      ? localizeUi("ui.game.worldview.newsToday")
                      : each.day === "day"
                        ? localizeUi("ui.game.worldview.newsDaysAgo", { count: each.ago })
                        : localizeUi("ui.game.worldview.newsAgo", { count: each.ago, day: each.day, days: each.days })}
                  </span>
                  {each.rumour ? <span className="italic">{localizeUi("ui.game.worldview.rumour")}</span> : null}
                </div>
                <div>{each.text}</div>
              </div>
            ))
          : nothing,
      )}
      {section(
        localizeUi("ui.game.worldview.brewing"),
        shown.brewing.length
          ? shown.brewing.map((each, index) => (
              <div key={index} className={row}>
                {localizeUi("ui.game.worldview.brewingLine", {
                  a: each.groups[0],
                  b: each.groups[1],
                  count: each.weeks,
                })}
                {each.close ? (
                  <div className="text-white/45">{localizeUi("ui.game.worldview.brewingClose")}</div>
                ) : null}
              </div>
            ))
          : nothing,
      )}
      {section(
        localizeUi("ui.game.worldview.deeds"),
        shown.deeds.length
          ? shown.deeds.map((each, index) => (
              <div key={index} className={row}>
                <span className="text-white/45">{each.place}</span>
                <div>{each.text}</div>
              </div>
            ))
          : nothing,
      )}
      {section(
        localizeUi("ui.game.worldview.past"),
        shown.past.length
          ? shown.past.map((line, index) => (
              <div key={index} className={row}>
                {line}
              </div>
            ))
          : nothing,
      )}
      <button
        type="button"
        onClick={() => void downloadWorld()}
        className="inline-flex items-center gap-1.5 self-start rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-white/70 transition-colors hover:bg-white/10 hover:text-white"
      >
        <Download size={12} />
        {localizeUi("ui.game.worldview.download")}
      </button>
    </div>
  );
}

function LocationsView({ locations }: { locations: string[] }) {
  const { t: localizeUi } = useUiTranslation();
  if (locations.length === 0) {
    return (
      <div className="text-center text-xs text-white/40">
        {localizeUi("ui.game.locationsview.noLocationsDiscoveredYet")}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap gap-2">
      {locations.map((loc, i) => (
        <div key={i} className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5">
          <MapPin size={10} className="text-white/40" />
          <span className="text-xs text-white/70">{loc}</span>
        </div>
      ))}
    </div>
  );
}

function InventoryView({
  items,
}: {
  items: Array<{
    item: string;
    action: "acquired" | "used" | "lost" | "removed" | "sold";
    quantity: number;
    timestamp: string;
  }>;
}) {
  const { t: localizeUi } = useUiTranslation();
  const visibleItems = dedupeAdjacentInventoryEntries(items);

  if (visibleItems.length === 0) {
    return (
      <div className="text-center text-xs text-white/40">
        {localizeUi("ui.game.inventoryview.noItemsInInventoryLog")}
      </div>
    );
  }

  const actionColors: Record<string, string> = {
    acquired: "text-emerald-400",
    used: "text-amber-400",
    lost: "text-red-400",
    removed: "text-red-300",
    sold: "text-amber-300",
  };

  return (
    <div className="flex flex-col gap-1">
      {[...visibleItems].reverse().map((item, i) => (
        <div
          key={i}
          className="flex items-center justify-between rounded-lg border border-white/5 bg-white/3 px-3 py-1.5"
        >
          <span className="text-xs text-white/70">
            {item.quantity > 1 ? localizeUi("ui.game.inventoryview.value1X", { value1: item.quantity }) : ""}
            {item.item}
          </span>
          <span className={cn("text-[0.625rem] font-medium", actionColors[item.action])}>{item.action}</span>
        </div>
      ))}
    </div>
  );
}

function LibraryView({
  entries,
  onEdit,
  onDelete,
  deletingEntryIndex,
  allEntries,
}: {
  entries: JournalEntry[];
  onEdit: (entry: JournalEntry) => void;
  onDelete: (entry: JournalEntry) => void;
  deletingEntryIndex: number | null;
  allEntries: JournalEntry[];
}) {
  const { t: localizeUi } = useUiTranslation();
  if (entries.length === 0) {
    return (
      <div className="text-center text-xs text-white/40">
        {localizeUi("ui.game.libraryview.noBooksOrNotesFoundYet")}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {[...entries].reverse().map((entry, i) => {
        const isBook = entry.readableType === "book" || entry.title.toLowerCase() === "book";
        const text = entry.content;
        return (
          <div key={i} className="group relative rounded-lg border border-white/5 bg-white/3 px-3 py-2">
            <div className="flex items-center gap-1.5">
              <BookOpen size={11} className={isBook ? "text-amber-400/70" : "text-blue-400/70"} />
              <span
                className={cn(
                  "text-[0.625rem] font-semibold uppercase tracking-wide",
                  isBook ? "text-amber-400/70" : "text-blue-400/70",
                )}
              >
                {isBook ? localizeUi("ui.game.libraryview.book") : localizeUi("ui.game.libraryview.note")}
              </span>
              <span className="ml-auto pr-14 text-[0.5625rem] text-white/30 touch:pr-24">{entry.timestamp}</span>
            </div>
            <JournalMarkdown text={text} className="mt-1.5 text-xs leading-relaxed text-white/70" />
            <div className="absolute right-2 top-2 flex items-center gap-0.5 touch:right-1 touch:top-1 touch:gap-1 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
              {/* 44 px on a touch screen, Delete inside and Edit at the corner where a thumb lands (QC panel 6, p8-03). */}
              <button
                type="button"
                onClick={() => onDelete(entry)}
                disabled={deletingEntryIndex === allEntries.indexOf(entry)}
                title={localizeUi("ui.game.gamejournal.deleteEntry")}
                aria-label={localizeUi("ui.game.gamejournal.deleteEntry")}
                className="flex h-6 w-6 touch:h-11 touch:w-11 items-center justify-center rounded-md text-[var(--destructive)]/70 transition-colors hover:bg-[var(--destructive)]/10 hover:text-[var(--destructive)] disabled:opacity-40"
              >
                {deletingEntryIndex === allEntries.indexOf(entry) ? <Spinner size="sm" /> : <Trash2 size={12} />}
              </button>
              <button
                type="button"
                onClick={() => onEdit(entry)}
                title={localizeUi("ui.game.gamejournal.editEntry")}
                aria-label={localizeUi("ui.game.gamejournal.editEntry")}
                className="flex h-6 w-6 touch:h-11 touch:w-11 items-center justify-center rounded-md text-white/45 transition-colors hover:bg-white/10 hover:text-white"
              >
                <PenLine size={12} />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function NotesView({ notes, onChange, saved }: { notes: string; onChange: (text: string) => void; saved: boolean }) {
  const { t: localizeUi } = useUiTranslation();
  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center justify-between">
        <p className="text-[0.625rem] text-white/40">
          {localizeUi("ui.game.notesview.yourPersonalNotesVisibleToTheGameMasterAnd")}
        </p>
        <span
          className={cn("text-[0.5625rem] transition-opacity", saved ? "text-emerald-400/60" : "text-amber-400/60")}
        >
          {saved ? localizeUi("chat.settings.inlineEditor.saved") : localizeUi("ui.noodle.stageprofileform.saving")}
        </span>
      </div>
      <div className="grid min-h-0 flex-1 gap-2 md:grid-cols-2">
        <Textarea
          value={notes}
          onChange={(e) => onChange(e.target.value)}
          placeholder={localizeUi("ui.game.notesview.writeYourNotesHereTrackCluesPlansNpcNames")}
          compact
          className="min-h-44 resize-none md:min-h-0"
          spellCheck={false}
        />
        <div className="min-h-44 overflow-auto rounded-lg border border-white/10 bg-white/5 px-2.5 py-2 md:min-h-0">
          {notes.trim() ? (
            <JournalMarkdown text={notes} className="text-xs leading-relaxed text-white/75" />
          ) : (
            <div className="text-xs text-white/30">{localizeUi("ui.game.notesview.nothingWrittenYet")}</div>
          )}
        </div>
      </div>
    </div>
  );
}
