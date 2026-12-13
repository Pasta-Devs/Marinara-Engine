// The frame of a full-page editor with sections: the header, an optional banner, a searchable side panel of grouped
// sections (a drawer behind a switcher on narrow editors) and the section on show. While Prof. Mari is docked beside
// the editor and leaves no room for the whole panel, the stylesheet folds it to an icon rail (`data-mari-rail`).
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
import { createPortal } from "react-dom";
import { ChevronDown, Search, X } from "lucide-react";
import { Trans, useTranslation } from "react-i18next";
import { cn } from "../../lib/utils";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import { EditorHeader } from "./EditorHeader";
import { useEditorTabLabel, type EditorTabItem } from "./EditorTabNavigation";
import { HelpTooltip } from "./HelpTooltip";

/**
 * A section's status: a count or short text. `tone: "bad"` is red (something is wrong); `tone: "todo"` marks a
 * section that still needs something (empty, not set) and keeps the rail's neutral look. On the folded rail both
 * tones leave a dot on the section's icon.
 */
export type EditorSectionStatusTone = "bad" | "todo";
export type EditorSectionStatus = { text: string; tone?: EditorSectionStatusTone } | string | number | null;

type EditorHeaderProps = ComponentProps<typeof EditorHeader>;

interface EditorShellProps<T extends string> extends Pick<
  EditorHeaderProps,
  "onBack" | "busy" | "icon" | "iconClassName" | "tile" | "meta" | "actions" | "className"
> {
  /** The name. Required unless `header` is given. */
  title?: EditorHeaderProps["title"];
  /** Replaces the `EditorHeader`, such as the Agent editor's banner header; then the header props above go unused. */
  header?: ReactNode;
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

function resolveStatus(
  status: EditorSectionStatus | undefined,
): { text: string; tone?: EditorSectionStatusTone } | null {
  if (status == null || status === "") return null;
  return typeof status === "object" ? status : { text: String(status) };
}

type EditorShellSectionContextValue = {
  single: boolean;
  sections: readonly EditorTabItem<string>[];
  getSectionStatus?: (id: string) => EditorSectionStatus | undefined;
  getSectionHead?: (id: string) => { help?: string; aside?: ReactNode } | undefined;
};

/** Where the sections panel opens over Prof. Mari when the icon rail's search is pressed (viewport px). */
type RailFlyout = { left: number; top: number; height: number };
type RailTip = {
  top: number;
  left: number;
  name: string;
  status: { text: string; tone?: EditorSectionStatusTone } | null;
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
 * (`CardEditor`), Lorebook, Preset, Tool, Regex script and Agent (which passes its own `header`). The Chat profile
 * and Connection editors are not on it yet and keep their own page or dialog. The editor keeps its own header
 * slots, its `useEditorSections` call and its sections (`data-editor-section`) as children. An editor with one
 * section (Tool, Regex script) gets the header, banner and content without a side panel.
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
  header,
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
  const bodyRef = useRef<HTMLDivElement>(null);
  const flyoutRef = useRef<HTMLDivElement>(null);
  const searchButtonRef = useRef<HTMLButtonElement>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  // Set while the drawer is the icon rail's flyout: a portal beside the app, because Prof. Mari's panel sits above
  // everything inside the editor.
  const [flyout, setFlyout] = useState<RailFlyout | null>(null);
  const flyoutOpen = flyout !== null;
  const [tip, setTip] = useState<RailTip | null>(null);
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
    setFlyout(null);
    // A filter left behind can hide the current section, and the next opening would then have nothing to focus.
    setQuery("");
    (flyoutOpen ? searchButtonRef : switcherRef).current?.focus({ preventScroll: true });
  };
  const openFlyout = () => {
    const body = bodyRef.current?.getBoundingClientRect();
    if (!body) return;
    setTip(null);
    setFlyout({ left: body.left, top: body.top, height: body.height });
    setDrawerOpen(true);
  };
  // The icon rail's labels show in a tooltip beside the item (the nav scrolls, so CSS alone would be clipped).
  const showTip = (element: HTMLElement, name: string, status: RailTip["status"], keyboard: boolean) => {
    if (bodyRef.current?.dataset.mariRail !== "icons" || (keyboard && !element.matches(":focus-visible"))) return;
    const rect = element.getBoundingClientRect();
    setTip({ top: rect.top + rect.height / 2, left: rect.right + 8, name, status });
  };
  const select = (id: T) => {
    onSectionChange(id);
    setQuery("");
    if (drawerOpen) closeDrawer();
  };

  useEffect(() => {
    if (!tip) return;
    const onKeyDown = (event: KeyboardEvent) => event.key === "Escape" && setTip(null);
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [tip]);

  useEffect(() => {
    if (!drawerOpen) return;
    const body = bodyRef.current;
    if (flyoutOpen) {
      flyoutRef.current?.querySelector<HTMLElement>("input")?.focus();
      if (!body) return;
      const measure = () => {
        const rect = body.getBoundingClientRect();
        setFlyout((prev) =>
          prev && prev.left === rect.left && prev.top === rect.top && prev.height === rect.height
            ? prev
            : { left: rect.left, top: rect.top, height: rect.height },
        );
      };
      const resized = new ResizeObserver(measure);
      resized.observe(body);
      return () => resized.disconnect();
    }
    const panel = panelRef.current;
    (panel?.querySelector<HTMLElement>('[aria-current="page"]') ?? panel?.querySelector<HTMLElement>("input"))?.focus();
    // The editor can grow past the drawer's width while it is open; the panel is then an ordinary side panel.
    const observer = new ResizeObserver(() => {
      if (!switcherRef.current?.offsetParent) setDrawerOpen(false);
    });
    if (panel?.parentElement) observer.observe(panel.parentElement);
    return () => observer.disconnect();
  }, [drawerOpen, flyoutOpen]);

  // The rail folds and unfolds as Mari docks, resizes or leaves. An unfolded rail has no icon to label or fly out of;
  // a folded one has no room for the narrow-container drawer.
  const tipOpen = tip !== null;
  useEffect(() => {
    const body = bodyRef.current;
    if (!body || !(drawerOpen || tipOpen)) return;
    const folded = new MutationObserver(() => {
      if (body.dataset.mariRail !== "icons") {
        setTip(null);
        if (!flyoutOpen) return;
        const hadFocus = flyoutRef.current?.contains(document.activeElement);
        setDrawerOpen(false);
        setFlyout(null);
        setQuery("");
        if (hadFocus) {
          const panel = panelRef.current;
          (
            panel?.querySelector<HTMLElement>('[aria-current="page"]') ??
            panel?.querySelector<HTMLElement>(".mari-editor-section-item")
          )?.focus({ preventScroll: true });
        }
      } else if (drawerOpen && !flyoutOpen) {
        setDrawerOpen(false);
        setQuery("");
      }
    });
    folded.observe(body, { attributes: true, attributeFilter: ["data-mari-rail"] });
    return () => folded.disconnect();
  }, [drawerOpen, flyoutOpen, tipOpen]);

  const onPanelKeyDown = (event: ReactKeyboardEvent) => {
    if (!drawerOpen) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeDrawer();
    } else if (event.key === "Tab") {
      const stops = event.currentTarget.querySelectorAll<HTMLElement>("button, input");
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

  /** The sections panel: in the body, or (`inFlyout`) the full panel opened over Prof. Mari from the icon rail. */
  const renderRail = (inFlyout: boolean) => {
    const open = drawerOpen && inFlyout === flyoutOpen;
    return (
      <div
        ref={inFlyout ? flyoutRef : panelRef}
        id={inFlyout ? `${panelId}-flyout` : panelId}
        className={cn("mari-editor-section-panel", inFlyout && "mari-editor-section-panel--flyout")}
        style={inFlyout && flyout ? { left: flyout.left, top: flyout.top, height: flyout.height } : undefined}
        data-open={open ? "true" : undefined}
        role={open ? "dialog" : undefined}
        aria-modal={open || undefined}
        aria-label={open ? navigationLabel : undefined}
        onKeyDown={onPanelKeyDown}
      >
        {!inFlyout && (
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
        )}
        {!inFlyout && (
          <button
            ref={searchButtonRef}
            type="button"
            className="mari-editor-section-search-button"
            aria-label={t("editor.sections.find")}
            title={t("editor.sections.find")}
            aria-haspopup="dialog"
            aria-expanded={flyoutOpen}
            aria-controls={`${panelId}-flyout`}
            onClick={openFlyout}
          >
            <Search size="1rem" aria-hidden="true" />
          </button>
        )}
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
        <nav aria-label={navigationLabel} className="mari-editor-section-nav" onScroll={() => setTip(null)}>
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
                    onMouseEnter={
                      inFlyout
                        ? undefined
                        : (event) => showTip(event.currentTarget, localizeTab(section), status, false)
                    }
                    onMouseLeave={inFlyout ? undefined : () => setTip(null)}
                    onFocus={
                      inFlyout ? undefined : (event) => showTip(event.currentTarget, localizeTab(section), status, true)
                    }
                    onBlur={inFlyout ? undefined : () => setTip(null)}
                    onKeyDown={(event) => {
                      // The open tip takes Escape first, so a surrounding window or panel stays open.
                      if (event.key !== "Escape" || !tip) return;
                      event.preventDefault();
                      setTip(null);
                    }}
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
    );
  };

  return (
    <>
      {header ?? (
        <EditorHeader
          shell
          onBack={onBack}
          busy={busy}
          icon={icon}
          iconClassName={iconClassName}
          tile={tile}
          title={title ?? null}
          meta={meta}
          actions={actions}
          className={className}
        />
      )}
      {banner}
      <div
        ref={bodyRef}
        className="mari-editor-body mari-editor-body--sections relative"
        data-single={single || undefined}
      >
        {drawerOpen && !flyoutOpen && <div className="mari-editor-section-scrim" onClick={closeDrawer} />}
        {renderRail(false)}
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
      {flyoutOpen &&
        createPortal(
          <>
            <div className="mari-editor-flyout-scrim" onClick={closeDrawer} />
            {renderRail(true)}
          </>,
          document.body,
        )}
      {tip &&
        createPortal(
          <div role="tooltip" className="mari-editor-rail-tip" style={{ top: tip.top, left: tip.left }}>
            {tip.status ? (
              <Trans
                i18nKey="editor.sections.tip"
                values={{ name: tip.name, status: tip.status.text }}
                components={{ status: <span data-tone={tip.status.tone} /> }}
              />
            ) : (
              tip.name
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
