import { useRef, useState, type KeyboardEvent } from "react";
import { Languages } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useSelectUILanguage } from "../../hooks/use-ui-languages";
import { matchDeviceLanguage } from "../../lib/first-start-language";
import { cn } from "../../lib/utils";
import { activateLocale } from "../../localization/i18n";
import { APP_LANGUAGE_OPTIONS } from "../../localization/locale-loader";
import { DEFAULT_APP_LANGUAGE } from "../../localization/locale-types";
import { useUIStore } from "../../stores/ui.store";
import { Modal } from "../ui/Modal";
import { SHEET_BUTTON_PRIMARY, SHEET_BUTTON_SECONDARY } from "../ui/neutral-surface-styles";
import { Spinner } from "../ui/Spinner";

const TITLE_ID = "first-start-language-title";
/** After this long, a language that is still on its way can be left for English. */
const SLOW_AFTER_MS = 5_000;

/** The language saved already, else the first of the device's languages that the app has, else English. */
function suggestLanguage(saved: string): string {
  if (saved !== DEFAULT_APP_LANGUAGE) return saved;
  const available = APP_LANGUAGE_OPTIONS.map((option) => option.id);
  return matchDeviceLanguage(navigator.languages, available) ?? DEFAULT_APP_LANGUAGE;
}

/** A new install's first screen, before the tour (#11696): the interface's language, asked once. */
export function FirstStartLanguageScreen() {
  const { t } = useTranslation();
  const finish = useUIStore((state) => state.finishFirstStartLanguage);
  const { selectLanguage, downloading } = useSelectUILanguage();
  const [selected, setSelected] = useState(() => suggestLanguage(useUIStore.getState().language));
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const attemptRef = useRef<AbortController | null>(null);
  const checkedRef = useRef<HTMLInputElement>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const englishRef = useRef<HTMLButtonElement>(null);

  const goOn = async (language: string) => {
    // English needs nothing from the network, so it also ends an attempt that takes too long.
    if (attemptRef.current && language !== DEFAULT_APP_LANGUAGE) return;
    attemptRef.current?.abort();
    const attempt = new AbortController();
    attemptRef.current = attempt;
    setBusy(true);
    setFailed(false);
    setSlow(false);
    const slowTimer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    try {
      // A pack that cannot be used leaves English active. One that was installed already is waited for here, so the
      // tour opens in it.
      const active = await selectLanguage(language, false, attempt.signal);
      if (active !== language || (await activateLocale(language)) !== language) {
        throw new Error(`The language pack for ${language} is not usable`);
      }
      if (!attempt.signal.aborted) finish();
    } catch (error) {
      if (attempt.signal.aborted) return;
      console.warn("[localization] Could not start in the chosen language", error);
      setFailed(true);
    } finally {
      clearTimeout(slowTimer);
      if (attemptRef.current === attempt) {
        attemptRef.current = null;
        setBusy(false);
        setSlow(false);
      }
    }
  };

  /**
   * Tab goes round between the chosen language and the buttons. The dialog's own ring would stop at any radio, and
   * Safari leaves buttons out unless a person has turned them on.
   */
  const moveFocus = (event: KeyboardEvent) => {
    if (event.key !== "Tab") return;
    event.preventDefault();
    const stops = [checkedRef, primaryRef, englishRef].flatMap((ref) =>
      ref.current && !ref.current.disabled ? ref.current : [],
    );
    // A screen reader can focus a language that is not chosen: Tab goes on from there as from the chosen one.
    const at = Math.max(
      0,
      stops.findIndex((stop) => stop === document.activeElement),
    );
    stops.at((at + (event.shiftKey ? -1 : 1)) % stops.length)?.focus();
  };

  return (
    <Modal
      open
      onClose={() => {}}
      closeDisabled
      hideHeader
      title={t("onboarding.language.title")}
      labelledBy={TITLE_ID}
      dataComponent="FirstStartLanguage"
      width="max-w-3xl"
      backdrop="none"
      initialFocusRef={checkedRef}
      footer={
        <>
          <button
            ref={primaryRef}
            type="button"
            aria-disabled={busy}
            onClick={() => void goOn(selected)}
            onKeyDown={moveFocus}
            className={cn(SHEET_BUTTON_PRIMARY, "min-h-11", busy && "cursor-wait opacity-60 hover:opacity-60")}
          >
            {busy && <Spinner size="sm" />}
            {t(
              downloading
                ? "settings.application.language.downloading"
                : failed
                  ? "onboarding.language.tryAgain"
                  : "onboarding.language.continue",
            )}
          </button>
          {(failed || slow) && (
            <button
              ref={englishRef}
              type="button"
              onClick={() => void goOn(DEFAULT_APP_LANGUAGE)}
              onKeyDown={moveFocus}
              className={cn(SHEET_BUTTON_SECONDARY, "min-h-11")}
            >
              {t("onboarding.language.continueInEnglish")}
            </button>
          )}
        </>
      }
    >
      <h2
        id={TITLE_ID}
        className="flex items-center gap-2 text-base font-semibold text-[var(--marinara-chat-chrome-panel-title)]"
      >
        <Languages size="1.125rem" aria-hidden />
        {t("onboarding.language.title")}
      </h2>
      <div
        role="radiogroup"
        aria-label={t("settings.application.language.label")}
        aria-describedby="first-start-language-note"
        onKeyDown={moveFocus}
        className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4"
      >
        {APP_LANGUAGE_OPTIONS.map((option) => (
          <label
            key={option.id}
            className={cn(
              "flex min-h-11 min-w-0 cursor-pointer touch-manipulation items-center gap-2 rounded-lg border px-2.5 py-1.5 text-sm transition-colors has-[:disabled]:cursor-wait has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--ring)]",
              option.id === selected
                ? "border-[var(--primary)] bg-[var(--primary)]/10 font-medium"
                : "border-[var(--border)] hover:bg-[var(--accent)]",
            )}
          >
            <input
              ref={option.id === selected ? checkedRef : undefined}
              type="radio"
              name="first-start-language"
              value={option.id}
              checked={option.id === selected}
              disabled={busy}
              onChange={() => {
                setSelected(option.id);
                setFailed(false);
              }}
              className="shrink-0 accent-[var(--primary)]"
            />
            <span lang={option.id} dir="auto" className="min-w-0 break-words">
              {option.label}
            </span>
          </label>
        ))}
      </div>
      <p
        id="first-start-language-note"
        className="mt-3 text-xs leading-relaxed text-[var(--marinara-chat-chrome-panel-muted)]"
      >
        {t("onboarding.language.note")}
      </p>
      {failed && (
        <p
          ref={(message) => message?.scrollIntoView({ block: "nearest" })}
          role="alert"
          className="mt-2 scroll-mb-4 text-xs leading-relaxed text-[var(--destructive)]"
        >
          {t("onboarding.language.failed", {
            language: APP_LANGUAGE_OPTIONS.find((option) => option.id === selected)?.label ?? selected,
          })}
        </p>
      )}
      <p role="status" className="sr-only">
        {downloading ? t("settings.application.language.downloading") : ""}
      </p>
    </Modal>
  );
}
