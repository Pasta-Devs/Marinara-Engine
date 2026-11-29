// ──────────────────────────────────────────────
// Theme editor checks (theming round 2, batch 3)
//
// Under the CSS box: what the browser won't read (with line numbers, as you type), and what the
// chrome guard found in the preview or when you pressed Save.
// ──────────────────────────────────────────────
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { lintThemeCss, type CssLintIssue } from "../../../lib/theme-css-lint";
import { themeShowsInScheme, themeUnscopedSchemeColors } from "../../../lib/theme-css";
import { useUIStore } from "../../../stores/ui.store";
import type { ThemeGuardProblem } from "../../../lib/theme-safety";
import { problemText } from "../../layout/ThemeSafetyHost";
import { SETTINGS_BUTTON_CLASS } from "./SettingControls";

const LINT_DELAY_MS = 350;
const SHOWN_ISSUES = 8;

function useCssLint(css: string) {
  const [result, setResult] = useState<{ issues: CssLintIssue[]; schemeColors: string[] }>({
    issues: [],
    schemeColors: [],
  });
  useEffect(() => {
    const timer = window.setTimeout(
      () => setResult({ issues: lintThemeCss(css), schemeColors: themeUnscopedSchemeColors(css) }),
      LINT_DELAY_MS,
    );
    return () => window.clearTimeout(timer);
  }, [css]);
  return result;
}

type MadeFor = "dark" | "light" | "both" | undefined;

export function ThemeEditorChecks({
  css,
  madeFor,
  onMadeForChange,
  previewProblems,
  saveProblems,
  onSaveAnyway,
  onJumpToLine,
}: {
  css: string;
  /** Pictures and sharing details > Made for. */
  madeFor: MadeFor;
  onMadeForChange: (madeFor: MadeFor) => void;
  previewProblems: ThemeGuardProblem[];
  saveProblems: ThemeGuardProblem[];
  onSaveAnyway: () => void;
  onJumpToLine: (line: number) => void;
}) {
  const { t } = useTranslation();
  const { issues, schemeColors } = useCssLint(css);
  const scheme = useUIStore((s) => s.theme);
  const schemeName = (value: "dark" | "light") =>
    value === "light" ? t("theming.editor.madeForLight", "Light") : t("theming.editor.madeForDark", "Dark");
  // QC Nov 28 p3-H1: page colours set on :root land in Dark and Light alike, and in the other scheme they mix
  // with the app's own colours for it. Ask what the theme is made for; a one-scheme theme then stays off in the other.
  const askMadeFor = !madeFor && schemeColors.length > 0;
  const offHere = (madeFor === "dark" || madeFor === "light") && !themeShowsInScheme(madeFor, scheme);

  const lintText = (issue: CssLintIssue) => {
    const subject = issue.subject ?? "";
    switch (issue.code) {
      case "unclosed-block":
        return t("theming.lint.unclosedBlock", "This { is never closed with }.");
      case "extra-brace":
        return t("theming.lint.extraBrace", "This } has no { to close.");
      case "unclosed-comment":
        return t(
          "theming.lint.unclosedComment",
          "This comment is never closed with */. Everything after it is ignored.",
        );
      case "unclosed-string":
        return t("theming.lint.unclosedString", "A quote opened on this line is never closed.");
      case "bad-selector":
        return t(
          "theming.lint.badSelector",
          "The browser can't read the selector {{subject}}, so this rule is skipped.",
          {
            subject,
          },
        );
      case "missing-colon":
        return t("theming.lint.missingColon", "Expected property: value, found {{subject}}.", { subject });
      case "unknown-property":
        return t("theming.lint.unknownProperty", "{{subject}} isn't a CSS property this browser knows.", { subject });
      case "bad-value":
        return t("theming.lint.badValue", "The value for {{subject}} isn't valid, so it's skipped.", { subject });
      case "missing-semicolon":
        return t("theming.lint.missingSemicolon", "The {{subject}} line is missing a ; at its end.", { subject });
      case "hsl-triplet":
        return t(
          "theming.lint.hslTriplet",
          "{{subject}} needs a full color such as hsl(270 25% 8%) or #1b1530, not a bare triplet.",
          { subject },
        );
      case "fixed-pseudo-picture":
        return t(
          "theming.lint.fixedPseudoPicture",
          "{{subject}} lays a picture with position: fixed, which can reach over the sidebars or the top bar. Use position: absolute on its own element, or --mari-ambient or --mari-app-backdrop.",
          { subject },
        );
    }
  };

  const guard = saveProblems.length > 0 ? saveProblems : previewProblems;

  return (
    <div className="flex flex-col gap-2" data-theme-editor-checks="true">
      {guard.length > 0 && (
        <div
          role="alert"
          className="flex flex-col gap-1.5 rounded-lg bg-[var(--destructive)]/10 px-3 py-2 text-[0.6875rem] text-[var(--destructive)] ring-1 ring-[var(--destructive)]/30"
        >
          <p className="font-medium">
            {saveProblems.length > 0
              ? t(
                  "theming.editor.saveBlocked",
                  "Not saved: this CSS breaks a part every theme must leave in place. Themes can restyle these parts, but not hide, move or cover them.",
                )
              : t(
                  "theming.editor.previewPaused",
                  "Preview paused: this CSS hides, moves or covers the top bar or a sidebar. Themes can restyle them, but not remove them.",
                )}
          </p>
          <ul className="list-disc pl-4">
            {guard.map((problem, index) => (
              <li key={`${problem.area}-${problem.kind}-${index}`}>{problemText(t, problem)}</li>
            ))}
          </ul>
          {saveProblems.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={onSaveAnyway} className={SETTINGS_BUTTON_CLASS}>
                {t("theming.editor.saveAnyway", "Save anyway")}
              </button>
              <span className="text-[var(--muted-foreground)]">
                {t(
                  "theming.editor.saveAnywayHint",
                  "It is saved, but switched off whenever it breaks one of these parts.",
                )}
              </span>
            </div>
          )}
        </div>
      )}

      {askMadeFor || offHere ? (
        <div
          className="flex flex-col gap-1.5 rounded-lg bg-[var(--secondary)]/50 px-3 py-2 text-[0.6875rem] ring-1 ring-[var(--border)]"
          data-theme-editor-scheme=""
        >
          {offHere ? (
            <p className="text-[var(--muted-foreground)]">
              {t(
                "theming.editor.madeForOtherPreview",
                "Made for {{madeFor}}, so the preview is off while the app is {{scheme}}.",
                {
                  madeFor: schemeName(madeFor),
                  scheme: schemeName(scheme),
                },
              )}
            </p>
          ) : (
            <>
              <p className="text-[var(--muted-foreground)]">
                {t(
                  "theming.editor.schemeColorsBoth",
                  "{{tokens}} apply in Dark and Light alike. If this theme is made for one of them, say which, and it stays off in the other.",
                  { tokens: schemeColors.join(", ") },
                )}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <span>{t("theming.editor.madeFor", "Made for")}</span>
                {(["dark", "light", "both"] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={SETTINGS_BUTTON_CLASS}
                    onClick={() => onMadeForChange(value)}
                  >
                    {value === "both" ? t("theming.editor.madeForBoth", "Dark and Light") : schemeName(value)}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      ) : null}

      <div
        className="rounded-lg bg-[var(--secondary)]/50 px-3 py-2 text-[0.6875rem] ring-1 ring-[var(--border)]"
        aria-live="polite"
      >
        {issues.length === 0 ? (
          <p className="flex items-center gap-1.5 text-[var(--muted-foreground)]">
            <CheckCircle2 size="0.75rem" aria-hidden="true" />
            {t("theming.lint.clean", "No CSS problems found.")}
          </p>
        ) : (
          <>
            <p className="mb-1 flex items-center gap-1.5 font-medium text-[var(--foreground)]">
              <AlertTriangle size="0.75rem" className="text-[var(--mari-gauge-warn,#eab308)]" aria-hidden="true" />
              {t("theming.lint.count", "{{count}} CSS problems the browser will skip", { count: issues.length })}
            </p>
            <ul className="flex flex-col gap-0.5">
              {issues.slice(0, SHOWN_ISSUES).map((issue, index) => (
                <li key={`${issue.line}-${issue.code}-${index}`} className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => onJumpToLine(issue.line)}
                    className="shrink-0 font-mono text-[var(--primary)] underline-offset-2 hover:underline"
                  >
                    {t("theming.lint.line", "Line {{line}}", { line: issue.line })}
                  </button>
                  <span className="text-[var(--muted-foreground)]">{lintText(issue)}</span>
                </li>
              ))}
            </ul>
            {issues.length > SHOWN_ISSUES && (
              <p className="mt-1 text-[var(--muted-foreground)]">
                {t("theming.lint.more", "+{{count}} more", { count: issues.length - SHOWN_ISSUES })}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
