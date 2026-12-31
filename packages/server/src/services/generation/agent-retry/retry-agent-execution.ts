// Retry Agents (#10605): running the retried agents: batches, the manual Illustrator, the Music DJ's Spotify check and
// Lorebook Keeper's history.
import type { DB } from "../../../db/connection.js";
import { logger, logDebugOverride } from "../../../lib/logger.js";
import {
  activeWardrobeReferenceImages,
  customAgentHasCapability,
  type AgentContext,
  type AgentResult,
  type ChatMode,
} from "@marinara-engine/shared";
import {
  AGENT_PHASE_MAX_CONCURRENT_GROUPS,
  getAgentBatchLane,
  normalizeAgentMaxParallelJobs,
  orderAgentsForBatch,
  settleAgentJobsWithConcurrencyLimit,
  shouldUseToolsDuringAgentExecution,
  type ResolvedAgent,
} from "../../agents/agent-pipeline.js";
import { executeAgent, executeAgentBatch } from "../../agents/agent-executor.js";
import { createAgentConcurrencyLimiter } from "../../agents/agent-concurrency.js";
import { createAgentsStorage } from "../../storage/agents.storage.js";
import { createCharactersStorage } from "../../storage/characters.storage.js";
import { createConnectionsStorage } from "../../storage/connections.storage.js";
import type {
  IllustratorChatCharacterReference,
  IllustratorPersonaReference,
} from "../../image/illustrator-references.js";
import { createCharacterGalleryStorage } from "../../storage/character-gallery.storage.js";
import { createPersonaGalleryStorage } from "../../storage/persona-gallery.storage.js";
import { textRewriteChangesEngineText, textRewriteDropsProtectedMarkup } from "../text-rewrite-safety.js";
import {
  appendTrackerLorebookBatchContextKey,
  applyTrackerLorebookContextPolicy,
  getTrackerAgentTypes,
} from "../tracker-agent-context.js";
import {
  IMAGE_MODEL_PICTURES_MEMORY_KEY,
  WRITER_REFERENCE_MEMORY_KEY,
  collectIllustratorPictureMemory,
  readWriterReferenceNames,
  resolveWriterImageConnection,
  writerVisionKey,
} from "../../image/writer-reference-pictures.js";
import { offeredClipSkipsPicture } from "../../video/roleplay-illustrator-clips.js";
import { readIllustratorImageAppearanceOverride } from "../../image/character-prompts.js";
import { createLorebooksStorage } from "../../storage/lorebooks.storage.js";
import type { LorebookEntry } from "@marinara-engine/shared";
import { parseJsonField } from "../../../routes/generate/generate-route-utils.js";
import {
  getLorebookKeeperBackfillTargets,
  getLorebookNamingScheme,
  loadLorebookKeeperExistingEntries,
  persistLorebookKeeperUpdates,
} from "../../../routes/generate/lorebook-keeper-utils.js";
import { isAgentWriteApprovalEnvelope } from "../../../routes/generate/agent-write-approval.js";
import { isDebugAgentsEnabled } from "../../../config/runtime-config.js";
import { prepareCapabilityAgentContexts } from "../../capability-packages/capability-agent-runtime.service.js";
import {
  explicitlyRequestsTextRewrite,
  isBuiltInTextRewriteAgentType,
  mergePairedBuiltInRewriteAgents,
  sharesBuiltInRewriteRequest,
} from "../prose-guardian-settings.js";
import {
  resolveIllustratorImageConnectionId,
  resolveIllustratorPromptStyle,
} from "../illustrator-background-generation.js";
import {
  runManualIllustratorRequest,
  resolveManualIllustratorCastNames,
  writeManualIllustratorPromptPlan,
} from "../illustrator-manual-prompt-generation.js";
import {
  readSpotifyPlaybackTrackUri,
  readSpotifyStringField,
  readSpotifyTrackUris,
  type SpotifyRuntimeAgent,
} from "../spotify-agent-runtime.js";
import {
  personaFieldsOrNull,
  type ResolvedRetryAgent,
  markRetryLorebookResultForApproval,
} from "./retry-agent-resolution.js";
import { resolveLorebookKeeperRetryAnchor } from "./retry-agent-context.js";
import { resolveImagePromptWriterInstructions } from "../image-prompt-instructions.js";

async function resolveManualIllustratorStyleInstruction(args: {
  db: DB;
  chatMode: unknown;
  chatMeta: Record<string, unknown>;
  conns: ReturnType<typeof createConnectionsStorage>;
  illustratorAgent: ResolvedAgent;
}): Promise<string> {
  return (
    await resolveIllustratorPromptStyle({
      db: args.db,
      connections: args.conns,
      illustratorAgent: args.illustratorAgent,
      chatMode: args.chatMode,
      chatMetadata: args.chatMeta,
    })
  ).styleInstruction;
}

export async function executeManualIllustratorPromptRequest(args: {
  db: DB;
  chat: any;
  chatMeta: Record<string, unknown>;
  conns: ReturnType<typeof createConnectionsStorage>;
  illustratorEntry: ResolvedRetryAgent;
  agentContext: AgentContext;
  debugMode: boolean;
  /** Scene guidance typed after /illustrate template=…, depicted by the selected Prompt Mode's writer. */
  request?: string;
  /** The people /illustrate characters="…" picked: the picture's cast, as for [illustrate: characters="…"]. */
  characterNames?: string[];
  pictureMemory: RetryPictureMemory;
}): Promise<AgentResult> {
  const startedAt = Date.now();
  try {
    const cachedStyleInstruction = args.agentContext.memory._illustratorImageStyleInstruction;
    const styleInstruction =
      typeof cachedStyleInstruction === "string"
        ? cachedStyleInstruction
        : await resolveManualIllustratorStyleInstruction({
            db: args.db,
            chatMode: args.chat.mode,
            chatMeta: args.chatMeta,
            conns: args.conns,
            illustratorAgent: args.illustratorEntry.resolved,
          });
    const imageConnectionId = resolveIllustratorImageConnectionId(
      args.chat.mode,
      args.chatMeta,
      args.illustratorEntry.resolved.settings.imageConnectionId,
    );
    let imageConnection = imageConnectionId ? await args.conns.getById(imageConnectionId).catch(() => null) : null;
    imageConnection ??= await args.conns.getDefaultForImageGeneration().catch(() => null);
    const pictureMemory = await args.pictureMemory(args.illustratorEntry, imageConnection);
    const writesFor =
      imageConnection &&
      (await resolveWriterImageConnection({
        connections: args.conns,
        imageConnection,
        chatMeta: args.chatMeta,
        agentSettings: args.illustratorEntry.resolved.settings,
      }));
    // Caption rules and appearance reference come from the retry setup's memory, as in the generate route.
    return await runManualIllustratorRequest({
      illustratorAgent: args.illustratorEntry.resolved,
      context: { ...args.agentContext, memory: { ...args.agentContext.memory, ...pictureMemory } },
      styleInstruction,
      imagePromptInstructions: resolveImagePromptWriterInstructions(writesFor) ?? undefined,
      request: args.request,
      // Pictures and clips / Clips only: the planner may ask for a clip, as the Illustrator agent can.
      videoOffer:
        args.agentContext.memory._generatedVideos && typeof args.agentContext.memory._generatedVideos === "object"
          ? (args.agentContext.memory._generatedVideos as Parameters<
              typeof writeManualIllustratorPromptPlan
            >[0]["videoOffer"])
          : null,
      signal: args.agentContext.signal,
      debugLog: (message, ...values) => logDebugOverride(args.debugMode || isDebugAgentsEnabled(), message, ...values),
      // The writer already followed the style profile, so the image step doesn't append its text again.
      data: {
        _styleProfileInstructionApplied: true,
        ...(args.characterNames?.length
          ? {
              characters: resolveManualIllustratorCastNames(args.agentContext, args.characterNames),
              pickedCharacters: args.characterNames,
            }
          : {}),
      },
    });
  } catch (error) {
    return {
      agentId: args.illustratorEntry.resolved.id,
      agentType: "illustrator",
      type: "image_prompt",
      data: null,
      tokensUsed: 0,
      durationMs: Date.now() - startedAt,
      success: false,
      error: error instanceof Error ? error.message : "Manual Illustrator prompt generation failed",
    };
  }
}

/**
 * Who a re-run Illustrator can show, for its picture references and its clips alike: the chat's characters, a
 * character used as the user, and the persona, read from the agent context.
 */
type ImageConnectionArg = Parameters<typeof collectIllustratorPictureMemory>[0]["imageConnection"];
type RetryPictureMemory = (
  entry: ResolvedRetryAgent,
  imageConnection: ImageConnectionArg | null,
) => Promise<Record<string, unknown>>;

/** The retried turn's activated entries that carry pictures, re-read from storage (the scan stores ids only). */
export async function retryLorebookImageEntries(
  agentContext: AgentContext,
  lorebooksStore: ReturnType<typeof createLorebooksStorage>,
) {
  return (
    await Promise.all(
      (agentContext.activatedLorebookEntries ?? []).map((entry) => lorebooksStore.getEntry(entry.id).catch(() => null)),
    )
  ).flatMap((row) => {
    const entry = row as unknown as LorebookEntry | null;
    return entry?.images?.length ? [{ ...entry, images: entry.images }] : [];
  });
}

/** What the Illustrator's writer reads about pictures for a retry or a Gallery illustration, routed like a chat run. */
export function retryIllustratorPictureMemory(args: {
  db: DB;
  chat: any;
  chatId: string;
  chatMeta: Record<string, unknown>;
  conns: ReturnType<typeof createConnectionsStorage>;
  chars: ReturnType<typeof createCharactersStorage>;
  agentContext: AgentContext;
}): RetryPictureMemory {
  return async (entry, imageConnection) => {
    if (entry.resolved.type !== "illustrator" || !imageConnection) return {};
    const connectionId = entry.resolved.connectionId;
    const writerConnection = connectionId ? await args.conns.getById(connectionId).catch(() => null) : null;
    return collectIllustratorPictureMemory({
      agentSettings: entry.resolved.settings,
      chatMeta: args.chatMeta,
      imageConnection,
      connections: args.conns,
      writer: {
        visionKey: writerVisionKey(connectionId, entry.agentModel),
        connectionId: connectionId ?? "",
        imageInput: (writerConnection as { imageInput?: string | null } | null)?.imageInput,
      },
      namedCards: readWriterReferenceNames(args.agentContext.memory),
      // Only /illustrate characters="…" names cards here, and it draws nobody else.
      onlyNamedCards: readWriterReferenceNames(args.agentContext.memory).length > 0,
      mapsLocation: !!args.agentContext.currentLocation,
      describesClip: offeredClipSkipsPicture(args.agentContext.memory._generatedVideos, args.chatMeta),
      lorebookImageEntries: () => retryLorebookImageEntries(args.agentContext, createLorebooksStorage(args.db)),
      cast: await retryIllustratorClipCast(args.agentContext, args.chars, args.chatId),
      references: {
        charactersStore: args.chars,
        chatScope:
          args.chat.mode === "roleplay"
            ? {
                chatId: args.chatId,
                characterIds: parseJsonField<string[]>(args.chat.characterIds, []),
                getById: args.chars.getById,
              }
            : undefined,
        // Conversation chats have no chatScope: the chat's own rows, so the writer sees the wardrobe this chat wears.
        chatProjection: { chatId: args.chatId, getById: args.chars.getById },
        characterGallery: createCharacterGalleryStorage(args.db),
        personaGallery: createPersonaGalleryStorage(args.db),
      },
    });
  };
}

export async function retryIllustratorClipCast(
  agentContext: AgentContext,
  chars: ReturnType<typeof createCharactersStorage>,
  chatId: string,
): Promise<{ chatCharacters: IllustratorChatCharacterReference[]; persona: IllustratorPersonaReference | null }> {
  const identityId =
    typeof agentContext.memory._userIdentityId === "string" ? agentContext.memory._userIdentityId : null;
  const identitySource =
    agentContext.memory._userIdentitySource === "persona" || agentContext.memory._userIdentitySource === "character"
      ? agentContext.memory._userIdentitySource
      : null;
  const avatarPath =
    typeof agentContext.memory._personaAvatarPath === "string" ? agentContext.memory._personaAvatarPath : null;
  const chatCharacters: IllustratorChatCharacterReference[] = agentContext.characters.map((character) => ({
    id: character.id,
    name: character.name,
    appearance: character.appearance,
    appearanceOverride: readIllustratorImageAppearanceOverride(agentContext.memory, character.id),
  }));
  if (
    identitySource === "character" &&
    identityId &&
    agentContext.persona &&
    !chatCharacters.some((character) => character.id === identityId)
  ) {
    chatCharacters.push({
      id: identityId,
      name: agentContext.persona.name,
      avatarPath,
      appearance: agentContext.persona.appearance,
      appearanceOverride: readIllustratorImageAppearanceOverride(agentContext.memory, identityId),
    });
  }
  const personaRow = identitySource === "persona" && identityId ? await chars.getPersona(identityId, chatId) : null;
  const personaFields = personaFieldsOrNull(personaRow);
  const persona: IllustratorPersonaReference | null =
    identitySource === "persona" && identityId && agentContext.persona
      ? {
          id: identityId,
          name: agentContext.persona.name,
          avatarPath: typeof personaFields?.avatarPath === "string" ? personaFields.avatarPath : avatarPath,
          appearance: agentContext.persona.appearance,
          appearanceOverride:
            typeof agentContext.memory._personaImageAppearanceOverride === "string" &&
            agentContext.memory._personaImageAppearanceOverride.trim()
              ? agentContext.memory._personaImageAppearanceOverride.trim()
              : null,
          characterSheetImageId:
            typeof personaFields?.characterSheetImageId === "string" ? personaFields.characterSheetImageId : null,
          useCharacterSheetAsReference: personaFields?.useCharacterSheetAsReference === true,
          nameAliases: agentContext.persona.nameAliases ?? [],
          wardrobeImages: personaRow ? activeWardrobeReferenceImages(personaRow.data) : [],
        }
      : null;
  return { chatCharacters, persona };
}

const retryProviderIds = new WeakMap<object, number>();
let nextRetryProviderId = 0;

function retryProviderKey(provider: unknown): string {
  if ((typeof provider !== "object" && typeof provider !== "function") || provider === null) {
    return `primitive:${String(provider)}`;
  }
  let id = retryProviderIds.get(provider);
  if (id === undefined) {
    id = nextRetryProviderId++;
    retryProviderIds.set(provider, id);
  }
  return `provider:${id}`;
}

async function executeSpotifyRetryToolJson(
  entry: ResolvedRetryAgent,
  name: string,
  args: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  if (!entry.resolved.toolContext) return { error: "Spotify tool context is unavailable." };
  const raw = await entry.resolved.toolContext.executeToolCall({
    id: `spotify-retry-${name}-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    type: "function",
    function: {
      name,
      arguments: JSON.stringify(args),
    },
  });
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : { raw };
  } catch {
    return { raw };
  }
}

function getSpotifyTracks(data: Record<string, unknown>): Array<{ uri: string; name: string; artist: string }> {
  const tracks = Array.isArray(data.tracks) ? data.tracks : [];
  return tracks
    .map((track) => {
      if (!track || typeof track !== "object") return null;
      const record = track as Record<string, unknown>;
      const uri = typeof record.uri === "string" ? record.uri : "";
      if (!uri.startsWith("spotify:track:")) return null;
      return {
        uri,
        name: typeof record.name === "string" ? record.name : "Unknown track",
        artist: typeof record.artist === "string" ? record.artist : "",
      };
    })
    .filter((track): track is { uri: string; name: string; artist: string } => track !== null);
}

function buildSpotifyRetryQuery(result: AgentResult, context: AgentContext): { query: string; mood: string } {
  const mood = readSpotifyStringField(result.data, "mood");
  const searchQuery = readSpotifyStringField(result.data, "searchQuery");
  const scene = typeof context.mainResponse === "string" ? context.mainResponse.replace(/\[[^\]]+\]/g, " ") : "";
  const compactScene = scene.replace(/\s+/g, " ").trim().slice(0, 600);
  return {
    query: [searchQuery, mood, compactScene].filter(Boolean).join(" "),
    mood,
  };
}

function isBlockingSpotifyRetryToolError(error: string | null | undefined): error is string {
  return (
    !!error && /(not configured|not connected|token|scope|premium|active spotify device|playback failed)/i.test(error)
  );
}

async function applyDeterministicSpotifyRetryFallback(args: {
  entry: ResolvedRetryAgent;
  result: AgentResult;
  context: AgentContext;
  constraints: Record<string, unknown>;
}): Promise<AgentResult> {
  const { entry, result, context, constraints } = args;
  if (!entry.resolved.toolContext) {
    return { ...result, success: false, error: "Spotify tool context is unavailable." };
  }

  const { query, mood } = buildSpotifyRetryQuery(result, context);
  const current = await executeSpotifyRetryToolJson(entry, "spotify_get_current_playback", {});
  const currentUri = readSpotifyPlaybackTrackUri(current) ?? "";

  const artist = typeof constraints.artist === "string" ? constraints.artist.trim() : "";
  const sourceType = typeof constraints.sourceType === "string" ? constraints.sourceType : "liked";
  const playlistId =
    typeof constraints.playlistId === "string" && constraints.playlistId.trim()
      ? constraints.playlistId.trim()
      : sourceType === "playlist"
        ? ""
        : "liked";

  let sourceResult: Record<string, unknown>;
  if (artist) {
    sourceResult = await executeSpotifyRetryToolJson(entry, "spotify_search", {
      query: [`artist:"${artist}"`, query || mood || "instrumental scene music"].filter(Boolean).join(" "),
      limit: 20,
    });
  } else {
    sourceResult = await executeSpotifyRetryToolJson(entry, "spotify_get_playlist_tracks", {
      playlistId: playlistId || "liked",
      query: query || mood || "scene instrumental",
      mood: mood || undefined,
      candidateLimit: 40,
    });
  }

  const tracks = getSpotifyTracks(sourceResult);
  if (tracks.length === 0) {
    const sourceError = typeof sourceResult.error === "string" ? sourceResult.error : "No Spotify candidates found.";
    return { ...result, success: false, error: sourceError };
  }

  const picked = tracks.find((track) => track.uri !== currentUri) ?? tracks[0]!;
  const play = await executeSpotifyRetryToolJson(entry, "spotify_play", {
    uri: picked.uri,
    reason: "Manual Music DJ Spotify retry fallback",
  });
  if (play.applied !== true) {
    const playError = typeof play.error === "string" ? play.error : "Spotify play did not apply playback.";
    return { ...result, success: false, error: playError };
  }
  const playbackPending = play.playbackPending === true;
  const playedUri = readSpotifyPlaybackTrackUri(play);
  if (!playbackPending && playedUri !== picked.uri) {
    return {
      ...result,
      success: false,
      error: "Spotify accepted the retry, but the active track did not change to the selected song.",
    };
  }
  const repeatState = readSpotifyStringField(play, "repeatState") || readSpotifyStringField(play, "repeat");
  if (!playbackPending && repeatState && repeatState !== "track") {
    return {
      ...result,
      success: false,
      error: `Spotify accepted the retry, but repeat-track did not stick (current repeat: ${repeatState}).`,
    };
  }

  return {
    ...result,
    success: true,
    error: null,
    data: {
      action: "play",
      mood: mood || null,
      searchQuery: query || null,
      trackUris: [picked.uri],
      trackNames: [`${picked.name}${picked.artist ? ` — ${picked.artist}` : ""}`],
      volume: null,
      deterministicFallbackApplied: true,
      repeat: play.repeat ?? null,
      repeatState: repeatState || null,
      currentUri: playedUri ?? null,
      device: readSpotifyStringField(play, "device") || null,
      display: readSpotifyStringField(play, "display") || null,
      playbackPending,
    },
  };
}

export async function validateSpotifyRetryPlayback(
  entry: ResolvedRetryAgent,
  result: AgentResult,
  context: AgentContext,
): Promise<AgentResult> {
  if (entry.resolved.type !== "spotify") return result;
  if (result.type !== "spotify_control") return result;
  const spotifyAgent = entry.resolved as SpotifyRuntimeAgent;
  const spotifyToolError = spotifyAgent.__spotifyToolError;
  if (isBlockingSpotifyRetryToolError(spotifyToolError)) {
    return { ...result, success: false, error: spotifyToolError };
  }

  const constraints =
    context.memory._spotifyDjConstraints && typeof context.memory._spotifyDjConstraints === "object"
      ? (context.memory._spotifyDjConstraints as Record<string, unknown>)
      : {};
  const forceFreshPick = constraints.manualRetry === true || constraints.forceFreshPick === true;
  if (!forceFreshPick) return result;

  const toolCalls = spotifyAgent.__spotifyToolCalls;
  const spotifyPlayCalled = toolCalls instanceof Set && toolCalls.has("spotify_play");
  const spotifyPlayApplied = spotifyAgent.__spotifyPlayApplied === true;
  const spotifyPlayError = spotifyAgent.__spotifyPlayError;
  const spotifyPlayUris = Array.isArray(spotifyAgent.__spotifyPlayUris) ? spotifyAgent.__spotifyPlayUris : [];
  const spotifyPlayUri = spotifyPlayUris.length === 1 ? spotifyPlayUris[0] : null;
  const spotifyPlayIsSingleTrack = !!spotifyPlayUri && spotifyPlayUri.startsWith("spotify:track:");
  const currentBeforePlay = spotifyAgent.__spotifyCurrentBeforePlayUri;
  const currentAfterPlay = spotifyAgent.__spotifyCurrentAfterPlayUri;
  const repeatAfterPlay = spotifyAgent.__spotifyRepeatAfterPlayState;
  const playbackPending = spotifyAgent.__spotifyPlaybackPending === true;
  if (constraints.mode !== "game" && spotifyPlayCalled && spotifyPlayApplied) {
    return result;
  }

  if (
    spotifyPlayCalled &&
    spotifyPlayApplied &&
    spotifyPlayIsSingleTrack &&
    currentBeforePlay !== spotifyPlayUri &&
    currentAfterPlay === spotifyPlayUri &&
    (!repeatAfterPlay || repeatAfterPlay === "track")
  ) {
    return result;
  }

  if (spotifyPlayCalled && spotifyPlayApplied && playbackPending) {
    return {
      ...result,
      success: true,
      error: null,
      data:
        result.data && typeof result.data === "object"
          ? {
              ...(result.data as Record<string, unknown>),
              playbackPending: true,
              toolPlaybackApplied: true,
              currentUri: currentAfterPlay ?? null,
              repeatState: repeatAfterPlay || null,
            }
          : {
              action: "play",
              trackUris: spotifyPlayUris,
              playbackPending: true,
              toolPlaybackApplied: true,
              currentUri: currentAfterPlay ?? null,
              repeatState: repeatAfterPlay || null,
            },
    };
  }

  if (spotifyPlayCalled && spotifyPlayApplied) {
    return applyDeterministicSpotifyRetryFallback({ entry, result, context, constraints });
  }

  const uris = readSpotifyTrackUris(result.data);
  const requestedTrackUri = uris.find((uri) => uri.startsWith("spotify:track:")) ?? null;
  if (!spotifyPlayCalled && result.success && requestedTrackUri && entry.resolved.toolContext) {
    const fallbackResult = await entry.resolved.toolContext.executeToolCall({
      id: `spotify-retry-fallback-${Date.now()}`,
      type: "function",
      function: {
        name: "spotify_play",
        arguments: JSON.stringify({
          uri: requestedTrackUri,
          reason: "Manual Music DJ Spotify retry fallback",
        }),
      },
    });
    try {
      const parsed = JSON.parse(fallbackResult) as Record<string, unknown>;
      if (parsed.applied === true) {
        const fallbackCurrentBefore = spotifyAgent.__spotifyCurrentBeforePlayUri;
        const fallbackPlayedUri = readSpotifyPlaybackTrackUri(parsed);
        const fallbackRepeatState =
          readSpotifyStringField(parsed, "repeatState") || readSpotifyStringField(parsed, "repeat");
        const fallbackPlaybackPending = parsed.playbackPending === true;
        if (
          !fallbackPlaybackPending &&
          (fallbackCurrentBefore === requestedTrackUri ||
            fallbackPlayedUri !== requestedTrackUri ||
            (fallbackRepeatState && fallbackRepeatState !== "track"))
        ) {
          return applyDeterministicSpotifyRetryFallback({ entry, result, context, constraints });
        }
        return {
          ...result,
          data:
            result.data && typeof result.data === "object"
              ? {
                  ...(result.data as Record<string, unknown>),
                  toolFallbackApplied: true,
                  currentUri: fallbackPlayedUri,
                  repeatState: fallbackRepeatState || null,
                  playbackPending: fallbackPlaybackPending,
                }
              : {
                  action: "play",
                  trackUris: [requestedTrackUri],
                  toolFallbackApplied: true,
                  currentUri: fallbackPlayedUri,
                  repeatState: fallbackRepeatState || null,
                  playbackPending: fallbackPlaybackPending,
                },
        };
      }
      if (typeof parsed.error === "string") {
        return { ...result, success: false, error: parsed.error };
      }
    } catch {
      // Fall through to explicit failure below.
    }
  }

  if (!spotifyPlayCalled) {
    return applyDeterministicSpotifyRetryFallback({ entry, result, context, constraints });
  }

  return {
    ...result,
    success: false,
    error:
      typeof spotifyPlayError === "string" && spotifyPlayError.trim()
        ? spotifyPlayError
        : "Music DJ Spotify retry finished without applying spotify_play.",
  };
}

function isImagePromptRetryAgent(entry: ResolvedRetryAgent): boolean {
  return (
    entry.resolved.type === "illustrator" ||
    (entry.resolved.isCustomAgent === true &&
      customAgentHasCapability(entry.resolved.settings, "trigger_image_generation"))
  );
}

async function resolveRetryImagePromptContext(args: {
  entry: ResolvedRetryAgent;
  context: AgentContext;
  conns?: ReturnType<typeof createConnectionsStorage>;
  chatMode?: ChatMode;
  chatMeta?: Record<string, unknown>;
  pictureMemory?: RetryPictureMemory;
}): Promise<AgentContext> {
  const memory = { ...args.context.memory };
  delete memory._imagePromptInstructions;
  delete memory[WRITER_REFERENCE_MEMORY_KEY];
  delete memory[IMAGE_MODEL_PICTURES_MEMORY_KEY];

  if (!args.conns || !args.chatMode || !args.chatMeta) {
    return { ...args.context, memory };
  }

  const imageConnectionId =
    args.entry.resolved.type === "illustrator"
      ? resolveIllustratorImageConnectionId(
          args.chatMode,
          args.chatMeta,
          args.entry.resolved.settings.imageConnectionId,
        )
      : typeof args.entry.resolved.settings.imageConnectionId === "string"
        ? args.entry.resolved.settings.imageConnectionId.trim()
        : "";
  let imageConnection = imageConnectionId ? await args.conns.getById(imageConnectionId).catch(() => null) : null;
  imageConnection ??= await args.conns.getDefaultForImageGeneration().catch(() => null);
  const writesFor =
    imageConnection &&
    (await resolveWriterImageConnection({
      connections: args.conns,
      imageConnection,
      chatMeta: args.chatMeta,
      agentSettings: args.entry.resolved.settings,
      usesChatSettings: args.entry.resolved.type === "illustrator",
    }));
  const imagePromptInstructions = resolveImagePromptWriterInstructions(writesFor);
  if (imagePromptInstructions) memory._imagePromptInstructions = imagePromptInstructions;
  Object.assign(memory, await args.pictureMemory?.(args.entry, imageConnection));
  return { ...args.context, memory };
}

/** What a retried text rewrite does to `currentText`. The rewrite chain and the apply step must agree.
 *  `engineScenes` is set for a game reply: the scenes it shows as written. */
export function readRetryTextRewrite(
  result: AgentResult,
  currentText: string | null | undefined,
  engineScenes: readonly string[] | null = null,
) {
  const rewriteData = result.data as Record<string, unknown>;
  const editedText = typeof rewriteData.editedText === "string" ? rewriteData.editedText : "";
  const changes = Array.isArray(rewriteData.changes)
    ? (rewriteData.changes as Array<{ description: string }>)
    : [{ description: "Rewrote the assistant response." }];
  const editNeededValue = rewriteData.editNeeded;
  const strictEditNeeded = isBuiltInTextRewriteAgentType(result.agentType);
  const rewriteAllowed =
    editNeededValue === false ? false : strictEditNeeded ? explicitlyRequestsTextRewrite(editNeededValue) : true;
  const droppedProtectedMarkup =
    (strictEditNeeded && textRewriteDropsProtectedMarkup(currentText, editedText)) ||
    // A game reply keeps what the Engine wrote into it, as a rewrite after a turn does.
    (engineScenes !== null && textRewriteChangesEngineText(currentText, editedText, engineScenes));
  const changedMessage =
    rewriteAllowed && !droppedProtectedMarkup && editedText.trim().length > 0 && editedText !== currentText;
  return { editedText, changes, strictEditNeeded, droppedProtectedMarkup, changedMessage };
}

export async function executeRetryBatches(
  agentContext: AgentContext,
  resolvedAgents: ResolvedRetryAgent[],
  preGenerationContext?: AgentContext | null,
  conns?: ReturnType<typeof createConnectionsStorage>,
  chatMode?: ChatMode,
  chatMeta?: Record<string, unknown>,
  customLorebookReadBehindContexts: ReadonlyMap<string, AgentContext> = new Map(),
  preparedCapabilityContexts: Map<string, AgentContext> = new Map(),
  agentMainResponse?: string,
  engineScenes: readonly string[] | null = null,
  pictureMemory?: RetryPictureMemory,
) {
  const retryAgents = mergeRetryPairedBuiltInRewriteAgents(resolvedAgents);
  const effectiveChatMode: ChatMode = chatMode ?? (agentContext.chatMode as ChatMode);
  const attachLorebooksToTrackers = effectiveChatMode === "roleplay" && chatMeta?.attachLorebooksToTrackers === true;
  const trackerAgentTypes = getTrackerAgentTypes();
  const providerModelGroups = new Map<
    string,
    { agents: ResolvedRetryAgent[]; provider: any; model: string; context: AgentContext; maxParallelJobs: number }
  >();
  const connectionLimits = new Map<string, number>();

  // Agents read the retried reply with its whispers (#7430); rewrite agents still edit its public text.
  const agentFacingContext =
    agentMainResponse === undefined ? agentContext : { ...agentContext, mainResponse: agentMainResponse };
  for (const entry of orderAgentsForBatch(retryAgents, (agent) => agent.resolved.type)) {
    const lane = getAgentBatchLane(entry.resolved);
    const phaseContext =
      preGenerationContext && entry.resolved.phase === "pre_generation"
        ? preGenerationContext
        : lane === "rewrite"
          ? agentContext
          : agentFacingContext;
    const baseContext = customLorebookReadBehindContexts.get(entry.resolved.id) ?? phaseContext;
    const isTracker = trackerAgentTypes.has(entry.resolved.type);
    const context = applyTrackerLorebookContextPolicy({
      context: baseContext,
      chatMode: effectiveChatMode,
      isTracker,
      attachLorebooksToTrackers,
    });
    const baseContextKind = customLorebookReadBehindContexts.has(entry.resolved.id)
      ? `read-behind:${entry.resolved.batchContextKey ?? entry.resolved.id}`
      : baseContext === preGenerationContext
        ? "pre_generation"
        : "default";
    const contextKind =
      effectiveChatMode === "roleplay" && isTracker
        ? appendTrackerLorebookBatchContextKey(baseContextKind, attachLorebooksToTrackers)
        : baseContextKind;
    const connectionKey = retryProviderKey(entry.agentProvider);
    const maxParallelJobs = normalizeAgentMaxParallelJobs(entry.resolved.maxParallelJobs);
    connectionLimits.set(
      connectionKey,
      Math.min(connectionLimits.get(connectionKey) ?? maxParallelJobs, maxParallelJobs),
    );
    // Rewrite agents all edit the same reply, so they form one chain whatever their connection.
    const key =
      lane === "rewrite" ? `rewrite::${contextKind}` : `${connectionKey}::${entry.agentModel}::${contextKind}::${lane}`;
    if (!providerModelGroups.has(key)) {
      providerModelGroups.set(key, {
        agents: [],
        provider: entry.agentProvider,
        model: entry.agentModel,
        context,
        maxParallelJobs,
      });
    } else {
      const group = providerModelGroups.get(key)!;
      group.maxParallelJobs = Math.max(group.maxParallelJobs, maxParallelJobs);
    }
    providerModelGroups.get(key)!.agents.push(entry);
  }

  const isRewriteChain = (group: { agents: ResolvedRetryAgent[] }) =>
    getAgentBatchLane(group.agents[0]!.resolved) === "rewrite";
  const jobGroups = [...providerModelGroups.values()].flatMap((group) => {
    const jobCount = Math.min(normalizeAgentMaxParallelJobs(group.maxParallelJobs), group.agents.length);
    if (jobCount <= 1 || isRewriteChain(group)) return [group];
    const chunks = Array.from({ length: jobCount }, () => [] as ResolvedRetryAgent[]);
    for (let index = 0; index < group.agents.length; index++) {
      chunks[index % jobCount]!.push(group.agents[index]!);
    }
    return chunks
      .filter((agents) => agents.length > 0)
      .map((agents) => ({
        ...group,
        agents,
      }));
  });

  if (jobGroups.length > AGENT_PHASE_MAX_CONCURRENT_GROUPS) {
    logger.warn(
      "[retry-agents] Limiting %d job groups to %d concurrent agent request group(s)",
      jobGroups.length,
      AGENT_PHASE_MAX_CONCURRENT_GROUPS,
    );
  }

  const results: AgentResult[] = [];
  // Like a fresh reply, each connection runs at most its Max Parallel Agent Jobs requests at once.
  const connectionLimiters = new Map(
    [...connectionLimits].map(([key, limit]) => [
      key,
      createAgentConcurrencyLimiter(agentContext.sequentialExecution ? 1 : limit),
    ]),
  );
  const groupSettled = await settleAgentJobsWithConcurrencyLimit(
    jobGroups,
    agentContext.sequentialExecution ? 1 : AGENT_PHASE_MAX_CONCURRENT_GROUPS,
    async function runGroup(group: (typeof jobGroups)[number]): Promise<AgentResult[]> {
      if (isRewriteChain(group) && group.agents.length > 1) {
        // As after a fresh reply, each rewrite agent edits the text the one before it left.
        // Run side by side, they all started from the same text and the last one erased the others.
        const chainResults: AgentResult[] = [];
        let mainResponse = group.context.mainResponse;
        for (const entry of group.agents) {
          const entryResults = await runGroup({
            ...group,
            agents: [entry],
            provider: entry.agentProvider,
            model: entry.agentModel,
            context: { ...group.context, mainResponse },
          });
          for (const result of entryResults) {
            if (result.success && result.type === "text_rewrite" && result.data && typeof result.data === "object") {
              const rewrite = readRetryTextRewrite(result, mainResponse, engineScenes);
              if (rewrite.changedMessage) mainResponse = rewrite.editedText;
            }
          }
          chainResults.push(...entryResults);
        }
        return chainResults;
      }

      const runProviderJob = connectionLimiters.get(retryProviderKey(group.provider))!;
      const groupAgents = group.agents.map((agent) => agent.resolved);
      const preparedGroupContext = await prepareCapabilityAgentContexts(groupAgents, group.context);
      for (const agent of groupAgents) preparedCapabilityContexts.set(agent.id, preparedGroupContext);

      const toolAgents = group.agents.filter((agent) => shouldUseToolsDuringAgentExecution(agent.resolved));
      const batchAgents = group.agents.filter((agent) => !shouldUseToolsDuringAgentExecution(agent.resolved));
      const imagePromptAgents = batchAgents.filter(isImagePromptRetryAgent);
      const regularBatchAgents = batchAgents.filter((agent) => !isImagePromptRetryAgent(agent));
      const groupResults: AgentResult[] = [];

      if (regularBatchAgents.length > 0) {
        const configs = regularBatchAgents.map((agent) => agent.resolved);
        const batchResults = await executeAgentBatch(
          configs,
          preparedGroupContext,
          group.provider,
          group.model,
          undefined,
          runProviderJob,
        );
        for (const result of batchResults) {
          const entry = regularBatchAgents.find(
            (agent) => agent.resolved.id === result.agentId || agent.resolved.type === result.agentType,
          );
          groupResults.push(
            entry?.resolved.type === "spotify"
              ? await validateSpotifyRetryPlayback(entry, result, preparedGroupContext)
              : result,
          );
        }
      }

      for (const entry of imagePromptAgents) {
        const imagePromptContext = await resolveRetryImagePromptContext({
          entry,
          context: preparedGroupContext,
          conns,
          chatMode,
          chatMeta,
          pictureMemory,
        });
        groupResults.push(
          await runProviderJob(() =>
            executeAgent(entry.resolved, imagePromptContext, group.provider, group.model, entry.resolved.toolContext),
          ),
        );
      }

      for (const entry of toolAgents) {
        const toolContext = isImagePromptRetryAgent(entry)
          ? await resolveRetryImagePromptContext({
              entry,
              context: preparedGroupContext,
              conns,
              chatMode,
              chatMeta,
              pictureMemory,
            })
          : preparedGroupContext;
        const result = await runProviderJob(() =>
          executeAgent(entry.resolved, toolContext, group.provider, group.model, entry.resolved.toolContext),
        );
        groupResults.push(await validateSpotifyRetryPlayback(entry, result, preparedGroupContext));
      }

      return groupResults;
    },
  );

  for (const outcome of groupSettled) {
    if (outcome.status === "fulfilled") {
      results.push(...outcome.value);
    } else {
      logger.error(outcome.reason, "[retry-agents] Group failed");
    }
  }

  return results;
}

function mergeRetryPairedBuiltInRewriteAgents(entries: ResolvedRetryAgent[]): ResolvedRetryAgent[] {
  const builtInRewriteEntries = entries.filter((entry) => sharesBuiltInRewriteRequest(entry.resolved));
  if (builtInRewriteEntries.length <= 1) return entries;

  const firstMergeIndex = Math.min(...builtInRewriteEntries.map((entry) => entries.indexOf(entry)));
  const mergedResolved = mergePairedBuiltInRewriteAgents(builtInRewriteEntries.map((entry) => entry.resolved))[0];
  if (!mergedResolved) return entries;
  const mergedEntry: ResolvedRetryAgent = {
    ...builtInRewriteEntries[0]!,
    resolved: mergedResolved,
  };

  const merged: ResolvedRetryAgent[] = [];
  for (let index = 0; index < entries.length; index++) {
    const entry = entries[index]!;
    if (index === firstMergeIndex) merged.push(mergedEntry);
    if (sharesBuiltInRewriteRequest(entry.resolved)) continue;
    merged.push(entry);
  }
  return merged;
}

export async function persistRetryResults(
  agentsStore: ReturnType<typeof createAgentsStorage>,
  chatId: string,
  messageId: string,
  results: AgentResult[],
  messageIdsByAgentId: ReadonlyMap<string, string> = new Map(),
  signal?: AbortSignal,
) {
  for (const result of results) {
    if (signal?.aborted) return;
    if (result.agentType === "illustrator" || result.type === "image_prompt") continue;
    try {
      await agentsStore.saveRun({
        agentConfigId: result.agentId,
        chatId,
        messageId: messageIdsByAgentId.get(result.agentId) ?? messageId,
        result,
      });
    } catch {
      // Non-critical write; keep streaming the rest of the results.
    }
  }
}

export async function executeLorebookKeeperRetries(args: {
  lorebookKeeperAgent: ResolvedRetryAgent;
  baseContext: AgentContext;
  messages: any[];
  readBehindMessages: number;
  lastProcessedMessageId: string | null;
  backfillUnprocessed: boolean;
  lorebooksStore: ReturnType<typeof createLorebooksStorage>;
  chatId: string;
  chatName: string | null | undefined;
  requireApproval: boolean;
  /** Embeds an updated entry again, as generate does. */
  revectorizeEntry: (entry: LorebookEntry) => Promise<void>;
  buildHistoricalContext: (
    base: AgentContext,
    messages: any[],
    targetId: string,
    entries: ResolvedRetryAgent[],
  ) => Promise<AgentContext | null>;
}): Promise<Array<{ messageId: string; swipeIndex: number; result: AgentResult }>> {
  const {
    lorebookKeeperAgent,
    baseContext,
    messages,
    readBehindMessages,
    lastProcessedMessageId,
    backfillUnprocessed,
    lorebooksStore,
    chatId,
    chatName,
    requireApproval,
    revectorizeEntry,
    buildHistoricalContext,
  } = args;

  const eligibleTargets = getLorebookKeeperBackfillTargets(messages, readBehindMessages, lastProcessedMessageId);
  const targets = backfillUnprocessed ? eligibleTargets : eligibleTargets.slice(-1);
  if (targets.length === 0) return [];

  let preferredTargetLorebookId =
    typeof baseContext.memory._lorebookKeeperTargetLorebookId === "string"
      ? (baseContext.memory._lorebookKeeperTargetLorebookId as string)
      : null;

  const results: Array<{ messageId: string; swipeIndex: number; result: AgentResult }> = [];
  for (const target of targets) {
    if (baseContext.signal?.aborted) return results;
    const startedAt = Date.now();
    try {
      const retryContext = await buildHistoricalContext(baseContext, messages, target.id, [lorebookKeeperAgent]);
      if (!retryContext) continue;

      if (preferredTargetLorebookId) {
        retryContext.memory._lorebookKeeperTargetLorebookId = preferredTargetLorebookId;
      }
      const existingEntries = await loadLorebookKeeperExistingEntries(lorebooksStore, preferredTargetLorebookId);
      if (baseContext.signal?.aborted) return results;
      if (existingEntries.length > 0) {
        retryContext.memory._existingLorebookEntries = existingEntries;
      }

      const rawResult = await executeAgent(
        lorebookKeeperAgent.resolved,
        retryContext,
        lorebookKeeperAgent.agentProvider,
        lorebookKeeperAgent.agentModel,
      );
      if (baseContext.signal?.aborted) return results;
      const result = requireApproval
        ? markRetryLorebookResultForApproval({
            result: rawResult,
            chatId,
            chatName,
            agentContext: retryContext,
            resolvedAgents: [lorebookKeeperAgent],
            sourceMessageRefs: [{ id: target.id, swipeIndex: target.activeSwipeIndex ?? 0 }],
          })
        : rawResult;

      if (
        result.success &&
        result.type === "lorebook_update" &&
        result.data &&
        typeof result.data === "object" &&
        !isAgentWriteApprovalEnvelope(result.data)
      ) {
        const lkData = result.data as Record<string, unknown>;
        const updates = (lkData.updates as Array<Record<string, unknown>>) ?? [];
        if (updates.length > 0) {
          if (baseContext.signal?.aborted) return results;
          preferredTargetLorebookId = await persistLorebookKeeperUpdates({
            signal: baseContext.signal,
            lorebooksStore,
            chatId,
            chatName,
            preferredTargetLorebookId,
            writableLorebookIds: retryContext.writableLorebookIds,
            allowTargetRouting: retryContext.memory._lorebookKeeperTargetIsExplicit !== true,
            writableLorebooks: Array.isArray(retryContext.memory._writableLorebooks)
              ? (retryContext.memory._writableLorebooks as Array<{ id: string; name: string }>)
              : undefined,
            lorebookNamingScheme: getLorebookNamingScheme(lorebookKeeperAgent.resolved.settings),
            worldName: retryContext.characters[0]?.world ?? chatName,
            // Anchored for the message-delete lore cascade.
            sourceAgentId: "lorebook-keeper",
            sourceMessageRefs: [{ id: target.id, swipeIndex: target.activeSwipeIndex ?? 0 }],
            updates,
            revectorizeEntry,
          });
          if (baseContext.signal?.aborted) return results;
        }
      }

      if (baseContext.signal?.aborted) return results;
      results.push({ ...resolveLorebookKeeperRetryAnchor(target), result });
    } catch (err) {
      if (baseContext.signal?.aborted) return results;
      logger.error(err, "[retry-agents] Lorebook Keeper retry failed for target message %s", target.id);
      results.push({
        ...resolveLorebookKeeperRetryAnchor(target),
        result: {
          agentId: lorebookKeeperAgent.resolved.id,
          agentType: lorebookKeeperAgent.resolved.type,
          type: "lorebook_update",
          data: null,
          tokensUsed: 0,
          durationMs: Date.now() - startedAt,
          success: false,
          error: err instanceof Error ? err.message : "Lorebook Keeper failed",
        },
      });
    }
  }

  return results;
}
