import { useEffect, useRef, useState } from "react";
import { Cpu, ExternalLink, Lock, PenLine, ShieldAlert, UserCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { keepRefusal, wasRefused } from "../../hooks/use-first-start-terms";
import { isInPhoneApp } from "../../lib/phone-app";
import { cn } from "../../lib/utils";
import { MarinaraWordmark } from "../ui/MarinaraWordmark";
import { Modal } from "../ui/Modal";
import { SHEET_BUTTON_PRIMARY, SHEET_BUTTON_SECONDARY } from "../ui/neutral-surface-styles";

declare global {
  /** Quits the desktop app after a click (desktop/preload.cjs). Not there anywhere else. */
  var marinaraQuit: (() => void) | undefined;
}

const TITLE_ID = "first-start-terms-title";
const TITLES = {
  age: "onboarding.terms.age.title",
  terms: "onboarding.terms.title",
  adultsOnly: "onboarding.terms.adultsOnly.title",
} as const;
const POINTS = [
  ["adults", UserCheck],
  ["ai", Cpu],
  ["yours", PenLine],
  ["data", Lock],
  ["forbidden", ShieldAlert],
] as const;
const LINKS = [
  ["onboarding.terms.link", "https://marinaraengine.net/terms/"],
  ["settings.updates.privacyPolicy", "https://marinaraengine.net/privacy-policy/"],
] as const;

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
    keepRefusal();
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
      width="max-w-md"
      backdrop="none"
      // Not a button, so that Enter and Space choose nothing by themselves.
      initialFocusRef={titleRef}
      // In the footer, so that it stays in view while the points scroll on a phone.
      footer={
        step === "terms" && (
          <button
            type="button"
            data-answer="accept"
            onClick={onAccept}
            className={cn(SHEET_BUTTON_PRIMARY, "min-h-12 w-full justify-center text-sm")}
          >
            {t("onboarding.terms.accept")}
          </button>
        )
      }
    >
      <div className="flex flex-col items-center pt-2 text-center">
        <img src="/logo.png" alt="" className="h-24 w-auto object-contain max-sm:h-16" />
        <MarinaraWordmark className="mt-2 text-3xl max-sm:text-2xl" />
        <h2
          id={TITLE_ID}
          ref={titleRef}
          tabIndex={-1}
          className="mt-4 text-lg font-bold text-[var(--marinara-chat-chrome-panel-title)] focus-visible:outline-none"
        >
          {t(TITLES[step])}
        </h2>
      </div>
      {step === "age" && (
        // Two equal buttons: neither answer is the suggested one.
        <div className="mt-4 grid grid-cols-2 gap-3 pb-1">
          {(["no", "yes"] as const).map((answer) => (
            <button
              key={answer}
              type="button"
              data-answer={answer}
              onClick={answer === "yes" ? onAdult : refuse}
              className={cn(SHEET_BUTTON_SECONDARY, "min-h-12 justify-center text-sm")}
            >
              {t(`onboarding.terms.age.${answer}`)}
            </button>
          ))}
        </div>
      )}
      {step === "terms" && (
        <div className="mt-4 text-sm leading-relaxed">
          <ul className="space-y-3">
            {POINTS.map(([point, Icon]) => (
              <li key={point} className="flex gap-3">
                <Icon size="1.125rem" className="mt-0.5 shrink-0 text-[var(--primary)]" aria-hidden />
                <span>{t(`onboarding.terms.points.${point}`)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-center text-[var(--muted-foreground)]">{t("onboarding.terms.agree")}</p>
          <p className="flex flex-wrap justify-center gap-x-5">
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
        <p className="mt-3 text-center text-sm leading-relaxed">
          {t(`onboarding.terms.adultsOnly.${isInPhoneApp() || globalThis.marinaraQuit ? "closeApp" : "closePage"}`)}
        </p>
      )}
    </Modal>
  );
}
