import { useMemo, useState } from "react";
import { toast } from "sonner";
import { BookOpen, Check, Plus, Search, Trash2, X } from "lucide-react";
import { toastError } from "../../lib/error-text";
import {
  includesTextForMatch,
  type Chat,
  type ChatMode,
  type Lorebook,
  type LorebookScope,
  type LorebookScopeMode,
  chatPlayerCardId,
  lorebookLinkedToCards,
} from "@marinara-engine/shared";
import { useChats } from "../../hooks/use-chats";
import {
  useCreateLorebook,
  useEmbedLorebook,
  useEmbeddedLorebookStatus,
  useLorebooks,
  useUpdateLorebook,
} from "../../hooks/use-lorebooks";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { KitMoreButton, useKitMenu, type KitAction } from "../overhaul/LibraryKit";
import { DEFAULT_LOREBOOK_SCOPE, normalizeLorebookScope } from "../../lib/lorebook-scope";
import { cn } from "../../lib/utils";
import { useUIStore } from "../../stores/ui.store";
import { Modal } from "../ui/Modal";
import { useTranslation as useUiTranslation } from "react-i18next";
import { Spinner } from "../ui/Spinner";
import { translate } from "../../localization/i18n";

type LorebookOwnerType = "character" | "persona";

interface LorebookAssignmentSectionProps {
  ownerType: LorebookOwnerType;
  ownerId: string | null;
  ownerName: string;
  /** The lorebook currently embedded in the character card (character owners only). */
  embeddedLorebookId?: string | null;
  /** True when the card's single character_book slot is already occupied (may be an unpointered baked book). */
  slotOccupied?: boolean;
  /** Called after a successful embed so the parent editor can patch its local state. */
  onEmbedded?: (result: { lorebookId: string; characterBook: unknown }) => void;
  /** Reports embed/refresh progress so the parent editor can block racing saves. */
  onEmbeddingChange?: (embedding: boolean) => void;
  /** The embedded book's less common actions, offered in its row's ⋯ menu (the character editor's Lorebook tab). */
  embeddedActions?: {
    onOverwriteLibrary: () => void;
    onRemoveFromCard: () => void;
    busy?: boolean;
  };
}

interface AssignmentDraft {
  lorebookId: string | null;
  mode: LorebookScopeMode;
  chatIds: string[];
  search: string;
}

const MODE_LABELS: Record<ChatMode, string> = {
  conversation: "ui.lorebooks.contextfilters.triggerConversation",
  roleplay: "ui.lorebooks.contextfilters.triggerRoleplay",
  game: "ui.lorebooks.contextfilters.triggerGame",
};

function uniqueIds(values: string[]) {
  return Array.from(new Set(values.filter((value) => value.trim().length > 0)));
}

// A card moved to the other library keeps its book links in the list they were made in (#10015).
function isLorebookAssignedToOwner(lorebook: Lorebook, ownerId: string | null) {
  if (!ownerId) return false;
  return lorebookLinkedToCards(lorebook, [ownerId]);
}

function getOwnerIds(lorebook: Lorebook, ownerType: LorebookOwnerType) {
  return ownerType === "character" ? uniqueIds(lorebook.characterIds ?? []) : uniqueIds(lorebook.personaIds ?? []);
}

function getOwnerLabel(ownerType: LorebookOwnerType, ownerName: string) {
  return (
    ownerName.trim() ||
    (ownerType === "character"
      ? translate("ui.cards.gallery.character.fallbackName")
      : translate("ui.cards.gallery.persona.fallbackName"))
  );
}

function getScopeLabel(scope: LorebookScope, chats: Chat[], ownerType: LorebookOwnerType, ownerName: string) {
  if (scope.mode === "disabled") return translate("commandCenter.values.disabled");
  if (scope.mode === "specific") {
    const count = scope.chatIds.filter((id) => chats.some((chat) => chat.id === id)).length;
    return translate("ui.lorebooks.lorebookassignmentsection.chatCount", { count });
  }
  return translate("ui.lorebooks.lorebookassignmentsection.allChatsWith", {
    name: getOwnerLabel(ownerType, ownerName),
  });
}

const CATEGORY_LABELS: Record<string, string> = {
  character: "Character",
  world: "World",
  npc: "NPC",
  spellbook: "Spellbook",
  uncategorized: "Uncategorized",
};

function categoryLabel(category: string | null | undefined) {
  if (!category) return CATEGORY_LABELS.uncategorized!;
  return CATEGORY_LABELS[category] ?? category.charAt(0).toUpperCase() + category.slice(1);
}

function matchesOwnerChat(chat: Chat, ownerId: string | null) {
  if (!ownerId) return false;
  // A book applies to its card as cast or as the player, by either link list (#10015).
  return chat.characterIds.includes(ownerId) || chatPlayerCardId(chat) === ownerId;
}

export function LorebookAssignmentSection({
  ownerType,
  ownerId,
  ownerName,
  embeddedLorebookId,
  slotOccupied,
  onEmbedded,
  onEmbeddingChange,
  embeddedActions,
}: LorebookAssignmentSectionProps) {
  const { t: localizeUi } = useUiTranslation();
  const openModal = useUIStore((state) => state.openModal);
  const openLorebookDetail = useUIStore((state) => state.openLorebookDetail);
  // Any lorebook can be linked (a world lorebook too, H4); only Character lorebooks can be embedded in a card.
  const { data: lorebooks = [], isLoading } = useLorebooks(undefined, { includeHidden: true });
  const { data: chats = [] } = useChats();
  const updateLorebook = useUpdateLorebook();
  const embedLorebook = useEmbedLorebook();
  const createLorebook = useCreateLorebook();
  const menu = useKitMenu({ keepOrder: true });
  // One state line for the embedded book: in step with its Lorebooks copy, or not (panel 4 #49).
  const embeddedStatus = useEmbeddedLorebookStatus(
    ownerType === "character" ? ownerId : null,
    ownerType === "character" && !!embeddedLorebookId,
  );
  const embeddedInStep = embeddedStatus.data?.inStep !== false;

  const handleEmbed = async (lorebook: Lorebook) => {
    if (!ownerId) return;
    onEmbeddingChange?.(true);
    try {
      const res = await embedLorebook.mutateAsync({ characterId: ownerId, lorebookId: lorebook.id });
      onEmbedded?.({ lorebookId: lorebook.id, characterBook: res.characterBook });
      toast.success(
        res.refreshed
          ? localizeUi("ui.lorebooks.lorebookassignmentsection.refreshedEmbeddedValue1", { value1: lorebook.name })
          : localizeUi("ui.lorebooks.lorebookassignmentsection.embeddedValue1IntoTheCard", { value1: lorebook.name }),
      );
    } catch (error) {
      toastError(error, localizeUi("ui.lorebooks.lorebookassignmentsection.failedToEmbedLorebook"));
    } finally {
      onEmbeddingChange?.(false);
    }
  };
  const [draft, setDraft] = useState<AssignmentDraft | null>(null);

  const eligibleChats = useMemo(
    () =>
      (chats as Chat[])
        .filter((chat) => matchesOwnerChat(chat, ownerId))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [chats, ownerId],
  );

  const assignedLorebooks = useMemo(
    () => (lorebooks as Lorebook[]).filter((lorebook) => isLorebookAssignedToOwner(lorebook, ownerId)),
    [lorebooks, ownerId],
  );

  const filteredLorebooks = useMemo(() => {
    const query = draft?.search ?? "";
    return (lorebooks as Lorebook[])
      .filter((lorebook) => {
        if (lorebook.hiddenFromLibrary && !isLorebookAssignedToOwner(lorebook, ownerId)) return false;
        // Chat-owned books (a game's own lore) belong to that chat, not to a card.
        if (lorebook.chatId && !isLorebookAssignedToOwner(lorebook, ownerId)) return false;
        if (!query) return true;
        return includesTextForMatch(`${lorebook.name} ${lorebook.description ?? ""}`, query);
      })
      .sort((a, b) => Number(b.category === "character") - Number(a.category === "character"));
  }, [draft?.search, lorebooks, ownerId, ownerType]);

  const selectedLorebook = draft?.lorebookId
    ? (lorebooks as Lorebook[]).find((lorebook) => lorebook.id === draft.lorebookId)
    : null;
  // A world (or other non-character) lorebook keeps its own scope: it may also be linked to chats, and
  // narrowing it here would switch it off there too.
  const keepsOwnScope = Boolean(selectedLorebook && selectedLorebook.category !== "character");

  const openAssignment = (lorebook?: Lorebook) => {
    const scope = lorebook ? normalizeLorebookScope(lorebook.scope) : DEFAULT_LOREBOOK_SCOPE;
    setDraft({
      lorebookId: lorebook?.id ?? null,
      mode: scope.mode,
      chatIds: scope.chatIds,
      search: "",
    });
  };

  const handleCreateLorebook = async () => {
    if (!ownerId) return;
    // A card with a free slot: New makes its Character lorebook in one step, linked and embedded in the card, instead
    // of New and then a separate Embed into card (QC panel 6, p3-12).
    if (ownerType === "character" && !embeddedLorebookId && !slotOccupied && onEmbedded) {
      try {
        const created = await createLorebook.mutateAsync({
          name: ownerName.trim()
            ? localizeUi("ui.lorebooks.lorebookassignmentsection.newCardLorebookName", { name: ownerName.trim() })
            : localizeUi("ui.characters.lorebooktab.characterLorebook"),
          description: "",
          category: "character",
          characterIds: [ownerId],
          scope: DEFAULT_LOREBOOK_SCOPE,
          entries: [],
        });
        await handleEmbed(created);
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : localizeUi("ui.lorebooks.lorebookassignmentsection.failedToEmbedLorebook"),
        );
      }
      return;
    }
    openModal("create-lorebook", {
      defaultCategory: "character",
      ...(ownerType === "character" ? { characterId: ownerId } : { personaId: ownerId }),
      defaultScope: DEFAULT_LOREBOOK_SCOPE,
    });
  };

  const saveAssignment = async () => {
    if (!draft || !selectedLorebook || !ownerId) return;
    const ownerIds = getOwnerIds(selectedLorebook, ownerType);
    const nextScope: LorebookScope = {
      mode: draft.mode,
      chatIds: draft.mode === "specific" ? uniqueIds(draft.chatIds) : [],
    };
    try {
      await updateLorebook.mutateAsync({
        id: selectedLorebook.id,
        ...(keepsOwnScope ? {} : { scope: nextScope }),
        ...(ownerType === "character"
          ? { characterIds: uniqueIds([...ownerIds, ownerId]) }
          : { personaIds: uniqueIds([...ownerIds, ownerId]) }),
      });
      toast.success(
        localizeUi("ui.lorebooks.lorebookassignmentsection.assignedValue1", { value1: selectedLorebook.name }),
      );
      setDraft(null);
    } catch (error) {
      toastError(error, localizeUi("ui.lorebooks.lorebookassignmentsection.failedToAssignLorebook"));
    }
  };

  const unassignLorebook = async (lorebook: Lorebook) => {
    if (!ownerId) return;
    // Cleared from both link lists: a moved card's link may sit in the other library's list.
    const without = (ids: string[] | undefined) => uniqueIds(ids ?? []).filter((id) => id !== ownerId);
    const isEmbedded = ownerType === "character" && lorebook.id === embeddedLorebookId;
    try {
      await updateLorebook.mutateAsync({
        id: lorebook.id,
        characterIds: without(lorebook.characterIds),
        personaIds: without(lorebook.personaIds),
      });
      toast.success(
        isEmbedded
          ? localizeUi("ui.lorebooks.lorebookassignmentsection.unlinkedValue1ItSStillEmbeddedInTheCard", {
              value1: lorebook.name,
            })
          : localizeUi("ui.lorebooks.lorebookassignmentsection.removedValue1", { value1: lorebook.name }),
      );
    } catch (error) {
      toastError(error, localizeUi("ui.lorebooks.lorebookassignmentsection.failedToRemoveLorebook"));
    }
  };

  // The embedded book's ⋯ menu: each action says first which way it copies (panel 4 #49).
  const embeddedMenuActions = (lorebook: Lorebook): KitAction[] => [
    ...(embeddedActions
      ? [
          {
            key: "overwrite",
            label: localizeUi("ui.characters.lorebooktab.reimportEmbeddedLorebook"),
            disabled: embeddedActions.busy,
            onSelect: () =>
              void showConfirmDialog({
                title: localizeUi("ui.lorebooks.lorebookassignmentsection.overwriteLibraryConfirmTitle"),
                message: localizeUi("ui.lorebooks.lorebookassignmentsection.overwriteLibraryConfirmMessage", {
                  name: lorebook.name,
                }),
                confirmLabel: localizeUi("ui.characters.lorebooktab.reimportEmbeddedLorebook"),
                tone: "destructive",
              }).then((ok) => ok && embeddedActions.onOverwriteLibrary()),
          } satisfies KitAction,
        ]
      : []),
    {
      key: "unlink",
      label: localizeUi("ui.lorebooks.lorebookassignmentsection.unlink"),
      disabled: updateLorebook.isPending,
      onSelect: () =>
        void showConfirmDialog({
          title: localizeUi("ui.lorebooks.lorebookassignmentsection.unlinkConfirmTitle"),
          message: localizeUi("ui.lorebooks.lorebookassignmentsection.unlinkConfirmMessage", {
            name: lorebook.name,
            owner: ownerLabel,
          }),
          confirmLabel: localizeUi("ui.lorebooks.lorebookassignmentsection.unlink"),
        }).then((ok) => {
          if (ok) void unassignLorebook(lorebook);
        }),
    },
    ...(embeddedActions
      ? [
          {
            key: "remove",
            label: localizeUi("ui.characters.lorebooktab.removeFromCard"),
            danger: true,
            disabled: embeddedActions.busy,
            // Asks first in the editor, saying the Lorebooks copy stays.
            onSelect: () => embeddedActions.onRemoveFromCard(),
          } satisfies KitAction,
        ]
      : []),
  ];

  const specificSelectionInvalid = !keepsOwnScope && draft?.mode === "specific" && draft.chatIds.length === 0;
  const ownerLabel = getOwnerLabel(ownerType, ownerName);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">{localizeUi("navigation.topbar.lorebooks")}</h3>
          <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
            {localizeUi(
              ownerType === "persona"
                ? "ui.lorebooks.lorebookassignmentsection.assignPersonaLorebooks"
                : "ui.lorebooks.lorebookassignmentsection.assignCharacterCategoryLorebooksAndDecideWhichChatsCan",
            )}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleCreateLorebook()}
            disabled={!ownerId || createLorebook.isPending || embedLorebook.isPending}
            className="mari-editor-action mari-row-control"
          >
            <Plus size="0.75rem" />
            {localizeUi("ui.lorebooks.lorebookassignmentsection.new")}
          </button>
          <button
            type="button"
            onClick={() => openAssignment()}
            disabled={!ownerId}
            className="mari-editor-action mari-editor-action--accent mari-row-control"
          >
            <BookOpen size="0.75rem" />
            {localizeUi("ui.lorebooks.lorebookassignmentsection.assignLorebook")}
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          <div className="shimmer h-12 rounded-xl" />
          <div className="shimmer h-12 rounded-xl" />
        </div>
      ) : assignedLorebooks.length > 0 ? (
        <div className="space-y-2">
          {assignedLorebooks.map((lorebook) => {
            const scope = normalizeLorebookScope(lorebook.scope);
            // The book embedded in the card is the card's Character lorebook, whatever category its Lorebooks copy
            // carries (an imported card's book can say World): it is never shown as a linked World book (QC panel 5,
            // p3-07).
            const embedded = ownerType === "character" && lorebook.id === embeddedLorebookId;
            const characterBook = lorebook.category === "character" || embedded;
            return (
              <div
                key={lorebook.id}
                className="flex flex-wrap items-center gap-x-2.5 gap-y-2 rounded-xl border border-[var(--border)] bg-[var(--secondary)] px-3 py-2.5"
                // The embedded lorebook's ⋯ menu opens on right-click too, like every list (tester, Dec 6).
                onContextMenu={
                  ownerType === "character" && lorebook.id === embeddedLorebookId
                    ? (event) => menu.openFromEvent(event, lorebook.name, embeddedMenuActions(lorebook))
                    : undefined
                }
              >
                <BookOpen size="0.875rem" className="shrink-0 text-amber-400" />
                <button
                  type="button"
                  onClick={() => openLorebookDetail(lorebook.id)}
                  className="min-w-[10rem] flex-1 basis-0 text-left"
                >
                  <span className="block truncate text-xs font-medium text-[var(--foreground)]">{lorebook.name}</span>
                  <span className="block truncate text-[0.625rem] text-[var(--muted-foreground)]">
                    {embedded
                      ? localizeUi("ui.lorebooks.lorebookassignmentsection.embeddedScope", {
                          scope: getScopeLabel(scope, eligibleChats, ownerType, ownerName),
                        })
                      : lorebook.category === "character"
                        ? getScopeLabel(scope, eligibleChats, ownerType, ownerName)
                        : localizeUi("ui.lorebooks.lorebookassignmentsection.worldLinkedScope", {
                            defaultValue: "{{category}} lorebook · used in chats with {{name}}",
                            category: categoryLabel(lorebook.category),
                            name: ownerLabel,
                          })}
                  </span>
                </button>
                <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
                  {characterBook ? (
                    <button
                      type="button"
                      onClick={() => openAssignment(lorebook)}
                      className="mari-editor-action mari-row-control"
                    >
                      {localizeUi("ui.lorebooks.lorebookassignmentsection.scope")}
                    </button>
                  ) : (
                    <span className="mari-row-control mari-row-control--badge bg-[var(--card)] text-[var(--muted-foreground)]">
                      {localizeUi("ui.lorebooks.lorebookassignmentsection.linked", { defaultValue: "Linked" })}
                    </span>
                  )}
                  {ownerType === "character" &&
                    characterBook &&
                    (embedded ? (
                      <>
                        {/* A state line, not a button-like chip (panel 4 #49). */}
                        <span className="text-[0.6875rem] text-[var(--muted-foreground)]">
                          {localizeUi(
                            embeddedInStep
                              ? "ui.lorebooks.lorebookassignmentsection.embeddedInStep"
                              : "ui.lorebooks.lorebookassignmentsection.embeddedDiffers",
                          )}
                        </span>
                        {embeddedInStep ? null : (
                          <button
                            type="button"
                            onClick={() => handleEmbed(lorebook)}
                            disabled={embedLorebook.isPending}
                            className="mari-editor-action mari-row-control"
                            title={localizeUi(
                              "ui.lorebooks.lorebookassignmentsection.rewriteTheCardSEmbeddedCopyFromThisLorebook",
                            )}
                          >
                            {localizeUi("ui.lorebooks.lorebookassignmentsection.updateCardFromLibrary")}
                          </button>
                        )}
                      </>
                    ) : embeddedLorebookId || slotOccupied ? (
                      <button
                        type="button"
                        disabled
                        className="mari-editor-action mari-row-control"
                        title={localizeUi(
                          "ui.lorebooks.lorebookassignmentsection.removeTheCurrentEmbeddedLorebookFirst",
                        )}
                      >
                        {localizeUi("ui.lorebooks.lorebookassignmentsection.embedIntoCard")}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleEmbed(lorebook)}
                        disabled={embedLorebook.isPending}
                        className="mari-editor-action mari-editor-action--accent mari-row-control"
                        title={localizeUi(
                          "ui.lorebooks.lorebookassignmentsection.writeThisLorebookIntoTheCharacterCardSoIt",
                        )}
                      >
                        {localizeUi("ui.lorebooks.lorebookassignmentsection.embedIntoCard")}
                      </button>
                    ))}
                  {ownerType === "character" && lorebook.id === embeddedLorebookId ? (
                    // Unlink, Overwrite library copy and Remove from card sit in the row's ⋯ menu (panel 4 #49).
                    <KitMoreButton
                      label={localizeUi("ui.lorebooks.lorebookassignmentsection.embeddedMore", { name: lorebook.name })}
                      onOpen={(event) =>
                        menu.openFromEvent(event, lorebook.name, embeddedMenuActions(lorebook), "button")
                      }
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => unassignLorebook(lorebook)}
                      disabled={updateLorebook.isPending}
                      className="mari-editor-action mari-editor-action--danger mari-row-control mari-row-control--icon"
                      title={localizeUi("ui.lorebooks.lorebookassignmentsection.removeLorebook")}
                    >
                      <Trash2 size="0.75rem" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}
      {menu.node}

      <Modal
        open={draft !== null}
        onClose={() => setDraft(null)}
        title={localizeUi("ui.lorebooks.lorebookassignmentsection.assignLorebook")}
        width="max-w-3xl"
      >
        {draft && (
          <div className="flex max-h-[75vh] flex-col gap-4 overflow-y-auto">
            <div className="relative">
              <Search
                size="0.875rem"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]"
              />
              <input
                value={draft.search}
                onChange={(event) =>
                  setDraft((current) => (current ? { ...current, search: event.target.value } : current))
                }
                placeholder={localizeUi("ui.lorebooks.lorebookassignmentsection.searchCharacterLorebooks")}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--secondary)] py-2 pl-9 pr-3 text-sm outline-none focus:border-[var(--primary)]/40 focus:ring-1 focus:ring-[var(--primary)]/20"
              />
            </div>

            <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_16rem]">
              <div className="min-h-48 space-y-1 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--secondary)] p-1.5">
                {filteredLorebooks.length === 0 ? (
                  <p className="px-3 py-6 text-center text-xs text-[var(--muted-foreground)]">
                    {localizeUi("ui.lorebooks.lorebookassignmentsection.noMatchingLorebooks")}
                  </p>
                ) : (
                  filteredLorebooks.map((lorebook) => {
                    const assigned = isLorebookAssignedToOwner(lorebook, ownerId);
                    const selected = draft.lorebookId === lorebook.id;
                    return (
                      <button
                        key={lorebook.id}
                        type="button"
                        onClick={() => {
                          const scope = normalizeLorebookScope(lorebook.scope);
                          setDraft((current) =>
                            current
                              ? {
                                  ...current,
                                  lorebookId: lorebook.id,
                                  mode: scope.mode,
                                  chatIds: scope.chatIds,
                                }
                              : current,
                          );
                        }}
                        className={cn(
                          "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left transition-colors",
                          selected ? "bg-[var(--primary)]/15 text-[var(--primary)]" : "hover:bg-[var(--accent)]",
                        )}
                      >
                        <BookOpen size="0.8125rem" className="shrink-0" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-medium">{lorebook.name}</span>
                          <span className="block truncate text-[0.625rem] text-[var(--muted-foreground)]">
                            {assigned
                              ? localizeUi("ui.lorebooks.lorebookassignmentsection.alreadyAssignedToValue1", {
                                  value1: ownerName || ownerType,
                                })
                              : [categoryLabel(lorebook.category), lorebook.description].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                        {selected && <Check size="0.75rem" className="shrink-0" />}
                      </button>
                    );
                  })
                )}
              </div>

              {keepsOwnScope ? (
                <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--secondary)] p-3">
                  <p className="text-xs font-semibold">
                    {localizeUi("ui.lorebooks.lorebookassignmentsection.linkOnly", { defaultValue: "Link only" })}
                  </p>
                  <p className="text-[0.625rem] text-[var(--muted-foreground)]">
                    {localizeUi("ui.lorebooks.lorebookassignmentsection.linkOnlyHelp", {
                      defaultValue:
                        "{{category}} lorebooks are linked, never embedded in the card. It joins every chat with {{name}} and keeps its own scope, so chats it is already in are not affected.",
                      category: categoryLabel(selectedLorebook?.category ?? "world"),
                      name: ownerLabel,
                    })}
                  </p>
                </div>
              ) : (
                <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--secondary)] p-3">
                  <div>
                    <p className="text-xs font-semibold">
                      {localizeUi("ui.lorebooks.lorebookassignmentsection.scope")}
                    </p>
                    <p className="mt-0.5 text-[0.625rem] text-[var(--muted-foreground)]">
                      {localizeUi(
                        "ui.lorebooks.lorebookassignmentsection.controlsWhereThisAssignmentIsActiveAllChatsMeans",
                      )}{" "}
                      {ownerLabel}
                      {localizeUi("ui.lorebooks.lorebookassignmentsection.notEveryChatInMarinara")}
                    </p>
                  </div>

                  {(["all", "disabled", "specific"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setDraft((current) => (current ? { ...current, mode } : current))}
                      className={cn(
                        "flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition-colors",
                        draft.mode === mode
                          ? "bg-[var(--primary)]/15 text-[var(--primary)] ring-1 ring-[var(--primary)]/25"
                          : "bg-[var(--card)] text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]",
                      )}
                    >
                      {mode === "all"
                        ? localizeUi("ui.lorebooks.lorebookassignmentsection.allChatsWithValue1", {
                            value1: ownerLabel,
                          })
                        : mode === "disabled"
                          ? localizeUi("ui.lorebooks.lorebookassignmentsection.disabledForAllChats")
                          : localizeUi("ui.lorebooks.lorebookassignmentsection.specificChats")}
                      {draft.mode === mode && <Check size="0.75rem" />}
                    </button>
                  ))}

                  {draft.mode === "specific" && (
                    <div className="max-h-56 space-y-1 overflow-y-auto rounded-lg bg-[var(--card)] p-1.5 ring-1 ring-[var(--border)]">
                      {eligibleChats.length === 0 ? (
                        <p className="px-2 py-3 text-[0.625rem] text-[var(--muted-foreground)]">
                          {localizeUi("ui.lorebooks.lorebookassignmentsection.noChatsInclude")} {ownerName || ownerType}{" "}
                          {localizeUi("ui.lorebooks.lorebookassignmentsection.yet")}
                        </p>
                      ) : (
                        eligibleChats.map((chat) => {
                          const selected = draft.chatIds.includes(chat.id);
                          return (
                            <button
                              key={chat.id}
                              type="button"
                              onClick={() =>
                                setDraft((current) => {
                                  if (!current) return current;
                                  return {
                                    ...current,
                                    chatIds: selected
                                      ? current.chatIds.filter((id) => id !== chat.id)
                                      : [...current.chatIds, chat.id],
                                  };
                                })
                              }
                              className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-[var(--accent)]"
                            >
                              <span
                                className={cn(
                                  "flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                                  selected
                                    ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                                    : "border-[var(--border)]",
                                )}
                              >
                                {selected && <Check size="0.625rem" />}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-xs">{chat.name}</span>
                                <span className="block text-[0.5625rem] text-[var(--muted-foreground)]">
                                  {MODE_LABELS[chat.mode] ? localizeUi(MODE_LABELS[chat.mode]) : chat.mode}
                                </span>
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-[var(--border)] pt-3">
              <button
                type="button"
                onClick={() => setDraft(null)}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)]"
              >
                <X size="0.75rem" />
                {localizeUi("chat.delete.dialog.cancel")}
              </button>
              <button
                type="button"
                onClick={saveAssignment}
                disabled={!selectedLorebook || specificSelectionInvalid || updateLorebook.isPending}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--primary)] px-4 py-2 text-xs font-medium text-[var(--primary-foreground)] transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {updateLorebook.isPending ? <Spinner size="sm" /> : <Check size="0.75rem" />}
                {localizeUi("ui.lorebooks.lorebookassignmentsection.assign")}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
