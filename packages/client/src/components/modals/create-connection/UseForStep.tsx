import { useEffect, useId, useRef, useState, type MutableRefObject } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  CODEX_IMAGE_MODEL,
  LOCAL_SIDECAR_CONNECTION_ID,
  MODEL_LISTS,
  isChatProvider,
  speaksOpenAIChat,
  type ConnectionAccountListItem,
  type ConnectionPickerKind,
} from "@marinara-engine/shared";
import {
  useConnectionModels,
  useConnections,
  useCreateConnection,
  useDeleteConnection,
  useTestConnection,
  useUpdateConnection,
} from "../../../hooks/use-connections";
import { decisionConnectionTestMessage } from "../../../lib/decision-test-message";
import { usePickModel } from "../../../hooks/use-connection-accounts";
import { useDecisionOptions, useSelectDecisionModel } from "../../../hooks/use-decision-model";
import { useJobModels } from "../../connections/ConnectionDefaults";
import type { ConnectionRowData } from "../../connections/ConnectionRow";
import { catalogMatchesKind, JOB, jobLabelKey, matchesKind, type JobKey } from "../../../lib/connection-jobs";
import {
  busiestVolunteerModel,
  isDecisionCatalogModel,
  type RemoteConnectionModel,
} from "../../../lib/connection-model-selection";
import { mediaRowFor } from "../../../lib/media-source";
import { Select } from "../../ui/Select";
import {
  errorText,
  inputClass,
  isSelfHosted,
  isSpeechModel,
  kindsOf,
  NATIVE_DECISION_SOURCE,
  mediaBackendOf,
  PRIMARY_CLASS,
  SECONDARY_CLASS,
  type ServiceId,
  type Target,
} from "./shared";
import { Spinner } from "../../ui/Spinner";
import { Checkbox } from "../../ui/Checkbox";

type UseKind = Exclude<ConnectionPickerKind, "all">;
/** The job each model type serves, in row order. */
const JOB_OF: Partial<Record<UseKind, JobKey>> = {
  chat: "main",
  image: "images",
  video: "video",
  audio: "voice",
  decision: "decision",
};
type ModelOption = { id: string; name: string };
/** `options`: every catalog model that fits the row, when there is more than one to choose from. */
type Use = {
  kind: UseKind;
  job: JobKey;
  model: string;
  name?: string;
  rowId?: string;
  typed?: true;
  /** Works without a model ID: a media server's workflow, or the model a chat server has loaded, decides. */
  nameless?: boolean;
  options?: ModelOption[];
};
/**
 * The image model of a sign-in service whose model list names only text models: ChatGPT's Codex login draws with
 * GPT Image 2 (the docs' "Marinara fills in the model gpt-image-2"), so its Images row starts on it.
 */
const SIGN_IN_IMAGE_MODEL: Partial<Record<string, ModelOption>> = {
  openai_chatgpt: { id: CODEX_IMAGE_MODEL, name: "GPT Image 2" },
};
const optionsOf = (models: readonly { id: string; name: string }[]): Pick<Use, "options"> =>
  models.length > 1 ? { options: models.map((model) => ({ id: model.id, name: model.name })) } : {};

/**
 * What a new account can do, one row per model type it offers: a saved row of that type, else the
 * catalog's first fit (for text, the provider's recommended pick when the catalog has it, or the model most AI Horde
 * volunteers run). Asked for Decision with no model that reports logprobs, it offers a text model and lets the test
 * decide.
 */
export function usesOf(
  kinds: readonly UseKind[],
  provider: string,
  accountRows: readonly ConnectionRowData[],
  models: readonly RemoteConnectionModel[],
  wanted?: JobKey | null,
): Use[] {
  const recommended = (MODEL_LISTS[provider as keyof typeof MODEL_LISTS] ?? []).map((model) => model.id);
  return kinds.flatMap((kind): Use[] => {
    const job = JOB_OF[kind];
    if (!job) return [];
    const own = accountRows.find((row) => row.model?.trim() && matchesKind(row, kind));
    if (own) {
      const name = models.find((model) => model.id === own.model)?.name;
      return [{ kind, job, model: own.model!, rowId: own.id, ...(name ? { name } : {}) }];
    }
    // A service with decision models of its own offers one: in the plan first, Jev Latest first among those.
    if (kind === "decision" && NATIVE_DECISION_SOURCE[provider as ServiceId]) {
      const decisions = models.filter(isDecisionCatalogModel);
      const best =
        decisions.find((model) => model.subscriptionIncluded && model.id === "typesafe/jev-latest") ??
        decisions.find((model) => model.subscriptionIncluded) ??
        decisions[0];
      if (best) return [{ kind, job, model: best.id, name: best.name, ...optionsOf(decisions) }];
      // Gemini has no log-probabilities to fall back on: without a decision model of its own it offers none.
      if (!speaksOpenAIChat(provider)) return [];
    }
    const logprobs = kind === "decision" ? models.filter((model) => model.capabilities?.logprobs) : [];
    const asText = kind === "chat" || (kind === "decision" && !logprobs.length && wanted === "decision");
    const fits = asText
      ? models.filter((model) => catalogMatchesKind(model.id, model, "chat"))
      : kind === "decision"
        ? logprobs
        : models.filter((model) => catalogMatchesKind(model.id, model, kind));
    const best =
      (asText && (fits.find((model) => recommended.includes(model.id)) ?? busiestVolunteerModel(fits))) || fits[0];
    if (!best && kind === "image" && SIGN_IN_IMAGE_MODEL[provider]) {
      const model = SIGN_IN_IMAGE_MODEL[provider]!;
      return [{ kind, job, model: model.id, name: model.name }];
    }
    return best ? [{ kind, job, model: best.id, name: best.name, ...optionsOf(fits) }] : [];
  });
}

interface UseForStepProps {
  target: Target;
  service: ServiceId;
  accounts: ConnectionAccountListItem[] | undefined;
  accountName: string;
  /** The job the window was opened for: its row starts ticked even when the job is set. */
  job?: JobKey | null;
  serviceName: (service: ServiceId) => string;
  /** Closes the window; `applied` is false when nothing was set, so it still says the account was added. */
  onFinish: (applied: boolean) => void;
  /**
   * What closing the window (X, Escape) runs: with Main ticked it is Done; otherwise, with no Main model yet, the
   * account's chat model becomes Main (with Undo), so a first-time user is never left without one.
   */
  skipRef?: MutableRefObject<(() => Promise<void>) | null>;
  /**
   * The account was saved with "Continue anyway" and its server has not answered: no row starts ticked and a typed
   * model ID does not tick itself, so a working Main is never moved to it unless the user ticks it (QC panel 3 p4-03).
   */
  unanswered?: boolean;
}

/** Step 3 of a new account: "Found in <account> — use it for:", one row per job it can do. */
/**
 * A server with no model list (or a failed one) still gets a row per chat, image and video job: the user types its
 * ID. An OpenAI-compatible address offers its video, voice and decision rows only when the menu's tab asked for that
 * job, so a chat server set up from Text is not handed three empty rows. Asked from the Video, Voice or Decision tab
 * it gets no empty Images row either (QC panel 4 fix round, Low 7); an image model in its list is still offered.
 */
export function offersTypedRow(kind: UseKind, kinds: readonly UseKind[], service: ServiceId, job?: JobKey | null) {
  const askedOtherMedia = job === "video" || job === "voice" || job === "decision";
  return (
    kinds.includes(kind) &&
    (kind === "chat" ||
      (kind === "image" && (service !== "custom" || !askedOtherMedia)) ||
      (kind === "video" && (service !== "custom" || job === "video")) ||
      (kind === "audio" && job === "voice") ||
      (kind === "decision" && job === "decision"))
  );
}

export function UseForStep({
  target,
  service,
  accounts,
  accountName,
  job,
  serviceName,
  onFinish,
  skipRef,
  unanswered = false,
}: UseForStepProps) {
  const { t } = useTranslation();
  const { data: connections } = useConnections();
  const rows = (connections ?? []) as ConnectionRowData[];
  const catalog = useConnectionModels(target.connectionId);
  const modelFor = useJobModels(rows);
  const decisionOptions = useDecisionOptions(true);
  const selectDecision = useSelectDecisionModel();
  const pickModel = usePickModel();
  const createRow = useCreateConnection();
  const updateRow = useUpdateConnection();
  const deleteRow = useDeleteConnection();
  const testRow = useTestConnection();
  const listId = useId();
  /** Only the boxes the user changed; the others follow `isTicked`. */
  const [ticked, setTicked] = useState<Partial<Record<JobKey, boolean>>>({});
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState<Partial<Record<JobKey, string>>>({});
  const [errors, setErrors] = useState<Partial<Record<JobKey, string>>>({});
  // A model picked from a row's list in place of the one it offered first (QC panel 4 #30).
  const [chosen, setChosen] = useState<Partial<Record<JobKey, string>>>({});
  // The voice an OpenAI-compatible speech row speaks with; empty keeps the source's default (alloy).
  const [voiceName, setVoiceName] = useState("");
  /** The empty row this Add flow made got a job, so it is no longer only a placeholder. */
  const placeholderUsed = useRef(false);
  const account = accounts?.find((item) => item.id === target.accountId);
  const backend = mediaBackendOf(service);

  const kinds = kindsOf(service).map((kind) => (kind === "voice" ? "audio" : kind)) as UseKind[];
  const offered = account
    ? usesOf(
        (Object.keys(JOB_OF) as UseKind[]).filter((kind) => kinds.includes(kind)),
        account.provider,
        rows.filter((row) => row.accountId === account.id),
        catalog.data?.models ?? [],
        job,
      )
    : [];
  const typedRow = (kind: UseKind) => offersTypedRow(kind, kinds, service, job);
  if (account && !catalog.isLoading)
    for (const kind of ["chat", "image", "video", "audio", "decision"] as const)
      if (typedRow(kind) && !offered.some((use) => use.kind === kind))
        offered.push({
          kind,
          job: JOB_OF[kind]!,
          model: (typed[JOB_OF[kind]!] ?? "").trim(),
          typed: true,
          nameless: kind === "chat" ? account.loadedModel : !!backend && isSelfHosted(backend),
        });
  const uses = offered.map((use): Use => {
    const pick = chosen[use.job];
    const option = pick ? use.options?.find((candidate) => candidate.id === pick) : undefined;
    return option ? { ...use, model: option.id, name: option.name } : use;
  });
  const catalogIds = (catalog.data?.models ?? []).map((model) => model.id);
  const speechIds = catalogIds.filter((id) => isSpeechModel({ id }));
  // A typed Images ID is offered the image models only, never the account's text models.
  const imageIds = (catalog.data?.models ?? [])
    .filter((model) => catalogMatchesKind(model.id, model, "image"))
    .map((model) => model.id);
  const suggestionsFor = (use: Use) =>
    use.kind === "audio" && speechIds.length ? speechIds : use.kind === "image" ? imageIds : catalogIds;
  const loading = catalog.isLoading && !uses.length;
  const currentOf = (use: Use) =>
    use.kind === "decision" ? (decisionOptions.data?.selected ?? null) : (modelFor(JOB[use.job])?.value ?? null);
  const labelOf = (id: string, use: Use) => {
    if (id === LOCAL_SIDECAR_CONNECTION_ID) return serviceName("local_model");
    // A built-in choice, such as a voice source, is named by the job's own option list.
    const option =
      use.kind === "decision" ? undefined : modelFor(JOB[use.job])?.extraOptions?.find((o) => o.value === id);
    if (option) return option.label;
    const row = rows.find((candidate) => candidate.id === id);
    return row?.model?.trim() || row?.name || id;
  };
  // Empty jobs and the asked-for job start ticked; a job that already has a model waits for the user. A row
  // waiting for a typed model ID ticks itself once something is typed, on the same terms: ticked and empty, it
  // would set nothing, and typing an ID only to note it must not move a job that already has a model. A media server
  // that needs no model ID starts ticked without one. Nothing ticks itself for a server that did not answer.
  const isTicked = (use: Use) =>
    ticked[use.job] ??
    (!unanswered &&
      (!use.typed || !!use.model || (use.kind !== "chat" && !!use.nameless)) &&
      (use.job === job || !currentOf(use)));
  const toggle = (use: Use) => {
    setTicked({ ...ticked, [use.job]: !isTicked(use) });
    setErrors({ ...errors, [use.job]: undefined });
  };

  const rowFor = async (use: Use): Promise<string | undefined> => {
    if (use.rowId || !account) return use.rowId;
    if (use.kind === "chat")
      return (
        await pickModel.mutateAsync({
          accountId: account.id,
          model: use.model,
          ...(use.name ? { name: use.name } : {}),
        })
      ).connectionId;
    if (use.kind === "decision") {
      const existing = rows.find(
        (row) => row.provider === "decision" && row.accountId === account.id && row.model === use.model,
      );
      const created =
        existing ??
        ((await createRow.mutateAsync({
          name: use.model,
          provider: "decision",
          apiKey: "",
          baseUrl: account.baseUrl ?? "",
          accountId: account.id,
          decisionSource: (catalog.data?.models ?? []).some(
            (model) => model.id === use.model && isDecisionCatalogModel(model),
          )
            ? (NATIVE_DECISION_SOURCE[account.provider as ServiceId] ?? "openai_compatible")
            : "openai_compatible",
          model: use.model,
        })) as { id?: string });
      if (!created.id) return undefined;
      // Like the Decision picker: a model is kept only when its test returns log-probabilities.
      const result = await testRow.mutateAsync(created.id);
      if (result.success && result.logprobs !== false) return created.id;
      if (!existing) await deleteRow.mutateAsync(created.id).catch(() => undefined);
      throw new Error(
        result.success && result.logprobs === false
          ? t("connections.decision.noLogprobs")
          : decisionConnectionTestMessage(t, result).message,
      );
    }
    const id = await mediaRowFor(
      use.kind,
      account,
      use.model,
      use.name,
      rows,
      (data) => createRow.mutateAsync(data),
      (data) => updateRow.mutateAsync(data),
      (id) => deleteRow.mutateAsync(id),
      backend && (use.kind === "image" || use.kind === "video") && backend[use.kind] ? backend.source : undefined,
    );
    if (id && use.kind === "audio" && voiceName.trim())
      await updateRow.mutateAsync({ id, audioVoice: voiceName.trim() });
    return id;
  };

  /**
   * A model ID typed into a row left unticked is still saved to the connection, without a job: typing it and
   * pressing Done kept only the empty "Default" model (QC panel 8 V-53). Decision is left out: its row is kept
   * only after a test, and that test belongs to ticking it.
   */
  const typedUnticked = () =>
    uses.filter((use) => use.typed && !!use.model && use.kind !== "decision" && !isTicked(use));

  /** Sets the given jobs; Done passes the ticked ones, closing passes Main alone when it is empty. */
  const apply = async (chosen: Use[], keepOnly: Use[] = []) => {
    setBusy(true);
    const undo: Array<() => void> = [];
    const jobs: string[] = [];
    const failures: Partial<Record<JobKey, string>> = {};
    const setFlag = (key: JobKey, id: string, previous: string | null) => {
      const model = modelFor(JOB[key]);
      const set = model && "set" in model ? model.set : undefined;
      if (!model || !set) return false;
      model.onChange(id);
      undo.push(() => set(id, previous));
      return true;
    };
    let madeModel = false;
    for (const use of chosen) {
      try {
        const id = await rowFor(use);
        if (id && id === target.placeholderId) placeholderUsed.current = true;
        if (id && !use.rowId && id !== target.placeholderId) madeModel = true;
        const previous = currentOf(use);
        if (!id || id === previous) continue;
        if (use.kind === "decision") {
          await selectDecision.mutateAsync(id);
          undo.push(() => selectDecision.mutate(previous));
        } else if (!setFlag(use.job, id, previous)) continue;
        // Like the first-account path before step 3: a first Main also becomes Agents when that is empty.
        if (use.job === "main" && !previous && !modelFor(JOB.agents)?.value) setFlag("agents", id, null);
        jobs.push(t(jobLabelKey(JOB[use.job])));
      } catch (error) {
        failures[use.job] = errorText(error);
      }
    }
    for (const use of keepOnly) {
      try {
        if (await rowFor(use)) madeModel = true;
      } catch (error) {
        failures[use.job] = errorText(error);
      }
    }
    // The empty row this Add flow made only held the place: a picked model replaces it, so the account does not
    // list a "Default" beside the model it really uses (one count everywhere). Older empty rows stay.
    const placeholder = target.placeholderId ? rows.find((row) => row.id === target.placeholderId) : undefined;
    if (madeModel && placeholder && !placeholder.model?.trim() && !placeholderUsed.current)
      await deleteRow.mutateAsync(placeholder.id).catch(() => undefined);
    else await fillPlaceholder();
    setErrors(failures);
    setBusy(false);
    if (jobs.length)
      toast.success(t("connections.add.usedFor", { name: accountName, jobs: jobs.join(", ") }), {
        duration: 8000,
        action: { label: t("connections.switcher.undo"), onClick: () => undo.forEach((step) => step()) },
      });
    if (!Object.keys(failures).length) onFinish(jobs.length > 0);
  };
  // A server that needs a model name (Ollama) never keeps an empty "Default" model once its list named one: the
  // empty row this Add flow made takes the model offered for chat, also when no job is set (QC panel 5, p4-03).
  const fillPlaceholder = async () => {
    const placeholder = target.placeholderId ? rows.find((row) => row.id === target.placeholderId) : undefined;
    const chatUse = uses.find((use) => use.kind === "chat" && !use.typed && !!use.model);
    if (!account || account.loadedModel || !placeholder || placeholder.model?.trim() || !chatUse) return;
    if (!isChatProvider(placeholder.provider ?? "")) return;
    await updateRow
      .mutateAsync({ id: placeholder.id, model: chatUse.model, name: chatUse.name || chatUse.model })
      .catch(() => undefined);
  };
  const done = async () => {
    const missing = uses.filter((use) => isTicked(use) && !use.model && !use.nameless);
    if (missing.length)
      return setErrors(Object.fromEntries(missing.map((use) => [use.job, t("connections.add.modelMissing")])));
    return apply(uses.filter(isTicked), typedUnticked());
  };
  // With no Main yet, leaving still sets the account's chat model as Main: a tested account with no Main left
  // "Main: Not set · needs attention" behind, and the first chat had no model.
  const mainUse = uses.find((use) => use.job === "main" && !!use.model);
  const skip = async () => {
    if (busy) return;
    // A Main that failed here already shows why; leaving again just closes.
    // An account whose server did not answer is not made Main by leaving; the user ticks it to use it anyway.
    const keep = typedUnticked();
    if (mainUse && !currentOf(mainUse) && !loading && !errors.main && !unanswered)
      return apply(
        [mainUse],
        keep.filter((use) => use !== mainUse),
      );
    if (keep.length) return apply([], keep);
    setBusy(true);
    await fillPlaceholder();
    setBusy(false);
    onFinish(false);
  };
  // Closing the window (× or Escape) with Main ticked does what Done does: a ticked Main that closing dropped left
  // no Main behind (NB-17, LX-16). "Skip for now" stays the way to leave without setting anything.
  const close = async () => {
    if (!busy && !loading && mainUse && isTicked(mainUse)) return done();
    return skip();
  };
  useEffect(() => {
    if (!skipRef) return;
    skipRef.current = close;
    return () => {
      skipRef.current = null;
    };
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain px-3 py-4">
        {/* No "Found in" when the server did not answer: the heading and the line below say so. */}
        {!catalog.isError && (
          <p className="text-sm text-[var(--muted-foreground)]">
            {catalog.data?.models?.length
              ? t("connections.add.foundCount", { name: accountName, count: catalog.data.models.length })
              : t("connections.add.foundIn", { name: accountName })}
          </p>
        )}
        {catalog.isError && (
          <p role="alert" className="flex flex-wrap items-center gap-2 text-sm text-[var(--destructive)]">
            {t("connections.modelPicker.loadFailed")}
            <button
              type="button"
              className={SECONDARY_CLASS}
              disabled={catalog.isFetching}
              onClick={() => void catalog.refetch()}
            >
              {t("connections.device.retry")}
            </button>
          </p>
        )}
        {unanswered && !loading && uses.length > 0 && (
          <p className="text-xs text-[var(--muted-foreground)]" data-add-connection-unanswered>
            {t("connections.add.unansweredUseAnyway")}
          </p>
        )}
        {loading ? (
          <p role="status" className="flex items-center gap-2 text-sm text-[var(--muted-foreground)]">
            <Spinner size="sm" aria-hidden="true" />
            {t("connections.add.readingCatalog")}
          </p>
        ) : uses.length === 0 && !catalog.isError ? (
          <p role="status" className="text-sm text-[var(--muted-foreground)]">
            {t("connections.add.nothingFound")}
          </p>
        ) : (
          uses.map((use) => {
            const current = currentOf(use);
            return (
              <label
                key={use.job}
                data-add-connection-use={use.job}
                className="flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border border-[var(--border)] px-3 py-2 hover:bg-[var(--marinara-chat-chrome-highlight-bg)]"
              >
                <Checkbox
                  checked={isTicked(use)}
                  onChange={() => toggle(use)}
                  disabled={busy}
                  // The label also holds the model field and its notes: name the box for its job alone.
                  aria-label={t(jobLabelKey(JOB[use.job]))}
                  className="h-[1.125rem] w-[1.125rem] shrink-0 accent-[var(--primary)]"
                />
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  {/* What the job does, beside its name: "Main" alone did not say it writes the replies (QC Dec 6, p1-07). */}
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-sm font-medium">{t(jobLabelKey(JOB[use.job]))}</span>
                    <span className="text-xs text-[var(--muted-foreground)]">
                      {t(`connections.defaults.purpose.${use.job}`)}
                    </span>
                  </span>
                  {use.typed && (
                    <>
                      <input
                        value={typed[use.job] ?? ""}
                        onChange={(event) => {
                          setTyped({ ...typed, [use.job]: event.target.value });
                          setErrors({ ...errors, [use.job]: undefined });
                        }}
                        disabled={busy}
                        aria-invalid={!!errors[use.job] || undefined}
                        aria-label={t("connections.add.modelIdLabel")}
                        placeholder={t("connections.add.modelIdLabel")}
                        // The server's own list, to pick from when its name does not say what the model does.
                        list={suggestionsFor(use).length ? `${listId}-${use.job}` : undefined}
                        className="h-9 w-full rounded-lg border border-[var(--border)] bg-transparent px-2.5 text-base sm:text-sm"
                      />
                      {suggestionsFor(use).length > 0 && (
                        <datalist id={`${listId}-${use.job}`}>
                          {suggestionsFor(use).map((id) => (
                            <option key={id} value={id} />
                          ))}
                        </datalist>
                      )}
                    </>
                  )}
                  {use.options && !use.typed && (
                    <Select
                      label={t(jobLabelKey(JOB[use.job]))}
                      value={use.model}
                      options={use.options.map((option) => ({ value: option.id, label: option.name || option.id }))}
                      onChange={(next) => setChosen({ ...chosen, [use.job]: next })}
                      disabled={busy}
                      className={inputClass}
                    />
                  )}
                  {use.kind === "audio" && service === "custom" && (
                    <input
                      value={voiceName}
                      onChange={(event) => setVoiceName(event.target.value)}
                      disabled={busy}
                      aria-label={t("connections.add.voiceIdLabel")}
                      placeholder={t("connections.add.voiceIdPlaceholder")}
                      className="h-9 w-full rounded-lg border border-[var(--border)] bg-transparent px-2.5 text-base sm:text-sm"
                    />
                  )}
                  <span className="text-xs text-[var(--muted-foreground)] [overflow-wrap:anywhere]">
                    {current ? (
                      <>
                        {!use.typed && !use.options && <>{use.name ?? use.model} · </>}
                        {t("connections.add.nowUses", { model: labelOf(current, use) })}
                      </>
                    ) : use.typed && !use.model ? (
                      use.nameless ? (
                        use.kind === "chat" && t("connections.loadedModel.subtitle")
                      ) : (
                        t("connections.add.typeToUse")
                      )
                    ) : use.options ? null : (
                      t("connections.add.willUse", { model: use.name ?? use.model })
                    )}
                  </span>
                  {errors[use.job] && (
                    <span role="alert" className="text-xs text-[var(--destructive)] [overflow-wrap:anywhere]">
                      {errors[use.job]}
                    </span>
                  )}
                </span>
              </label>
            );
          })
        )}
      </div>
      <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[var(--marinara-chat-chrome-panel-divider)] px-3 py-3">
        <button
          type="button"
          className={SECONDARY_CLASS}
          data-add-connection-skip
          disabled={busy}
          onClick={() => void skip()}
        >
          {t("connections.add.skipForNow")}
        </button>
        <button
          type="button"
          className={PRIMARY_CLASS}
          data-add-connection-done
          disabled={busy || loading}
          onClick={() => void done()}
        >
          {busy && <Spinner size="sm" aria-hidden="true" />}
          {t("connections.add.done")}
        </button>
      </div>
    </div>
  );
}
