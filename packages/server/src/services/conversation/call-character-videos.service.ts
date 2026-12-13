import type {
  ConversationCallCharacterVideoClipKind,
  ConversationCallCharacterVideoManifest,
} from "@marinara-engine/shared";
import { getCapabilityService } from "../capability-packages/capability-service-registry.service.js";

type BaseVideoInput = {
  characterId: string;
  characterName: string;
  avatarPath: string | null;
};

interface CharacterVideoService {
  getConversationCallCharacterVideoManifest(input: BaseVideoInput): Promise<ConversationCallCharacterVideoManifest>;
  uploadConversationCallCharacterVideoClip(
    input: BaseVideoInput & {
      buffer: Buffer;
      label?: string | null;
      kind?: ConversationCallCharacterVideoClipKind | null;
    },
  ): Promise<ConversationCallCharacterVideoManifest>;
  updateConversationCallCharacterVideoClipTrim(
    input: BaseVideoInput & {
      kind: ConversationCallCharacterVideoClipKind;
      trimStartSeconds?: unknown;
      trimEndSeconds?: unknown;
    },
  ): Promise<ConversationCallCharacterVideoManifest>;
  updateConversationCallCustomVideoClipTrim(
    input: BaseVideoInput & { clipId: string; trimStartSeconds?: unknown; trimEndSeconds?: unknown },
  ): Promise<ConversationCallCharacterVideoManifest>;
  deleteConversationCallCharacterVideoClip(
    input: BaseVideoInput & { kind: ConversationCallCharacterVideoClipKind },
  ): Promise<boolean>;
  deleteConversationCallCustomVideoClip(input: BaseVideoInput & { clipId: string }): Promise<boolean>;
}

const provider = () => getCapabilityService<CharacterVideoService>("conversation-calls:character-videos");

function matchesNamedError(value: unknown, name: string): boolean {
  return value instanceof Error && value.name === name;
}

export class ConversationCallVideoGenerationInProgressError extends Error {
  readonly name = "ConversationCallVideoGenerationInProgressError";
  static [Symbol.hasInstance](value: unknown) {
    return matchesNamedError(value, "ConversationCallVideoGenerationInProgressError");
  }
}

export class ConversationCallVideoClipNotFoundError extends Error {
  readonly name = "ConversationCallVideoClipNotFoundError";
  static [Symbol.hasInstance](value: unknown) {
    return matchesNamedError(value, "ConversationCallVideoClipNotFoundError");
  }
}

export class ConversationCallVideoClipTrimError extends Error {
  readonly name = "ConversationCallVideoClipTrimError";
  static [Symbol.hasInstance](value: unknown) {
    return matchesNamedError(value, "ConversationCallVideoClipTrimError");
  }
}

export class ConversationCallVideoClipAvatarMismatchError extends Error {
  readonly name = "ConversationCallVideoClipAvatarMismatchError";
  static [Symbol.hasInstance](value: unknown) {
    return matchesNamedError(value, "ConversationCallVideoClipAvatarMismatchError");
  }
}

export class ConversationCallVideoClipUploadError extends Error {
  readonly name = "ConversationCallVideoClipUploadError";
  static [Symbol.hasInstance](value: unknown) {
    return matchesNamedError(value, "ConversationCallVideoClipUploadError");
  }
}

function requireProvider(): CharacterVideoService {
  const service = provider();
  if (!service) throw new Error("Calls is not installed or active");
  return service;
}

export async function getConversationCallCharacterVideoManifest(
  input: BaseVideoInput,
): Promise<ConversationCallCharacterVideoManifest> {
  return (
    (await provider()?.getConversationCallCharacterVideoManifest(input)) ?? {
      characterId: input.characterId,
      characterName: input.characterName,
      sourceAvatarPath: input.avatarPath,
      generating: false,
      updatedAt: null,
      clips: [],
      customClips: [],
    }
  );
}

export function uploadConversationCallCharacterVideoClip(
  input: BaseVideoInput & {
    buffer: Buffer;
    label?: string | null;
    kind?: ConversationCallCharacterVideoClipKind | null;
  },
) {
  return requireProvider().uploadConversationCallCharacterVideoClip(input);
}

export function updateConversationCallCharacterVideoClipTrim(
  input: BaseVideoInput & {
    kind: ConversationCallCharacterVideoClipKind;
    trimStartSeconds?: unknown;
    trimEndSeconds?: unknown;
  },
) {
  return requireProvider().updateConversationCallCharacterVideoClipTrim(input);
}

export function updateConversationCallCustomVideoClipTrim(
  input: BaseVideoInput & { clipId: string; trimStartSeconds?: unknown; trimEndSeconds?: unknown },
) {
  return requireProvider().updateConversationCallCustomVideoClipTrim(input);
}

export function deleteConversationCallCharacterVideoClip(
  input: BaseVideoInput & { kind: ConversationCallCharacterVideoClipKind },
) {
  return requireProvider().deleteConversationCallCharacterVideoClip(input);
}

export function deleteConversationCallCustomVideoClip(input: BaseVideoInput & { clipId: string }) {
  return requireProvider().deleteConversationCallCustomVideoClip(input);
}
