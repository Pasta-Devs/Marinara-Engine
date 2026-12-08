// ──────────────────────────────────────────────
// Export: a Marinara preset as a SillyTavern chat-completion preset
// ──────────────────────────────────────────────
import {
  parseChoiceOptions,
  resolveChoiceVariableValue,
  toSillyTavernRegexScript,
  type MarkerConfig,
  type MarkerType,
  type RegexScriptForSillyTavern,
  type WrapFormat,
} from "@marinara-engine/shared";
import { nameToXmlTag } from "@marinara-engine/shared";
import { wrapContent } from "./format-engine.js";

/** Stored rows, as the prompts storage returns them (switches are "true"/"false" text, lists are JSON text). */
export interface PresetRowsForSillyTavern {
  preset: {
    name: string;
    sectionOrder: string;
    parameters: string;
    wrapFormat: string;
    variableValues: string;
    defaultChoices: string;
    /** StPresetExtras JSON from a SillyTavern import; empty for presets made here. */
    sillyTavernExtras?: string;
  };
  sections: Array<{
    id: string;
    identifier: string;
    name: string;
    content: string;
    role: string;
    enabled: string;
    isMarker: string;
    groupId: string | null;
    markerConfig: string | null;
    injectionPosition: string;
    injectionDepth: number;
    injectionOrder: number;
    forbidOverrides: string;
    skipWrap: string;
  }>;
  groups: Array<{ id: string; name: string; enabled: string }>;
  choiceBlocks: Array<{
    variableName: string;
    options: string;
    multiSelect: string;
    randomPick: string;
    separator: string;
  }>;
  regexScripts: RegexScriptForSillyTavern[];
  /** The current text of the impersonate template the import made from the file's impersonation prompt. */
  impersonationPrompt?: string | null;
}

/**
 * What a SillyTavern import keeps for "Export for SillyTavern": the file's settings with no place in a Marinara
 * preset (response and context size, utility prompts, names behavior, Top A…), and the impersonate template its
 * impersonation prompt became, so the exported file loads in SillyTavern as the one imported.
 */
export interface StPresetExtras {
  keys: Record<string, unknown>;
  impersonationTemplateId?: string;
}

// Keys the import turns into the preset itself; the export writes them from the preset, so its edits win.
const ST_KEYS_FROM_PRESET = new Set([
  "prompts",
  "prompt_order",
  "name",
  "temperature",
  "temp",
  "top_p",
  "top_k",
  "min_p",
  "frequency_penalty",
  "freq_pen",
  "presence_penalty",
  "presence_pen",
  "reasoning_effort",
  "assistant_prefill",
  "squash_system_messages",
]);
// Never kept: a preset file can carry a reverse proxy's password or a key.
const ST_SECRET_KEY = /password|api_?key|secret/i;

/** The settings of a SillyTavern preset file kept for its export (see StPresetExtras). */
export function stPresetExtrasFromFile(
  raw: Record<string, unknown>,
  impersonationTemplateId?: string | null,
): StPresetExtras {
  const keys: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (ST_KEYS_FROM_PRESET.has(key) || ST_SECRET_KEY.test(key) || value === undefined) continue;
    if (key === "extensions") {
      if (!value || typeof value !== "object" || Array.isArray(value)) continue;
      // Regex scripts are imported as the preset's own and exported from there.
      const { regex_scripts: _regex, ...rest } = value as Record<string, unknown>;
      if (Object.keys(rest).length > 0) keys.extensions = rest;
      continue;
    }
    keys[key] = value;
  }
  return { keys, ...(impersonationTemplateId ? { impersonationTemplateId } : {}) };
}

export function readStPresetExtras(stored: string | null | undefined): StPresetExtras | null {
  const parsed = parseJson<unknown>(stored, null);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const record = parsed as Record<string, unknown>;
  const keys = record.keys && typeof record.keys === "object" && !Array.isArray(record.keys) ? record.keys : {};
  return {
    keys: keys as Record<string, unknown>,
    ...(typeof record.impersonationTemplateId === "string"
      ? { impersonationTemplateId: record.impersonationTemplateId }
      : {}),
  };
}

interface SillyTavernPrompt {
  identifier: string;
  name: string;
  system_prompt: boolean;
  role?: string;
  content?: string;
  marker?: boolean;
  injection_position?: number;
  injection_depth?: number;
  injection_order?: number;
  forbid_overrides?: boolean;
}

/** SillyTavern's marker prompts each Marinara marker stands for; markers with none (summaries, agent data…) stay home. */
const ST_MARKERS: Partial<Record<MarkerType, Array<[identifier: string, name: string]>>> = {
  chat_history: [["chatHistory", "Chat History"]],
  character: [
    ["charDescription", "Char Description"],
    ["charPersonality", "Char Personality"],
    ["scenario", "Scenario"],
  ],
  persona: [["personaDescription", "Persona Description"]],
  lorebook: [
    ["worldInfoBefore", "World Info (before)"],
    ["worldInfoAfter", "World Info (after)"],
  ],
  world_info_before: [["worldInfoBefore", "World Info (before)"]],
  world_info_after: [["worldInfoAfter", "World Info (after)"]],
  dialogue_examples: [["dialogueExamples", "Chat Examples"]],
};
const ST_BUILT_IN_PROMPTS = new Set(["main", "nsfw", "jailbreak", "enhanceDefinitions"]);
const ST_REASONING_EFFORT: Record<string, string> = {
  low: "low",
  medium: "medium",
  high: "high",
  xhigh: "high",
  maximum: "max",
};
const ST_SAMPLERS: Array<[marinara: string, sillyTavern: string]> = [
  ["temperature", "temperature"],
  ["topP", "top_p"],
  ["topK", "top_k"],
  ["minP", "min_p"],
  ["frequencyPenalty", "frequency_penalty"],
  ["presencePenalty", "presence_penalty"],
  ["maxTokens", "openai_max_tokens"],
  ["maxContext", "openai_max_context"],
];

function parseJson<T>(text: string | null | undefined, fallback: T): T {
  if (!text) return fallback;
  try {
    return (JSON.parse(text) as T) ?? fallback;
  } catch {
    return fallback;
  }
}

/**
 * The preset as a SillyTavern chat-completion preset file. Prompt order, roles, depth injections and on/off states
 * carry over; the preset's XML or Markdown wrapping is written into the text (groups become their own opening and
 * closing prompts), preset variables take their default choice, and Marinara-only markers (summaries, agent data,
 * memory recall) are left out and named in `leftOut`.
 */
export function buildSillyTavernPreset(rows: PresetRowsForSillyTavern) {
  const { preset } = rows;
  const wrapFormat: WrapFormat =
    preset.wrapFormat === "markdown" || preset.wrapFormat === "none" ? preset.wrapFormat : "xml";

  // Preset variables ({{POV}}) have no SillyTavern counterpart: each is written in with its default choice.
  const values: Record<string, string> = { ...parseJson<Record<string, string>>(preset.variableValues, {}) };
  const defaults = parseJson<Record<string, string | string[]>>(preset.defaultChoices, {});
  for (const block of rows.choiceBlocks) {
    values[block.variableName] = resolveChoiceVariableValue({
      selected: defaults[block.variableName],
      options: parseChoiceOptions(block.options),
      multiSelect: block.multiSelect,
      randomPick: block.randomPick,
      separator: block.separator,
      // ponytail: a random pick exports its first default; SillyTavern's {{random}} could keep the roll.
      random: () => 0,
    });
  }
  const fillVariables = (text: string) =>
    text.replace(/\{\{(\w+)\}\}/g, (match, name: string) =>
      Object.prototype.hasOwnProperty.call(values, name) ? String(values[name]) : match,
    );

  const sectionById = new Map(rows.sections.map((section) => [section.id, section]));
  const groupById = new Map(rows.groups.map((group) => [group.id, group]));
  const order = parseJson<string[]>(preset.sectionOrder, []).filter((id) => sectionById.has(id));
  for (const section of rows.sections) if (!order.includes(section.id)) order.push(section.id);

  const prompts: SillyTavernPrompt[] = [];
  const promptOrder: Array<{ identifier: string; enabled: boolean }> = [];
  const used = new Set<string>();
  const leftOut: string[] = [];
  const add = (prompt: SillyTavernPrompt, enabled: boolean) => {
    used.add(prompt.identifier);
    prompts.push(prompt);
    promptOrder.push({ identifier: prompt.identifier, enabled });
  };
  const uniqueIdentifier = (wanted: string) => {
    let identifier = wanted.trim() || "prompt";
    for (
      let n = 2;
      used.has(identifier) ||
      Object.values(ST_MARKERS)
        .flat()
        .some(([id]) => id === identifier);
      n++
    ) {
      identifier = `${wanted}-${n}`;
    }
    return identifier;
  };

  // A group wraps the run of in-order sections it holds, as the prompt builder does.
  let openGroup: { id: string; at: number; anyOn: boolean } | null = null;
  const closeGroup = () => {
    if (!openGroup) return;
    const group = groupById.get(openGroup.id)!;
    if (!openGroup.anyOn) {
      // Nothing in it is sent: no empty tags either.
      const [removed] = prompts.splice(openGroup.at, 1);
      promptOrder.splice(openGroup.at, 1);
      if (removed) used.delete(removed.identifier);
    } else if (wrapFormat === "xml") {
      add(
        {
          identifier: uniqueIdentifier(`${nameToXmlTag(group.name) || "group"}-end`),
          name: `${group.name} (end)`,
          system_prompt: false,
          role: "system",
          content: `</${nameToXmlTag(group.name)}>`,
          injection_position: 0,
          injection_depth: 4,
          injection_order: 100,
          forbid_overrides: false,
        },
        true,
      );
    }
    openGroup = null;
  };

  for (const id of order) {
    const section = sectionById.get(id)!;
    const marker = section.isMarker === "true" ? parseJson<MarkerConfig | null>(section.markerConfig, null) : null;
    const atDepth = section.injectionPosition === "depth" && marker?.type !== "chat_history";
    const group = section.groupId ? groupById.get(section.groupId) : undefined;
    const enabled = section.enabled === "true" && (!group || group.enabled === "true");

    if (!atDepth) {
      const groupId = group && marker?.type !== "chat_history" && wrapFormat !== "none" ? group.id : null;
      if (openGroup && openGroup.id !== groupId) closeGroup();
      if (groupId && !openGroup) {
        openGroup = { id: groupId, at: prompts.length, anyOn: false };
        add(
          {
            identifier: uniqueIdentifier(nameToXmlTag(group!.name) || "group"),
            name: group!.name,
            system_prompt: false,
            role: "system",
            content: wrapFormat === "xml" ? `<${nameToXmlTag(group!.name)}>` : `# ${group!.name}`,
            injection_position: 0,
            injection_depth: 4,
            injection_order: 100,
            forbid_overrides: false,
          },
          group!.enabled === "true",
        );
      }
    }

    if (section.isMarker === "true") {
      const stMarkers = marker ? ST_MARKERS[marker.type] : undefined;
      if (!stMarkers) {
        if (!leftOut.includes(section.name)) leftOut.push(section.name);
        continue;
      }
      for (const [identifier, name] of stMarkers) {
        if (used.has(identifier)) continue;
        add({ identifier, name, system_prompt: true, marker: true }, enabled);
        if (enabled && openGroup && !atDepth) openGroup.anyOn = true;
      }
      continue;
    }

    const text = fillVariables(section.content ?? "");
    const content =
      section.skipWrap === "true" ? text.trim() : wrapContent(text, section.name, wrapFormat) || text.trim();
    const identifier = uniqueIdentifier(section.identifier || section.id);
    add(
      {
        identifier,
        name: section.name,
        system_prompt: ST_BUILT_IN_PROMPTS.has(identifier),
        role: section.role === "user" || section.role === "assistant" ? section.role : "system",
        content,
        injection_position: atDepth ? 1 : 0,
        injection_depth: atDepth ? section.injectionDepth : 4,
        injection_order: section.injectionOrder ?? 100,
        forbid_overrides: section.forbidOverrides === "true",
      },
      enabled,
    );
    if (enabled && openGroup && !atDepth) openGroup.anyOn = true;
  }
  closeGroup();

  const parameters = parseJson<Record<string, unknown>>(preset.parameters, {});
  const file: Record<string, unknown> = {};
  for (const [key, stKey] of ST_SAMPLERS) {
    if (typeof parameters[key] === "number" && Number.isFinite(parameters[key])) file[stKey] = parameters[key];
  }
  if (typeof parameters.assistantPrefill === "string") file.assistant_prefill = parameters.assistantPrefill;
  if (typeof parameters.squashSystemMessages === "boolean")
    file.squash_system_messages = parameters.squashSystemMessages;
  const effort =
    typeof parameters.reasoningEffort === "string" ? ST_REASONING_EFFORT[parameters.reasoningEffort] : null;
  if (effort) file.reasoning_effort = effort;

  // A SillyTavern import's own settings go back first, so anything the preset holds itself wins.
  const extras = readStPresetExtras(preset.sillyTavernExtras);
  const keptExtensions =
    extras?.keys.extensions && typeof extras.keys.extensions === "object"
      ? (extras.keys.extensions as Record<string, unknown>)
      : {};
  if (typeof rows.impersonationPrompt === "string" && rows.impersonationPrompt.trim()) {
    file.impersonation_prompt = rows.impersonationPrompt;
  }

  return {
    file: {
      ...extras?.keys,
      ...file,
      prompts,
      // 100001 is the order SillyTavern edits and saves; 100000 is its default for characters with none of their own.
      prompt_order: [
        { character_id: 100000, order: promptOrder },
        { character_id: 100001, order: promptOrder },
      ],
      extensions: { ...keptExtensions, regex_scripts: rows.regexScripts.map(toSillyTavernRegexScript) },
    },
    leftOut,
  };
}
