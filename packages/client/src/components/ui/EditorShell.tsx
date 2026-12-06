// ──────────────────────────────────────────────
// The frame of a full-page editor with sections: the header, an optional banner, a searchable side panel of grouped
// sections (a drawer behind a switcher on narrow editors) and the section on show.
// ──────────────────────────────────────────────
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type HTMLAttributes,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { ChevronDown, Search, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/utils";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import { EditorHeader } from "./EditorHeader";
import { useEditorTabLabel, type EditorTabItem } from "./EditorTabNavigation";
import { HelpTooltip } from "./HelpTooltip";

/** A section's status: a count or short text, red with `tone: "bad"`. */
export type EditorSectionStatus = { text: string; tone?: "bad" } | string | number | null;

type EditorHeaderProps = ComponentProps<typeof EditorHeader>;

interface EditorShellProps<T extends string> extends Pick<
  EditorHeaderProps,
  "onBack" | "busy" | "icon" | "iconClassName" | "tile" | "title" | "meta" | "actions" | "className"
> {
  sections: readonly EditorTabItem<T>[];
  activeSection: T;
  /** Usually the `scrollToSection` of the editor's `useEditorSections`. */
  onSectionChange: (id: T) => void;
  getSectionStatus?: (id: T) => EditorSectionStatus | undefined;
  /** Beside the section's heading: a help tooltip, and a line at the right. */
  getSectionHead?: (id: T) => { help?: string; aside?: ReactNode } | undefined;
  /** Between the header and the body, such as a failed-save notice. */
  banner?: ReactNode;
  /** At the top of the sections drawer on narrow editors, such as the card's picture and name. */
  drawerHead?: ReactNode;
  /** Pinned under the content on narrow editors. */
  dock?: ReactNode;
  /** The scroll root from the editor's `useEditorSections`. */
  contentRef: RefObject<HTMLDivElement | null>;
  contentInnerClassName?: string;
  /** Floats over the content, such as the "Mari is here" chip. */
  bodyOverlay?: ReactNode;
  children: ReactNode;
}

function resolveStatus(status: EditorSectionStatus | undefined): { text: string; tone?: "bad" } | null {
  if (status == null || status === "") return null;
  return typeof status === "object" ? status : { text: String(status) };
}

type EditorShellSectionContextValue = {
  single: boolean;
  sections: readonly EditorTabItem<string>[];
  getSectionStatus?: (id: string) => EditorSectionStatus | undefined;
  getSectionHead?: (id: string) => { help?: string; aside?: ReactNode } | undefined;
};

const EditorShellSectionContext = createContext<EditorShellSectionContextValue | null>(null);

/** Renders the heading, help tooltip, status chip and optional aside for one section inside `EditorShell`. */
export function EditorSectionHeading({ id }: { id: string }) {
  const ctx = useContext(EditorShellSectionContext);
  const localizeTab = useEditorTabLabel();
  if (!ctx || ctx.single) return null;
  const section = ctx.sections.find((item) => item.id === id);
  if (!section) return null;
  const status = resolveStatus(ctx.getSectionStatus?.(id));
  const head = ctx.getSectionHead?.(id);
  return (
    <div className="mari-editor-section-head">
      <h2 className="mari-editor-section-title">{localizeTab(section)}</h2>
      {head?.help && <HelpTooltip text={head.help} />}
      {status && (
        <span className="mari-editor-section-chip" data-tone={status.tone}>
          {status.text}
        </span>
      )}
      {head?.aside && <div className="mari-editor-section-aside">{head.aside}</div>}
    </div>
  );
}

/** One scrollable section inside `EditorShell`: renders `<section data-editor-section={id}>` with its heading. */
export function EditorSection({
  id,
  children,
  ...rest
}: { id: string; children: ReactNode } & Omit<HTMLAttributes<HTMLElement>, "id">) {
  return (
    <section data-editor-section={id} {...rest}>
      <EditorSectionHeading id={id} />
      {children}
    </section>
  );
}

/**
 * One frame for the editors that have sections, so a layout change is made once. On it today: Character and Persona
 * (`CardEditor`), Lorebook, Preset, Tool and Regex script. The Agent, Chat profile and Connection editors are not on
 * it yet and keep their own page or dialog. The editor keeps its own header slots, its `useEditorSections` call and
 * its sections (`data-editor-section`) as children. An editor with one section (Tool, Regex script) gets the header,
 * banner and content without a side panel.
 */
export function EditorShell<T extends string>({
  onBack,
  busy,
  icon,
  iconClassName,
  tile,
  title,
  meta,
  actions,
  className,
  sections,
  activeSection,
  onSectionChange,
  getSectionStatus,
  getSectionHead,
  banner,
  drawerHead,
  dock,
  contentRef,
  contentInnerClassName,
  bodyOverlay,
  children,
}: EditorShellProps<T>) {
  const { t } = useTranslation();
  const localize = useLocalizedUiText();
  const localizeTab = useEditorTabLabel();
  const panelId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const switcherRef = useRef<HTMLButtonElement>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [query, setQuery] = useState("");

  // One section needs no way to pick between sections: the stylesheet drops the side panel, switcher and heading.
  const single = sections.length < 2;
  const active = sections.find((section) => section.id === activeSection) ?? sections[0];
  const ActiveIcon = active?.icon;
  const activeStatus = active ? resolveStatus(getSectionStatus?.(active.id)) : null;
  const navigationLabel = t("editor.navigation.sections");

  const needle = query.trim().toLowerCase();
  const matches = needle
    ? sections.filter((section) =>
        `${localizeTab(section)} ${section.keywordsKey ? t(section.keywordsKey) : ""}`.toLowerCase().includes(needle),
      )
    : sections;
  const groups: { label: string | undefined; items: EditorTabItem<T>[] }[] = [];
  for (const section of matches) {
    const last = groups.at(-1);
    if (last && last.label === section.group) last.items.push(section);
    else groups.push({ label: section.group, items: [section] });
  }

  const closeDrawer = () => {
    setDrawerOpen(false);
    // A filter left behind can hide the current section, and the next opening would then have nothing to focus.
    setQuery("");
    switcherRef.current?.focus({ preventScroll: true });
  };
  const select = (id: T) => {
    onSectionChange(id);
    setQuery("");
    if (drawerOpen) closeDrawer();
  };

  useEffect(() => {
    if (!drawerOpen) return;
    const panel = panelRef.current;
    (panel?.querySelector<HTMLElement>('[aria-current="page"]') ?? panel?.querySelector<HTMLElement>("input"))?.focus();
    // The editor can grow past the drawer's width while it is open; the panel is then an ordinary side panel.
    const observer = new ResizeObserver(() => {
      if (!switcherRef.current?.offsetParent) setDrawerOpen(false);
    });
    if (panel?.parentElement) observer.observe(panel.parentElement);
    return () => observer.disconnect();
  }, [drawerOpen]);

  const onPanelKeyDown = (event: ReactKeyboardEvent) => {
    if (!drawerOpen) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeDrawer();
    } else if (event.key === "Tab") {
      const stops = panelRef.current?.querySelectorAll<HTMLElement>("button, input");
      const edge = event.shiftKey ? stops?.[0] : stops?.[stops.length - 1];
      if (!stops || document.activeElement !== edge) return;
      event.preventDefault();
      stops[event.shiftKey ? stops.length - 1 : 0]?.focus();
    }
  };

  const sectionContext: EditorShellSectionContextValue = {
    single,
    sections,
    getSectionStatus: getSectionStatus as ((id: string) => EditorSectionStatus | undefined) | undefined,
    getSectionHead: getSectionHead as ((id: string) => { help?: string; aside?: ReactNode } | undefined) | undefined,
  };

  const content = (
    <div ref={contentRef} className="mari-editor-content">
      <div className={cn("mari-editor-content-inner", contentInnerClassName)}>
        <EditorShellSectionContext.Provider value={sectionContext}>{children}</EditorShellSectionContext.Provider>
      </div>
    </div>
  );

  return (
    <>
      <EditorHeader
        shell
        onBack={onBack}
        busy={busy}
        icon={icon}
        iconClassName={iconClassName}
        tile={tile}
        title={title}
        meta={meta}
        actions={actions}
        className={className}
      />
      {banner}
      <div className="mari-editor-body mari-editor-body--sections relative" data-single={single || undefined}>
        {drawerOpen && <div className="mari-editor-section-scrim" onClick={closeDrawer} />}
        <div
          ref={panelRef}
          id={panelId}
          className="mari-editor-section-panel"
          data-open={drawerOpen ? "true" : undefined}
          role={drawerOpen ? "dialog" : undefined}
          aria-modal={drawerOpen || undefined}
          aria-label={drawerOpen ? navigationLabel : undefined}
          onKeyDown={onPanelKeyDown}
        >
          <div className="mari-editor-drawer-head">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">{drawerHead}</div>
            <button
              type="button"
              onClick={closeDrawer}
              className="mari-editor-drawer-close"
              aria-label={t("editor.sections.close")}
              title={t("editor.sections.close")}
            >
              <X size="1.125rem" aria-hidden="true" />
            </button>
          </div>
          <div className="mari-editor-section-search">
            <Search size="0.9375rem" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                // Enter that confirms an IME composition is not a choice of section.
                if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                if (event.key === "Enter" && needle && matches[0]) select(matches[0].id);
              }}
              aria-label={t("editor.sections.find")}
              placeholder={t("editor.sections.find")}
              className="mari-editor-field"
            />
          </div>
          <nav aria-label={navigationLabel} className="mari-editor-section-nav">
            {groups.map((group, index) => (
              <div key={`${index}:${group.label ?? ""}`} className="mari-editor-section-group">
                {group.label && <div className="mari-editor-section-eyebrow">{localize(group.label)}</div>}
                {group.items.map((section) => {
                  const Icon = section.icon;
                  const current = section.id === active?.id;
                  const status = resolveStatus(getSectionStatus?.(section.id));
                  return (
                    <button
                      type="button"
                      key={section.id}
                      aria-current={current ? "page" : undefined}
                      data-active={current ? "true" : undefined}
                      onClick={() => select(section.id)}
                      className="mari-editor-section-item"
                    >
                      <Icon aria-hidden="true" size="1rem" className="mari-editor-section-item-icon shrink-0" />
                      <span className="mari-editor-section-item-label">{localizeTab(section)}</span>
                      {status && (
                        <span className="mari-editor-section-item-status" data-tone={status.tone}>
                          {status.text}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
            {matches.length === 0 && <p className="mari-editor-section-empty">{t("editor.sections.noMatch")}</p>}
          </nav>
        </div>
        <div className="mari-editor-main relative">
          {bodyOverlay}
          <div className="mari-editor-section-switcher">
            <button
              ref={switcherRef}
              type="button"
              aria-label={navigationLabel}
              aria-describedby={`${panelId}-section ${panelId}-position`}
              aria-haspopup="dialog"
              aria-expanded={drawerOpen}
              aria-controls={panelId}
              onClick={() => setDrawerOpen(true)}
            >
              {ActiveIcon && (
                <ActiveIcon aria-hidden="true" size="1rem" className="mari-editor-section-item-icon shrink-0" />
              )}
              <span id={`${panelId}-section`} className="min-w-0 truncate font-semibold">
                {active ? localizeTab(active) : ""}
              </span>
              <span className="mari-editor-section-item-status" data-tone={activeStatus?.tone}>
                {activeStatus?.text}
              </span>
              <span id={`${panelId}-position`} className="mari-editor-section-position">
                {t("editor.sections.position", {
                  current: active ? sections.indexOf(active) + 1 : 0,
                  total: sections.length,
                })}
              </span>
              <ChevronDown aria-hidden="true" size="0.875rem" className="shrink-0" />
            </button>
          </div>
          {content}
          {dock && <div className="mari-editor-dock">{dock}</div>}
        </div>
      </div>
    </>
  );
}
