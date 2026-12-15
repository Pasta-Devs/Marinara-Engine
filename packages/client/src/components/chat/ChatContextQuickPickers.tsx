import {
  createContext,
  lazy,
  Suspense,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import { Image, Users, VenetianMask } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { findChatPlayerCard, PROFESSOR_MARI_ID, type Chat, type Persona } from "@marinara-engine/shared";
import { useCharacterListRows, usePersona, usePersonas } from "../../hooks/use-characters";
import { useUpdateChat } from "../../hooks/use-chats";
import { useContextMenu } from "../../hooks/use-context-menu";
import { withChatPersona } from "../../lib/chat-cards";
import { parseCharacterDisplayData } from "../../lib/character-display";
import { CharacterSelect, type PersonaChoice } from "../characters/CharacterSelect";
import { ContextMenu, type ContextMenuItem } from "../ui/ContextMenu";
import { Modal } from "../ui/Modal";
import { Spinner } from "../ui/Spinner";

const ActiveChatBackgroundPicker = lazy(() =>
  import("../panels/settings/BackgroundPicker").then((m) => ({ default: m.ActiveChatBackgroundPicker })),
);

const PICKER_EXCLUDED_IDS = [PROFESSOR_MARI_ID] as const;

// Elements that own their own interactions/menus; right-clicking them must not open the chat background menu.
const NON_BACKGROUND_SELECTOR = [
  "[data-context-menu-message-target]",
  ".mari-message-avatar",
  ".mari-message-actions",
  "button",
  "[role='button']",
  "[role='dialog']",
  "[role='menu']",
  "[data-component='ChatInput']",
  "[data-component='ConversationInput']",
  ".mari-floating-window",
  ".mari-chat-composer",
  ".mari-rp-input",
].join(", ");

export interface QuickPickerAnchor {
  x: number;
  y: number;
  element?: HTMLElement | null;
}

export interface ActivePlayerCardInfo {
  library: "persona" | "character";
  id: string;
  name: string;
}

export interface ChatContextMenuActions {
  openManageCharacters: (anchor: QuickPickerAnchor) => void;
  openSwapPersona: (anchor: QuickPickerAnchor) => void;
  openBackgroundPicker: () => void;
  openChatBackgroundMenu: (event: ReactMouseEvent) => void;
  activePlayerCard: ActivePlayerCardInfo | null;
}

const ChatContextMenuActionsContext = createContext<ChatContextMenuActions | null>(null);

export function useChatContextMenuActions(): ChatContextMenuActions | null {
  return useContext(ChatContextMenuActionsContext);
}

export function ChatContextQuickPickersProvider({
  chat,
  chatMode,
  chatCharIds,
  children,
}: {
  chat: Chat | null | undefined;
  chatMode: string;
  chatCharIds: string[];
  children: ReactNode;
}) {
  const { t: localizeUi } = useUiTranslation();
  const updateChat = useUpdateChat();
  const { data: rawPersonas } = usePersonas();
  const { data: rawCharacters } = useCharacterListRows();

  const characters = useMemo(
    () =>
      (rawCharacters ?? []) as Array<{
        id: string;
        data: string | Record<string, unknown>;
        avatarPath?: string | null;
      }>,
    [rawCharacters],
  );

  const listedPlayer = findChatPlayerCard(chat, characters, rawPersonas as Persona[] | undefined);
  const { data: chatPersona } = usePersona(listedPlayer?.library === "persona" ? listedPlayer.card.id : null, {
    inChat: true,
  });
  const personas = useMemo(
    () => withChatPersona(rawPersonas as Persona[] | undefined, chatPersona),
    [rawPersonas, chatPersona],
  );

  const activePersona =
    listedPlayer?.library === "persona" ? (personas.find((p) => p.id === listedPlayer.card.id) ?? null) : null;
  const activeCharacter = listedPlayer?.library === "character" ? listedPlayer.card : null;
  const activeCharacterName = activeCharacter ? parseCharacterDisplayData(activeCharacter).name : null;

  const personaValue: PersonaChoice = activePersona
    ? { persona: activePersona.id }
    : activeCharacter
      ? { character: activeCharacter.id }
      : null;

  const activePlayerCard = useMemo<ActivePlayerCardInfo | null>(() => {
    if (activePersona) {
      return { library: "persona", id: activePersona.id, name: activePersona.name };
    }
    if (activeCharacter) {
      return { library: "character", id: activeCharacter.id, name: activeCharacterName || activeCharacter.id };
    }
    return null;
  }, [activePersona, activeCharacter, activeCharacterName]);

  const pointAnchorRef = useRef<HTMLDivElement>(null);
  const dynamicAnchorRef = useRef<HTMLElement | null>(null);
  const [pointAnchor, setPointAnchor] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [openPicker, setOpenPicker] = useState<"characters" | "persona" | null>(null);
  const [backgroundModalOpen, setBackgroundModalOpen] = useState(false);

  const positionAnchor = useCallback((anchor: QuickPickerAnchor) => {
    setPointAnchor({ x: anchor.x, y: anchor.y });
    dynamicAnchorRef.current = anchor.element && anchor.element.isConnected ? anchor.element : pointAnchorRef.current;
  }, []);

  const openManageCharacters = useCallback(
    (anchor: QuickPickerAnchor) => {
      if (!chat?.id) return;
      positionAnchor(anchor);
      setOpenPicker("characters");
    },
    [chat?.id, positionAnchor],
  );

  const openSwapPersona = useCallback(
    (anchor: QuickPickerAnchor) => {
      if (!chat?.id) return;
      positionAnchor(anchor);
      setOpenPicker("persona");
    },
    [chat?.id, positionAnchor],
  );

  const openBackgroundPicker = useCallback(() => {
    if (!chat?.id || chatMode !== "roleplay") return;
    setBackgroundModalOpen(true);
  }, [chat?.id, chatMode]);

  const backgroundMenu = useContextMenu<void>({
    surface: "chatBackground",
    disabled: !chat?.id,
  });

  const openChatBackgroundMenu = useCallback(
    (event: ReactMouseEvent) => {
      const target = event.target;
      if (target && typeof target === "object" && "closest" in target && typeof target.closest === "function") {
        if ((target as Element).closest(NON_BACKGROUND_SELECTOR)) return;
      }
      backgroundMenu.open(event, undefined);
    },
    [backgroundMenu],
  );

  const backgroundMenuItems = useMemo<ContextMenuItem[]>(() => {
    const pos = backgroundMenu.menu;
    if (!pos) return [];
    const anchor = { x: pos.x, y: pos.y };
    return [
      {
        label: localizeUi("ui.contextMenu.manageCharacters"),
        icon: <Users size="0.75rem" />,
        onSelect: () => openManageCharacters(anchor),
      },
      {
        label: localizeUi("ui.contextMenu.swapPersona"),
        icon: <VenetianMask size="0.75rem" />,
        onSelect: () => openSwapPersona(anchor),
      },
      ...(chatMode === "roleplay"
        ? [
            {
              label: localizeUi("ui.contextMenu.changeBackground"),
              icon: <Image size="0.75rem" />,
              dividerBefore: true,
              onSelect: openBackgroundPicker,
            },
          ]
        : []),
    ];
  }, [backgroundMenu.menu, chatMode, localizeUi, openBackgroundPicker, openManageCharacters, openSwapPersona]);

  const contextValue = useMemo<ChatContextMenuActions>(
    () => ({
      openManageCharacters,
      openSwapPersona,
      openBackgroundPicker,
      openChatBackgroundMenu,
      activePlayerCard,
    }),
    [openManageCharacters, openSwapPersona, openBackgroundPicker, openChatBackgroundMenu, activePlayerCard],
  );

  const pickerWindowClass =
    chatMode === "roleplay" ? "bg-[var(--card)] [--mari-chat-existing-bg:var(--card)]" : undefined;

  return (
    <ChatContextMenuActionsContext.Provider value={contextValue}>
      {children}
      {/* Invisible 1x1 anchor for right-click quick pickers opened from empty chat background */}
      <div
        ref={pointAnchorRef}
        aria-hidden="true"
        className="pointer-events-none fixed h-px w-px"
        style={{ left: pointAnchor.x, top: pointAnchor.y }}
      />

      {backgroundMenu.menu && (
        <ContextMenu
          x={backgroundMenu.menu.x}
          y={backgroundMenu.menu.y}
          targetDocument={backgroundMenu.menu.targetDocument}
          onClose={backgroundMenu.close}
          items={backgroundMenuItems}
        />
      )}

      {chat?.id && (
        <>
          <CharacterSelect
            kind="character"
            multiple
            variant="controlled"
            open={openPicker === "characters"}
            onOpenChange={(next) => {
              if (!next) setOpenPicker((curr) => (curr === "characters" ? null : curr));
            }}
            anchorRef={dynamicAnchorRef}
            windowClassName={pickerWindowClass}
            value={chatCharIds}
            exclude={PICKER_EXCLUDED_IDS}
            busy={updateChat.isPending}
            onChange={(nextIds) => {
              updateChat.mutate({ id: chat.id, characterIds: nextIds });
            }}
            onPickGroup={(ids) => {
              const merged = Array.from(new Set([...chatCharIds, ...ids]));
              updateChat.mutate({ id: chat.id, characterIds: merged });
            }}
          />

          <CharacterSelect
            kind="persona"
            variant="controlled"
            allowNone
            open={openPicker === "persona"}
            onOpenChange={(next) => {
              if (!next) setOpenPicker((curr) => (curr === "persona" ? null : curr));
            }}
            anchorRef={dynamicAnchorRef}
            windowClassName={pickerWindowClass}
            value={personaValue}
            onChange={(next) => {
              updateChat.mutate({
                id: chat.id,
                playerCardId: next ? ("persona" in next ? next.persona : next.character) : null,
              });
            }}
          />

          <Modal
            open={backgroundModalOpen}
            onClose={() => setBackgroundModalOpen(false)}
            title={localizeUi("ui.contextMenu.changeBackground")}
            width="max-w-3xl"
            chatFloatingPanel
          >
            <Suspense
              fallback={
                <div className="flex items-center justify-center py-12">
                  <Spinner />
                </div>
              }
            >
              <ActiveChatBackgroundPicker />
            </Suspense>
          </Modal>
        </>
      )}
    </ChatContextMenuActionsContext.Provider>
  );
}
