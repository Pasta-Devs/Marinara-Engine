import { Check, ChevronDown, ChevronRight, Folder, FolderOpen, RefreshCw, Search, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  getAdjacentScheduleBlocks,
  toConversationScheduleWallClockDate,
  normalizeAvatarCrop,
  normalizeScheduleLinks,
  orderScheduleGeneration,
  PROFESSOR_MARI_ID,
  type ConversationScheduleLink,
  type AvatarCrop,
  type ConversationPresenceStatus,
  type WeekSchedule,
} from "@marinara-engine/shared";
import { useCharacters, usePersonaCardRows, useUpdateCharacter } from "../../hooks/use-characters";
import { useCharacterGroups } from "../../hooks/use-characters";
import { useChatStore } from "../../stores/chat.store";
import { useChats } from "../../hooks/use-chats";
import { useUIStore } from "../../stores/ui.store";
import { api } from "../../lib/api-client";
import {
  getLinkedCharacterNames,
  getOutOfDateLinkPartners,
  readScheduleLinkRoster,
  rosterScheduleLinkCards,
  type ScheduleLinkRosterEntry,
} from "../../lib/character-schedule-links";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { folderTree } from "../../lib/folder-tree";
import { Modal } from "../ui/Modal";
import { useTranslation as useUiTranslation } from "react-i18next";
import { toast } from "sonner";
import { CharacterScheduleEditorModal } from "./CharacterScheduleEditorModal";
import { getAvatarCropStyle } from "../../lib/utils";
import { Spinner } from "../ui/Spinner";
import { Checkbox } from "../ui/Checkbox";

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

type GenerationState = "planning" | "queued" | "generating" | "generated" | "failed" | "skipped";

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

function statusDotClass(status: ConversationPresenceStatus) {
  return status === "offline"
    ? "bg-gray-400"
    : status === "dnd"
      ? "bg-red-500"
      : status === "idle"
        ? "bg-yellow-500"
        : "bg-green-500";
}

interface Props {
  open: boolean;
  onClose: () => void;
}

export function CharacterScheduleManagerModal({ open, onClose }: Props) {
  const { t: localizeUi } = useUiTranslation();
  const { data: rows, isLoading, refetch: refetchCharacters } = useCharacters(open);
  // Link owners filed as personas still count for links and drafting order.
  const { data: personaCardRows } = usePersonaCardRows(open);
  const { data: chats } = useChats();
  const { data: groups } = useCharacterGroups();
  const updateCharacter = useUpdateCharacter();
  const activeChatId = useChatStore((state) => state.activeChatId);
  const conversationTimeZone = useUIStore((state) => state.conversationTimeZone);
  const [query, setQuery] = useState("");
  const generationAbortRef = useRef<AbortController | null>(null);
  useEffect(() => () => generationAbortRef.current?.abort(), [open]);
  const handleClose = () => {
    generationAbortRef.current?.abort();
    onClose();
  };
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [working, setWorking] = useState<"generate" | "remove" | null>(null);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  const [editingCharacterId, setEditingCharacterId] = useState<string | null>(null);
  const [generationStates, setGenerationStates] = useState<Record<string, GenerationState>>({});

  useEffect(() => {
    if (!open) return;
    setSelected(new Set());
    setGenerationStates({});
  }, [open]);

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
  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return characters.filter((character) => !normalized || character.name.toLowerCase().includes(normalized));
  }, [characters, query]);
  const scheduled = filtered.filter((character) => character.schedule);
  const unscheduled = filtered.filter((character) => !character.schedule);
  const activeConversationChat = chats?.find((chat) => chat.id === activeChatId && chat.mode === "conversation");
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
    const ids = orderScheduleGeneration(Array.from(selected), rosterScheduleLinkCards(linkRoster));
    if (!ids.length || generationAbortRef.current) return;
    const controller = new AbortController();
    generationAbortRef.current = controller;
    setWorking("generate");
    setGenerationStates(Object.fromEntries(ids.map((id) => [id, "queued" as const])));
    let generatedCount = 0;
    let failedCount = 0;
    const draftedIds: string[] = [];
    try {
      // Linked groups settle their shared plans once, so every row drafts against the same ones.
      let sharedPlans: unknown[] | undefined;
      if (ids.length >= 2) {
        setGenerationStates(Object.fromEntries(ids.map((id) => [id, "planning" as const])));
        try {
          const planned = await api.post<{ sharedPlans?: unknown[] }>(
            "/conversation/schedule/group-plan",
            {
              ...(activeConversationChat ? { chatId: activeConversationChat.id } : {}),
              characterIds: ids,
              timeZone: conversationTimeZone,
            },
            { signal: controller.signal },
          );
          if (Array.isArray(planned.sharedPlans)) sharedPlans = planned.sharedPlans;
        } catch {
          // A failed group plan falls back to drafting each row without shared plans.
        }
        if (controller.signal.aborted) return;
        setGenerationStates(Object.fromEntries(ids.map((id) => [id, "queued" as const])));
      }
      for (const id of ids) {
        if (controller.signal.aborted) return;
        setGenerationStates((current) => ({ ...current, [id]: "generating" }));
        try {
          const response = await api.post<{ results?: Record<string, { status?: string }> }>(
            "/conversation/schedule/generate",
            {
              ...(activeConversationChat ? { chatId: activeConversationChat.id } : {}),
              characterIds: [id],
              forceRefresh: !!characters.find((character) => character.id === id)?.schedule,
              timeZone: conversationTimeZone,
              ...(sharedPlans ? { sharedPlans } : {}),
            },
            { signal: controller.signal },
          );
          if (controller.signal.aborted) return;
          const resultStatus = response.results?.[id]?.status ?? "error: missing result";
          if (resultStatus === "generated") draftedIds.push(id);
          if (resultStatus === "generated" || resultStatus === "fresh" || resultStatus === "shared") {
            setGenerationStates((current) => ({ ...current, [id]: "generated" }));
            generatedCount += 1;
          } else if (resultStatus === "renewal_disabled") {
            setGenerationStates((current) => ({ ...current, [id]: "skipped" }));
          } else {
            setGenerationStates((current) => ({ ...current, [id]: "failed" }));
            failedCount += 1;
          }
        } catch {
          if (controller.signal.aborted) return;
          setGenerationStates((current) => ({ ...current, [id]: "failed" }));
          failedCount += 1;
        }
      }
      // Each row was stamped against partners drafted before it; stamp the run against its final weeks.
      if (draftedIds.length >= 2) {
        await api
          .post("/conversation/schedule/restamp", { characterIds: draftedIds }, { signal: controller.signal })
          .catch(() => undefined);
        if (controller.signal.aborted) return;
      }
      toast[failedCount > 0 ? "error" : "success"](
        failedCount > 0
          ? localizeUi("ui.characters.schedulemanager.generationSummary", {
              generated: generatedCount,
              failed: failedCount,
            })
          : localizeUi("ui.characters.schedulemanager.schedulesGenerated"),
      );
    } finally {
      if (generatedCount > 0) await refetchCharacters();
      if (controller.signal.aborted) setGenerationStates({});
      generationAbortRef.current = null;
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
      toast.error(error instanceof Error ? error.message : localizeUi("ui.characters.schedulemanager.removalFailed"));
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
          <div className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-3 py-2">
            <Search className="h-4 w-4 text-[var(--muted-foreground)]" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={localizeUi("ui.characters.schedulemanager.search")}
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
                onClick={() => generationAbortRef.current?.abort()}
                className="mari-chrome-control px-2.5 py-1.5 text-xs max-sm:!min-h-11 max-sm:text-sm"
              >
                {localizeUi("ui.chat.summarypopover.stop")}
              </button>
            )}
            <button
              type="button"
              disabled={!selected.size || working !== null}
              onClick={() => void remove()}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--destructive)]/40 px-2.5 py-1.5 text-xs font-semibold text-[var(--destructive)] max-sm:min-h-11 max-sm:text-sm disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {localizeUi("ui.characters.schedulemanager.remove")}
            </button>
          </div>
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
          onSave={(characterId, schedule, links) =>
            updateCharacter.mutateAsync({
              id: characterId,
              data: {
                extensions: { conversationSchedule: schedule, ...(links ? { conversationScheduleLinks: links } : {}) },
              },
              skipVersionSnapshot: true,
            })
          }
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
  generationStates: Record<string, GenerationState>;
  conversationTimeZone?: string;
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
            className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-3 py-2"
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
              <p className="flex items-center gap-1.5 text-sm font-medium">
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
              <p className="truncate text-xs text-[var(--muted-foreground)] max-sm:text-[13px]">
                <span className="inline-flex items-center gap-1.5">
                  <span className={`h-2 w-2 rounded-full ${statusDotClass(currentStatus)}`} />
                  {generationState === "planning" ? (
                    <span className="inline-flex items-center gap-1.5">
                      <Spinner size="sm" />
                      {localizeUi("ui.characters.schedulemanager.planning")}
                    </span>
                  ) : generationState === "generating" ? (
                    <span className="inline-flex items-center gap-1.5">
                      <Spinner size="sm" />
                      {localizeUi("ui.characters.schedulemanager.generating")}
                    </span>
                  ) : generationState === "queued" ? (
                    localizeUi("ui.characters.schedulemanager.queued")
                  ) : generationState === "failed" ? (
                    <span className="text-[var(--destructive)]">
                      {localizeUi("ui.characters.schedulemanager.failed")}
                    </span>
                  ) : generationState === "skipped" ? (
                    localizeUi("ui.characters.schedulemanager.skipped")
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
