import { useEffect, useRef, useState } from "react";
import { ExternalLink } from "lucide-react";
import { useTranslation } from "react-i18next";
import { isInPhoneApp } from "../../lib/phone-app";
import { cn } from "../../lib/utils";
import { Modal } from "../ui/Modal";
import { SHEET_BUTTON_PRIMARY, SHEET_BUTTON_SECONDARY } from "../ui/neutral-surface-styles";

declare global {
  /** Quits the desktop app after a click (desktop/preload.cjs). Not there anywhere else. */
  var marinaraQuit: (() => void) | undefined;
}

const TITLE_ID = "first-start-terms-title";
/** In sessionStorage after a No: a reload does not ask again, and the app does once it was closed and opened. */
const REFUSED_KEY = "marinara-first-start-refused";
const TITLES = {
  age: "onboarding.terms.age.title",
  terms: "onboarding.terms.title",
  adultsOnly: "onboarding.terms.adultsOnly.title",
} as const;
const POINTS = ["adults", "ai", "yours", "data", "forbidden"] as const;
const LINKS = [
  ["onboarding.terms.link", "https://marinaraengine.net/terms/"],
  ["settings.updates.privacyPolicy", "https://marinaraengine.net/privacy-policy/"],
] as const;

function wasRefused(): boolean {
  try {
    return sessionStorage.getItem(REFUSED_KEY) !== null;
  } catch {
    return false;
  }
}

/**
 * The first screen of all: whether the person is 18 or older, then the terms of use in short. A No quits the desktop app.
 * No page can close its browser's tab or an app on a phone, so there the last screen says that the person can. The phone
 * apps show the same as their own first screen (mobile/connect/first-start.mjs); a change of the words belongs in both.
 */
export function FirstStartTermsScreen({
  ask,
  onAdult,
  onAccept,
}: {
  ask: "age" | "terms";
  onAdult: () => void;
  onAccept: () => void;
}) {
  const { t } = useTranslation();
  const [refused, setRefused] = useState(wasRefused);
  const step = ask === "age" && refused ? "adultsOnly" : ask;
  const titleRef = useRef<HTMLHeadingElement>(null);
  const openedAt = useRef<string>(step);

  // The button that had the focus is gone: a screen reader goes on at the new title.
  useEffect(() => {
    if (step !== openedAt.current) titleRef.current?.focus();
  }, [step]);

  const refuse = () => {
    try {
      sessionStorage.setItem(REFUSED_KEY, "1");
    } catch {
      // Blocked: the answer holds until the page is left.
    }
    setRefused(true);
    globalThis.marinaraQuit?.();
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
      // Not a button, so that Enter and Space choose nothing by themselves.
      initialFocusRef={titleRef}
      footer={
        step === "age" ? (
          <>
            {(["yes", "no"] as const).map((answer) => (
              <button
                key={answer}
                type="button"
                data-answer={answer}
                onClick={answer === "yes" ? onAdult : refuse}
                className={cn(SHEET_BUTTON_SECONDARY, "min-h-11 min-w-24")}
              >
                {t(`onboarding.terms.age.${answer}`)}
              </button>
            ))}
          </>
        ) : (
          step === "terms" && (
            <button
              type="button"
              data-answer="accept"
              onClick={onAccept}
              className={cn(SHEET_BUTTON_PRIMARY, "min-h-11")}
            >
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
      {step === "adultsOnly" && (
        <p className="mt-2 text-sm leading-relaxed">
          {t(`onboarding.terms.adultsOnly.${isInPhoneApp() || globalThis.marinaraQuit ? "closeApp" : "closePage"}`)}
        </p>
      )}
    </Modal>
  );
}
