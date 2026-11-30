// ──────────────────────────────────────────────
// The frame of a full-page editor with sections: the header, an optional banner, a side list of the sections
// (a compact switcher on narrow screens) and the scrolling content.
// ──────────────────────────────────────────────
import type { ComponentProps, ReactNode, RefObject } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/utils";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import { EditorHeader } from "./EditorHeader";
import { EditorTabNavigation, type EditorTabItem } from "./EditorTabNavigation";

/** What the side list shows at the right of a section: a count or short text, red with `tone: "bad"`. */
export type EditorSectionStatus = { text: string; tone?: "bad" } | string | number | null;

type EditorHeaderProps = ComponentProps<typeof EditorHeader>;

interface EditorShellProps<T extends string> extends Pick<
  EditorHeaderProps,
  "onBack" | "busy" | "icon" | "iconClassName" | "tile" | "title" | "meta" | "actions" | "className" | "mainClassName"
> {
  sections: readonly EditorTabItem<T>[];
  activeSection: T;
  /** Usually the `scrollToSection` of the editor's `useEditorSections`. */
  onSectionChange: (id: T) => void;
  getSectionStatus?: (id: T) => EditorSectionStatus | undefined;
  /** Between the header and the body, such as a failed-save notice. */
  banner?: ReactNode;
  /** The scroll root from the editor's `useEditorSections`. */
  contentRef: RefObject<HTMLDivElement | null>;
  contentInnerClassName?: string;
  /** Floats inside the body, over the content, such as the "Mari is here" chip. */
  bodyOverlay?: ReactNode;
  wrapContent?: (content: ReactNode) => ReactNode;
  children: ReactNode;
}

function resolveStatus(status: EditorSectionStatus | undefined): { text: string; tone?: "bad" } | null {
  if (status == null || status === "") return null;
  return typeof status === "object" ? status : { text: String(status) };
}

function EditorSectionNav<T extends string>({
  sections,
  activeSection,
  onSectionChange,
  getSectionStatus,
}: Pick<EditorShellProps<T>, "sections" | "activeSection" | "onSectionChange" | "getSectionStatus">) {
  const { t } = useTranslation();
  const localize = useLocalizedUiText();
  const groups: { label: string | undefined; items: EditorTabItem<T>[] }[] = [];
  for (const section of sections) {
    const last = groups.at(-1);
    if (last && last.label === section.group) last.items.push(section);
    else groups.push({ label: section.group, items: [section] });
  }

  return (
    <nav aria-label={t("editor.navigation.sections")} className="mari-editor-section-nav">
      {groups.map((group, index) => (
        <div key={`${index}:${group.label ?? ""}`} className="mari-editor-section-group">
          {group.label && <div className="mari-editor-section-eyebrow">{localize(group.label)}</div>}
          {group.items.map((section) => {
            const Icon = section.icon;
            const active = section.id === activeSection;
            const status = resolveStatus(getSectionStatus?.(section.id));
            return (
              <button
                type="button"
                key={section.id}
                aria-current={active ? "page" : undefined}
                data-active={active ? "true" : undefined}
                onClick={() => onSectionChange(section.id)}
                className="mari-editor-section-item"
              >
                <Icon aria-hidden="true" size="1rem" className="mari-editor-section-item-icon shrink-0" />
                <span className="mari-editor-section-item-label">{localize(section.label)}</span>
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
    </nav>
  );
}

/**
 * One frame for every editor that has sections, so a layout change is made once. The editor keeps its own header
 * slots, its `useEditorSections` call and its sections (`data-editor-section`) as children.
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
  mainClassName,
  sections,
  activeSection,
  onSectionChange,
  getSectionStatus,
  banner,
  contentRef,
  contentInnerClassName,
  bodyOverlay,
  wrapContent,
  children,
}: EditorShellProps<T>) {
  const content = (
    <div ref={contentRef} className="mari-editor-content @max-5xl:p-4">
      <div className={cn("mari-editor-content-inner", contentInnerClassName)}>{children}</div>
    </div>
  );

  return (
    <>
      {/* A null nav (not undefined) keeps the header's with-nav layout while the sections move into the body. */}
      <EditorHeader
        onBack={onBack}
        busy={busy}
        icon={icon}
        iconClassName={iconClassName}
        tile={tile}
        title={title}
        meta={meta}
        nav={null}
        actions={actions}
        className={className}
        mainClassName={mainClassName}
      />
      {banner}
      <div className="mari-editor-body mari-editor-body--sections relative">
        {bodyOverlay}
        <EditorSectionNav
          sections={sections}
          activeSection={activeSection}
          onSectionChange={onSectionChange}
          getSectionStatus={getSectionStatus}
        />
        <EditorTabNavigation
          switcher
          tabs={sections}
          activeId={activeSection}
          onChange={onSectionChange}
          getBadge={(id) => resolveStatus(getSectionStatus?.(id))?.text ?? null}
        />
        {wrapContent ? wrapContent(content) : content}
      </div>
    </>
  );
}
