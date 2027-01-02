import {
  AUDIO_SOURCE_OPTIONS,
  chatRequestBaseUrl,
  IMAGE_GENERATION_SOURCES,
  inferImageSource,
  inferVideoSource,
  isNanoGptBaseUrl,
  listsVoicesPerModel,
  ttsSourceProfileOf,
  VIDEO_GENERATION_SOURCES,
  type TTSConfigResponse,
  type TTSVoicesResponse,
} from "@marinara-engine/shared";
import type { CreateConnectionPayload } from "../hooks/use-connections";
import { i18n } from "../localization/i18n";
import { api } from "./api-client";
import {
  IMAGE_VENDOR,
  MEDIA_BACKENDS,
  OWN_SPEECH_SERVER,
  SPEECH_SOURCE,
  VIDEO_SOURCE_VENDOR,
} from "../components/modals/create-connection/shared";

type MediaSourceRow = {
  provider?: string | null;
  imageGenerationSource?: string | null;
  imageService?: string | null;
  videoGenerationSource?: string | null;
  videoService?: string | null;
  model?: string | null;
  baseUrl?: string | null;
};

export function rowUsesMediaSource(row: MediaSourceRow, source: string) {
  return (
    (row.provider === "image_generation" &&
      (row.imageGenerationSource || row.imageService || inferImageSource(row.model ?? "", row.baseUrl ?? "")) ===
        source) ||
    (row.provider === "video_generation" &&
      (row.videoGenerationSource || row.videoService || inferVideoSource(row.model ?? "", row.baseUrl ?? "")) ===
        source)
  );
}

export type MediaKind = "image" | "video" | "audio";

/** The media sources an account's provider can drive for one kind, its own first. */
export function mediaSources(provider: string, kind: MediaKind): string[] {
  if (kind === "audio")
    return [
      SPEECH_SOURCE[provider as keyof typeof SPEECH_SOURCE] ??
        MEDIA_BACKENDS.find((backend) => backend.id === `audio:${provider}`)?.source,
    ].filter((source): source is string => !!source);
  if (kind === "image")
    return [
      ...Object.entries(IMAGE_VENDOR)
        .filter(([, vendor]) => vendor === provider)
        .map(([source]) => source),
      ...MEDIA_BACKENDS.filter((backend) => backend.source === provider && backend.image).map(
        (backend) => backend.source,
      ),
      ...(provider === "custom" ? ["openai"] : []),
    ];
  return [
    ...Object.entries(VIDEO_SOURCE_VENDOR)
      .filter(([, vendor]) => vendor === provider)
      .map(([source]) => source),
    ...MEDIA_BACKENDS.filter((backend) => backend.source === provider && backend.video).map(
      (backend) => backend.source,
    ),
  ];
}

type Account = { id: string; provider: string; baseUrl?: string | null };
type Row = MediaSourceRow & {
  id: string;
  accountId?: string | null;
  audioSource?: string | null;
  audioVoice?: string | null;
};

/**
 * The voice a voice row's service lists for its model, or for another `model` the row does not hold yet: `current` when
 * it is one of them, else the first. Empty for a listed model that has no voices to choose from, as some of OpenRouter's
 * do. When the service does not list the model, `unlisted` or null.
 */
async function listedVoice(id: string, options: { model?: string; current?: string | null; unlisted?: string }) {
  const { model, current, unlisted } = options;
  const query = `connectionId=${encodeURIComponent(id)}${model ? `&model=${encodeURIComponent(model)}` : ""}`;
  const { voices, fromProvider } = await api.get<TTSVoicesResponse>(`/tts/voices?${query}`);
  return (current && voices.includes(current) ? current : voices[0]) ?? (fromProvider ? "" : (unlisted ?? null));
}

/**
 * Saves the first voice a voice row's service lists for its model and returns it ("" when the model needs none). When
 * the service does not list the model, the row gets `unlisted`, or stays without a voice (null).
 */
export async function saveFirstVoice(
  id: string,
  updateRow: (data: { id: string; audioVoice: string }) => Promise<unknown>,
  unlisted?: string,
) {
  const voice = await listedVoice(id, { unlisted });
  if (voice) await updateRow({ id, audioVoice: voice });
  return voice;
}

type VoiceFields = Pick<Row, "model" | "baseUrl" | "audioSource" | "audioVoice">;

/**
 * The voice to save with an edited voice Model. NanoGPT's and OpenRouter's voices belong to one model, so a Model moved
 * to another one keeps its voice only when that model has it, and otherwise gets that model's first (#11364). A voice
 * the person picked in the same edit stays, as does the voice of every other service. Throws when the list does not load.
 */
export async function voiceForEditedModel({
  saved,
  edited,
}: {
  saved: VoiceFields & { id: string };
  edited: VoiceFields;
}): Promise<string | null> {
  const voice = edited.audioVoice || null;
  const model = edited.model?.trim();
  if (!model || model === saved.model?.trim() || (voice?.trim() && voice !== saved.audioVoice)) return voice;
  if (saved.audioSource !== "openai" || edited.audioSource !== "openai") return voice;
  // As on the server (`resolveAudioConfig`), a Model with no address speaks at the voice settings' OpenAI address,
  // unless the settings keep a profile for the Model itself.
  let settingsAddress = "";
  if (!saved.baseUrl || !edited.baseUrl) {
    const settings = await api.get<TTSConfigResponse>("/tts/config");
    if (!settings.connectionProfiles[saved.id]) settingsAddress = ttsSourceProfileOf(settings, "openai")?.baseUrl ?? "";
  }
  if (![saved, edited].every((row) => listsVoicesPerModel(row.baseUrl || settingsAddress))) return voice;
  // As in Add connection, a typed model NanoGPT does not list speaks with "alloy".
  const unlisted = isNanoGptBaseUrl(edited.baseUrl || settingsAddress) ? "alloy" : undefined;
  return (await listedVoice(saved.id, { model, current: voice, unlisted })) || null;
}

/**
 * The image, video or voice row that runs one catalog model of an account: an existing one, else a
 * new row under the account. Undefined when the account's provider drives no source of that kind.
 */
export async function mediaRowFor(
  kind: MediaKind,
  account: Account,
  model: string,
  name: string | undefined,
  rows: readonly Row[],
  createRow: (data: CreateConnectionPayload) => Promise<unknown>,
  updateRow: Parameters<typeof saveFirstVoice>[1],
  deleteRow: (id: string) => Promise<unknown>,
  /** A media account's provider is just "image_generation"; the Add flow knows its backend and passes it. */
  knownSource?: string,
): Promise<string | undefined> {
  const source = knownSource ?? mediaSources(account.provider, kind)[0];
  if (!source) return undefined;
  const provider = kind === "image" ? "image_generation" : kind === "video" ? "video_generation" : "audio";
  const existing = rows.find(
    (row) =>
      row.provider === provider &&
      row.accountId === account.id &&
      (row.model ?? "") === model &&
      (kind === "audio" ? row.audioSource === source : rowUsesMediaSource(row, source)),
  );
  // NanoGPT, OpenRouter and Mistral speak through the "openai" source at their own address, with their own voices (#11356).
  const borrowsSource = kind === "audio" && source !== account.provider;
  // Without a voice of its own the Model could not speak, so it is not handed out for Voice.
  const giveVoice = async (id: string) => {
    if ((await saveFirstVoice(id, updateRow)) === null) throw new Error(i18n.t("connections.add.mediaCreateFailed"));
  };
  if (existing) {
    if (borrowsSource && !existing.audioVoice?.trim()) await giveVoice(existing.id);
    return existing.id;
  }
  const sourceDef = (kind === "image" ? IMAGE_GENERATION_SOURCES : VIDEO_GENERATION_SOURCES).find(
    (candidate) => candidate.id === source,
  );
  // A chat account's full "/chat/completions" address is not this row's address: it gets the part before it (#10193).
  const accountBaseUrl = chatRequestBaseUrl(account.provider, account.baseUrl ?? "");
  // Voices of the "openai" source speak where their account's list came from; OpenAI's own address stops speaking.
  const baseUrl =
    (kind === "audio" && source === "openai") ||
    account.provider === "custom" ||
    account.provider === "linkapi" ||
    // The Own speech server's "openai" source names its protocol, not an account of its own.
    MEDIA_BACKENDS.some((backend) => backend.source === source && backend.id !== OWN_SPEECH_SERVER)
      ? accountBaseUrl
      : (sourceDef?.defaultBaseUrl ??
        AUDIO_SOURCE_OPTIONS.find((option) => option.id === source)?.defaultBaseUrl ??
        accountBaseUrl);
  const voice = borrowsSource ? undefined : AUDIO_SOURCE_OPTIONS.find((option) => option.id === source)?.defaultVoice;
  const created = (await createRow({
    // A media server's Model can run without an ID; it is named after its service then.
    name: name ?? (model || sourceDef?.name || source),
    provider,
    apiKey: "",
    accountId: account.id,
    baseUrl,
    model,
    ...(kind === "image" ? { imageGenerationSource: source, imageService: source } : {}),
    ...(kind === "video" ? { videoGenerationSource: source, videoService: source } : {}),
    ...(kind === "audio" ? { audioSource: source, ...(voice ? { audioVoice: voice } : {}) } : {}),
  } as CreateConnectionPayload)) as { id?: string };
  if (borrowsSource && created.id) {
    try {
      await giveVoice(created.id);
    } catch (error) {
      await deleteRow(created.id).catch(() => undefined);
      throw error;
    }
  }
  return created.id;
}
