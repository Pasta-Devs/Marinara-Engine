import type { FastifyInstance } from "fastify";
import { chatsRoutes } from "./chats.routes.js";
import { startSummaryVectorAutosave } from "../services/generation/summary-vector-autosave.js";
import { chatInsightsRoutes } from "./chat-insights.routes.js";
import { advancedMemoryRoutes } from "./advanced-memory.routes.js";
import { charactersRoutes } from "./characters.routes.js";
import { lorebooksRoutes } from "./lorebooks.routes.js";
import { promptsRoutes } from "./prompts.routes.js";
import { libraryTrashRoutes } from "./library-trash.routes.js";
import { connectionsRoutes } from "./connections.routes.js";
import { connectionAccountsRoutes } from "./connection-accounts.routes.js";
import { agentsRoutes } from "./agents.routes.js";
import { customToolsRoutes } from "./custom-tools.routes.js";
import { generateRoutes } from "./generate.routes.js";
import type { GenerationRunner } from "../services/generation/run-generation.js";
import { utilitySidecarRoutes } from "./utility-sidecar.routes.js";
import { builtinEmbeddingRoutes } from "./builtin-embedding.routes.js";
import { localModelsRoutes } from "./local-models.routes.js";
import { builtinTtsRoutes } from "./builtin-tts.routes.js";
import { decisionRoutes } from "./decision.routes.js";
import { importRoutes } from "./import.routes.js";
import { backgroundsRoutes } from "./backgrounds.routes.js";
import { backgroundWorkRoutes } from "./background-work.routes.js";
import { avatarsRoutes } from "./avatars.routes.js";
import { avatarModelsRoutes } from "./avatar-models.routes.js";
import { avatarClassifyRoutes } from "./avatar-classify.routes.js";
import { avatarGenerationRoutes } from "./avatar-generation.routes.js";
import { spritesRoutes } from "./sprites.routes.js";
import { adminRoutes } from "./admin.routes.js";
import { regexScriptsRoutes } from "./regex-scripts.routes.js";
import { customEmojisRoutes, customStickersRoutes } from "./custom-emojis-stickers.routes.js";
import { encounterRoutes } from "./encounter.routes.js";
import { sceneRoutes } from "./scene.routes.js";
import { fontsRoutes } from "./fonts.routes.js";
import { galleryRoutes } from "./gallery.routes.js";
import { galleryDescriptionsRoutes } from "./gallery-descriptions.routes.js";
import { globalGalleryRoutes } from "./global-gallery.routes.js";
import { spotifyAuthRoutes } from "./spotify-auth.routes.js";
import { youtubeRoutes } from "./youtube.routes.js";
import { knowledgeSourcesRoutes } from "./knowledge-sources.routes.js";
import { gifsRoutes } from "./gifs.routes.js";
import { conversationRoutes } from "./conversation.routes.js";
import { backupRoutes } from "./backup.routes.js";
import { translateRoutes } from "./translate.routes.js";
import { hapticRoutes } from "./haptic.routes.js";
import { botBrowserRoutes } from "./bot-browser.routes.js";
import { botBrowserJannyRoutes } from "./bot-browser-janny.routes.js";
import { botBrowserPygmalionRoutes } from "./bot-browser-pygmalion.routes.js";
import { botBrowserWyvernRoutes } from "./bot-browser-wyvern.routes.js";
import { botBrowserDatacatRoutes } from "./bot-browser-datacat.routes.js";
import { chatFoldersRoutes } from "./chat-folders.routes.js";
import { connectionFoldersRoutes } from "./connection-folders.routes.js";
import { chatPresetsRoutes } from "./chat-presets.routes.js";
import { updatesRoutes } from "./updates.routes.js";
import { sourceModeRoutes } from "./source-mode.routes.js";
import { desktopChannelRoutes } from "./desktop-channel.routes.js";
import { noticesRoutes } from "./notices.routes.js";
import { docsRoutes } from "./docs.routes.js";
import { uiLanguagesRoutes } from "./ui-languages.routes.js";
import { themesRoutes } from "./themes.routes.js";
import { appSettingsRoutes } from "./app-settings.routes.js";
import { achievementsRoutes } from "./achievements.routes.js";
import { discoveryRoutes } from "./discovery.routes.js";
import { gameRoutes } from "./game.routes.js";
import { combatDirectorRoutes } from "./combat-director.routes.js";
import type { RoomFightBridge } from "../services/game/combat-director-session.js";
import { gameInventoryRoutes } from "./game-inventory.routes.js";
import { gameAssetsRoutes } from "./game-assets.routes.js";
import { gameRulesetsRoutes } from "./game-rulesets.routes.js";
import { gameTilePacksRoutes } from "./game-tile-packs.routes.js";
import { gameCreaturePacksRoutes } from "./game-creature-packs.routes.js";
import { gameBoardPacksRoutes } from "./game-board-packs.routes.js";
import { gameWorldsRoutes } from "./game-worlds.routes.js";
import { turnGamesRoutes } from "./turn-games.routes.js";
import { sidecarRoutes } from "./sidecar.routes.js";
import { ttsRoutes } from "./tts.routes.js";
import { audioRoutes } from "./audio.routes.js";
import { speechToTextRoutes } from "./speech-to-text.routes.js";
import { promptOverridesRoutes } from "./prompt-overrides.routes.js";
import { csrfDiagnosticsRoutes } from "./csrf-diagnostics.routes.js";
import { accessStatusRoutes } from "./access-status.routes.js";
import { professorMariWorkspaceRoutes } from "./professor-mari-workspace.routes.js";
import { professorMariQuickRoutes } from "./professor-mari-quick.routes.js";
import { capabilityPackagesRoutes } from "./capability-packages.routes.js";
import { customAgentRepositoriesRoutes } from "./custom-agent-repositories.routes.js";
import { personalExtensionsRoutes } from "./personal-extensions.routes.js";
import { notificationSoundRoutes } from "./notification-sound.routes.js";
import { libraryFoldersRoutes } from "./library-folders.routes.js";
import { androidLocalAuthRoutes } from "../middleware/android-local-auth.js";
import { loginRoutes } from "../middleware/basic-auth.js";
import { multiplayerRoutes } from "./multiplayer.routes.js";
import { MultiplayerService, type MultiplayerGameRuntime } from "../services/multiplayer/service.js";
import { loadMultiplayerTlsOptions, multiplayerAvailable } from "../config/runtime-config.js";
import { getHostCapabilities } from "../platform/host.js";

export async function registerRoutes(app: FastifyInstance) {
  // Sibling routes must see the same in-flight generations as the generation plugin.
  if (!app.hasDecorator("activeGenerations")) app.decorate("activeGenerations", new Map());
  if (!app.hasDecorator("activeAgentRuns")) app.decorate("activeAgentRuns", new Map());
  const multiplayer = new MultiplayerService({
    db: app.db,
    available: multiplayerAvailable,
    tls: loadMultiplayerTlsOptions,
    abortGeneration: (chatId) => {
      const active = (
        app as unknown as {
          activeGenerations: Map<string, { abortController: AbortController; agentAbortController?: AbortController }>;
        }
      ).activeGenerations.get(chatId);
      active?.abortController.abort();
      active?.agentAbortController?.abort();
    },
  });
  await multiplayer.initialize();
  app.decorate("multiplayer", multiplayer);
  app.addHook("onClose", () => multiplayer.close());
  await app.register(androidLocalAuthRoutes, { prefix: "/api/android-auth" });
  await app.register(loginRoutes);
  const stopSummaryVectorAutosave = startSummaryVectorAutosave(app.db);
  app.addHook("onClose", () => stopSummaryVectorAutosave());
  await app.register(chatsRoutes, { prefix: "/api/chats" });
  await app.register(advancedMemoryRoutes, { prefix: "/api/chats" });
  await app.register(chatInsightsRoutes, { prefix: "/api/chat-insights" });
  await app.register(chatFoldersRoutes, { prefix: "/api/chat-folders" });
  await app.register(chatPresetsRoutes, { prefix: "/api/chat-presets" });
  await app.register(charactersRoutes, { prefix: "/api/characters" });
  await app.register(lorebooksRoutes, { prefix: "/api/lorebooks" });
  await app.register(promptsRoutes, { prefix: "/api/prompts" });
  await app.register(libraryTrashRoutes, { prefix: "/api/library-trash" });
  await app.register(connectionsRoutes, { prefix: "/api/connections" });
  await app.register(connectionAccountsRoutes, { prefix: "/api/connection-accounts" });
  await app.register(decisionRoutes, { prefix: "/api/decision" });
  await app.register(connectionFoldersRoutes, { prefix: "/api/connection-folders" });
  await app.register(libraryFoldersRoutes, { prefix: "/api/library-folders" });
  await app.register(agentsRoutes, { prefix: "/api/agents" });
  await app.register(utilitySidecarRoutes, { prefix: "/api/utility-sidecar" });
  await app.register(builtinEmbeddingRoutes, { prefix: "/api/builtin-embedding" });
  await app.register(localModelsRoutes, { prefix: "/api/local-models" });
  await app.register(builtinTtsRoutes, { prefix: "/api/builtin-tts" });
  await app.register(customToolsRoutes, { prefix: "/api/custom-tools" });
  await app.register(generateRoutes, {
    prefix: "/api/generate",
    onRunnerReady: (runner: GenerationRunner) => multiplayer.setRunner(runner),
  });
  await app.register(importRoutes, { prefix: "/api/import" });
  await app.register(backgroundsRoutes, { prefix: "/api/backgrounds" });
  await app.register(backgroundWorkRoutes, { prefix: "/api/background-work" });
  await app.register(avatarsRoutes, { prefix: "/api/avatars" });
  await app.register(avatarModelsRoutes, { prefix: "/api/avatar-models" });
  await app.register(avatarClassifyRoutes, { prefix: "/api/avatar-classify" });
  await app.register(avatarGenerationRoutes, { prefix: "/api/avatar-generation" });
  await app.register(spritesRoutes, { prefix: "/api/sprites" });
  await app.register(adminRoutes, { prefix: "/api/admin" });
  await app.register(regexScriptsRoutes, { prefix: "/api/regex-scripts" });
  await app.register(customEmojisRoutes, { prefix: "/api/custom-emojis" });
  await app.register(customStickersRoutes, { prefix: "/api/custom-stickers" });
  await app.register(encounterRoutes, { prefix: "/api/encounter" });
  await app.register(sceneRoutes, { prefix: "/api/scene" });
  await app.register(fontsRoutes, { prefix: "/api/fonts" });
  await app.register(galleryRoutes, { prefix: "/api/gallery" });
  await app.register(globalGalleryRoutes, { prefix: "/api/global-gallery" });
  await app.register(galleryDescriptionsRoutes, { prefix: "/api/gallery-descriptions" });
  await app.register(spotifyAuthRoutes, { prefix: "/api/spotify" });
  await app.register(youtubeRoutes, { prefix: "/api/youtube" });
  await app.register(knowledgeSourcesRoutes, { prefix: "/api/knowledge-sources" });
  await app.register(gifsRoutes, { prefix: "/api/gifs" });
  await app.register(conversationRoutes, { prefix: "/api/conversation" });
  await app.register(backupRoutes, { prefix: "/api/backup" });
  await app.register(translateRoutes, { prefix: "/api/translate" });
  await app.register(hapticRoutes, { prefix: "/api/haptic" });
  await app.register(botBrowserRoutes, { prefix: "/api/bot-browser" });
  await app.register(botBrowserJannyRoutes, { prefix: "/api/bot-browser" });
  await app.register(botBrowserPygmalionRoutes, { prefix: "/api/bot-browser" });
  await app.register(botBrowserWyvernRoutes, { prefix: "/api/bot-browser" });
  await app.register(botBrowserDatacatRoutes, { prefix: "/api/bot-browser" });
  await app.register(updatesRoutes, { prefix: "/api/updates" });
  await app.register(sourceModeRoutes, { prefix: "/api/source-mode" });
  await app.register(desktopChannelRoutes, { prefix: "/api/desktop-channel" });
  await app.register(noticesRoutes, { prefix: "/api/notices" });
  await app.register(docsRoutes, { prefix: "/api/docs" });
  await app.register(uiLanguagesRoutes, { prefix: "/api/ui-languages" });
  await app.register(themesRoutes, { prefix: "/api/themes" });
  await app.register(appSettingsRoutes, { prefix: "/api/app-settings" });
  await app.register(achievementsRoutes, { prefix: "/api/achievements" });
  await app.register(discoveryRoutes, { prefix: "/api/discovery" });
  await app.register(gameRoutes, {
    prefix: "/api/game",
    roomSessions: multiplayer,
    onRoomRuntimeReady: (runtime: MultiplayerGameRuntime) => multiplayer.setGameRuntime(runtime),
  });
  await app.register(multiplayerRoutes, { prefix: "/api/multiplayer", service: multiplayer });
  await app.register(combatDirectorRoutes, {
    prefix: "/api/game/combat/director",
    room: {
      absent: (chatId: string) => multiplayer.fightAbsent(chatId),
      changed: (chatId: string) => multiplayer.gameChanged(chatId),
      ready: (bridge: RoomFightBridge) => multiplayer.setFightBridge(bridge),
    },
  });
  await app.register(gameInventoryRoutes, { prefix: "/api/game/inventory" });
  await app.register(gameAssetsRoutes, { prefix: "/api/game-assets" });
  await app.register(gameRulesetsRoutes, { prefix: "/api/game-rulesets" });
  await app.register(gameTilePacksRoutes, { prefix: "/api/game-tile-packs" });
  await app.register(gameCreaturePacksRoutes, { prefix: "/api/game-tile-packs/creatures" });
  await app.register(gameBoardPacksRoutes, { prefix: "/api/game-tile-packs/boards" });
  await app.register(gameWorldsRoutes, { prefix: "/api/game-worlds" });
  await app.register(turnGamesRoutes, { prefix: "/api/turn-games" });
  await app.register(ttsRoutes, { prefix: "/api/tts" });
  await app.register(audioRoutes, { prefix: "/api/audio" });
  await app.register(speechToTextRoutes, { prefix: "/api/speech-to-text" });
  await app.register(promptOverridesRoutes, { prefix: "/api/prompt-overrides" });
  await app.register(csrfDiagnosticsRoutes, { prefix: "/api/csrf" });
  await app.register(accessStatusRoutes, { prefix: "/api/access" });
  await app.register(professorMariWorkspaceRoutes, { prefix: "/api/professor-mari/workspace" });
  await app.register(professorMariQuickRoutes, { prefix: "/api/professor-mari/quick" });
  await app.register(capabilityPackagesRoutes, { prefix: "/api/capability-packages" });
  await app.register(customAgentRepositoriesRoutes, { prefix: "/api/custom-agent-repositories" });
  await app.register(personalExtensionsRoutes, { prefix: "/api/personal-extensions" });
  await app.register(notificationSoundRoutes, { prefix: "/api/notification-sound" });
  if (getHostCapabilities().localModels) {
    await app.register(sidecarRoutes, { prefix: "/api/sidecar" });
  }
}
