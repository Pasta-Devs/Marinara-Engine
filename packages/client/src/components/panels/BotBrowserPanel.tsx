import { PanelVirtualList } from "./PanelVirtualList";
import { useState, useMemo, useCallback } from "react";
import { toast } from "sonner";
import { toastError } from "../../lib/error-text";
import { api } from "../../lib/api-client";
import { useAllCharacterCatalog, useDeleteCharacter } from "../../hooks/use-characters";
import { useStartChatFromCharacter } from "../../hooks/use-start-chat-from-character";
import { useUIStore, type ResourcePanelSort } from "../../stores/ui.store";
import { User, Bot, Trash2, ArrowUpDown } from "lucide-react";
import { getAvatarCropStyle } from "../../lib/utils";
import { sortBasicPanelItems } from "../../lib/panel-sort";
import { librarySortOptions } from "../../lib/library-sort-options";
import { SearchInput } from "../ui/SearchInput";
import { Select } from "../ui/Select";
import { ContextMenu, type ContextMenuItem } from "../ui/ContextMenu";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { useTranslation as useUiTranslation } from "react-i18next";
import { ChatModeIcon } from "../chat/ChatModeIcon";
import { normalizeAvatarCrop } from "@marinara-engine/shared";
import { IconButton, Button } from "../ui/Button";

export function BotBrowserPanel() {
  const { t: localizeUi } = useUiTranslation();
  const { data: characters, isLoading } = useAllCharacterCatalog();
  const deleteCharacter = useDeleteCharacter();
  const openCharacterDetail = useUIStore((s) => s.openCharacterDetail);
  const characterDetailId = useUIStore((s) => s.characterDetailId);
  const closeCharacterDetail = useUIStore((s) => s.closeCharacterDetail);
  const openBotBrowser = useUIStore((s) => s.openBotBrowser);
  const botBrowserOpen = useUIStore((s) => s.botBrowserOpen);
  const sort = useUIStore((s) => s.botBrowserPanelSort);
  const setSort = useUIStore((s) => s.setBotBrowserPanelSort);
  const { startChatFromCharacter } = useStartChatFromCharacter();
  const [search, setSearch] = useState("");
  const [deletingCharacterId, setDeletingCharacterId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    charId: string;
    charName: string;
  } | null>(null);

  const filtered = useMemo(() => {
    const query = search.toLowerCase();
    return (characters ?? []).filter((c) => c.fromBotBrowser && c.name.toLowerCase().includes(query));
  }, [characters, search]);

  const sorted = useMemo(
    () =>
      sortBasicPanelItems(
        filtered,
        sort,
        (char) => char.name,
        (char) => char.createdAt || char.updatedAt,
      ),
    [filtered, sort],
  );

  const handleDeleteCharacter = useCallback(
    async (character: { id: string; name: string }) => {
      const confirmed = await showConfirmDialog({
        title: localizeUi("ui.panels.botbrowserpanel.deleteImportedCharacter"),
        message: localizeUi("ui.panels.botbrowserpanel.deleteValue1FromYourImportedCharactersThisCannotBe", {
          value1: character.name,
        }),
        confirmLabel: localizeUi("lorebook.editor.batch.delete"),
        tone: "destructive",
      });
      if (!confirmed) return;

      setDeletingCharacterId(character.id);
      try {
        await deleteCharacter.mutateAsync(character.id);
        if (characterDetailId === character.id) closeCharacterDetail();
        toast.success(localizeUi("ui.panels.botbrowserpanel.deletedValue1", { value1: character.name }));
      } catch (error) {
        toastError(error, localizeUi("ui.panels.botbrowserpanel.failedToDeleteCharacter"));
      } finally {
        setDeletingCharacterId(null);
      }
    },
    [characterDetailId, closeCharacterDetail, deleteCharacter, localizeUi],
  );

  return (
    <div className="flex flex-col gap-2 p-3">
      <Button onClick={openBotBrowser} variant="primary" selected={botBrowserOpen} className="w-full text-xs">
        <Bot size="0.875rem" />
        {localizeUi("ui.panels.botbrowserpanel.downloadCards")}
      </Button>

      {/* Search + Sort */}
      <div className="flex gap-1.5">
        <SearchInput
          value={search}
          onChange={setSearch}
          label={localizeUi("search.panels.imported")}
          placeholder={localizeUi("search.panels.imported")}
          size="compact"
          className="h-10 flex-1 md:h-9"
        />
        <div className="relative">
          <Select
            value={sort}
            onChange={(next) => setSort(next as ResourcePanelSort)}
            className="mari-chrome-field mari-chrome-sort-field mari-accent-animated h-10 py-0 pl-2.5 pr-7 text-[0.6875rem] md:h-9 [&>svg]:hidden"
            title={localizeUi("ui.panels.agentspanel.sortOrder")}
            label={localizeUi("ui.panels.botbrowserpanel.sortImportedCharacters")}
            searchable={false}
            options={librarySortOptions<ResourcePanelSort>(localizeUi, {
              az: "name-asc",
              za: "name-desc",
              newest: "newest",
              oldest: "oldest",
            })}
          />
          <ArrowUpDown
            size="0.625rem"
            className="mari-chrome-field-icon mari-chrome-sort-icon mari-accent-animated pointer-events-none absolute right-2 top-1/2 -translate-y-1/2"
          />
        </div>
      </div>

      {/* Character list */}
      {isLoading ? (
        <div className="mari-chrome-text-muted py-4 text-center text-xs">
          {localizeUi("ui.characters.characterlibraryview.loading")}
        </div>
      ) : filtered.length === 0 ? (
        <div className="mari-chrome-text-muted py-4 text-center text-xs">
          {search
            ? localizeUi("ui.panels.botbrowserpanel.noMatches")
            : localizeUi("ui.panels.botbrowserpanel.noImportedCharactersYet")}
        </div>
      ) : (
        <PanelVirtualList
          listKey="bot-browser:imported"
          count={sorted.length}
          getItemKey={(index) => sorted[index]!.id}
          estimateSize={48}
          gap={2}
          renderRow={(index) => {
            const char = sorted[index]!;
            return (
              <div
                onContextMenu={(e) => {
                  e.preventDefault();
                  setContextMenu({
                    x: e.clientX,
                    y: e.clientY,
                    charId: char.id,
                    charName: char.name,
                  });
                }}
                className="group flex items-center gap-1 rounded-xl transition-all hover:bg-[var(--sidebar-accent)]"
              >
                <button
                  type="button"
                  onClick={() => openCharacterDetail(char.id)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl p-2 text-left"
                >
                  <div className="mari-panel-gradient-surface mari-panel-gradient--browser relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl shadow-sm">
                    {char.avatarPath ? (
                      <img
                        src={char.avatarPath}
                        alt={char.name}
                        loading="lazy"
                        className="h-full w-full object-cover"
                        style={getAvatarCropStyle(normalizeAvatarCrop(char.avatarCrop))}
                      />
                    ) : (
                      <User size="0.875rem" />
                    )}
                  </div>
                  <span className="min-w-0 flex-1 truncate text-xs font-medium">{char.name}</span>
                </button>
                <IconButton
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    void handleDeleteCharacter(char);
                  }}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                  }}
                  disabled={deletingCharacterId !== null}
                  size="small"
                  className="mr-1 h-8 w-8 shrink-0 p-0 disabled:cursor-wait disabled:opacity-50"
                  label={localizeUi("ui.panels.botbrowserpanel.deleteValue1", { value1: char.name })}
                >
                  <Trash2 size="0.75rem" />
                </IconButton>
              </div>
            );
          }}
        />
      )}

      {contextMenu &&
        (() => {
          const items: ContextMenuItem[] = [
            {
              label: localizeUi("ui.panels.botbrowserpanel.quickStartRoleplay"),
              icon: <ChatModeIcon mode="roleplay" size="0.75rem" />,
              onSelect: async () => {
                try {
                  const { data } = await api.get<{ data: string }>(`/characters/${contextMenu.charId}`);
                  const card = typeof data === "string" ? JSON.parse(data) : data;
                  startChatFromCharacter({
                    characterId: contextMenu.charId,
                    characterName: contextMenu.charName,
                    mode: "roleplay",
                    firstMessage: card.first_mes,
                    alternateGreetings: card.alternate_greetings,
                  });
                } catch (error) {
                  toastError(error, localizeUi("ui.botBrowser.botbrowserview.failedToLoadCharacterDetails"));
                }
              },
            },
            {
              label: localizeUi("ui.panels.botbrowserpanel.quickStartConversation"),
              icon: <ChatModeIcon mode="conversation" size="0.75rem" />,
              onSelect: () =>
                startChatFromCharacter({
                  characterId: contextMenu.charId,
                  characterName: contextMenu.charName,
                  mode: "conversation",
                }),
            },
          ];
          return <ContextMenu x={contextMenu.x} y={contextMenu.y} items={items} onClose={() => setContextMenu(null)} />;
        })()}
    </div>
  );
}
