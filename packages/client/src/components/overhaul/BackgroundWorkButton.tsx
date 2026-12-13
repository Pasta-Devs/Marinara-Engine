// ──────────────────────────────────────────────
// Top bar: "Working · 2" while the Engine does work nobody is waiting on
//
// Reading pictures with the Embeddings model, model downloads, memory upkeep after a reply: they use the computer
// while the person does something else, so the Engine can feel slow for no reason they can see (owner, Dec 13).
// The chip shows only while something runs; pressed, it lists each job with what it uses and how far it is, with
// Pause where the job can pause. A popover on a computer, an action sheet on a phone.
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

const KIND_KEY: Record<BackgroundWorkItem["kind"], string> = {
  "background-pictures": "ui.backgroundWork.kind.backgroundPictures",
  "sticker-pictures": "ui.backgroundWork.kind.stickerPictures",
  "asset-pictures": "ui.backgroundWork.kind.assetPictures",
  "file-pages": "ui.backgroundWork.kind.filePages",
  "lorebook-vectors": "ui.backgroundWork.kind.lorebookVectors",
  "memory-upkeep": "ui.backgroundWork.kind.memoryUpkeep",
  download: "ui.backgroundWork.kind.download",
};

function megabytes(bytes: number) {
  return (bytes / 1_000_000).toFixed(bytes >= 10_000_000 ? 0 : 1);
}

function JobRow({ job, onDone }: { job: BackgroundWorkItem; onDone: () => void }) {
  const { t } = useTranslation();
  const counted = typeof job.done === "number" && typeof job.total === "number" && job.total > 0;
  const progress = counted
    ? job.kind === "download"
      ? t("ui.backgroundWork.megabytes", { done: megabytes(job.done!), total: megabytes(job.total!) })
      : t("ui.backgroundWork.count", { done: job.done, total: job.total })
    : null;
  const open =
    job.kind === "background-pictures"
      ? () => openLibrarySection("backgrounds")
      : job.kind === "memory-upkeep" && job.chatId
        ? () => openChatAtMessage(job.chatId!)
        : null;
  const details = [job.label, job.using].filter(Boolean).join(" · ");
  return (
    <div className="ov-bgwork__job" data-kind={job.kind}>
      <div className="ov-bgwork__line">
        <strong>{t(KIND_KEY[job.kind])}</strong>
        {progress ? <span className="ov-bgwork__count">{progress}</span> : null}
      </div>
      {counted ? (
        <div
          className="ov-bgwork__bar"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={job.total}
          aria-valuenow={job.done}
          aria-label={t(KIND_KEY[job.kind])}
        >
          <span style={{ width: `${Math.min(100, (job.done! / job.total!) * 100)}%` }} />
        </div>
      ) : (
        <div className="ov-bgwork__bar is-busy" aria-hidden="true">
          <span />
        </div>
      )}
      {details || job.canPause || open ? (
        <div className="ov-bgwork__line ov-bgwork__foot">
          <span className="ov-bgwork__details">{details}</span>
          <span className="ov-bgwork__actions">
            {job.canPause ? (
              <button
                type="button"
                className="ov-btn ov-btn--sm"
                onClick={() =>
                  void pauseBackgroundWork(job.id).catch(() => toast.error(t("ui.backgroundWork.pauseFailed")))
                }
              >
                {t("ui.backgroundWork.pause")}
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

function JobList({ jobs, onDone }: { jobs: BackgroundWorkItem[]; onDone: () => void }) {
  return (
    <div className="ov-bgwork__list">
      {jobs.map((job) => (
        <JobRow key={job.id} job={job} onDone={onDone} />
      ))}
    </div>
  );
}

function JobSheet({ jobs, onClose }: { jobs: BackgroundWorkItem[]; onClose: () => void }) {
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
            <JobList jobs={jobs} onDone={onClose} />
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
  const jobs = useBackgroundWork();
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement | null>(null);
  // Nothing running: the list closes with the chip.
  const shown = jobs.length > 0;
  useEffect(() => {
    if (!shown) setOpen(false);
  }, [shown]);
  if (!shown) return null;
  const label = t("ui.backgroundWork.chipLabel", { count: jobs.length });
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
            {jobs.length}
          </span>
        ) : (
          <span aria-hidden="true">{t("ui.backgroundWork.chip", { count: jobs.length })}</span>
        )}
      </button>
      {touch ? (
        open ? (
          <JobSheet jobs={jobs} onClose={() => setOpen(false)} />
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
          <JobList jobs={jobs} onDone={() => setOpen(false)} />
        </Popover>
      )}
    </>
  );
}
