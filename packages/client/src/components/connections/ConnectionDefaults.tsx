// ──────────────────────────────────────────────
// ConnectionDefaults — the Jobs box at the top of the Connections panel: one row per job with its Model, and
// its "If it fails" Model when set. A row opens the job's one picker (Model and If it fails). A job with a
// problem shows it as a chip on its row. Agents and Decision keep their other settings behind a gear.
// ──────────────────────────────────────────────
import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight, Shuffle, SlidersHorizontal, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { toastError } from "../../lib/error-text";
import {
  BUILTIN_EMBEDDING_CONNECTION_ID,
  BUILTIN_TTS_SOURCE,
  LOCAL_SIDECAR_CONNECTION_ID,
  isAgentConfigDeleted,
  isChatProvider,
  parseConnectionImageCaptioningDefaults,
  TTS_SOURCE_CONNECTION_PREFIX,
  type TTSSource,
  isRetiredBuiltInAgentId,
  type APIProvider,
  type ConnectionAccountListItem,
  type FeatureModelConnections,
} from "@marinara-engine/shared";
import {
  useConnections,
  useMayReadImages,
  useDefaultEmbeddingConnection,
  useModelLists,
  useUpdateConnection,
} from "../../hooks/use-connections";
import {
  useConnectionAccounts,
  useFeatureModels,
  useSetFeatureModels,
  useUpdateConnectionAccount,
} from "../../hooks/use-connection-accounts";
import { useAgentConfigs, useUpdateAgent } from "../../hooks/use-agents";
import { useBuiltinEmbedding } from "../../hooks/use-builtin-embedding";
import { useBuiltinTts } from "../../hooks/use-builtin-tts";
import { useDecisionOptions } from "../../hooks/use-decision-model";
import { useDeviceSetup, type DeviceItem } from "../../hooks/use-device-setup";
import { useSmallModelsRun } from "../../hooks/use-local-models";
import { useFollowVoiceJob, useMigrateVoiceJob, useTTSConfig } from "../../hooks/use-tts";
import { useSidecarStore } from "../../stores/sidecar.store";
import { useUIStore } from "../../stores/ui.store";
import { isOverhaulLook } from "../../stores/overhaul.store";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { i18n } from "../../localization/i18n";
import { openAddConnection, type SetupItem } from "../../lib/add-connection";
import {
  builtInModelName,
  builtInNamed,
  createLocalSidecarConnectionOption,
  isConnectionFlagTrue,
} from "../../lib/connection-filters";
import { cn } from "../../lib/utils";
import { ToggleSetting } from "../panels/settings/SettingControls";
import { SpeechToTextCard } from "../panels/settings/SpeechToTextCard";
import { TTSConfigCard } from "../panels/settings/TTSConfigCard";
import { Modal } from "../ui/Modal";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import { OvEditorHead } from "../overhaul/EditorChrome";
import { openLibraryPane, openLibrarySection } from "../overhaul/library-navigation";
import { ConnectionSelect } from "./ConnectionSelect";
import {
  FLAG_JOBS,
  JOB,
  JOBS,
  jobLabelKey,
  matchesKind,
  voiceRowOf,
  voiceSources,
  foundForJob,
  type Job,
  type JobKey,
} from "../../lib/connection-jobs";
import { MARI_QUICK_CONNECTION } from "../../lib/omnibar-aside-text";
import { EmbeddingDefaultControl } from "./EmbeddingDefaultControl";
import { DecisionDefaultControl } from "./DecisionDefaultControl";
import { ImageReadingSettings } from "./ImageReadingSettings";
import { LocalWhisper, SMALL_ACTION } from "./DeviceDetail";
import { LocalModelUnavailable, useLocalModelUnavailableText } from "./LocalModelUnavailable";
import { ROW_BUTTON, type ConnectionRowData } from "./ConnectionRow";
import { JobRow, isUnset } from "./JobRow";
import { mediaSources } from "../../lib/media-source";
import { Spinner } from "../ui/Spinner";
import { HAS_LOCAL_MODELS, RUNS_ON_PHONE } from "../../lib/build-flags";
import { Button } from "../ui/Button";

function JobIcon({ job }: { job: JobKey }) {
  const Icon = JOB[job].icon;
  return <Icon size="0.6875rem" />;
}

/** Feature values that are not a Model: quick answers can follow Professor Mari, Impersonate can shuffle. */
const FEATURE_EXTRA_OPTIONS: Partial<Record<JobKey, Array<{ value: string; key: string; icon: LucideIcon }>>> = {
  quick: [{ value: MARI_QUICK_CONNECTION, key: "connections.defaults.featureOption.sameAsMari", icon: JOB.mari.icon }],
  impersonate: [{ value: "random", key: "connections.defaults.featureOption.random", icon: Shuffle }],
  schedules: [{ value: "random", key: "connections.defaults.featureOption.random", icon: Shuffle }],
};
const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)]";

/** `quiet`: an optional step, not a problem, so its fix shows without the amber warning look. */
type Warning = { text: string; short?: string; quiet?: boolean; fix?: { label: string; run: () => void } };

export type DefaultsTile = {
  key: JobKey;
  icon: ReactNode;
  title: string;
  value: string;
  /** The Connection, or what kind of service it is. */
  hint?: string;
  /** The fallback Model's name, when the job has one. */
  fallback?: string;
  /** The fallback Model, for its picture. */
  fallbackSource?: ConnectionRowData;
  /** The fallback Model's account. */
  fallbackHint?: string;
  /** An unset job reads quieter than a chosen one. */
  muted?: boolean;
  warning: Warning | null;
  /** The chosen Model, for its picture. */
  source?: ConnectionRowData;
  /** The job this one follows ("Follows Main"): `value` and `source` are the Model it really runs. */
  follows?: string;
  /** The engine this job needs is not set up: the tile leads to its set-up screen. */
  setup?: { item: SetupItem; text: string };
  /** An empty job: how many models the accounts' catalogs offer for it (Pick), or none (Add). */
  find?: { count: number; accounts: string[]; unknown?: boolean };
  /** A device job opens its engine's page instead of pickers. */
  device?: DeviceItem;
};

/** The set-up window for a local decision slot: the decision model's own, else the built-in model's. */
export function openDecisionSlotSetup(slot: string) {
  if (slot === "decision_sidecar") openAddConnection({ provider: "decision_builtin" as APIProvider });
  else openAddConnection({ category: "device", item: "local-model" });
}

/** Professor Mari needs an explicit choice. Quick answers can use the built-in model, except on a phone. */
const needsOwnModel = (job: Job) => job.key === "mari" || (RUNS_ON_PHONE && job.follows === "sidecar");

/**
 * A feature's saved model. Quick answers starts on the built-in model, which counts as no choice on a phone. Another
 * job that a computer's backup left on it keeps naming it, for the core tries it until something else is chosen.
 */
const savedModel = (models: FeatureModelConnections | undefined, job: Job) => {
  const id = models?.[job.feature!] ?? null;
  return RUNS_ON_PHONE && job.follows === "sidecar" && id === LOCAL_SIDECAR_CONNECTION_ID ? null : id;
};

/** Every job's tile, the Main summary for the list row, and the problems. */
export function useConnectionDefaults(connectionsList: ConnectionRowData[]) {
  const { t } = useTranslation();
  const { data: accounts } = useConnectionAccounts();
  const updateAccount = useUpdateConnectionAccount();
  const openModal = useUIStore((s) => s.openModal);
  const sidecarModelDisplayName = useSidecarStore((s) => s.modelDisplayName);
  const sidecarAsAgentsDefault = useSidecarStore((s) => s.config.useAsAgentsDefault);
  const embeddingDefault = useDefaultEmbeddingConnection();
  const smallModelsRun = useSmallModelsRun();
  const unavailableText = useLocalModelUnavailableText();
  const builtinEmbedding = useBuiltinEmbedding();
  const builtinEmbeddingActive =
    builtinEmbedding.data?.models.find((model) => model.id === builtinEmbedding.data?.activeModelId) ?? null;
  const builtinTts = useBuiltinTts();
  const builtinTtsActive = builtinTts.data?.models.find((model) => model.id === builtinTts.data?.activeModelId) ?? null;
  const decisionOptions = useDecisionOptions();
  const deviceSetup = useDeviceSetup();
  const { data: tts } = useTTSConfig();
  const speechToTextEnabled = useUIStore((s) => s.speechToTextEnabled);
  const quickAnswersOn = useUIStore((s) => s.omnibarAsideEnabled);
  const followVoiceJob = useFollowVoiceJob();
  const featureModels = useFeatureModels();

  const accountById = useMemo(() => new Map((accounts ?? []).map((account) => [account.id, account])), [accounts]);
  const mainIsBuiltIn = useSidecarStore((s) => s.config.useAsMainDefault);
  const sidecarRow: ConnectionRowData = createLocalSidecarConnectionOption(sidecarModelDisplayName);
  const sidecarName = sidecarRow.name;
  /**
   * Every built-in model reads the same way, like an account's Model: "Built-in model" muted where the account
   * name goes, then the model's own name ("Built-in model · Kokoro-82M"). With no name yet, just "Built-in model".
   */
  const builtInWord = t("connections.add.device.builtIn");
  const builtIn = (name: string | null | undefined) => {
    const shown = builtInModelName(name);
    return shown ? { value: shown, hint: builtInWord } : { value: builtInWord };
  };
  /** The built-in model as a Model of its own, so its row has a picture and a name like any other. */
  const sidecarModel = { ...builtIn(sidecarModelDisplayName), source: sidecarRow };
  // A job that points at the built-in model before it is downloaded shows the same fix as the Decision row. It is
  // a warning, not a quiet note: the job runs on that model and fails until it is there (QC panel 6 p4-11).
  const builtInDownloaded = useSidecarStore((s) => s.modelDownloaded);
  const builtInWarning = builtInDownloaded
    ? null
    : {
        text: t("connections.defaults.warning.notDownloaded", { model: sidecarName }),
        short: t("connections.defaults.notDownloadedShort"),
        // A backup from a computer can still name it on a phone, where there is nothing to set up.
        fix: RUNS_ON_PHONE
          ? undefined
          : {
              label: t("connections.defaults.setUp"),
              run: () => openAddConnection({ category: "device", item: "local-model" }),
            },
      };

  /** The name the user gave the Model, with its Connection as the muted second line. */
  const describe = (row: ConnectionRowData) => {
    const account = row.accountId ? accountById.get(row.accountId) : undefined;
    return { value: row.name?.trim() || row.model?.trim() || row.id, hint: account?.name, source: row };
  };
  /** A broken Connection behind the chosen Model, and its one fix. */
  const accountWarning = (account: ConnectionAccountListItem | undefined): Warning | null => {
    if (!account || account.state === "ok") return null;
    if (account.state === "off") {
      return {
        text: t("connections.defaults.warning.off", { connection: account.name }),
        short: t("connections.defaults.warning.offShort"),
        fix: {
          label: t("connections.defaults.fix.turnOn"),
          run: () => updateAccount.mutate({ id: account.id, enabled: true }),
        },
      };
    }
    return {
      text: t("connections.defaults.warning.needsKey", { connection: account.name }),
      short: t("connections.defaults.warning.needsKeyShort"),
      fix: {
        label: t("connections.defaults.fix.addKey"),
        run: () => openModal("connection-account", { accountId: account.id }),
      },
    };
  };

  const jobTile = (key: JobKey) => ({ key, icon: <JobIcon job={key} />, title: t(jobLabelKey(JOB[key])) });
  const primaryOf = (role: (typeof FLAG_JOBS)[number]) =>
    (role.key === "voice"
      ? voiceRowOf(connectionsList, tts?.connectionId).row
      : connectionsList.find((row) => matchesKind(row, role.kind) && isConnectionFlagTrue(row[role.flag]))) ?? null;
  const mainRow = primaryOf(FLAG_JOBS.find((role) => role.key === "main")!);
  const agentsRow = primaryOf(FLAG_JOBS.find((role) => role.key === "agents")!);
  /** An unset job shows the model that really runs, like any row; "Follows Main/Agents" is the row's state. */
  const followsText = (from: JobKey) =>
    t(from === "agents" ? "connections.defaults.followsAgents" : "connections.defaults.followsMain");
  /** The followed job has no model: the plain "Follows ..." line. */
  const followsValue = (from: JobKey) => ({ value: followsText(from), muted: true });
  const inherited = (row: ConnectionRowData | null, from: JobKey) => {
    const model =
      from === "main" && mainIsBuiltIn ? { ...sidecarModel, warning: builtInWarning } : row ? describe(row) : null;
    const warning = from === "main" && mainIsBuiltIn ? builtInWarning : row ? accountWarning(accountOf(row)) : null;
    return model && { ...model, follows: followsText(from), warning };
  };

  const accountOf = (row: ConnectionRowData) => (row.accountId ? accountById.get(row.accountId) : undefined);
  const usable = (row: ConnectionRowData | null | undefined) => !!row && (accountOf(row)?.state ?? "ok") === "ok";
  /** A blocked job names the model that answers instead, as the server falls back to it; its fix stays. */
  const blockedWarning = (row: ConnectionRowData, job: string, instead: ConnectionRowData | null | undefined) => {
    const account = accountOf(row);
    const warning = accountWarning(account);
    if (!warning || !account || !usable(instead)) return warning;
    const key =
      account.state === "off" ? "connections.defaults.warning.offUses" : "connections.defaults.warning.needsKeyUses";
    return { ...warning, text: t(key, { job, model: describe(instead!).value }) };
  };

  const tiles: DefaultsTile[] = FLAG_JOBS.map((role) => {
    const primary = primaryOf(role);
    const fallbackRow =
      connectionsList.find((row) => matchesKind(row, role.kind) && isConnectionFlagTrue(row[role.fallback])) ?? null;
    const isAgents = role.key === "agents";
    // Chosen on another computer whose data was brought here: nothing speaks until another voice is picked.
    const voiceCannotRun = role.key === "voice" && tts?.enabled && tts.source === BUILTIN_TTS_SOURCE && !smallModelsRun;
    const tile = {
      ...jobTile(role.key),
      fallback: fallbackRow ? describe(fallbackRow).value : undefined,
      fallbackSource: fallbackRow ?? undefined,
      fallbackHint: fallbackRow ? describe(fallbackRow).hint : undefined,
      warning: voiceCannotRun
        ? {
            text: unavailableText("voice"),
            // Short, so the job's name keeps its room in a narrow panel.
            short: t("connections.defaults.warning.cannotRunShort"),
          }
        : null,
    };
    if (isAgents && sidecarAsAgentsDefault) return { ...tile, ...sidecarModel, warning: builtInWarning };
    if (role.key === "main" && mainIsBuiltIn) return { ...tile, ...sidecarModel, warning: builtInWarning };
    // The TTS card names a row that is gone: the server then fails (tts.routes.ts), it does not use the default.
    if (role.key === "voice" && voiceRowOf(connectionsList, tts?.connectionId).missing) {
      const flagged = voiceRowOf(connectionsList).row;
      return {
        ...tile,
        value: t("connections.defaults.notSet"),
        muted: true,
        warning: {
          text: t("connections.defaults.warning.voiceMissing"),
          short: t("connections.defaults.warning.missingShort"),
          fix: {
            label: flagged
              ? t("connections.defaults.fix.useModel", { model: describe(flagged).value })
              : t("connections.defaults.fix.clear"),
            run: () =>
              void followVoiceJob(flagged?.id ?? null).catch(() => toast.error(t("connections.defaults.saveFailed"))),
          },
        },
      };
    }
    if (primary) {
      const ttsOff = role.key === "voice" && tts && !tts.enabled;
      // Game sound effects and music still use this row with voice off: a note, not a problem.
      const makesEffects = isConnectionFlagTrue(primary.audioSoundEffects) || isConnectionFlagTrue(primary.audioMusic);
      if (ttsOff && !makesEffects) return { ...tile, value: t("connections.defaults.voiceOff"), muted: true };
      return {
        ...tile,
        ...describe(primary),
        ...(ttsOff ? { hint: t("connections.defaults.ttsOffEffects"), muted: true } : {}),
        warning: blockedWarning(primary, tile.title, fallbackRow),
      };
    }
    // With no Audio connection, text to speech reads with a built-in source.
    if (role.key === "voice" && tts?.enabled) {
      if (tts.source === "builtin") return { ...tile, ...builtIn(builtinTtsActive?.label) };
      return { ...tile, value: t(`connections.device.ttsSource.${tts.source}`), hint: t("connections.add.device.tts") };
    }
    // Agents follow the chat's model; a new chat uses Main.
    if (isAgents)
      return {
        ...tile,
        ...(inherited(mainRow, "main") ?? followsValue("main")),
      };
    return {
      ...tile,
      value: t("connections.defaults.notSet"),
      muted: true,
      warning:
        role.key === "main"
          ? { text: t("connections.defaults.warning.noMain"), short: t("connections.defaults.warning.noMainShort") }
          : null,
    };
  });

  // Embeddings: an app setting naming a Model with an embedding model, or the sidecar.
  const embeddingId = embeddingDefault.data?.connectionId ?? null;
  const embeddingRow = embeddingId ? connectionsList.find((row) => row.id === embeddingId) : undefined;
  const embeddings: DefaultsTile = {
    ...jobTile("embeddings"),
    value: t("connections.defaults.notSet"),
    muted: true,
    warning: null,
  };
  if (embeddingId === LOCAL_SIDECAR_CONNECTION_ID)
    Object.assign(embeddings, { ...sidecarModel, muted: false, warning: builtInWarning });
  else if (embeddingId === BUILTIN_EMBEDDING_CONNECTION_ID) {
    const name = t("connections.builtInNamed", { name: t("connections.builtinEmbedding.name") });
    Object.assign(embeddings, {
      ...builtIn(builtinEmbeddingActive?.label),
      source: { id: BUILTIN_EMBEDDING_CONNECTION_ID, name, provider: "builtin-embedding" } as ConnectionRowData,
      muted: false,
      warning: builtinEmbeddingActive
        ? null
        : {
            text: t("connections.defaults.warning.notDownloaded", { model: name }),
            short: t("connections.defaults.notDownloadedShort"),
            fix: {
              label: t("connections.defaults.setUp"),
              run: () => useUIStore.getState().openConnectionDetail("device:embeddings"),
            },
          },
    });
  } else if (embeddingRow) {
    const account = embeddingRow.accountId ? accountById.get(embeddingRow.accountId) : undefined;
    Object.assign(embeddings, {
      value: embeddingRow.embeddingModel?.trim() || embeddingRow.name,
      hint: account?.name ?? embeddingRow.name,
      // The row draws the embedding model, not the chat model the same Model also saves.
      source: { ...embeddingRow, model: embeddingRow.embeddingModel?.trim() || embeddingRow.model },
      muted: false,
      warning: accountWarning(account),
    });
  } else if (embeddingId) {
    Object.assign(embeddings, {
      value: t("connections.defaults.missing"),
      warning: {
        text: t("connections.defaults.warning.missing"),
        short: t("connections.defaults.warning.missingShort"),
      },
    });
  }

  // Decision: the Local Model slot that is not downloaded yet leads to its set-up screen.
  const decisionSelected = decisionOptions.data?.options.find((entry) => entry.selected) ?? null;
  const decisionNeedsLocal =
    decisionSelected?.slot === "primary" &&
    (decisionSelected.unavailable === "no_model" || decisionSelected.unavailable === "not_installed");
  // The built-in decision model turned off, not installed, or with a runtime an update made stale: its own
  // window turns it on, installs it, or reinstalls the runtime.
  const decisionNeedsBuiltIn =
    decisionSelected?.slot === "decision_sidecar" &&
    (decisionSelected.unavailable === "not_installed" || decisionSelected.unavailable === "not_enabled");
  const decisionRow =
    decisionSelected?.group === "connection"
      ? connectionsList.find((row) => row.id === decisionSelected.id)
      : undefined;
  const decision: DefaultsTile = {
    ...jobTile("decision"),
    ...(decisionRow
      ? { ...describe(decisionRow), value: decisionSelected!.label }
      : decisionSelected
        ? {
            // A built-in slot reads like the other built-in models; the slot's own word stays in the picker.
            ...(decisionSelected.group === "local" && decisionSelected.modelLabel
              ? builtIn(decisionSelected.modelLabel)
              : { value: decisionSelected.label }),
            source: { ...sidecarRow, id: decisionSelected.id, name: decisionSelected.label },
          }
        : // One word for a job with no model, as on every other job and in its picker.
          { value: t("connections.defaults.notSet"), muted: true }),
    warning: decisionNeedsLocal
      ? {
          text: t("connections.defaults.warning.notDownloaded", { model: decisionSelected.label }),
          short: t("connections.defaults.notDownloadedShort"),
          fix: {
            label: t("connections.defaults.setUp"),
            run: () => openAddConnection({ category: "device", item: "local-model" }),
          },
        }
      : decisionNeedsBuiltIn
        ? {
            text: t("connections.defaults.warning.decisionBuiltInNotReady"),
            short: t("connections.defaults.notSetUp"),
            fix: {
              label: t("connections.defaults.setUp"),
              run: () => openAddConnection({ category: "device", item: "decision-builtin" }),
            },
          }
        : decisionSelected?.unavailable
          ? {
              text: t(`connections.decision.unavailable.${decisionSelected.unavailable}`, {
                detail: decisionSelected.detail ?? "",
                defaultValue: t("connections.defaults.warning.unavailable"),
              }),
              short: t(
                decisionSelected.unavailable === "needs_update"
                  ? "connections.decision.unavailable.needs_update"
                  : "connections.defaults.warning.unavailableShort",
              ),
              // A local slot that broke opens its own set-up window, as the main built-in model does.
              ...(decisionSelected.slot
                ? {
                    fix: {
                      label: t(
                        decisionSelected.unavailable === "needs_update"
                          ? "connections.defaults.update"
                          : "connections.defaults.fix",
                      ),
                      run: () => openDecisionSlotSetup(decisionSelected.slot!),
                    },
                  }
                : {}),
            }
          : null,
    ...(decisionNeedsLocal
      ? { setup: { item: "local-model" as const, text: t("connections.defaults.notDownloadedShort") } }
      : decisionNeedsBuiltIn
        ? { setup: { item: "decision-builtin" as const, text: t("connections.defaults.notSetUp") } }
        : {}),
  };

  // Dictation: the chat microphone, and with Calls a speech-to-text server; the gear holds both.
  const sttOn = speechToTextEnabled || deviceSetup.stt.setUp;
  const stt: DefaultsTile = {
    ...jobTile("stt"),
    warning: null,
    value: t(sttOn ? "connections.accounts.state.ok" : "connections.accounts.state.off"),
    muted: !sttOn,
  };

  // Features name a Model, the sidecar, or a value of their own; unset ones follow their default. They stay out of
  // the problem count, as before.
  const features: DefaultsTile[] = JOBS.filter((job) => job.feature).map((job) => {
    const value = savedModel(featureModels.data, job);
    const extra = FEATURE_EXTRA_OPTIONS[job.key]?.find((option) => option.value === value);
    const row = value ? connectionsList.find((entry) => entry.id === value) : undefined;
    const fallbackId = job.fallbackFeature ? featureModels.data?.[job.fallbackFeature] : null;
    const fallbackRow = fallbackId ? connectionsList.find((entry) => entry.id === fallbackId) : undefined;
    const tile = {
      ...jobTile(job.key),
      warning: null,
      fallback: fallbackRow ? describe(fallbackRow).value : undefined,
      fallbackSource: fallbackRow ?? undefined,
      fallbackHint: fallbackRow ? describe(fallbackRow).hint : undefined,
    };
    if (!value) {
      if (needsOwnModel(job)) return { ...tile, value: t("connections.defaults.chooseModel"), muted: true };
      if (job.follows === "sidecar") return { ...tile, ...sidecarModel, warning: builtInWarning };
      const from =
        job.follows === "agents"
          ? sidecarAsAgentsDefault
            ? { ...sidecarModel, follows: followsText("agents"), warning: builtInWarning }
            : (inherited(agentsRow, "agents") ?? inherited(mainRow, "main"))
          : job.follows === "main"
            ? inherited(mainRow, "main")
            : null;
      return { ...tile, ...(from ?? { value: t(`connections.defaults.featureDefault.${job.feature}`), muted: true }) };
    }
    if (extra) return { ...tile, value: t(extra.key) };
    if (value === LOCAL_SIDECAR_CONNECTION_ID) return { ...tile, ...sidecarModel, warning: builtInWarning };
    // A blocked model names who answers instead, as the server falls back: Impersonate uses the chat's model,
    // which is Main in a new chat. Image reading and Professor Mari have no fallback.
    if (row)
      return {
        ...tile,
        ...describe(row),
        warning: blockedWarning(
          row,
          tile.title,
          job.follows === "main" ? mainRow : job.follows === "off" ? null : usable(agentsRow) ? agentsRow : mainRow,
        ),
      };
    return {
      ...tile,
      value: t("connections.defaults.missing"),
      warning: {
        text: t("connections.defaults.warning.missing"),
        short: t("connections.defaults.warning.missingShort"),
      },
    };
  });

  // Quick answers run only with "Quick answers in Search" on: while it is off, a model they would need is an
  // optional step, not a problem to count (QC panel 7, p1-02).
  const shownFeatures = quickAnswersOn
    ? features
    : features.map((tile) =>
        tile.key === "quick" && tile.warning ? { ...tile, warning: { ...tile.warning, quiet: true } } : tile,
      );
  const byKey = new Map([...tiles, embeddings, decision, stt, ...shownFeatures].map((tile) => [tile.key, tile]));
  const all = JOBS.map((job) => byKey.get(job.key)).filter((tile): tile is DefaultsTile => !!tile);
  // An empty job counts what the accounts' catalogs offer for it, so its row can say what to pick or that one is needed.
  const notSet = t("connections.defaults.notSet");
  const isEmpty = (tile: DefaultsTile) =>
    !tile.device && !tile.setup && (isUnset(tile, notSet) || (tile.key === "decision" && !decisionSelected));
  const anyEmpty = all.some(isEmpty);
  const catalogRows = (accounts ?? []).flatMap((account) => {
    const row =
      account.state === "ok" &&
      connectionsList.find((entry) => entry.accountId === account.id && entry.provider === account.provider);
    return row ? [{ account, id: row.id }] : [];
  });
  const lists = useModelLists(anyEmpty ? catalogRows.map((entry) => entry.id) : []);
  const catalogs = catalogRows.flatMap(({ account }, index) => {
    const list = lists[index]?.data;
    return list ? [{ name: account.name, provider: account.provider, models: list.models ?? [] }] : [];
  });
  // Accounts with no catalog list (a Decision account) still offer the Models saved under them.
  const listed = new Set(catalogRows.filter((_, index) => lists[index]?.data).map(({ account }) => account.id));
  // A list still loading or failed can hide models: then Pick (the picker shows its own state), never Add.
  const unknown = !lists.every((list) => list.isSuccess);
  const findFor = (job: Job) => {
    const found = foundForJob(job, catalogs, (provider, kind) => mediaSources(provider, kind).length > 0);
    const kind = job.kind;
    const saved =
      kind && job.key !== "embeddings"
        ? connectionsList.filter((row) => !listed.has(row.accountId ?? "") && matchesKind(row, kind))
        : [];
    const names = saved.map((row) => accountOf(row)?.name ?? row.name);
    // A downloaded built-in embedding model is a choice for Embeddings with no account: Pick it, never Add one.
    if (job.key === "embeddings" && builtinEmbeddingActive)
      names.push(t("connections.builtInNamed", { name: t("connections.builtinEmbedding.name") }));
    const builtin = job.key === "embeddings" && builtinEmbeddingActive ? 1 : 0;
    return {
      count: found.count + saved.length + builtin,
      accounts: [...new Set([...found.accounts, ...names])],
      // The picker says that Marinara's own search can't run here, so an empty Embeddings job opens it, not Add.
      unknown: unknown || (job.key === "embeddings" && !smallModelsRun),
    };
  };
  return all.map((tile) => (isEmpty(tile) ? { ...tile, find: findFor(JOB[tile.key]) } : tile));
}

/** Voice job picker values for a built-in text to speech source, not a Model. */
export const DEVICE_VOICE = TTS_SOURCE_CONNECTION_PREFIX;

/** Persisted with the Connection folds; no Connection id is "defaults". */
const DEFAULTS_FOLD_ID = "defaults";

type RoleField = (typeof FLAG_JOBS)[number]["flag"] | (typeof FLAG_JOBS)[number]["fallback"];

/** The jobs' Model pickers and the setters behind them; one hook so the rows stay plain. */
export function useJobModels(connectionsList: ConnectionRowData[]) {
  const { t } = useTranslation();
  const { data: tts } = useTTSConfig();
  const builtinTts = useBuiltinTts();
  const smallModelsRun = useSmallModelsRun();
  const unavailableText = useLocalModelUnavailableText();
  const followVoiceJob = useFollowVoiceJob();
  const builtinTtsLabel = builtinTts.data?.models.find((model) => model.id === builtinTts.data?.activeModelId)?.label;
  const updateConnection = useUpdateConnection();
  const sidecarAsAgentsDefault = useSidecarStore((s) => s.config.useAsAgentsDefault);
  const mainIsBuiltIn = useSidecarStore((s) => s.config.useAsMainDefault);
  const updateSidecarConfig = useSidecarStore((s) => s.updateConfig);
  const featureModels = useFeatureModels();
  const setFeatureModels = useSetFeatureModels();

  // Resolves true once saved; a failed save says so and resolves false, so the picker doesn't say "now uses" (#10474).
  const setRole = (field: RoleField, current: { id: string } | null, nextId: string | null) => {
    if (nextId === (current?.id ?? null)) return;
    if (!nextId && !current) return;
    const save = nextId
      ? updateConnection.mutateAsync({ id: nextId, [field]: true })
      : updateConnection.mutateAsync({ id: current!.id, [field]: false });
    return save.then(
      () => true,
      () => {
        toast.error(t("connections.defaults.saveFailed"));
        return false;
      },
    );
  };
  // The sidecar store reverts a failed save quietly; say so here, so no "now uses" follows (#10474).
  const saveSidecar = (partial: Parameters<typeof updateSidecarConfig>[0]) =>
    updateSidecarConfig(partial).then((saved) => {
      if (!saved) toast.error(t("connections.defaults.saveFailed"));
      return saved;
    });
  // A job change that takes two saves makes the second only once the first worked, so a failure leaves the old
  // model in place instead of none.
  const thenSave = (first: Promise<boolean> | undefined, next: () => Promise<boolean> | undefined) =>
    Promise.resolve(first).then((ok) => (ok === false ? false : (next() ?? true)));
  // Read the sidecar flags fresh: an Undo can run after the window that set the job closed.
  const setMainDefault = (current: { id: string } | null, nextId: string | null) => {
    const mainIsBuiltIn = useSidecarStore.getState().config.useAsMainDefault;
    if (nextId === LOCAL_SIDECAR_CONNECTION_ID) {
      if (mainIsBuiltIn) return;
      // The built-in model replaces any row-level Main; keep one source.
      return thenSave(saveSidecar({ useAsMainDefault: true }), () =>
        current ? setRole("isDefault", current, null) : undefined,
      );
    }
    const row = setRole("isDefault", current, nextId);
    return mainIsBuiltIn ? thenSave(row, () => saveSidecar({ useAsMainDefault: false })) : row;
  };
  const setAgentsDefault = (current: { id: string } | null, nextId: string | null) => {
    const sidecarAsAgentsDefault = useSidecarStore.getState().config.useAsAgentsDefault;
    if (nextId === LOCAL_SIDECAR_CONNECTION_ID) {
      if (sidecarAsAgentsDefault) return;
      // The sidecar default replaces any row-flag default; keep one source.
      return thenSave(saveSidecar({ useAsAgentsDefault: true }), () =>
        current ? setRole("defaultForAgents", current, null) : undefined,
      );
    }
    const row = setRole("defaultForAgents", current, nextId);
    return sidecarAsAgentsDefault ? thenSave(row, () => saveSidecar({ useAsAgentsDefault: false })) : row;
  };

  /** What a job's picker needs: its two slots' values and setters. */
  const modelFor = (job: Job) => {
    const feature = job.feature;
    if (feature) {
      const fallbackKey = job.fallbackFeature;
      return {
        kind: job.kind ?? "chat",
        value: savedModel(featureModels.data, job),
        onChange: (id: string | null) =>
          setFeatureModels.mutateAsync({ [feature]: id }).then(
            () => true,
            () => false,
          ),
        fallback: fallbackKey
          ? {
              value: featureModels.data?.[fallbackKey] ?? null,
              onChange: (id: string | null) =>
                setFeatureModels.mutateAsync({ [fallbackKey]: id }).then(
                  () => true,
                  () => false,
                ),
            }
          : undefined,
        required: needsOwnModel(job),
        defaultLabel: needsOwnModel(job)
          ? t("connections.defaults.warning.noMainShort")
          : t(`connections.defaults.featureDefault.${feature}`),
        extraOptions: (FEATURE_EXTRA_OPTIONS[job.key as JobKey] ?? []).map((extra) => ({
          value: extra.value,
          label: t(extra.key),
          icon: <extra.icon size="0.875rem" className="mx-[0.3125rem] shrink-0 text-foreground/55" aria-hidden />,
        })),
        includeLocalSidecar: HAS_LOCAL_MODELS && job.key !== "vision",
        // Image reading unset reads no pictures: its "Not set" is a choice of its own, so Main is not ticked as if
        // the job followed it.
        unsetIsOwn: job.follows === "off",
      };
    }
    const role = FLAG_JOBS.find((entry) => entry.key === job.key);
    if (!role) return null;
    const rows = connectionsList.filter((row) => matchesKind(row, role.kind));
    const primary =
      job.key === "voice"
        ? voiceRowOf(connectionsList, tts?.connectionId).row
        : (rows.find((row) => isConnectionFlagTrue(row[role.flag])) ?? null);
    const fallbackRow = rows.find((row) => isConnectionFlagTrue(row[role.fallback])) ?? null;
    const isAgents = job.key === "agents";
    const isMain = job.key === "main";
    const isVoice = job.key === "voice";
    // The Voice job is the text to speech switch: no Model while it is off; a built-in source has no connection.
    const voiceValue = !tts?.enabled ? null : (primary?.id ?? `${DEVICE_VOICE}${tts.source}`);
    const sources = !tts
      ? []
      : [
          ...new Set([
            ...voiceSources(tts, smallModelsRun && !!builtinTts.data?.activeModelId),
            ...(voiceValue && !primary ? [tts.source] : []),
            // Listed as unavailable, so it is not missing without a word.
            ...(smallModelsRun ? [] : [BUILTIN_TTS_SOURCE]),
          ]),
        ];
    const set = (currentId: string | null, id: string | null) => {
      const current = currentId ? { id: currentId } : null;
      if (isAgents) return setAgentsDefault(current, id);
      if (isMain) return setMainDefault(current, id);
      if (!isVoice) return setRole(role.flag, current, id);
      const source = id?.startsWith(DEVICE_VOICE) ? (id.slice(DEVICE_VOICE.length) as TTSSource) : undefined;
      // A built-in source only speaks while no Audio connection is the default; off keeps the row for effects.
      if (source) setRole(role.flag, rows.find((row) => isConnectionFlagTrue(row[role.flag])) ?? null, null);
      else if (id) setRole(role.flag, current, id);
      // Resolves true once the Voice job is saved, so a caller can wait before saying so.
      return followVoiceJob(source ? null : id, source).then(
        () => true,
        () => {
          toast.error(t("connections.defaults.saveFailed"));
          return false;
        },
      );
    };
    return {
      kind: role.kind,
      value:
        (isAgents && sidecarAsAgentsDefault) || (isMain && mainIsBuiltIn)
          ? LOCAL_SIDECAR_CONNECTION_ID
          : isVoice
            ? voiceValue
            : (primary?.id ?? null),
      /** Moves the job from a known row; Undo passes the row it set, as `primary` is stale then. */
      set,
      onChange: (id: string | null) => set(primary?.id ?? null, id),
      fallback: {
        value: fallbackRow?.id ?? null,
        onChange: (id: string | null) => setRole(role.fallback, fallbackRow, id),
      },
      defaultLabel: isAgents
        ? t("connections.defaults.followsMain")
        : isVoice
          ? t("connections.defaults.voiceOffChoice")
          : t("connections.defaults.none"),
      extraOptions: isVoice
        ? sources.map((source) => ({
            value: `${DEVICE_VOICE}${source}`,
            // The built-in voice model names its model, as every built-in model does.
            label:
              source === "builtin" && builtinTtsLabel
                ? builtInNamed(t, builtinTtsLabel, "")
                : t("connections.defaults.onThisDevice", { name: t(`connections.device.ttsSource.${source}`) }),
            ...(source === BUILTIN_TTS_SOURCE && !smallModelsRun ? { unavailable: unavailableText("voice") } : {}),
          }))
        : [],
      includeLocalSidecar: (isAgents || isMain) && HAS_LOCAL_MODELS,
      required: isMain,
    };
  };
  return modelFor;
}

/** The rest of the Main job: whether a chat's own model pick says so (#10474). */
function MainSettings() {
  const { t } = useTranslation();
  const show = useUIStore((s) => s.showChatModelPickNotice);
  const setShow = useUIStore((s) => s.setShowChatModelPickNotice);
  return (
    <div className="flex flex-col gap-3 p-4">
      <ToggleSetting
        label={t("connections.defaults.pickNotice")}
        help={t("connections.defaults.pickNoticeHelp")}
        checked={show}
        onChange={setShow}
      />
    </div>
  );
}

/** The rest of the Agents job: the paid-model warning and a reset of every agent's own Model. */
function AgentsSettings() {
  const { t } = useTranslation();
  const showPaid = useUIStore((s) => s.showPaidAgentConnectionWarning);
  const setShowPaid = useUIStore((s) => s.setShowPaidAgentConnectionWarning);
  const { data: agentConfigs } = useAgentConfigs();
  const updateAgent = useUpdateAgent();
  const [resetting, setResetting] = useState(false);
  const toReset = useMemo(
    () =>
      (agentConfigs ?? []).filter(
        (config) =>
          config.connectionId != null &&
          !isRetiredBuiltInAgentId(config.type) &&
          !isAgentConfigDeleted(config.settings),
      ),
    [agentConfigs],
  );
  const reset = async () => {
    if (toReset.length === 0) return;
    const confirmed = await showConfirmDialog({
      title: t("connections.defaults.resetAgents"),
      message: t("connections.defaults.resetAgentsConfirm", { count: toReset.length }),
    });
    if (!confirmed) return;
    setResetting(true);
    try {
      const results = await Promise.allSettled(
        toReset.map((config) => updateAgent.mutateAsync({ id: config.id, connectionId: null })),
      );
      const rejected = results.find((result): result is PromiseRejectedResult => result.status === "rejected");
      if (rejected) throw rejected.reason;
      toast.success(t("connections.defaults.resetAgentsDone", { count: toReset.length }));
    } catch (error) {
      toastError(error, t("connections.defaults.resetAgentsFailed"));
    } finally {
      setResetting(false);
    }
  };
  return (
    <div className="flex flex-col gap-3 p-4">
      <ToggleSetting label={t("connections.defaults.paidWarning")} checked={showPaid} onChange={setShowPaid} />
      <button
        type="button"
        onClick={() => void reset()}
        disabled={resetting || toReset.length === 0}
        className={cn(SMALL_ACTION, "w-fit")}
      >
        {resetting ? <Spinner size="sm" /> : t("connections.defaults.resetAgents")}
      </button>
    </div>
  );
}

const ConnectionEditor = lazy(() =>
  import("./ConnectionEditor").then((module) => ({ default: module.ConnectionEditor })),
);

/** Chat Models whose own row overrides the Embeddings or Image reading job. */
function overridesOf(key: JobKey, rows: readonly ConnectionRowData[]) {
  if (key === "embeddings")
    return rows.filter(
      (row) =>
        isChatProvider(row.provider) &&
        !!(row.embeddingModel?.trim() || row.embeddingBaseUrl?.trim() || row.embeddingConnectionId),
    );
  if (key === "vision")
    return rows.filter(
      (row) =>
        isChatProvider(row.provider) &&
        Object.keys(parseConnectionImageCaptioningDefaults(row.defaultParameters)).length > 0,
    );
  return [];
}

/** New layout: the Connections page id of a job's settings (`job-settings:voice`). */
export const JOB_SETTINGS_PREFIX = "job-settings:";

/** Jobs with behaviour of their own: a gear opens the job's settings window. */
const JOB_SETTINGS = new Set<JobKey>(["main", "voice", "stt", "decision", "agents", "vision", "images"]);

/** A titled box in the job settings window. */
function JobSettingsSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 rounded-xl border border-[var(--border)] p-3">
      <h3 className="text-[0.6875rem] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">{title}</h3>
      {children}
    </section>
  );
}

/** Dictation: the chat microphone switch, and with Calls installed the speech-to-text server. */
export function DictationSettings() {
  const { t } = useTranslation();
  const speechToTextEnabled = useUIStore((s) => s.speechToTextEnabled);
  const setSpeechToTextEnabled = useUIStore((s) => s.setSpeechToTextEnabled);
  const callsInstalled = useDeviceSetup().stt.available;
  const lite = !HAS_LOCAL_MODELS;
  return (
    <>
      <ToggleSetting
        label={t("settings.controls.speechToText.label")}
        help={t("settings.controls.speechToText.help")}
        checked={speechToTextEnabled}
        onChange={setSpeechToTextEnabled}
      />
      {/* Without Calls there is no built-in dictation model to set up: say so and where it comes from. */}
      {!callsInstalled && !lite && (
        <JobSettingsSection title={t("connections.builtinDictation.name")}>
          <p className="text-xs text-[var(--muted-foreground)]">{t("connections.builtinDictation.needsCalls")}</p>
          <button
            type="button"
            className={`${SMALL_ACTION} self-start`}
            onClick={() => useUIStore.getState().openAgentCatalog("conversation-calls")}
          >
            {t("connections.builtinDictation.installCalls")}
          </button>
        </JobSettingsSection>
      )}
      {/* ponytail: the speech-to-text server keeps its own address and key here; an account for it comes in S4. */}
      {callsInstalled && <SpeechToTextCard inDictation />}
      {/* The same Local Whisper card as the This device page, so Dictation can download its model here. */}
      {callsInstalled && <LocalWhisper />}
    </>
  );
}

/** One job: its row opens the job's picker; a job with behaviour of its own has a gear for its settings window. */
function DefaultsJobRow({
  tile,
  job,
  modelFor,
  onOpenDevice,
  overrides = [],
}: {
  /** Models that keep a setting of this job on their own row, edited here */
  overrides?: readonly ConnectionRowData[];
  tile: DefaultsTile;
  job: Job;
  modelFor: ReturnType<typeof useJobModels>;
  onOpenDevice: (item: DeviceItem) => void;
}) {
  const { t } = useTranslation();
  const mayReadImages = useMayReadImages();
  const [open, setOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const connectionSaving = useUIStore((s) => s.connectionSaving);
  const openImageSettings = useUIStore((s) => s.openImageSettings);
  const embeddings = job.key === "embeddings";
  const decision = job.key === "decision";
  const hasSettings = JOB_SETTINGS.has(job.key as JobKey) || overrides.length > 0;
  const model = embeddings || decision || job.device ? null : modelFor(job);
  const title = t(jobLabelKey(job));
  // New layout: the settings are a Connections page; the classic layout keeps the window.
  const openJobSettings = () =>
    isOverhaulLook()
      ? useUIStore.getState().openConnectionDetail(`${JOB_SETTINGS_PREFIX}${job.key}`)
      : setSettingsOpen(true);
  const onClick = () => {
    if (tile.device) return onOpenDevice(tile.device);
    if (tile.find?.count === 0 && !tile.find.unknown) return openAddConnection({ job: job.key as JobKey });
    if (tile.setup?.item) return openAddConnection({ category: "device", item: tile.setup.item });
    // Dictation has no Model to pick: its row opens its settings.
    if (job.device) return openJobSettings();
    setOpen(true);
  };
  const chevron = <ChevronRight size="0.875rem" className="shrink-0 text-[var(--muted-foreground)]" />;
  return (
    <div className="relative" data-defaults-role={job.key}>
      <JobRow
        // Pick or Add is the fix, so an empty job's own warning chip would only repeat it.
        tile={tile.find ? { ...tile, warning: null } : tile}
        data-defaults-tile={job.key}
        onClick={onClick}
        aria-haspopup={tile.device ? undefined : "dialog"}
        aria-label={t("connections.defaults.jobLabel", {
          role: tile.title,
          value: [tile.follows, tile.value].filter(Boolean).join(" · "),
        })}
        trailing={chevron}
        end={
          <>
            {tile.find && (
              <button
                type="button"
                onClick={onClick}
                className="mari-chrome-control mari-chrome-control--primary shrink-0 !min-h-7 !px-3 !py-1 !text-xs"
              >
                {t(tile.find.count || tile.find.unknown ? "connections.defaults.pick" : "connections.defaults.add")}
              </button>
            )}
            {hasSettings && (
              <button
                type="button"
                // Images keeps its settings in the Image settings window (styles, canvases, templates).
                onClick={() => (job.key === "images" ? openImageSettings() : openJobSettings())}
                aria-haspopup="dialog"
                aria-label={t("connections.defaults.settingsFor", { role: title })}
                // The panel's row-button look (quiet at rest, the shared accent hover), like the Connections rows.
                className={ROW_BUTTON}
              >
                <SlidersHorizontal size="0.875rem" aria-hidden />
              </button>
            )}
          </>
        }
      />
      {model && (
        <ConnectionSelect
          variant="controlled"
          open={open}
          onOpenChange={setOpen}
          job={title}
          jobKey={job.key as JobKey}
          showJobSettings={job.key === "vision" || job.key === "images"}
          rowFilter={job.key === "vision" ? mayReadImages : undefined}
          {...model}
        />
      )}
      {embeddings && <EmbeddingDefaultControl open={open} onOpenChange={setOpen} />}
      {decision && <DecisionDefaultControl open={open} onOpenChange={setOpen} />}
      {hasSettings && job.key !== "images" && (
        <Modal
          open={settingsOpen}
          onClose={() => void closeIfClean(() => setSettingsOpen(false))}
          closeDisabled={connectionSaving}
          title={t("connections.defaults.settingsFor", { role: title })}
          width="max-w-xl"
        >
          <JobSettingsBody job={job} tile={tile} overrides={overrides} onPickModel={() => setOpen(true)} />
        </Modal>
      )}
    </div>
  );
}

/** What a job's settings hold: its Model row, the job's own settings, and models that override it. */
function JobSettingsBody({
  job,
  tile,
  overrides,
  onPickModel,
}: {
  job: Job;
  tile: DefaultsTile;
  overrides: readonly ConnectionRowData[];
  onPickModel: () => void;
}) {
  const { t } = useTranslation();
  const decision = job.key === "decision";
  return (
    <div className="flex flex-col gap-3">
      {!job.device && (
        <JobSettingsSection title={t("connections.jobSettings.model")}>
          <JobRow
            tile={tile}
            onClick={onPickModel}
            aria-haspopup="dialog"
            trailing={<ChevronRight size="0.875rem" className="shrink-0 text-[var(--muted-foreground)]" />}
          />
        </JobSettingsSection>
      )}
      {job.key === "voice" && <VoiceJobSettings onChooseModel={onPickModel} />}
      {job.key === "stt" && <DictationSettings />}
      {decision && <DecisionDefaultControl settings />}
      {decision && tile.source?.provider === "decision" && (
        <Suspense fallback={null}>
          <ConnectionEditor connectionId={tile.source.id} part="decision" />
        </Suspense>
      )}
      {job.key === "vision" && (
        <JobSettingsSection title={t("connections.imageReading.title")}>
          <ImageReadingSettings />
        </JobSettingsSection>
      )}
      {overrides.length > 0 && (
        <JobSettingsSection title={t("connections.jobSettings.overrides")}>
          {overrides.map((row) => (
            <div key={row.id} className="space-y-2">
              <p className="text-xs font-medium">{row.name}</p>
              <Suspense fallback={null}>
                <ConnectionEditor connectionId={row.id} part={job.key === "vision" ? "captioning" : "embeddings"} />
              </Suspense>
            </div>
          ))}
        </JobSettingsSection>
      )}
      {job.key === "main" && <MainSettings />}
      {job.key === "agents" && <AgentsSettings />}
    </div>
  );
}

/**
 * New layout: a job's settings as a Connections page (Library › Connections › Settings for <job>) instead
 * of a window. Opened from the job's sliders button, the Image reading picker and the voice and dictation
 * pages. Leaving asks first while a model part inside holds unsaved edits.
 */
export function JobSettingsPage({ jobKey, onClose }: { jobKey: JobKey; onClose: () => void }) {
  const { t } = useTranslation();
  const localize = useLocalizedUiText();
  const connectionsList = (useConnections().data ?? []) as ConnectionRowData[];
  const tiles = useConnectionDefaults(connectionsList);
  const modelFor = useJobModels(connectionsList);
  const mayReadImages = useMayReadImages();
  const [open, setOpen] = useState(false);
  const job = JOB[jobKey];
  const tile = tiles.find((entry) => entry.key === jobKey);
  if (!job || !tile) return null;
  const title = t(jobLabelKey(job));
  const embeddings = job.key === "embeddings";
  const decision = job.key === "decision";
  const model = embeddings || decision || job.device ? null : modelFor(job);
  const leave = () => void closeIfClean(onClose);
  return (
    <div className="ov-jobpage mari-connection-scope" data-component="JobSettingsPage" data-job={job.key}>
      <OvEditorHead
        section="connections"
        sectionLabel="Connections"
        onBack={leave}
        crumbs={[
          { label: t("ui.overhaul.oveditorhead.library"), onClick: openLibraryPane },
          { label: localize("Connections"), onClick: () => void closeIfClean(() => openLibrarySection("connections")) },
          { label: t("connections.defaults.settingsFor", { role: title }) },
        ]}
        title={t("connections.defaults.settingsFor", { role: title })}
      />
      <div className="ov-jobpage__body">
        <JobSettingsBody
          job={job}
          tile={tile}
          overrides={overridesOf(job.key, connectionsList)}
          onPickModel={() => setOpen(true)}
        />
      </div>
      {model && (
        <ConnectionSelect
          variant="controlled"
          open={open}
          onOpenChange={setOpen}
          job={title}
          jobKey={job.key as JobKey}
          rowFilter={job.key === "vision" ? mayReadImages : undefined}
          {...model}
        />
      )}
      {embeddings && <EmbeddingDefaultControl open={open} onOpenChange={setOpen} />}
      {decision && <DecisionDefaultControl open={open} onOpenChange={setOpen} />}
    </div>
  );
}

/** Closes a job settings window, asking first when a model part inside holds unsaved edits. */
export async function closeIfClean(close: () => void) {
  if (
    useUIStore.getState().editorDirty &&
    !(await showConfirmDialog({
      title: i18n.t("ui.layout.chatsidebar.unsavedChanges"),
      message: i18n.t("ui.layout.chatsidebar.youHaveUnsavedChangesDiscardAndContinue"),
      confirmLabel: i18n.t("ui.agents.agenteditor.discard"),
      tone: "destructive",
    }))
  )
    return;
  close();
}

/** Voice settings in both "Voice settings" windows: the card, then the Voice job's own row. */
export function VoiceJobSettings({ onChooseModel }: { onChooseModel: () => void }) {
  const { t } = useTranslation();
  const connectionSaving = useUIStore((s) => s.connectionSaving);
  const connectionsList = (useConnections().data ?? []) as ConnectionRowData[];
  const { data: tts } = useTTSConfig();
  const smallModelsRun = useSmallModelsRun();
  const row = voiceRowOf(connectionsList, tts?.connectionId).row;
  return (
    <>
      {tts?.enabled && !row && tts.source === BUILTIN_TTS_SOURCE && !smallModelsRun && (
        <LocalModelUnavailable use="voice">
          <button
            type="button"
            disabled={connectionSaving}
            onClick={() => void closeIfClean(onChooseModel)}
            className={cn(SMALL_ACTION, "mt-2")}
          >
            {t("connections.defaults.chooseModel")}
          </button>
        </LocalModelUnavailable>
      )}
      {tts && !tts.enabled && (
        <Button
          variant="primary"
          className="self-start !text-xs"
          disabled={connectionSaving}
          onClick={() => void closeIfClean(onChooseModel)}
        >
          {t("connections.defaults.chooseModel")}
        </Button>
      )}
      <TTSConfigCard />
      {row?.provider === "audio" && (
        <Suspense fallback={null}>
          <ConnectionEditor connectionId={row.id} part="voice" />
        </Suspense>
      )}
    </>
  );
}

/** One job's "Model for" window on its own, for a "Set up" outside the Jobs box. Null for jobs without a row picker. */
export function JobPickerWindow({ job, onClose }: { job: Job; onClose: () => void }) {
  const { t } = useTranslation();
  const connectionsList = (useConnections().data ?? []) as ConnectionRowData[];
  const model = useJobModels(connectionsList)(job);
  const mayReadImages = useMayReadImages();
  const close = (open: boolean) => !open && onClose();
  // Dictation has no Model to pick: asking for its picker opens its settings, so the click never does nothing.
  const device = !!job.device;
  useEffect(() => {
    if (!device) return;
    onClose();
    useUIStore.getState().openModal("job-settings", { job: job.key });
  }, [device, job.key, onClose]);
  if (device) return null;
  // These two choose through their own controls (local slots, the embedding default), not a Model list.
  if (job.key === "embeddings") return <EmbeddingDefaultControl open onOpenChange={close} />;
  if (job.key === "decision") return <DecisionDefaultControl open onOpenChange={close} />;
  if (!model) return null;
  return (
    <ConnectionSelect
      variant="controlled"
      open
      onOpenChange={(open) => !open && onClose()}
      job={t(jobLabelKey(job))}
      jobKey={job.key as JobKey}
      showJobSettings={job.key === "vision" || job.key === "images"}
      // Image reading lists only models that can see, like the job's other pickers.
      rowFilter={job.key === "vision" ? mayReadImages : undefined}
      {...model}
    />
  );
}

/** One job's row on its own (its Model and "If it fails"), opening that job's Model picker. */
export function JobModelRow({ jobKey }: { jobKey: JobKey }) {
  const connectionsList = (useConnections().data ?? []) as ConnectionRowData[];
  const tile = useConnectionDefaults(connectionsList).find((candidate) => candidate.key === jobKey);
  const [open, setOpen] = useState(false);
  if (!tile) return null;
  return (
    <>
      <JobRow
        tile={tile}
        onClick={() =>
          tile.find?.count === 0 && !tile.find.unknown ? openAddConnection({ job: jobKey }) : setOpen(true)
        }
        aria-haspopup="dialog"
        trailing={<ChevronRight size="0.875rem" className="shrink-0 text-[var(--muted-foreground)]" />}
      />
      {open && <JobPickerWindow job={JOB[jobKey]} onClose={() => setOpen(false)} />}
    </>
  );
}

/** The Jobs box at the top of the Connections panel: every job, its Model, and its "If it fails" Model. */
export function ConnectionDefaultsBox({
  connectionsList,
  onOpenDevice,
}: {
  connectionsList: ConnectionRowData[];
  onOpenDevice: (item: DeviceItem) => void;
}) {
  const { t } = useTranslation();
  useMigrateVoiceJob();
  const tiles = useConnectionDefaults(connectionsList);
  const modelFor = useJobModels(connectionsList);
  const folded = useUIStore((s) => s.connectionsCollapsed.includes(DEFAULTS_FOLD_ID));
  const toggleFold = useUIStore((s) => s.toggleConnectionCollapsed);
  const groups = [...new Set(JOBS.map((job) => job.group))];
  const main = tiles.find((tile) => tile.key === "main");
  const mainModel = main?.source && !main.muted ? main.value : null;
  return (
    <section
      aria-labelledby="connections-defaults-title"
      className={cn("mari-connection-group mari-connection-defaults-box", folded && "!py-1")}
    >
      <button
        type="button"
        data-connections-row="defaults"
        onClick={() => toggleFold(DEFAULTS_FOLD_ID)}
        aria-expanded={!folded}
        aria-controls={folded ? undefined : "connections-defaults"}
        className={cn(
          "relative flex w-full min-w-0 items-center gap-1.5 px-1.5 text-start",
          folded ? "min-h-10 py-0" : "min-h-11 py-1",
          FOCUS,
        )}
      >
        <span
          id="connections-defaults-title"
          className="min-w-0 flex-1 text-base font-semibold leading-6 text-[var(--foreground)]"
        >
          {t("connections.defaults.title")}
        </span>
        {/* Closed, the bar still says which Model chats use. */}
        {folded && mainModel && (
          <span className="min-w-0 truncate text-xs text-[var(--muted-foreground)]">{mainModel}</span>
        )}
        <ChevronDown
          size="1rem"
          className={cn(
            "shrink-0 text-[var(--muted-foreground)] transition-transform motion-reduce:transition-none",
            folded && "-rotate-90",
          )}
        />
      </button>
      {!folded && (
        <div id="connections-defaults" className="flex flex-col gap-1 pt-0.5">
          {groups.map((group) => (
            <div key={group} role="group" aria-labelledby={`connections-defaults-group-${group}`}>
              <p id={`connections-defaults-group-${group}`} className="mari-connection-defaults-group">
                {t(`connections.defaults.group.${group}`)}
              </p>
              <div className="mari-connection-model-well">
                {tiles
                  .filter((tile) => JOB[tile.key].group === group)
                  .map((tile) => (
                    <div key={tile.key} className="mari-connection-model-slot min-w-0">
                      <DefaultsJobRow
                        tile={tile}
                        job={JOB[tile.key]}
                        modelFor={modelFor}
                        onOpenDevice={onOpenDevice}
                        overrides={overridesOf(tile.key, connectionsList)}
                      />
                    </div>
                  ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
