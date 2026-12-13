/**
 * The built-in voice models' catalog lookups and voice names, with no Node module: which files a model needs, and
 * whether a voice or a blend of voices ("af_bella:60+am_puck:40") belongs to a model. `builtin-tts.service.ts`
 * downloads and runs the models, and re-exports `normalizeBuiltinTtsVoice` and `builtinTtsVoiceModel`.
 */
import {
  BUILTIN_TTS_MODELS,
  BUILTIN_TTS_VOICES,
  type BuiltinTtsFile,
  type BuiltinTtsModelId,
  type BuiltinTtsModelInfo,
} from "@marinara-engine/shared";

export function modelInfo(id: BuiltinTtsModelId): BuiltinTtsModelInfo {
  return BUILTIN_TTS_MODELS.find((model) => model.id === id)!;
}

/** Every file a model needs: its own and its voices'. */
export function modelFiles(id: BuiltinTtsModelId): BuiltinTtsFile[] {
  const voices = BUILTIN_TTS_VOICES.filter((voice) => voice.model === id).map((voice) => ({
    path: id === "kokoro-82m" ? `voices/${voice.id}.bin` : `voice_styles/${voice.id.replace(/^st_/, "")}.json`,
    bytes: voice.bytes,
    sha256: voice.sha256,
  }));
  return [...modelInfo(id).files, ...voices];
}

export function isModelId(value: unknown): value is BuiltinTtsModelId {
  return BUILTIN_TTS_MODELS.some((model) => model.id === value);
}

/**
 * A voice of one model is one id ("af_heart", "st_F1") or a blend of up to four ("af_bella:60+am_puck:40"),
 * weights 1-100. Returns the canonical form, or null when it is not a voice of that model.
 */
export function normalizeBuiltinTtsVoice(spec: string, model: BuiltinTtsModelId): string | null {
  const ids = new Set(BUILTIN_TTS_VOICES.filter((voice) => voice.model === model).map((voice) => voice.id));
  const parts = spec
    .split("+")
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0 || parts.length > 4) return null;
  const parsed: Array<{ id: string; weight: number }> = [];
  for (const part of parts) {
    const [id = "", weight] = part.split(":");
    if (!ids.has(id)) return null;
    const value = weight === undefined ? 100 : Math.round(Number(weight));
    if (!Number.isFinite(value) || value < 1 || value > 100) return null;
    parsed.push({ id, weight: value });
  }
  if (parsed.length === 1) return parsed[0]!.id;
  return parsed.map((part) => `${part.id}:${part.weight}`).join("+");
}

/** The model a voice belongs to (the first voice of a blend), or null. */
export function builtinTtsVoiceModel(spec: string): BuiltinTtsModelId | null {
  const first = spec.split("+")[0]?.split(":")[0]?.trim() ?? "";
  return BUILTIN_TTS_VOICES.find((voice) => voice.id === first)?.model ?? null;
}
