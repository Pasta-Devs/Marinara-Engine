import { useId } from "react";
import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useAppIcon } from "../../../lib/app-icon";
import { resolveClientOs } from "../../../lib/support-diagnostics";
import { SETTINGS_HINT_CLASS } from "./SettingControls";

/** scripts/art/build-app-icons.mjs makes the pictures. */
const PICTURES = import.meta.glob<string>("../../../assets/app-icons/*.webp", {
  eager: true,
  query: "?url",
  import: "default",
});

/** By the name the apps know each one by, the app's first icon first. */
const ICONS = [
  ["Default", "settings.appearance.appIcon.default"],
  ["MariMidnight", "settings.appearance.appIcon.midnight"],
  ["MariMarinara", "settings.appearance.appIcon.marinara"],
  ["MariPesto", "settings.appearance.appIcon.pesto"],
  ["MariCarbonara", "settings.appearance.appIcon.carbonara"],
  ["MariBeetroot", "settings.appearance.appIcon.beetroot"],
  ["MariSquidInk", "settings.appearance.appIcon.squidInk"],
] as const;

/** Where the system does not show the chosen icon everywhere, or not at once. An iPhone does. */
function noteKey() {
  const system = resolveClientOs(navigator.userAgent, navigator.platform, navigator.maxTouchPoints);
  if (system.startsWith("Android")) return "settings.appearance.appIcon.note.android";
  if (system.startsWith("Windows")) return "settings.appearance.appIcon.note.windows";
  if (system.startsWith("macOS")) return "settings.appearance.appIcon.note.macos";
  return system === "Linux" ? "settings.appearance.appIcon.note.linux" : null;
}

/** App icon: only where the app that shows this page can change it. */
export function AppIconSetting({ anchorId }: { anchorId: string }) {
  const { t } = useTranslation();
  const titleId = useId();
  const current = useAppIcon();
  if (!current) return null;
  const known = globalThis.marinaraAppIcon!.icons();
  const note = noteKey();
  return (
    <div id={anchorId} className="flex scroll-mt-3 flex-col gap-2">
      <span id={titleId} className="text-xs font-medium">
        {t("settings.appearance.appIcon.title")}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={titleId}
        className="grid grid-cols-[repeat(auto-fill,minmax(4.75rem,1fr))] gap-2"
      >
        {ICONS.filter(([name]) => known.includes(name)).map(([name, labelKey]) => (
          <label
            key={name}
            className="relative flex min-h-11 cursor-pointer flex-col items-center gap-1.5 rounded-lg p-2 text-center text-[0.6875rem] ring-1 ring-[var(--border)] transition-shadow hover:bg-[var(--accent)] has-checked:ring-2 has-checked:ring-[var(--primary)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-[var(--ring)]"
          >
            <input
              type="radio"
              name="marinara-app-icon"
              value={name}
              checked={current === name}
              onChange={() => globalThis.marinaraAppIcon?.choose(name)}
              className="peer sr-only"
            />
            <img
              src={PICTURES[`../../../assets/app-icons/${name}.webp`]}
              alt=""
              className="size-12 rounded-[22%] shadow-sm"
            />
            <span className="max-w-full [overflow-wrap:anywhere]">{t(labelKey)}</span>
            <span
              aria-hidden
              className="absolute right-1 top-1 hidden size-4 items-center justify-center rounded-full bg-[var(--primary)] text-[var(--primary-foreground)] peer-checked:flex"
            >
              <Check size="0.75rem" strokeWidth={3} />
            </span>
          </label>
        ))}
      </div>
      {note && <p className={SETTINGS_HINT_CLASS}>{t(note)}</p>}
      <p className={SETTINGS_HINT_CLASS}>{t("settings.appearance.appIcon.credit")}</p>
    </div>
  );
}
