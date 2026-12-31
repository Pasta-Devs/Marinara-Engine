// "Report a problem". The person writes, then sees each field of the report as it will go, and only Send on that view
// sends it (lib/problem-report.ts). Nothing is kept: closing the form forgets what was written.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { Send } from "lucide-react";
import { toast } from "sonner";
import { Trans, useTranslation } from "react-i18next";
import { useUpdateChannel } from "../../hooks/use-update-channel";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { RUNS_ON_PHONE } from "../../lib/build-flags";
import { formatNumber } from "../../lib/format";
import {
  characterCount,
  IN_PHONE_APP,
  REPORT_KEPT_DAYS,
  REPORT_LIMITS,
  reportedDevice,
  reportedModel,
  sendProblemReport,
  type ProblemReport,
  type ReportFailure,
  type ReportKind,
} from "../../lib/problem-report";
import { cn } from "../../lib/utils";
import { useChatStore } from "../../stores/chat.store";
import { useEffectiveChatModel } from "../connections/ConnectionSwitcherBody";
import { Input, Textarea } from "../ui/Input";
import { Modal } from "../ui/Modal";
import { SHEET_BUTTON_PRIMARY, SHEET_BUTTON_QUIET } from "../ui/neutral-surface-styles";
import { Spinner } from "../ui/Spinner";

const CONTACT = "marinara_spaghetti@proton.me";

const KIND_LABELS: Record<ReportKind, string> = {
  bug: "reportProblem.kind.bug",
  "ai-reply": "reportProblem.kind.aiReply",
  other: "reportProblem.kind.other",
};
const FIELD_LABELS: Record<keyof ProblemReport, string> = {
  v: "reportProblem.field.format",
  kind: "reportProblem.field.kind",
  text: "reportProblem.field.text",
  reply: "reportProblem.field.reply",
  service: "reportProblem.field.service",
  model: "reportProblem.field.model",
  app: "reportProblem.field.app",
  system: IN_PHONE_APP ? "reportProblem.field.system" : "reportProblem.field.systemElsewhere",
};
const FAILURES: Record<ReportFailure, string> = {
  offline: "reportProblem.failure.offline",
  refused: "reportProblem.failure.refused",
  busy: "reportProblem.failure.busy",
  unavailable: "reportProblem.failure.unavailable",
  "no-answer": "reportProblem.failure.noAnswer",
};

const LABEL_CLASS = "block text-xs font-semibold text-[var(--foreground)] max-sm:text-sm";
const HINT_CLASS = "text-xs leading-relaxed text-[var(--muted-foreground)] max-sm:text-sm";
type Field = keyof typeof REPORT_LIMITS;
const fieldId = (name: Field) => `report-problem-${name}`;
/** Kept outside the form, so React calls it only as the element comes. */
const bringIntoView = (element: HTMLElement | null) => element?.scrollIntoView({ block: "nearest" });

export function ReportProblemModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const chatModel = useEffectiveChatModel(useChatStore((s) => s.activeChatId));
  // Without an answer from the server, the report leaves out how Marinara is installed. One that comes while the form is
  // open fills it in, unless the person has written in that field (`typed`).
  const device = reportedDevice(useUpdateChannel().data?.installType);
  const [kind, setKind] = useState<ReportKind>("bug");
  const [typed, setTyped] = useState<Partial<Record<Field, string>>>({});
  const [asked, setAsked] = useState(false);
  // What the second view shows is this object, and what goes is the same one.
  const [report, setReport] = useState<ProblemReport | null>(null);
  const [failure, setFailure] = useState<ReportFailure | null>(null);
  const [sending, setSending] = useState<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);

  const fields: Record<Field, string> = {
    text: "",
    reply: "",
    ...reportedModel(chatModel?.provider, chatModel?.model),
    ...device,
    ...typed,
  };
  const isTooLong = (field: Field) => characterCount(fields[field].trim()) > REPORT_LIMITS[field];
  const isMissing = !fields.text.trim();

  // Whatever takes the form away also ends what it still sends.
  useEffect(() => () => sending?.abort(), [sending]);

  const close = async () => {
    const written = fields.text.trim() || fields.reply.trim();
    if (
      written &&
      !(await showConfirmDialog({
        title: t("reportProblem.discard.title"),
        message: t("reportProblem.discard.message"),
        confirmLabel: t("ui.stateEditor.discard.confirm"),
        cancelLabel: t("ui.stateEditor.discard.cancel"),
        tone: "destructive",
      }))
    )
      return;
    onClose();
  };

  const review = () => {
    flushSync(() => setAsked(true));
    const wrong = isMissing || isTooLong("text") ? "text" : kind === "ai-reply" && isTooLong("reply") ? "reply" : null;
    if (wrong) {
      const field = document.getElementById(fieldId(wrong));
      field?.focus({ preventScroll: true });
      // With what is wrong, which stands under it.
      return bringIntoView(field?.parentElement ?? null);
    }
    const given = (field: "reply" | "service" | "model") =>
      kind === "ai-reply" && fields[field].trim() ? { [field]: fields[field].trim() } : {};
    show({
      kind,
      text: fields.text.trim(),
      ...given("reply"),
      ...given("service"),
      ...given("model"),
      app: fields.app.trim(),
      system: fields.system.trim(),
      v: 1,
    });
  };

  /** Goes to the view of `next`, or back to the fields, at its top and with the focus there. */
  const show = (next: ProblemReport | null) => {
    flushSync(() => {
      setReport(next);
      setFailure(null);
    });
    scrollRef.current?.scrollTo({ top: 0, behavior: "instant" });
    viewRef.current?.focus({ preventScroll: true });
  };

  const send = async () => {
    if (!report || sending) return;
    const controller = new AbortController();
    setSending(controller);
    setFailure(null);
    const failed = await sendProblemReport(report, controller.signal);
    if (controller.signal.aborted) return;
    setSending(null);
    if (failed) return setFailure(failed);
    toast.success(t("reportProblem.thanks"));
    onClose();
  };

  const field = (name: Field, hint?: ReactNode, rows?: number) => {
    const count = characterCount(fields[name].trim());
    const missing = name === "text" && asked && isMissing;
    const problem = isTooLong(name)
      ? t("reportProblem.tooLong", { count: count - REPORT_LIMITS[name] })
      : missing
        ? t("reportProblem.missing")
        : null;
    const id = fieldId(name);
    const shared = {
      id,
      dir: "auto",
      value: fields[name],
      "aria-invalid": problem !== null,
      "aria-describedby": `${id}-hint ${id}-problem`,
      onChange: (event: { target: { value: string } }) => setTyped({ ...typed, [name]: event.target.value }),
    };
    return (
      <div className="min-w-0 scroll-my-3 space-y-1.5">
        <label htmlFor={id} className={LABEL_CLASS}>
          {t(FIELD_LABELS[name])}
        </label>
        {hint && (
          <p id={`${id}-hint`} className={HINT_CLASS}>
            {hint}
          </p>
        )}
        {rows ? (
          <>
            <Textarea {...shared} aria-required={name === "text"} rows={rows} className="block w-full resize-y" />
            <p className="text-end text-xs text-[var(--muted-foreground)]">
              {t("reportProblem.count", {
                used: formatNumber(count),
                most: formatNumber(REPORT_LIMITS[name]),
              })}
            </p>
          </>
        ) : (
          // The browser counts an emoji as two here, so what fits always fits.
          <Input {...shared} autoComplete="off" maxLength={REPORT_LIMITS[name]} className="w-full" />
        )}
        <p
          id={`${id}-problem`}
          className="text-xs font-semibold text-[var(--marinara-app-accent-static)] empty:hidden max-sm:text-sm"
        >
          {problem}
        </p>
      </div>
    );
  };

  return (
    <Modal
      open={open}
      onClose={() => void close()}
      closeDisabled={sending !== null}
      title={t("reportProblem.title")}
      width="max-w-lg"
      dataComponent="ReportProblemModal"
      contentRef={scrollRef}
      footer={
        report ? (
          <>
            {/* Not `disabled` while it sends: that would take the focus off the button. */}
            <button
              type="button"
              onClick={() => void send()}
              aria-disabled={sending !== null}
              className={cn(SHEET_BUTTON_PRIMARY, "aria-disabled:cursor-wait aria-disabled:opacity-50")}
            >
              {sending ? <Spinner size="sm" /> : <Send size="0.875rem" className="rtl:-scale-x-100" />}
              {t(sending ? "reportProblem.sending" : failure ? "connections.add.tryAgain" : "reportProblem.send")}
            </button>
            <button type="button" onClick={() => show(null)} disabled={sending !== null} className={SHEET_BUTTON_QUIET}>
              {t("reportProblem.back")}
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={review} className={SHEET_BUTTON_PRIMARY}>
              {t("reportProblem.review")}
            </button>
            <button type="button" onClick={() => void close()} className={SHEET_BUTTON_QUIET}>
              {t("ui.dialogs.cancel")}
            </button>
          </>
        )
      }
    >
      {report ? (
        <div
          key="review"
          ref={viewRef}
          tabIndex={-1}
          aria-labelledby="report-problem-review"
          role="group"
          className="space-y-3"
        >
          <h3 id="report-problem-review" className="text-sm font-semibold text-[var(--foreground)] max-sm:text-base">
            {t("reportProblem.reviewTitle")}
          </h3>
          <dl className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] px-3">
            {(Object.entries(report) as [keyof ProblemReport, string | number][]).map(([name, value]) => (
              <div key={name} className="py-2.5">
                <dt className="text-xs text-[var(--muted-foreground)]">{t(FIELD_LABELS[name])}</dt>
                <dd dir="auto" className="mt-0.5 text-sm whitespace-pre-wrap text-[var(--foreground)] wrap-anywhere">
                  {name === "kind" ? t(KIND_LABELS[report.kind]) : value === "" ? t("reportProblem.empty") : value}
                </dd>
              </div>
            ))}
          </dl>
          <p className={HINT_CLASS}>
            {t(RUNS_ON_PHONE ? "reportProblem.requestDetails" : "reportProblem.requestDetailsAddress")}
          </p>
          {failure && (
            <p
              ref={bringIntoView}
              role="alert"
              className="scroll-my-3 rounded-xl border border-[var(--marinara-app-accent-static)] px-3 py-2.5 text-sm leading-relaxed text-[var(--foreground)]"
            >
              {t(FAILURES[failure])} {t("reportProblem.failure.kept")}
            </p>
          )}
        </div>
      ) : (
        <div key="fields" ref={viewRef} tabIndex={-1} className="space-y-4">
          <p className={HINT_CLASS}>
            <Trans
              i18nKey="reportProblem.intro"
              count={REPORT_KEPT_DAYS}
              values={{ days: formatNumber(REPORT_KEPT_DAYS), address: CONTACT }}
              components={{
                mail: (
                  <a
                    href={`mailto:${CONTACT}`}
                    className="font-medium text-[var(--foreground)] underline wrap-anywhere"
                  />
                ),
              }}
            />
          </p>
          <fieldset className="space-y-1.5">
            <legend className={cn(LABEL_CLASS, "mb-1.5")}>{t("reportProblem.field.kind")}</legend>
            {(Object.keys(KIND_LABELS) as ReportKind[]).map((id) => (
              <label
                key={id}
                className={cn(
                  "flex min-h-10 cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm ring-1 has-focus-visible:ring-2 has-focus-visible:ring-[var(--ring)] max-sm:min-h-11",
                  kind === id ? "bg-[var(--secondary)] ring-[var(--primary)]" : "ring-[var(--border)]",
                )}
              >
                <input
                  type="radio"
                  name="report-problem-kind"
                  checked={kind === id}
                  onChange={() => setKind(id)}
                  className="h-4 w-4 shrink-0 accent-[var(--primary)]"
                />
                <span className="min-w-0">{t(KIND_LABELS[id])}</span>
              </label>
            ))}
          </fieldset>
          {kind === "ai-reply" && <p className={HINT_CLASS}>{t("reportProblem.aiReplyNote")}</p>}
          {field("text", t("reportProblem.hint.text"), 5)}
          {kind === "ai-reply" && field("reply", t("reportProblem.hint.reply"), 4)}
          <div
            role="group"
            aria-labelledby="report-problem-details"
            aria-describedby="report-problem-details-hint"
            className="space-y-3 border-t border-[var(--border)] pt-4"
          >
            <div>
              <p id="report-problem-details" className={LABEL_CLASS}>
                {t("reportProblem.details")}
              </p>
              <p id="report-problem-details-hint" className={HINT_CLASS}>
                {t("reportProblem.hint.details")}
              </p>
            </div>
            {kind === "ai-reply" && field("service")}
            {kind === "ai-reply" && field("model")}
            <div
              className={cn(
                "grid items-end gap-3",
                // With a browser and an install in it, the system needs more room than the phone apps' "Android 17".
                IN_PHONE_APP ? "grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))]" : "sm:grid-cols-[1fr_2fr]",
              )}
            >
              {field("app")}
              {/* The system comes first, in front of the browser and its version. */}
              {field("system", /^[^,]*\d/u.test(device.system) ? undefined : t("reportProblem.hint.system"))}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
