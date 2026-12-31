import { DEFAULT_IMAGE_STYLE_PROFILES, findImageStyleProfile } from "../constants/image-style-profiles.js";
import type { ImageGenerationDefaultsProfile } from "../types/image-generation-defaults.js";
import type {
  ImagePromptKind,
  ImagePromptMode,
  ImageStyleProfile,
  ImageStyleProfileSettings,
} from "../types/image-style-profile.js";

export interface CompiledImagePrompt {
  prompt: string;
  negativePrompt: string;
  profile: ImageStyleProfile;
  diagnostics: {
    removedPositiveDuplicates: string[];
    removedNegativeDuplicates: string[];
    movedNegativeFragments: string[];
  };
}

export interface CompileImagePromptInput {
  kind: ImagePromptKind;
  prompt: string;
  /** Additional provider-visible prompt text used only to suppress exact repeated inputs. */
  dedupeAgainstPrompt?: string | null;
  negativePrompt?: string | null;
  styleProfiles: ImageStyleProfileSettings;
  styleProfileId?: string | null;
  imageDefaults?: ImageGenerationDefaultsProfile | null;
  generatedStyle?: string | null;
  userPositive?: string | null;
  userNegative?: string | null;
  hardNegative?: string | null;
  /** Apply the selected grammar to generated prose that is normally preserved for review/readability. */
  applyPromptModeToSourcePrompt?: boolean;
  /**
   * Keep `prompt` as the user wrote it: split and de-duplicated like the rest, but never distilled down to the visual
   * phrases the compiler recognises. For a lead the user saved as a Prompt Override (#10752).
   */
  preserveSourcePrompt?: boolean;
  /**
   * Suppress appending the profile's raw styleText to the prompt. Used when the
   * style is already conveyed another way (e.g. fed to the prompt-building LLM
   * as guidance), so it is not duplicated verbatim into the final image prompt.
   */
  omitProfileStyleText?: boolean;
  /**
   * Suppress generic per-kind composition tags when a dedicated prompt template
   * already owns layout and framing (for example Comic Page versus Illustration).
   */
  omitProfileSubjectTags?: boolean;
}

/**
 * NovelAI's image models are trained on Danbooru tags, so every NovelAI prompt is written in a tag grammar. A
 * profile written for prose (Natural or Hybrid, the default Auto among them) is used as Danbooru on a NovelAI
 * connection; Off still sends the text exactly as written, and tag profiles are kept as they are.
 */
export function resolveImagePromptModeForService(promptMode: ImagePromptMode, service: unknown): ImagePromptMode {
  if (!isTagPromptImageService(service)) return promptMode;
  return promptMode === "natural" || promptMode === "hybrid" ? "danbooru" : promptMode;
}

/** The profile as a connection on `service` uses it: see resolveImagePromptModeForService. */
export function resolveImageStyleProfileForService(profile: ImageStyleProfile, service: unknown): ImageStyleProfile {
  const promptMode = resolveImagePromptModeForService(profile.promptMode, service);
  return promptMode === profile.promptMode ? profile : { ...profile, promptMode };
}

/** True for an image service whose models are prompted with Danbooru tags (NovelAI). */
export function isTagPromptImageService(service: unknown): boolean {
  return typeof service === "string" && service.trim().toLowerCase() === "novelai";
}

/** What an image prompt writer is told when its picture is drawn by NovelAI. */
export const NOVELAI_TAG_PROMPT_INSTRUCTION =
  "The image model is NovelAI, which is trained on Danbooru tags. Write every image prompt and negative prompt as lowercase, comma-separated Danbooru-style tags, never as sentences: the subject count (1girl, 2boys, no humans), then appearance, clothing, expression, pose and action, setting, lighting, and camera or composition tags.";

/**
 * The active profile's Style text for a prompt writer to follow. Empty when the profile has
 * none, or for the built-in Auto sentence, which only asks to infer a style. Style text a user
 * writes into Auto or a clone of it is guidance like any other (#7357).
 */
export function resolveImageStyleGuidanceText(
  styleProfiles: ImageStyleProfileSettings,
  styleProfileId?: string | null,
): string {
  const profile = findImageStyleProfile(styleProfiles, styleProfileId || styleProfiles.defaultProfileId);
  return isBuiltInAutoStyleInstruction(profile) ? "" : (profile.styleText?.trim() ?? "");
}

/**
 * Remove each sentence of `guidance` that a prompt writer copied word for word into `text`
 * (#7357), ignoring case and punctuation. Run it on the writer's own output only, before
 * configured text such as positive tags or appearance notes is added. Only guidance written as
 * a sentence counts: it ends with . ! or ? and has at least four words between commas, so tag
 * lists and tag phrases such as "masterpiece, best quality" are never removed. If the writer's
 * text was nothing but copied guidance, it comes back unchanged rather than leaving no subject;
 * pass `allowEmpty` for an optional field such as the JSON "style", which may come back empty.
 * ponytail: shorter or unpunctuated instructions are kept even when copied; telling them from
 * tags would need a grammar check.
 */
export function removeCopiedPromptGuidance(
  text: string,
  guidance: ReadonlyArray<string | null | undefined>,
  { allowEmpty = false, promptMode }: { allowEmpty?: boolean; promptMode?: ImageStyleProfile["promptMode"] } = {},
): string {
  if (promptMode === "off") return text;
  const tokens = Array.from(text.matchAll(/[\p{L}\p{N}]+/gu), (match) => ({
    word: match[0].toLowerCase(),
    start: match.index,
    end: match.index + match[0].length,
  }));
  const spans: Array<[number, number]> = [];
  // Only sentence ends split guidance; a line break inside a sentence is just a space.
  for (const piece of guidance.flatMap((value) => (value ?? "").split(/(?<=[.!?])\s+/u))) {
    const sentence = piece.trim();
    const isProse =
      /[.!?]$/u.test(sentence) &&
      sentence.split(/[,;:]/u).some((part) => (part.match(/[\p{L}\p{N}]+/gu)?.length ?? 0) >= 4);
    if (!isProse) continue;
    const words = (sentence.match(/[\p{L}\p{N}]+/gu) ?? []).map((word) => word.toLowerCase());
    for (let index = 0; index + words.length <= tokens.length; index += 1) {
      if (!words.every((word, offset) => tokens[index + offset]!.word === word)) continue;
      const last = tokens[index + words.length - 1]!;
      spans.push([tokens[index]!.start, /[.!?]/u.test(text[last.end] ?? "") ? last.end + 1 : last.end]);
      index += words.length - 1;
    }
  }
  if (spans.length === 0) return text;
  let result = "";
  let cursor = 0;
  for (const [start, end] of spans.sort((a, b) => a[0] - b[0])) {
    if (start < cursor) continue;
    result += text.slice(cursor, start);
    cursor = end;
  }
  result += text.slice(cursor);
  // Drop the empty list items and stray spaces the removal left; split instead of a regex so long
  // runs of whitespace can't make it slow.
  const tidy = result
    .split("\n")
    .map((line) =>
      line
        .split(",")
        .map((part) => part.trim().replace(/ {2,}/gu, " "))
        .filter(Boolean)
        .join(", "),
    )
    .join("\n")
    .replace(/\n{3,}/gu, "\n\n")
    .trim();
  return tidy || (allowEmpty ? "" : text);
}

/**
 * Guidance block appended to an image prompt-builder's system prompt so the
 * generated prompt reflects the configured style instead of having the raw
 * style text pasted verbatim into the final prompt.
 */
export function formatImageStylePromptGuidance(styleText: string): string {
  const trimmed = styleText.trim();
  if (!trimmed) return "";
  return `\n\nVisual style guidance: compose the image prompt so it naturally reflects this style: ${trimmed}. Weave the style into the description; do not copy this guidance verbatim into your output.`;
}

/**
 * The built-in Auto profile's Style text asks a prompt writer to infer a style; it is never
 * image-model prompt text. Style text a user writes into Auto, or a clone of it, still applies.
 */
const AUTO_STYLE_INSTRUCTION =
  DEFAULT_IMAGE_STYLE_PROFILES.find((profile) => profile.id === "auto")?.styleText.trim() ?? "";

/** Whether a profile's Style text is that built-in sentence, so nobody chose a style in words. */
export function isBuiltInAutoStyleText(styleText: string): boolean {
  return styleText.trim() === AUTO_STYLE_INSTRUCTION;
}

function isBuiltInAutoStyleInstruction(profile: ImageStyleProfile): boolean {
  return profile.baseStyle === "auto" && isBuiltInAutoStyleText(profile.styleText);
}

export function compileImagePrompt(input: CompileImagePromptInput): CompiledImagePrompt {
  const profile = resolveImageStyleProfileForService(
    findImageStyleProfile(
      input.styleProfiles,
      input.styleProfileId || input.imageDefaults?.styleProfileId || input.styleProfiles.defaultProfileId,
    ),
    input.imageDefaults?.service,
  );
  if (profile.promptMode === "off") {
    // Assemble whole sources before any fragment parsing, cleanup, or duplicate comparison.
    const profileStyleText =
      input.omitProfileStyleText || input.generatedStyle || isBuiltInAutoStyleInstruction(profile)
        ? ""
        : profile.styleText;
    return {
      prompt: [
        imagePromptPrefixFromDefaults(input.imageDefaults),
        profile.positiveTags,
        input.omitProfileSubjectTags ? "" : profile.subjectTags[input.kind],
        profileStyleText,
        input.generatedStyle,
        input.prompt,
        input.userPositive,
      ]
        .filter(Boolean)
        .join(", "),
      negativePrompt: [
        imageNegativePromptPrefixFromDefaults(input.imageDefaults),
        profile.negativeTags,
        input.negativePrompt,
        input.userNegative,
        input.hardNegative,
      ]
        .filter(Boolean)
        .join(", "),
      profile,
      diagnostics: {
        removedPositiveDuplicates: [],
        removedNegativeDuplicates: [],
        movedNegativeFragments: [],
      },
    };
  }
  const initial = compileImagePromptPass(input, profile, false, false);
  const generatedStyle = input.generatedStyle?.trim() ?? "";
  const userPositive = input.userPositive?.trim() ?? "";
  if (!generatedStyle && !userPositive) return initial;

  // Only trust deduplication after transformation and compaction. If they removed the
  // source copy, rebuild with explicit inputs protected from the compacting budget.
  const { fragmentMode } = resolveImagePromptCompilationMode(input, initial.profile);
  const providerVisiblePrompt = [initial.prompt, input.dedupeAgainstPrompt].filter(Boolean).join("\n");
  const protectGeneratedStyle =
    Boolean(generatedStyle) &&
    !promptContainsPositiveNormalizedValue(providerVisiblePrompt, generatedStyle, fragmentMode);
  const protectUserPositive =
    Boolean(userPositive) && !promptContainsPositiveNormalizedValue(providerVisiblePrompt, userPositive, fragmentMode);
  if (!protectGeneratedStyle && !protectUserPositive) return initial;

  return compileImagePromptPass(input, profile, protectGeneratedStyle, protectUserPositive);
}

function compileImagePromptPass(
  input: CompileImagePromptInput,
  profile: ImageStyleProfile,
  protectGeneratedStyle: boolean,
  protectUserPositive: boolean,
): CompiledImagePrompt {
  const promptMode = profile.promptMode;
  const positiveDiagnostics: string[] = [];
  const negativeDiagnostics: string[] = [];
  const movedNegativeFragments: string[] = [];

  const generatedStyle = input.generatedStyle?.trim() ?? "";
  const userPositive = input.userPositive?.trim() ?? "";
  const { preserveGeneratedPrompt, compactPrompt, fragmentMode } = resolveImagePromptCompilationMode(input, profile);
  const duplicateComparisonPrompt = [input.prompt, input.dedupeAgainstPrompt].filter(Boolean).join("\n");
  const generatedStylePart = protectGeneratedStyle
    ? generatedStyle
    : omitPromptValueAlreadyPresent(generatedStyle, duplicateComparisonPrompt, fragmentMode, positiveDiagnostics);
  const userPositivePart = protectUserPositive
    ? userPositive
    : omitPromptValueAlreadyPresent(userPositive, duplicateComparisonPrompt, fragmentMode, positiveDiagnostics);
  const promptPrefix = imagePromptPrefixFromDefaults(input.imageDefaults);
  const negativePromptPrefix = imageNegativePromptPrefixFromDefaults(input.imageDefaults);
  const sourceCueText = [input.prompt, input.userPositive].filter(Boolean).join("\n");
  const sourceCues = compactPrompt ? deriveTaggedSourceCues(sourceCueText) : [];
  const profileSubjectTags = input.omitProfileSubjectTags
    ? ""
    : reconcileProfileSubjectTags(profile.subjectTags[input.kind] ?? "", sourceCues);
  const profileStyleText =
    input.omitProfileStyleText || compactPrompt || generatedStyle || isBuiltInAutoStyleInstruction(profile)
      ? ""
      : profile.styleText;

  const positiveParts = compactPrompt
    ? [
        { value: promptPrefix, sourcePrompt: false, hardPrefix: true },
        // Explicit profile configuration is a provider-facing prefix, even for
        // tagged portrait prompts. Inferred source cues follow, rather than
        // silently replace, the user's configured tags.
        { value: profile.positiveTags, sourcePrompt: false, hardPrefix: true },
        { value: profileSubjectTags, sourcePrompt: false, hardPrefix: true },
        { value: sourceCues.join(", "), sourcePrompt: false },
        {
          value: generatedStylePart,
          sourcePrompt: !protectGeneratedStyle,
          hardPrefix: protectGeneratedStyle,
        },
        { value: input.prompt, sourcePrompt: true },
        {
          value: userPositivePart,
          sourcePrompt: !protectUserPositive,
          hardPrefix: protectUserPositive,
        },
      ]
    : [
        { value: promptPrefix, sourcePrompt: false, hardPrefix: true },
        { value: profile.positiveTags, sourcePrompt: false },
        { value: profileSubjectTags, sourcePrompt: false },
        { value: profileStyleText, sourcePrompt: false },
        { value: generatedStylePart, sourcePrompt: false },
        { value: input.prompt, sourcePrompt: true },
        { value: userPositivePart, sourcePrompt: !protectUserPositive },
      ];
  const negativeParts = [
    negativePromptPrefix,
    profile.negativeTags,
    input.negativePrompt,
    input.userNegative,
    input.hardNegative,
  ];
  const positiveFragments: string[] = [];
  const hardPrefixFragments: string[] = [];
  const negativeFragments: string[] = [];

  for (const part of positiveParts) {
    const reshapeSource = part.sourcePrompt && !preserveGeneratedPrompt;
    if (part.sourcePrompt && input.preserveSourcePrompt === true) {
      (part.hardPrefix ? hardPrefixFragments : positiveFragments).push(
        ...keepSavedPrompt(
          part.value,
          fragmentMode,
          [...hardPrefixFragments, ...positiveFragments],
          profile.rules.dedupeStrength,
          positiveDiagnostics,
        ),
      );
      continue;
    }
    // A scene is not a character profile: distilling keeps only short trait phrases and drops the scene itself,
    // so a background or illustration source is cut into its sentences and clauses instead.
    const sceneSource = input.kind === "background" || input.kind === "illustration";
    const shouldDistill = reshapeSource && !sceneSource;
    const value = reshapeSource && sceneSource ? splitPromptSentences(part.value) : part.value;
    for (const fragment of splitPromptFragments(value, fragmentMode, shouldDistill)) {
      const negative = extractNegativeFragment(fragment);
      if (negative) {
        negativeFragments.push(...splitNegativePromptItems(negative));
        movedNegativeFragments.push(fragment);
      } else if (hasAvoidInstructionPrefix(fragment)) {
        movedNegativeFragments.push(fragment);
      } else {
        const clean = cleanPromptFragment(fragment, promptMode);
        if (part.hardPrefix) {
          hardPrefixFragments.push(clean);
        } else {
          positiveFragments.push(clean);
        }
      }
    }
  }

  for (const part of negativeParts) {
    negativeFragments.push(
      ...splitPromptFragments(part, promptMode)
        .flatMap(splitNegativePromptItems)
        .map((fragment) => cleanPromptFragment(fragment, promptMode)),
    );
  }

  const hardPrefix = dedupeFragments(hardPrefixFragments, profile.rules.dedupeStrength, positiveDiagnostics);
  let positive = dedupeFragments(
    [...hardPrefix, ...positiveFragments],
    profile.rules.dedupeStrength,
    positiveDiagnostics,
  );
  if (positive.length === 0) {
    positive = fallbackPositiveFragments([generatedStylePart, input.prompt, userPositivePart], promptMode);
  }
  const negative = dedupeFragments(negativeFragments, profile.rules.dedupeStrength, negativeDiagnostics);

  return {
    prompt: joinFragments(positive, compactPrompt ? "tagged" : promptMode),
    negativePrompt: joinFragments(negative, "tagged"),
    profile,
    diagnostics: {
      removedPositiveDuplicates: positiveDiagnostics,
      removedNegativeDuplicates: negativeDiagnostics,
      movedNegativeFragments,
    },
  };
}

// A template the user saved goes out whole, with its wording and separators ("No Face on …", "one; two"): it stays
// positive and is not distilled. Only a phrase the prompt already has, such as a style profile tag, is taken out, and
// then the rest is joined like any prompt.
function keepSavedPrompt(
  value: string,
  promptMode: ImageStyleProfile["promptMode"],
  earlier: string[],
  strength: ImageStyleProfile["rules"]["dedupeStrength"],
  diagnostics: string[],
): string[] {
  const asWritten = (text: string) => {
    // A loop, not /[.]+$/: that regex retries from every dot of a long run that doesn't end the text (CodeQL).
    const collapsed = text.replace(/\s+/g, " ").trim();
    let end = collapsed.length;
    while (end > 0 && collapsed[end - 1] === ".") end--;
    return collapsed.slice(0, end).trim();
  };
  const seen = new Set(earlier.map((fragment) => fragmentKey(fragment, strength)).filter(Boolean));
  const fragments = splitPromptFragments(value, promptMode, false, true).map(asWritten).filter(Boolean);
  const kept = fragments.filter((fragment) => {
    const key = fragmentKey(fragment, strength);
    if (!key || !seen.has(key)) return true;
    diagnostics.push(fragment);
    return false;
  });
  if (kept.length < fragments.length) return kept;
  const whole = asWritten(value ?? "");
  return whole ? [whole] : [];
}

function resolveImagePromptCompilationMode(input: CompileImagePromptInput, profile: ImageStyleProfile) {
  const promptMode = profile.promptMode;
  const taggedPromptMode = promptMode === "tagged" || promptMode === "danbooru";
  const applyPromptModeToSourcePrompt = input.applyPromptModeToSourcePrompt === true;
  const preserveGeneratedPrompt =
    input.preserveSourcePrompt === true ||
    (!applyPromptModeToSourcePrompt &&
      ["portrait", "sprite", "illustration", "background", "selfie"].includes(input.kind));
  const compactTags =
    !applyPromptModeToSourcePrompt && !preserveGeneratedPrompt && taggedPromptMode && input.kind !== "avatar";
  const compactVisualPrompt =
    promptMode !== "natural" && profile.baseStyle !== "z_image_turbo" && ["portrait", "sprite"].includes(input.kind);
  const compactPrompt = compactTags || compactVisualPrompt;
  return {
    preserveGeneratedPrompt,
    compactPrompt,
    fragmentMode: compactPrompt ? ("tagged" as const) : promptMode,
  };
}

function omitPromptValueAlreadyPresent(
  value: string,
  prompt: string,
  promptMode: ImageStyleProfile["promptMode"],
  diagnostics: string[],
): string {
  if (!value || !promptContainsPositiveNormalizedValue(prompt, value, promptMode)) return value;
  diagnostics.push(value);
  return "";
}

function promptContainsPositiveNormalizedValue(
  prompt: string,
  value: string,
  promptMode: ImageStyleProfile["promptMode"],
): boolean {
  const normalizedValue = normalizePromptContainmentText(value);
  if (!normalizedValue) return false;
  const positivePrompt = splitPromptFragments(prompt, promptMode)
    .filter((fragment) => !extractNegativeFragment(fragment) && !hasAvoidInstructionPrefix(fragment))
    .join(" ");
  return ` ${normalizePromptContainmentText(positivePrompt)} `.includes(` ${normalizedValue} `);
}

function normalizePromptContainmentText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function fallbackPositiveFragments(
  values: Array<string | null | undefined>,
  promptMode: ImageStyleProfile["promptMode"],
): string[] {
  return values
    .flatMap((value) => splitPromptFragments(value, "natural"))
    .filter((fragment) => !extractNegativeFragment(fragment) && !hasAvoidInstructionPrefix(fragment))
    .map((fragment) => cleanPromptFragment(fragment, promptMode))
    .filter(Boolean);
}

function imagePromptPrefixFromDefaults(defaults: ImageGenerationDefaultsProfile | null | undefined): string {
  if (!defaults) return "";
  if (defaults.service === "automatic1111") return defaults.automatic1111?.promptPrefix ?? "";
  if (defaults.service === "comfyui") return defaults.comfyui?.promptPrefix ?? "";
  if (defaults.service === "novelai") return defaults.novelai?.promptPrefix ?? "";
  return "";
}

function imageNegativePromptPrefixFromDefaults(defaults: ImageGenerationDefaultsProfile | null | undefined): string {
  if (!defaults) return "";
  if (defaults.service === "automatic1111") return defaults.automatic1111?.negativePromptPrefix ?? "";
  if (defaults.service === "comfyui") return defaults.comfyui?.negativePromptPrefix ?? "";
  if (defaults.service === "novelai") return defaults.novelai?.negativePromptPrefix ?? "";
  return "";
}

function splitPromptListItems(value: string): string[] {
  const parts: string[] = [];
  let current = "";
  let parenDepth = 0;
  let bracketDepth = 0;
  let braceDepth = 0;
  let quote: '"' | null = null;
  let escaped = false;

  const pushCurrent = () => {
    const clean = current.trim();
    if (clean) parts.push(clean);
    current = "";
  };

  for (const char of value) {
    if (escaped) {
      current += char;
      escaped = false;
      continue;
    }

    if (char === "\\") {
      current += char;
      escaped = true;
      continue;
    }

    if (quote) {
      current += char;
      if (char === quote) quote = null;
      continue;
    }

    if (char === '"') {
      current += char;
      quote = char;
      continue;
    }

    if (char === "(") parenDepth += 1;
    else if (char === ")" && parenDepth > 0) parenDepth -= 1;
    else if (char === "[") bracketDepth += 1;
    else if (char === "]" && bracketDepth > 0) bracketDepth -= 1;
    else if (char === "{") braceDepth += 1;
    else if (char === "}" && braceDepth > 0) braceDepth -= 1;

    const insideGroup = parenDepth > 0 || bracketDepth > 0 || braceDepth > 0;
    if (!insideGroup && (char === "," || char === ";" || char === "\n")) {
      pushCurrent();
      continue;
    }

    current += char;
  }

  pushCurrent();
  return parts;
}

type NaturalPromptClause = {
  value: string;
  startsAtBoundary: boolean;
};

function splitNaturalPromptClauses(value: string): NaturalPromptClause[] {
  const parts: NaturalPromptClause[] = [];
  let current = "";
  let startsAtBoundary = true;
  let parenDepth = 0;
  let bracketDepth = 0;
  let braceDepth = 0;
  let quote: '"' | null = null;
  let escaped = false;

  const pushCurrent = () => {
    const clean = current.trim();
    if (clean) parts.push({ value: clean, startsAtBoundary });
    current = "";
  };

  for (let index = 0; index < value.length; index += 1) {
    const char = value[index]!;

    if (escaped) {
      current += char;
      escaped = false;
      continue;
    }

    if (char === "\\") {
      current += char;
      escaped = true;
      continue;
    }

    if (quote) {
      current += char;
      if (char === quote) quote = null;
      continue;
    }

    if (char === '"') {
      current += char;
      quote = char;
      continue;
    }

    if (char === "(") parenDepth += 1;
    else if (char === ")" && parenDepth > 0) parenDepth -= 1;
    else if (char === "[") bracketDepth += 1;
    else if (char === "]" && bracketDepth > 0) bracketDepth -= 1;
    else if (char === "{") braceDepth += 1;
    else if (char === "}" && braceDepth > 0) braceDepth -= 1;

    const insideGroup = parenDepth > 0 || bracketDepth > 0 || braceDepth > 0;
    if (!insideGroup && char === "\n") {
      pushCurrent();
      startsAtBoundary = true;
      continue;
    }
    if (!insideGroup && char === ",") {
      const startsNegativeClause = /^\s*(?:avoid|no|without|exclude|do not include|don't include)\b/i.test(
        value.slice(index + 1),
      );
      if (startsNegativeClause) {
        pushCurrent();
        startsAtBoundary = false;
        continue;
      }
    }

    current += char;
  }

  pushCurrent();
  return parts;
}

function isStandaloneNegativeListInstruction(value: string): boolean {
  return /^(?:avoid|exclude|do not include|don't include)\b/i.test(value.trim());
}

function splitStandaloneNegativeInstruction(value: string): string[] {
  const clean = value.trim();
  const match = clean.match(/^(?:avoid|exclude|do not include|don't include)\s+(.+)$/i);
  if (!match?.[1]) return [clean];

  const body = match[1].trim();
  const sentenceBoundary = findTopLevelSentenceBoundary(body);
  const listText = (sentenceBoundary >= 0 ? body.slice(0, sentenceBoundary) : body).replace(/[.!?]+$/g, "").trim();
  const trailingText = sentenceBoundary >= 0 ? body.slice(sentenceBoundary + 1).trim() : "";
  const negativeItems = splitPromptListItems(listText)
    .map((item) => item.replace(/^(?:and|or)\s+/i, "").trim())
    .filter(Boolean)
    .map((item) => `avoid ${item}`);

  return [...negativeItems, ...(trailingText ? [trailingText] : [])];
}

function findTopLevelSentenceBoundary(value: string): number {
  let parenDepth = 0;
  let bracketDepth = 0;
  let braceDepth = 0;
  let quote: '"' | null = null;
  let escaped = false;

  for (let index = 0; index < value.length; index += 1) {
    const char = value[index]!;
    if (escaped) {
      escaped = false;
      continue;
    }
    if (char === "\\") {
      escaped = true;
      continue;
    }
    if (quote) {
      if (char === quote) quote = null;
      continue;
    }
    if (char === '"') {
      quote = char;
      continue;
    }

    if (char === "(") parenDepth += 1;
    else if (char === ")" && parenDepth > 0) parenDepth -= 1;
    else if (char === "[") bracketDepth += 1;
    else if (char === "]" && bracketDepth > 0) bracketDepth -= 1;
    else if (char === "{") braceDepth += 1;
    else if (char === "}" && braceDepth > 0) braceDepth -= 1;

    const insideGroup = parenDepth > 0 || bracketDepth > 0 || braceDepth > 0;
    if (!insideGroup && /[.!?]/.test(char) && (!value[index + 1] || /\s/.test(value[index + 1]!))) {
      // Titles within an exclusion are not sentence ends: "Avoid Dr. Smith's glasses. Red coat".
      if (
        char === "." &&
        /\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|Mt)\.$/i.test(value.slice(Math.max(0, index - 5), index + 1))
      ) {
        continue;
      }
      return index;
    }
  }

  return -1;
}

export function mergeCompiledPromptMeta(
  meta: Record<string, unknown> | undefined,
  compiled: Pick<CompiledImagePrompt, "profile" | "diagnostics">,
): Record<string, unknown> {
  const diagnostics = compiled.diagnostics;
  const removed =
    diagnostics.removedPositiveDuplicates.length +
    diagnostics.removedNegativeDuplicates.length +
    diagnostics.movedNegativeFragments.length;
  return {
    ...(meta ?? {}),
    imageStyleProfileId: compiled.profile.id,
    imageStyleProfileName: compiled.profile.name,
    imagePromptCleanup:
      removed > 0
        ? {
            removedPositiveDuplicates: diagnostics.removedPositiveDuplicates,
            removedNegativeDuplicates: diagnostics.removedNegativeDuplicates,
            movedNegativeFragments: diagnostics.movedNegativeFragments,
          }
        : undefined,
  };
}

function splitPromptFragments(
  value: string | null | undefined,
  promptMode: ImageStyleProfile["promptMode"],
  sourcePrompt = false,
  // A lead the user saved keeps words such as "tags:" or "avoid:"; only generated prompts carry those as labels.
  keepLabels = false,
): string[] {
  const text = (value ?? "").trim();
  if (!text) return [];

  const sentences = text
    .replace(/\r\n?/g, "\n")
    .replace(/[.!?]\s+(?=(?:avoid|no|without|exclude|do not include|don't include)\b)/gi, "\n");
  const normalized = keepLabels
    ? sentences
    : sentences
        .replace(/\b(?:avoid|negative prompt|undesired content)\s*:/gi, "\navoid ")
        .replace(/\b(?:SD|Stable Diffusion)\/Illustrious\s+tags?\s*:/gi, "\n")
        .replace(/\b(?:positive prompt|tags?)\s*:/gi, "\n");

  if (promptMode === "natural") {
    const fragments: string[] = [];
    for (const part of splitNaturalPromptClauses(normalized)) {
      const clean = part.value.trim();
      if (!clean) continue;
      if (!keepLabels && hasAvoidInstructionPrefix(clean)) {
        // Generated prompts use sentence-level avoid lists; inline clauses must retain the
        // one-item negation behavior that keeps following positive descriptors intact.
        const listItems =
          part.startsAtBoundary && isStandaloneNegativeListInstruction(clean)
            ? splitStandaloneNegativeInstruction(clean)
            : splitPromptListItems(clean);
        fragments.push(...listItems);
      } else {
        fragments.push(clean);
      }
    }
    return fragments.flatMap(splitNegativePromptSentence);
  }

  const prepared = sourcePrompt ? distillTaggedPromptSource(normalized) : normalized;

  // "Avoid text, letters, UI." excludes every item: each becomes its own "avoid" fragment, so none is left positive.
  return prepared
    .split("\n")
    .flatMap((line) =>
      isStandaloneNegativeListInstruction(line) ? splitStandaloneNegativeInstruction(line) : splitPromptListItems(line),
    )
    .flatMap(splitNegativePromptSentence);
}

/** One sentence per line, so a tag grammar splits prose at sentence ends as well as at commas. */
function splitPromptSentences(value: string): string {
  return value.replace(/(?<=[.!?])\s+/gu, "\n");
}

function splitNegativePromptSentence(value: string): string[] {
  const fragments: string[] = [];
  while (hasAvoidInstructionPrefix(value)) {
    const boundary = findTopLevelSentenceBoundary(value);
    if (boundary < 0) break;
    fragments.push(value.slice(0, boundary + 1));
    value = value.slice(boundary + 1).trim();
  }
  if (value) fragments.push(value);
  return fragments;
}

function splitNegativePromptItems(value: string): string[] {
  return splitPromptListItems(value);
}

const LABELED_PROMPT_LINE = /^([A-Za-z][A-Za-z ]{1,32}):\s*(.+)$/;

function distillTaggedPromptSource(value: string): string {
  const fragments: string[] = [];
  for (const raw of value.split(/\n+|(?<=[.!?])\s+/g)) {
    let sentence = raw.trim();
    if (!sentence) continue;
    // "Avoid text, letters, UI." excludes every item, not just the first: the rest must not become positive tags.
    if (isStandaloneNegativeListInstruction(sentence)) {
      fragments.push(...splitStandaloneNegativeInstruction(sentence));
      continue;
    }
    const negative = extractNegativeFragment(sentence);
    if (negative) {
      for (const item of splitNegativePromptItems(negative)) {
        const cleanNegative = item.trim();
        if (cleanNegative) fragments.push(`avoid ${cleanNegative}`);
      }
      sentence = stripLeadingNegativeClause(sentence);
      if (!sentence) continue;
    }
    if (hasAvoidInstructionPrefix(sentence)) continue;

    const labeled = sentence.match(LABELED_PROMPT_LINE);
    if (labeled?.[1] && labeled[2]) {
      fragments.push(...distillLabeledPromptValue(labeled[1], labeled[2]));
      continue;
    }

    const clean = sentence
      .replace(/^(?:npc|character)?\s*portrait\s+(?:of|for)\s+[A-Z][\p{L}\p{N}'_-]{0,40}\b\.?/iu, "")
      .replace(/^(?:npc|character)\s+portrait\b\.?/i, "")
      .replace(
        /^(?:create|generate|make|draw|depict|render)\s+(?:an?\s+)?(?:polished\s+)?(?:character\s+)?(?:avatar\s+)?(?:portrait|image|picture|illustration|scene)\s+(?:of|for)?\s*/i,
        "",
      )
      .replace(/\bfor\s+[A-Z][\p{L}\p{N}'_-]{0,40}\b/gu, "")
      .replace(/[.!?]+$/g, "")
      .trim();
    if (!clean) continue;
    const distilled = distillVisualPhrases(clean);
    if (distilled.length > 0) {
      fragments.push(...distilled);
    }
    for (const item of splitPromptListItems(clean)) {
      const cleanItem = item.trim();
      if (hasAvoidInstructionPrefix(cleanItem)) {
        fragments.push(cleanItem);
        continue;
      }
      if (looksLikeNameOnly(cleanItem)) continue;
      if (POSITIVE_NO_TAGS.test(cleanItem)) {
        fragments.push(cleanItem);
        continue;
      }
      const distilledItem = distillVisualPhrases(cleanItem);
      if (distilledItem.length > 0) {
        fragments.push(...distilledItem);
      } else if (shouldKeepTaggedSourceFragment(cleanItem, true) && looksLikeTagPhrase(cleanItem)) {
        fragments.push(cleanItem);
      }
    }
  }
  // A "no X" clause leaves an "avoid X" fragment behind, which must not stand in for the subject: fall back to the
  // source's own wording whenever no positive fragment survived. Label lines were already weighed above, so a
  // fallback that only rescues the subject next to a "no" clause leaves them out (`Name: Kael` stays dropped).
  if (!fragments.some((fragment) => !hasAvoidInstructionPrefix(fragment))) {
    fragments.push(...fallbackTaggedSourceFragments(value, { skipLabeledLines: fragments.length > 0 }));
  }
  return fragments.join(", ");
}

function deriveTaggedSourceCues(value: string): string[] {
  const cues: string[] = [];
  const text = value.toLowerCase();
  const genderCue = deriveGenderCue(text);
  if (genderCue) cues.push(genderCue);
  if (/\bhuman(?:oid)?\s+person\b|\bhuman or humanoid\b/.test(text)) {
    cues.push("human");
  }
  const ageCue = deriveAgeCue(text);
  if (ageCue) cues.push(ageCue);
  return cues;
}

function reconcileProfileSubjectTags(tags: string, sourceCues: string[]): string {
  const genderCue = sourceCues.find((cue) => /^(?:female|male|androgynous)$/.test(cue));
  if (!tags.trim() || !genderCue) return tags;

  return splitPromptListItems(tags)
    .map((tag) => tag.trim())
    .filter(Boolean)
    .flatMap((tag) => reconcileGenderedTag(tag, genderCue))
    .join(", ");
}

function reconcileGenderedTag(tag: string, genderCue: string): string[] {
  const clean = tag.trim();
  const normalized = clean.toLowerCase().replace(/[_-]+/g, " ");
  const isFemale = /^(?:1girl|female|woman|girl|lady)$/.test(normalized);
  const isMale = /^(?:1boy|male|man|boy|gentleman)$/.test(normalized);
  if (genderCue === "female") {
    if (normalized === "1boy") return ["1girl"];
    return isMale ? [] : [clean];
  }
  if (genderCue === "male") {
    if (normalized === "1girl") return ["1boy"];
    return isFemale ? [] : [clean];
  }
  if (isFemale || isMale) return [];
  return [clean];
}

function deriveGenderCue(text: string): string | null {
  if (/\b(?:non[-\s]?binary|enby|androgynous|genderless|agender|they\/them)\b/.test(text)) {
    return "androgynous";
  }

  const subjectWindow = text.slice(0, 480);
  const maleExplicit = countPattern(subjectWindow, /\b(?:man|male|boy|gentleman|bearded|father|king|prince)\b/g);
  const femaleExplicit = countPattern(subjectWindow, /\b(?:woman|female|girl|lady|mother|queen|princess)\b/g);
  if (maleExplicit > femaleExplicit) return "male";
  if (femaleExplicit > maleExplicit) return "female";
  if (maleExplicit > 0 || femaleExplicit > 0) return null;

  const pronounText = subjectWindow.replace(/\bher\s+majesty\b/g, "").replace(/\bhis\s+majesty\b/g, "");
  const malePronouns = countPattern(pronounText, /\b(?:he|him|his)\b/g);
  const femalePronouns = countPattern(pronounText, /\b(?:she|her|hers)\b/g);
  if (malePronouns >= 2 && malePronouns > femalePronouns) return "male";
  if (femalePronouns >= 2 && femalePronouns > malePronouns) return "female";
  return null;
}

function countPattern(value: string, pattern: RegExp): number {
  return value.match(pattern)?.length ?? 0;
}

function fallbackTaggedSourceFragments(value: string, options: { skipLabeledLines?: boolean } = {}): string[] {
  return value
    .split(/\n+|(?<=[.!?])\s+/g)
    .filter((fragment) => !options.skipLabeledLines || !LABELED_PROMPT_LINE.test(fragment.trim()))
    .map((fragment) => cleanPromptFragment(fragment, "tagged"))
    .filter((fragment) => {
      if (!fragment || looksLikeNameOnly(fragment)) return false;
      if (extractNegativeFragment(fragment) || hasAvoidInstructionPrefix(fragment)) return false;
      return shouldKeepTaggedSourceFragment(fragment);
    });
}

function deriveAgeCue(text: string): string | null {
  if (/\b(?:early|mid|late)\s+(?:twenties|thirties|forties|fifties|sixties)\b/.test(text)) return null;
  if (/\b(?:young adult|adult|middle-aged|middle aged|elderly|senior)\b/.test(text)) return null;
  if (/\b(?:child|kid|teen|teenager|minor)\b/.test(text)) return null;

  const adultMilestones = [
    /\b(?:owner|employee|business|agency|rent|debt|pay off|mercenary work|adventuring guilds?)\b/,
    /\b(?:joined the army|basic training|deployed|shipped off|fight in the war|crew)\b/,
    /\b(?:high\s*school dropout|expelled|academy|final exam)\b/,
    /\b(?:refugee|moved to|save enough money|opened)\b/,
  ];
  const score = adultMilestones.reduce((count, pattern) => count + (pattern.test(text) ? 1 : 0), 0);
  return score >= 2 ? "young adult" : null;
}

function distillLabeledPromptValue(label: string, value: string): string[] {
  const normalizedLabel = label.trim().toLowerCase();
  const cleanValue = value.replace(/[.!?]+$/g, "").trim();
  if (!cleanValue) return [];

  if (/^(?:background|goal|personality|traits|occupation|skills|known spells?|type|name)$/i.test(normalizedLabel)) {
    return [];
  }

  if (/^canonical appearance$/i.test(normalizedLabel) && looksLikeNameOnly(cleanValue)) {
    return [];
  }

  // Clothing is split like appearance so a compact portrait prompt keeps it (#7419).
  if (/^(?:appearance|canonical appearance|species|equipment|composition|outfit)$/i.test(normalizedLabel)) {
    return splitPromptListItems(cleanValue)
      .map((part) => part.trim())
      .filter((part) => shouldKeepTaggedSourceFragment(part));
  }

  return shouldKeepTaggedSourceFragment(cleanValue, true) ? [cleanValue] : [];
}

function looksLikeNameOnly(value: string): boolean {
  return /^[A-Z][\p{L}\p{N}'_-]{1,40}(?:\s+[A-Z][\p{L}\p{N}'_-]{1,40})?$/u.test(value.trim());
}

function distillVisualPhrases(value: string): string[] {
  const clean = value.replace(/\s+/g, " ").trim();
  if (!clean) return [];

  const fragments: string[] = [];
  const text = clean.replace(/\u2013|\u2014/g, ", ");

  const age = text.match(
    /\bin\s+(?:her|his|their)\s+((?:early|mid|late)\s+(?:twenties|thirties|forties|fifties|sixties))\b/i,
  );
  if (age?.[1]) fragments.push(age[1]);

  if (/\btall\b/i.test(text)) fragments.push("tall");
  if (/\bstatuesque\b/i.test(text)) fragments.push("statuesque");

  const hair = text.match(/\b(?:her|his|their)\s+([^,.;]+?\bhair)\b/i);
  if (hair?.[1]) fragments.push(cleanVisualPhrase(hair[1]));
  const updo = text.match(/\b(?:elegant\s+)?updo\b/i);
  if (updo?.[0]) fragments.push(cleanVisualPhrase(updo[0]));

  const eyes = text.match(/\b(?:her|his|their)\s+eyes?\s+(?:are|is)\s+(?:an?\s+)?([^,.;]+)/i);
  if (eyes?.[1]) {
    const eyeDescription = cleanVisualPhrase(eyes[1].replace(/\b(?:piercing|framed by|subtle)\b/gi, ""));
    if (eyeDescription) fragments.push(`${eyeDescription} eyes`);
  }
  const tagLikeEyes = text.match(/\b([a-z][a-z -]{1,30})\s+eyes?\b/i);
  if (!eyes && tagLikeEyes?.[0]) fragments.push(cleanVisualPhrase(tagLikeEyes[0]));

  addIfPresent(fragments, text, /\bsharp cheekbones\b/i, "sharp cheekbones");
  addIfPresent(fragments, text, /\bsmoky makeup\b/i, "smoky makeup");
  addIfPresent(fragments, text, /\bblack blazer\b/i, "black blazer");
  addIfPresent(fragments, text, /\bburgundy blouse\b/i, "burgundy blouse");
  addIfPresent(fragments, text, /\bslim trousers\b/i, "slim trousers");
  addIfPresent(fragments, text, /\bheeled boots\b/i, "heeled boots");
  addIfPresent(fragments, text, /\breading glasses\b/i, "reading glasses");
  addIfPresent(fragments, text, /\bstatement ring\b/i, "statement ring");
  addIfPresent(fragments, text, /\bdark red nails\b/i, "dark red nails");
  addIfPresent(
    fragments,
    text,
    /\b(?:fox|kitsune|wolf|cat|rabbit|deer|lizard|dragon|bird|serpent)[-\s](?:woman|man|girl|boy|person|humanoid|creature)\b/i,
  );
  addIfPresent(fragments, text, /\b(?:silver|white|black|brown|red|golden|blue|grey|gray|orange)[-\s]furred\b/i);
  addIfPresent(fragments, text, /\b(?:silver|white|black|brown|red|golden|blue|grey|gray|orange)\s+fur\b/i);
  addIfPresent(
    fragments,
    text,
    /\b(?:fox|wolf|cat|rabbit|deer|lizard|dragon|bird|serpent)\s+(?:ears?|tail|tails?|horns?|wings?)\b/i,
  );
  addIfPresent(
    fragments,
    text,
    /\b(?:persimmon|red|blue|black|white|gold|golden|green|purple|pink|silver|grey|gray|brown)\s+kimono\b/i,
  );
  addIfPresent(
    fragments,
    text,
    /\b(?:kimono|sari|hanfu|cheongsam|qipao|cloak|cape|mantle|hood|veil|mask|visor|goggles)\b/i,
  );
  addIfPresent(fragments, text, /\b(?:scroll|debt[-\s]scroll|book|tome|lantern|fan|parasol|satchel|pouch)\b/i);
  addIfPresent(fragments, text, /\btucked in (?:her|his|their|a|the)?\s*sleeve\b/i);

  if (fragments.length > 0) return fragments.filter((fragment) => shouldKeepTaggedSourceFragment(fragment));
  return [];
}

function addIfPresent(fragments: string[], text: string, pattern: RegExp, fragment?: string): void {
  const match = text.match(pattern);
  if (match?.[0]) fragments.push(fragment ?? cleanVisualPhrase(match[0]));
}

function cleanVisualPhrase(value: string): string {
  return value
    .replace(/\b(?:a|an|the|is|are|with|into|and|her|his|their)\b/gi, " ")
    .replace(/\s+/g, " ")
    .replace(/^[, ]+|[, ]+$/g, "")
    .trim();
}

function looksLikeTagPhrase(value: string): boolean {
  const clean = value.trim();
  if (/\b(?:is|are|was|were|has|have|favors|moves|holds|lends|perches|framing|aware)\b/i.test(clean)) return false;
  return clean.split(/\s+/g).length <= 5;
}

function shouldKeepTaggedSourceFragment(value: string, requireVisualCue = false): boolean {
  const clean = value.trim();
  if (!clean) return false;
  if (clean.length > 120) return false;
  if (
    /\b(?:childhood|academy|army|airship|country|refugee|business|district|background|universe|agency|determined|goal|dream|survived|moved|born|build|hoped|hope|better|spells?|uncertain|terms?|eventually|struggles?|managed|opened|enrolled|expelled|tracked)\b/i.test(
      clean,
    )
  ) {
    return false;
  }
  if (/^(?:well|right|and|or|but|yet)$/i.test(clean)) return false;
  if (requireVisualCue && !hasVisualCue(clean)) return false;
  if (/^(?:suitable as a chat avatar|main character|owner|sole employee)$/i.test(clean)) return false;
  return true;
}

function hasVisualCue(value: string): boolean {
  return /\b(?:female|male|woman|man|girl|boy|non[-\s]?binary|androgynous|genderless|adult|young adult|middle-aged|middle aged|elderly|senior|human|humanoid|elf|dwarf|orc|fae|fairy|demon|angel|vampire|mermaid|harpy|centaur|kobold|kitsune|fox|wolf|cat|rabbit|deer|lizard|dragon|serpent|fur|furred|tail|tails?|ears?|horns?|wings?|android|robot|twenties|thirties|forties|fifties|sixties|statuesque|hair|eyes?|skin|face|body|petite|tall|short|slim|muscular|scar|freckles|beard|makeup|cheekbones|nails|smil(?:e|ing)|flowers?|ring|armor|armour|dress|shirt|blouse|trousers|coat|jacket|blazer|robe|uniform|kimono|sari|hanfu|cheongsam|qipao|cloak|cape|mantle|hood|veil|mask|visor|goggles|sword|staff|scroll|book|tome|lantern|fan|parasol|satchel|pouch|hat|glasses|boots|sleeve|portrait|close-up|upper body|face-and-shoulders|full body|centered|looking at viewer|expression|silhouette|fantasy|medieval|kingdom|castle|village|tavern|dungeon|forest|field|farm|road|market|city|urban|street|alley|temple|church|ruins?|graveyard|cave|mountain|river|lake|desert|snow|rain|storm|fog|night|dawn|morning|noon|afternoon|evening|sci-fi|scifi|cyberpunk|space|futuristic|modern|contemporary|western|victorian|steampunk|environment|landscape|scenery|location|interior|exterior)\b/i.test(
    value,
  );
}

/** Danbooru tags that start like an exclusion but describe the picture ("no humans" is a scenery). */
const POSITIVE_NO_TAGS = /^no\s+humans?$/i;

function extractNegativeFragment(fragment: string): string | null {
  const clean = fragment.trim();
  if (POSITIVE_NO_TAGS.test(splitPromptListItems(clean)[0] ?? "")) return null;
  const match = clean.match(/^(?:avoid|no|without|exclude|do not include|don't include)\s+(.+)/i);
  if (!match?.[1]) return null;
  const boundary = findTopLevelSentenceBoundary(match[1]);
  const firstSentence = boundary < 0 ? match[1] : match[1].slice(0, boundary);
  const negative = (splitPromptListItems(firstSentence)[0] ?? "")
    .replace(/[.]+$/g, "")
    .replace(/^(?:any|all)\s+/i, "")
    .trim();
  if (!negative || looksLikeNonImageNegativeFragment(negative)) return null;
  return negative;
}

function stripLeadingNegativeClause(fragment: string): string {
  const clean = fragment.trim();
  const match = clean.match(/^(?:avoid|no|without|exclude|do not include|don't include)\s+(.+)/i);
  if (!match?.[1]) return clean;
  return splitPromptListItems(match[1]).slice(1).join(", ").trim();
}

function hasAvoidInstructionPrefix(fragment: string): boolean {
  if (POSITIVE_NO_TAGS.test(splitPromptListItems(fragment.trim())[0] ?? "")) return false;
  return /^(?:avoid|no|without|exclude|do not include|don't include)\b/i.test(fragment.trim());
}

function looksLikeNonImageNegativeFragment(value: string): boolean {
  const clean = value.trim();
  return /^(?:matter|actual talents?|talents?|skills?|known spells?)\b/i.test(clean);
}

function cleanPromptFragment(fragment: string, promptMode: ImageStyleProfile["promptMode"]): string {
  let clean = fragment
    .replace(/\s+/g, " ")
    .replace(
      /\b(?:major character moment|key emotional moment|major reveal|dramatic action scene|important scene|scene moment|narrative purpose)\s*[-:]\s*/gi,
      "",
    )
    .replace(
      /^\s*(?:major character moment|key emotional moment|major reveal|dramatic action scene|important scene|scene moment)\s*[-:]?\s*/i,
      "",
    )
    .replace(
      /^(?:create|generate|make|draw|depict|render)\s+(?:an?\s+)?(?:image|picture|illustration|portrait|scene)\s+(?:of|for)?\s*/i,
      "",
    )
    .replace(/^(?:image|picture|illustration|portrait|scene)\s+(?:of|for)\s+/i, "")
    .replace(/[.]+$/g, "")
    .trim();

  if (promptMode === "danbooru") {
    clean = clean.replace(/\s+style$/i, " style");
  }

  return clean;
}

function dedupeFragments(
  fragments: string[],
  strength: ImageStyleProfile["rules"]["dedupeStrength"],
  diagnostics: string[],
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of fragments) {
    const fragment = raw.trim();
    if (!fragment) continue;
    const key = fragmentKey(fragment, strength);
    if (!key) continue;
    if (seen.has(key)) {
      diagnostics.push(fragment);
      continue;
    }
    seen.add(key);
    result.push(fragment);
  }

  return result;
}

function fragmentKey(fragment: string, strength: ImageStyleProfile["rules"]["dedupeStrength"]): string {
  const base = stripPromptWeight(fragment)
    .replace(/[_-]+/g, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  if (!base) return "";
  if (strength === "light") return base;

  const alias = tagAlias(base);
  if (alias) return alias;
  if (strength === "strict") return strictAlias(base) ?? base;
  return base;
}

function stripPromptWeight(value: string): string {
  let clean = value.trim();
  let changed = true;
  while (changed) {
    changed = false;
    const wrapped = clean.match(/^[([{]\s*(.+?)\s*[)\]}]$/);
    if (wrapped?.[1]) {
      clean = wrapped[1].trim();
      changed = true;
    }
  }
  return clean.replace(/: ?[+-]?\d+(?:\.\d+)?$/g, "").trim();
}

function tagAlias(value: string): string | null {
  if (/^(?:best|high|good|excellent) quality$/.test(value)) return "quality_high";
  if (/^(?:low|bad|poor) quality$/.test(value)) return "quality_low";
  if (/^(?:text|letters|caption|captions|subtitle|subtitles)$/.test(value)) return "text_artifacts";
  if (/^(?:watermark|logo|signature)$/.test(value)) return value;
  if (/^(?:blurry|blur|out of focus)$/.test(value)) return "blurry";
  if (/^(?:solo|single subject|one subject)$/.test(value)) return "solo_subject";
  if (/^(?:centered|centered composition|centre composition)$/.test(value)) return "centered_composition";
  if (
    /^(?:centered\s+)?(?:realistic\s+)?(?:avatar\s+)?portrait$/.test(value) ||
    /^(?:centered\s+)?face\s+and\s+shoulders\s+portrait$/.test(value) ||
    /^(?:centered\s+)?shoulders\s+up\s+(?:portrait|composition)$/.test(value) ||
    /^(?:centered\s+)?upper\s+body\s+portrait$/.test(value)
  ) {
    return "centered_portrait_composition";
  }
  return null;
}

function strictAlias(value: string): string | null {
  if (/^(?:masterpiece|best quality|high quality|absurdres|highres)$/.test(value)) return "quality_cluster";
  if (/^(?:portrait|avatar portrait|character portrait)$/.test(value)) return "portrait";
  if (/^(?:upper body|bust shot|shoulders up|shoulders-up composition)$/.test(value)) return "upper_body";
  if (/^(?:looking at viewer|facing viewer|looking toward viewer)$/.test(value)) return "looking_at_viewer";
  return null;
}

function joinFragments(fragments: string[], promptMode: ImageStyleProfile["promptMode"]): string {
  if (promptMode === "natural") return fragments.join(". ");
  return fragments.join(", ");
}
