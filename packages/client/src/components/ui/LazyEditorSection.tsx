import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Load media/library sections near the viewport once; keep their drafts mounted afterward.
 *
 * `nested` marks a sub-section inside a tab (Sprites inside Images): it carries `data-editor-subsection` instead of
 * `data-editor-section`, so the topbar's scroll-spy keeps reporting the tab that holds it.
 *
 * `holds`: the sub-sections inside it, so a jump to one of them (an old tab id such as Sprites) finds this section
 * while it waits, and lands on the sub-section once it shows (useEditorSections).
 */
/** The nearest ancestor that scrolls, or null (the viewport) when the page itself scrolls. */
function editorScroller(section: HTMLElement): HTMLElement | null {
  for (let node = section.parentElement; node; node = node.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(node).overflowY)) return node;
  }
  return null;
}

export function LazyEditorSection({
  id,
  children,
  nested = false,
  holds,
}: {
  id: string;
  children: ReactNode;
  nested?: boolean;
  holds?: readonly string[];
}) {
  const ref = useRef<HTMLElement>(null);
  const [reached, setReached] = useState(false);
  useEffect(() => {
    const section = ref.current;
    if (reached || !section) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) setReached(true);
      },
      // The editor's own scroller, wherever it is: on phones and tablets the overhaul editor scrolls in .ov-ed and
      // .mari-editor-content is as tall as all its sections, so with that as the root every section was "near" and
      // opening a card mounted its sprites, gallery and lorebook too (1.3-2.1 s, 440-780 ms frames on an iPad).
      { root: editorScroller(section), rootMargin: "200px" },
    );
    observer.observe(section);
    return () => observer.disconnect();
  }, [reached]);
  const sectionAttributes = nested ? { "data-editor-subsection": id } : { "data-editor-section": id };
  return (
    <section
      ref={ref}
      {...sectionAttributes}
      data-editor-holds={!reached && holds?.length ? holds.join(" ") : undefined}
      aria-busy={!reached}
      className={reached ? undefined : "min-h-64"}
    >
      {/* A still bar, not .shimmer: these sit off screen until scrolled to, and an endless shimmer there repainted
          the whole editor every frame (phone heat/battery). */}
      {reached ? (
        children
      ) : (
        <div
          className="h-5 w-24 rounded-md bg-[color-mix(in_srgb,var(--foreground)_8%,transparent)]"
          aria-hidden="true"
        />
      )}
    </section>
  );
}
