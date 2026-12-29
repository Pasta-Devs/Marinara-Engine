import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, ChevronRight, Trash2, Wifi } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { toastError } from "../../lib/error-text";
import {
  isChatProvider,
  isLocalServerAddress,
  LOCAL_SERVER_DEFAULT_PARALLEL,
  type ConnectionAccountState,
  type UpdateConnectionAccountInput,
} from "@marinara-engine/shared";
import { useAccessCheck, useCachedCatalogFacts, useConnections, useTestConnection } from "../../hooks/use-connections";
import {
  accessCheckFields,
  CheckIcon,
  CheckLine,
  checkBorderClass,
  ImageServiceEndLine,
  type FieldCheck,
} from "./AccessCheck";
import {
  useConnectionAccounts,
  useDeleteConnectionAccount,
  useUpdateConnectionAccount,
} from "../../hooks/use-connection-accounts";
import { ApiError } from "../../lib/api-client";
import { openAddModels } from "../../lib/add-connection";
import { showChoiceDialog, showConfirmDialog } from "../../lib/app-dialogs";
import { groupModelsByAccount, sortByModelId } from "../../lib/connection-groups";
import { getConnectionIdentity, modelKindOf, serviceName } from "../../lib/connection-identity";
import { cn } from "../../lib/utils";
import { sourceOfAccount } from "../../lib/connection-sources";
import { serverAddressKey } from "../../lib/local-servers";
import { HOSTED_SERVICES, isLinkApiUrl } from "../modals/create-connection/shared";
import { useUIStore } from "../../stores/ui.store";
import { ToggleSetting } from "../panels/settings/SettingControls";
import { Modal } from "../ui/Modal";
import { SmoothFolderContent } from "../ui/SmoothFolderContent";
import { ConnectionModelList } from "./ConnectionModelList";
import {
  confirmAccountDelete,
  deleteAccountModels,
  loadAccountDeletionRows,
  modelSubtitle,
  type ConnectionRowData,
} from "./ConnectionRow";
import { ModelRow, ModelTile, menuAt, modelRoleLabels, type MenuAt } from "./ModelRow";
import { PICTURE_MENU_SELECTOR, PictureMenu } from "./PictureMenu";
import { StateWord, type EngineTone } from "./DeviceDetail";
import { ProviderIcon } from "./ProviderIcon";
import { ProviderPermissionLines } from "./ProviderPermission";
import { ConnectionUsageSection, SECTION_HEADING_CLASS } from "./ConnectionBalance";
import { OvEditorHead } from "../overhaul/EditorChrome";
import { OvToggle } from "../overhaul/LoreEntryParts";
import { useEditorLeaveSave } from "../../hooks/use-editor-leave-save";
import { starAnchorOf } from "../../hooks/use-model-star";
import { useVoiceRowId } from "../../hooks/use-tts";
import { Spinner } from "../ui/Spinner";
import { toastDeleted } from "../../lib/deleted-toast";

type Draft = {
  name: string;
  baseUrl: string;
  enabled: boolean;
  showUsageWidget: boolean;
  maxRequestsPerMinute: string;
  maxParallelJobs: string;
};

const capValue = (value: string) => (value.trim() ? Number(value) : null);
const STATE_TONE: Record<ConnectionAccountState, EngineTone> = { ok: "ok", off: "off", needs_key: "warn" };
const labelClass = "mb-1 block text-xs font-semibold text-[var(--foreground)]";
const fieldClass = "mari-chrome-field h-11 w-full px-3 text-xs max-sm:text-base md:h-9";

function SecretField({
  label,
  saved,
  last4,
  value,
  onChange,
  help,
  autoFocus,
  inputRef,
  check,
  onRecheck,
}: {
  check: FieldCheck;
  onRecheck: () => void;
  label: string;
  saved: boolean;
  last4?: string;
  /** Null while the saved secret is kept. */
  value: string | null;
  onChange: (value: string | null) => void;
  help?: string;
  autoFocus?: boolean;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}) {
  const { t } = useTranslation();
  const masked = saved && value === null;
  // A masked key is text plus a Replace button; a <label> around them would rename the button after the field.
  const Wrapper = masked ? "div" : "label";
  return (
    <div>
      <Wrapper className="block">
        <span className={labelClass}>{label}</span>
        {masked ? (
          <span
            className={cn(
              "mari-chrome-field flex h-11 items-center gap-2 pl-3 pr-1 md:h-9",
              checkBorderClass(check.state),
            )}
          >
            <span className="min-w-0 flex-1 truncate font-mono text-xs text-[var(--muted-foreground)]">
              {last4 ? t("connections.accounts.editor.keyEnding", { last4 }) : "••••••••"}
            </span>
            <CheckIcon state={check.state} inline />
            <button
              type="button"
              onClick={() => onChange("")}
              className="min-h-11 shrink-0 rounded-md px-2 text-xs font-semibold text-[var(--primary)] hover:underline md:min-h-7"
            >
              {t("connections.accounts.editor.replace")}
            </button>
          </span>
        ) : (
          <span className="relative block">
            <input
              ref={inputRef}
              type="password"
              autoComplete="off"
              autoFocus={autoFocus}
              value={value ?? ""}
              onChange={(event) => onChange(event.target.value)}
              placeholder={t("connections.accounts.editor.keyPlaceholder")}
              aria-describedby="account-key-check"
              className={cn(fieldClass, "font-mono pr-10", checkBorderClass(check.state))}
            />
            <CheckIcon state={check.state} />
          </span>
        )}
      </Wrapper>
      {check.state === "idle" ? (
        help && <p className="mt-1 text-[0.6875rem] max-sm:text-[13px] text-[var(--muted-foreground)]">{help}</p>
      ) : (
        <div className="mt-1">
          <CheckLine id="account-key-check" check={check} onRecheck={onRecheck} />
        </div>
      )}
    </div>
  );
}

/** LinkAPI, AI Horde and BeaverNet ride the OpenAI-compatible provider but are online services. */
const accountSource = (account: { provider: string; baseUrl?: string | null }) =>
  sourceOfAccount(
    account.provider,
    account.baseUrl,
    isLinkApiUrl(account.baseUrl ?? "") ||
      Object.values(HOSTED_SERVICES).some(
        (hosted) => serverAddressKey(hosted.baseUrl) === serverAddressKey(account.baseUrl),
      ),
  );

export function ConnectionAccountEditor({
  accountId,
  replaceKey = false,
  onClose,
  embedded = false,
}: {
  accountId: string;
  /** Opened from "Replace key": the key field starts empty and focused. */
  replaceKey?: boolean;
  onClose: () => void;
  /** Render as a page (the Connections viewer) instead of a window. */
  embedded?: boolean;
}) {
  const { t } = useTranslation();
  const voiceRowId = useVoiceRowId();
  const { data: accounts, isLoading } = useConnectionAccounts();
  const { data: rawRows } = useConnections();
  const update = useUpdateConnectionAccount();
  const remove = useDeleteConnectionAccount();
  const test = useTestConnection(accountId);
  const testFailure = useUIStore((state) => state.connectionTestFailures[accountId]);
  const openConnectionDetail = useUIStore((state) => state.openConnectionDetail);
  const account = accounts?.find((entry) => entry.id === accountId) ?? null;
  const models = sortByModelId(
    groupModelsByAccount((rawRows ?? []) as ConnectionRowData[], accounts ?? []).groups.find(
      (group) => group.account.id === accountId,
    )?.rows ?? [],
  );
  const [catalog] = useCachedCatalogFacts([models.map((row) => row.id)]);
  // The usage meter reads the same anchor as the card's, so both share one request.
  const usageAnchor = starAnchorOf(models) ?? models[0] ?? null;
  // The test checks the Connection's key and address through one of its Models; a chat Model asks the catalog.
  const testRow =
    models.find((row) => isChatProvider(row.provider)) ??
    models.find((row) => row.provider !== "video_generation") ??
    models[0] ??
    null;

  const [draft, setDraft] = useState<Draft | null>(null);
  const [apiKey, setApiKey] = useState<string | null>(null);
  const apiKeyInputRef = useRef<HTMLInputElement>(null);
  const [more, setMore] = useState(false);
  // Without a new key typed, the server checks the saved one.
  const accessCheck = useAccessCheck({
    provider: account?.provider ?? null,
    baseUrl: draft?.baseUrl ?? account?.baseUrl ?? "",
    apiKey: apiKey ?? "",
    accountId,
  });
  const check = accessCheckFields(
    accessCheck,
    {
      hasAddress: !!(draft?.baseUrl ?? account?.baseUrl)?.trim(),
      hasKey: apiKey === null ? !!account?.hasApiKey : !!apiKey.trim(),
    },
    t,
  );
  const recheck = () => void accessCheck.recheck();
  // A server you run is reached by its address, so it comes first; a cloud address sits in More options.
  const addressFirst = account?.provider === "custom";
  const addressWarn = !addressFirst && check.address.state === "warn";
  useEffect(() => {
    if (addressWarn) setMore(true);
  }, [addressWarn]);
  const [pictureAt, setPictureAt] = useState<MenuAt | null>(null);
  const closePicture = useCallback(() => setPictureAt(null), []);
  const [blockedBy, setBlockedBy] = useState<Array<{ id: string; name: string; model?: string }>>([]);

  useEffect(() => {
    if (!account || draft) return;
    setDraft({
      name: account.name,
      baseUrl: account.baseUrl,
      enabled: account.enabled,
      showUsageWidget: account.showUsageWidget,
      maxRequestsPerMinute: account.maxRequestsPerMinute?.toString() ?? "",
      maxParallelJobs: account.maxParallelJobs?.toString() ?? "",
    });
    if (!account.hasApiKey || replaceKey) setApiKey("");
  }, [account, draft, replaceKey]);

  useEffect(() => {
    if (!replaceKey || !account) return;
    const input = apiKeyInputRef.current;
    if (!input) return;
    input.scrollIntoView({ block: "center" });
    input.focus({ preventScroll: true });
  }, [account, replaceKey]);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((current) => (current ? { ...current, [key]: value } : current));

  const changes: UpdateConnectionAccountInput = {};
  if (account && draft) {
    if (draft.name.trim() && draft.name.trim() !== account.name) changes.name = draft.name.trim();
    if (draft.baseUrl.trim() !== account.baseUrl) changes.baseUrl = draft.baseUrl.trim();
    if (draft.enabled !== account.enabled) changes.enabled = draft.enabled;
    if (draft.showUsageWidget !== account.showUsageWidget) changes.showUsageWidget = draft.showUsageWidget;
    const rpm = capValue(draft.maxRequestsPerMinute);
    if (rpm !== account.maxRequestsPerMinute) changes.maxRequestsPerMinute = rpm;
    const parallel = capValue(draft.maxParallelJobs);
    if (parallel !== account.maxParallelJobs) changes.maxParallelJobs = parallel;
    if (apiKey) changes.apiKey = apiKey;
  }
  const dirty = Object.keys(changes).length > 0;
  const accessDirty = changes.apiKey !== undefined || changes.baseUrl !== undefined;

  const save = async (close = true): Promise<boolean> => {
    if (!account || !dirty) return true;
    try {
      const saved = await update.mutateAsync({ id: account.id, ...changes });
      toast.success(t("connections.accounts.editor.saved"));
      const others = saved.sameKeyAccounts ?? [];
      if (changes.apiKey && others.length) {
        const confirmed = await showConfirmDialog({
          title: t("connections.accounts.editor.sameKeyTitle"),
          message: t("connections.accounts.editor.sameKeyMessage", {
            count: others.length,
            names: others.map((other) => other.name).join(", "),
          }),
          confirmLabel: t("connections.accounts.editor.sameKeyUpdate", { count: others.length }),
        });
        if (confirmed) {
          await Promise.all(others.map((other) => update.mutateAsync({ id: other.id, apiKey: changes.apiKey })));
          toast.success(t("connections.accounts.editor.sameKeyUpdated", { count: others.length }));
        }
      }
      if (close) {
        // As a page it stays open after saving; the saved values become the new starting point.
        if (embedded) setApiKey(null);
        else onClose();
      }
      return true;
    } catch (error) {
      toastError(error, t("connections.accounts.editor.saveFailed"));
      return false;
    }
  };

  // As a page in the Connections viewer it saves like every other editor: Save, Ctrl+S, and a
  // question before leaving with unsaved changes.
  const openDetailId = useUIStore((s) => s.connectionDetailId);
  useEditorLeaveSave(embedded ? `connectionDetailId:${openDetailId}` : "", dirty, () => save(false), update.isPending);

  const leaveFor = async (action: () => void) => {
    if (dirty) {
      const choice = await showChoiceDialog({
        title: t("connections.accounts.editor.unsavedTitle"),
        message: t("connections.accounts.editor.unsavedMessage"),
        choices: [
          { key: "save", label: t("connections.accounts.editor.saveAndContinue") },
          { key: "discard", label: t("connections.accounts.editor.discardAndContinue"), tone: "destructive" },
        ],
        cancelLabel: t("connections.accounts.editor.keepEditing"),
        layout: "row",
      });
      if (!choice) return;
      if (choice === "save" && !(await save(false))) return;
    }
    onClose();
    action();
  };

  const deleteAccount = async () => {
    if (!account) return;
    try {
      const deletionRows = await loadAccountDeletionRows(account.id);
      if (!(await confirmAccountDelete(account.name, deletionRows, t))) return;
      await deleteAccountModels(deletionRows);
      await remove.mutateAsync(account.id);
      toastDeleted(account.name);
      onClose();
    } catch (error) {
      const blocked =
        error instanceof ApiError && error.status === 409
          ? ((error.payload as { models?: Array<{ id: string; name: string; model?: string }> } | undefined)?.models ??
            [])
          : null;
      if (blocked) setBlockedBy(blocked);
      else toastError(error, t("connections.accounts.editor.deleteFailed"));
    }
  };

  const rolesOf = (row: ConnectionRowData) => modelRoleLabels(row, t, voiceRowId);
  const openModel = (id: string) => void leaveFor(() => openConnectionDetail(id));
  const addModel = () => void leaveFor(() => openAddModels({ accountId }));

  // A server on this computer or the home network, or one marked self-hosted, gets one request at a
  // time in task order unless "Parallel requests" says otherwise (server: syncAccountBudget).
  const selfHosted =
    !!account?.treatAsLocalEndpoint ||
    (account?.provider === "custom" && isLocalServerAddress(draft?.baseUrl ?? account?.baseUrl));
  const capInput = (key: "maxRequestsPerMinute" | "maxParallelJobs", max: number, text: string) => (
    <label className="block min-w-0">
      <span className={labelClass}>{text}</span>
      <input
        type="number"
        inputMode="numeric"
        min={1}
        max={max}
        value={draft?.[key] ?? ""}
        onChange={(event) => set(key, event.target.value)}
        placeholder={
          key === "maxParallelJobs" && selfHosted
            ? String(LOCAL_SERVER_DEFAULT_PARALLEL)
            : t("connections.accounts.editor.noLimit")
        }
        className={fieldClass}
      />
    </label>
  );

  const state: ConnectionAccountState = draft?.enabled ? (account?.state === "needs_key" ? "needs_key" : "ok") : "off";
  const testFailed = (!!testFailure && !accessDirty) || test.isError || (!!test.data && !test.data.success);
  const testText = test.isPending
    ? t("connections.accounts.editor.testing")
    : testFailure && !accessDirty
      ? t("connections.accounts.lastTestFailed", { reason: testFailure })
      : test.data?.success
        ? t("connections.accounts.editor.testOk", { latency: test.data.latencyMs })
        : test.data
          ? test.data.message
          : test.isError
            ? t("connections.accounts.testFailed")
            : !testRow
              ? t("connections.accounts.addModelFirst")
              : accessDirty
                ? t("connections.accounts.editor.testUsesDraft")
                : "";

  const tile = account && (
    <ProviderIcon
      provider={account.provider}
      baseUrl={account.baseUrl}
      service={getConnectionIdentity(account, models).service}
      name={account.name}
      icon={account.icon}
      imagePath={account.imagePath}
      size="add"
    />
  );

  const titleSlot =
    account && draft ? (
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <button
          type="button"
          data-account-picture
          onClick={(event) => setPictureAt(menuAt(event))}
          aria-label={t("connections.picture.change", { name: account.name })}
          title={t("connections.picture.change", { name: account.name })}
          className="relative shrink-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)]"
        >
          {tile}
          <span
            aria-hidden
            className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-[var(--card)] text-[var(--foreground)] shadow ring-1 ring-[var(--border)]"
          >
            <Camera size="0.75rem" />
          </span>
        </button>
        {pictureAt && (
          <PictureMenu
            target={{ kind: "account", id: account.id }}
            name={account.name}
            icon={account.icon}
            imagePath={account.imagePath}
            at={pictureAt}
            onClose={closePicture}
          />
        )}
        <div className="min-w-0 flex-1">
          <input
            value={draft.name}
            onChange={(event) => set("name", event.target.value)}
            aria-label={t("connections.accounts.editor.name")}
            data-account-name
            className="mari-chrome-field h-10 w-full px-3 text-[0.9375rem] font-semibold"
          />
          <p className="mt-1 flex min-w-0 flex-wrap items-center gap-x-1.5 text-[0.6875rem] text-[var(--muted-foreground)]">
            <span className="min-w-0 truncate">
              {serviceName(getConnectionIdentity(account, models).service, account.provider)} ·{" "}
              {t("connections.list.models", { count: models.length })}
            </span>
            {state !== "ok" && <StateWord tone={STATE_TONE[state]} label={t(`connections.accounts.state.${state}`)} />}
          </p>
        </div>
        <div className="shrink-0">
          <ToggleSetting
            label={<span className="sr-only">{t("connections.accounts.editor.enabled")}</span>}
            checked={draft.enabled}
            onChange={(checked) => set("enabled", checked)}
          />
        </div>
      </div>
    ) : undefined;

  // On its page the account's name is the page's h1, so its sections are h2; in the dialog they sit under its h2
  // title (QC panel 6 p7-07: the page skipped from h1 to h3).
  const SectionHeading = embedded ? "h2" : "h3";
  const body = (
    <>
      {!account || !draft ? (
        <p className="text-xs text-[var(--muted-foreground)]">
          {isLoading ? <Spinner size="sm" /> : t("connections.accounts.editor.notFound")}
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          {account.provider === "image_generation" && (
            <ImageServiceEndLine
              source={getConnectionIdentity(account, models).service ?? ""}
              baseUrl={draft.baseUrl}
            />
          )}
          <SectionHeading className={`${SECTION_HEADING_CLASS} max-sm:text-[13px]`}>
            {t("connections.accounts.editor.access")}
          </SectionHeading>
          {addressFirst && (
            <div className="block">
              {/* Named as the add form names them (QC panel 7, p3-04): "Server address" and an optional key. */}
              <label htmlFor="account-address" className={labelClass}>
                {t("connections.add.serverAddress")}
              </label>
              <span className="relative block">
                <input
                  value={draft.baseUrl}
                  onChange={(event) => {
                    set("baseUrl", event.target.value);
                    test.reset();
                  }}
                  placeholder={t("connections.accounts.editor.endpointPlaceholder")}
                  inputMode="url"
                  spellCheck={false}
                  autoCapitalize="off"
                  id="account-address"
                  data-account-address
                  aria-describedby="account-address-check"
                  className={cn(fieldClass, "pr-10", checkBorderClass(check.address.state))}
                />
                <CheckIcon state={check.address.state} />
              </span>
              <span className="mt-1 block">
                <CheckLine id="account-address-check" check={check.address} onRecheck={recheck} />
              </span>
            </div>
          )}
          <SecretField
            label={t(addressFirst ? "connections.add.apiKeyOptional" : "connections.accounts.editor.apiKey")}
            saved={account.hasApiKey}
            last4={account.apiKeyLast4}
            value={apiKey}
            onChange={(value) => {
              setApiKey(value);
              test.reset();
            }}
            help={t("connections.accounts.editor.keySaved")}
            autoFocus={account.state === "needs_key" || replaceKey}
            inputRef={apiKeyInputRef}
            check={check.key}
            onRecheck={recheck}
          />

          {/* The live checks cover the rest; only sign-in and media providers still need a manual test. */}
          {accessCheck.supported === false && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <button
                type="button"
                // Tests the key and address as typed, so a wrong key is caught before it is saved.
                onClick={() =>
                  testRow && test.mutate({ id: testRow.id, apiKey: changes.apiKey, baseUrl: changes.baseUrl })
                }
                disabled={!testRow || test.isPending}
                className="mari-chrome-control px-3"
              >
                {test.isPending ? <Spinner size="sm" /> : <Wifi size="0.75rem" />}
                {t("connections.accounts.editor.test")}
              </button>
              <p
                role="status"
                data-account-test-result
                className={cn(
                  "min-w-0 flex-1 break-words text-[0.6875rem] max-sm:text-[13px]",
                  testFailed
                    ? "text-[var(--marinara-app-accent-static)]"
                    : test.data?.success
                      ? "text-emerald-500"
                      : "text-[var(--muted-foreground)]",
                )}
              >
                {testText}
              </p>
            </div>
          )}

          <ProviderPermissionLines owner={{ accountId }} />

          <section>
            <SectionHeading
              className={cn("mb-2 flex items-baseline gap-1.5", SECTION_HEADING_CLASS, "max-sm:!text-[13px]")}
            >
              {t("connections.accounts.editor.modelsHeading")}
              <span className="font-normal text-[var(--muted-foreground)]">{models.length}</span>
            </SectionHeading>
            <ConnectionModelList
              provider={account.provider}
              rows={models}
              getKey={(row) => row.id}
              empty={
                <p className="px-3 py-3 text-[0.6875rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
                  {t("connections.accounts.noModels")}
                </p>
              }
              rolesOf={rolesOf}
              onAddModels={addModel}
              renderRow={(row, upstream) => (
                <ModelRow
                  data-account-model-id={row.id}
                  onClick={() => openModel(row.id)}
                  aria-label={t("connections.row.edit", { name: row.name })}
                  tile={<ModelTile row={row} account={account} />}
                  title={row.name?.trim() || row.model}
                  tooltip={row.model && row.model !== row.name ? [row.name, row.model].join("\n") : row.name}
                  subtitle={modelSubtitle(row, upstream, !!account?.loadedModel)}
                  kind={modelKindOf(row.provider)}
                  roles={rolesOf(row)}
                  customized={isChatProvider(row.provider) && !!row.ownSettings}
                  facts={catalog?.of(row.model)}
                  showPaid={catalog?.showPaid}
                  trailing={
                    <ChevronRight size="1rem" className="shrink-0 text-[var(--muted-foreground)]" aria-hidden />
                  }
                />
              )}
            />
          </section>

          <ConnectionUsageSection
            account={account}
            models={models}
            usageAnchorId={usageAnchor?.id ?? null}
            showOnCard={draft.showUsageWidget}
            onShowOnCard={(checked) => set("showUsageWidget", checked)}
          />

          <div>
            <button
              type="button"
              onClick={() => setMore((value) => !value)}
              aria-expanded={more}
              aria-controls="connection-account-more"
              className="flex min-h-11 items-center gap-1.5 text-left text-xs text-[var(--muted-foreground)] hover:text-[var(--foreground)] md:min-h-9"
            >
              <ChevronRight
                size="0.75rem"
                className={cn("shrink-0 transition-transform", more && "rotate-90")}
                aria-hidden
              />
              <span>
                <span className="font-medium text-[var(--foreground)]">
                  {t("connections.accounts.editor.moreOptions")}
                </span>
              </span>
            </button>
            <SmoothFolderContent open={more}>
              <section id="connection-account-more" data-account-advanced className="flex flex-col gap-3 pb-1 pt-2">
                {!addressFirst && (
                  <div className="block">
                    <label htmlFor="account-address" className={labelClass}>
                      {t("connections.accounts.editor.address")}
                    </label>
                    <span className="relative block">
                      <input
                        value={draft.baseUrl}
                        onChange={(event) => {
                          set("baseUrl", event.target.value);
                          test.reset();
                        }}
                        placeholder={t("connections.accounts.editor.endpointPlaceholder")}
                        inputMode="url"
                        spellCheck={false}
                        autoCapitalize="off"
                        id="account-address"
                        data-account-address
                        aria-describedby="account-address-check"
                        className={cn(fieldClass, "pr-10", checkBorderClass(check.address.state))}
                      />
                      <CheckIcon state={check.address.state} />
                    </span>
                    <span className="mt-1 block">
                      <CheckLine id="account-address-check" check={check.address} onRecheck={recheck} />
                    </span>
                  </div>
                )}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {capInput("maxRequestsPerMinute", 600, t("connections.accounts.editor.maxRequestsPerMinute"))}
                  {capInput("maxParallelJobs", 16, t("connections.accounts.editor.maxParallelJobs"))}
                </div>
                {selfHosted && (
                  <p className="text-[0.6875rem] text-[var(--muted-foreground)] max-sm:text-[13px]">
                    {t("connections.accounts.editor.selfHostedOrder")}
                  </p>
                )}
              </section>
            </SmoothFolderContent>
          </div>

          <div>
            {blockedBy.length > 0 && (
              <div role="status" className="mt-1 text-[0.6875rem] max-sm:text-[13px]">
                <p className="text-[var(--marinara-app-accent-static)]">
                  {t("connections.accounts.editor.deleteBlocked")}
                </p>
                <ul className="mt-1 space-y-0.5">
                  {blockedBy.map((row) => (
                    <li key={row.id}>
                      <button type="button" onClick={() => openModel(row.id)} className="text-left underline">
                        {row.name}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Pinned to the bottom so Save stays in view on every screen size. As a page, the
              header holds Save and Delete instead. */}
          {embedded ? null : (
            <div className="sticky bottom-0 z-10 -mx-5 -mb-4 flex items-center justify-between gap-2 border-t border-[var(--border)] bg-[var(--sidebar)] px-5 pb-4 pt-3">
              <button
                type="button"
                onClick={() => void deleteAccount()}
                disabled={remove.isPending}
                className="flex min-h-11 items-center gap-2 text-xs font-semibold text-[var(--marinara-app-accent-static)] hover:underline disabled:opacity-50 md:min-h-9"
              >
                <Trash2 size="0.875rem" aria-hidden />
                {t("connections.accounts.editor.delete")}
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    // As a page, Cancel puts the saved values back instead of leaving.
                    if (embedded) {
                      setDraft(null);
                      setApiKey(null);
                      test.reset();
                    } else void leaveFor(() => {});
                  }}
                  disabled={update.isPending || remove.isPending || test.isPending || (embedded && !dirty)}
                  className="mari-chrome-control px-3"
                >
                  {t("connections.accounts.editor.cancel")}
                </button>
                <button
                  type="button"
                  onClick={() => void save()}
                  disabled={!dirty || update.isPending}
                  className="mari-chrome-control mari-chrome-control--primary"
                >
                  {update.isPending && <Spinner size="sm" />}
                  {t("connections.accounts.editor.save")}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );

  if (embedded) {
    // The new layout shows the account as a page in the Connections viewer, beside its models,
    // under the header every editor shares.
    return (
      <div className="ov-acctpage mari-connection-scope">
        {account && draft ? (
          <OvEditorHead
            section="connections"
            sectionLabel="Connections"
            onBack={onClose}
            lead={
              <>
                <button
                  type="button"
                  data-account-picture
                  onClick={(event) => setPictureAt(menuAt(event))}
                  aria-label={t("connections.picture.change", { name: account.name })}
                  title={t("connections.picture.change", { name: account.name })}
                  className="ov-acctpage__pic"
                >
                  {tile}
                  <span aria-hidden>
                    <Camera size="0.6875rem" />
                  </span>
                </button>
                {pictureAt && (
                  <PictureMenu
                    target={{ kind: "account", id: account.id }}
                    name={account.name}
                    icon={account.icon}
                    imagePath={account.imagePath}
                    at={pictureAt}
                    onClose={closePicture}
                  />
                )}
              </>
            }
            title={draft.name}
            onTitleChange={(value) => set("name", value)}
            titlePlaceholder={t("connections.accounts.editor.name")}
            meta={
              <>
                {/* The New connection tab this account belongs to (Online service, Proxy, On this computer). */}
                <span data-account-source>{t(`connections.add.source.${accountSource(account)}`)}</span> ·{" "}
                {serviceName(getConnectionIdentity(account, models).service, account.provider)} ·{" "}
                {t("connections.list.models", { count: models.length })}
                {state !== "ok" && (
                  <>
                    {" "}
                    <StateWord tone={STATE_TONE[state]} label={t(`connections.accounts.state.${state}`)} />
                  </>
                )}
              </>
            }
            actions={
              <OvToggle
                label={t("connections.accounts.editor.enabled")}
                on={draft.enabled}
                onChange={(checked) => set("enabled", checked)}
              />
            }
            save={{ dirty, saving: update.isPending, onSave: () => save(false) }}
            menu={[
              ...(dirty
                ? [
                    {
                      label: t("connections.accounts.editor.cancel"),
                      onSelect: () => {
                        setDraft(null);
                        setApiKey(null);
                        test.reset();
                      },
                    },
                  ]
                : []),
              {
                label: t("connections.accounts.editor.delete"),
                icon: <Trash2 size={13} aria-hidden="true" />,
                danger: true,
                disabled: remove.isPending,
                onSelect: () => void deleteAccount(),
              },
            ]}
          />
        ) : null}
        {body}
      </div>
    );
  }

  return (
    <Modal
      open
      onClose={() => void leaveFor(() => {})}
      // While the picture menu is open, Escape and the backdrop close only the menu.
      closeDisabled={update.isPending || remove.isPending || test.isPending || !!pictureAt}
      focusScopePortalSelector={PICTURE_MENU_SELECTOR}
      title={t("connections.accounts.editor.editTitle")}
      titleSlot={titleSlot}
      opaque
      width="max-w-lg"
      panelClassName="mari-connection-scope"
    >
      {body}
    </Modal>
  );
}
