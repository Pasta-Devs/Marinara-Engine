// ──────────────────────────────────────────────
// Top bar: "Working · 2" while the Engine does work nobody is waiting on
//
// Reading pictures with the Embeddings model, model downloads, memory upkeep after a reply, pictures and videos being
// made, add-ons (Noodle's scheduled refreshes), the built-in model busy beside the reply, characters writing on their
// own, summaries, automatic backups, updates: they use the computer while the person does something else, so the
// Engine can feel slow for no reason they can see (owner, Dec 13). The chip shows only while something runs;
// pressed, it lists each job with what it uses and how far it is, with Pause or Stop where the job can. A popover on a
// computer, an action sheet on a phone. Work the open chat already shows (its pictures, its message being written,
// its summaries) is left out while that chat is on screen.
// ──────────────────────────────────────────────
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/utils";
import { Popover } from "../ui/Popover";
import { useBackDismiss } from "../../hooks/use-back-dismiss";
import { useOverlayFocus } from "../../hooks/use-overlay-focus";
import { inertOutside } from "../../lib/inert-outside";
import { openLibrarySection } from "./library-navigation";
import { openChatAtMessage } from "../../lib/chat-insights";
import { pauseBackgroundWork, useBackgroundWork, type BackgroundWorkItem } from "./use-background-work";
import { useChatStore } from "../../stores/chat.store";
import { useUIStore } from "../../stores/ui.store";

const KIND_KEY: Record<BackgroundWorkItem["kind"], string> = {
  "background-pictures": "ui.backgroundWork.kind.backgroundPictures",
  "sticker-pictures": "ui.backgroundWork.kind.stickerPictures",
  "asset-pictures": "ui.backgroundWork.kind.assetPictures",
  "file-pages": "ui.backgroundWork.kind.filePages",
  "lorebook-vectors": "ui.backgroundWork.kind.lorebookVectors",
  "memory-upkeep": "ui.backgroundWork.kind.memoryUpkeep",
  download: "ui.backgroundWork.kind.download",
  "image-generation": "ui.backgroundWork.kind.imageGeneration",
  "video-generation": "ui.backgroundWork.kind.videoGeneration",
  addon: "ui.backgroundWork.kind.addon",
  "local-model": "ui.backgroundWork.kind.localModel",
  "autonomous-message": "ui.backgroundWork.kind.autonomousMessage",
  "conversation-summaries": "ui.backgroundWork.kind.conversationSummaries",
  backup: "ui.backgroundWork.kind.backup",
  "engine-update": "ui.backgroundWork.kind.engineUpdate",
  "package-install": "ui.backgroundWork.kind.packageInstall",
};

/** Kinds the open chat shows by itself (a picture placeholder, typing, its summary notice). */
const SHOWN_IN_CHAT = new Set<BackgroundWorkItem["kind"]>([
  "image-generation",
  "video-generation",
  "autonomous-message",
  "conversation-summaries",
]);
/** Kinds whose label is the add-on's name, said in the title instead of the details. */
const NAMED_IN_TITLE = new Set<BackgroundWorkItem["kind"]>(["addon", "package-install"]);

/** Several jobs of one kind for the same thing (a sprite set's pictures) are one row. */
type JobGroup = { key: string; jobs: BackgroundWorkItem[]; first: BackgroundWorkItem };

function groupJobs(jobs: BackgroundWorkItem[]): JobGroup[] {
  const groups = new Map<string, JobGroup>();
  for (const job of jobs) {
    const key =
      job.kind === "image-generation" || job.kind === "video-generation" || job.kind === "addon"
        ? [job.kind, job.label ?? "", job.using ?? "", job.chatId ?? ""].join("\u0000")
        : job.id;
    const group = groups.get(key);
    if (group) group.jobs.push(job);
    else groups.set(key, { key, jobs: [job], first: job });
  }
  return [...groups.values()];
}

function megabytes(bytes: number) {
  return (bytes / 1_000_000).toFixed(bytes >= 10_000_000 ? 0 : 1);
}

function JobRow({ group, onDone }: { group: JobGroup; onDone: () => void }) {
  const { t } = useTranslation();
  const job = group.first;
  const counted = typeof job.done === "number" && typeof job.total === "number" && job.total > 0;
  const waiting = group.jobs.filter((item) => item.state === "waiting").length;
  const running = job.kind === "local-model" ? (job.running ?? 0) : group.jobs.length - waiting;
  const queued = job.kind === "local-model" ? (job.queued ?? 0) : waiting;
  const progress = counted
    ? job.kind === "download"
      ? t("ui.backgroundWork.megabytes", { done: megabytes(job.done!), total: megabytes(job.total!) })
      : t("ui.backgroundWork.count", { done: job.done, total: job.total })
    : (job.kind === "local-model" && running + queued > 0) || group.jobs.length > 1
      ? queued > 0
        ? t("ui.backgroundWork.runningAndWaiting", { running, waiting: queued })
        : t("ui.backgroundWork.runningCount", { count: running })
      : waiting > 0
        ? t("ui.backgroundWork.waitingTurn")
        : null;
  const open =
    job.kind === "background-pictures"
      ? () => openLibrarySection("backgrounds")
      : job.chatId && job.kind !== "sticker-pictures"
        ? () => openChatAtMessage(job.chatId!)
        : null;
  const named = NAMED_IN_TITLE.has(job.kind);
  const title = t(KIND_KEY[job.kind], { name: job.label ?? "" });
  const details = [
    named ? null : job.label,
    job.using,
    job.state === "reply-waiting" ? t("ui.backgroundWork.replyWaiting") : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const stoppable = group.jobs.filter((item) => item.canPause);
  const stops = stoppable.some((item) => item.stops);
  return (
    <div className="ov-bgwork__job" data-kind={job.kind}>
      <div className="ov-bgwork__line">
        <strong>{title}</strong>
        {progress ? <span className="ov-bgwork__count">{progress}</span> : null}
      </div>
      {counted ? (
        <div
          className="ov-bgwork__bar"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={job.total}
          aria-valuenow={job.done}
          aria-label={title}
        >
          <span style={{ width: `${Math.min(100, (job.done! / job.total!) * 100)}%` }} />
        </div>
      ) : (
        <div className="ov-bgwork__bar is-busy" aria-hidden="true">
          <span />
        </div>
      )}
      {details || stoppable.length > 0 || open ? (
        <div className="ov-bgwork__line ov-bgwork__foot">
          <span className="ov-bgwork__details">{details}</span>
          <span className="ov-bgwork__actions">
            {stoppable.length > 0 ? (
              <button
                type="button"
                className="ov-btn ov-btn--sm"
                onClick={() =>
                  void Promise.all(stoppable.map((item) => pauseBackgroundWork(item.id))).catch(() =>
                    toast.error(t(stops ? "ui.backgroundWork.stopFailed" : "ui.backgroundWork.pauseFailed")),
                  )
                }
              >
                {t(stops ? "ui.backgroundWork.stop" : "ui.backgroundWork.pause")}
              </button>
            ) : null}
            {open ? (
              <button
                type="button"
                className="ov-btn ov-btn--sm"
                onClick={() => {
                  onDone();
                  open();
                }}
              >
                {t("ui.backgroundWork.open")}
              </button>
            ) : null}
          </span>
        </div>
      ) : null}
    </div>
  );
}

function JobList({ groups, onDone }: { groups: JobGroup[]; onDone: () => void }) {
  return (
    <div className="ov-bgwork__list">
      {groups.map((group) => (
        <JobRow key={group.key} group={group} onDone={onDone} />
      ))}
    </div>
  );
}

function JobSheet({ groups, onClose }: { groups: JobGroup[]; onClose: () => void }) {
  const { t } = useTranslation();
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const scrimRef = useRef<HTMLDivElement | null>(null);
  useBackDismiss(true, onClose);
  // The page behind is inert while the sheet is open (the scrim still closes it). This comes before the focus
  // hook, so its undo runs before focus is handed back.
  useLayoutEffect(
    () => (sheetRef.current ? inertOutside(sheetRef.current, scrimRef.current ? [scrimRef.current] : []) : undefined),
    [],
  );
  // Focus goes to Close once, stays in the sheet and goes back to the chip; progress updates re-render the sheet
  // every half second, so focus must not be moved again on each one.
  useOverlayFocus(sheetRef, { onEscape: onClose, initialFocus: ".is-cancel" });
  return createPortal(
    <>
      <div ref={scrimRef} className="ovm-action-sheet-scrim" aria-hidden="true" onClick={onClose} />
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-label={t("ui.backgroundWork.title")}
        className="ovm-action-sheet"
      >
        <div className="ovm-action-sheet__group">
          <div className="ovm-action-sheet__head">
            <strong>{t("ui.backgroundWork.title")}</strong>
          </div>
          <div className="ov-bgwork__sheet-body">
            <JobList groups={groups} onDone={onClose} />
          </div>
        </div>
        <div className="ovm-action-sheet__group">
          <button type="button" className="is-cancel" onClick={onClose}>
            {t("ui.backgroundWork.close")}
          </button>
        </div>
      </div>
    </>,
    document.body,
  );
}

export function BackgroundWorkButton({ touch = false }: { touch?: boolean }) {
  const { t } = useTranslation();
  const allJobs = useBackgroundWork();
  const activeChatId = useChatStore((state) => state.activeChatId);
  const chatOnScreen = useUIStore((state) => !state.hasAnyDetailOpen());
  const jobs = allJobs.filter(
    (job) => !(chatOnScreen && job.chatId && job.chatId === activeChatId && SHOWN_IN_CHAT.has(job.kind)),
  );
  const groups = groupJobs(jobs);
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement | null>(null);
  // Nothing running: the list closes with the chip.
  const shown = jobs.length > 0;
  useEffect(() => {
    if (!shown) setOpen(false);
  }, [shown]);
  if (!shown) return null;
  const label = t("ui.backgroundWork.chipLabel", { count: groups.length });
  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        data-component="TopBar.BackgroundWork"
        className={cn(touch ? "ovm-icon-btn ov-bgwork-chip is-touch" : "ov-bgwork-chip", open && "is-on")}
        aria-expanded={open}
        aria-label={label}
        title={label}
        onClick={() => setOpen(!open)}
      >
        <span className="ov-bgwork-chip__ring" aria-hidden="true" />
        {touch ? (
          <span className="ov-bgwork-chip__badge" aria-hidden="true">
            {groups.length}
          </span>
        ) : (
          <span aria-hidden="true">{t("ui.backgroundWork.chip", { count: groups.length })}</span>
        )}
      </button>
      {touch ? (
        open ? (
          <JobSheet groups={groups} onClose={() => setOpen(false)} />
        ) : null
      ) : (
        <Popover
          open={open}
          onClose={() => setOpen(false)}
          anchorRef={anchorRef}
          align="end"
          role="dialog"
          aria-label={t("ui.backgroundWork.title")}
          className="ov-bgwork__popover"
        >
          <p className="ov-bgwork__title">{t("ui.backgroundWork.title")}</p>
          <JobList groups={groups} onDone={() => setOpen(false)} />
        </Popover>
      )}
    </>
  );
}
