import { useEffect, useRef, useState, type FormEvent } from "react";
import { ExternalLink } from "lucide-react";
import { useTranslation } from "react-i18next";
import { birthPartOrder, isAdult, type BirthPart } from "../../lib/first-start-terms";
import { cn } from "../../lib/utils";
import { Input } from "../ui/Input";
import { Modal } from "../ui/Modal";
import { SHEET_BUTTON_PRIMARY } from "../ui/neutral-surface-styles";

const TITLE_ID = "first-start-terms-title";
const NOTE_ID = "first-start-terms-note";
const ERROR_ID = "first-start-terms-error";
const FORM_ID = "first-start-terms-birth";
/** In sessionStorage: a reload does not ask again, and the app does once it was closed and opened. */
const TOO_YOUNG_KEY = "marinara-first-start-too-young";
const TITLES = {
  birth: "onboarding.terms.birth.title",
  terms: "onboarding.terms.title",
  tooYoung: "onboarding.terms.tooYoung.title",
} as const;
const POINTS = ["adults", "ai", "yours", "data", "forbidden"] as const;
const LINKS = [
  ["onboarding.terms.link", "https://marinaraengine.net/terms/"],
  ["settings.updates.privacyPolicy", "https://marinaraengine.net/privacy-policy/"],
] as const;

function wasTooYoung(): boolean {
  try {
    return sessionStorage.getItem(TOO_YOUNG_KEY) !== null;
  } catch {
    return false;
  }
}

/**
 * The first screen of all, once per install: the date of birth, then the terms of use in short. The phone apps show the
 * same as their own first screen (mobile/connect/first-start.mjs); a change of the words belongs in both.
 */
export function FirstStartTermsScreen({ onAccept }: { onAccept: () => void }) {
  const { t } = useTranslation();
  const [step, setStep] = useState<keyof typeof TITLES>(() => (wasTooYoung() ? "tooYoung" : "birth"));
  const [failed, setFailed] = useState(false);
  const [order] = useState(() => birthPartOrder());
  const titleRef = useRef<HTMLHeadingElement>(null);
  const firstFieldRef = useRef<HTMLInputElement>(null);
  const openedAt = useRef(step);

  // The button that had the focus is gone: a screen reader goes on at the new title.
  useEffect(() => {
    if (step !== openedAt.current) titleRef.current?.focus();
  }, [step]);

  const checkBirth = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const typed = new FormData(event.currentTarget);
    const read = (part: BirthPart) => String(typed.get(part) ?? "");
    const adult = isAdult({ day: read("day"), month: read("month"), year: read("year") });
    setFailed(adult === null);
    if (adult === null) {
      firstFieldRef.current?.focus();
      return;
    }
    if (!adult) {
      try {
        sessionStorage.setItem(TOO_YOUNG_KEY, "1");
      } catch {
        // Blocked: the answer holds until the page is left.
      }
    }
    setStep(adult ? "terms" : "tooYoung");
  };

  return (
    <Modal
      open
      onClose={() => {}}
      closeDisabled
      hideHeader
      title={t(TITLES[step])}
      labelledBy={TITLE_ID}
      dataComponent="FirstStartTerms"
      width="max-w-xl"
      backdrop="none"
      initialFocusRef={step === "birth" ? firstFieldRef : titleRef}
      footer={
        step === "birth" ? (
          <button key="birth" type="submit" form={FORM_ID} className={cn(SHEET_BUTTON_PRIMARY, "min-h-11")}>
            {t("onboarding.terms.birth.continue")}
          </button>
        ) : (
          step === "terms" && (
            <button key="terms" type="button" onClick={onAccept} className={cn(SHEET_BUTTON_PRIMARY, "min-h-11")}>
              {t("onboarding.terms.accept")}
            </button>
          )
        )
      }
    >
      <h2
        id={TITLE_ID}
        ref={titleRef}
        tabIndex={-1}
        className="text-base font-semibold text-[var(--marinara-chat-chrome-panel-title)] focus-visible:outline-none"
      >
        {t(TITLES[step])}
      </h2>
      {step === "birth" && (
        <form id={FORM_ID} noValidate autoComplete="off" onSubmit={checkBirth} className="mt-2">
          <p id={NOTE_ID} className="text-sm leading-relaxed">
            {t("onboarding.terms.birth.note")}
          </p>
          <div role="group" aria-labelledby={TITLE_ID} aria-describedby={NOTE_ID} className="mt-4 flex flex-wrap gap-3">
            {order.map((part, index) => (
              <label
                key={part}
                className={cn("min-w-[4.5rem] text-sm font-medium", part === "year" ? "grow-2" : "grow")}
              >
                {t(`onboarding.terms.birth.${part}`)}
                <Input
                  ref={index === 0 ? firstFieldRef : undefined}
                  name={part}
                  type="text"
                  inputMode="numeric"
                  // The browser would remember what was typed, too.
                  autoComplete="off"
                  maxLength={part === "year" ? 4 : 2}
                  size={4}
                  aria-invalid={failed || undefined}
                  aria-describedby={failed ? ERROR_ID : undefined}
                  className="mt-1.5 min-h-11 w-full text-center text-base"
                />
              </label>
            ))}
          </div>
          {failed && (
            <p id={ERROR_ID} role="alert" className="mt-3 text-sm leading-relaxed text-[var(--destructive)]">
              {t("onboarding.terms.birth.notADate")}
            </p>
          )}
        </form>
      )}
      {step === "terms" && (
        <div className="mt-2 text-sm leading-relaxed">
          <ul className="list-outside list-disc space-y-2 ps-5">
            {POINTS.map((point) => (
              <li key={point}>{t(`onboarding.terms.points.${point}`)}</li>
            ))}
          </ul>
          <p className="mt-3">{t("onboarding.terms.agree")}</p>
          <p className="mt-1 flex flex-wrap gap-x-5">
            {LINKS.map(([label, address]) => (
              <a
                key={address}
                href={address}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-1.5 text-[var(--primary)] underline"
              >
                {t(label)} <ExternalLink size="0.875rem" aria-hidden />
              </a>
            ))}
          </p>
        </div>
      )}
      {step === "tooYoung" && <p className="mt-2 text-sm leading-relaxed">{t("onboarding.terms.tooYoung.body")}</p>}
    </Modal>
  );
}
