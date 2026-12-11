import type { Chat } from "@marinara-engine/shared";
import { useCharacterSummaries } from "../../../hooks/use-characters";
import { getChatCharacterIds } from "../../../lib/chat-macros";
import { mergeCardsById } from "../../../lib/chat-cards";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../../lib/api-client";
import { useRegexScripts } from "../../../hooks/use-regex-scripts";
import { isOverhaulLook } from "../../../stores/overhaul.store";
import { useTranslation } from "react-i18next";
import { readNamedRow } from "./omnibar-result-view";
import type {
  CommandCenterCategoryLabels,
  CommandCenterChatModeLabels,
} from "../../command-center/command-center-visuals";
import { usePersonalExtensionCommands } from "../../../lib/personal-extension-contributions";
import {
  buildOmnibarChatRows,
  buildOmnibarCharacterRows,
  buildOmnibarPersonaRows,
  buildOmnibarLorebookRows,
  buildOmnibarPresetRows,
  buildOmnibarAgentRows,
  buildOmnibarConnectionRows,
} from "../../../lib/omnibar-entity-rows";
import { createSystemCommandDefinitions } from "../../../lib/command-center-system-commands";
import { getCharacterDisplayIdentity } from "../../../lib/character-display";
import type { usePresets, useSetDefaultPreset } from "../../../hooks/use-presets";
import type { useLorebooks } from "../../../hooks/use-lorebooks";
import { useHomeFeed } from "../../../hooks/use-home-feed";
import { selectHomeBrowserPackages, useInstalledCapabilityPackages } from "../../../hooks/use-capability-packages";
import { resolveCapabilityPackageDisplay } from "../../../lib/capability-package-localization";
import type { useConnections } from "../../../hooks/use-connections";
import type { useChats } from "../../../hooks/use-chats";
import type { useCharacters, usePersonas } from "../../../hooks/use-characters";
import type { useAgentConfigs } from "../../../hooks/use-agents";

type OmnibarEntityRowsInput = {
  activeChat?: Chat | null;
  chats: ReturnType<typeof useChats>["data"];
  characters: ReturnType<typeof useCharacters>["data"];
  personas: ReturnType<typeof usePersonas>["data"];
  lorebooks: ReturnType<typeof useLorebooks>["data"];
  presets: ReturnType<typeof usePresets>["data"];
  connections: ReturnType<typeof useConnections>["data"];
  agents: ReturnType<typeof useAgentConfigs>["data"];
  categoryLabels: CommandCenterCategoryLabels;
  chatModeLabels: CommandCenterChatModeLabels;
  setDefaultPresetMutate: ReturnType<typeof useSetDefaultPreset>["mutate"];
};

/** The omnibar's own rows for every command, chat and library record, plus the name lookups they share. */
export function useOmnibarEntityRows({
  activeChat,
  chats,
  characters,
  personas,
  lorebooks,
  presets,
  connections,
  agents,
  categoryLabels,
  chatModeLabels,
  setDefaultPresetMutate,
}: OmnibarEntityRowsInput) {
  const { t, i18n } = useTranslation();
  const installedPackages = useInstalledCapabilityPackages();
  // Slice 85: every Home package tab (Noodle, …) is a row too, as the Home navigator found them.
  const packageTabCommands = useMemo(
    () =>
      selectHomeBrowserPackages(installedPackages.data).map((item) => {
        const display = resolveCapabilityPackageDisplay(item.manifest, i18n.resolvedLanguage ?? i18n.language);
        return {
          id: `home-tab:${item.id}`,
          title: display.homeBrowserTab?.label ?? display.name,
          kind: "navigation" as const,
          icon: "package" as const,
          target: { kind: "package", packageId: item.id } as const,
          aliases: [item.manifest.name, display.name],
        };
      }),
    [installedPackages.data, i18n.language, i18n.resolvedLanguage],
  );
  // Q6: the Home feed's last message per recent chat (bounded, cached), for the chat rows' second line.
  const homeFeed = useHomeFeed();
  const latestMessageByChatId = useMemo(
    () =>
      new Map(
        (homeFeed.data?.recentChats ?? [])
          .slice(0, 6)
          .flatMap(({ chat, latestMessage }) => (latestMessage ? [[chat.id, latestMessage] as const] : [])),
      ),
    [homeFeed.data?.recentChats],
  );
  const extensionCommands = usePersonalExtensionCommands();
  const shownChats = useMemo(() => [...(chats ?? []), ...(activeChat ? [activeChat] : [])], [chats, activeChat]);
  const chatPersonaIds = useMemo(
    () => new Set(shownChats.flatMap((chat) => (chat.personaId ? [chat.personaId] : []))),
    [shownChats],
  );
  const chatCastIds = useMemo(() => new Set(shownChats.flatMap((chat) => getChatCharacterIds(chat))), [shownChats]);
  // Only the cards the loaded lists lack (a card moved to the other library, #10015), so usually no request at all.
  const missingCardIds = useMemo(() => {
    const listedCharacters = new Set((characters ?? []).map((item) => (item as { id: string }).id));
    const listedPersonas = new Set((personas ?? []).map((item) => item.id));
    return [
      ...[...chatCastIds].filter((id) => !listedCharacters.has(id)),
      ...[...chatPersonaIds].filter((id) => !listedPersonas.has(id)),
    ];
  }, [characters, personas, chatCastIds, chatPersonaIds]);
  const { data: chatCardSummaries } = useCharacterSummaries(missingCardIds, !!characters && !!personas);
  const chatCharacters = useMemo(
    () =>
      mergeCardsById(
        characters as Array<{ id: string; data?: unknown; comment?: string | null }> | undefined,
        (chatCardSummaries ?? [])
          .filter((card) => chatCastIds.has(card.id))
          .map((card) => ({
            id: card.id,
            avatarPath: card.avatarUrl,
            data: { name: card.name, extensions: { avatarCrop: card.avatarCrop } },
          })),
      ),
    [characters, chatCardSummaries, chatCastIds],
  );
  const characterById = useMemo(
    () =>
      new Map(
        chatCharacters.flatMap((item) => {
          const row = readNamedRow(item);
          return row ? [[row.id, item] as const] : [];
        }),
      ),
    [chatCharacters],
  );
  const characterNameById = useMemo(
    () =>
      new Map(
        chatCharacters.flatMap((item) => {
          const row = readNamedRow(item);
          if (!row) return [];
          const record = item as Record<string, unknown>;
          return [
            [
              row.id,
              getCharacterDisplayIdentity({ data: record.data, comment: record.comment as string | null | undefined }),
            ] as const,
          ];
        }),
      ),
    [chatCharacters],
  );
  const personaById = useMemo(
    () =>
      new Map(
        mergeCardsById<{ id: string; name: string }>(
          personas,
          (chatCardSummaries ?? []).filter((card) => chatPersonaIds.has(card.id)),
        ).map((item) => [item.id, item]),
      ),
    [personas, chatCardSummaries, chatPersonaIds],
  );
  const connectionById = useMemo(
    () =>
      new Map(
        (connections ?? []).flatMap((item) => {
          const row = readNamedRow(item);
          return row ? [[row.id, row] as const] : [];
        }),
      ),
    [connections],
  );

  // Reverse index: which lorebooks are attached to a given character / persona.
  // Lets resource previews surface their real relationships, not just their own row.
  const lorebookLinks = useMemo(() => {
    const byCharacter = new Map<string, string[]>();
    const byPersona = new Map<string, string[]>();
    for (const book of lorebooks ?? []) {
      for (const cid of book.characterIds ?? []) {
        byCharacter.set(cid, [...(byCharacter.get(cid) ?? []), book.name]);
      }
      for (const pid of book.personaIds ?? []) {
        byPersona.set(pid, [...(byPersona.get(pid) ?? []), book.name]);
      }
    }
    return { byCharacter, byPersona };
  }, [lorebooks]);

  // Regex scripts and backgrounds by name, and the Recently deleted page (QC panel 7 p2-14, p8-04): Library records
  // the search used to miss. Backgrounds share the Backgrounds page's cached list.
  const regexScripts = useRegexScripts();
  const backgrounds = useQuery({
    queryKey: ["backgrounds"],
    queryFn: () =>
      api.get<{ id: string; filename: string; tags?: string[]; versionOf?: string | null }[]>("/backgrounds"),
    staleTime: 60_000,
  });
  const libraryItemCommands = useMemo(() => {
    const stem = (name: string) => name.replace(/\.[^.]+$/u, "");
    return [
      ...(isOverhaulLook()
        ? [
            {
              id: "recently-deleted",
              title: t("commandCenter.system.recentlyDeleted", "Recently deleted"),
              kind: "navigation" as const,
              icon: "trash" as const,
              aliases: ["recently deleted", "deleted chats", "trash", "bin", "recycle bin", "restore chat", "undelete"],
              keywords: [
                "deleted",
                "restore deleted chat",
                "get a chat back",
                // Library items wait there too (QC panel 7 p2-01).
                "deleted character",
                "restore character",
                "deleted persona",
                "deleted lorebook",
                "deleted preset",
              ],
              action: { kind: "open-library-item", section: "deleted-chats" } as const,
            },
          ]
        : []),
      ...(Array.isArray(regexScripts.data) ? regexScripts.data : []).map((script) => ({
        id: `regex:${script.id}`,
        title: script.name,
        kind: "navigation" as const,
        icon: "regex" as const,
        keywords: [t("commandCenter.system.regexPage", "Regex scripts")],
        action: { kind: "open-library-item", section: "regex", id: script.id } as const,
      })),
      ...(Array.isArray(backgrounds.data) ? backgrounds.data : [])
        .filter((background) => !background.versionOf)
        .map((background) => ({
          id: `background:${background.id}`,
          title: stem(background.filename),
          kind: "navigation" as const,
          icon: "image" as const,
          aliases: [background.filename],
          keywords: [t("commandCenter.system.backgroundsPage", "Backgrounds"), ...(background.tags ?? [])],
          action: { kind: "open-library-item", section: "backgrounds", id: background.id } as const,
        })),
    ];
  }, [backgrounds.data, regexScripts.data, t]);

  const data = useMemo(() => {
    const commands = [
      {
        id: "home",
        title: t("home.title", "Home"),
        kind: "navigation" as const,
        icon: "home" as const,
        target: { kind: "home" } as const,
        aliases: ["start"],
      },
      {
        id: "chats",
        title: t("ui.layout.chats", "Chats"),
        kind: "navigation" as const,
        icon: "chats" as const,
        target: { kind: "chats" } as const,
      },
      ...createSystemCommandDefinitions((key, fallback) => t(`commandCenter.system.${key}`, fallback)).map(
        (command) => ({
          id: command.id,
          title: command.title,
          kind: command.kind,
          icon: command.icon,
          aliases: command.aliases,
          keywords: command.keywords,
          target: command.target,
          availability: command.availability,
        }),
      ),
      ...packageTabCommands,
      ...libraryItemCommands,
      ...extensionCommands.map((command) => ({
        ...command,
        action: { kind: "personal-extension", commandId: command.id } as const,
        target: { kind: "home" } as const,
      })),
    ];
    const chatRows = buildOmnibarChatRows({
      chats: chats ?? [],
      characterById,
      connectionById,
      personaById,
      chatModeLabels,
      latestMessageByChatId,
      t,
    });
    const resources = [
      ...buildOmnibarCharacterRows({
        characters: characters ?? [],
        lorebookNamesByCharacter: lorebookLinks.byCharacter,
        categoryLabels,
        t,
      }),
      ...buildOmnibarPersonaRows({
        personas: personas ?? [],
        lorebookNamesByPersona: lorebookLinks.byPersona,
        categoryLabels,
        t,
      }),
      ...buildOmnibarLorebookRows({
        lorebooks: lorebooks ?? [],
        characterNameById,
        personaById,
        categoryLabels,
        t,
      }),
      ...buildOmnibarPresetRows({
        presets: presets ?? [],
        categoryLabels,
        t,
        onSetDefaultPreset: (id) => setDefaultPresetMutate(id),
      }),
      ...buildOmnibarAgentRows({ agents: agents ?? [], connectionById, categoryLabels, t }),
    ];
    const connectionRows = buildOmnibarConnectionRows({ connections: connections ?? [], categoryLabels, t });
    return {
      commands,
      chats: chatRows,
      resources,
      connections: connectionRows,
      askProfessorTitle: t("omnibar.askProfessorMari"),
    };
  }, [
    agents,
    categoryLabels,
    characterById,
    characterNameById,
    characters,
    chatModeLabels,
    chats,
    connections,
    connectionById,
    extensionCommands,
    latestMessageByChatId,
    libraryItemCommands,
    packageTabCommands,
    lorebooks,
    lorebookLinks,
    personaById,
    personas,
    presets,
    setDefaultPresetMutate,
    t,
  ]);
  return { characterNameById, personaById, connectionById, data };
}
