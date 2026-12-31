import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Folder,
  FolderOpen,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  getAdjacentScheduleBlocks,
  toConversationScheduleWallClockDate,
  normalizeAvatarCrop,
  normalizeScheduleLinks,
  PROFESSOR_MARI_ID,
  type ConversationScheduleLink,
  type AvatarCrop,
  type ConversationPresenceStatus,
  type WeekSchedule,
} from "@marinara-engine/shared";
import { useScheduleCards, useUpdateCharacter } from "../../hooks/use-characters";
import { useCharacterGroups } from "../../hooks/use-characters";
import { useChatStore } from "../../stores/chat.store";
import { useChat } from "../../hooks/use-chats";
import { useUIStore } from "../../stores/ui.store";
import { useOverhaulMobile, useOverhaulStore } from "../../stores/overhaul.store";
import { useScheduleModelDefault, useScheduleRun, type ScheduleRunState } from "../../hooks/use-schedule-run";
import {
  getLinkedCharacterNames,
  getOutOfDateLinkPartners,
  readScheduleLinkRoster,
  type ScheduleLinkRosterEntry,
} from "../../lib/character-schedule-links";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { folderTree } from "../../lib/folder-tree";
import { statusDotClass } from "../../lib/conversation-presence-status";
import { Modal } from "../ui/Modal";
import { useTranslation as useUiTranslation } from "react-i18next";
import { toast } from "sonner";
import { toastError } from "../../lib/error-text";
import { CharacterScheduleEditorModal } from "./CharacterScheduleEditorModal";
import { cn, getAvatarCropStyle } from "../../lib/utils";
import { Spinner } from "../ui/Spinner";
import { ScheduleRunStatus } from "./ScheduleRunStatus";
import { Checkbox } from "../ui/Checkbox";
import { ConnectionSelect } from "../connections/ConnectionSelect";
import { getChatCharacterIds } from "../../lib/chat-macros";

type ManagerCharacter = {
  id: string;
  name: string;
  avatarPath: string | null;
  avatarCrop: AvatarCrop | null;
  schedule?: WeekSchedule;
  links: ConversationScheduleLink[];
  conversationStatus: ConversationPresenceStatus;
  autoRenew: boolean;
};

function readCard(row: Record<string, unknown>): ManagerCharacter | null {
  const id = typeof row.id === "string" ? row.id : "";
  if (!id || id === PROFESSOR_MARI_ID) return null;
  let data: Record<string, unknown> = row;
  if (typeof row.data === "string") {
    try {
      const parsed: unknown = JSON.parse(row.data);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
      data = parsed as Record<string, unknown>;
    } catch {
      return null;
    }
  }
  const extensions =
    data.extensions && typeof data.extensions === "object" ? (data.extensions as Record<string, unknown>) : {};
  const schedule = extensions.conversationSchedule as WeekSchedule | undefined;
  return {
    id,
    links: normalizeScheduleLinks(extensions.conversationScheduleLinks, id),
    name: typeof data.name === "string" ? data.name : id,
    avatarPath: typeof row.avatarPath === "string" ? row.avatarPath : null,
    avatarCrop: normalizeAvatarCrop(extensions.avatarCrop),
    schedule,
    conversationStatus:
      extensions.conversationStatus === "idle" ||
      extensions.conversationStatus === "dnd" ||
      extensions.conversationStatus === "offline"
        ? extensions.conversationStatus
        : "online",
    autoRenew: extensions.conversationScheduleAutoRenew === true,
  };
}

function scheduleState(schedule: WeekSchedule | undefined, timeZone?: string, now = new Date()): "current" | "due" {
  if (!schedule) return "current";
  const wallClockNow = toConversationScheduleWallClockDate(now, timeZone);
  const day = wallClockNow.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  const currentMonday = new Date(
    wallClockNow.getFullYear(),
    wallClockNow.getMonth(),
    wallClockNow.getDate() + mondayOffset,
  );
  const currentMondayKey = [currentMonday.getFullYear(), currentMonday.getMonth() + 1, currentMonday.getDate()]
    .map((part) => String(part).padStart(2, "0"))
    .join("-");
  const scheduleMondayKey = typeof schedule.weekStart === "string" ? schedule.weekStart.slice(0, 10) : "";
  return /^\d{4}-\d{2}-\d{2}$/.test(scheduleMondayKey) && currentMondayKey > scheduleMondayKey ? "due" : "current";
}

interface Props {
  open: boolean;
  onClose: () => void;
  /** UI overhaul: a page in its own tab (list on the left, the editor beside it) instead of two dialogs. */
  page?: boolean;
}

/** UI overhaul: the Character schedules page shown in its tab. */
export function OverhaulSchedulesPage() {
  return <CharacterScheduleManagerModal open page onClose={() => undefined} />;
}

export function CharacterScheduleManagerModal({ open, onClose, page = false }: Props) {
  const { t: localizeUi } = useUiTranslation();
  const { data: rows, isLoading } = useScheduleCards(open);
  // Link owners filed as personas still count for links and drafting order.
  const { data: personaCardRows } = useScheduleCards(open, "persona");
  const { data: groups } = useCharacterGroups();
  const updateCharacter = useUpdateCharacter();
  const activeChatId = useChatStore((state) => state.activeChatId);
  const { data: activeChat } = useChat(activeChatId);
  const conversationTimeZone = useUIStore((state) => state.conversationTimeZone);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [working, setWorking] = useState<"generate" | "remove" | null>(null);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  const [editingCharacterId, setEditingCharacterId] = useState<string | null>(null);

  const characters = useMemo(
    () =>
      (rows ?? [])
        .map((row) => readCard(row as Record<string, unknown>))
        .filter((row): row is ManagerCharacter => !!row),
    [rows],
  );
  const linkRoster = useMemo(() => {
    const roster = readScheduleLinkRoster(rows);
    for (const [id, entry] of readScheduleLinkRoster(personaCardRows)) if (!roster.has(id)) roster.set(id, entry);
    return roster;
  }, [rows, personaCardRows]);
  const outOfDateIds = useMemo(
    () =>
      new Set(
        characters
          .filter((character) => getOutOfDateLinkPartners(linkRoster, character.id).length > 0)
          .map((character) => character.id),
      ),
    [characters, linkRoster],
  );
  const activeConversationChat = activeChat?.mode === "conversation" ? activeChat : undefined;
  const activeChatCharacterIdsRaw = activeConversationChat?.characterIds;
  // The open conversation's characters come first when linking.
  const activeChatCharacterIds = useMemo(
    () => getChatCharacterIds({ characterIds: activeChatCharacterIdsRaw }),
    [activeChatCharacterIdsRaw],
  );
  // A Model picked for the next run only: it is never saved, and empty it follows the Schedules job.
  const [overrideConnectionId, setOverrideConnectionId] = useState<string | null>(null);
  const scheduleDefault = useScheduleModelDefault(activeConversationChat?.connectionId);
  const scheduleRun = useScheduleRun({
    roster: linkRoster,
    chatId: activeConversationChat?.id,
    timeZone: conversationTimeZone,
    connectionId: overrideConnectionId,
  });
  const { stop: stopRun, reset: resetRun, states: generationStates } = scheduleRun;
  useEffect(() => stopRun, [open, stopRun]);
  useEffect(() => {
    if (!open) return;
    setSelected(new Set());
    setOverrideConnectionId(null);
    resetRun();
  }, [open, resetRun]);
  const handleClose = () => {
    stopRun();
    onClose();
  };
  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return characters.filter((character) => !normalized || character.name.toLowerCase().includes(normalized));
  }, [characters, query]);
  const scheduled = filtered.filter((character) => character.schedule);
  const unscheduled = filtered.filter((character) => !character.schedule);
  const parsedGroups = useMemo(
    () =>
      (groups ?? []).map((group) => {
        const row = group as { id: string; name: string; characterIds?: string; parentId?: string | null };
        let memberIds: string[] = [];
        try {
          const parsed = JSON.parse(row.characterIds ?? "[]");
          memberIds = Array.isArray(parsed)
            ? parsed.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
            : [];
        } catch {
          /* Ignore malformed legacy groups. */
        }
        return { id: row.id, name: row.name, parentId: row.parentId ?? null, memberIds };
      }),
    [groups],
  );
  // Folders nest (#10402): each folder lists its subfolders above its own characters, and counts theirs too.
  const groupTree = useMemo(() => folderTree(parsedGroups), [parsedGroups]);
  const subtreeMemberIds = useMemo(() => {
    const byId = new Map(parsedGroups.map((folder) => [folder.id, folder]));
    return new Map(
      parsedGroups.map((folder) => [
        folder.id,
        new Set([...groupTree.subtreeOf(folder.id)].flatMap((id) => byId.get(id)?.memberIds ?? [])),
      ]),
    );
  }, [parsedGroups, groupTree]);
  const editingCharacter = characters.find((character) => character.id === editingCharacterId);
  const overhaulMobile = useOverhaulMobile();
  // Opened for one character (its "Edit schedule" button): show that one.
  const requestedCharacterId = useOverhaulStore((state) => state.schedulesCharacterId);
  useEffect(() => {
    if (!page || !requestedCharacterId) return;
    setEditingCharacterId(requestedCharacterId);
    useOverhaulStore.getState().setSchedulesCharacterId(null);
  }, [page, requestedCharacterId]);
  // The desktop page always shows someone: the first character with a schedule, else the first one.
  // Phones show the list first and one character's editor after a tap, with a way back.
  // Never over a requested character: both effects run in the same commit, and this one used to replace the
  // character you came from with the first scheduled one (QC panel 2, D12).
  useEffect(() => {
    if (!page || overhaulMobile || editingCharacterId || requestedCharacterId || !characters.length) return;
    const fallbackId = (characters.find((character) => character.schedule) ?? characters[0])!.id;
    setEditingCharacterId((current) => current ?? fallbackId);
  }, [characters, editingCharacterId, overhaulMobile, page, requestedCharacterId]);

  const toggle = (id: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const generate = async () => {
    // One request per character, so leaders go first and their followers plan around the new schedule.
    const ids = Array.from(selected);
    if (!ids.length || scheduleRun.running) return;
    setWorking("generate");
    try {
      await scheduleRun.run(ids);
    } finally {
      setWorking(null);
    }
  };

  const remove = async () => {
    const targets = characters.filter((character) => selected.has(character.id) && character.schedule);
    if (!targets.length) return;
    const confirmed = await showConfirmDialog({
      title: localizeUi("ui.characters.schedulemanager.removeSchedules"),
      message: localizeUi("ui.characters.schedulemanager.removeSchedulesConfirm", { count: targets.length }),
      confirmLabel: localizeUi("ui.characters.schedulemanager.remove"),
      cancelLabel: localizeUi("ui.characters.schedulemanager.cancel"),
      tone: "destructive",
    });
    if (!confirmed) return;
    setWorking("remove");
    try {
      await Promise.all(
        targets.map((character) =>
          updateCharacter.mutateAsync({
            id: character.id,
            data: { extensions: { conversationSchedule: null, conversationScheduleAutoRenew: false } },
            skipVersionSnapshot: true,
          }),
        ),
      );
      setSelected(new Set());
      toast.success(localizeUi("ui.characters.schedulemanager.schedulesRemoved"));
    } catch (error) {
      toastError(error, localizeUi("ui.characters.schedulemanager.removalFailed"));
    } finally {
      setWorking(null);
    }
  };

  const setAutoRenew = (character: ManagerCharacter, value: boolean) => {
    updateCharacter.mutate({
      id: character.id,
      data: { extensions: { conversationScheduleAutoRenew: value } },
      skipVersionSnapshot: true,
    });
  };

  const toggleFolder = (folderId: string) => {
    setExpandedFolders((current) => {
      const next = new Set(current);
      if (next.has(folderId)) next.delete(folderId);
      else next.add(folderId);
      return next;
    });
  };

  const renderGroup = (title: string, groupCharacters: ManagerCharacter[]) => (
    <CharacterScheduleGroup
      title={title}
      characters={groupCharacters}
      selected={selected}
      onToggle={toggle}
      onAutoRenew={setAutoRenew}
      onEditSchedule={setEditingCharacterId}
      locked={working !== null}
      roster={linkRoster}
      localizeUi={localizeUi}
      generationStates={generationStates}
      conversationTimeZone={conversationTimeZone}
      activeId={page ? editingCharacterId : undefined}
    />
  );

  // A folder shows while it or a subfolder holds an unscheduled character; closed, it hides its subfolders too.
  const renderFolder = (folder: (typeof parsedGroups)[number]): ReactNode => {
    const inSubtree = subtreeMemberIds.get(folder.id);
    const subtreeCount = unscheduled.filter((character) => inSubtree?.has(character.id)).length;
    if (!subtreeCount) return null;
    const unscheduledMembers = unscheduled.filter((character) => folder.memberIds.includes(character.id));
    const isExpanded = expandedFolders.has(folder.id);
    return (
      <section key={folder.id} className="space-y-2">
        <button
          type="button"
          onClick={() => toggleFolder(folder.id)}
          className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)] max-sm:min-h-11 max-sm:text-[13px]"
        >
          {isExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
          {isExpanded ? <FolderOpen className="h-3.5 w-3.5" /> : <Folder className="h-3.5 w-3.5" />}
          {folder.name} <span className="font-normal">({subtreeCount})</span>
        </button>
        {isExpanded && (
          <div className="space-y-4 pl-2">
            {groupTree.childrenOf(folder.id).map(renderFolder)}
            {unscheduledMembers.length > 0 &&
              renderGroup(localizeUi("ui.characters.schedulemanager.unscheduled"), unscheduledMembers)}
          </div>
        )}
      </section>
    );
  };

  const saveSchedule = (characterId: string, schedule: WeekSchedule, links?: ConversationScheduleLink[]) =>
    updateCharacter.mutateAsync({
      id: characterId,
      data: {
        extensions: { conversationSchedule: schedule, ...(links ? { conversationScheduleLinks: links } : {}) },
      },
      skipVersionSnapshot: true,
    });

  if (page) {
    return (
      <div
        className="ov-sched"
        data-component="CharacterSchedulesPage"
        data-editing={overhaulMobile && editingCharacter ? "true" : undefined}
      >
        <aside className="ov-sched__list" aria-label={localizeUi("ui.characters.schedulemanager.title")}>
          <div className="ov-sched__lh">
            <h1>{localizeUi("ui.chat.characterschedulemanagermodal.characterSchedules")}</h1>
            <label className="ov-sched__search">
              <Search size={14} aria-hidden="true" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={localizeUi("ui.characters.schedulemanager.search")}
                aria-label={localizeUi("ui.characters.schedulemanager.search")}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label={localizeUi("ui.characters.schedulemanager.clearSearch")}
                >
                  <X size={13} />
                </button>
              )}
            </label>
          </div>
          <div className={selected.size ? "ov-sched__bulk is-on" : "ov-sched__bulk"}>
            {selected.size ? (
              <>
                <span>{localizeUi("ui.characters.schedulemanager.selected", { count: selected.size })}</span>
                <span className="flex-1" />
                <button type="button" disabled={working !== null} onClick={() => void generate()}>
                  {working === "generate" ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
                  {localizeUi("ui.characters.schedulemanager.generate")}
                </button>
                {working === "generate" && (
                  <button type="button" onClick={stopRun}>
                    {localizeUi("ui.chat.summarypopover.stop")}
                  </button>
                )}
                <button type="button" className="is-danger" disabled={working !== null} onClick={() => void remove()}>
                  <Trash2 size={13} />
                  {localizeUi("ui.characters.schedulemanager.remove")}
                </button>
                <button
                  type="button"
                  className="is-icon"
                  onClick={() => setSelected(new Set())}
                  aria-label={localizeUi("ui.characters.schedulemanager.clearSelection")}
                >
                  <X size={13} />
                </button>
              </>
            ) : (
              <>
                <span>{localizeUi("ui.characters.schedulemanager.description")}</span>
                <button
                  type="button"
                  className="is-link"
                  onClick={() => setSelected(new Set(filtered.map((character) => character.id)))}
                >
                  {localizeUi("ui.characters.schedulemanager.selectVisible")}
                </button>
              </>
            )}
          </div>
          {isLoading ? (
            <Loader2 className="mx-auto my-8 h-5 w-5 animate-spin" />
          ) : (
            <div className="ov-sched__groups">
              {renderGroup(localizeUi("ui.characters.schedulemanager.scheduled"), scheduled)}
              {renderGroup(localizeUi("ui.characters.schedulemanager.unscheduled"), unscheduled)}
              {!scheduled.length && !unscheduled.length && (
                <p className="ov-sched__empty">{localizeUi("ui.characters.schedulemanager.noCharacters")}</p>
              )}
            </div>
          )}
        </aside>
        <section className="ov-sched__main">
          {overhaulMobile && editingCharacter ? (
            <button type="button" className="ov-docs__back ov-sched__back" onClick={() => setEditingCharacterId(null)}>
              <ChevronLeft size={18} aria-hidden="true" />
              {localizeUi("ui.chat.characterschedulemanagermodal.characterSchedules")}
            </button>
          ) : null}
          {/* Whose schedule this is, before the calendar (phone panel p8-08). */}
          {overhaulMobile && editingCharacter ? (
            <h2 className="ov-sched__who" title={editingCharacter.name}>
              {editingCharacter.name}
            </h2>
          ) : null}
          {editingCharacter ? (
            <CharacterScheduleEditorModal
              key={editingCharacter.id}
              open
              embedded
              characterId={editingCharacter.id}
              characterName={editingCharacter.name}
              characterAvatarUrl={editingCharacter.avatarPath}
              characterAvatarCrop={editingCharacter.avatarCrop}
              schedule={editingCharacter.schedule}
              onClose={() => undefined}
              onSave={saveSchedule}
            />
          ) : (
            <p className="ov-sched__empty">{localizeUi("ui.characters.schedulemanager.noCharacters")}</p>
          )}
        </section>
      </div>
    );
  }

  return (
    <>
      <Modal
        open={open && !editingCharacterId}
        onClose={handleClose}
        title={localizeUi("ui.characters.schedulemanager.title")}
        width="max-w-2xl"
        mobileFullscreen
        closeDisabled={working !== null}
      >
        <div className="flex min-h-0 flex-col gap-3">
          <p className="text-xs leading-relaxed text-[var(--muted-foreground)] max-sm:text-sm">
            {localizeUi("ui.characters.schedulemanager.description")}
          </p>
          <div className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-3 py-2 focus-within:border-[var(--primary)]/40 focus-within:ring-1 focus-within:ring-[var(--primary)]/20">
            <Search className="h-4 w-4 text-[var(--muted-foreground)]" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={localizeUi("ui.characters.schedulemanager.search")}
              aria-label={localizeUi("ui.characters.schedulemanager.search")}
              className="min-w-0 flex-1 bg-transparent text-sm outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label={localizeUi("ui.characters.schedulemanager.clearSearch")}
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 border-b border-[var(--border)] pb-3">
            <button
              type="button"
              disabled={working !== null}
              onClick={() => setSelected(new Set(filtered.map((character) => character.id)))}
              className="text-xs font-medium text-[var(--primary)] max-sm:min-h-11 max-sm:text-sm disabled:opacity-50"
            >
              {localizeUi("ui.characters.schedulemanager.selectVisible")}
            </button>
            {outOfDateIds.size > 0 && (
              <button
                type="button"
                disabled={working !== null}
                onClick={() =>
                  setSelected(new Set(filtered.filter((c) => outOfDateIds.has(c.id)).map((character) => character.id)))
                }
                className="text-xs font-medium text-[var(--primary)] max-sm:min-h-11 max-sm:text-sm disabled:opacity-50"
              >
                {localizeUi("ui.characters.schedulemanager.selectOutOfDate")}
              </button>
            )}
            <button
              type="button"
              disabled={working !== null}
              onClick={() => setSelected(new Set())}
              className="text-xs text-[var(--muted-foreground)] max-sm:min-h-11 max-sm:text-sm disabled:opacity-50"
            >
              {localizeUi("ui.characters.schedulemanager.clearSelection")}
            </button>
            <span className="ml-auto text-xs text-[var(--muted-foreground)] max-sm:text-sm">
              {localizeUi("ui.characters.schedulemanager.selected", { count: selected.size })}
            </span>
            <button
              type="button"
              disabled={!selected.size || working !== null}
              onClick={() => void generate()}
              className="inline-flex items-center gap-1 rounded-md bg-[var(--primary)] px-2.5 py-1.5 text-xs font-semibold text-white max-sm:min-h-11 max-sm:text-sm disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {localizeUi("ui.characters.schedulemanager.generate")}
            </button>
            {working === "generate" && (
              <button
                type="button"
                onClick={stopRun}
                className="mari-chrome-control px-2.5 py-1.5 text-xs max-sm:!min-h-11 max-sm:text-sm"
              >
                {localizeUi("ui.chat.summarypopover.stop")}
              </button>
            )}
            <button
              type="button"
              disabled={!selected.size || working !== null}
              onClick={() => void remove()}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--marinara-app-accent-static)]/40 px-2.5 py-1.5 text-xs font-semibold text-[var(--marinara-app-accent-static)] max-sm:min-h-11 max-sm:text-sm disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {localizeUi("ui.characters.schedulemanager.remove")}
            </button>
          </div>
          <label className="block text-xs max-sm:text-[13px]">
            <span className="mb-1.5 block font-medium">
              {localizeUi("ui.chat.characterscheduleeditormodal.generationConnection")}
            </span>
            <ConnectionSelect
              job={localizeUi("connections.picker.job.schedule")}
              disabled={working !== null || scheduleRun.running}
              value={overrideConnectionId}
              onChange={setOverrideConnectionId}
              defaultLabel={scheduleDefault.label}
              defaultRowId={scheduleDefault.id || undefined}
              extraOptions={
                scheduleDefault.hasRandomPool
                  ? [{ value: "random", label: localizeUi("ui.chat.characterscheduleeditormodal.randomConnection") }]
                  : []
              }
              rowFilter={(row) => scheduleDefault.availableConnections.some((connection) => connection.id === row.id)}
            />
          </label>
          {isLoading ? (
            <div className="flex justify-center">
              <Spinner size="lg" className="my-8" />
            </div>
          ) : (
            <div className="max-h-[min(60vh,36rem)] space-y-4 overflow-y-auto pr-1">
              {renderGroup(localizeUi("ui.characters.schedulemanager.scheduled"), scheduled)}
              {groupTree.roots.map(renderFolder)}
              {renderGroup(
                localizeUi("ui.characters.schedulemanager.unscheduled"),
                unscheduled.filter(
                  (character) => !parsedGroups.some((folder) => folder.memberIds.includes(character.id)),
                ),
              )}
              {!scheduled.length && !unscheduled.length && (
                <p className="py-8 text-center text-sm text-[var(--muted-foreground)]">
                  {localizeUi("ui.characters.schedulemanager.noCharacters")}
                </p>
              )}
            </div>
          )}
        </div>
      </Modal>
      {editingCharacter && (
        <CharacterScheduleEditorModal
          open
          characterId={editingCharacter.id}
          characterName={editingCharacter.name}
          characterAvatarUrl={editingCharacter.avatarPath}
          characterAvatarCrop={editingCharacter.avatarCrop}
          schedule={editingCharacter.schedule}
          onClose={() => setEditingCharacterId(null)}
          onOpenCharacter={setEditingCharacterId}
          canOpenCharacter={(id) => characters.some((character) => character.id === id)}
          linkChatCharacterIds={activeChatCharacterIds}
          onSave={saveSchedule}
        />
      )}
    </>
  );
}

function CharacterScheduleGroup({
  title,
  characters,
  selected,
  onToggle,
  onAutoRenew,
  onEditSchedule,
  locked,
  roster,
  localizeUi,
  generationStates,
  conversationTimeZone,
  activeId,
}: {
  title: string;
  characters: ManagerCharacter[];
  selected: Set<string>;
  onToggle: (id: string) => void;
  onAutoRenew: (character: ManagerCharacter, value: boolean) => void;
  onEditSchedule: (id: string) => void;
  /** A run is in progress: selecting and editing wait for it. */
  locked: boolean;
  roster: ReadonlyMap<string, ScheduleLinkRosterEntry>;
  localizeUi: (key: string, options?: Record<string, unknown>) => string;
  generationStates: Record<string, ScheduleRunState>;
  conversationTimeZone?: string;
  /** The page: the character whose schedule is open. */
  activeId?: string | null;
}) {
  if (!characters.length) return null;
  return (
    <section className="space-y-2">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)] max-sm:text-[13px]">
        {title} <span className="font-normal">({characters.length})</span>
      </h2>
      {characters.map((character) => {
        const state = scheduleState(character.schedule, conversationTimeZone);
        const currentBlock = character.schedule
          ? getAdjacentScheduleBlocks(
              character.schedule,
              toConversationScheduleWallClockDate(new Date(), conversationTimeZone),
            ).current
          : null;
        const currentStatus = currentBlock?.status ?? character.conversationStatus;
        const generationState = generationStates[character.id];
        const linkedNames = getLinkedCharacterNames(roster, character.id);
        const outOfDateNames = getOutOfDateLinkPartners(roster, character.id).map((partner) => partner.name);
        return (
          <div
            key={character.id}
            className={cn(
              "flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-3 py-2",
              activeId !== undefined && "ov-sched__row",
              activeId === character.id && "is-on",
            )}
          >
            <button
              type="button"
              disabled={locked}
              onClick={() => onToggle(character.id)}
              aria-label={localizeUi("ui.characters.schedulemanager.selectCharacter", { name: character.name })}
              className="shrink-0 max-sm:flex max-sm:min-h-11 max-sm:min-w-11 max-sm:items-center max-sm:justify-center"
            >
              {selected.has(character.id) ? (
                <Check className="h-4 w-4 text-[var(--primary)]" />
              ) : (
                <span className="block h-4 w-4 rounded border border-[var(--muted-foreground)]/50" />
              )}
            </button>
            {character.avatarPath ? (
              <span className="relative block h-8 w-8 shrink-0 overflow-hidden rounded-full">
                <img
                  src={character.avatarPath}
                  alt=""
                  className="h-full w-full object-cover"
                  style={getAvatarCropStyle(character.avatarCrop)}
                />
              </span>
            ) : (
              <div className="mari-avatar-placeholder mari-avatar-placeholder--character flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold">
                {character.name.trim().charAt(0).toUpperCase() || "?"}
              </div>
            )}
            <button
              type="button"
              disabled={locked}
              onClick={() => onEditSchedule(character.id)}
              className="min-w-0 flex-1 text-left"
              aria-label={localizeUi("ui.characters.schedulemanager.editCharacter", { name: character.name })}
            >
              <p className="flex min-w-0 items-center gap-1.5 text-sm font-medium">
                <span className="truncate">{character.name}</span>
                {outOfDateNames.length > 0 && (
                  <span
                    title={localizeUi("schedule.links.outOfDateTitle", { names: outOfDateNames.join(", ") })}
                    className="shrink-0 rounded-full bg-[var(--background)] px-2 py-0.5 text-[0.625rem] font-normal text-[var(--muted-foreground)] ring-1 ring-[var(--border)] max-sm:text-[13px]"
                  >
                    {localizeUi("schedule.links.outOfDate")}
                  </span>
                )}
              </p>
              {linkedNames.length > 0 && (
                <p className="truncate text-xs text-[var(--muted-foreground)] max-sm:text-[13px]">
                  {localizeUi("schedule.links.cardSummary", { names: linkedNames.join(", ") })}
                </p>
              )}
              {/* The dot stays put and the words end in an ellipsis before Renew weekly (desktop panel p8-13). */}
              <p className="flex min-w-0 items-center gap-1.5 text-xs text-[var(--muted-foreground)] max-sm:text-[13px]">
                <span className={`h-2 w-2 shrink-0 rounded-full ${statusDotClass(currentStatus)}`} />
                <span className="min-w-0 truncate">
                  {generationState && generationState !== "generated" ? (
                    <ScheduleRunStatus state={generationState} />
                  ) : character.schedule ? (
                    currentBlock?.activity ||
                    (state === "due"
                      ? localizeUi("ui.characters.schedulemanager.needsRenewal")
                      : localizeUi("ui.characters.schedulemanager.noCurrentBlock"))
                  ) : (
                    localizeUi("ui.characters.schedulemanager.noSchedule")
                  )}
                </span>
              </p>
            </button>
            {character.schedule && (
              <label className="flex shrink-0 items-center gap-1 text-[0.65rem] max-sm:text-[13px] max-sm:min-h-11 max-sm:text-[13px] text-[var(--muted-foreground)]">
                <Checkbox
                  checked={character.autoRenew}
                  onChange={(event) => onAutoRenew(character, event.target.checked)}
                />
                {localizeUi("ui.characters.schedulemanager.autoRenew")}
              </label>
            )}
            {onEditSchedule && (
              <button
                type="button"
                disabled={locked}
                onClick={() => onEditSchedule(character.id)}
                className="text-xs font-medium text-[var(--primary)] max-sm:min-h-11 max-sm:text-sm disabled:opacity-50"
              >
                {localizeUi("ui.characters.schedulemanager.edit")}
              </button>
            )}
          </div>
        );
      })}
    </section>
  );
}
