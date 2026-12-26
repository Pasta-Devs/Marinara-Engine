import { useState } from "react";
import { HAS_LOCAL_MODELS } from "../../../lib/build-flags";
import { useTranslation } from "react-i18next";
import { ChevronLeft, Search } from "lucide-react";
import { useLocalizedUiText } from "../../../localization/use-localized-ui-text";
import { cn } from "../../../lib/utils";
import { decisionCannotRun, useDecisionSidecar } from "../../../hooks/use-decision-sidecar";
import { useUIStore } from "../../../stores/ui.store";
import { useSidecarStore } from "../../../stores/sidecar.store";
import { isLoopbackHostname } from "../../../lib/keep-alive";
import { ListStatus } from "../../connections/ListFrame";
import { SearchInput } from "../../ui/SearchInput";
import { useLocalModelUnavailableText } from "../../connections/LocalModelUnavailable";
import { ProviderIcon } from "../../connections/ProviderIcon";
import { builtInFirst, useDeviceEngines } from "../../connections/DeviceDetail";
import { useBuiltinEmbeddingState } from "../../connections/BuiltinEmbeddingDetail";
import { recommendedBuiltinTtsModel } from "@marinara-engine/shared";
import { useBuiltinTts } from "../../../hooks/use-builtin-tts";
import { FIRST_RUN_GROUPS } from "../../../lib/local-server-presets";
import { serviceOfKey, type ConnectionSource } from "../../../lib/connection-sources";
import { newLocalServers } from "../../../lib/local-servers";
import { useLocalServers } from "../../../hooks/use-connections";
import { useConnectionAccounts } from "../../../hooks/use-connection-accounts";
import { hostOf } from "./shared";
import { DECISION_DEVICE_ID, EMBEDDING_DEVICE_ID, useDecisionEngine } from "../../overhaul/decision-engine";
import { useSmallModelsRun } from "../../../hooks/use-local-models";
import { RUNS_ON_PHONE } from "../../../lib/build-flags";
import {
  DECISION_BUILTIN,
  isDevice,
  LOCAL_PRESETS,
  localPresetSearchText,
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
  type LocalPreset,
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
 * models of their own (NanoGPT), decision servers and an OpenAI-compatible address (a server the user picks for its
 * log-probabilities), not every chat service whose models could answer one.
 */
const TYPES = ["text", "image", "video", "voice", "decision", "music"] as const;
type ModelType = (typeof TYPES)[number];
export const typesOf = (key: ServiceId): ModelType[] => {
  const kinds = kindsOf(key);
  return TYPES.filter((type) =>
    type === "text"
      ? kinds.includes("chat") || key === "local_model"
      : type === "decision"
        ? !!NATIVE_DECISION_SOURCE[key] || mediaBackendOf(key)?.job === "decision" || key === "custom"
        : kinds.includes(type as never),
  );
};

const TILE =
  "flex min-h-14 w-full items-center gap-3 rounded-xl border border-[var(--border)] px-3 py-2 text-left transition-colors hover:bg-[var(--marinara-chat-chrome-highlight-bg)]";

interface ServiceListStepProps {
  query: string;
  setQuery: (query: string) => void;
  /** `type`: the tab the service was picked on, so an OpenAI-compatible address sets up that job (Video, Voice…). */
  chooseService: (service: ServiceId, type?: string) => Promise<void>;
  choosePreset: (preset: LocalPreset) => Promise<void>;
  serviceName: (service: ServiceId) => string;
  /** The job's kind when the window adds for a job: the type filter starts on it. */
  kind?: ChipKind | null;
  /** New layout: the menu under "New connection" (type tabs, one-line rows by group) instead of the tile grid. */
  compact?: boolean;
  /**
   * No chat model yet: the Text tab starts on the Recommended group, the self-hosted servers as one compact set under
   * it, and "Show all services" (p4: Ollama, LM Studio and the like hid behind it).
   */
  firstRun?: boolean;
  /** New layout: the Online service / Proxy / On this computer selector above the list, and the tab it is on. */
  source?: ConnectionSource;
  sourceTabs?: React.ReactNode;
  /** A pasted key whose prefix names one service (sk-ant-, sk-or-, AIza…): that service's key step opens with it. */
  onKey?: (service: ServiceId, key: string) => void;
}

/** Group headings for the compact menu, in SERVICE_GROUPS order. */
const GROUP_TITLES: Record<string, string> = {
  popular: "Recommended",
  plan: "Subscriptions",
  local: "Self-hosted",
  all: "Services A–Z",
};

/** The id that opens a model on this device in the Connections viewer. */
const ON_DEVICE = "on_device";

/**
 * The models Marinara runs on this computer, one row each: the built-in model, decisions, embeddings, voice and
 * dictation. Picking one closes the menu and opens that model's page, where it downloads and runs.
 */
function OnDeviceList({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const localize = useLocalizedUiText();
  const engines = useDeviceEngines();
  const decision = useDecisionEngine();
  const embedding = useBuiltinEmbeddingState();
  const engine = (item: string) => engines.find((entry) => entry.item === item);
  const local = engine("local-model");
  const rows = builtInFirst(
    [
      // The same order as the On this device rows in Connections.
      local && { id: "device:local-model", icon: "local-model", name: local.name, state: local.state },
      ...engines
        .filter((entry) => entry.item !== "local-model")
        .map((entry) => ({ id: `device:${entry.item}`, icon: entry.item, name: entry.name, state: entry.state })),
      decision && { id: DECISION_DEVICE_ID, icon: "decision", name: decision.name, state: decision.state },
      embedding && { id: EMBEDDING_DEVICE_ID, icon: "builtin-embedding", name: embedding.name, state: embedding.state },
    ].filter((row): row is { id: string; icon: string; name: string; state: string } => !!row),
    (row) => row.icon,
  );
  const open = (id: string) => {
    useUIStore.getState().closeModal();
    useUIStore.getState().openConnectionDetail(id);
  };
  return (
    <div className="ov-add-list" data-add-connection-on-device>
      <div className="ov-add-list__top">
        <button type="button" className="ov-add-list__back" onClick={onBack}>
          <ChevronLeft size={14} aria-hidden="true" />
          {localize("Back")}
        </button>
      </div>
      <div className="ov-add-list__body">
        <h4 className="ov-add-list__group">{t("connections.accounts.section.device")}</h4>
        {rows.map((row) => (
          <button
            key={row.id}
            type="button"
            className="ov-add-list__row"
            data-add-connection-device={row.id}
            onClick={() => open(row.id)}
          >
            <ProviderIcon provider={row.icon} size="sm" />
            <span className="ov-add-list__name">{row.name}</span>
            <span className="ov-add-list__tag">{row.state}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Step 1: one provider list, filtered by search and model type. Engines on this device live in the This device card. */
export function ServiceListStep({
  query,
  setQuery,
  chooseService,
  choosePreset,
  serviceName,
  kind,
  compact = false,
  firstRun = false,
  source,
  sourceTabs,
  onKey,
}: ServiceListStepProps) {
  const { t, i18n } = useTranslation();
  const localize = useLocalizedUiText();
  const builtinTts = useBuiltinTts(compact);
  const unavailableText = useLocalModelUnavailableText();
  const ttsRuns = useSmallModelsRun();
  const decisionEngine = useDecisionEngine();
  // A built-in model the user already has is no longer a recommendation; it stays under Built-in in a search.
  const sidecarDownloaded = useSidecarStore((state) => state.modelDownloaded);
  // The compact menu has no "All" tab: it opens on Text, the usual reason to add an account.
  const [pickedType, setType] = useState<ModelType | "all" | "decision">(
    kind === "chat"
      ? "text"
      : kind === "decision"
        ? compact
          ? "decision"
          : "all"
        : !kind
          ? compact
            ? "text"
            : "all"
          : kind,
  );
  // The compact menu has no "All" tab: a list that first rendered before the menu knew it was compact (its anchor
  // measures a frame later) still opens on Text, not on every type with no tab lit (NB-15).
  const type = compact && pickedType === "all" ? "text" : pickedType;
  const [onDevice, setOnDevice] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const needle = query.trim().toLowerCase();
  const matches = (name: string, key?: ServiceId) =>
    !needle || `${name} ${key ? (SEARCH_ALIASES[key] ?? "") : ""}`.toLowerCase().includes(needle);
  const selfHostedTag = t("connections.add.tag.selfHosted");
  const tagOf = (key: ServiceId) => {
    const media = mediaBackendOf(key);
    if (key === "local_model") return t("connections.add.tag.offline");
    if (key === "aihorde") return t("connections.add.tag.noAccount");
    if (key === "openrouter" || key === "beavernet") return t("connections.add.tag.free");
    if (key === "openai_chatgpt" || key === "claude_subscription" || key === "grok_subscription")
      return t("connections.add.tag.signIn");
    if (media && isSelfHosted(media)) return selfHostedTag;
    return null;
  };
  // Engines on this device run on the computer that runs Marinara, which is not this one on a phone or another
  // computer reaching it over the network (PH-1).
  const hostHere = isLoopbackHostname(window.location.hostname);
  const deviceTag = hostHere ? t("connections.accounts.section.device") : t("connections.add.tag.onHost");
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
    group?: string;
    /** Answers decision questions only (TypeSafe, own decision server, the built-in decision model). */
    decisionOnly?: boolean;
    /** A model on this device: listed after the chat services in Recommended (NB-15). */
    device?: boolean;
  };
  const tiles: Tile[] = [];
  // The Decision job can also run on this machine; the tile opens the built-in model's page, where it installs.
  const decision = useDecisionSidecar(kind === "decision" && !compact);
  // The family name: the menu row that lists every model on this device.
  const builtInName = t("connections.add.device.builtIn");
  // Each tab of the new layout's menu offers the one built-in model for its type, opening that model's page.
  const openDevice = (id: string) => {
    useUIStore.getState().closeModal();
    useUIStore.getState().openConnectionDetail(id);
  };
  const isLite = !HAS_LOCAL_MODELS;
  // The built-in voice model leads the Voice tab: free, offline, nothing to host. Its tag names the model that
  // suits the Engine's language (Supertonic 3 for Korean, Japanese, German, Polish and Russian).
  const ttsName = t("connections.builtinTts.name");
  // A phone's own Engine never had one to add, so its list starts with the services; the Voice job says why.
  if (
    compact &&
    (builtinTts.data || (!ttsRuns && !RUNS_ON_PHONE)) &&
    !(ttsRuns && builtinTts.data?.activeModelId) &&
    matches(`${ttsName} kokoro supertonic voice tts speech offline`)
  ) {
    const model = recommendedBuiltinTtsModel(i18n.language);
    tiles.push({
      id: "device:builtin-tts",
      device: true,
      name: ttsName,
      tag: (ttsRuns && builtinTts.data?.models.find((entry) => entry.id === model)?.label) || null,
      unavailable: ttsRuns ? undefined : unavailableText("voice"),
      good: true,
      icon: <ProviderIcon provider="builtin-tts" size="add" />,
      open: () => openDevice("device:builtin-tts"),
      types: ["voice"],
      group: "popular",
    });
  }
  const sidecarName = t("connections.add.device.local_model");
  if (compact && !isLite && !sidecarDownloaded && matches(`${sidecarName} local offline device sidecar gemma chat`)) {
    tiles.push({
      id: "device:local-model",
      device: true,
      name: sidecarName,
      // Sidecar is small: it is for helper jobs, not the main chat (NB-3, CA-6).
      tag: hostHere ? t("connections.add.tag.sidecarHere") : t("connections.add.tag.sidecarHost"),
      good: true,
      icon: <ProviderIcon provider="local-model" size="add" />,
      open: () => openDevice("device:local-model"),
      types: ["text"],
      group: "popular",
    });
  }
  if (
    compact &&
    decisionEngine &&
    !decisionEngine.installed &&
    matches(`${decisionEngine.name} local offline device decision`)
  ) {
    tiles.push({
      id: DECISION_DEVICE_ID,
      device: true,
      name: decisionEngine.name,
      tag: deviceTag,
      good: true,
      icon: <ProviderIcon provider="decision" size="add" />,
      open: () => openDevice(DECISION_DEVICE_ID),
      types: ["decision"],
      group: "popular",
      decisionOnly: true,
    });
  }
  // The family row lists every model on this device; it shows only in a search, where the tabs are hidden.
  if (
    compact &&
    needle &&
    matches(
      `${builtInName} local offline device sidecar decision embedding embeddings voice tts whisper dictation kokoro supertonic emotions mood avatar`,
    )
  ) {
    tiles.push({
      id: ON_DEVICE,
      device: true,
      name: builtInName,
      tag: deviceTag,
      good: true,
      icon: <ServiceTile service="local_model" />,
      open: () => setOnDevice(true),
      types: [],
      group: "popular",
    });
  }
  if (kind === "decision" && !compact && decision.data && !decisionCannotRun(decision.data) && matches(builtInName)) {
    tiles.push({
      id: DECISION_BUILTIN,
      name: builtInName,
      tag: t("connections.accounts.section.device"),
      good: true,
      icon: <ServiceTile service="local_model" />,
      open: () => useUIStore.getState().openModal("device-detail", { item: "local-model" }),
      types: ["text"],
      group: "popular",
      decisionOnly: true,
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
          open: () => void chooseService(key, type),
          types: typesOf(key),
          group: group.id,
          decisionOnly: typesOf(key).length === 0 && kindsOf(key).includes("decision"),
        });
      // The common local servers, as their own tiles.
      if (key !== "local_model") continue;
      for (const preset of LOCAL_PRESETS) {
        if (matches(localPresetSearchText(preset)))
          groupTiles.push({
            id: preset.label,
            name: preset.label,
            tag: selfHostedTag,
            icon: <ServiceTile service="custom" baseUrl={preset.url} name={preset.label} />,
            open: () => void choosePreset(preset),
            types: ["text"],
            group: group.id,
          });
      }
    }
    if (group.sorted) groupTiles.sort((a, b) => a.name.localeCompare(b.name));
    tiles.push(...groupTiles);
  }
  // A search mixes every type: a service that can't chat says what it does (NovelAI makes pictures only, TB-1).
  if (needle)
    for (const tile of tiles)
      if (!tile.tag && tile.types.length && !tile.types.includes("text"))
        tile.tag = t("connections.add.tag.only", {
          types: tile.types.map((option) => t(`connections.add.type.${option}`)).join(", "),
        });
  // Models on this device follow the services (stable sort: each group keeps its own order).
  tiles.sort((a, b) => Number(!!a.device) - Number(!!b.device));
  // Typing searches every type; otherwise the filter (the compact menu's tab) picks one.
  const visible = tiles.filter(
    (tile) =>
      type === "all" ||
      (compact && needle) ||
      (type === "decision"
        ? tile.decisionOnly || tile.id === DECISION_BUILTIN || tile.types.includes("decision")
        : tile.types.includes(type)),
  );

  // On this computer: servers Marinara found answering on its own machine, with no account yet, lead the list.
  const local = compact && source === "local";
  const { data: found } = useLocalServers(local);
  const { data: accounts } = useConnectionAccounts();
  if (local && !needle && (type === "text" || type === "all"))
    visible.unshift(
      ...newLocalServers(found ?? [], accounts ?? []).map((server): Tile => ({
        id: `found:${server.baseUrl}`,
        name: server.name,
        tag: t("connections.device.foundServer", { count: server.models, address: hostOf(server.baseUrl) }),
        good: true,
        icon: <ServiceTile service="custom" baseUrl={server.baseUrl} name={server.name} />,
        open: () => void choosePreset({ label: server.name, url: server.baseUrl }),
        types: ["text"],
        group: "local",
      })),
    );
  // The selector's tab narrows the list (a search still finds everything): hosted services, or what runs on the
  // computer that runs Marinara. Proxy is the address form itself, not a list.
  const inSource = (tile: Tile) =>
    !source || needle
      ? true
      : source === "local"
        ? tile.device || tile.group === "local"
        : !tile.device && tile.group !== "local" && tile.id !== "custom";
  const shown = visible.filter(inSource);

  if (compact && onDevice) return <OnDeviceList onBack={() => setOnDevice(false)} />;
  if (compact) {
    // A first-time user sees a handful of services, not forty, and the servers they may already run as one compact set
    // under them; a search or "Show all" lists everything.
    const shortList = firstRun && !showAll && !needle && type === "text" && source !== "local";
    // On this computer lists the servers people run first, then the models built into Marinara under their own name.
    const groupOrder = local && !needle ? [...SERVICE_GROUPS].reverse() : SERVICE_GROUPS;
    const groups = groupOrder
      .map((group) => ({
        id: group.id,
        tiles: shown.filter((tile) => tile.group === group.id),
      }))
      .filter((group) => group.tiles.length > 0 && (!shortList || FIRST_RUN_GROUPS.includes(group.id)));
    const hidden = shortList ? shown.filter((tile) => !FIRST_RUN_GROUPS.includes(tile.group ?? "")).length : 0;
    return (
      <div className="ov-add-list">
        <div className="ov-add-list__top">
          {sourceTabs}
          <label className="ov-search">
            <Search size={14} aria-hidden="true" />
            <input
              autoFocus
              value={query}
              onChange={(event) => {
                // A whole key pasted here opens its service's key step with the key in it.
                const keyService = onKey && serviceOfKey(event.target.value);
                if (keyService) {
                  setQuery("");
                  return onKey(keyService as ServiceId, event.target.value.trim());
                }
                setQuery(event.target.value);
              }}
              placeholder={source === "service" ? t("connections.add.searchOrKey") : localize("Search services")}
              aria-label={t("connections.add.searchProviders")}
            />
          </label>
          {!needle && (
            <div className="ov-seg ov-add-list__tabs" role="tablist" aria-label={t("connections.add.kindFilter")}>
              {/* The compact menu has no "All"; Decision lists decision servers and native decision models. */}
              {TYPES.map((option) => (
                <button
                  key={option}
                  type="button"
                  role="tab"
                  aria-selected={type === option}
                  className={cn(type === option && "is-on")}
                  onClick={() => setType(option)}
                >
                  {t(`connections.add.type.${option}`)}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="ov-add-list__body">
          {/* One line per tab; the Decision tab's line says what decisions are instead. */}
          {type !== "decision" && !needle && source && (
            <p className="ov-add-list__note" data-add-connection-source-note={source}>
              {t(
                source === "service"
                  ? "connections.add.source.serviceNote"
                  : hostHere
                    ? "connections.add.source.localNote"
                    : "connections.add.source.localNoteHost",
              )}
            </p>
          )}
          {type === "text" && !needle && !source && (
            <p className="ov-add-list__note" data-add-connection-free-hint>
              {t("connections.add.freeHint")}
            </p>
          )}
          {type === "decision" && !needle && (
            <p className="ov-add-list__note" data-add-connection-decision-note>
              {t("connections.add.decisionNote")}
            </p>
          )}
          {groups.map((group) => (
            <div key={group.id} data-add-connection-group={group.id}>
              <h4 className="ov-add-list__group">
                {local && !needle && group.id === "popular"
                  ? t("connections.add.device.builtIn")
                  : localize(GROUP_TITLES[group.id] ?? group.id)}
                {group.id === "local" && !(local && !needle) && (
                  <span className="ov-add-list__group-note">{t("connections.add.selfHostedNote")}</span>
                )}
              </h4>
              {shortList && group.id === "local" ? (
                // The short list keeps them to a line or two: name chips, not a row each.
                <div className="ov-add-list__chips">
                  {group.tiles.map((tile) => (
                    <button
                      key={tile.id}
                      type="button"
                      className="ov-add-list__chip"
                      data-add-connection-service={tile.id}
                      aria-disabled={tile.unavailable ? true : undefined}
                      title={tile.unavailable}
                      onClick={tile.unavailable ? undefined : tile.open}
                    >
                      {tile.icon}
                      <span>{tile.name}</span>
                    </button>
                  ))}
                </div>
              ) : (
                group.tiles.map((tile) => (
                  <button
                    key={tile.id}
                    type="button"
                    className="ov-add-list__row"
                    data-add-connection-service={tile.id}
                    aria-disabled={tile.unavailable ? true : undefined}
                    onClick={tile.unavailable ? undefined : tile.open}
                  >
                    {tile.icon}
                    <span className="ov-add-list__name">
                      {tile.name}
                      {tile.unavailable && <span className="ov-add-list__why">{tile.unavailable}</span>}
                    </span>
                    {/* Under the Self-hosted heading, every row saying "Self-hosted" again is noise. */}
                    {tile.tag && !(group.id === "local" && tile.tag === selfHostedTag) && (
                      <span className={cn("ov-add-list__tag", tile.good && "is-good")}>{tile.tag}</span>
                    )}
                  </button>
                ))
              )}
            </div>
          ))}
          {hidden > 0 && (
            <button
              type="button"
              className="ov-add-list__more"
              data-add-connection-show-all
              onClick={() => setShowAll(true)}
            >
              {t("connections.add.showAll", { count: hidden })}
            </button>
          )}
          {shown.length === 0 && (
            <div data-add-connection-no-match className="ov-add-list__empty">
              <span>{t("connections.add.noMatch", { query: query.trim() })}</span>
              <button type="button" className="ov-btn" onClick={() => void chooseService("custom")}>
                {t("connections.add.useCustom")}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }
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
