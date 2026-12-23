import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowLeft, Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  MODEL_LISTS,
  PROVIDERS,
  isChatProvider,
  isLocalAuthProvider,
  withKeyTail,
  type APIProvider,
  AUDIO_SOURCE_OPTIONS,
  type DecisionSource,
  type ChatMode,
  type GenerativeAudioSource,
} from "@marinara-engine/shared";
import { Modal } from "../../ui/Modal";
import { useOverhaulActive, useOverhaulMobile } from "../../../stores/overhaul.store";
import {
  useCreateConnection,
  useConnectionModels,
  useCountConnectionModels,
  useConnections,
  useIsConnectionSaving,
  useDeleteConnection,
  useTestConnection,
  useUpdateConnection,
  useAccessCheck,
} from "../../../hooks/use-connections";
import { accessCheckFields } from "../../connections/AccessCheck";
import {
  useConnectionAccounts,
  useCreateConnectionAccount,
  useDeleteConnectionAccount,
  useUpdateConnectionAccount,
} from "../../../hooks/use-connection-accounts";
import { useSetChatModel } from "../../../hooks/use-chats";
import { useDecisionOptions, useSelectDecisionModel } from "../../../hooks/use-decision-model";
import { useChatStore } from "../../../stores/chat.store";
import { useUIStore } from "../../../stores/ui.store";
import { useSidecarStore } from "../../../stores/sidecar.store";
import {} from "@marinara-engine/shared";
import { flashConnectionCard, type AddFor, type ModelsFor } from "../../../lib/add-connection";
import { JOB, jobAddKind, jobLabelKey } from "../../../lib/connection-jobs";
import type { ModelKind } from "../../../lib/add-model-search";
import { AccessStep } from "./AccessStep";
import { ModelsStep } from "./ModelsStep";
import { UseForStep } from "./UseForStep";
import { ServiceListStep } from "./ServiceListStep";
import { starAnchorOf } from "../../../hooks/use-model-star";
import { isConnectionFlagTrue } from "../../../lib/connection-filters";
import { musicRowFields } from "../../../lib/connection-add-adaptive";
import { cn } from "../../../lib/utils";
import { serverAddressKey } from "../../../lib/local-servers";
import {
  CONNECTION_SOURCES,
  readConnectionSource,
  sourceOfAccount,
  storeConnectionSource,
  type ConnectionSource,
} from "../../../lib/connection-sources";
import {
  DECISION_BUILTIN,
  JOB_PROVIDER,
  KEY_TAIL,
  hostedServiceOf,
  NO_RECOMMENDED,
  OWN_SPEECH_SERVER,
  PRIMARY_CLASS,
  SECONDARY_CLASS,
  errorText,
  failureReason,
  hostOf,
  isDevice,
  isSelfHosted,
  jobSourceOf,
  NETWORK_ERROR,
  kindsOf,
  NATIVE_DECISION_SOURCE,
  mediaBackendOf,
  passedJobUpdate,
  ServiceTile,
  type AddableKind,
  type ChipKind,
  type ConnectionRowLite,
  type LocalPreset,
  type ModelPick,
  type PassedJob,
  type ServiceId,
  type Target,
  type TestResult,
} from "./shared";
import { Spinner } from "../../ui/Spinner";
import { Checkbox } from "../../ui/Checkbox";
import { FINE_POINTER_QUERY, matchesMediaQuery } from "../../../hooks/use-match-media";

export interface CreateConnectionModalProps {
  open: boolean;
  onClose: () => void;
  /** Preselect a service, for callers that open this to set up one kind of connection or device item. */
  initialService?: ServiceId;
  /** Add model (decision 32): only the model screen, for this Connection (an account id). */
  modelsFor?: ModelsFor;
  /** Opened by the empty new-chat gate: the last screen offers "Start chatting" for this mode. */
  newChatMode?: ChatMode;
  /** Creates the chat with the chosen Model; the gate closes everything when it is done. */
  onStartChat?: (connectionId?: string) => Promise<void>;
  /** Add for a job: step 1 starts filtered to it, and Done sets the new Model for it (with Undo). */
  forJob?: AddFor;
  /** New layout: steps 1-2 drop down under the element with this data-ov-anchor instead of a centred window. */
  anchor?: string;
  /** A found local server: its address and name are filled in on the address step. */
  initialBaseUrl?: string;
  initialName?: string;
}

/** The Proxy tab's address example: a remote OpenAI-compatible address, not a server on this computer. */
const PROXY_EXAMPLE = "https://proxy.example.com/v1";

/**
 * Online service | Proxy | On this computer, at the top of the new layout's New connection menu (QC panel 6,
 * p1-02, p4-07): the same segmented control as the chat-mode selector. It only steers the list and the form.
 */
function SourceTabs({ source, onChange }: { source: ConnectionSource; onChange: (source: ConnectionSource) => void }) {
  const { t } = useTranslation();
  return (
    <div
      className="ov-seg ov-add-list__sources"
      role="radiogroup"
      aria-label={t("connections.add.source.label")}
      data-add-connection-sources
    >
      {CONNECTION_SOURCES.map((option) => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={source === option}
          className={cn(source === option && "is-on")}
          data-add-connection-source={option}
          onClick={() => source !== option && onChange(option)}
        >
          {t(`connections.add.source.${option}`)}
        </button>
      ))}
    </div>
  );
}

/** A pasted "127.0.0.1:7999" is a valid address to the user; the server needs the scheme. */
const withHttpScheme = (url: string) => (url && !/^[a-z][a-z0-9+.-]*:\/\//i.test(url) ? `http://${url}` : url);

export function CreateConnectionModalContent({
  open,
  onClose,
  initialService,
  modelsFor,
  newChatMode,
  onStartChat,
  forJob,
  anchor,
  initialBaseUrl,
  initialName,
}: CreateConnectionModalProps) {
  const { t } = useTranslation();
  const ovDesktop = useOverhaulActive();
  const ovMobile = useOverhaulMobile();
  const [anchorBox, setAnchorBox] = useState<{ top: number; left: number } | null>(null);
  const { data: accounts } = useConnectionAccounts();
  const connectionsQuery = useConnections();
  const rows = connectionsQuery.data;
  const createAccount = useCreateConnectionAccount();
  const updateAccount = useUpdateConnectionAccount();
  const deleteAccount = useDeleteConnectionAccount();
  const deleteRow = useDeleteConnection();
  const updateRow = useUpdateConnection();
  // The model picker saves with its own copy of these hooks. Closing before that save recorded the pick threw the
  // new Model away, so closing and Done wait for it.
  const pickSaving = useIsConnectionSaving();
  const testConnection = useTestConnection();
  const createRow = useCreateConnection();
  const setChatModel = useSetChatModel();
  const activeChatId = useChatStore((s) => s.activeChatId);
  const countModels = useCountConnectionModels();
  const builtInMain = useSidecarStore((state) => state.config.useAsMainDefault);
  const selectDecision = useSelectDecisionModel();

  // Old image/video deep links now land on real backend discovery instead of a generic credential form.
  const startingService =
    initialService === "image_generation" || initialService === "video_generation" ? null : (initialService ?? null);
  const startMedia = mediaBackendOf(startingService);
  const rowsAtOpen = connectionsQuery.data;
  // The selector's tab: the one an opened service or address belongs to, else the one this device chose last. A
  // device that never chose opens on Proxy, what most people add, unless it has no chat model yet: then on the
  // online services, where the free ones are (p1-02).
  const [source, setSource] = useState<ConnectionSource>(() => {
    if (startMedia) return isSelfHosted(startMedia) ? "local" : "service";
    if (isDevice(startingService)) return "local";
    if (startingService || initialBaseUrl)
      return sourceOfAccount(
        startingService ?? "custom",
        initialBaseUrl ?? null,
        !!hostedServiceOf(startingService) || (!!startingService && startingService !== "custom"),
      );
    const stored = readConnectionSource();
    if (stored) return stored;
    const noChat = !!rowsAtOpen && !rowsAtOpen.some((row) => isChatProvider((row as ConnectionRowLite).provider ?? ""));
    return noChat ? "service" : "proxy";
  });
  // Proxy is the OpenAI-compatible address form itself: a new-layout menu on the Proxy tab opens on that form, not
  // on a list (a job other than chat still starts on its list).
  const newLayout = ovDesktop || ovMobile;
  const startOnProxy =
    newLayout &&
    !modelsFor &&
    !startingService &&
    !initialBaseUrl &&
    source === "proxy" &&
    [undefined, "chat"].includes(forJob?.job ? jobAddKind(forJob.job) : forJob?.kind);
  const [viaProxyTab, setViaProxyTab] = useState(startOnProxy);
  const [service, setService] = useState<ServiceId | null>(startingService ?? (startOnProxy ? "custom" : null));
  const [provider, setProvider] = useState<APIProvider | null>(
    startOnProxy
      ? "custom"
      : startingService && !startMedia && !isDevice(startingService) && startingService !== DECISION_BUILTIN
        ? (startingService as APIProvider)
        : startMedia
          ? startMedia.image
            ? "image_generation"
            : "video_generation"
          : null,
  );
  const [step, setStep] = useState<1 | 2 | 3>(modelsFor ? 3 : startingService || startOnProxy ? 2 : 1);
  const [target, setTarget] = useState<Target | null>(null);
  const [name, setName] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [baseUrl, setBaseUrl] = useState(initialBaseUrl ?? "");
  const [maxRpm, setMaxRpm] = useState("");
  const [maxJobs, setMaxJobs] = useState("");
  const [tested, setTested] = useState<TestResult | null>(null);
  // The models starred in this setup, in order; the first one is what the ready screen offers.
  const [picks, setPicks] = useState<ModelPick[]>([]);
  const [setupKind, setSetupKind] = useState<AddableKind | null>(null);
  // The image or video Model row whose models step 3 lists; its workflow and options are set later with Edit.
  const [mediaRowId, setMediaRowId] = useState<string | null>(null);
  const [mediaSaved, setMediaSaved] = useState(false);
  const [mediaCreating, setMediaCreating] = useState(false);
  // The decision and voice steps test for the job; only a pass adds the Model, so a decision
  // model without log-probabilities is never saved.
  const [jobTest, setJobTest] = useState<{ ok: boolean; message: string } | null>(null);
  const [jobTesting, setJobTesting] = useState(false);
  const passedJob = useRef<Record<string, PassedJob>>({});
  const runJobTestAction = useRef<() => Promise<void>>(async () => {});
  const [query, setQuery] = useState("");
  // The job of the menu tab a service was picked on (Video, Voice, Decision): "use it for" offers that job's row.
  const [menuJob, setMenuJob] = useState<"video" | "voice" | "decision" | null>(null);
  // Existing users open their services; the browse row opens the complete service list.
  // The job this window adds for (a job picker, "For a job…"); Done sets the new Model for it.
  const jobFor = forJob ?? null;
  const job = jobFor?.job ?? null;
  // What Undo puts back after Done makes the new model the Decision model.
  const decisionOptions = useDecisionOptions(job === "decision");
  // The kind chip in step 1; step 3 starts on the same kind.
  const kindFilter: ChipKind | null = forJob
    ? forJob.job
      ? (jobAddKind(forJob.job) ?? null)
      : (forJob.kind ?? null)
    : null;
  // A model chosen in step 1's search: step 3 starts on its kind and picks it once the list loads.
  const [want, setWant] = useState<{ model: string; kind: ModelKind } | null>(null);
  // A local server picked from its own tile names the form.
  const [presetName, setPresetName] = useState<string | null>(initialName ?? null);
  // A service that is already connected: the user chose to connect a second account of it.
  // Step 3's footer; null = "Make Main" is on when there is no Main model yet.
  const [makeMain, setMakeMain] = useState<boolean | null>(null);
  const [useInChat, setUseInChat] = useState(false);
  const [finishing, setFinishing] = useState(false);
  // The user chose a second account of a service at an address that already has one.
  const [addAnother, setAddAnother] = useState(false);
  /** The numbered name "Add another" gives a twin account; the name field shows it until the user types one. */
  const [twinName, setTwinName] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const keyRef = useRef<HTMLInputElement>(null);

  const allRows = (rows ?? []) as ConnectionRowLite[];
  const chatRows = allRows.filter((row) => isChatProvider(row.provider ?? ""));
  const hasMain =
    builtInMain || chatRows.some((row) => isConnectionFlagTrue((row as Record<string, unknown>).isDefault));
  const hasAgents = chatRows.some((row) => isConnectionFlagTrue((row as Record<string, unknown>).defaultForAgents));

  const selectedMedia = mediaBackendOf(service);
  const def = provider ? PROVIDERS[provider] : null;
  const keyless = !!provider && (isLocalAuthProvider(provider) || (!!selectedMedia && !selectedMedia.requiresApiKey));
  // LinkAPI, AI Horde and BeaverNet ride the custom provider, but they are online services with a key, not a local server.
  const isLocal =
    (provider === "custom" && !hostedServiceOf(service)) ||
    service === "decision:custom" ||
    service === "music:custom" ||
    service === OWN_SPEECH_SERVER;
  const isMedia = !!provider && !isChatProvider(provider);
  // Mirrors savingRef so the buttons stay disabled until a failed check has also cleaned up.
  const [saving, setSaving] = useState(false);
  const busy = saving || createAccount.isPending || updateAccount.isPending || testConnection.isPending;
  const accessCheck = useAccessCheck({
    provider: step === 2 && !isMedia && !selectedMedia ? provider : null,
    // Check the address Save will store, so "localhost:11434/v1" works here too.
    baseUrl: withHttpScheme(baseUrl.trim()),
    apiKey,
  });
  const check = accessCheckFields(accessCheck, { hasAddress: !!baseUrl.trim(), hasKey: !!apiKey.trim() }, t);
  // A live check already failed: Connect would only fail again, so the one button saves without the test.
  const checkFailed = !tested && (check.address.state === "warn" || check.key.state === "bad");
  const closeBlocked =
    finishing ||
    busy ||
    mediaCreating ||
    createRow.isPending ||
    updateRow.isPending ||
    pickSaving ||
    deleteRow.isPending ||
    deleteAccount.isPending;
  const shownRow = target ? allRows.find((row) => row.id === target.connectionId) : undefined;
  const starAnchor = target ? starAnchorOf(allRows.filter((row) => row.accountId === target.accountId)) : undefined;
  // Unstarring the original Model may remove it after another Model was added.
  const pickerBase = shownRow ?? starAnchor;
  const pickerRow = pickerBase && { ...pickerBase, pinnedModels: (starAnchor ?? pickerBase).pinnedModels };
  const modelList = useConnectionModels(
    pickerBase?.id ?? target?.connectionId,
    !isMedia && (!!tested?.success || step === 3),
  );
  const modelCount = modelList.data?.models?.length;
  const addedIds = picks.map((pick) => pick.modelId);
  // "Use in this chat" needs an open chat; the new-chat gate makes its chat with the pick instead.
  const chatTarget = !onStartChat && !modelsFor ? activeChatId : null;

  // On a step change the focus moves to the step heading; on a desktop step 2 to the key field
  // instead (a phone keyboard would cover the screen).
  const firstStep = useRef(true);
  useEffect(() => {
    if (firstStep.current) {
      firstStep.current = false;
      return;
    }
    const fine = matchesMediaQuery(FINE_POINTER_QUERY);
    if (step === 2 && fine && keyRef.current) keyRef.current.focus();
    else if (step !== 3 || !fine) headingRef.current?.focus();
  }, [step, provider, job]);

  const serviceName = (key: ServiceId) => {
    const media = mediaBackendOf(key);
    const hosted = hostedServiceOf(key);
    return media
      ? media.name ||
          t(
            media.job === "voice"
              ? "connections.add.speechServer"
              : media.job === "music"
                ? "connections.add.musicServer"
                : "connections.add.decisionServer",
          )
      : isDevice(key)
        ? t(`connections.add.device.${key}`)
        : hosted
          ? hosted.name
          : key === DECISION_BUILTIN
            ? t("ui.panels.sidecarcard.decisionSidecar")
            : key === "decision" || key === "custom"
              ? t(key === "custom" ? "connections.add.customName" : "connections.decision.label")
              : (PROVIDERS[key as APIProvider]?.name ?? key);
  };
  // A network failure reads as one plain sentence, never a raw "Failed to fetch".
  const friendlyError = (error: unknown) =>
    NETWORK_ERROR.test(errorText(error))
      ? t("connections.add.error.unreachable", {
          host:
            hostOf(withHttpScheme(baseUrl.trim()) || selectedMedia?.defaultBaseUrl || def?.defaultBaseUrl || "") ||
            presetName ||
            serviceName(service ?? provider ?? "custom"),
        })
      : errorText(error);

  // Done applies the footer's choices. With no Main model yet the first model added becomes Main (its box starts
  // on); next to a Main model "Set as Main" acts at once instead.
  const firstPick = picks.find((pick) => pick.kind === "chat");
  const firstPickRow = firstPick && allRows.find((row) => row.id === firstPick.connectionId);
  const alreadyMain = isConnectionFlagTrue((firstPickRow as Record<string, unknown> | undefined)?.isDefault);
  const makeMainOn = makeMain ?? !hasMain;
  // Adding for Main sets Main on Done, so the box would say the same thing twice.
  const offerMain = !hasMain && !alreadyMain && !modelsFor?.chat && job !== "main";
  // The picker that opened Add waits for its job to be set; Undo restores the job's previous model.
  const assignJob = async (connectionId: string, model: string) => {
    if (!jobFor?.assign) return;
    // A failed save (Voice) has shown its error; "now uses" would be wrong. Add still closes: the account is saved (#10474).
    if ((await jobFor.assign(connectionId)) === false) return;
    toast.success(
      t("connections.picker.nowUses", {
        job: job ? t(jobLabelKey(JOB[job])) : t("connections.picker.model"),
        model,
      }),
      {
        duration: 8000,
        action: { label: t("connections.switcher.undo"), onClick: () => jobFor.assign?.(jobFor.previous ?? null) },
      },
    );
  };
  const applyChoices = async (includeMain = true) => {
    const jobPick =
      jobFor?.assign &&
      picks.find(
        (pick) =>
          pick.kind ===
          (kindFilter === "voice"
            ? "voice"
            : kindFilter === "decision"
              ? "decision"
              : kindFilter === "image"
                ? "image"
                : kindFilter === "video"
                  ? "video"
                  : "chat"),
      );
    if (jobPick) await assignJob(jobPick.connectionId, modelName(jobPick.modelId));
    // Added for the Decision job ("Use this key for decisions", a feature with no Decision model): the model that
    // passed its test becomes the Decision model, with Undo, as a pick in "Model for Decision" does.
    const decisionPick = job === "decision" ? picks.find((pick) => pick.kind === "decision") : undefined;
    const previousDecision = decisionOptions.data?.selected ?? null;
    if (decisionPick && !jobFor?.assign && decisionPick.connectionId !== previousDecision) {
      try {
        await selectDecision.mutateAsync(decisionPick.connectionId);
      } catch (error) {
        toast.error(t("connections.switcher.defaultFailed", { error: errorText(error) }));
        return false;
      }
      toast.success(
        t("connections.picker.nowUses", {
          job: t("connections.picker.job.decision"),
          model: modelName(decisionPick.modelId),
        }),
        {
          duration: 8000,
          action: { label: t("connections.switcher.undo"), onClick: () => selectDecision.mutate(previousDecision) },
        },
      );
    }
    if (!firstPick || jobPick) return true;
    if (includeMain && offerMain && makeMainOn) {
      try {
        // A first Main also becomes the Agents default when there is none, when the user chooses to make it Main.
        await updateRow.mutateAsync({
          id: firstPick.connectionId,
          isDefault: true,
          ...(hasAgents ? {} : { defaultForAgents: true }),
        });
      } catch (error) {
        toast.error(t("connections.switcher.defaultFailed", { error: errorText(error) }));
        return false;
      }
    }
    if (useInChat && chatTarget) {
      try {
        await setChatModel.mutateAsync({ chatId: chatTarget, connectionId: firstPick.connectionId });
      } catch (error) {
        toast.error(t("connections.switcher.pickFailed", { error: errorText(error) }));
        return false;
      }
    }
    return true;
  };

  const setAsMain = async () => {
    if (!firstPick) return;
    try {
      await updateRow.mutateAsync({ id: firstPick.connectionId, isDefault: true });
    } catch (error) {
      toast.error(t("connections.switcher.defaultFailed", { error: errorText(error) }));
    }
  };

  // Throw away the empty Model of a Connection that was created but never got a Model picked.
  const discard = async () => {
    if (!target) return;
    try {
      if (picks.length > 0) {
        // A kind looked at but left without a model leaves an empty placeholder behind.
        const picked = new Set(picks.map((pick) => pick.connectionId));
        for (const id of target.ownedPlaceholderIds ?? []) {
          const row = allRows.find((candidate) => candidate.id === id);
          if (picked.has(id)) {
            // A model tapped after a passed test gives way to the one that passed.
            const passed = passedJob.current[id];
            const restored = passed && row && passedJobUpdate(row, passed);
            if (restored) await updateRow.mutateAsync({ id, ...restored });
            continue;
          }
          // A decision or voice Model stays only after its test passed (runJobTest records the pick).
          if (row?.model?.trim() && row.provider !== "decision" && row.provider !== "audio") continue;
          await deleteRow.mutateAsync(id);
        }
      } else if (target.fresh && !mediaSaved) {
        for (const row of allRows.filter((row) => row.accountId === target.accountId)) {
          await deleteRow.mutateAsync(row.id);
        }
        await deleteAccount.mutateAsync(target.accountId);
      } else {
        for (const id of target.ownedPlaceholderIds ?? []) await deleteRow.mutateAsync(id);
      }
    } catch {
      /* the Connection stays; the user can delete it in the panel */
    }
  };

  // After adding, the window closes and the panel scrolls to the new card.
  const close = async (saveChoices = false) => {
    setFinishing(true);
    try {
      if (saveChoices && !(await applyChoices())) return;
      await discard();
    } finally {
      setFinishing(false);
    }
    onClose();
    if (target && (picks.length > 0 || mediaSaved)) flashConnectionCard(target.accountId);
  };

  // "Found in … use it for": closing goes through the step, which fills an empty Main first.
  const useForSkip = useRef<(() => Promise<void>) | null>(null);
  const requestClose = () => {
    if (closeBlocked) return;
    if (step === 3 && useForSkip.current) return void useForSkip.current();
    void close();
  };

  // New layout: picking a service and giving its key happen in a menu under "New connection"; models stay a window.
  const dropdown = ovDesktop && !!anchor && !modelsFor && (step === 1 || step === 2) && anchorBox !== null;
  // Opened from anywhere else (Home's "Connect a model", a job picker's Add): the same short menu, centred. The
  // old tile grid of every provider stays for the classic layout only, so there is one picker in the new one.
  const centred = ovDesktop && !anchor && !modelsFor && (step === 1 || step === 2);
  // On phones the same short list and key step open as a bottom sheet.
  const sheet = ovMobile && !modelsFor && (step === 1 || step === 2);
  const compact = dropdown || centred || sheet;
  useLayoutEffect(() => {
    if (!ovDesktop || !anchor || !open) return;
    const measure = () => {
      const el = document.querySelector(`[data-ov-anchor="${anchor}"]`);
      if (!el) return setAnchorBox(null);
      const rect = el.getBoundingClientRect();
      // The menu hangs from the button's right edge, like the Library's other menus. When the button sits
      // near the left (the narrow Accounts list beside an open page), that would push the menu off the
      // screen, so it then starts at the button's left edge instead. Either way it stays inside the window.
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const width = Math.min(23 * rem, window.innerWidth - rem);
      const margin = 8;
      const fromRight = rect.right - width;
      const left = fromRight >= margin ? fromRight : rect.left;
      setAnchorBox({
        top: rect.bottom + 6,
        left: Math.round(Math.max(margin, Math.min(left, window.innerWidth - width - margin))),
      });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [ovDesktop, anchor, open]);
  const dropRef = useRef(requestClose);
  dropRef.current = requestClose;
  useEffect(() => {
    // A menu closes on a click outside it while nothing has been typed yet (the Proxy tab's empty form too).
    const untouched = step === 1 || (step === 2 && viaProxyTab && !baseUrl.trim() && !apiKey.trim());
    if (!dropdown || !untouched) return;
    const onDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (target?.closest(".ov-add-drop") || target?.closest(`[data-ov-anchor="${anchor}"]`)) return;
      dropRef.current();
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [dropdown, step, anchor, viaProxyTab, baseUrl, apiKey]);

  const resetFields = () => {
    setTarget(null);
    setTested(null);
    setName("");
    setApiKey("");
    setShowKey(false);
    setBaseUrl("");
    setMaxRpm("");
    setMaxJobs("");
    setPresetName(null);
    setSetupKind(null);
    setMediaRowId(null);
    setMediaSaved(false);
    setMediaCreating(false);
    setJobTest(null);
    setAddAnother(false);
    setTwinName(null);
  };

  // Step 3 opens on the kind of the model chosen in the search, else the kind chosen in the list, else the first.
  const startKind = (kinds: AddableKind[]) => {
    const preferred = want?.kind ?? kindFilter;
    return preferred && kinds.includes(preferred as AddableKind) ? (preferred as AddableKind) : (kinds[0] ?? null);
  };

  // The old Decision and Audio services have no model list to pick from: their editor opens over the panel
  // instead. A chat service's decision or voice Model goes through the job steps.
  const editInstead = (accountId: string, connectionId: string) => {
    onClose();
    flashConnectionCard(accountId);
    useUIStore.getState().openConnectionDetail(connectionId);
  };

  const chooseService = async (key: ServiceId, menuType?: string) => {
    await discard();
    resetFields();
    setMenuJob(menuType === "video" || menuType === "voice" || menuType === "decision" ? menuType : null);
    setViaProxyTab(false);
    const media = mediaBackendOf(key);
    const hosted = hostedServiceOf(key);
    setService(key);
    setProvider(
      isDevice(key) || key === DECISION_BUILTIN
        ? null
        : media
          ? media.job
            ? JOB_PROVIDER[media.job]
            : media.image
              ? "image_generation"
              : "video_generation"
          : hosted
            ? "custom"
            : (key as APIProvider),
    );
    // A server you run starts with its usual address filled in, like Ollama.
    if (media && isSelfHosted(media)) setBaseUrl(media.defaultBaseUrl ?? "");
    if (hosted) {
      setBaseUrl(hosted.baseUrl);
      setName(hosted.name);
      // AI Horde answers without an account: its anonymous key works until the user pastes their own.
      if (hosted.anonymousKey) setApiKey(hosted.anonymousKey);
    }
    setStep(2);
  };

  const choosePreset = async (preset: LocalPreset) => {
    await chooseService("custom");
    setBaseUrl(preset.url);
    setPresetName(preset.label);
  };

  const backToList = async () => {
    await discard();
    resetFields();
    setViaProxyTab(false);
    setWant(null);
    setMenuJob(null);
    setProvider(null);
    setService(null);
    setStep(1);
  };

  // The selector: Proxy opens the OpenAI-compatible address form; the other tabs go back to the list. The choice is
  // remembered on this device.
  const changeSource = async (next: ConnectionSource) => {
    if (closeBlocked) return;
    storeConnectionSource(next);
    setSource(next);
    if (next === "proxy") {
      await chooseService("custom");
      setViaProxyTab(true);
    } else if (step !== 1) await backToList();
  };
  // A pasted key whose prefix names its service: that service's key step, with the key filled in.
  const chooseByKey = async (key: ServiceId, apiKeyText: string) => {
    setSource("service");
    await chooseService(key);
    setApiKey(apiKeyText);
  };
  const sourceTabs = compact && !modelsFor && (
    <SourceTabs source={source} onChange={(next) => void changeSource(next)} />
  );

  // A retry with another key keeps an automatic name in step with that key (decision 28); a typed name wins.
  const autoName =
    target?.autoName && KEY_TAIL.test(target.autoName)
      ? withKeyTail(target.autoName.replace(KEY_TAIL, ""), apiKey)
      : "";
  const accountFields = () => ({
    ...(name.trim() || autoName || twinName
      ? { name: name.trim() || autoName || twinName! }
      : // A local server's own tile (LM Studio, Ollama...) names the connection, not its address (TB-16).
        presetName
        ? { name: presetName }
        : // The server would name a voice or decision Connection "Audio" / "Decision", and an image or
          // video one before its source is saved (SD Web UI became "OpenAI (DALL-E)"); name it for its service.
          selectedMedia && service
          ? { name: serviceName(service) }
          : {}),
    apiKey: keyless ? "" : apiKey.trim(),
    baseUrl:
      withHttpScheme(baseUrl.trim()) || selectedMedia?.defaultBaseUrl || (keyless ? "" : (def?.defaultBaseUrl ?? "")),
    maxRequestsPerMinute: maxRpm ? Math.min(600, Math.max(1, Math.trunc(Number(maxRpm)))) : null,
    maxParallelJobs: maxJobs ? Math.min(16, Math.max(1, Math.trunc(Number(maxJobs)))) : null,
  });
  /** The window closes on the place the user came from; the toast says what arrived. */
  const finishAdded = async (account: Target) => {
    setFinishing(true);
    // A Music & Sound Effects account has no model list to count.
    const count = selectedMedia?.job === "music" ? null : await countModels(account.connectionId);
    // An account the user picked with "Use it" was already there, so the toast does not say "added".
    if (account.existingName) {
      toast.success(
        count === null
          ? t("connections.add.alreadyConnected", { name: account.existingName })
          : t("connections.add.alreadyConnectedCount", { name: account.existingName, count }),
      );
    } else {
      // The name it was saved with: an OpenAI-compatible address is named after its host (QC panel 7 board).
      const label = name.trim() || twinName || presetName || account.autoName || serviceName(service ?? provider!);
      // Kept after "Continue anyway" while the server is silent: a warning, not a green "added" (QC panel 7, p3-03).
      if (unanswered) {
        toast.warning(t("connections.add.addedNoAnswer", { name: label }));
        flashConnectionCard(account.accountId);
        resetFields();
        onClose();
        return;
      }
      toast.success(
        count === null
          ? t("connections.add.added", { name: label })
          : t("connections.add.addedCount", { name: label, count }),
      );
    }
    flashConnectionCard(account.accountId);
    resetFields();
    onClose();
  };

  /** A saved, tested account goes on to "use for"; it is kept now, so closing never throws it away. */
  const openUseFor = (current: Target) => {
    setTarget({ ...current, fresh: false, ownedPlaceholderIds: [] });
    setStep(3);
  };
  const finishUseFor = (applied: boolean) => {
    if (!target) return;
    if (!applied) return void finishAdded(target);
    flashConnectionCard(target.accountId);
    resetFields();
    onClose();
  };

  /** Creates the Connection with its empty first Model (or updates it on a retry), tests it, and on success goes on. */
  const savingRef = useRef(false);
  const saveAndTest = async (continueAnyway = false) => {
    // A fast double-click lands before the button disables, which saved the account twice.
    if (!provider || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      await saveAndTestOnce(continueAnyway);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };
  const saveAndTestOnce = async (continueAnyway: boolean) => {
    if (!provider) return;
    let current = target;
    // A Music & Sound Effects Model whose service changes leaves its account (the key is the old service's), so a
    // music account's first Model starts on its service.
    const firstRowSource =
      selectedMedia?.job === "music" ? { audioGenerationSource: selectedMedia.source as GenerativeAudioSource } : {};
    const discardFreshAccount = async () => {
      if (!current?.fresh) return;
      let rowDeleted = false;
      let accountDeleted = false;
      if (current.connectionId) {
        try {
          await deleteRow.mutateAsync(current.connectionId);
          rowDeleted = true;
        } catch {
          // Keep the row so the user can retry without creating another account.
        }
      }
      try {
        await deleteAccount.mutateAsync(current.accountId);
        accountDeleted = true;
      } catch {
        // The account remains the retry target. Recreate its row below if needed.
      }
      if (accountDeleted) {
        setTarget(null);
        return;
      }
      if (rowDeleted) {
        // Keep the missing row recoverable on the next save. Account deletion is refused
        // while rows exist, so the retained account ID cannot become a duplicate account.
        current = { ...current, connectionId: "", placeholderId: undefined, ownedPlaceholderIds: [] };
      }
      setTarget(current);
      toast.error(t("connections.add.error.other"));
    };
    try {
      if (current) {
        await updateAccount.mutateAsync({ id: current.accountId, ...accountFields() });
        // Cleanup can delete the placeholder before its account deletion fails. Reuse an
        // existing row if one remains; otherwise create one under the retained account.
        const refreshed = await connectionsQuery.refetch({ throwOnError: true });
        const existingRow = ((refreshed.data ?? []) as ConnectionRowLite[]).find(
          (row) => row.accountId === current!.accountId,
        );
        if (!existingRow) {
          const recreated = (await createRow.mutateAsync({
            name: current.autoName || name.trim() || serviceName(service ?? provider ?? "custom"),
            provider,
            apiKey: "",
            baseUrl: current.accountBaseUrl || withHttpScheme(baseUrl.trim()),
            accountId: current.accountId,
            ...firstRowSource,
          })) as { id?: string };
          if (!recreated.id) throw new Error("Could not restore the account model");
          current = {
            ...current,
            connectionId: recreated.id,
            placeholderId: recreated.id,
            ownedPlaceholderIds: [recreated.id],
          };
          setTarget(current);
        } else if (existingRow.id !== current.connectionId) {
          current = {
            ...current,
            connectionId: existingRow.id,
            placeholderId: existingRow.id,
            ownedPlaceholderIds: [existingRow.id],
          };
          setTarget(current);
        }
        if (!current.connectionId) throw new Error(t("connections.add.error.other"));
      } else {
        const created = await createAccount.mutateAsync({
          provider,
          ...accountFields(),
          ...firstRowSource,
          // The Claude plan test sends one real request, so it needs a model; the first pick replaces it.
          ...(provider === "claude_subscription" ? { model: MODEL_LISTS.claude_subscription[0]?.id } : {}),
        });
        current = {
          accountId: created.account.id,
          connectionId: created.connectionId,
          fresh: true,
          placeholderId: created.connectionId,
          ownedPlaceholderIds: [created.connectionId],
          accountBaseUrl: created.account.baseUrl,
          ...(name.trim() ? {} : { autoName: created.account.name }),
        };
        setTarget(current);
      }
      if (isMedia && selectedMedia) {
        // The service is the account's first row, so it is set up here.
        const { job, source } = selectedMedia;
        const preset = AUDIO_SOURCE_OPTIONS.find((option) => option.id === source);
        await updateRow.mutateAsync({
          id: current.placeholderId!,
          name: selectedMedia.name || current.autoName || serviceName(selectedMedia.id),
          baseUrl: current.accountBaseUrl || selectedMedia.defaultBaseUrl,
          ...(job === "decision"
            ? { provider: JOB_PROVIDER.decision, decisionSource: source as DecisionSource }
            : job === "music"
              ? musicRowFields(source as GenerativeAudioSource, allRows)
              : job === "voice"
                ? {
                    provider: JOB_PROVIDER.voice,
                    audioSource: source,
                    ...(preset
                      ? {
                          model: preset.defaultModel,
                          ...(preset.defaultVoice ? { audioVoice: preset.defaultVoice } : {}),
                        }
                      : {}),
                  }
                : selectedMedia.image
                  ? { provider: "image_generation", imageGenerationSource: source, imageService: source }
                  : { provider: "video_generation", videoGenerationSource: source, videoService: source }),
        });
        // ElevenLabs needs only its key. SunoAPI's music callback URL and a server's endpoint paths are set in its editor.
        if (job === "music")
          return source === "elevenlabs" ? finishAdded(current) : editInstead(current.accountId, current.connectionId);
        if (!forJob?.assign && !newChatMode) return openUseFor(current);
        await assignJob(current.connectionId, selectedMedia.name);
        await finishAdded(current);
        return;
      }
      const result = continueAnyway ? { success: true } : await testConnection.mutateAsync(current.connectionId);
      setTested(result);
      if (!result.success) {
        await discardFreshAccount();
        return;
      }
      // "Test and continue" is one press: a passing test opens the models.
      const available: AddableKind[] = service
        ? kindsOf(service).filter((kind): kind is AddableKind => kind !== "local")
        : ["chat"];
      // A job picker waits for a real model, so it picks one in step 3 like a new chat.
      if (newChatMode || forJob?.assign) {
        setSetupKind(startKind(available));
        setStep(3);
        return;
      }
      if (!forJob?.assign && !modelsFor) return openUseFor(current);
      await finishAdded(current);
    } catch (error) {
      await discardFreshAccount();
      setTested({ success: false, message: errorText(error) });
    }
  };

  const showModelsOf = async (accountId: string, connectionId?: string, kind?: AddableKind) => {
    // A key shared by chat and image Models (decision 20): the models list belongs to a chat Model.
    const linked = allRows.filter((candidate) => candidate.accountId === accountId);
    let row: ConnectionRowLite | undefined =
      linked.find((candidate) => candidate.id === connectionId) ?? starAnchorOf(linked) ?? linked[0];
    // From a card (no service picked yet), asking for chat uses the account's vendor: its own provider,
    // or the source of a Model it already has (an image key from OpenAI also reads OpenAI's chat list).
    const askedChat = !service && ((kind ?? modelsFor?.kind) === "chat" || !!modelsFor?.chat);
    const owner = accounts?.find((candidate) => candidate.id === accountId);
    const vendor = askedChat
      ? [owner?.provider, ...linked.flatMap((r) => [r.imageGenerationSource, r.videoGenerationSource])].find(
          (candidate): candidate is string => !!candidate && isChatProvider(candidate),
        )
      : undefined;
    const chatProvider =
      service && !selectedMedia && !isDevice(service) && isChatProvider(service)
        ? (service as APIProvider)
        : ((vendor as APIProvider | undefined) ?? null);
    // A vendor key may have been set up for images first. Its chat catalog needs its own chat row.
    if (chatProvider && row && !isChatProvider(row.provider ?? "")) row = undefined;
    let placeholderId: string | undefined;
    if (!row) {
      const account = accounts?.find((candidate) => candidate.id === accountId);
      if (!account) return;
      const media = selectedMedia;
      let chatBaseUrl = account.baseUrl;
      if (chatProvider) {
        const vendorBaseUrl = PROVIDERS[chatProvider]?.defaultBaseUrl;
        try {
          if (vendorBaseUrl && new URL(account.baseUrl).origin === new URL(vendorBaseUrl).origin)
            chatBaseUrl = vendorBaseUrl;
        } catch {
          // Keep a custom endpoint intact; the service's test can explain an invalid address.
        }
      }
      const mediaBaseUrl = chatProvider
        ? chatBaseUrl
        : media && isSelfHosted(media)
          ? account.baseUrl || media.defaultBaseUrl
          : media?.defaultBaseUrl;
      const rowProvider: APIProvider = media
        ? media.image
          ? "image_generation"
          : "video_generation"
        : (chatProvider ?? (account.provider as APIProvider));
      setMediaCreating(true);
      try {
        const created = (await createRow.mutateAsync({
          name: media?.name ?? account.name,
          provider: rowProvider,
          apiKey: "",
          baseUrl: mediaBaseUrl ?? account.baseUrl,
          accountId,
          ...(media?.image
            ? { imageGenerationSource: media.source, imageService: media.source }
            : media?.video
              ? { videoGenerationSource: media.source, videoService: media.source }
              : {}),
        })) as { id?: string };
        if (!created.id) return;
        placeholderId = created.id;
        row = {
          id: created.id,
          name: media?.name ?? account.name,
          provider: rowProvider,
          baseUrl: mediaBaseUrl ?? account.baseUrl,
          accountId,
          ...(media?.image
            ? { imageGenerationSource: media.source, imageService: media.source }
            : media?.video
              ? { videoGenerationSource: media.source, videoService: media.source }
              : {}),
        };
      } catch (error) {
        toast.error(friendlyError(error));
        return;
      } finally {
        setMediaCreating(false);
      }
    }
    resetFields();
    const account = accounts?.find((candidate) => candidate.id === accountId);
    let resolvedService = service;
    if (!service) {
      const source = row.imageGenerationSource || row.imageService || row.videoGenerationSource || row.videoService;
      const jobSource = jobSourceOf(row);
      const inferredService = (
        jobSource ? `${row.provider}:${jobSource}` : source ? `media:${source}` : row.provider
      ) as ServiceId;
      resolvedService = mediaBackendOf(inferredService)
        ? inferredService
        : account && isChatProvider(account.provider)
          ? (account.provider as APIProvider)
          : (row.provider as APIProvider);
      setService(resolvedService);
      setProvider(mediaBackendOf(resolvedService) ? (row.provider as APIProvider) : (resolvedService as APIProvider));
    }
    setTarget({
      accountId,
      connectionId: row.id,
      fresh: false,
      placeholderId,
      ownedPlaceholderIds: placeholderId ? [placeholderId] : [],
      accountBaseUrl: account?.baseUrl,
    });
    // Old voice and decision rows have no models to add: their job's picker opens, not the Model window (#16).
    if (row.provider === "audio" || row.provider === "decision") {
      onClose();
      useUIStore.getState().openModal("job-picker", { job: row.provider === "audio" ? "voice" : "decision" });
      return;
    }
    const supportedKinds = resolvedService
      ? kindsOf(resolvedService).filter((kind): kind is AddableKind => kind !== "local")
      : [];
    // Rows with no setup tile (music, for example) have no models step to show.
    if (!supportedKinds.length && !modelsFor?.kind) return editInstead(accountId, row.id);
    setSetupKind(kind ?? modelsFor?.kind ?? (modelsFor?.chat ? "chat" : startKind(supportedKinds)));
    setStep(3);
  };

  // Creating an empty account's first placeholder invalidates rows before the account refresh can finish.
  // Keep that refresh from starting another setup while the first one still owns its pending row.
  const openingModels = useRef(false);
  useEffect(() => {
    if (!modelsFor || target || !rows || !accounts || openingModels.current) return;
    openingModels.current = true;
    void showModelsOf(modelsFor.accountId, modelsFor.connectionId).finally(() => {
      openingModels.current = false;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- initialize once data is available; target ends setup
  }, [modelsFor, rows, accounts]);

  const mediaSetupStarted = useRef("");

  const startChatting = async () => {
    if (!onStartChat || !firstPick) return;
    setFinishing(true);
    try {
      if (!(await applyChoices())) return;
      await onStartChat(makeMainOn ? undefined : firstPick.connectionId);
    } catch {
      // useCreateChat already shows the error toast; the window stays open so the user can try again.
    } finally {
      setFinishing(false);
    }
  };

  // ── Step 1: the service list ──
  // Step 2: access for the chosen service
  // Already connected: the user picks one of those connections or makes a new one before any field shows.
  const failure =
    tested && !tested.success && provider ? failureReason(provider, tested.message ?? "", tested.errorCode) : null;
  const requiresAccessKey = !keyless && !isLocal && (!isMedia || !!selectedMedia);
  const canContinueAnyway = !!failure && (!requiresAccessKey || !!apiKey.trim()) && (!isLocal || !!baseUrl.trim());
  const resetTest = () => setTested(null);
  // The same service at the same address is already a connection: offer it before making a silent twin (two
  // "127.0.0.1:7950", each with its own Default). "Add another" still makes a second one, as for a
  // second key.
  const sameAddress = (url: string | undefined) => serverAddressKey(url);
  const existingAccount =
    step === 2 && !target && !addAnother && provider && !isMedia && !selectedMedia
      ? accounts?.find(
          (account) =>
            account.provider === provider &&
            sameAddress(account.baseUrl) === sameAddress(accountFields().baseUrl) &&
            allRows.some((row) => row.accountId === account.id),
        )
      : undefined;
  const connectDisabled =
    busy || (isLocal && !baseUrl.trim()) || (requiresAccessKey && !apiKey.trim()) || !!existingAccount;
  const chooseExisting = (accountId: string) => {
    const linked = allRows.filter((row) => row.accountId === accountId);
    const row = starAnchorOf(linked) ?? linked[0];
    if (!row) return;
    const existingName =
      accounts?.find((account) => account.id === accountId)?.name || serviceName(service ?? provider!);
    openUseFor({ accountId, connectionId: row.id, fresh: false, existingName });
  };
  const addAnotherAccount = (existingName: string) => {
    setAddAnother(true);
    // A key gives the twin its own name (the key's end); a server without one is numbered. The number goes on the
    // service the user picked (LM Studio at llama.cpp's address is "LM Studio (2)", not "llama.cpp (2)"), and it is
    // the name field's placeholder, not its text, so typing a name replaces it (QC panel 2, p4-02).
    if (!name.trim() && !apiKey.trim()) {
      const taken = new Set((accounts ?? []).map((account) => account.name));
      // A plain OpenAI-compatible address keeps its address as its name and the generic icon, even where another
      // account (Ollama) uses that address: "Ollama (2)" with Ollama's icon read as a second Ollama (QC panel 5, p4-02).
      const host = hostOf(accountFields().baseUrl);
      const base = presetName || (service && service !== "custom" ? serviceName(service) : host || existingName);
      if (!taken.has(base)) {
        setTwinName(base);
        return;
      }
      let n = 2;
      while (taken.has(`${base} (${n})`)) n += 1;
      setTwinName(`${base} (${n})`);
    }
  };

  // Step 3: star models
  const accountRows = (accountId: string) => allRows.filter((row) => row.accountId === accountId);
  const chat = modelsFor?.chat;
  const targetRows = target ? accountRows(target.accountId) : [];
  const availableKinds = (() => {
    const fromService = service
      ? kindsOf(service).filter(
          (kind): kind is AddableKind =>
            kind === "chat" ||
            kind === "image" ||
            kind === "video" ||
            (kind === "decision" && !!NATIVE_DECISION_SOURCE[service]),
        )
      : [];
    if (fromService.length > 0) return fromService;
    const inferred: AddableKind[] = [];
    if (targetRows.some((row) => isChatProvider(row.provider ?? ""))) inferred.push("chat");
    if (targetRows.some((row) => row.provider === "image_generation")) inferred.push("image");
    if (targetRows.some((row) => row.provider === "video_generation")) inferred.push("video");
    return inferred;
  })();
  const inPlace =
    !!target &&
    !!shownRow &&
    isChatProvider(shownRow.provider ?? "") &&
    !shownRow.model?.trim() &&
    picks.length === 0 &&
    (target.fresh || !!target.ownedPlaceholderIds?.includes(shownRow.id));
  const recommended = provider && !NO_RECOMMENDED.has(provider) ? (MODEL_LISTS[provider] ?? []).slice(0, 3) : [];
  const targetName =
    (setupKind === "decision" ? serviceName(service ?? provider ?? "custom") : undefined) ||
    (target && accounts?.find((account) => account.id === target.accountId)?.name) ||
    serviceName(service ?? provider ?? "custom");
  const modelName = (modelId: string) =>
    // "" is the Default model (the server's loaded model).
    (!modelId ? t("connections.loadedModel.name") : undefined) ||
    modelList.data?.models?.find((model) => model.id === modelId)?.name ||
    (provider && MODEL_LISTS[provider]?.find((model) => model.id === modelId)?.name) ||
    modelId;
  const mediaRow = mediaRowId ? allRows.find((row) => row.id === mediaRowId) : undefined;
  const isJobKind = setupKind === "decision" || setupKind === "voice";
  // A new account ends on "Found in <account> — use it for:" unless a job picker waits for it.
  const useForStep = step === 3 && !newChatMode && !forJob?.assign && !modelsFor;
  // A chat service lists its own models for the job; the old Decision and Audio services keep theirs.
  const jobPicker = isJobKind && !!pickerRow && !!mediaRow && isChatProvider(pickerRow.provider ?? "");
  const finishModels = () => void close(true);

  // "Connected" only after the server answered: after "Continue anyway" the account is saved but nothing replied yet
  // (QC panel 2, p4-04). The same model list UseForStep reads; a Retry there that works turns the heading back.
  const useForCatalog = useConnectionModels(useForStep && target ? target.connectionId : null);
  const unanswered = useForStep && (useForCatalog.isError || (!!tested && !tested.success && !useForCatalog.isSuccess));
  const heading =
    step === 3
      ? t(
          useForStep
            ? unanswered
              ? "connections.add.heading.savedNoAnswer"
              : "connections.add.heading.connected"
            : "connections.add.heading.addModels",
          { name: targetName },
        )
      : step === 1
        ? t("connections.add.heading.forProvider")
        : (presetName ?? serviceName(service ?? provider!));
  // The account form names the account in the header; the lists have no name.
  const nameInHeader = step === 2 && !!provider && (!isMedia || !!selectedMedia);
  const goBack =
    step === 2
      ? viaProxyTab
        ? null
        : backToList
      : step === 3 && !useForStep && !modelsFor && picks.length === 0
        ? target?.fresh
          ? () => setStep(2)
          : backToList
        : null;

  let footerLeft: ReactNode = null;
  let footerRight: ReactNode = null;
  if (step === 2) {
    footerRight = (
      <div className="flex items-center gap-3">
        {canContinueAnyway && (
          <button type="button" onClick={() => void saveAndTest(true)} disabled={busy} className={SECONDARY_CLASS}>
            {t("connections.add.continueAnyway")}
          </button>
        )}
        <button
          type="button"
          data-add-connection-connect
          onClick={() => void saveAndTest(checkFailed)}
          disabled={connectDisabled}
          className={checkFailed ? SECONDARY_CLASS : PRIMARY_CLASS}
        >
          {busy && <Spinner size="sm" aria-hidden="true" />}
          {t(
            checkFailed
              ? "connections.add.continueAnyway"
              : failure
                ? "connections.add.tryAgain"
                : "connections.add.connect",
          )}
        </button>
      </div>
    );
  } else if (step === 3 && setupKind) {
    footerLeft = picks.length > 0 && (
      <p role="status" className="flex items-center gap-1 text-xs text-[var(--muted-foreground)]">
        <Check size="0.75rem" className="text-[var(--primary)]" aria-hidden />
        {t("connections.add.picked", { count: picks.length })}
      </p>
    );
    footerRight =
      isJobKind && !jobTest?.ok ? (
        <button
          type="button"
          data-add-connection-job-test-run
          onClick={() => void runJobTestAction.current()}
          // A pick still being saved is not on the row the test reads.
          disabled={jobTesting || pickSaving || !mediaRow || (jobPicker && !mediaRow.model?.trim())}
          className={PRIMARY_CLASS}
        >
          {jobTesting && <Spinner size="sm" aria-hidden="true" />}
          {t(setupKind === "decision" ? "connections.add.testDecision" : "connections.add.testVoice")}
        </button>
      ) : onStartChat && firstPick ? (
        <button
          type="button"
          onClick={() => void startChatting()}
          disabled={finishing}
          className={PRIMARY_CLASS}
          data-add-connection-start
        >
          {finishing && <Spinner size="sm" aria-hidden="true" />}
          {t("connections.add.startChatting")}
        </button>
      ) : (
        <button
          type="button"
          data-add-connection-done
          // Done applies the choices above the footer and closes; the panel then shows the new card.
          onClick={finishModels}
          // A new Connection needs one model; without it the window throws the Connection away.
          disabled={finishing || pickSaving || (target?.fresh && picks.length === 0)}
          className={PRIMARY_CLASS}
        >
          {finishing && <Spinner size="sm" aria-hidden="true" />}
          {t("connections.add.done")}
        </button>
      );
  }

  const firstName = firstPick ? modelName(firstPick.modelId) : "";
  const checkClass = "h-[1.125rem] w-[1.125rem] shrink-0 accent-[var(--primary)]";
  const optionClass =
    "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 text-sm hover:bg-[var(--marinara-chat-chrome-highlight-bg-hover)]";
  // On sm+ the top sits where the tall panel's centred top is, so the short cards screen grows downward
  // and the search field stays under the caret when typing switches to the tall results.
  const panelClass =
    dropdown || centred
      ? cn("mari-connection-scope ov-add-drop", step === 1 && "ov-add-drop--list", centred && "ov-add-drop--centre")
      : sheet
        ? cn("mari-connection-scope ov-add-sheet", step === 1 && "ov-add-sheet--list")
        : cn(
            "mari-connection-scope sm:mt-[max(0px,calc((100dvh_-_min(90dvh,44rem))_/_2_-_1rem))] sm:self-start",
            // The key step fits its content; the lists keep the tall frame.
            step === 2 || useForStep ? "sm:h-auto" : "sm:h-[min(90dvh,44rem)]",
          );
  const dropStyle: CSSProperties | undefined =
    dropdown && anchorBox
      ? ({ "--ov-drop-top": `${anchorBox.top}px`, "--ov-drop-left": `${anchorBox.left}px` } as CSSProperties)
      : undefined;

  return (
    <Modal
      open={open}
      onClose={requestClose}
      // Picking models has no back step: its heading is the window title, not a second line under it.
      title={step === 3 && !goBack ? heading : t(modelsFor ? "connections.accounts.addModel" : "connections.add.title")}
      width={compact ? "" : step === 2 || useForStep ? "max-w-xl" : "max-w-3xl lg:max-w-4xl"}
      mobileFullscreen={!sheet}
      opaque
      modeless={dropdown}
      panelStyle={dropStyle}
      closeDisabled={closeBlocked}
      panelClassName={panelClass}
      contentClassName="flex flex-col overflow-hidden! p-0!"
      titleSlot={
        step !== 1 && (step === 2 || goBack) ? (
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {goBack && (
              <button
                type="button"
                onClick={() => {
                  if (!closeBlocked) void goBack();
                }}
                disabled={closeBlocked}
                aria-label={t("connections.add.back")}
                title={t("connections.add.back")}
                className="mari-editor-action shrink-0"
              >
                <ArrowLeft size="1.125rem" aria-hidden />
              </button>
            )}
            {step === 2 && service && (
              <ServiceTile service={service} baseUrl={baseUrl} name={presetName ?? undefined} />
            )}
            <h3
              ref={headingRef}
              tabIndex={-1}
              className={cn("min-w-0 flex-1 text-sm font-semibold outline-none", nameInHeader && "sr-only")}
            >
              {heading}
            </h3>
            {nameInHeader && (
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={twinName ?? heading}
                aria-label={t("connections.add.name")}
                data-placeholder-strong=""
                // The suggested name reads as the window's title, not as greyed-out text (QC panel 3, p9-09); the dashed
                // frame says it can be changed.
                className="h-9 min-w-0 flex-1 rounded-lg border border-dashed border-[var(--border)] bg-transparent px-2 text-sm font-semibold outline-none placeholder:text-[var(--foreground)] focus:border-solid focus:border-[var(--primary)] focus:placeholder:text-[var(--muted-foreground)]"
              />
            )}
          </div>
        ) : undefined
      }
    >
      <div data-add-connection-step={step} className="flex min-h-0 flex-1 flex-col">
        <div key={String(step)} className="animate-fade-in-up flex min-h-0 flex-1 flex-col">
          {step === 1 && (
            <ServiceListStep
              query={query}
              setQuery={setQuery}
              chooseService={chooseService}
              choosePreset={choosePreset}
              serviceName={serviceName}
              compact={compact}
              kind={kindFilter}
              firstRun={!!rows && chatRows.length === 0 && !builtInMain}
              source={compact ? source : undefined}
              sourceTabs={sourceTabs}
              onKey={compact ? (key, text) => void chooseByKey(key, text) : undefined}
            />
          )}
          {step === 2 && viaProxyTab && sourceTabs && (
            <div className="ov-add-list__top" data-add-connection-proxy>
              {sourceTabs}
              <p className="ov-add-list__note">{t("connections.add.source.proxyNote")}</p>
            </div>
          )}
          {step === 2 && existingAccount && (
            <div
              data-add-connection-existing
              role="status"
              className="flex shrink-0 flex-col gap-2 border-b border-[var(--marinara-chat-chrome-panel-divider)] px-3 py-2.5 text-sm"
            >
              <span className="min-w-0 [overflow-wrap:anywhere]">
                {t("connections.add.existing", { name: existingAccount.name })}
              </span>
              <span className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  className={compact ? "ov-btn" : SECONDARY_CLASS}
                  data-add-connection-add-another
                  onClick={() => addAnotherAccount(existingAccount.name)}
                >
                  {t("connections.add.addAnother")}
                </button>
                <button
                  type="button"
                  className={compact ? "ov-btn ov-btn--primary" : PRIMARY_CLASS}
                  data-add-connection-use-existing
                  onClick={() => chooseExisting(existingAccount.id)}
                >
                  {t("connections.add.useExisting")}
                </button>
              </span>
            </div>
          )}
          {step === 2 && (
            <AccessStep
              presetName={presetName}
              provider={provider}
              service={service}
              selectedMedia={selectedMedia}
              def={def}
              closeBlocked={closeBlocked}
              keyless={keyless}
              isLocal={isLocal}
              isMedia={isMedia}
              requiresAccessKey={requiresAccessKey}
              apiKey={apiKey}
              setApiKey={setApiKey}
              showKey={showKey}
              setShowKey={setShowKey}
              baseUrl={baseUrl}
              setBaseUrl={setBaseUrl}
              resetTest={resetTest}
              tested={tested}
              testing={testConnection.isPending}
              check={check}
              onRecheck={() => void accessCheck.recheck()}
              maxRpm={maxRpm}
              setMaxRpm={setMaxRpm}
              maxJobs={maxJobs}
              setMaxJobs={setMaxJobs}
              serviceName={serviceName}
              modelCount={modelCount}
              keyRef={keyRef}
              addressExample={viaProxyTab ? PROXY_EXAMPLE : undefined}
            />
          )}

          {useForStep && target && service ? (
            <UseForStep
              target={target}
              service={service}
              accounts={accounts}
              accountName={targetName}
              job={job ?? menuJob}
              serviceName={serviceName}
              onFinish={finishUseFor}
              skipRef={useForSkip}
              unanswered={unanswered}
            />
          ) : (
            <ModelsStep
              step={step}
              service={service}
              provider={provider}
              selectedMedia={selectedMedia}
              modelsFor={modelsFor}
              target={target}
              accounts={accounts}
              accountRows={accountRows}
              setTarget={setTarget}
              setPicks={setPicks}
              setJobTest={setJobTest}
              jobTesting={jobTesting}
              setJobTesting={setJobTesting}
              passedJob={passedJob}
              setMediaCreating={setMediaCreating}
              mediaSetupStarted={mediaSetupStarted}
              onMediaError={(error) => toast.error(friendlyError(error))}
              onUnsupportedJob={(accountId) => flashConnectionCard(accountId)}
              runJobTestAction={runJobTestAction}
              availableKinds={availableKinds}
              chat={chat}
              isJobKind={isJobKind}
              setupKind={setupKind}
              closeBlocked={closeBlocked}
              setMediaRowId={setMediaRowId}
              setSetupKind={setSetupKind}
              mediaRow={mediaRow}
              targetName={targetName}
              want={want}
              addedIds={addedIds}
              jobPicker={jobPicker}
              pickerRow={pickerRow}
              jobTest={jobTest}
              inPlace={inPlace}
              onClose={onClose}
              recommended={recommended}
            />
          )}
        </div>

        {step === 3 && firstPick && !chat && (
          <div
            data-add-connection-choices
            role="group"
            aria-label={t("connections.add.readyChoices")}
            className="flex shrink-0 flex-wrap items-center gap-x-4 border-t border-[var(--marinara-chat-chrome-panel-divider)] px-3"
          >
            {chatTarget && (
              <label className={optionClass}>
                <Checkbox
                  checked={useInChat}
                  onChange={(event) => setUseInChat(event.target.checked)}
                  className={checkClass}
                  data-add-connection-use-in-chat
                />
                <span className="min-w-0">{t("connections.add.useInChat", { model: firstName })}</span>
              </label>
            )}
            {alreadyMain ? (
              <p className="flex min-h-11 items-center px-2 text-xs text-[var(--muted-foreground)]">
                {t("connections.add.isMain", { model: firstName })}
              </p>
            ) : offerMain ? (
              <label className={optionClass}>
                <Checkbox
                  checked={makeMainOn}
                  onChange={(event) => setMakeMain(event.target.checked)}
                  className={checkClass}
                  data-add-connection-make-main
                />
                <span className="min-w-0">{t("connections.add.makeMain", { model: firstName })}</span>
              </label>
            ) : (
              <button
                type="button"
                data-add-connection-set-main
                onClick={() => void setAsMain()}
                disabled={updateRow.isPending}
                className="mari-chrome-control mari-chrome-control--small text-xs"
              >
                {t("connections.add.setAsMain", { model: firstName })}
              </button>
            )}
          </div>
        )}

        {!useForStep && !(compact && step === 1) && (
          <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[var(--marinara-chat-chrome-panel-divider)] px-3 py-3">
            <div className="flex min-w-0 items-center gap-2">{footerLeft}</div>
            {footerRight}
          </div>
        )}
      </div>
    </Modal>
  );
}

export type { ServiceId } from "./shared";
