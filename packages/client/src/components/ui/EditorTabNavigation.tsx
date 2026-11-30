import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/utils";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";

export type EditorTabItem<T extends string> = {
  id: T;
  label: string;
  icon: LucideIcon;
  /** Heading the side list (`EditorShell`) shows above consecutive items that share it. */
  group?: string;
};

export function EditorTabNavigation<T extends string>({
  tabs,
  activeId,
  onChange,
  getBadge,
  className,
  switcher = false,
}: {
  tabs: readonly EditorTabItem<T>[];
  activeId: T;
  onChange: (id: T) => void;
  getBadge?: (id: T) => string | number | null;
  className?: string;
  /** The phone layout of `EditorShell`: only the section menu, whose button also shows the active section's badge
   *  and its position. The row of tabs is left to the header editors that have no side list. */
  switcher?: boolean;
}) {
  const { t } = useTranslation();
  const localize = useLocalizedUiText();
  const navigationLabel = t("editor.navigation.sections");
  const compactMenuId = useId();
  const compactMenuRef = useRef<HTMLDivElement>(null);
  const compactMenuButtonRef = useRef<HTMLButtonElement>(null);
  const [compactMenuOpen, setCompactMenuOpen] = useState(false);
  const activeTab = tabs.find((tab) => tab.id === activeId) ?? tabs[0];
  const ActiveIcon = activeTab?.icon;
  const activeBadge = activeTab ? getBadge?.(activeTab.id) : null;

  useEffect(() => {
    if (!compactMenuOpen) return;
    const focusFrame = window.requestAnimationFrame(() => {
      compactMenuRef.current?.querySelector<HTMLButtonElement>('[role="menuitemradio"][aria-checked="true"]')?.focus();
    });
    const closeOnOutsidePress = (event: PointerEvent) => {
      if (!compactMenuRef.current?.contains(event.target as Node)) setCompactMenuOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setCompactMenuOpen(false);
        compactMenuButtonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", closeOnOutsidePress);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener("pointerdown", closeOnOutsidePress);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [compactMenuOpen]);

  return (
    <div className={cn("mari-editor-navigation min-w-0", switcher && "mari-editor-navigation--switcher", className)}>
      {/* Equal columns: every section is as wide as the widest label, so the bar reads as one row. */}
      {!switcher && (
        <nav
          aria-label={navigationLabel}
          className="mari-editor-navigation-tabs grid min-w-0 auto-cols-fr grid-flow-col items-center gap-1"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeId === tab.id;
            const badge = getBadge?.(tab.id);
            return (
              <button
                type="button"
                aria-label={localize(tab.label)}
                title={localize(tab.label)}
                aria-current={active ? "page" : undefined}
                data-active={active ? "true" : undefined}
                key={tab.id}
                onClick={() => onChange(tab.id)}
                className="mari-editor-action mari-editor-tab flex min-w-0 shrink items-center justify-center whitespace-nowrap px-2.5 text-center"
              >
                <Icon size="1rem" className="shrink-0" />
                <span className="mari-editor-tab-label min-w-0 truncate">{localize(tab.label)}</span>
                {badge != null && <span className="mari-editor-tab-badge ml-0.5">{badge}</span>}
              </button>
            );
          })}
        </nav>
      )}

      <div ref={compactMenuRef} className="mari-editor-navigation-compact relative">
        <button
          ref={compactMenuButtonRef}
          type="button"
          aria-label={navigationLabel}
          aria-haspopup="menu"
          aria-expanded={compactMenuOpen}
          aria-controls={compactMenuId}
          onClick={() => setCompactMenuOpen((open) => !open)}
          className="mari-editor-action mari-editor-navigation-select flex w-full min-w-0 items-center gap-1 px-2 text-xs font-medium"
        >
          {switcher && ActiveIcon && (
            <ActiveIcon aria-hidden="true" size="1rem" className="mari-editor-navigation-icon shrink-0" />
          )}
          <span className={cn("min-w-0 truncate text-left", switcher ? "font-semibold" : "flex-1")}>
            {activeTab ? localize(activeTab.label) : ""}
          </span>
          {switcher && (
            <>
              <span className="mari-editor-navigation-status min-w-0 flex-1 truncate text-left">
                {activeBadge ?? ""}
              </span>
              <span className="mari-editor-navigation-position shrink-0">
                {t("editor.sections.position", {
                  current: activeTab ? tabs.indexOf(activeTab) + 1 : 0,
                  total: tabs.length,
                })}
              </span>
            </>
          )}
          <ChevronDown
            aria-hidden="true"
            size="0.875rem"
            className={`shrink-0 text-[var(--marinara-editor-muted)] transition-transform ${compactMenuOpen ? "rotate-180" : ""}`}
          />
        </button>
        {compactMenuOpen && (
          <div
            id={compactMenuId}
            role="menu"
            aria-label={navigationLabel}
            onKeyDown={(event) => {
              if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
              event.preventDefault();
              const items = Array.from(
                compactMenuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? [],
              );
              const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);
              const direction = event.key === "ArrowDown" ? 1 : -1;
              items[(currentIndex + direction + items.length) % items.length]?.focus();
            }}
            className="mari-editor-navigation-menu absolute left-0 top-full z-50 mt-1 w-max min-w-full max-w-[min(16rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl border p-1 shadow-xl"
          >
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeId === tab.id;
              const badge = getBadge?.(tab.id);
              return (
                <button
                  type="button"
                  role="menuitemradio"
                  aria-label={localize(tab.label)}
                  aria-checked={active}
                  key={tab.id}
                  onClick={() => {
                    onChange(tab.id);
                    setCompactMenuOpen(false);
                    compactMenuButtonRef.current?.focus();
                  }}
                  className="mari-editor-navigation-menu-item flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium"
                >
                  {switcher && <Icon aria-hidden="true" size="1rem" className="mari-editor-navigation-icon shrink-0" />}
                  <span className="min-w-0 flex-1 truncate">{localize(tab.label)}</span>
                  {badge != null && <span className="mari-editor-tab-badge">{badge}</span>}
                  <Check size="0.75rem" className={active ? "opacity-100" : "opacity-0"} />
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
