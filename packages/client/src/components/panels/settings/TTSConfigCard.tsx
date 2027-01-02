// TTS Configuration Card (Connections Panel)
import { saveBlobToDevice } from "../../../lib/file-download";
import { useId, useState, useEffect, useMemo, useRef } from "react";
import { Volume2, Check, RefreshCw, Play, Square, Plus, X, Download, UserRound, AlertTriangle } from "lucide-react";
import { cn } from "../../../lib/utils";
import { toast } from "sonner";
import { i18n, translate } from "../../../localization/i18n";
import {
  useTTSConfig,
  useUpdateTTSConfig,
  useTTSModels,
  useTTSSourceVoices,
  useTTSVoices,
  useVoiceJobMoved,
} from "../../../hooks/use-tts";
import { useBuiltinTts } from "../../../hooks/use-builtin-tts";
import { useSmallModelsRun } from "../../../hooks/use-local-models";
import { useCharacterListRows, usePersonas } from "../../../hooks/use-characters";
import { useConnections } from "../../../hooks/use-connections";
import { ConnectionSelect } from "../../connections/ConnectionSelect";
import { useLocalModelUnavailableText } from "../../connections/LocalModelUnavailable";
import { ttsService } from "../../../lib/tts-service";
import {
  listCachedTTSAudioEntries,
  listCachedTTSAudioMeta,
  type CachedTTSAudioExportEntry,
} from "../../../lib/tts-audio-cache";
import { parseCharacterDisplayData } from "../../../lib/character-display";
import { filterTTSConnections } from "../../../lib/connection-filters";
import { voiceSources } from "../../../lib/connection-jobs";
import type {
  TTSConfig,
  TTSConnectionProfile,
  TTSSource,
  TTSSourceProfiles,
  TTSVoiceAssignment,
  TTSVoiceMode,
  TTSVoicesResponse,
  TTSAudioFormat,
  TTSConversationCallAudioInputMode,
} from "@marinara-engine/shared";
import {
  ttsSendsEmotion,
  ELEVENLABS_TTS_LANGUAGE_OPTIONS,
  elevenLabsModelSupportsSpeed,
  TTS_API_KEY_MASK,
  LOCAL_TTS_PLAYBACK_DEFAULTS,
  TTS_DIALOGUE_PAUSE_DEFAULT_SECONDS,
  TTS_DIALOGUE_PAUSE_MAX_SECONDS,
  TTS_DIALOGUE_PAUSE_MIN_SECONDS,
  TTS_REQUEST_TIMEOUT_MS,
  TTS_SOURCE_CONNECTION_PREFIX,
  isChatProvider,
  isEndingOpenAiTtsModel,
  isMistralBaseUrl,
  isOpenRouterBaseUrl,
  ttsSourceOfConnectionId,
} from "@marinara-engine/shared";
import { DraftNumberInput } from "../../ui/DraftNumberInput";
import { HelpTooltip } from "../../ui/HelpTooltip";
import { Select } from "../../ui/Select";
import { Slider } from "../../ui/Slider";
import { SettingsCheckbox } from "./SettingControls";
import { useTranslation as useUiTranslation } from "react-i18next";
import { ApiError } from "../../../lib/api-client";
import { useUIStore } from "../../../stores/ui.store";
import { Spinner } from "../../ui/Spinner";
import { Checkbox } from "../../ui/Checkbox";
import { Button } from "../../ui/Button";
import { Input } from "../../ui/Input";

// Sub-components

/** A warning in the theme's accent, held steady while Accent Pulse animates it. */
function TtsNotice({ children }: { children: React.ReactNode }) {
  return (
    <p
      role="status"
      className="flex items-start gap-2 rounded-lg border border-[var(--marinara-app-accent-static)] bg-[var(--secondary)] px-2.5 py-2 text-[0.6875rem] leading-relaxed text-[var(--foreground)]"
    >
      <AlertTriangle size="0.75rem" className="mt-0.5 shrink-0 text-[var(--marinara-app-accent-static)]" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

function FieldRow({ label, help, children }: { label: string; help?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1">
        <span className="text-xs font-medium text-[var(--foreground)]">{label}</span>
        {help && <HelpTooltip text={help} />}
      </div>
      {children}
    </div>
  );
}

function warnVoiceDraftDiscarded() {
  toast.warning(i18n.t("tts.voiceChangedBeforeSave"));
}

const TTS_SOURCE_DEFAULTS: Record<TTSSource, { label: string; baseUrl: string; model: string; voice: string }> = {
  openai: {
    label: "OpenAI-compatible",
    baseUrl: "https://api.openai.com/v1",
    model: "tts-1",
    voice: "alloy",
  },
  elevenlabs: {
    label: "ElevenLabs",
    baseUrl: "https://api.elevenlabs.io",
    model: "eleven_multilingual_v2",
    voice: "",
  },
  pockettts: {
    label: "PocketTTS",
    baseUrl: "http://localhost:8000",
    model: "pocket-tts",
    voice: "alba",
  },
  xai: {
    label: "xAI Voice",
    baseUrl: "https://api.x.ai/v1",
    model: "grok-tts",
    voice: "eve",
  },
  builtin: {
    label: "Built-in model (TTS)",
    baseUrl: "",
    model: "kokoro-82m",
    voice: "af_heart",
  },
};

/** A new Audio connection profile starts from the connection's own default voice. */
/** The Source list's value for an Audio connection; the four sources keep their own names. */
type TTSAudioConnectionOption = {
  id: string;
  name: string;
  source: TTSSource;
  baseUrl: string;
  model: string;
  voice: string;
};

/** Audio connections the card can speak with, as the server resolves them (adapter, address, model). */
function readTTSAudioConnectionOptions(connections: unknown[] | undefined): TTSAudioConnectionOption[] {
  return filterTTSConnections((connections ?? []) as Array<Record<string, unknown>>)
    .filter((connection) => typeof connection.id === "string" && typeof connection.name === "string")
    .map((connection) => {
      const audioSource = connection.audioSource;
      const source: TTSSource =
        typeof audioSource === "string" && audioSource in TTS_SOURCE_DEFAULTS
          ? (audioSource as TTSSource)
          : "elevenlabs";
      const text = (value: unknown) => (typeof value === "string" ? value : "");
      return {
        id: connection.id as string,
        name: connection.name as string,
        source,
        baseUrl: text(connection.baseUrl) || TTS_SOURCE_DEFAULTS[source].baseUrl,
        model: text(connection.model) || TTS_SOURCE_DEFAULTS[source].model,
        voice: text(connection.audioVoice),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

type CharacterOption = {
  id: string;
  name: string;
  label: string;
};

type VoiceOption = {
  id: string;
  name: string;
  description?: string | null;
  category?: string | null;
  labels?: Record<string, string | number | boolean | null> | null;
};

type TTSLanguageConnectionOption = {
  id: string;
  name: string;
  model: string;
  defaultForAgents: unknown;
};

function isTTSLanguageConnectionOption(value: unknown): value is TTSLanguageConnectionOption {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const connection = value as Record<string, unknown>;
  return (
    typeof connection.id === "string" &&
    typeof connection.name === "string" &&
    typeof connection.model === "string" &&
    isChatProvider(connection.provider)
  );
}

function isDefaultAgentTTSConnection(connection: TTSLanguageConnectionOption): boolean {
  return connection.defaultForAgents === true || connection.defaultForAgents === "true";
}

function getTtsRequestErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    const payload =
      error.payload && typeof error.payload === "object" && !Array.isArray(error.payload)
        ? (error.payload as Record<string, unknown>)
        : null;
    const rawDetail = payload?.detail;
    const nestedDetail =
      rawDetail && typeof rawDetail === "object" && !Array.isArray(rawDetail)
        ? (rawDetail as Record<string, unknown>)
        : null;
    const detail =
      typeof rawDetail === "string"
        ? rawDetail.trim()
        : typeof nestedDetail?.message === "string"
          ? nestedDetail.message.trim()
          : "";
    return [error.message || fallback, detail].filter(Boolean).join(": ");
  }
  return error instanceof Error && error.message.trim() ? error.message : fallback;
}

function addSavedVoiceOption(options: VoiceOption[], voiceId: string): VoiceOption[] {
  const id = voiceId.trim();
  if (!id || options.some((option) => option.id === id)) return options;
  return [...options, { id, name: id, category: "saved" }];
}

/** The provider's voices plus saved voices the list lacks. */
export function buildTTSVoiceOptions(
  voicesData: TTSVoicesResponse | undefined,
  savedVoices: readonly string[],
): VoiceOption[] {
  let options: VoiceOption[] = voicesData?.voiceOptions ?? (voicesData?.voices ?? []).map((id) => ({ id, name: id }));
  for (const savedVoice of savedVoices) options = addSavedVoiceOption(options, savedVoice);
  return options;
}

/**
 * Whether the pickers ask for an ElevenLabs voice ID because no list could be loaded: no key yet, a failed request or
 * an account without voices. `isFetched` stays true while a later request runs, so the field does not go away while
 * the person types in it.
 */
export function needsElevenLabsVoiceId(
  source: TTSSource,
  { data, isFetched, isFetching }: { data?: TTSVoicesResponse; isFetched: boolean; isFetching: boolean },
): boolean {
  return source === "elevenlabs" && !data?.voices.length && (isFetched || !isFetching);
}

/** What to do about an ElevenLabs list without voices, for the voice ID fields beside it. */
export function ElevenLabsVoiceIdHint({ id }: { id?: string }) {
  const { t: localizeUi } = useUiTranslation();
  return (
    <p id={id} className="text-[0.6875rem] leading-relaxed text-[var(--muted-foreground)]">
      {localizeUi("tts.voiceId.hint")}
    </p>
  );
}

function formatVoiceOptionLabel(option: VoiceOption): string {
  if (option.category === "saved") return translate("ui.panels.ttsconfigcard.savedVoiceNotListed", { id: option.id });
  return option.name === option.id ? option.id : `${option.name} (${option.id})`;
}

function formatCacheBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value >= 10 || unitIndex === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[unitIndex]}`;
}

function extensionForTTSBlob(blob: Blob): string {
  const type = blob.type.toLowerCase();
  if (type.includes("mpeg") || type.includes("mp3")) return "mp3";
  if (type.includes("wav")) return "wav";
  if (type.includes("ogg")) return "ogg";
  if (type.includes("webm")) return "webm";
  if (type.includes("mp4") || type.includes("m4a")) return "m4a";
  return "audio";
}

function safeTTSFileStem(value: string): string {
  return (
    value
      .replace(/[^a-z0-9._-]+/gi, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 80) || "tts-clip"
  );
}

function downloadTTSClip(entry: CachedTTSAudioExportEntry, index: number): Promise<void> {
  return saveBlobToDevice(
    entry.blob,
    `${String(index + 1).padStart(3, "0")}-${safeTTSFileStem(entry.key)}.${extensionForTTSBlob(entry.blob)}`,
  );
}

const ELEVENLABS_DEFAULT_MALE_VOICE_NAMES = new Set([
  "adam",
  "antoni",
  "arnold",
  "baxter",
  "bill",
  "brian",
  "callum",
  "caleb",
  "charlie",
  "chris",
  "clyde",
  "daniel",
  "darian",
  "dave",
  "drew",
  "eddie",
  "eldrin",
  "eric",
  "ethan",
  "fin",
  "finley",
  "george",
  "giovanni",
  "harry",
  "james",
  "jeremy",
  "joseph",
  "josh",
  "kaelen",
  "kellan",
  "lawrence",
  "liam",
  "michael",
  "patrick",
  "paul",
  "roger",
  "river",
  "ryan",
  "sam",
  "sawyer",
  "thomas",
  "warren",
  "will",
  "wyatt",
]);

const ELEVENLABS_DEFAULT_FEMALE_VOICE_NAMES = new Set([
  "alice",
  "alicia",
  "aria",
  "charlotte",
  "domi",
  "dorothy",
  "elli",
  "elara",
  "elowen",
  "emily",
  "florence",
  "freya",
  "gigi",
  "glinda",
  "grace",
  "jade",
  "jessica",
  "laura",
  "lily",
  "maisie",
  "matilda",
  "mimi",
  "nicole",
  "rachel",
  "river",
  "sarah",
  "serena",
  "talia",
]);

function normalizeVoiceName(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function readVoiceMetadata(option: VoiceOption): string {
  return [
    option.name,
    option.id,
    option.description,
    option.category,
    ...Object.entries(option.labels ?? {}).flatMap(([key, value]) => [key, String(value ?? "")]),
  ]
    .filter(Boolean)
    .map(String)
    .join(" ");
}

function inferVoiceOptionGender(option: VoiceOption): "male" | "female" | null {
  // The voice's own label wins: a male voice's description can mention a girl.
  const label = Object.entries(option.labels ?? {}).find(([key]) => key.toLowerCase() === "gender")?.[1];
  const labelled = normalizeVoiceName(String(label ?? ""));
  if (labelled === "male" || labelled === "female") return labelled;
  const metadata = normalizeVoiceName(readVoiceMetadata(option));
  if (/\b(female|feminine|woman|girl|lady)\b/.test(metadata)) return "female";
  if (/\b(male|masculine|man|boy|gentleman)\b/.test(metadata)) return "male";
  return null;
}

function isElevenLabsVoiceForGender(option: VoiceOption, gender: "male" | "female", names: Set<string>): boolean {
  const inferredGender = inferVoiceOptionGender(option);
  if (inferredGender) return inferredGender === gender;

  const normalizedName = normalizeVoiceName(option.name);
  const normalizedId = normalizeVoiceName(option.id);
  return names.has(normalizedName) || names.has(normalizedId);
}

/**
 * The voices one of the two NPC lists offers: those known to be of its gender, then those whose gender is unknown, as
 * cloned and designed voices often are. A voice of the other gender shows only while it is ticked. Without a voice known
 * to be of the list's gender, every voice is offered.
 */
function npcVoiceOptions(
  options: VoiceOption[],
  matched: VoiceOption[],
  otherGender: VoiceOption[],
  ticked: string[],
): VoiceOption[] {
  let offered = options;
  if (matched.length > 0) {
    const rest = options.filter((option) => !matched.includes(option));
    offered = [
      ...matched,
      ...rest.filter((option) => otherGender.includes(option) && ticked.includes(option.id)),
      ...rest.filter((option) => !otherGender.includes(option)),
    ];
  }
  for (const voiceId of ticked) offered = addSavedVoiceOption(offered, voiceId);
  return offered;
}

function sameStringSet(left: string[], right: string[]): boolean {
  if (left.length === 0 || right.length === 0 || left.length !== right.length) return false;
  const rightSet = new Set(right);
  return left.every((value) => rightSet.has(value));
}

/** A heading between the groups of the Voice job's settings. */
function TtsSectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="pt-2 text-[0.6875rem] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
      {children}
    </h3>
  );
}

function ToggleRow({
  label,
  help,
  checked,
  onChange,
}: {
  label: string;
  help?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return <SettingsCheckbox label={label} help={help} checked={checked} onChange={onChange} align="between" />;
}

type TtsSearchableSelectOption = {
  id: string;
  label: string;
  searchText: string;
  disabled?: boolean;
};

// The "none" row: the field's placeholder, picked to clear the value.
const TTS_NONE = "__none__";

/** The card's voice and speaker lists: the shared Select (#9468), searchable once they run long. */
function TtsSearchableSelect({
  value,
  options,
  disabled,
  placeholder,
  ariaLabel,
  optionKind,
  compact = false,
  allowTyped = false,
  onChange,
}: {
  value: string;
  options: TtsSearchableSelectOption[];
  disabled: boolean;
  placeholder: string;
  ariaLabel: string;
  optionKind: "character" | "voice";
  compact?: boolean;
  /** Also take a voice the list does not hold, such as a mix. */
  allowTyped?: boolean;
  onChange: (value: string) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const icon = optionKind === "character" ? <UserRound size="0.75rem" /> : <Volume2 size="0.75rem" />;
  return (
    <div className="min-w-0 flex-1">
      <Select
        label={ariaLabel}
        value={value || TTS_NONE}
        options={[
          { value: TTS_NONE, label: placeholder, icon },
          ...options.map((option) => ({
            value: option.id,
            label: option.label,
            searchText: option.searchText,
            icon,
            disabledReason: option.disabled ? localizeUi("tts.assignments.alreadyHasVoice") : undefined,
          })),
          // A saved value the list no longer offers (a deleted character, a list still loading) still shows as itself,
          // as a saved voice does, instead of reading as unassigned.
          ...(value && !allowTyped && !options.some((option) => option.id === value)
            ? [{ value, label: value, icon }]
            : []),
        ]}
        onChange={(next) => onChange(next === TTS_NONE ? "" : next)}
        disabled={disabled}
        searchable={options.length > 8}
        typed={
          allowTyped
            ? {
                rowLabel: (voice) => localizeUi("ui.panels.ttsconfigcard.useTypedVoice", { voice }),
                searchLabel: localizeUi("ui.panels.ttsconfigcard.searchOrTypeVoice"),
                icon,
              }
            : undefined
        }
        className={cn("mari-chrome-field w-full min-w-0 cursor-pointer", compact && "mari-chrome-field--compact")}
      />
    </div>
  );
}

export function VoiceSelect({
  value,
  options,
  disabled,
  placeholder,
  ariaLabel,
  compact = false,
  onChange,
}: {
  value: string;
  options: VoiceOption[];
  disabled: boolean;
  placeholder: string;
  ariaLabel: string;
  compact?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <TtsSearchableSelect
      value={value}
      options={options.map((option) => ({
        id: option.id,
        label: formatVoiceOptionLabel(option),
        searchText: readVoiceMetadata(option),
      }))}
      disabled={disabled}
      placeholder={placeholder}
      ariaLabel={ariaLabel}
      optionKind="voice"
      compact={compact}
      onChange={onChange}
    />
  );
}

/** The voice list for a server that also takes voices it does not list, such as a Kokoro mix: type one to use it. */
export function CustomizableVoiceSelect({
  value,
  options,
  placeholder,
  ariaLabel,
  testId,
  compact = false,
  onChange,
}: {
  value: string;
  options: VoiceOption[];
  placeholder: string;
  ariaLabel: string;
  testId: string;
  compact?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex min-w-0 flex-1" data-testid={testId}>
      <TtsSearchableSelect
        value={value}
        // A picked voice the server does not list counts as typed, so it can be changed in the search box.
        options={options
          .filter((option) => option.category !== "saved" || option.id !== value)
          .map((option) => ({
            id: option.id,
            label: formatVoiceOptionLabel(option),
            searchText: readVoiceMetadata(option),
          }))}
        disabled={false}
        placeholder={placeholder}
        ariaLabel={ariaLabel}
        optionKind="voice"
        compact={compact}
        allowTyped
        onChange={onChange}
      />
    </div>
  );
}

/** A voice ID typed by hand, for an ElevenLabs account whose voices cannot be listed. */
export function CustomizableVoiceInput({
  value,
  options,
  placeholder,
  ariaLabel,
  describedBy,
  testId,
  compact = false,
  onChange,
  onCommit,
}: {
  value: string;
  options: VoiceOption[];
  placeholder: string;
  ariaLabel: string;
  /** The ID of a text that explains the field. */
  describedBy?: string;
  testId: string;
  compact?: boolean;
  onChange: (value: string) => void;
  /** Runs when the field is left, which Enter does too, for a caller that saves the finished text and not every letter. */
  onCommit?: () => void;
}) {
  const listId = useId();
  return (
    <div className="min-w-0 flex-1">
      <Input
        type="text"
        list={listId}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onCommit}
        onKeyDown={(event) => {
          if (event.key === "Enter" && onCommit) event.currentTarget.blur();
        }}
        compact={compact}
        className="w-full"
        placeholder={placeholder}
        aria-label={ariaLabel}
        aria-describedby={describedBy}
        autoComplete="off"
        data-testid={testId}
      />
      <datalist id={listId}>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {formatVoiceOptionLabel(option)}
          </option>
        ))}
      </datalist>
    </div>
  );
}

function CharacterSelect({
  value,
  options,
  assignedCharacterIds,
  onChange,
}: {
  value: string;
  options: CharacterOption[];
  assignedCharacterIds: Set<string>;
  onChange: (value: string) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  return (
    <TtsSearchableSelect
      value={value}
      options={options.map((option) => ({
        id: option.id,
        label: option.label,
        searchText: `${option.name} ${option.label}`,
        disabled: assignedCharacterIds.has(option.id) && option.id !== value,
      }))}
      disabled={options.length === 0}
      placeholder={localizeUi("tts.assignments.selectSpeaker")}
      ariaLabel={localizeUi("tts.assignments.selectSpeaker")}
      optionKind="character"
      onChange={onChange}
    />
  );
}

function PocketTTSVoiceControl({
  value,
  options,
  fetching,
  selectLabel,
  inputLabel,
  onChange,
}: {
  value: string;
  options: VoiceOption[];
  fetching: boolean;
  selectLabel: string;
  inputLabel: string;
  onChange: (value: string) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const selectedServerVoice = options.some((option) => option.id === value) ? value : "";

  return (
    <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
      <div className="relative">
        <Select
          label={selectLabel}
          value={selectedServerVoice || null}
          options={options.map((option) => ({ value: option.id, label: formatVoiceOptionLabel(option) }))}
          onChange={onChange}
          placeholder={
            fetching
              ? localizeUi("ui.panels.pocketttsvoicecontrol.loadingServerVoices")
              : localizeUi("ui.panels.pocketttsvoicecontrol.chooseServerVoice")
          }
          disabled={fetching || options.length === 0}
          className="mari-chrome-field w-full cursor-pointer"
        />
      </div>
      <Input
        aria-label={inputLabel}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full"
        placeholder={localizeUi("ui.panels.pocketttsvoicecontrol.voiceIdUrlOrPath")}
      />
    </div>
  );
}

function NpcDefaultVoicePool({
  label,
  options,
  selected,
  onToggle,
  note,
  voiceIdHintId,
}: {
  label: string;
  options: VoiceOption[];
  selected: string[];
  onToggle: (voiceId: string, checked: boolean) => void;
  note?: string;
  /** Set while no ElevenLabs list could be loaded: voices are then added by ID, as the text with this ID says. */
  voiceIdHintId?: string;
}) {
  const { t: localizeUi } = useUiTranslation();
  const [voiceId, setVoiceId] = useState("");
  return (
    <div role="group" aria-label={label} className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[0.6875rem] font-medium text-[var(--foreground)]">{label}</span>
        <span className="text-[0.625rem] text-[var(--muted-foreground)]">
          {localizeUi("ui.selection.selectedCount", { count: selected.length })}
        </span>
      </div>
      {options.length > 0 ? (
        <div className="grid gap-1 sm:grid-cols-2">
          {options.map((option) => (
            <label
              key={option.id}
              className="flex min-w-0 cursor-pointer items-center gap-2 rounded-lg bg-black/10 px-2 py-1.5 text-xs transition-colors hover:bg-black/20"
            >
              <Checkbox
                checked={selected.includes(option.id)}
                onChange={(e) => onToggle(option.id, e.target.checked)}
                className="h-3 w-3 shrink-0 rounded border-[var(--border)] accent-[var(--primary)]"
              />
              <span className="truncate">{formatVoiceOptionLabel(option)}</span>
            </label>
          ))}
        </div>
      ) : voiceIdHintId ? null : (
        <p className="rounded-lg border border-dashed border-[var(--border)] px-2.5 py-2 text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
          {localizeUi("ui.panels.npcdefaultvoicepool.noProviderVoicesLoadedYet")}
        </p>
      )}
      {voiceIdHintId && (
        <form
          className="flex min-w-0 flex-wrap gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!voiceId.trim()) return;
            onToggle(voiceId.trim(), true);
            setVoiceId("");
          }}
        >
          <Input
            value={voiceId}
            onChange={(event) => setVoiceId(event.target.value)}
            className="min-w-32 flex-1"
            placeholder={localizeUi("tts.voiceId.label")}
            aria-label={localizeUi("tts.voiceId.label")}
            aria-describedby={voiceIdHintId}
            autoComplete="off"
          />
          <Button type="submit" size="small" disabled={!voiceId.trim()} className="shrink-0 text-xs">
            <Plus size="0.75rem" />
            {localizeUi("tts.voiceId.add")}
          </Button>
        </form>
      )}
      {note && <p className="text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">{note}</p>}
    </div>
  );
}

// Main card

export function TTSConfigCard(_props: { defaultExpanded?: boolean } = {}) {
  const { t: localizeUi } = useUiTranslation();
  const { data: savedConfig, isLoading } = useTTSConfig();
  const updateConfig = useUpdateTTSConfig();
  const openModal = useUIStore((s) => s.openModal);
  const { data: characters } = useCharacterListRows();
  const { data: personas } = usePersonas();
  const { data: connections } = useConnections();

  // Local draft state
  const [enabled, setEnabled] = useState(false);
  const [source, setSource] = useState<TTSSource>("openai");
  /** The Audio connection chosen as the Source; empty while one of the four sources is chosen. */
  const [connectionId, setConnectionId] = useState("");
  const [baseUrl, setBaseUrl] = useState("https://api.openai.com/v1");
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState("tts-1");
  const [voice, setVoice] = useState("alloy");
  const [voiceMode, setVoiceMode] = useState<TTSVoiceMode>("single");
  const [voiceAssignments, setVoiceAssignments] = useState<TTSVoiceAssignment[]>([]);
  const [narratorVoiceEnabled, setNarratorVoiceEnabled] = useState(false);
  const [narratorVoice, setNarratorVoice] = useState("");
  /** The narrator's own source (#9970): "" for the character voices' source, an Audio connection or the built-in model. */
  const [narratorSource, setNarratorSource] = useState("");
  const [narratorSourceVoice, setNarratorSourceVoice] = useState("");
  const [npcDefaultVoicesEnabled, setNpcDefaultVoicesEnabled] = useState(false);
  const [npcDefaultMaleVoices, setNpcDefaultMaleVoices] = useState<string[]>([]);
  const [npcDefaultFemaleVoices, setNpcDefaultFemaleVoices] = useState<string[]>([]);
  const [speed, setSpeed] = useState(1.0);
  const [elevenLabsStability, setElevenLabsStability] = useState(0.5);
  const [elevenLabsLanguageCode, setElevenLabsLanguageCode] = useState("");
  const [elevenLabsGameSoundEffects, setElevenLabsGameSoundEffects] = useState(false);
  const [elevenLabsGameMusic, setElevenLabsGameMusic] = useState(false);
  const [autoplayRP, setAutoplayRP] = useState(false);
  const [autoplayConvo, setAutoplayConvo] = useState(false);
  const [autoplayGame, setAutoplayGame] = useState(false);
  const [autoplayPersona, setAutoplayPersona] = useState(true);
  const [localPlayback, setLocalPlayback] = useState(LOCAL_TTS_PLAYBACK_DEFAULTS);
  const [progressivePlayback, setProgressivePlayback] = useState(false);
  const [dialogueOnly, setDialogueOnly] = useState(false);
  const [skipTagContent, setSkipTagContent] = useState(false);
  const [skipCodeBlocks, setSkipCodeBlocks] = useState(true);
  const [skipBracketedText, setSkipBracketedText] = useState(false);
  const [skipEmojis, setSkipEmojis] = useState(true);
  const [roleplaySpeakerExtractorEnabled, setRoleplaySpeakerExtractorEnabled] = useState(false);
  const [roleplaySpeakerExtractorConnectionId, setRoleplaySpeakerExtractorConnectionId] = useState("");
  const [roleplaySpeakerExtractorEmotionsEnabled, setRoleplaySpeakerExtractorEmotionsEnabled] = useState(false);
  const [dialoguePauseSeconds, setDialoguePauseSeconds] = useState(TTS_DIALOGUE_PAUSE_DEFAULT_SECONDS);
  const [audioFormat, setAudioFormat] = useState<TTSAudioFormat>("mp3");
  /** Null until switched: then the model name decides. */
  const [sendEmotion, setSendEmotion] = useState<boolean | null>(null);
  const [requestTimeoutMs, setRequestTimeoutMs] = useState<number>(TTS_REQUEST_TIMEOUT_MS.default);
  const [callAudioEnabled, setCallAudioEnabled] = useState(false);
  const [callAudioInputMode, setCallAudioInputMode] = useState<TTSConversationCallAudioInputMode>("local_whisper");
  const [callVideoInputEnabled, setCallVideoInputEnabled] = useState(false);
  const [callCharacterVideoEnabled, setCallCharacterVideoEnabled] = useState(false);
  const [callAutomaticVideoClipsEnabled, setCallAutomaticVideoClipsEnabled] = useState(false);
  const [callCustomVideoClipsEnabled, setCallCustomVideoClipsEnabled] = useState(false);

  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The edit waiting for the debounce; closing the card (or the Add window around it) still saves it.
  const pendingSaveRef = useRef<TTSConfig | null>(null);
  // Saves not answered yet. A refetch that lands meanwhile can be older than the draft.
  const savesInFlightRef = useRef(0);
  const { mutateAsync: putConfig } = updateConfig;
  const voiceJobMoved = useVoiceJobMoved();
  const statusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sourceProfilesRef = useRef<TTSSourceProfiles>({});
  const connectionProfilesRef = useRef<Record<string, TTSConnectionProfile>>({});
  const [ttsState, setTTSState] = useState(ttsService.getState());
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [ttsCacheSummary, setTtsCacheSummary] = useState({ count: 0, bytes: 0 });
  const [exportingTtsCache, setExportingTtsCache] = useState(false);

  const audioConnectionOptions = useMemo(() => readTTSAudioConnectionOptions(connections), [connections]);
  // Only once the list has loaded, so a chosen connection is not reported missing while it loads.
  const isConnectionMissing = (id: string) =>
    !!id && connections !== undefined && !audioConnectionOptions.some((connection) => connection.id === id);
  const selectedConnection = audioConnectionOptions.find((option) => option.id === connectionId);
  const builtinTts = useBuiltinTts();
  const smallModelsRun = useSmallModelsRun();
  const unavailableText = useLocalModelUnavailableText();
  const builtinTtsAvailable = smallModelsRun && Boolean(builtinTts.data?.activeModelId);
  // The Voice job's sources on this device can read narration too, as `tts-source:` values.
  const narratorDeviceSources = savedConfig ? voiceSources(savedConfig, builtinTtsAvailable) : [];
  const narratorDeviceSource = ttsSourceOfConnectionId(narratorSource);
  // The kind of the narrator's own source while it can speak; null for the main source or a source that is gone.
  const narratorSourceKind: TTSSource | null = narratorDeviceSource
    ? narratorDeviceSources.includes(narratorDeviceSource)
      ? narratorDeviceSource
      : null
    : (audioConnectionOptions.find((option) => option.id === narratorSource)?.source ?? null);
  // Only once its list has loaded, so a chosen source is not reported missing while it loads.
  const narratorSourceMissing =
    !!narratorSource &&
    !narratorSourceKind &&
    (narratorDeviceSource === "builtin"
      ? builtinTts.fetchStatus === "idle"
      : narratorDeviceSource
        ? !!savedConfig
        : connections !== undefined);
  const {
    data: narratorSourceVoicesData,
    isFetched: narratorSourceVoicesFetched,
    isFetching: fetchingNarratorSourceVoices,
    refetch: refetchNarratorSourceVoices,
  } = useTTSSourceVoices(narratorSource, narratorVoiceEnabled && narratorSourceKind !== null);

  // Voice fetch — keyed on the *saved* baseUrl so it only refetches when saved
  const savedSource = savedConfig?.source ?? "openai";
  const savedConnectionId = savedConfig?.connectionId ?? "";
  const savedChoiceUsable = !isConnectionMissing(savedConnectionId);
  const {
    data: voicesData,
    isFetched: voicesFetched,
    isFetching: fetchingVoices,
    refetch: refetchVoices,
    isError: voicesError,
    error: voicesRequestError,
  } = useTTSVoices(
    savedSource,
    savedConfig?.baseUrl ?? TTS_SOURCE_DEFAULTS[savedSource].baseUrl,
    (savedConfig?.enabled ?? false) && savedChoiceUsable,
    savedConnectionId,
  );
  const { refetch: refetchModels } = useTTSModels(
    savedSource,
    savedConfig?.baseUrl ?? TTS_SOURCE_DEFAULTS[savedSource].baseUrl,
    // A connection's model is set on the connection, so the card lists models only for its own sources.
    (savedConfig?.enabled ?? false) && !savedConnectionId,
    savedConnectionId,
  );

  // Populate draft from server on load. The refetch after an earlier save must not take back a newer edit that
  // is still waiting or being saved, such as the speaker picked right after "Add voice" saved its new row.
  useEffect(() => {
    // A draft belongs to the Voice selection it was made against.
    if (savedConfig && pendingSaveRef.current && voiceJobMoved(pendingSaveRef.current)) {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
      pendingSaveRef.current = null;
      warnVoiceDraftDiscarded();
    }
    if (!savedConfig || pendingSaveRef.current || savesInFlightRef.current > 0) return;
    setEnabled(savedConfig.enabled);
    setSource(savedConfig.source ?? "openai");
    setConnectionId(savedConfig.connectionId ?? "");
    setBaseUrl(savedConfig.baseUrl);
    setApiKey(savedConfig.apiKey); // masked value from server
    setModel(savedConfig.model);
    setVoice(savedConfig.voice);
    setVoiceMode(savedConfig.voiceMode ?? "single");
    setVoiceAssignments(savedConfig.voiceAssignments ?? []);
    setNarratorVoiceEnabled(savedConfig.narratorVoiceEnabled ?? false);
    setNarratorVoice(savedConfig.narratorVoice ?? "");
    setNarratorSource(savedConfig.narratorSource ?? "");
    setNarratorSourceVoice(savedConfig.narratorSourceVoice ?? "");
    setNpcDefaultVoicesEnabled(savedConfig.npcDefaultVoicesEnabled ?? false);
    setNpcDefaultMaleVoices(savedConfig.npcDefaultMaleVoices ?? []);
    setNpcDefaultFemaleVoices(savedConfig.npcDefaultFemaleVoices ?? []);
    setSpeed(savedConfig.speed);
    setElevenLabsStability(savedConfig.elevenLabsStability ?? 0.5);
    setElevenLabsLanguageCode(savedConfig.elevenLabsLanguageCode ?? "");
    setElevenLabsGameSoundEffects(savedConfig.elevenLabsGameSoundEffects ?? false);
    setElevenLabsGameMusic(savedConfig.elevenLabsGameMusic ?? false);
    setAutoplayRP(savedConfig.autoplayRP);
    setAutoplayConvo(savedConfig.autoplayConvo);
    setAutoplayGame(savedConfig.autoplayGame);
    setAutoplayPersona(savedConfig.autoplayPersona ?? true);
    setLocalPlayback(savedConfig.localPlayback ?? LOCAL_TTS_PLAYBACK_DEFAULTS);
    setProgressivePlayback(savedConfig.progressivePlayback ?? false);
    setDialogueOnly(savedConfig.dialogueOnly ?? false);
    setSkipTagContent(savedConfig.skipTagContent ?? false);
    setSkipCodeBlocks(savedConfig.skipCodeBlocks ?? true);
    setSkipBracketedText(savedConfig.skipBracketedText ?? false);
    setSkipEmojis(savedConfig.skipEmojis ?? true);
    setRoleplaySpeakerExtractorEnabled(savedConfig.roleplaySpeakerExtractorEnabled ?? false);
    setRoleplaySpeakerExtractorConnectionId(savedConfig.roleplaySpeakerExtractorConnectionId ?? "");
    setRoleplaySpeakerExtractorEmotionsEnabled(savedConfig.roleplaySpeakerExtractorEmotionsEnabled ?? false);
    setDialoguePauseSeconds((savedConfig.dialoguePauseMs ?? TTS_DIALOGUE_PAUSE_DEFAULT_SECONDS * 1000) / 1000);
    setAudioFormat(savedConfig.audioFormat ?? "mp3");
    setSendEmotion(savedConfig.sendEmotion ?? null);
    setRequestTimeoutMs(savedConfig.requestTimeoutMs ?? TTS_REQUEST_TIMEOUT_MS.default);
    setCallAudioEnabled(savedConfig.callAudioEnabled ?? false);
    setCallAudioInputMode(savedConfig.callAudioInputMode ?? "local_whisper");
    setCallVideoInputEnabled(savedConfig.callVideoInputEnabled ?? false);
    setCallCharacterVideoEnabled(savedConfig.callCharacterVideoEnabled ?? false);
    setCallAutomaticVideoClipsEnabled(savedConfig.callAutomaticVideoClipsEnabled ?? false);
    setCallCustomVideoClipsEnabled(savedConfig.callCustomVideoClipsEnabled ?? false);
    sourceProfilesRef.current = savedConfig.sourceProfiles ?? {};
    connectionProfilesRef.current = savedConfig.connectionProfiles ?? {};
    setSaveStatus("idle");
  }, [savedConfig, voiceJobMoved]);

  // The chosen connection can change in its own editor; show the adapter, address and model it has now.
  useEffect(() => {
    if (!selectedConnection) return;
    setSource(selectedConnection.source);
    setBaseUrl(selectedConnection.baseUrl);
    setModel(selectedConnection.model);
  }, [selectedConnection]);

  // Track TTS playback state for the preview button
  useEffect(
    () =>
      ttsService.subscribe((s) => {
        setTTSState(s);
        if (s === "error") {
          setPreviewError(ttsService.getLastError() ?? translate("ui.panels.ttsconfigcard.previewFailed"));
        }
      }),
    [],
  );

  // Clear debounce timer on unmount, and send the edit it was holding
  useEffect(
    () => () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      const pending = pendingSaveRef.current;
      if (pending) {
        if (voiceJobMoved(pending)) warnVoiceDraftDiscarded();
        else void putConfig(pending).catch(() => undefined);
      }
      if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    },
    [putConfig, voiceJobMoved],
  );

  useEffect(() => {
    let cancelled = false;
    void listCachedTTSAudioMeta().then((entries) => {
      if (cancelled) return;
      setTtsCacheSummary({
        count: entries.length,
        bytes: entries.reduce((total, entry) => total + Math.max(0, entry.size || 0), 0),
      });
    });
    return () => {
      cancelled = true;
    };
  }, [ttsState]);

  const buildPayload = (overrides?: Partial<TTSConfig>): TTSConfig => ({
    enabled,
    source,
    baseUrl,
    apiKey: apiKey === TTS_API_KEY_MASK ? TTS_API_KEY_MASK : apiKey,
    model,
    voice,
    voiceMode,
    voiceAssignments,
    narratorVoiceEnabled,
    narratorVoice,
    narratorSource,
    narratorSourceVoice,
    npcDefaultVoicesEnabled,
    npcDefaultMaleVoices,
    npcDefaultFemaleVoices,
    speed,
    elevenLabsStability,
    elevenLabsLanguageCode,
    elevenLabsGameSoundEffects,
    elevenLabsGameMusic,
    autoplayRP,
    autoplayConvo,
    autoplayGame,
    autoplayPersona,
    progressivePlayback,
    localPlayback,
    dialogueOnly,
    skipTagContent,
    skipCodeBlocks,
    skipBracketedText,
    skipEmojis,
    roleplaySpeakerExtractorEnabled,
    roleplaySpeakerExtractorConnectionId,
    roleplaySpeakerExtractorEmotionsEnabled,
    dialoguePauseMs: dialoguePauseSeconds * 1000,
    audioFormat,
    sendEmotion,
    requestTimeoutMs,
    callAudioEnabled,
    callSttConnectionId: "",
    callSttModel: "",
    callAudioInputMode,
    callVideoInputEnabled,
    callCharacterVideoEnabled,
    callAutomaticVideoClipsEnabled,
    callCustomVideoClipsEnabled,
    // Soundboard is intentionally always-on for Conversation Calls. Saving this card also migrates old false values.
    callSoundboardEnabled: true,
    sourceProfiles: sourceProfilesRef.current,
    connectionId,
    connectionProfiles: connectionProfilesRef.current,
    ...overrides,
  });

  const saveNow = async (payload: TTSConfig) => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    pendingSaveRef.current = null;
    if (voiceJobMoved(payload)) {
      warnVoiceDraftDiscarded();
      return;
    }
    setSaveStatus("saving");
    savesInFlightRef.current += 1;
    try {
      await updateConfig.mutateAsync(payload);
    } finally {
      savesInFlightRef.current -= 1;
    }
    setSaveStatus("saved");
    if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    statusTimerRef.current = setTimeout(() => {
      setSaveStatus((s) => (s === "saved" ? "idle" : s));
      statusTimerRef.current = null;
    }, 2000);
  };

  const changeLocalPlayback = (key: keyof typeof localPlayback, value: number) => {
    const next = { ...localPlayback, [key]: value };
    setLocalPlayback(next);
    mark({ localPlayback: next });
  };

  const mark = (overrides?: Partial<TTSConfig>) => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    setSaveStatus("idle");
    setPreviewError(null);
    const payload = buildPayload(overrides);
    pendingSaveRef.current = payload;
    saveTimerRef.current = setTimeout(async () => {
      try {
        await saveNow(payload);
      } catch {
        setSaveStatus("error");
        toast.error(localizeUi("ui.panels.ttsconfigcard.failedToSaveTtsSettings"));
      }
    }, 600);
  };

  const handlePreview = () => {
    if (ttsState === "playing" || ttsState === "loading" || ttsState === "blocked") {
      ttsService.stop();
      return;
    }
    setPreviewError(null);
    void (async () => {
      const payload = buildPayload();
      const previewVoice =
        payload.voice || payload.voiceAssignments.find((assignment) => assignment.voice)?.voice || "";
      if (payload.source === "elevenlabs" && !previewVoice) {
        toast.error(localizeUi("ui.panels.ttsconfigcard.selectAnElevenlabsVoiceBeforePreviewing"));
        return;
      }

      ttsService.preparePlayback();
      try {
        try {
          await saveNow(payload);
        } catch {
          setSaveStatus("error");
          throw new Error(localizeUi("ui.panels.ttsconfigcard.previewSaveFailed"));
        }
        await ttsService.speak("Hello! This is a preview of the text to speech voice.", "tts-preview", {
          throwOnError: true,
          voice: previewVoice,
          // The preview tests this card's own choice (its source settings, or
          // the Audio connection chosen as its Source), not whatever audio
          // connection is the category default.
          audioConnectionId: "",
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : localizeUi("ui.panels.ttsconfigcard.previewFailed");
        setPreviewError(message);
        toast.error(message);
      }
    })();
  };

  const handleExportCachedClips = async () => {
    setExportingTtsCache(true);
    try {
      const entries = await listCachedTTSAudioEntries();
      if (entries.length === 0) {
        toast.info(localizeUi("ui.panels.ttsconfigcard.noCachedTtsClipsToExportYet"));
        setTtsCacheSummary({ count: 0, bytes: 0 });
        return;
      }

      await Promise.all(entries.map((entry, index) => downloadTTSClip(entry, index)));
      setTtsCacheSummary({
        count: entries.length,
        bytes: entries.reduce((total, entry) => total + Math.max(0, entry.size || entry.blob.size), 0),
      });
      toast.success(localizeUi("connections.device.ttsClipsExported", { count: entries.length }));
    } catch {
      toast.error(localizeUi("ui.panels.ttsconfigcard.failedToExportCachedTtsClips"));
    } finally {
      setExportingTtsCache(false);
    }
  };

  const handleRefreshVoices = async () => {
    // An Audio connection's model is set on the connection, so only its voices are refreshed here.
    const refreshModels = source === "elevenlabs" && !connectionId;
    try {
      await saveNow(buildPayload());
      const [voiceResult, modelResult] = await Promise.all([
        refetchVoices(),
        refreshModels ? refetchModels() : Promise.resolve(null),
      ]);
      if (voiceResult.error) throw voiceResult.error;
      if (modelResult?.error) throw modelResult.error;
      toast.success(
        refreshModels
          ? localizeUi("ui.panels.ttsconfigcard.elevenlabsVoicesAndModelsRefreshed")
          : localizeUi("ui.panels.ttsconfigcard.voicesRefreshed"),
      );
    } catch (error) {
      setSaveStatus("error");
      toast.error(getTtsRequestErrorMessage(error, localizeUi("ui.panels.ttsconfigcard.couldNotRefreshVoices")));
    }
  };

  const voiceOptions = useMemo(
    () =>
      buildTTSVoiceOptions(voicesData, [
        voice,
        narratorVoice,
        ...voiceAssignments.map((assignment) => assignment.voice),
        ...npcDefaultMaleVoices,
        ...npcDefaultFemaleVoices,
      ]),
    [narratorVoice, npcDefaultFemaleVoices, npcDefaultMaleVoices, voice, voiceAssignments, voicesData],
  );
  const voiceIdHintId = useId();
  const npcVoiceIdHintId = useId();
  const needsVoiceId = needsElevenLabsVoiceId(source, {
    data: voicesData,
    isFetched: voicesFetched,
    isFetching: fetchingVoices,
  });
  const voicesErrorMessage = voicesError
    ? getTtsRequestErrorMessage(voicesRequestError, localizeUi("ui.panels.ttsconfigcard.couldNotRefreshVoices"))
    : null;
  const selectedConnectionMissing = isConnectionMissing(connectionId);
  // Saved voices the chosen connection does not offer. Only its own list counts, never a built-in fallback.
  const voicesMissingFromConnection = useMemo(() => {
    if (!connectionId || savedConnectionId !== connectionId || !voicesData?.fromProvider) return [];
    const offered = new Set(voicesData.voices);
    const saved = [
      voice,
      ...(voiceMode === "per-character" ? voiceAssignments.map((assignment) => assignment.voice) : []),
      ...(narratorVoiceEnabled ? [narratorVoice] : []),
      ...(npcDefaultVoicesEnabled ? [...npcDefaultMaleVoices, ...npcDefaultFemaleVoices] : []),
    ].map((savedVoice) => savedVoice.trim());
    return [...new Set(saved)].filter((savedVoice) => savedVoice && !offered.has(savedVoice));
  }, [
    connectionId,
    narratorVoice,
    narratorVoiceEnabled,
    npcDefaultFemaleVoices,
    npcDefaultMaleVoices,
    npcDefaultVoicesEnabled,
    savedConnectionId,
    voice,
    voiceAssignments,
    voiceMode,
    voicesData,
  ]);
  const canRefreshVoices = connectionId
    ? !selectedConnectionMissing
    : Boolean(baseUrl.trim()) && (source !== "elevenlabs" || Boolean(apiKey.trim()));
  // A loaded ElevenLabs list is the whole account, so a saved voice it lacks is gone and not offered to NPCs.
  const npcVoiceCandidates = useMemo(
    () =>
      source === "elevenlabs" && voicesData?.voices.length
        ? voiceOptions.filter((option) => option.category !== "saved")
        : voiceOptions,
    [source, voiceOptions, voicesData],
  );
  const matchedMaleVoiceOptions = useMemo(
    () =>
      npcVoiceCandidates.filter((option) =>
        isElevenLabsVoiceForGender(option, "male", ELEVENLABS_DEFAULT_MALE_VOICE_NAMES),
      ),
    [npcVoiceCandidates],
  );
  const matchedFemaleVoiceOptions = useMemo(
    () =>
      npcVoiceCandidates.filter((option) =>
        isElevenLabsVoiceForGender(option, "female", ELEVENLABS_DEFAULT_FEMALE_VOICE_NAMES),
      ),
    [npcVoiceCandidates],
  );
  const maleNpcVoiceOptions = useMemo(
    () => npcVoiceOptions(npcVoiceCandidates, matchedMaleVoiceOptions, matchedFemaleVoiceOptions, npcDefaultMaleVoices),
    [matchedFemaleVoiceOptions, matchedMaleVoiceOptions, npcDefaultMaleVoices, npcVoiceCandidates],
  );
  const femaleNpcVoiceOptions = useMemo(
    () =>
      npcVoiceOptions(npcVoiceCandidates, matchedFemaleVoiceOptions, matchedMaleVoiceOptions, npcDefaultFemaleVoices),
    [matchedFemaleVoiceOptions, matchedMaleVoiceOptions, npcDefaultFemaleVoices, npcVoiceCandidates],
  );
  const unknownGenderNote = npcVoiceCandidates.some(
    (option) => !matchedMaleVoiceOptions.includes(option) && !matchedFemaleVoiceOptions.includes(option),
  )
    ? localizeUi("ui.panels.ttsconfigcard.unknownGenderVoicesLast")
    : undefined;
  const showNpcVoiceNotes = !needsVoiceId && npcVoiceCandidates.length > 0;
  const maleNpcVoiceNote = !showNpcVoiceNotes
    ? undefined
    : matchedMaleVoiceOptions.length === 0
      ? localizeUi("ui.panels.ttsconfigcard.noKnownMaleVoices")
      : unknownGenderNote;
  const femaleNpcVoiceNote = !showNpcVoiceNotes
    ? undefined
    : matchedFemaleVoiceOptions.length === 0
      ? localizeUi("ui.panels.ttsconfigcard.noKnownFemaleVoices")
      : unknownGenderNote;
  const defaultMaleVoiceIds = useMemo(
    () =>
      (matchedMaleVoiceOptions.length > 0 ? matchedMaleVoiceOptions : npcVoiceCandidates).map((option) => option.id),
    [matchedMaleVoiceOptions, npcVoiceCandidates],
  );
  const defaultFemaleVoiceIds = useMemo(
    () =>
      (matchedFemaleVoiceOptions.length > 0 ? matchedFemaleVoiceOptions : npcVoiceCandidates).map(
        (option) => option.id,
      ),
    [matchedFemaleVoiceOptions, npcVoiceCandidates],
  );
  const characterOptions = useMemo<CharacterOption[]>(() => {
    const characterCards = ((characters ?? []) as Array<{ id?: string; data?: unknown; comment?: string | null }>)
      .map((character) => {
        if (!character.id) return null;
        const info = parseCharacterDisplayData({ data: character.data, comment: character.comment });
        return {
          id: character.id,
          name: info.name,
          label: info.comment ? `${info.name} — ${info.comment}` : info.name,
        };
      })
      .filter((option): option is CharacterOption => Boolean(option));
    const personaCards = (personas ?? [])
      .filter((persona) => Boolean(persona.id))
      .map((persona) => ({
        id: persona.id,
        name: persona.name,
        label: localizeUi("tts.assignments.personaOption", {
          name: persona.comment ? `${persona.name} (${persona.comment})` : persona.name,
        }),
      }));
    return [...characterCards, ...personaCards].sort((a, b) => a.name.localeCompare(b.name));
  }, [characters, personas, localizeUi]);
  const languageConnectionOptions = useMemo(
    () => (connections ?? []).filter(isTTSLanguageConnectionOption).sort((a, b) => a.name.localeCompare(b.name)),
    [connections],
  );
  const defaultAgentConnection = languageConnectionOptions.find(isDefaultAgentTTSConnection) ?? null;
  const assignedCharacterIds = useMemo(
    () => new Set(voiceAssignments.map((assignment) => assignment.characterId).filter(Boolean)),
    [voiceAssignments],
  );
  const allCharactersAssigned =
    characterOptions.length > 0 && characterOptions.every((option) => assignedCharacterIds.has(option.id));
  const selectedSource = TTS_SOURCE_DEFAULTS[source];
  const speechBaseUrl = baseUrl || selectedSource.baseUrl;
  const previewVoice = voice || voiceAssignments.find((assignment) => assignment.voice)?.voice || "";
  const speedMin = source === "elevenlabs" || source === "xai" ? 0.7 : 0.25;
  const speedMax = source === "elevenlabs" ? 1.2 : source === "xai" ? 1.5 : 4.0;
  const speedUnavailable = source === "elevenlabs" && !elevenLabsModelSupportsSpeed(model);
  const speedHelp = speedUnavailable
    ? localizeUi("ui.panels.ttsconfigcard.elevenlabsModelHasNoSpeed")
    : source === "elevenlabs"
      ? localizeUi("ui.panels.ttsconfigcard.speedHelpElevenlabs")
      : source === "xai"
        ? localizeUi("ui.panels.ttsconfigcard.speedHelpXai")
        : localizeUi("ui.panels.ttsconfigcard.speedHelpDefault");
  const speedSliderValue = Math.min(speedMax, Math.max(speedMin, speed));
  const speedLabel =
    (source === "elevenlabs" || source === "xai") && speedSliderValue !== speed
      ? localizeUi("ui.panels.ttsconfigcard.speedClamped", {
          speed: speedSliderValue.toFixed(2),
          saved: speed.toFixed(2),
        })
      : localizeUi("ui.panels.ttsconfigcard.speedValue", { speed: speed.toFixed(2) });
  const previewDisabled =
    !enabled || ttsState === "loading" || selectedConnectionMissing || (source === "elevenlabs" && !previewVoice);
  const previewTitle =
    source === "elevenlabs" && !previewVoice
      ? localizeUi("ui.panels.ttsconfigcard.previewNeedsVoice")
      : !enabled
        ? localizeUi("ui.panels.ttsconfigcard.previewNeedsTts")
        : ttsState === "playing" || ttsState === "blocked"
          ? localizeUi("ui.panels.ttsconfigcard.stopPreview")
          : localizeUi("ui.panels.ttsconfigcard.previewVoice");
  const updateVoiceAssignments = (nextAssignments: TTSVoiceAssignment[]) => {
    setVoiceAssignments(nextAssignments);
    mark({ voiceAssignments: nextAssignments });
  };

  const handleVoiceAssignmentCharacterChange = (index: number, characterId: string) => {
    const character = characterOptions.find((option) => option.id === characterId);
    const nextAssignments = voiceAssignments.map((assignment, assignmentIndex) =>
      assignmentIndex === index
        ? {
            ...assignment,
            characterId,
            characterName: character?.name ?? "",
          }
        : assignment,
    );
    updateVoiceAssignments(nextAssignments);
  };

  const handleVoiceAssignmentVoiceChange = (index: number, nextVoice: string) => {
    const nextAssignments = voiceAssignments.map((assignment, assignmentIndex) =>
      assignmentIndex === index ? { ...assignment, voice: nextVoice } : assignment,
    );
    updateVoiceAssignments(nextAssignments);
  };

  const handleAddVoiceAssignment = () => {
    const nextCharacter =
      characterOptions.find((option) => !assignedCharacterIds.has(option.id)) ?? characterOptions[0] ?? null;
    const nextAssignment: TTSVoiceAssignment = {
      characterId: nextCharacter?.id ?? "",
      characterName: nextCharacter?.name ?? "",
      voice: voiceOptions[0]?.id ?? voice,
    };
    updateVoiceAssignments([...voiceAssignments, nextAssignment]);
  };

  const handleRemoveVoiceAssignment = (index: number) => {
    updateVoiceAssignments(voiceAssignments.filter((_, assignmentIndex) => assignmentIndex !== index));
  };

  const toggleNarratorVoice = (enabled: boolean) => {
    // A connection's service may not know the source's usual voice: OpenRouter and Mistral have no "alloy".
    const usualVoice = selectedConnection ? selectedConnection.voice : selectedSource.voice;
    const nextNarratorVoice = enabled && !narratorVoice ? voice || usualVoice : narratorVoice;
    setNarratorVoiceEnabled(enabled);
    setNarratorVoice(nextNarratorVoice);
    mark({ narratorVoiceEnabled: enabled, narratorVoice: nextNarratorVoice });
  };

  const handleNarratorVoiceChange = (nextVoice: string) => {
    setNarratorVoice(nextVoice);
    mark({ narratorVoice: nextVoice });
  };

  // Another source has other voices, so its voice starts at that source's own default.
  const handleNarratorSourceChange = (nextSource: string) => {
    setNarratorSource(nextSource);
    setNarratorSourceVoice("");
    mark({ narratorSource: nextSource, narratorSourceVoice: "" });
  };

  const handleNarratorSourceVoiceChange = (nextVoice: string) => {
    setNarratorSourceVoice(nextVoice);
    mark({ narratorSourceVoice: nextVoice });
  };

  const narratorIdentity = narratorSource === savedConfig?.narratorSource ? savedConfig?.narratorSourceIdentity : null;
  // While the narrator's own source can speak, the narrator voice is one of its voices; otherwise the main source's.
  const narratorVoiceSource = narratorSourceKind ?? source;
  const narratorVoiceValue = narratorSourceKind ? narratorSourceVoice : narratorVoice;
  const narratorVoiceOptions = narratorSourceKind
    ? buildTTSVoiceOptions(narratorSourceVoicesData, [narratorSourceVoice])
    : voiceOptions;
  const fetchingNarratorVoices = narratorSourceKind ? fetchingNarratorSourceVoices : fetchingVoices;
  const narratorVoiceIdHintId = useId();
  const narratorNeedsVoiceId = narratorSourceKind
    ? needsElevenLabsVoiceId(narratorSourceKind, {
        data: narratorSourceVoicesData,
        isFetched: narratorSourceVoicesFetched,
        isFetching: fetchingNarratorSourceVoices,
      })
    : needsVoiceId;
  const changeNarratorVoice = narratorSourceKind ? handleNarratorSourceVoiceChange : handleNarratorVoiceChange;

  const toggleNpcDefaultVoices = (enabled: boolean) => {
    // The same voices in both lists were filled in before any gender was known, so they are filled in again by gender.
    // Voices of unknown gender may be ticked in both on purpose, so a pair of only those stays.
    const hasId = (options: VoiceOption[], id: string) => options.some((option) => option.id === id);
    const poolsAreUnpartitioned =
      sameStringSet(npcDefaultMaleVoices, npcDefaultFemaleVoices) &&
      npcDefaultMaleVoices.some((id) => hasId(matchedMaleVoiceOptions, id) !== hasId(matchedFemaleVoiceOptions, id));
    // Without a loaded ElevenLabs list there is nothing to fill the pools from but voices saved for other speakers.
    const fillPools = enabled && (source !== "elevenlabs" || Boolean(voicesData?.voices.length));
    const nextMaleVoices =
      fillPools && (npcDefaultMaleVoices.length === 0 || poolsAreUnpartitioned)
        ? defaultMaleVoiceIds
        : npcDefaultMaleVoices;
    const nextFemaleVoices =
      fillPools && (npcDefaultFemaleVoices.length === 0 || poolsAreUnpartitioned)
        ? defaultFemaleVoiceIds
        : npcDefaultFemaleVoices;

    setNpcDefaultVoicesEnabled(enabled);
    setNpcDefaultMaleVoices(nextMaleVoices);
    setNpcDefaultFemaleVoices(nextFemaleVoices);
    mark({
      npcDefaultVoicesEnabled: enabled,
      npcDefaultMaleVoices: nextMaleVoices,
      npcDefaultFemaleVoices: nextFemaleVoices,
    });
  };

  const toggleNpcDefaultVoice = (gender: "male" | "female", voiceId: string, checked: boolean) => {
    const current = gender === "male" ? npcDefaultMaleVoices : npcDefaultFemaleVoices;
    const next = checked ? [...new Set([...current, voiceId])] : current.filter((id) => id !== voiceId);

    if (gender === "male") {
      setNpcDefaultMaleVoices(next);
      mark({ npcDefaultMaleVoices: next });
    } else {
      setNpcDefaultFemaleVoices(next);
      mark({ npcDefaultFemaleVoices: next });
    }
  };

  if (isLoading) return null;

  return (
    <div data-component="TTSConfigCard" className="space-y-4">
      <TtsSectionTitle>{localizeUi("connections.jobSettings.whoSpeaks")}</TtsSectionTitle>
      {enabled && source === "openai" && isEndingOpenAiTtsModel(speechBaseUrl, model || selectedSource.model) && (
        <TtsNotice>{localizeUi("tts.openAiModelEnds")}</TtsNotice>
      )}
      <FieldRow
        label={localizeUi("ui.panels.ttsconfigcard.allCharactersVoice")}
        help={
          source === "elevenlabs"
            ? localizeUi("ui.panels.ttsconfigcard.elevenlabsVoicesAreFetchedByNameAndSavedBy")
            : source === "pockettts"
              ? localizeUi("ui.panels.ttsconfigcard.pocketttsBuiltInOrCustomVoiceFromYourServer")
              : source === "xai"
                ? localizeUi("ui.panels.ttsconfigcard.xaiVoiceIdBuiltInsIncludeEveAraRex")
                : localizeUi(
                    "ui.panels.ttsconfigcard.chooseAProviderVoiceOrEnterACustomOpenaiCompatibleValueSuchAsAKokoroMix",
                  )
        }
      >
        <div className="flex gap-2">
          {source === "pockettts" ? (
            <PocketTTSVoiceControl
              value={voice}
              options={voiceOptions}
              fetching={fetchingVoices}
              selectLabel={localizeUi("ui.panels.ttsconfigcard.pocketServerVoice")}
              inputLabel={localizeUi("ui.panels.ttsconfigcard.pocketVoiceInput")}
              onChange={(nextVoice) => {
                setVoice(nextVoice);
                mark({ voice: nextVoice });
              }}
            />
          ) : source === "openai" ? (
            <CustomizableVoiceSelect
              value={voice}
              options={voiceOptions}
              placeholder={localizeUi("ui.panels.ttsconfigcard.selectVoice")}
              ariaLabel={localizeUi("ui.panels.ttsconfigcard.allCharactersVoice")}
              testId="tts-custom-voice-input-global"
              onChange={(nextVoice) => {
                setVoice(nextVoice);
                mark({ voice: nextVoice });
              }}
            />
          ) : needsVoiceId ? (
            <CustomizableVoiceInput
              value={voice}
              options={voiceOptions}
              placeholder={localizeUi("tts.voiceId.label")}
              describedBy={voiceIdHintId}
              ariaLabel={localizeUi("ui.panels.ttsconfigcard.allCharactersVoice")}
              testId="tts-custom-voice-input-global"
              onChange={(nextVoice) => {
                setVoice(nextVoice);
                mark({ voice: nextVoice });
              }}
            />
          ) : (
            <VoiceSelect
              value={voice}
              options={voiceOptions}
              disabled={fetchingVoices || voiceOptions.length === 0}
              placeholder={
                fetchingVoices
                  ? localizeUi("ui.panels.ttsconfigcard.loadingVoices")
                  : voicesError
                    ? localizeUi("ui.panels.ttsconfigcard.couldNotLoadVoices")
                    : source === "elevenlabs"
                      ? localizeUi("ui.panels.ttsconfigcard.selectAnElevenlabsVoice")
                      : localizeUi("ui.panels.ttsconfigcard.selectVoice")
              }
              ariaLabel={localizeUi("ui.panels.ttsconfigcard.allCharactersVoice")}
              onChange={(nextVoice) => {
                setVoice(nextVoice);
                mark({ voice: nextVoice });
              }}
            />
          )}
          <Button
            onClick={() => void handleRefreshVoices()}
            disabled={fetchingVoices || !canRefreshVoices}
            size="small"
            className="shrink-0 text-xs"
            title={localizeUi("ui.panels.ttsconfigcard.refreshVoicesFromProvider")}
          >
            <RefreshCw size="0.75rem" className={cn(fetchingVoices && "animate-spin")} />
          </Button>
        </div>
        {needsVoiceId && <ElevenLabsVoiceIdHint id={voiceIdHintId} />}
      </FieldRow>

      <FieldRow
        label={localizeUi("ui.panels.ttsconfigcard.characterVoices")}
        help={localizeUi("ui.panels.ttsconfigcard.assignVoicesToSpecificCharactersFromYourCharactersTab")}
      >
        <div className="space-y-2 rounded-lg border border-[var(--border)] p-2">
          <div className="flex justify-end">
            <Button
              onClick={() => void handleRefreshVoices()}
              disabled={fetchingVoices || !canRefreshVoices}
              size="small"
              className="shrink-0 text-xs"
              title={localizeUi("ui.panels.ttsconfigcard.refreshVoicesFromProvider")}
            >
              <RefreshCw size="0.75rem" className={cn(fetchingVoices && "animate-spin")} />
              <span>{localizeUi("ui.panels.ttsconfigcard.refresh")}</span>
            </Button>
          </div>
          {voiceAssignments.map((assignment, index) => (
            <div
              key={`voice-assignment-${index}`}
              className="space-y-2 rounded-lg border border-[var(--border)] bg-[var(--background)]/35 p-2"
            >
              <CharacterSelect
                value={assignment.characterId}
                options={characterOptions}
                assignedCharacterIds={assignedCharacterIds}
                onChange={(characterId) => handleVoiceAssignmentCharacterChange(index, characterId)}
              />
              <div className="flex min-w-0 items-center gap-2">
                {source === "openai" ? (
                  <CustomizableVoiceSelect
                    value={assignment.voice}
                    onChange={(nextVoice) => handleVoiceAssignmentVoiceChange(index, nextVoice)}
                    options={voiceOptions}
                    placeholder={localizeUi("ui.panels.ttsconfigcard.selectVoice")}
                    ariaLabel={localizeUi("ui.panels.ttsconfigcard.characterVoiceFor", {
                      name: assignment.characterName || localizeUi("ui.panels.appearancesettings.character"),
                    })}
                    testId={`tts-custom-voice-input-character-${assignment.characterId || index}`}
                  />
                ) : needsVoiceId ? (
                  <CustomizableVoiceInput
                    value={assignment.voice}
                    onChange={(nextVoice) => handleVoiceAssignmentVoiceChange(index, nextVoice)}
                    options={voiceOptions}
                    placeholder={localizeUi("tts.voiceId.label")}
                    describedBy={voiceIdHintId}
                    ariaLabel={localizeUi("ui.panels.ttsconfigcard.characterVoiceFor", {
                      name: assignment.characterName || localizeUi("ui.panels.appearancesettings.character"),
                    })}
                    testId={`tts-custom-voice-input-character-${assignment.characterId || index}`}
                  />
                ) : (
                  <VoiceSelect
                    value={assignment.voice}
                    onChange={(nextVoice) => handleVoiceAssignmentVoiceChange(index, nextVoice)}
                    disabled={fetchingVoices || voiceOptions.length === 0}
                    options={voiceOptions}
                    placeholder={localizeUi("ui.panels.ttsconfigcard.selectVoice")}
                    ariaLabel={localizeUi("ui.panels.ttsconfigcard.characterVoiceFor", {
                      name: assignment.characterName || localizeUi("ui.panels.appearancesettings.character"),
                    })}
                  />
                )}
                <Button
                  onClick={() => handleRemoveVoiceAssignment(index)}
                  size="small"
                  className="h-9 min-h-0 w-9 shrink-0 p-0"
                  title={localizeUi("ui.panels.ttsconfigcard.removeCharacterVoice")}
                >
                  <X size="0.75rem" />
                </Button>
              </div>
            </div>
          ))}
          <Button
            onClick={characterOptions.length === 0 ? () => openModal("create-character") : handleAddVoiceAssignment}
            disabled={allCharactersAssigned}
            className="w-full text-xs"
          >
            <Plus size="0.75rem" />
            {characterOptions.length === 0
              ? localizeUi("ui.modals.createcharactermodal.createCharacter")
              : localizeUi("ui.panels.ttsconfigcard.addCharacterVoice")}
          </Button>
        </div>
      </FieldRow>

      {voicesError && (
        <p className="rounded-lg border border-[var(--destructive)]/20 bg-[var(--destructive)]/10 px-2.5 py-2 text-[0.6875rem] leading-relaxed text-[var(--destructive)]">
          {voicesErrorMessage}
        </p>
      )}

      {voicesMissingFromConnection.length > 0 && (
        <TtsNotice>
          {localizeUi("tts.connection.voicesNotListed", { voices: voicesMissingFromConnection.join(", ") })}
        </TtsNotice>
      )}

      <FieldRow
        label={localizeUi("ui.panels.ttsconfigcard.narratorVoice")}
        help={localizeUi("ui.panels.ttsconfigcard.useASeparateVoiceForNarratorMessagesGameNarration")}
      >
        <div className="space-y-2 rounded-lg border border-[var(--border)] p-2">
          <ToggleRow
            label={localizeUi("ui.panels.ttsconfigcard.useSeparateNarratorVoice")}
            checked={narratorVoiceEnabled}
            onChange={toggleNarratorVoice}
          />
          {narratorVoiceEnabled && (
            <FieldRow label={localizeUi("tts.narratorSource.label")} help={localizeUi("tts.narratorSource.help")}>
              <ConnectionSelect
                kind="audio"
                job={localizeUi("connections.picker.job.narration")}
                value={narratorSource || null}
                onChange={(id) => handleNarratorSourceChange(id ?? "")}
                defaultLabel={localizeUi("tts.narratorSource.sameAsCharacters")}
                extraOptions={[
                  ...new Set<TTSSource>([
                    ...narratorDeviceSources,
                    ...(narratorDeviceSource ? [narratorDeviceSource] : []),
                    ...(smallModelsRun ? [] : (["builtin"] as const)),
                  ]),
                ].map((deviceSource) => ({
                  value: `${TTS_SOURCE_CONNECTION_PREFIX}${deviceSource}`,
                  label: localizeUi("connections.defaults.onThisDevice", {
                    name: localizeUi(`connections.device.ttsSource.${deviceSource}`),
                  }),
                  ...(deviceSource === "builtin" && !smallModelsRun ? { unavailable: unavailableText("voice") } : {}),
                }))}
                className="cursor-pointer"
              />
            </FieldRow>
          )}
          {narratorVoiceEnabled && narratorSourceMissing && (
            <TtsNotice>{localizeUi("tts.narratorSource.missing")}</TtsNotice>
          )}
          {narratorVoiceEnabled &&
            narratorIdentity?.source === "openai" &&
            isEndingOpenAiTtsModel(narratorIdentity.baseUrl, narratorIdentity.model) && (
              <TtsNotice>{localizeUi("tts.openAiModelEnds")}</TtsNotice>
            )}
          {narratorVoiceEnabled && (
            <div className="flex gap-2 max-sm:flex-col">
              {narratorVoiceSource === "pockettts" ? (
                <PocketTTSVoiceControl
                  value={narratorVoiceValue}
                  options={narratorVoiceOptions}
                  fetching={fetchingNarratorVoices}
                  selectLabel={localizeUi("ui.panels.ttsconfigcard.pocketNarratorServerVoice")}
                  inputLabel={localizeUi("ui.panels.ttsconfigcard.pocketNarratorVoiceInput")}
                  onChange={changeNarratorVoice}
                />
              ) : narratorVoiceSource === "openai" ? (
                <CustomizableVoiceSelect
                  value={narratorVoiceValue}
                  options={narratorVoiceOptions}
                  placeholder={localizeUi("ui.panels.ttsconfigcard.selectVoice")}
                  ariaLabel={localizeUi("ui.panels.ttsconfigcard.narratorVoice")}
                  testId="tts-custom-voice-input-narrator"
                  onChange={changeNarratorVoice}
                />
              ) : narratorNeedsVoiceId ? (
                <CustomizableVoiceInput
                  value={narratorVoiceValue}
                  options={narratorVoiceOptions}
                  placeholder={localizeUi("tts.voiceId.label")}
                  describedBy={narratorVoiceIdHintId}
                  ariaLabel={localizeUi("ui.panels.ttsconfigcard.narratorVoice")}
                  testId="tts-custom-voice-input-narrator"
                  onChange={changeNarratorVoice}
                />
              ) : (
                <VoiceSelect
                  value={narratorVoiceValue}
                  onChange={changeNarratorVoice}
                  disabled={fetchingNarratorVoices || narratorVoiceOptions.length === 0}
                  options={narratorVoiceOptions}
                  placeholder={localizeUi("ui.panels.ttsconfigcard.selectNarratorVoice")}
                  ariaLabel={localizeUi("ui.panels.ttsconfigcard.narratorVoice")}
                />
              )}
              <Button
                onClick={() => void (narratorSourceKind ? refetchNarratorSourceVoices() : handleRefreshVoices())}
                disabled={fetchingNarratorVoices || (!narratorSourceKind && !canRefreshVoices)}
                size="small"
                className="shrink-0 text-xs"
                title={localizeUi("ui.panels.ttsconfigcard.refreshVoicesFromProvider")}
              >
                <RefreshCw size="0.75rem" className={cn(fetchingNarratorVoices && "animate-spin")} />
              </Button>
            </div>
          )}
          {narratorVoiceEnabled && narratorNeedsVoiceId && <ElevenLabsVoiceIdHint id={narratorVoiceIdHintId} />}
          {narratorVoiceEnabled && narratorVoiceSource === "elevenlabs" && !narratorVoiceValue && (
            <p className="text-[0.625rem] leading-relaxed text-amber-300/80">
              {localizeUi("ui.panels.ttsconfigcard.selectANarratorVoiceOrNarrationWillFallBack")}
            </p>
          )}
        </div>
      </FieldRow>

      <FieldRow
        label={localizeUi("ui.panels.ttsconfigcard.randomNpcVoices")}
        help={localizeUi("ui.panels.ttsconfigcard.npcVoicesHelp")}
      >
        <div className="space-y-2 rounded-lg border border-[var(--border)] p-2">
          <ToggleRow
            label={localizeUi("ui.panels.ttsconfigcard.chooseNpcVoices")}
            checked={npcDefaultVoicesEnabled}
            onChange={toggleNpcDefaultVoices}
          />
          {npcDefaultVoicesEnabled && (
            <div className="space-y-3 pt-1">
              {needsVoiceId && <ElevenLabsVoiceIdHint id={npcVoiceIdHintId} />}
              <NpcDefaultVoicePool
                label={localizeUi("ui.panels.ttsconfigcard.maleNpcVoices")}
                options={maleNpcVoiceOptions}
                selected={npcDefaultMaleVoices}
                onToggle={(voiceId, checked) => toggleNpcDefaultVoice("male", voiceId, checked)}
                note={maleNpcVoiceNote}
                voiceIdHintId={needsVoiceId ? npcVoiceIdHintId : undefined}
              />
              <NpcDefaultVoicePool
                label={localizeUi("ui.panels.ttsconfigcard.femaleNpcVoices")}
                options={femaleNpcVoiceOptions}
                selected={npcDefaultFemaleVoices}
                onToggle={(voiceId, checked) => toggleNpcDefaultVoice("female", voiceId, checked)}
                note={femaleNpcVoiceNote}
                voiceIdHintId={needsVoiceId ? npcVoiceIdHintId : undefined}
              />
            </div>
          )}
        </div>
      </FieldRow>

      <TtsSectionTitle>{localizeUi("connections.jobSettings.playback")}</TtsSectionTitle>
      {source !== "elevenlabs" && (
        <FieldRow
          label={localizeUi("ui.panels.ttsconfigcard.audioFormat")}
          help={localizeUi("ui.panels.ttsconfigcard.outputAudioFormatWavAreUsefulForLocalSelf")}
        >
          <Select
            value={audioFormat}
            options={[
              { value: "mp3", label: localizeUi("ui.panels.ttsconfigcard.mp3") },
              { value: "wav", label: localizeUi("ui.panels.ttsconfigcard.wav") },
              { value: "pcm", label: localizeUi("ui.panels.ttsconfigcard.pcm") },
            ]}
            onChange={(next: TTSAudioFormat) => {
              setAudioFormat(next);
              mark({ audioFormat: next });
            }}
            label={localizeUi("ui.panels.ttsconfigcard.audioFormat")}
            className="mari-chrome-field w-full cursor-pointer"
          />
        </FieldRow>
      )}
      {/* OpenRouter and Mistral take no instructions, so the switch would do nothing there. */}
      {source === "openai" && !isOpenRouterBaseUrl(speechBaseUrl) && !isMistralBaseUrl(speechBaseUrl) && (
        <ToggleRow
          label={localizeUi("ui.panels.ttsconfigcard.sendEmotion")}
          help={localizeUi("ui.panels.ttsconfigcard.sendEmotionHelp")}
          checked={ttsSendsEmotion(sendEmotion, model)}
          onChange={(v) => {
            setSendEmotion(v);
            mark({ sendEmotion: v });
          }}
        />
      )}
      <FieldRow label={speedLabel} help={speedHelp}>
        <Slider
          min={speedMin}
          max={speedMax}
          step={0.05}
          value={speedSliderValue}
          disabled={speedUnavailable}
          onChange={(next) => {
            setSpeed(next);
            mark({ speed: next });
          }}
          className="w-full"
        />
        <div className="flex justify-between text-[0.6rem] text-[var(--muted-foreground)]">
          <span>{speedMin.toFixed(2)}×</span>
          <span>1.0×</span>
          <span>{speedMax.toFixed(2)}×</span>
        </div>
      </FieldRow>

      {source === "elevenlabs" && (
        <FieldRow
          label={localizeUi("settings.application.language.label")}
          help={localizeUi("ui.panels.ttsconfigcard.optionalElevenlabsLanguageCodeAutoLetsElevenlabsDetectThe")}
        >
          <Select
            value={elevenLabsLanguageCode}
            options={ELEVENLABS_TTS_LANGUAGE_OPTIONS.map((option) => ({
              value: option.code,
              label: option.code
                ? localizeUi("ui.panels.ttsconfigcard.value1Value2", {
                    value1: option.label,
                    value2: option.code,
                  })
                : option.label,
            }))}
            onChange={(code) => {
              setElevenLabsLanguageCode(code);
              mark({ elevenLabsLanguageCode: code });
            }}
            label={localizeUi("settings.application.language.label")}
            className="mari-chrome-field w-full cursor-pointer"
          />
        </FieldRow>
      )}

      {source === "elevenlabs" && (
        <FieldRow
          label={localizeUi("ui.panels.ttsconfigcard.stabilityValue1", {
            value1: Math.round(elevenLabsStability * 100),
          })}
          help={localizeUi("ui.panels.ttsconfigcard.elevenlabsVoiceStabilityLowerValuesAreMoreExpressiveAnd")}
        >
          <Slider
            min={0}
            max={1}
            step={0.05}
            value={elevenLabsStability}
            onChange={(next) => {
              setElevenLabsStability(next);
              mark({ elevenLabsStability: next });
            }}
            className="w-full"
          />
          <div className="flex justify-between text-[0.6rem] text-[var(--muted-foreground)]">
            <span>{localizeUi("ui.panels.ttsconfigcard.creative")}</span>
            <span>{localizeUi("ui.panels.ttsconfigcard.natural")}</span>
            <span>{localizeUi("ui.panels.ttsconfigcard.robust")}</span>
          </div>
        </FieldRow>
      )}

      <div className="space-y-1">
        <span className="text-xs font-medium">{localizeUi("ui.panels.ttsconfigcard.autoPlay")}</span>
        <ToggleRow
          label={localizeUi("ui.panels.ttsconfigcard.roleplayMessages")}
          checked={autoplayRP}
          onChange={(v) => {
            setAutoplayRP(v);
            mark({ autoplayRP: v });
          }}
        />
        <ToggleRow
          label={localizeUi("ui.panels.ttsconfigcard.roleplaySpeakerExtractor")}
          checked={roleplaySpeakerExtractorEnabled}
          onChange={(value) => {
            setRoleplaySpeakerExtractorEnabled(value);
            mark({ roleplaySpeakerExtractorEnabled: value });
          }}
        />
        {roleplaySpeakerExtractorEnabled && (
          <div className="ml-2 space-y-2 rounded-xl border border-[var(--border)] bg-[var(--secondary)]/35 p-2.5">
            <FieldRow
              label={localizeUi("ui.panels.ttsconfigcard.speakerExtractorConnection")}
              help={localizeUi("ui.panels.ttsconfigcard.speakerExtractorConnectionHelp")}
            >
              <ConnectionSelect
                job={localizeUi("connections.picker.job.speakerDetection")}
                value={roleplaySpeakerExtractorConnectionId || null}
                onChange={(id) => {
                  const connectionId = id ?? "";
                  setRoleplaySpeakerExtractorConnectionId(connectionId);
                  mark({ roleplaySpeakerExtractorConnectionId: connectionId });
                }}
                defaultLabel={
                  defaultAgentConnection
                    ? localizeUi("ui.panels.ttsconfigcard.defaultAgentConnectionNamed", {
                        name: defaultAgentConnection.name,
                      })
                    : localizeUi("ui.panels.ttsconfigcard.defaultAgentConnectionNotConfigured")
                }
                className="cursor-pointer"
              />
            </FieldRow>
            {languageConnectionOptions.length === 0 && (
              <p className="text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
                {localizeUi("ui.panels.ttsconfigcard.noLanguageModelConnectionsAvailable")}
              </p>
            )}
            <ToggleRow
              label={localizeUi("ui.panels.ttsconfigcard.enableEmotionIndicators")}
              checked={roleplaySpeakerExtractorEmotionsEnabled}
              onChange={(value) => {
                setRoleplaySpeakerExtractorEmotionsEnabled(value);
                mark({ roleplaySpeakerExtractorEmotionsEnabled: value });
              }}
            />
          </div>
        )}
        <ToggleRow
          label={localizeUi("ui.panels.ttsconfigcard.conversationMessages")}
          checked={autoplayConvo}
          onChange={(v) => {
            setAutoplayConvo(v);
            mark({ autoplayConvo: v });
          }}
        />
        <ToggleRow
          label={localizeUi("ui.panels.ttsconfigcard.gameNarration")}
          checked={autoplayGame}
          onChange={(v) => {
            setAutoplayGame(v);
            mark({ autoplayGame: v });
          }}
        />
        <ToggleRow
          label={localizeUi("ui.panels.ttsconfigcard.myMessages")}
          help={localizeUi("ui.panels.ttsconfigcard.myMessagesHelp")}
          checked={autoplayPersona}
          onChange={(v) => {
            setAutoplayPersona(v);
            mark({ autoplayPersona: v });
          }}
        />
        <ToggleRow
          label={localizeUi("ui.panels.ttsconfigcard.progressivePlayback")}
          checked={progressivePlayback}
          onChange={(v) => {
            setProgressivePlayback(v);
            mark({ progressivePlayback: v });
          }}
        />
        {progressivePlayback &&
          source === "openai" &&
          savedConfig?.local &&
          savedConfig.source === source &&
          savedConfig.connectionId === connectionId &&
          savedConfig.baseUrl === baseUrl && (
            <>
              <FieldRow
                label={localizeUi("ui.panels.ttsconfigcard.localLinesAhead")}
                help={localizeUi("ui.panels.ttsconfigcard.localLinesAheadHelp")}
              >
                <Slider
                  aria-label={localizeUi("ui.panels.ttsconfigcard.localLinesAhead")}
                  min={1}
                  max={12}
                  step={1}
                  value={localPlayback.linesAhead}
                  className="min-w-0 flex-1"
                  readout={localPlayback.linesAhead}
                  onChange={(value) => changeLocalPlayback("linesAhead", value)}
                />
              </FieldRow>
              <FieldRow
                label={localizeUi("ui.panels.ttsconfigcard.localNarrationChars")}
                help={localizeUi("ui.panels.ttsconfigcard.localNarrationCharsHelp")}
              >
                <Slider
                  aria-label={localizeUi("ui.panels.ttsconfigcard.localNarrationChars")}
                  min={150}
                  max={900}
                  step={10}
                  value={localPlayback.narrationChars}
                  className="min-w-0 flex-1"
                  readout={localPlayback.narrationChars}
                  onChange={(value) => changeLocalPlayback("narrationChars", value)}
                />
              </FieldRow>
              <FieldRow
                label={localizeUi("ui.panels.ttsconfigcard.localSpeakerPauseMs")}
                help={localizeUi("ui.panels.ttsconfigcard.localSpeakerPauseMsHelp")}
              >
                <Slider
                  aria-label={localizeUi("ui.panels.ttsconfigcard.localSpeakerPauseMs")}
                  min={0}
                  max={500}
                  step={10}
                  value={localPlayback.speakerPauseMs}
                  className="min-w-0 flex-1"
                  readout={localPlayback.speakerPauseMs}
                  onChange={(value) => changeLocalPlayback("speakerPauseMs", value)}
                />
              </FieldRow>
            </>
          )}
        <ToggleRow
          label={localizeUi("ui.panels.ttsconfigcard.onlyReadDialogues")}
          checked={dialogueOnly}
          onChange={(v) => {
            setDialogueOnly(v);
            mark({ dialogueOnly: v });
          }}
        />
        {dialogueOnly && (
          <FieldRow
            label={localizeUi("ui.panels.ttsconfigcard.pauseBetweenDialogues", { count: dialoguePauseSeconds })}
            help={localizeUi("ui.panels.ttsconfigcard.addsSilenceBetweenSeparateDialogueLinesInTheSame")}
          >
            <Slider
              aria-label={localizeUi("ui.panels.ttsconfigcard.pauseBetweenDialoguesInSeconds")}
              min={TTS_DIALOGUE_PAUSE_MIN_SECONDS}
              max={TTS_DIALOGUE_PAUSE_MAX_SECONDS}
              step={1}
              value={dialoguePauseSeconds}
              onChange={(next) => {
                setDialoguePauseSeconds(next);
                mark({ dialoguePauseMs: next * 1000 });
              }}
              className="w-full"
            />
            <div className="flex justify-between text-[0.6rem] text-[var(--muted-foreground)]">
              <span>{localizeUi("settings.units.secondsShort", { value: TTS_DIALOGUE_PAUSE_MIN_SECONDS })}</span>
              <span>{localizeUi("settings.units.secondsShort", { value: TTS_DIALOGUE_PAUSE_MAX_SECONDS })}</span>
            </div>
          </FieldRow>
        )}
        <ToggleRow
          label={localizeUi("tts.filters.tags")}
          checked={skipTagContent}
          onChange={(value) => {
            setSkipTagContent(value);
            mark({ skipTagContent: value });
          }}
        />
        <ToggleRow
          label={localizeUi("tts.filters.code")}
          checked={skipCodeBlocks}
          onChange={(value) => {
            setSkipCodeBlocks(value);
            mark({ skipCodeBlocks: value });
          }}
        />
        <ToggleRow
          label={localizeUi("tts.filters.brackets")}
          checked={skipBracketedText}
          onChange={(value) => {
            setSkipBracketedText(value);
            mark({ skipBracketedText: value });
          }}
        />
        <ToggleRow
          label={localizeUi("tts.filters.emojis")}
          checked={skipEmojis}
          onChange={(value) => {
            setSkipEmojis(value);
            mark({ skipEmojis: value });
          }}
        />
      </div>

      <TtsSectionTitle>{localizeUi("connections.jobSettings.more")}</TtsSectionTitle>
      {/* An Audio connection has its own time limit. */}
      {!connectionId && (
        <FieldRow label={localizeUi("tts.requestTimeout")} help={localizeUi("tts.requestTimeoutHelp")}>
          <DraftNumberInput
            ariaLabel={localizeUi("tts.requestTimeout")}
            min={TTS_REQUEST_TIMEOUT_MS.min / 1000}
            max={TTS_REQUEST_TIMEOUT_MS.max / 1000}
            value={requestTimeoutMs / 1000}
            onCommit={(seconds) => {
              setRequestTimeoutMs(seconds * 1000);
              mark({ requestTimeoutMs: seconds * 1000 });
            }}
            className="mari-chrome-field w-full"
          />
        </FieldRow>
      )}
      <div className="flex items-center gap-2 rounded-lg border border-[var(--border)] px-2.5 py-2">
        <div className="min-w-0 flex-1">
          <div className="text-xs font-medium">{localizeUi("ui.panels.ttsconfigcard.cachedClips")}</div>
          <div className="truncate text-[0.625rem] text-[var(--muted-foreground)]">
            {localizeUi("ui.panels.ttsconfigcard.cachedClipsSummary", {
              count: ttsCacheSummary.count,
              size: formatCacheBytes(ttsCacheSummary.bytes),
            })}
          </div>
        </div>
        <Button
          onClick={() => void handleExportCachedClips()}
          disabled={exportingTtsCache || ttsCacheSummary.count === 0}
          size="small"
          className="shrink-0 text-xs"
          title={localizeUi("ui.panels.ttsconfigcard.exportCachedTtsClips")}
        >
          {exportingTtsCache ? <Spinner size="sm" /> : <Download size="0.75rem" />}
        </Button>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2 pt-1">
        <button
          onClick={handlePreview}
          disabled={previewDisabled}
          className={cn(
            "flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs ring-1 transition-all",
            ttsState === "playing" || ttsState === "blocked"
              ? "bg-[var(--accent)] text-[var(--foreground)] ring-[var(--primary)]/50"
              : "bg-[var(--secondary)] text-[var(--muted-foreground)] ring-[var(--border)] hover:text-[var(--foreground)] hover:ring-[var(--primary)]/50",
            previewDisabled && "cursor-not-allowed opacity-50",
          )}
          title={previewTitle}
        >
          {ttsState === "loading" ? (
            <Spinner size="sm" />
          ) : ttsState === "playing" || ttsState === "blocked" ? (
            <Square size="0.75rem" />
          ) : (
            <Play size="0.75rem" />
          )}
          {ttsState === "loading"
            ? localizeUi("ui.panels.ttsconfigcard.loading")
            : ttsState === "playing" || ttsState === "blocked"
              ? localizeUi("ui.chat.summarypopover.stop")
              : localizeUi("settings.notifications.customSound.actions.preview")}
        </button>

        <div className="flex-1" />

        {saveStatus === "saving" && (
          <span className="flex items-center gap-1 text-[0.6875rem] text-[var(--muted-foreground)]">
            <Spinner size="sm" />
            {localizeUi("chat.settings.inlineEditor.saving")}
          </span>
        )}
        {saveStatus === "saved" && (
          <span className="flex items-center gap-1 text-[0.6875rem] text-emerald-400">
            <Check size="0.625rem" />
            {localizeUi("chat.settings.inlineEditor.saved")}
          </span>
        )}
        {saveStatus === "error" && (
          <span className="text-[0.6875rem] text-[var(--destructive)]">
            {localizeUi("ui.panels.ttsconfigcard.saveFailed")}
          </span>
        )}
      </div>
      {previewError && (
        <p className="rounded-lg border border-[var(--destructive)]/20 bg-[var(--destructive)]/10 px-2.5 py-2 text-[0.6875rem] leading-relaxed text-[var(--destructive)]">
          {previewError}
        </p>
      )}
    </div>
  );
}
