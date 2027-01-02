import { useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../../../lib/utils";
import { decisionCannotRun, useDecisionSidecar } from "../../../hooks/use-decision-sidecar";
import { useUIStore } from "../../../stores/ui.store";
import { ListStatus } from "../../connections/ListFrame";
import { SearchInput } from "../../ui/SearchInput";
import { useLocalModelUnavailableText } from "../../connections/LocalModelUnavailable";
import { ProviderIcon } from "../../connections/ProviderIcon";
import { recommendedBuiltinTtsModel } from "@marinara-engine/shared";
import { useBuiltinTts } from "../../../hooks/use-builtin-tts";
import { useSmallModelsRun } from "../../../hooks/use-local-models";
import { RUNS_ON_PHONE } from "../../../lib/build-flags";
import {
  DECISION_BUILTIN,
  isDevice,
  LOCAL_PRESETS,
  SEARCH_ALIASES,
  SECONDARY_CLASS,
  SERVICE_GROUPS,
  isSelfHosted,
  kindsOf,
  ServiceTile,
  mediaBackendOf,
  MUTED_BADGE_CLASS,
  NATIVE_DECISION_SOURCE,
  type ChipKind,
  type ServiceId,
} from "./shared";

/** Tags that help a new user choose (free, offline, sign in) read green; plain facts stay grey. */
const GOOD_NEWS = new Set<ServiceId>([
  "local_model",
  "openrouter",
  "aihorde",
  "beavernet",
  "openai_chatgpt",
  "claude_subscription",
  "grok_subscription",
]);

/**
 * The model types a tile offers, in chip and filter order (Text = chat). Decision lists services with decision
 * models of their own (NanoGPT) and decision servers, not every chat service whose models could answer one.
 */
const TYPES = ["text", "image", "video", "voice", "decision", "music"] as const;
type ModelType = (typeof TYPES)[number];
export const typesOf = (key: ServiceId): ModelType[] => {
  const kinds = kindsOf(key);
  return TYPES.filter((type) =>
    type === "text"
      ? kinds.includes("chat") || key === "local_model"
      : type === "decision"
        ? !!NATIVE_DECISION_SOURCE[key] || mediaBackendOf(key)?.job === "decision"
        : kinds.includes(type as never),
  );
};

const TILE =
  "flex min-h-14 w-full items-center gap-3 rounded-xl border border-[var(--border)] px-3 py-2 text-left transition-colors hover:bg-[var(--marinara-chat-chrome-highlight-bg)]";

interface ServiceListStepProps {
  query: string;
  setQuery: (query: string) => void;
  chooseService: (service: ServiceId) => Promise<void>;
  choosePreset: (preset: { label: string; url: string }) => Promise<void>;
  serviceName: (service: ServiceId) => string;
  /** The job's kind when the window adds for a job: the type filter starts on it. */
  kind?: ChipKind | null;
}

/** Step 1: one provider list, filtered by search and model type. Engines on this device live in the This device card. */
export function ServiceListStep({
  query,
  setQuery,
  chooseService,
  choosePreset,
  serviceName,
  kind,
}: ServiceListStepProps) {
  const { t, i18n } = useTranslation();
  const builtinTts = useBuiltinTts(true);
  const unavailableText = useLocalModelUnavailableText();
  const ttsRuns = useSmallModelsRun();
  const [type, setType] = useState<ModelType | "all">(
    kind === "chat" ? "text" : kind === "decision" || !kind ? "all" : kind,
  );
  const needle = query.trim().toLowerCase();
  const matches = (name: string, key?: ServiceId) =>
    !needle || `${name} ${key ? (SEARCH_ALIASES[key] ?? "") : ""}`.toLowerCase().includes(needle);
  const tagOf = (key: ServiceId) => {
    const media = mediaBackendOf(key);
    if (key === "local_model") return t("connections.add.tag.offline");
    if (key === "openrouter" || key === "aihorde" || key === "beavernet") return t("connections.add.tag.free");
    if (key === "openai_chatgpt" || key === "claude_subscription" || key === "grok_subscription")
      return t("connections.add.tag.signIn");
    if (media && isSelfHosted(media)) return t("connections.add.tag.selfHosted");
    return null;
  };
  type Tile = {
    id: string;
    name: string;
    tag: string | null;
    icon: React.ReactNode;
    open: () => void;
    good?: boolean;
    /** Why it can't be used on this device: the tile stays, says this and does nothing. */
    unavailable?: string;
    types: ModelType[];
  };
  const tiles: Tile[] = [];
  // The Decision job can also run on this machine; the tile opens the built-in model's page, where it installs.
  const decision = useDecisionSidecar(kind === "decision");
  const builtInName = t("connections.add.device.local_model");
  // The built-in voice model runs inside Marinara: free, offline, nothing to host. Its tag names the model that
  // suits the Engine's language (Supertonic 3 for Korean, Japanese, German, Polish and Russian).
  const ttsName = t("connections.builtinTts.name");
  // A phone's own Engine never had one to add, so its list starts with the services; the Voice job says why.
  if (
    (builtinTts.data || (!ttsRuns && !RUNS_ON_PHONE)) &&
    matches(`${ttsName} kokoro supertonic voice tts speech offline`)
  ) {
    const model = recommendedBuiltinTtsModel(i18n.language);
    tiles.push({
      id: "device:builtin-tts",
      name: ttsName,
      tag: (ttsRuns && builtinTts.data?.models.find((entry) => entry.id === model)?.label) || null,
      unavailable: ttsRuns ? undefined : unavailableText("voice"),
      good: true,
      icon: <ProviderIcon provider="builtin-tts" size="add" />,
      open: () => useUIStore.getState().openModal("device-detail", { item: "builtin-tts" }),
      types: ["voice"],
    });
  }
  if (kind === "decision" && decision.data && !decisionCannotRun(decision.data) && matches(builtInName)) {
    tiles.push({
      id: DECISION_BUILTIN,
      name: builtInName,
      tag: t("connections.accounts.section.device"),
      good: true,
      icon: <ServiceTile service="local_model" />,
      open: () => useUIStore.getState().openModal("device-detail", { item: "local-model" }),
      types: ["text", "decision"],
    });
  }
  for (const group of SERVICE_GROUPS) {
    const groupTiles: Tile[] = [];
    for (const key of group.services) {
      const name = serviceName(key);
      if (matches(name, key) && !isDevice(key) && key !== DECISION_BUILTIN)
        groupTiles.push({
          id: key,
          name,
          tag: tagOf(key),
          good: GOOD_NEWS.has(key),
          icon: <ServiceTile service={key} />,
          open: () => void chooseService(key),
          types: typesOf(key),
        });
      // The common local servers, as their own tiles.
      if (key !== "local_model") continue;
      for (const preset of LOCAL_PRESETS) {
        if (matches(preset.label))
          groupTiles.push({
            id: preset.label,
            name: preset.label,
            tag: t("connections.add.tag.selfHosted"),
            icon: <ServiceTile service="custom" baseUrl={preset.url} name={preset.label} />,
            open: () => void choosePreset(preset),
            types: ["text"],
          });
      }
    }
    if (group.sorted) groupTiles.sort((a, b) => a.name.localeCompare(b.name));
    tiles.push(...groupTiles);
  }
  const visible = tiles.filter((tile) => type === "all" || tile.types.includes(type));
  return (
    <div className="h-full min-h-0 overflow-y-auto overscroll-contain">
      <div className="flex flex-col gap-3 px-3 py-4">
        <SearchInput
          value={query}
          onChange={setQuery}
          label={t("connections.add.searchProviders")}
          placeholder={t("connections.add.searchProviders")}
        />
        <div role="group" aria-label={t("connections.add.kindFilter")} className="flex flex-wrap gap-1.5">
          {(["all", ...TYPES] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={type === option}
              onClick={() => setType(option)}
              className="mari-connection-chip"
            >
              {t(`connections.add.type.${option}`)}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((tile) => (
            <button
              key={tile.id}
              type="button"
              className={TILE}
              data-add-connection-service={tile.id}
              aria-disabled={tile.unavailable ? true : undefined}
              onClick={tile.unavailable ? undefined : tile.open}
            >
              {tile.icon}
              <span className="flex min-w-0 flex-col gap-1">
                <span className="flex min-w-0 flex-wrap items-baseline gap-x-1.5">
                  <span className="text-sm font-medium [overflow-wrap:anywhere]">{tile.name}</span>
                  {tile.tag && (
                    <span
                      className={cn(
                        "text-xs",
                        tile.good
                          ? "text-[color-mix(in_srgb,var(--color-emerald-500)_80%,var(--foreground)_20%)]"
                          : "text-[var(--muted-foreground)]",
                      )}
                    >
                      {tile.tag}
                    </span>
                  )}
                </span>
                {tile.unavailable && <span className="text-xs">{tile.unavailable}</span>}
                {tile.types.length > 0 && (
                  <span className="flex flex-wrap gap-1">
                    {tile.types.map((option) => (
                      <span key={option} className={MUTED_BADGE_CLASS}>
                        {t(`connections.add.type.${option}`)}
                      </span>
                    ))}
                  </span>
                )}
              </span>
            </button>
          ))}
        </div>
        {visible.length === 0 && (
          <div data-add-connection-no-match className="flex flex-col items-center gap-2 py-4 text-center">
            <ListStatus>{t("connections.add.noMatch", { query: query.trim() })}</ListStatus>
            <button type="button" onClick={() => void chooseService("custom")} className={SECONDARY_CLASS}>
              {t("connections.add.useCustom")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
