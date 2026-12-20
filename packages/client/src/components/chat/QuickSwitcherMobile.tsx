import { openAddConnection } from "../../lib/add-connection";
// ──────────────────────────────────────────────
// Quick Switcher Mobile ("Model and persona") — the
// persona's initial opens a tabbed menu with Connections + Personas
// (with persona group support). The Connections
// tab is the shared chooser: Now pinned at the
// top, a Connection's Browse opens its catalog in
// place; a pick applies to this chat only.
import { useState, useRef, useCallback, useMemo } from "react";
import { Cpu, CircleUser, UserRound } from "lucide-react";
import { Modal } from "../ui/Modal";
import { useCharacterListRows, usePersonas } from "../../hooks/use-characters";
import { useUIStore } from "../../stores/ui.store";
import { PersonaChipAvatar } from "./PersonaChipAvatar";
import { useUpdateChat, useChat } from "../../hooks/use-chats";
import { useChatStore } from "../../stores/chat.store";
import { cn } from "../../lib/utils";
import { parseCharacterDisplayData } from "../../lib/character-display";
import type { CharacterIdentityChoice } from "../../lib/character-identity-groups";
import { useTranslation as useUiTranslation } from "react-i18next";
import type { ProfessorMariContextBudget } from "../../lib/professor-mari-context-budget";
import { ContextBudgetGauge, ContextBudgetIndicator } from "./ContextBudgetIndicator";
import {
  ConnectionSwitcherBody,
  useChatModelPick,
  useChatOffersLocalModel,
} from "../connections/ConnectionSwitcherBody";
import { CharacterPickerList } from "../characters/CharacterPickerList";
import { chatPlayerCardId } from "@marinara-engine/shared";

export function QuickSwitcherMobile({ contextBudget }: { contextBudget?: ProfessorMariContextBudget | null }) {
  const { t: localizeUi } = useUiTranslation();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"connections" | "personas">("personas");
  const btnRef = useRef<HTMLButtonElement>(null);
  const activeChatId = useChatStore((s) => s.activeChatId);
  const { data: rawCharacters } = useCharacterListRows();
  const { data: chat } = useChat(activeChatId);
  const updateChat = useUpdateChat();
  const chatPick = useChatModelPick(activeChatId);

  const activeConnectionId = (chat as unknown as Record<string, unknown>)?.connectionId as string | null;
  // One id from either library (#10015): it is in one of the lists, and marks the card picked there.
  const playerId = chatPlayerCardId(chat);
  const characters = useMemo(() => (rawCharacters ?? []) as CharacterIdentityChoice[], [rawCharacters]);
  const playerCharacter = playerId ? characters.find((character) => character.id === playerId) : undefined;
  // Known: a played character, or a card the loaded character list holds, is a character; one the loaded list lacks is
  // a persona. Unknown while the list loads or is unavailable: the id goes to both lists, which keeps the picker's
  // loading state and a persona's check, as before #10015.
  const playerLibrary: "character" | "persona" | "unknown" = !playerId
    ? "unknown"
    : chat?.personaCharacterId || playerCharacter
      ? "character"
      : rawCharacters === undefined
        ? "unknown"
        : "persona";
  const { data: personas } = usePersonas();
  const activeCharacter = playerCharacter ?? null;
  const activePersona =
    !activeCharacter && playerId
      ? (
          (personas ?? []) as Array<{
            id: string;
            name: string;
            nameColor?: string;
            avatarPath?: string | null;
            avatarCrop?: Parameters<typeof PersonaChipAvatar>[0]["avatarCrop"];
          }>
        ).find((persona) => persona.id === playerId)
      : undefined;
  const activeCharacterDisplay = activeCharacter ? parseCharacterDisplayData(activeCharacter) : null;
  const activeName = activeCharacterDisplay ? activeCharacterDisplay.name : activePersona?.name;
  const chatMode = (chat as unknown as { mode?: string } | null | undefined)?.mode;
  const offersLocalModel = useChatOffersLocalModel(chatMode === "game");
  const isRandom = activeConnectionId === "random";

  const handleToggleRandom = useCallback(() => {
    if (!activeChatId) return;
    updateChat.mutate({ id: activeChatId, connectionId: isRandom ? null : "random" });
  }, [activeChatId, isRandom, updateChat]);

  const closeMenu = useCallback(() => {
    setOpen(false);
    btnRef.current?.focus();
  }, []);

  const handleSwitchPersona = useCallback(
    (personaId: string | null) => {
      if (!activeChatId) return;
      updateChat.mutate({ id: activeChatId, playerCardId: personaId });
      setOpen(false);
    },
    [activeChatId, updateChat],
  );
  const handleSwitchCharacter = useCallback(
    (characterId: string) => {
      if (!activeChatId) return;
      updateChat.mutate({ id: activeChatId, playerCardId: characterId });
      setOpen(false);
    },
    [activeChatId, updateChat],
  );

  if (!activeChatId) return null;

  return (
    <>
      <button
        type="button"
        ref={btnRef}
        data-quick-switcher-trigger
        // The button is your persona's picture, so it opens on Personas (QC panel 5, X15); Models is one tab away.
        onClick={() => {
          if (!open) setTab("personas");
          setOpen((v) => !v);
        }}
        aria-haspopup="dialog"
        aria-expanded={open}
        // Says what it opens, with who you are in this chat: a bare chevron named "Quick Switcher" hid the persona
        // picker on phones, and "quick switcher" means search elsewhere (QC panel Dec 1, p1-02, p6-17).
        aria-label={
          activeName
            ? localizeUi("ui.chat.quickswitchermobile.labelWithPersona", { name: activeName })
            : localizeUi("ui.chat.quickswitchermobile.quickSwitcher")
        }
        title={
          activeName
            ? localizeUi("ui.chat.quickswitchermobile.labelWithPersona", { name: activeName })
            : localizeUi("ui.chat.quickswitchermobile.quickSwitcher")
        }
        className={cn(
          // Same 36px square as the paperclip beside it, so their pressed circles match.
          "flex h-9 w-9 items-center justify-center rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/25",
          open
            ? "bg-foreground/10 text-foreground/75 ring-1 ring-foreground/20"
            : "text-foreground/40 hover:bg-foreground/10 hover:text-foreground/70",
        )}
      >
        <span className="relative flex h-[1.875rem] w-[1.875rem] items-center justify-center">
          {contextBudget && <ContextBudgetGauge percentage={contextBudget.percentage} />}
          {activeName ? (
            // The picture, as the computer's persona button shows it; the initial on the persona's colour only
            // without one (QC panel 4 #36).
            <PersonaChipAvatar
              name={activeName}
              persona={activePersona}
              avatarPath={activePersona?.avatarPath ?? activeCharacter?.avatarPath}
              avatarCrop={activePersona ? activePersona.avatarCrop : activeCharacterDisplay?.avatarCrop}
            />
          ) : (
            <UserRound size="1rem" />
          )}
        </span>
      </button>

      {open && (
        <Modal
          open
          onClose={closeMenu}
          title={localizeUi("ui.chat.quickswitchermobile.quickSwitcher")}
          menu
          chatFloatingPanel
          restoreFocusRef={btnRef}
          // One fixed height, no grab handle: the sheet doesn't resize or pull down (Nov 24). X and the
          // backdrop close it.
          pullToClose={false}
          // Solid until the theme or the chat's widget colors paint it, as on wide screens (QuickConnectionSwitcher, #8833).
          panelClassName="ovm-qs-modal mari-chat-style-surface mari-chat-solid-surface max-sm:h-[calc(var(--mari-visual-viewport-height,100dvh)-1.5rem)] max-sm:min-h-0"
          contentClassName="flex flex-col overflow-hidden !p-0"
        >
          <div data-quick-switcher-mobile-menu className="flex min-h-0 flex-1 flex-col">
            <div className="flex border-b border-foreground/10">
              <button
                onClick={() => setTab("connections")}
                className={cn(
                  "flex min-h-11 flex-1 items-center justify-center gap-1.5 px-3 py-2.5 text-[0.6875rem] max-sm:text-[13px] font-semibold transition-colors",
                  tab === "connections"
                    ? "border-b-2 border-foreground/25 bg-foreground/10 text-foreground/85"
                    : "text-foreground/50 hover:text-foreground/80",
                )}
              >
                <Cpu size="0.75rem" />
                {localizeUi("navigation.quickSwitcher.models")}
              </button>
              <button
                onClick={() => setTab("personas")}
                className={cn(
                  "flex min-h-11 flex-1 items-center justify-center gap-1.5 px-3 py-2.5 text-[0.6875rem] max-sm:text-[13px] font-semibold transition-colors",
                  tab === "personas"
                    ? "border-b-2 border-foreground/25 bg-foreground/10 text-foreground/85"
                    : "text-foreground/50 hover:text-foreground/80",
                )}
              >
                <CircleUser size="0.75rem" />
                {localizeUi("navigation.topbar.personas")}
              </button>
            </div>

            {tab === "connections" && (
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                {/* Above the picker, not its list header: the picker's Connections colours would recolour the
                    meter. */}
                {contextBudget && (
                  <div className="shrink-0 px-2 pt-1">
                    <ContextBudgetIndicator budget={contextBudget} useAccentColor />
                  </div>
                )}
                <ConnectionSwitcherBody
                  onAdd={() => openAddConnection({ job: "main" })}
                  current={chatPick.current}
                  onApply={chatPick.apply}
                  picksForChatOnly
                  onDone={closeMenu}
                  searchAtBottom
                  connectionChips
                  showLocalModel={offersLocalModel}
                  shuffle={{ active: isRandom, onToggle: handleToggleRandom }}
                  followDefault={{ active: chatPick.followsMain, onSelect: chatPick.useDefault }}
                />
              </div>
            )}
            {tab === "personas" && (
              <CharacterPickerList
                kind="persona"
                // Marked in the list it lives in: a player id passed as a character opens "Play as a character"
                // even with that setting off.
                personaIds={playerId && playerLibrary !== "character" ? [playerId] : []}
                characterIds={playerId && playerLibrary !== "persona" ? [playerId] : []}
                onPickNone={() => handleSwitchPersona(null)}
                onPickPersona={handleSwitchPersona}
                onPickCharacter={handleSwitchCharacter}
                onCreate={() => {
                  setOpen(false);
                  useUIStore.getState().openModal("create-persona", { forChatId: activeChatId });
                }}
              />
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
