import { useTranslation } from "react-i18next";
import { AlertCircle, Check, ChevronRight, Eye, EyeOff, ExternalLink } from "lucide-react";
import { useEffect, useRef, type Dispatch, type RefObject, type SetStateAction } from "react";
import {
  LOCAL_SERVER_DEFAULT_PARALLEL,
  isLocalServerAddress,
  showsClaudeSignIn,
  type APIProvider,
  type ProviderDefinition,
} from "@marinara-engine/shared";
import { useClaudeCodeStatus } from "../../../hooks/use-connections";
import { cn } from "../../../lib/utils";
import { SECTION_HEADING_CLASS } from "../../connections/ConnectionBalance";
import { CheckIcon, CheckLine, type FieldCheck } from "../../connections/AccessCheck";
import { ClaudeCodeNotice } from "../../connections/ClaudeCodeNotice";
import {
  type MediaBackend,
  type ServiceId,
  type TestResult,
  LOCAL_PRESETS,
  LOGIN_COMMANDS,
  localPresetOf,
  MEDIA_KEY_URLS,
  failureReason,
  hostedServiceOf,
  hostOf,
  isSelfHosted,
  labelClass,
} from "./shared";
import { CONNECTION_ERROR_CAUSE_KEY, connectionErrorCause } from "../../../lib/connection-error-cause";
import { Input } from "../../ui/Input";

export interface AccessStepProps {
  /** The local server picked from the list (LM Studio, KoboldCpp...): its usual address is the address example. */
  presetName?: string | null;
  provider: APIProvider | null;
  service: ServiceId | null;
  selectedMedia: MediaBackend | null;
  def: ProviderDefinition | null;
  closeBlocked: boolean;
  keyless: boolean;
  isLocal: boolean;
  isMedia: boolean;
  requiresAccessKey: boolean;
  apiKey: string;
  setApiKey: (value: string) => void;
  showKey: boolean;
  setShowKey: Dispatch<SetStateAction<boolean>>;
  baseUrl: string;
  setBaseUrl: (value: string) => void;
  resetTest: () => void;
  tested: TestResult | null;
  /** A test is running; for Claude (Subscription) it may be downloading Claude Code. */
  testing: boolean;
  /** Live address and key status while the user types. */
  check: { address: FieldCheck; key: FieldCheck };
  onRecheck: () => void;
  maxRpm: string;
  setMaxRpm: (value: string) => void;
  maxJobs: string;
  setMaxJobs: (value: string) => void;
  serviceName: (service: ServiceId) => string;
  modelCount?: number;
  keyRef: RefObject<HTMLInputElement | null>;
  /** The address example when no server was picked (the Proxy tab's is a remote address). */
  addressExample?: string;
}

export function AccessStep(props: AccessStepProps) {
  const { t } = useTranslation();
  const failure =
    props.tested && !props.tested.success && props.provider
      ? failureReason(props.provider, props.tested.message ?? "", props.tested.errorCode)
      : null;
  const namedCause = failure ? connectionErrorCause(props.tested?.message) : null;
  // A failed Connect explains itself in the result box below the fields; the live check's line under a field would
  // say the same thing again (QC panel 3, p1-11), so it steps aside while that box shows. The field keeps its icon.
  const lineFor = (check: FieldCheck): FieldCheck =>
    failure && (check.state === "bad" || check.state === "warn") ? { ...check, state: "idle" } : check;
  const hosted = hostedServiceOf(props.service);
  const keyUrl = props.selectedMedia
    ? MEDIA_KEY_URLS[props.selectedMedia.source]
    : (hosted?.keyUrl ?? props.def?.keyUrl);
  // The field still holds the anonymous key the service tile filled in.
  const anonymousKey = !!hosted?.anonymousKey && props.apiKey.trim() === hosted.anonymousKey;
  // A server that asks for a key out of the box (TabbyAPI): its key field sits under the address, not in the back.
  const preset = props.isLocal ? localPresetOf(props.presetName) : null;
  const presetNeedsKey = !!preset?.keyHelp;

  useEffect(() => {
    if (failure === "key") document.getElementById("add-connection-key")?.focus();
  }, [failure]);

  const keyName = props.service ? props.serviceName(props.service) : props.def?.name;
  // A server you run: its address matters more than its name.
  const addressFirst = !!props.selectedMedia && isSelfHosted(props.selectedMedia);
  const loginCommand = props.provider ? LOGIN_COMMANDS[props.provider] : undefined;
  // In the desktop app the Claude Code notice below offers a Sign in button while nobody is signed in, so the hints
  // point at it instead of the command, and say nothing once Claude Code is signed in.
  const isClaude = props.provider === "claude_subscription";
  const claudeCode = useClaudeCodeStatus(isClaude).data;
  const signInButton = isClaude && !!claudeCode?.signIn;
  const showsSignInButton = isClaude && showsClaudeSignIn(claudeCode, false);
  const endpointField = !props.isLocal && (!props.keyless || props.selectedMedia) && (
    <div className="flex flex-col gap-1">
      <label htmlFor="add-connection-endpoint" className="text-xs text-[var(--muted-foreground)]">
        {t("connections.add.endpoint")}
      </label>
      <span className="relative">
        <Input
          id="add-connection-endpoint"
          value={props.baseUrl}
          onChange={(event) => {
            props.setBaseUrl(event.target.value);
            props.resetTest();
          }}
          placeholder={props.selectedMedia?.defaultBaseUrl ?? props.def?.defaultBaseUrl}
          inputMode="url"
          aria-describedby="add-connection-endpoint-check"
          aria-invalid={props.check.address.state === "bad"}
          className="w-full pr-10 max-md:min-h-11"
        />
        <CheckIcon state={props.check.address.state} />
      </span>
      <CheckLine id="add-connection-endpoint-check" check={lineFor(props.check.address)} onRecheck={props.onRecheck} />
    </div>
  );
  const moreRef = useRef<HTMLDetailsElement>(null);
  const addressWarn = props.check.address.state === "warn";
  // A failed address check opens More options, so the folded address and its warning show.
  useEffect(() => {
    if (addressWarn && moreRef.current) moreRef.current.open = true;
  }, [addressWarn]);
  const keyField = (optional: boolean) => (
    <div className="flex flex-col gap-1">
      <label htmlFor="add-connection-key" className={labelClass}>
        {t(optional && !presetNeedsKey ? "connections.add.apiKeyOptional" : "connections.add.apiKey")}
      </label>
      <div className="flex gap-1.5">
        <div className="relative min-w-0 flex-1">
          <Input
            id="add-connection-key"
            ref={optional ? undefined : props.keyRef}
            type={props.showKey ? "text" : "password"}
            value={props.apiKey}
            onChange={(event) => {
              props.setApiKey(event.target.value);
              props.resetTest();
            }}
            autoComplete="off"
            spellCheck={false}
            autoCapitalize="off"
            aria-describedby={cn(
              props.tested ? "add-connection-result" : "add-connection-key-help",
              "add-connection-key-check",
            )}
            placeholder={keyName && !optional ? t("connections.add.keyPlaceholder", { name: keyName }) : undefined}
            aria-invalid={props.check.key.state === "bad"}
            className="w-full pr-10 max-md:min-h-11"
          />
          <CheckIcon state={props.check.key.state} />
        </div>
        <button
          type="button"
          onClick={() => props.setShowKey((value) => !value)}
          aria-pressed={props.showKey}
          aria-label={t("connections.add.showKey")}
          title={t("connections.add.showKey")}
          className="mari-chrome-control mari-chrome-control--compact"
        >
          {props.showKey ? <EyeOff size="0.875rem" aria-hidden /> : <Eye size="0.875rem" aria-hidden />}
        </button>
      </div>
      <CheckLine id="add-connection-key-check" check={lineFor(props.check.key)} onRecheck={props.onRecheck} />
      {anonymousKey && !optional && (
        <p id="add-connection-key-help" className="text-[0.6875rem] text-[var(--muted-foreground)]">
          {t("connections.add.anonymousKey")}
        </p>
      )}
      {presetNeedsKey && (
        <p id="add-connection-key-help" className="text-[0.6875rem] text-[var(--muted-foreground)]">
          {t(preset!.keyHelp!)}
        </p>
      )}
      {keyUrl && !optional && (
        <p className="flex flex-wrap items-center gap-x-1.5 text-[0.6875rem]">
          <a
            href={keyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 max-md:-my-3.5 items-center gap-1 font-medium text-[var(--foreground)] underline decoration-[var(--muted-foreground)] underline-offset-2 hover:decoration-[var(--foreground)] md:min-h-0"
          >
            {t("connections.add.getKey")}
            <ExternalLink size="0.6875rem" aria-hidden />
            <span className="sr-only">{t("connections.add.newTab")}</span>
          </a>
          <span className="text-[var(--muted-foreground)]">· {hostOf(keyUrl)}</span>
        </p>
      )}
    </div>
  );

  if (!props.provider) return null;

  return (
    <section className="h-full min-h-0 overflow-y-auto overscroll-contain">
      {/* A phone's or tablet's sheet is the form's own width: capped, the fields stopped at 600 px in a 744 px sheet
          (QC panel 6, p4-17). A computer's window is this width already. */}
      <div className="max-w-xl touch:max-w-none">
        <div className="flex flex-col gap-4 px-3 py-4">
          {!props.isMedia && <h3 className={SECTION_HEADING_CLASS}>{t("connections.accounts.editor.access")}</h3>}
          {loginCommand && failure !== "plan" && (!signInButton || showsSignInButton) && (
            <p className="text-xs text-[var(--muted-foreground)]">
              {signInButton
                ? t("connections.claudeCode.signIn.addHint")
                : t("connections.add.signInFirst", { command: loginCommand })}
            </p>
          )}
          {isClaude && <ClaudeCodeNotice active={props.testing} />}
          {props.isLocal && (
            <div className="flex flex-col gap-1">
              <label htmlFor="add-connection-url" className={labelClass}>
                {t("connections.add.serverAddress")}
              </label>
              <div className="relative">
                <Input
                  id="add-connection-url"
                  ref={props.keyRef}
                  value={props.baseUrl}
                  onChange={(event) => {
                    props.setBaseUrl(event.target.value);
                    props.resetTest();
                  }}
                  // An example in words, for the server that was picked: a bare Ollama address in grey read as a
                  // filled-in value on every self-hosted form (QC panel 2, p1-11, p4-11).
                  placeholder={
                    props.selectedMedia
                      ? undefined
                      : t("connections.add.example", {
                          value: preset?.url ?? props.addressExample ?? LOCAL_PRESETS[0]!.url,
                        })
                  }
                  inputMode="url"
                  spellCheck={false}
                  autoCapitalize="off"
                  aria-describedby={cn(props.tested && "add-connection-result", "add-connection-url-check")}
                  aria-invalid={props.check.address.state === "bad"}
                  className="w-full pr-10 max-md:min-h-11"
                />
                <CheckIcon state={props.check.address.state} />
              </div>
              <CheckLine
                id="add-connection-url-check"
                check={lineFor(props.check.address)}
                onRecheck={props.onRecheck}
              />
            </div>
          )}
          {props.requiresAccessKey && keyField(false)}
          {props.isLocal && (failure === "key" || presetNeedsKey) && keyField(true)}
          {props.tested && (
            <div
              id="add-connection-result"
              role="status"
              data-add-connection-result={props.tested.success ? "ok" : "failed"}
              className={cn(
                "flex items-start gap-3 rounded-xl border p-3",
                props.tested.success
                  ? "border-emerald-500/30 bg-emerald-500/5"
                  : "border-[var(--destructive)]/40 bg-[var(--destructive)]/5",
              )}
            >
              <span
                className={cn(
                  "flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
                  props.tested.success
                    ? "bg-emerald-500/15 text-emerald-500"
                    : "bg-[var(--destructive)]/15 text-[var(--destructive)]",
                )}
              >
                {props.tested.success ? <Check size="1rem" aria-hidden /> : <AlertCircle size="1rem" aria-hidden />}
              </span>
              <div className="min-w-0 flex-1">
                {props.tested.success ? (
                  <p className="text-sm font-medium">
                    {props.modelCount === undefined
                      ? t("connections.add.connected")
                      : t("connections.add.connectedModels", { count: props.modelCount })}
                  </p>
                ) : (
                  <>
                    <p className="text-sm font-medium">
                      {/* A cause the reason names (refused, 404, no tool calls) gets its own plain sentence, the
                          same one Connections and the chat use (QC panel 8 V-69). */}
                      {(failure === "other" || failure === "unreachable") && namedCause && namedCause !== "unreachable"
                        ? t(CONNECTION_ERROR_CAUSE_KEY[namedCause])
                        : t(`connections.add.error.${failure ?? "other"}`, {
                            host:
                              hostOf(
                                props.baseUrl.trim() ||
                                  props.selectedMedia?.defaultBaseUrl ||
                                  props.def?.defaultBaseUrl ||
                                  "",
                              ) || props.serviceName(props.service ?? props.provider!),
                          })}
                    </p>
                    {props.tested.message && (
                      <details className="mt-1 text-xs text-[var(--muted-foreground)]">
                        <summary className="cursor-pointer select-none">{t("connections.error.details")}</summary>
                        <p className="mt-1 break-words font-mono text-[0.625rem]">{props.tested.message}</p>
                      </details>
                    )}
                    {failure === "plan" && props.provider && LOGIN_COMMANDS[props.provider] && (
                      <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                        {showsSignInButton
                          ? t("connections.claudeCode.signIn.retryHint")
                          : t("connections.add.loginHint", { command: LOGIN_COMMANDS[props.provider] })}
                      </p>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
          {(!props.isMedia || props.selectedMedia) && (
            <div className="flex flex-col gap-2">
              {props.isLocal && failure !== "key" && !presetNeedsKey && keyField(true)}
              {addressFirst && endpointField}
              <details ref={moreRef} className="group">
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-xs text-[var(--foreground)] md:min-h-9 [&::-webkit-details-marker]:hidden">
                  <ChevronRight
                    size="0.875rem"
                    aria-hidden
                    className="transition-transform group-open:rotate-90 motion-reduce:transition-none"
                  />
                  {t("connections.add.moreOptions")}
                  <span className="text-[var(--muted-foreground)]">
                    {t(
                      endpointField && !addressFirst
                        ? "connections.add.moreOptionsHintAddress"
                        : "connections.add.moreOptionsHint",
                    )}
                  </span>
                </summary>
                {!addressFirst && endpointField && <div className="pt-1">{endpointField}</div>}
                <div className="grid grid-cols-2 gap-2 pb-1 pt-1">
                  <label className="flex flex-col gap-1">
                    <span className="text-xs text-[var(--muted-foreground)]">
                      {t("connections.add.maxRequestsPerMinute")}
                    </span>
                    <Input
                      type="number"
                      min={1}
                      max={600}
                      value={props.maxRpm}
                      placeholder={t("connections.accounts.editor.noLimit")}
                      onChange={(event) => props.setMaxRpm(event.target.value)}
                      className="w-full max-md:min-h-11"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-xs text-[var(--muted-foreground)]">
                      {t("connections.add.maxParallelJobs")}
                    </span>
                    <Input
                      type="number"
                      min={1}
                      max={16}
                      value={props.maxJobs}
                      // A server of your own takes two at a time unless this says otherwise (as in the account editor).
                      placeholder={
                        props.provider === "custom" && isLocalServerAddress(props.baseUrl)
                          ? t("connections.add.defaultValue", { value: LOCAL_SERVER_DEFAULT_PARALLEL })
                          : t("connections.accounts.editor.noLimit")
                      }
                      onChange={(event) => props.setMaxJobs(event.target.value)}
                      className="w-full max-md:min-h-11"
                    />
                  </label>
                </div>
              </details>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
