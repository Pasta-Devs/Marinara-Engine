import { useCallback, useMemo, useSyncExternalStore } from "react";
import { notifyManager, useQueryClient, type InfiniteData, type QueryClient } from "@tanstack/react-query";
import { useShallow } from "zustand/react/shallow";
import { isChatProvider, type Chat, type Message } from "@marinara-engine/shared";
import { readTalk, type IntroductionChat, type IntroductionSnapshot } from "../lib/ai-introduction-cards";
import { chatKeys } from "../lib/chat-keys";
import { getChatCharacterIds } from "../lib/chat-macros";
import { isConnectionFlagTrue } from "../lib/connection-filters";
import { generationStatusKeys } from "../lib/query-keys";
import { useChatStore } from "../stores/chat.store";
import { useOverhaulStore } from "../stores/overhaul.store";
import { isMobileShellViewport, useUIStore } from "../stores/ui.store";
import { libraryPageShowing } from "../components/overhaul/library-navigation";
import { characterKeys } from "./use-characters";
import { connectionAccountKeys } from "./use-connection-accounts";
import { connectionKeys } from "./use-connections";

/** What the page itself tells (AiIntroduction reads it where it looks for the card's control). */
type PageFacts = Pick<IntroductionSnapshot, "typed" | "seen" | "failed">;
type CacheFacts = Pick<IntroductionSnapshot, "connections" | "anyAccount" | "characters" | "conversations"> & {
  chat: Omit<IntroductionChat, "id" | "settingUp"> | null;
};

/**
 * Reads what the app has loaded already. Never asks the server for anything, and never reads a connection's key.
 * A chat that is still being set up does not count as one the list had before.
 */
function readCache(queryClient: QueryClient, chatId: string | null, settingUp: boolean): CacheFacts {
  const connections = queryClient.getQueryData<Array<Record<string, unknown>>>(connectionKeys.list());
  const accounts = queryClient.getQueryData<unknown[]>(connectionAccountKeys.list());
  const characters = queryClient.getQueryData<unknown[]>(characterKeys.list());
  const chats = queryClient.getQueryData<Chat[]>(chatKeys.list());
  const chat = chatId ? queryClient.getQueryData<Chat>(chatKeys.detail(chatId)) : undefined;
  const transcript = chatId ? queryClient.getQueryState<InfiniteData<Message[]>>(chatKeys.messages(chatId)) : undefined;
  // The newest page comes first, each with its oldest message first.
  const talk = readTalk(transcript?.data?.pages.toReversed().flat() ?? []);
  // The open chat asks this after a restart of the app, while the server may still be writing.
  const status = chatId ? queryClient.getQueryState<{ active: boolean }>(generationStatusKeys.chat(chatId)) : undefined;
  return {
    connections: connections
      ?.filter((row) => isChatProvider(String(row.provider ?? "")))
      .map((row) => ({
        id: String(row.id),
        account: String(row.accountId || row.id),
        // A server that answers with the model it has loaded can be the Main one without naming a model.
        ready: !!row.model || isConnectionFlagTrue(row.isDefault),
      })),
    anyAccount: !!connections?.length || !!accounts?.length,
    characters: Array.isArray(characters) ? characters.length : undefined,
    conversations:
      Array.isArray(chats) && chats.some((row) => row.mode === "conversation" && !(settingUp && row.id === chatId)),
    chat: chat
      ? {
          mode: chat.mode,
          hasCharacter: getChatCharacterIds(chat).length > 0,
          hasPersona: !!(chat.personaId || chat.personaCharacterId),
          ...talk,
          answering: !!status?.data?.active || [status, transcript].some((query) => query?.fetchStatus === "fetching"),
        }
      : null,
  };
}

/** What the introduction's cards look at, as the app has it now: its stores, and what its queries have loaded. */
export function useIntroductionSnapshot(page: PageFacts): IntroductionSnapshot {
  const queryClient = useQueryClient();
  const chatId = useChatStore((s) => s.activeChatId);
  const settingUp = useChatStore((s) => !!chatId && !!s.pendingNewChatSetups[chatId]);
  const generating = useChatStore((s) => !!chatId && s.abortControllers.has(chatId));
  const ui = useUIStore(
    useShallow((s) => ({
      characters: s.characterLibraryOpen && s.cardLibraryKind === "characters",
      personas: s.characterLibraryOpen && s.cardLibraryKind === "personas",
      sidebarOpen: s.rightPanelOpen,
      // New opens a draft editor on the Characters and Personas pages, not a window.
      modal:
        s.characterDetailId === "__new__"
          ? "create-character"
          : s.personaDetailId === "__new__"
            ? "create-persona"
            : (s.modal?.type ?? null),
      cardBrowser: s.botBrowserOpen,
      editorDirty: s.editorDirty,
    })),
  );
  const connections = useUIStore((ui) =>
    libraryPageShowing("connections", { ui: ui as unknown as Record<string, unknown> }),
  );
  const place = useOverhaulStore(
    useShallow((s) => ({
      page: s.libraryPage,
      covered: !!(s.activeDocsTab || s.activeMari || s.activeSchedules || s.activePromptViewer || s.activeApp),
      chats: s.sidePane === "chats",
      sidePage: s.mobileSidePageOpen,
    })),
  );
  const subscribe = useCallback(
    (onChange: () => void) => queryClient.getQueryCache().subscribe(notifyManager.batchCalls(onChange)),
    [queryClient],
  );
  // A string, so that an event which changes none of it renders nothing.
  const cached = useSyncExternalStore(subscribe, () => JSON.stringify(readCache(queryClient, chatId, settingUp)));
  const { typed, seen, failed } = page;
  return useMemo(() => {
    const cache = JSON.parse(cached) as CacheFacts;
    return {
      ...cache,
      panels: [
        ...(ui.characters && !place.covered ? ["characters"] : []),
        ...(ui.personas && !place.covered ? ["personas"] : []),
        ...(connections && place.page === "connections" && !place.covered ? ["connections"] : []),
        ...(place.chats && (isMobileShellViewport() ? place.sidePage : ui.sidebarOpen) ? ["chats"] : []),
      ],
      modal: ui.modal,
      cardBrowser: ui.cardBrowser,
      editorDirty: ui.editorDirty,
      chat:
        chatId && cache.chat
          ? { ...cache.chat, id: chatId, settingUp, answering: generating || cache.chat.answering }
          : null,
      typed,
      seen,
      failed,
    };
  }, [cached, chatId, connections, failed, generating, place, seen, settingUp, typed, ui]);
}
