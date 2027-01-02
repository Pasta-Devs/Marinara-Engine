// What a SillyTavern import brought along beyond the counts, and what it could not, as short lines for the
// import's toast or result step. The server sends codes; the words live in the locale files.

type Translate = (key: string, options?: Record<string, unknown>) => string;

/** One note from POST /import/st-chat (STChatImportNote on the server). */
export type STChatImportNote =
  | { kind: "authorsNote" }
  | { kind: "authorsNoteOff" }
  | { kind: "authorsNotePlacement" }
  | { kind: "persona"; name: string }
  | { kind: "personaMissing"; name: string }
  | { kind: "hiddenMessages"; count: number }
  | { kind: "groupIndividual" }
  | { kind: "variables"; count: number }
  | { kind: "chatLorebook"; name: string }
  | { kind: "chatLorebookMissing"; name: string }
  | { kind: "preset"; name: string }
  | { kind: "presetNone" };

/** A preset setting with no place in a Marinara preset (STPresetLeftOut on the server). */
export type STPresetLeftOut =
  | "maxTokens"
  | "maxContext"
  | "topA"
  | "repetitionPenalty"
  | "outOfRange"
  | "impersonationPrompt"
  | "continueNudge"
  | "newChatPrompts"
  | "namesBehavior"
  | "formatTemplates"
  | "postHistoryRole";

/** Where an imported preset sends World Info (STPresetWorldInfo on the server). */
export type STPresetWorldInfo = "split" | "combined" | "beforeOff" | "afterOff" | "off";

const WORLD_INFO_KINDS: STPresetWorldInfo[] = ["split", "combined", "beforeOff", "afterOff", "off"];

/** Lorebook entries moved to the closest place, or given a guessed tag (LorebookImportNote on the server). */
export type LorebookImportNote =
  | { kind: "positionMoved"; from: "authorsNote" | "exampleMessages"; count: number }
  | { kind: "tagsGuessed"; count: number };

/** What the folder holds with no matching feature here. */
export interface STNotBroughtOver {
  quickReplies: number;
  instruct: number;
  context: number;
  systemPrompts: number;
}

/** The folder import's summary (STBulkImportReport on the server). */
export interface STBulkImportReport {
  authorsNotes: number;
  authorsNotesPlacement: number;
  authorsNotesOff: number;
  personasLinked: number;
  missingPersonas: string[];
  hiddenMessages?: number;
  groupChatsIndividual?: number;
  lorebookEntriesMovedFromAuthorsNote?: number;
  lorebookEntriesMovedFromExamples?: number;
  lorebookEntryTagsGuessed?: number;
  regexSkipped?: number;
  samplersOnlyPresets?: number;
  notBroughtOver?: STNotBroughtOver;
  presetsWithSettings: number;
  presetSettingsLeftOut: STPresetLeftOut[];
  presetWorldInfo?: Partial<Record<STPresetWorldInfo, number>>;
  personasAlreadyHere?: string[];
  lorebooksLinkedToCharacters?: number;
  lorebooksLinkedToPersonas?: number;
  lorebooksLinkedToChats?: number;
  globalLorebooks?: string[];
  lorebooksNotFound?: string[];
  worldInfoSettings?: boolean;
  checkpointBranches?: number;
  chatVariables?: number;
}

/** A card import's result (importSTCharacter on the server), for the lines beyond "Imported". */
export interface STCharacterImportResult {
  regexImported?: number;
  regexScope?: "character" | "global";
  regexSkipped?: number;
  depthPrompt?: number;
  worldLorebook?: { name: string; linked: boolean };
  lorebook?: { notes?: LorebookImportNote[] };
}

const PARAMETER_LABEL_KEYS: Record<string, string> = {
  temperature: "ui.import.streport.param.temperature",
  topP: "ui.import.streport.param.topP",
  topK: "ui.import.streport.param.topK",
  minP: "ui.import.streport.param.minP",
  frequencyPenalty: "ui.import.streport.param.frequencyPenalty",
  presencePenalty: "ui.import.streport.param.presencePenalty",
  reasoningEffort: "ui.import.streport.param.reasoningEffort",
  assistantPrefill: "ui.ui.generationparametersfields.assistantPrefill",
  squashSystemMessages: "ui.import.streport.param.squashSystemMessages",
};

const LEFT_OUT_LABEL_KEYS: Array<[STPresetLeftOut, string]> = [
  ["impersonationPrompt", "ui.import.streport.leftOut.impersonationPrompt"],
  ["continueNudge", "ui.import.streport.leftOut.continueNudge"],
  ["newChatPrompts", "ui.import.streport.leftOut.newChatPrompts"],
  ["namesBehavior", "ui.import.streport.leftOut.namesBehavior"],
  ["formatTemplates", "ui.import.streport.leftOut.formatTemplates"],
];

export function describeChatImportNotes(notes: STChatImportNote[] | undefined, t: Translate): string[] {
  const lines: string[] = [];
  for (const note of notes ?? []) {
    if (note.kind === "authorsNote") lines.push(t("ui.import.streport.authorsNote"));
    else if (note.kind === "authorsNotePlacement") lines.push(t("ui.import.streport.authorsNotePlacement"));
    else if (note.kind === "authorsNoteOff") lines.push(t("ui.import.streport.authorsNoteOff"));
    else if (note.kind === "persona") lines.push(t("ui.import.streport.persona", { name: note.name }));
    else if (note.kind === "personaMissing") lines.push(t("ui.import.streport.personaMissing", { name: note.name }));
    else if (note.kind === "hiddenMessages") lines.push(t("ui.import.streport.hiddenMessages", { count: note.count }));
    else if (note.kind === "groupIndividual") lines.push(t("ui.import.streport.groupIndividual"));
    else if (note.kind === "variables") lines.push(t("ui.import.streport.chatVariables", { count: note.count }));
    else if (note.kind === "chatLorebook") lines.push(t("ui.import.streport.chatLorebook", { name: note.name }));
    else if (note.kind === "chatLorebookMissing")
      lines.push(t("ui.import.streport.chatLorebookMissing", { name: note.name }));
    else if (note.kind === "preset") lines.push(t("ui.import.streport.preset", { name: note.name }));
    else if (note.kind === "presetNone") lines.push(t("ui.import.streport.presetNone"));
  }
  return lines;
}

/** A card import's lines: its regex scripts, Character's Note, World Info lorebook and moved lorebook entries. */
export function describeCharacterImport(result: STCharacterImportResult, t: Translate): string[] {
  const lines: string[] = [];
  const regex = result.regexImported ?? 0;
  if (regex > 0) {
    lines.push(
      t(
        result.regexScope === "global"
          ? "ui.import.streport.characterRegexGlobal"
          : "ui.import.streport.characterRegex",
        {
          count: regex,
        },
      ),
    );
  }
  if ((result.regexSkipped ?? 0) > 0) lines.push(t("ui.import.streport.regexLeftOut", { count: result.regexSkipped }));
  if (typeof result.depthPrompt === "number") {
    lines.push(t("ui.import.streport.characterDepthPrompt", { depth: result.depthPrompt }));
  }
  if (result.worldLorebook) {
    lines.push(
      t(
        result.worldLorebook.linked
          ? "ui.import.streport.characterWorldLinked"
          : "ui.import.streport.characterWorldMissing",
        {
          name: result.worldLorebook.name,
        },
      ),
    );
  }
  lines.push(...describeLorebookNotes(lorebookNoteCounts(result.lorebook?.notes), t));
  return lines;
}

/** The lorebook import's lines: entries in, and any moved to the closest place. */
export function describeLorebookImport(
  result: {
    entriesImported?: number;
    notes?: LorebookImportNote[];
    scanSettings?: "recursionOn" | "defaults";
    linkedCharacters?: string[];
  },
  t: Translate,
): string[] {
  return [
    ...(typeof result.entriesImported === "number"
      ? [t("ui.import.streport.lorebookEntries", { count: result.entriesImported })]
      : []),
    ...(result.scanSettings === "recursionOn" ? [t("ui.import.streport.lorebookRecursionOn")] : []),
    ...(result.scanSettings === "defaults" ? [t("ui.import.streport.lorebookDefaultScan")] : []),
    ...((result.linkedCharacters?.length ?? 0) > 0
      ? [t("ui.import.streport.lorebookLinkedCharacters", { names: result.linkedCharacters!.join(", ") })]
      : []),
    ...describeLorebookNotes(lorebookNoteCounts(result.notes), t),
  ];
}

type LorebookNoteCounts = { authorsNote: number; examples: number; tagsGuessed: number };

function lorebookNoteCounts(notes: LorebookImportNote[] | undefined): LorebookNoteCounts {
  const counts: LorebookNoteCounts = { authorsNote: 0, examples: 0, tagsGuessed: 0 };
  for (const note of notes ?? []) {
    if (note.kind === "tagsGuessed") counts.tagsGuessed += note.count;
    else if (note.from === "authorsNote") counts.authorsNote += note.count;
    else counts.examples += note.count;
  }
  return counts;
}

function describeLorebookNotes({ authorsNote, examples, tagsGuessed }: LorebookNoteCounts, t: Translate): string[] {
  return [
    ...(authorsNote > 0 ? [t("ui.import.streport.lorebookAuthorsNote", { count: authorsNote })] : []),
    ...(examples > 0 ? [t("ui.import.streport.lorebookExamples", { count: examples })] : []),
    ...(tagsGuessed > 0 ? [t("ui.import.streport.lorebookTagsGuessed", { count: tagsGuessed })] : []),
  ];
}

export type STPresetLeftOutValues = Partial<Record<"maxTokens" | "maxContext" | "repetitionPenalty", number>>;

export type ConnectionSizesPatch = { maxTokensOverride?: number | null; maxContext?: number };

/**
 * The connection fields a preset's left-out sizes go to when the person applies them (QC panel 4, #6): its max
 * response length becomes the Model's Max output override, its context size the Model's context size. Null when the
 * file named neither. Nothing is applied on its own.
 */
export function presetSizesPatch(values: STPresetLeftOutValues | undefined): ConnectionSizesPatch | null {
  const patch: ConnectionSizesPatch = {};
  const whole = (value: number | undefined) =>
    typeof value === "number" && Number.isFinite(value) && value >= 1 ? Math.floor(value) : undefined;
  const maxTokens = whole(values?.maxTokens);
  const maxContext = whole(values?.maxContext);
  if (maxTokens !== undefined) patch.maxTokensOverride = maxTokens;
  if (maxContext !== undefined) patch.maxContext = maxContext;
  return Object.keys(patch).length > 0 ? patch : null;
}

/** What Undo puts back: the connection's own values for the fields the patch changed. */
export function presetSizesUndoPatch(
  patch: ConnectionSizesPatch,
  connection: { maxTokensOverride?: unknown; maxContext?: unknown },
): ConnectionSizesPatch {
  const undo: ConnectionSizesPatch = {};
  if ("maxTokensOverride" in patch) {
    undo.maxTokensOverride =
      typeof connection.maxTokensOverride === "number" && connection.maxTokensOverride >= 1
        ? connection.maxTokensOverride
        : null;
  }
  if ("maxContext" in patch && typeof connection.maxContext === "number" && connection.maxContext >= 1) {
    undo.maxContext = connection.maxContext;
  }
  return undo;
}

function describeLeftOut(
  leftOut: STPresetLeftOut[] | undefined,
  values: STPresetLeftOutValues | undefined,
  t: Translate,
): string[] {
  const set = new Set(leftOut ?? []);
  const lines: string[] = [];
  if (set.has("maxTokens") || set.has("maxContext")) {
    // Named with the file's numbers, so they can be typed into the connection.
    const sizes = [
      ...(values?.maxTokens !== undefined
        ? [t("ui.import.streport.sizeMaxTokens", { value: values.maxTokens.toLocaleString() })]
        : []),
      ...(values?.maxContext !== undefined
        ? [t("ui.import.streport.sizeMaxContext", { value: values.maxContext.toLocaleString() })]
        : []),
    ];
    lines.push(
      sizes.length > 0
        ? t("ui.import.streport.sizesOnConnectionValues", { sizes: sizes.join(", ") })
        : t("ui.import.streport.sizesOnConnection"),
    );
  }
  // There is a Repetition penalty, but on the connection or chat (Samplers for your own server), not in presets.
  if (set.has("repetitionPenalty")) {
    lines.push(
      t("ui.import.streport.repetitionPenaltyElsewhere", {
        value: values?.repetitionPenalty !== undefined ? ` ${values.repetitionPenalty}` : "",
      }),
    );
  }
  const unsupported = [...(set.has("topA") ? [t("ui.import.streport.param.topA")] : [])];
  if (unsupported.length > 0) lines.push(t("ui.import.streport.unsupported", { names: unsupported.join(", ") }));
  if (set.has("outOfRange")) lines.push(t("ui.import.streport.outOfRange"));
  if (set.has("postHistoryRole")) lines.push(t("ui.import.streport.postHistoryRole"));
  const noMatch = LEFT_OUT_LABEL_KEYS.filter(([code]) => set.has(code)).map(([, key]) => t(key));
  if (noMatch.length > 0) lines.push(t("ui.import.streport.noMatchingSetting", { names: noMatch.join(", ") }));
  return lines;
}

export type STPresetImportResult = {
  parametersImported?: string[];
  parametersLeftOut?: STPresetLeftOut[];
  leftOutValues?: STPresetLeftOutValues;
  regexImported?: number;
  regexSkipped?: number;
  worldInfo?: STPresetWorldInfo;
  /** Marker sections made from names found only in the file's prompt order. */
  markersAdded?: string[];
  /** Prompt order entries with no prompt in the file (SillyTavern's built-in text), so not imported. */
  promptsMissing?: string[];
  /** No Chat History section: the chat's messages are not sent with this preset. */
  noChatHistory?: boolean;
  /** The name of the impersonate prompt template made from the preset's impersonation prompt. */
  impersonationTemplate?: string;
};

export function describePresetImport(result: STPresetImportResult, t: Translate): string[] {
  const imported = (result.parametersImported ?? []).map((key) => t(PARAMETER_LABEL_KEYS[key] ?? key));
  return [
    // These two come first, because the message a clean import closes with shows only the first line.
    ...(result.noChatHistory ? [t("ui.import.streport.noChatHistory")] : []),
    ...((result.regexImported ?? 0) > 0
      ? [t("ui.import.streport.presetRegexes", { count: result.regexImported })]
      : []),
    ...((result.markersAdded?.length ?? 0) > 0
      ? [t("ui.import.streport.markersAdded", { names: result.markersAdded!.join(", ") })]
      : []),
    ...((result.promptsMissing?.length ?? 0) > 0
      ? [t("ui.import.streport.promptsMissing", { names: result.promptsMissing!.join(", ") })]
      : []),
    ...(result.worldInfo ? [t(`ui.import.streport.worldInfo.${result.worldInfo}`)] : []),
    ...(imported.length > 0 ? [t("ui.import.streport.settingsImported", { names: imported.join(", ") })] : []),
    ...describeLeftOut(result.parametersLeftOut, result.leftOutValues, t),
    ...(result.impersonationTemplate
      ? [t("ui.import.streport.impersonationTemplate", { name: result.impersonationTemplate })]
      : []),
    ...((result.regexSkipped ?? 0) > 0 ? [t("ui.import.streport.regexLeftOut", { count: result.regexSkipped })] : []),
  ];
}

export function describeBulkImportReport(report: STBulkImportReport | undefined, t: Translate): string[] {
  if (!report) return [];
  const lines: string[] = [];
  const notes = report.authorsNotes + report.authorsNotesPlacement;
  if (notes > 0) lines.push(t("ui.import.streport.bulkAuthorsNotes", { count: notes }));
  if (report.authorsNotesPlacement > 0) {
    lines.push(t("ui.import.streport.bulkAuthorsNotesPlacement", { count: report.authorsNotesPlacement }));
  }
  if (report.authorsNotesOff > 0)
    lines.push(t("ui.import.streport.bulkAuthorsNotesOff", { count: report.authorsNotesOff }));
  if (report.personasLinked > 0) lines.push(t("ui.import.streport.bulkPersonas", { count: report.personasLinked }));
  if ((report.personasAlreadyHere?.length ?? 0) > 0) {
    lines.push(
      t("ui.import.streport.bulkPersonasAlreadyHere", {
        count: report.personasAlreadyHere!.length,
        names: report.personasAlreadyHere!.join(", "),
      }),
    );
  }
  if (report.missingPersonas.length > 0) {
    lines.push(t("ui.import.streport.bulkPersonasMissing", { names: report.missingPersonas.join(", ") }));
  }
  if ((report.hiddenMessages ?? 0) > 0) {
    lines.push(t("ui.import.streport.hiddenMessages", { count: report.hiddenMessages }));
  }
  if ((report.groupChatsIndividual ?? 0) > 0) lines.push(t("ui.import.streport.groupIndividual"));
  if ((report.chatVariables ?? 0) > 0) {
    lines.push(t("ui.import.streport.bulkChatVariables", { count: report.chatVariables }));
  }
  if ((report.checkpointBranches ?? 0) > 0) {
    lines.push(t("ui.import.streport.bulkCheckpoints", { count: report.checkpointBranches }));
  }
  if ((report.lorebooksLinkedToCharacters ?? 0) > 0) {
    lines.push(t("ui.import.streport.bulkLorebooksLinked", { count: report.lorebooksLinkedToCharacters }));
  }
  if ((report.lorebooksLinkedToPersonas ?? 0) > 0) {
    lines.push(t("ui.import.streport.bulkPersonaLorebooks", { count: report.lorebooksLinkedToPersonas }));
  }
  if ((report.lorebooksLinkedToChats ?? 0) > 0) {
    lines.push(t("ui.import.streport.bulkChatLorebooks", { count: report.lorebooksLinkedToChats }));
  }
  if ((report.globalLorebooks?.length ?? 0) > 0) {
    lines.push(t("ui.import.streport.bulkGlobalLorebooks", { names: report.globalLorebooks!.join(", ") }));
  }
  if ((report.lorebooksNotFound?.length ?? 0) > 0) {
    lines.push(t("ui.import.streport.bulkLorebooksNotFound", { names: report.lorebooksNotFound!.join(", ") }));
  }
  if (report.worldInfoSettings) lines.push(t("ui.import.streport.bulkWorldInfoSettings"));
  if (report.presetsWithSettings > 0) {
    lines.push(t("ui.import.streport.bulkPresetSettings", { count: report.presetsWithSettings }));
  }
  if ((report.samplersOnlyPresets ?? 0) > 0) lines.push(t("ui.import.streport.samplersOnlyPresets"));
  for (const kind of WORLD_INFO_KINDS) {
    const count = report.presetWorldInfo?.[kind] ?? 0;
    if (count > 0) lines.push(t(`ui.import.streport.bulkWorldInfo.${kind}`, { count }));
  }
  lines.push(...describeLeftOut(report.presetSettingsLeftOut, undefined, t));
  lines.push(
    ...describeLorebookNotes(
      {
        authorsNote: report.lorebookEntriesMovedFromAuthorsNote ?? 0,
        examples: report.lorebookEntriesMovedFromExamples ?? 0,
        tagsGuessed: report.lorebookEntryTagsGuessed ?? 0,
      },
      t,
    ),
  );
  if ((report.regexSkipped ?? 0) > 0) lines.push(t("ui.import.streport.regexLeftOut", { count: report.regexSkipped }));
  return lines;
}
