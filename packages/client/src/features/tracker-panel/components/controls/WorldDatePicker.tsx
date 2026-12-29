import { useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { useTranslation } from "react-i18next";
import { Button } from "../../../../components/ui/Button";
import { Input } from "../../../../components/ui/Input";
import { Popover } from "../../../../components/ui/Popover";
import { FINE_POINTER_QUERY, matchesMediaQuery } from "../../../../hooks/use-match-media";
import { cn } from "../../../../lib/utils";
import { formatWorldDate, getWorldDatePickerDay } from "../../../../lib/world-state-helpers";
import { useTrackerLockContext } from "../TrackerLockContext";

/**
 * The calendar icon beside the World State date, which opens a date picker. Only its button (or Enter) saves: a
 * browser sends no change when the day already set is chosen again, which is how a wrong weekday gets corrected, and
 * iOS may set today by itself when its calendar opens.
 */
export function WorldDatePicker({
  date,
  onSave,
  className,
  children,
}: {
  date: string;
  onSave: (date: string) => void;
  /** Places the icon and sizes its press area. */
  className?: string;
  /** The calendar icon. */
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const { lockMode } = useTrackerLockContext();
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState("");
  const iconRef = useRef<HTMLButtonElement>(null);
  const fieldRef = useRef<HTMLInputElement>(null);
  const saveRef = useRef<HTMLButtonElement>(null);
  const label = t("ui.trackerPanel.worlddatepicker.chooseDate");
  const text = formatWorldDate(day);
  const boxClass = cn("flex items-center justify-center", className);

  if (lockMode) return <span className={cn(boxClass, "pointer-events-none")}>{children}</span>;

  const openPicker = () => {
    flushSync(() => {
      setDay(getWorldDatePickerDay(date));
      setOpen(true);
    });
    // A computer's calendar opens at once. On a touch screen it would cover the picker, so there the field opens it.
    if (!matchesMediaQuery(FINE_POINTER_QUERY)) return;
    try {
      fieldRef.current?.showPicker();
    } catch {
      // Not in this browser or frame: a click on the field opens the calendar.
    }
  };

  return (
    <>
      <button
        ref={iconRef}
        type="button"
        onClick={() => (open ? setOpen(false) : openPicker())}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={label}
        className={cn(
          boxClass,
          "rounded-sm transition-colors before:absolute before:content-[''] hover:bg-[var(--accent)]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--primary)]/60",
        )}
      >
        {children}
      </button>
      <Popover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={iconRef}
        // Focusing the field would open the calendar on an iPhone.
        initialFocusRef={matchesMediaQuery(FINE_POINTER_QUERY) ? fieldRef : saveRef}
        role="dialog"
        aria-label={label}
        // No fade-in: the browser places its calendar once, by where the field is when it opens.
        className="w-64 animate-none! p-3"
      >
        <form
          className="flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (text !== date) onSave(text);
            setOpen(false);
          }}
        >
          <Input
            ref={fieldRef}
            type="date"
            max="9999-12-31"
            value={day}
            onChange={(event) => setDay(event.target.value)}
            aria-label={t("ui.agents.tooleditor.date")}
            className="w-full min-w-0 px-3 text-sm pointer-coarse:min-h-11"
          />
          <output lang="en" dir="ltr" className="min-h-4 text-center text-xs">
            {text}
          </output>
          <Button
            ref={saveRef}
            type="submit"
            variant="primary"
            disabled={!text}
            className="w-full text-xs pointer-coarse:min-h-11"
          >
            {t("ui.trackerPanel.worlddatetimetile.setDate")}
          </Button>
        </form>
      </Popover>
    </>
  );
}
