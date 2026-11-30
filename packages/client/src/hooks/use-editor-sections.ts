import { useCallback, useEffect, useLayoutEffect, useRef } from "react";

/** Scroll offset that puts `target` 16px below the top of `root`. WebKit keeps whole-pixel scroll offsets and drops
 *  a fraction (9017.73 lands on 9017, leaving the target up to 1px low), so round to the nearest pixel ourselves. */
function anchorTop(root: HTMLElement, target: HTMLElement) {
  return Math.round(root.scrollTop + target.getBoundingClientRect().top - root.getBoundingClientRect().top - 16);
}

const SECTION = "[data-editor-section]";

/** Finds a section by id, or a sub-section (`data-editor-subsection`) and the section that holds it. Ids can come
 *  from packages (Capability API `openCharacter(id, { tab })`), so they are escaped. */
function findSection(root: HTMLElement, id: string) {
  const escaped = CSS.escape(id);
  const section = root.querySelector<HTMLElement>(`[data-editor-section="${escaped}"]`);
  if (section) return { section, target: section };
  const target = root.querySelector<HTMLElement>(`[data-editor-subsection="${escaped}"]`);
  const parent = target?.closest<HTMLElement>(SECTION);
  return target && parent ? { section: parent, target } : null;
}

/** An editor shows one section at a time. The others stay mounted but hidden, so drafts, running generations and
 *  jump targets survive a switch. */
export function useEditorSections<T extends string>(
  editorKey: string | null,
  ready: boolean,
  initialSection: T,
  activeSection: T,
  onSectionChange: (section: T) => void,
) {
  const contentRef = useRef<HTMLDivElement>(null);
  const navigationTargetRef = useRef<HTMLElement | null>(null);
  const shownRef = useRef<HTMLElement | null>(null);

  /** Returns whether a different section came into view. */
  const show = useCallback((section: HTMLElement) => {
    const root = contentRef.current;
    if (!root) return false;
    for (const element of root.querySelectorAll<HTMLElement>(SECTION)) element.hidden = element !== section;
    if (shownRef.current === section) return false;
    shownRef.current = section;
    navigationTargetRef.current = null;
    root.scrollTop = 0;
    return true;
  }, []);

  // On every render, so a section that mounts later starts hidden too.
  useLayoutEffect(() => {
    const root = contentRef.current;
    if (!root || !ready) return;
    const section = findSection(root, activeSection)?.section ?? root.querySelector<HTMLElement>(SECTION);
    if (section) show(section);
  });

  /** Show the section that holds `target`, scroll to it and keep it anchored while content around it grows, until
   *  the user scrolls. */
  const scrollToElement = useCallback(
    (target: HTMLElement, smooth = true) => {
      const root = contentRef.current;
      if (!root?.contains(target)) return;
      const section = target.closest<HTMLElement>(SECTION);
      let switched = false;
      if (section) {
        switched = show(section);
        onSectionChange(section.dataset.editorSection as T);
      }
      navigationTargetRef.current = target;
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      root.scrollTo({
        top: anchorTop(root, target),
        behavior: smooth && !switched && !reducedMotion ? "smooth" : "auto",
      });
    },
    [onSectionChange, show],
  );

  /** Accepts a section id or a sub-section id: a sub-section opens the section that holds it, so old ids that
   *  became sub-sections (Sprites, Gallery → Images) still land in the right place. Returns whether it exists. */
  const scrollToSection = useCallback(
    (id: string, smooth = true) => {
      const root = contentRef.current;
      const found = root ? findSection(root, id) : null;
      if (!root || !found) return false;
      if (found.target !== found.section) {
        scrollToElement(found.target, smooth);
        return true;
      }
      show(found.section);
      navigationTargetRef.current = null;
      root.scrollTop = 0;
      onSectionChange(found.section.dataset.editorSection as T);
      return true;
    },
    [onSectionChange, scrollToElement, show],
  );

  useEffect(() => {
    const root = contentRef.current;
    if (!root || !ready) return;
    if (!scrollToSection(initialSection, false)) {
      const first = root.querySelector<HTMLElement>(SECTION)?.dataset.editorSection;
      if (first) scrollToSection(first, false);
    }
    // Deferred media can grow during a jump. Keep its destination anchored until the user resumes scrolling or
    // editing the form directly.
    const releaseNavigation = () => {
      navigationTargetRef.current = null;
    };
    const gestures = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
    for (const gesture of gestures) root.addEventListener(gesture, releaseNavigation, { passive: true });
    const observer = new ResizeObserver(() => {
      const target = navigationTargetRef.current;
      if (target && root.contains(target)) root.scrollTo({ top: anchorTop(root, target), behavior: "instant" });
    });
    observer.observe(root);
    if (root.firstElementChild) observer.observe(root.firstElementChild);
    return () => {
      for (const gesture of gestures) root.removeEventListener(gesture, releaseNavigation);
      releaseNavigation();
      observer.disconnect();
    };
  }, [editorKey, ready, initialSection, scrollToSection]);

  return { contentRef, scrollToSection, scrollToElement };
}
