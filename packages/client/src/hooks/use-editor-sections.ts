import { useCallback, useEffect, useRef } from "react";
import { REDUCED_MOTION_QUERY, matchesMediaQuery } from "./use-match-media";

/** Scroll offset that puts `target` 16px below the top of `root`. WebKit keeps whole-pixel scroll offsets and drops
 *  a fraction (9017.73 lands on 9017, leaving the target up to 1px low), so round to the nearest pixel ourselves. */
function anchorTop(root: HTMLElement, target: HTMLElement) {
  return Math.max(
    0,
    Math.round(root.scrollTop + target.getBoundingClientRect().top - root.getBoundingClientRect().top - 16),
  );
}

const SECTION = "[data-editor-section]";
const JUMP_SETTLE_MS = 650;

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

/**
 * Pure scroll-spy resolver: returns the active section id for a given scroll container geometry.
 * Exported for behavioral regression tests.
 */
export function resolveActiveEditorSection<T extends string>(
  sections: ReadonlyArray<{ id: T; top: number }>,
  rootTop: number,
  scrollTop: number,
  clientHeight: number,
  scrollHeight: number,
): T | null {
  if (sections.length === 0) return null;
  const threshold = rootTop + Math.min(120, clientHeight / 4);
  const atBottom = scrollTop > 0 && scrollTop + clientHeight >= scrollHeight - 2;
  if (atBottom) return sections[sections.length - 1]!.id;
  for (let i = sections.length - 1; i >= 0; i -= 1) {
    if (sections[i]!.top <= threshold) return sections[i]!.id;
  }
  return sections[0]!.id;
}

/**
 * All sections of an editor stay mounted and visible in one continuous scrollable form.
 * Selecting a section from the side list or drawer scrolls straight to it, while manual scrolling
 * updates the active section highlight via scroll-spy on both desktop and mobile.
 */
export function useEditorSections<T extends string>(
  editorKey: string | null,
  ready: boolean,
  initialSection: T,
  _activeSection: T,
  onSectionChange: (section: T) => void,
) {
  const contentRef = useRef<HTMLDivElement>(null);
  const navigationTargetRef = useRef<HTMLElement | null>(null);
  const jumpLockRef = useRef<{ targetTop: number; lastDistance: number; timer: number } | null>(null);
  const lastReportedRef = useRef<T | null>(null);

  const clearJumpLock = useCallback(() => {
    if (!jumpLockRef.current) return;
    window.clearTimeout(jumpLockRef.current.timer);
    jumpLockRef.current = null;
  }, []);

  const reportSection = useCallback(
    (section: T) => {
      if (lastReportedRef.current === section) return;
      lastReportedRef.current = section;
      onSectionChange(section);
    },
    [onSectionChange],
  );

  /** Scroll to an element and keep it anchored while lazy content around it grows, until the user scrolls. */
  const scrollToElement = useCallback(
    (target: HTMLElement, smooth = true) => {
      const root = contentRef.current;
      if (!root?.contains(target)) return;
      const section = target.closest<HTMLElement>(SECTION)?.dataset.editorSection;
      if (section) reportSection(section as T);

      navigationTargetRef.current = target;
      const targetTop = anchorTop(root, target);
      const reducedMotion = matchesMediaQuery(REDUCED_MOTION_QUERY);
      const useSmooth = smooth && !reducedMotion;

      clearJumpLock();
      // Hold scroll-spy while a smooth programmatic jump glides past intermediate sections (and across the single
      // synchronous scroll event from an instant jump) so the clicked section stays highlighted cleanly.
      const clampedTargetTop = Math.min(targetTop, Math.max(0, root.scrollHeight - root.clientHeight));
      const initialDistance = Math.abs(root.scrollTop - clampedTargetTop);
      const timer = window.setTimeout(
        () => {
          jumpLockRef.current = null;
        },
        useSmooth ? JUMP_SETTLE_MS : 60,
      );
      jumpLockRef.current = { targetTop: clampedTargetTop, lastDistance: initialDistance, timer };

      root.scrollTo({
        top: targetTop,
        behavior: useSmooth ? "smooth" : "auto",
      });
    },
    [clearJumpLock, reportSection],
  );

  /** Accepts a section id or a sub-section id: a sub-section highlights the section that holds it and scrolls right
   *  to the sub-section, so old ids that became sub-sections (Sprites, Gallery → Images) still land in place. */
  const scrollToSection = useCallback(
    (id: string, smooth = true) => {
      const root = contentRef.current;
      const found = root ? findSection(root, id) : null;
      if (!root || !found) return false;
      scrollToElement(found.target, smooth);
      return true;
    },
    [scrollToElement],
  );

  useEffect(() => {
    const root = contentRef.current;
    if (!root || !ready) return;
    lastReportedRef.current = null;

    let frame = 0;
    const sync = () => {
      frame = 0;
      const lock = jumpLockRef.current;
      if (lock) {
        const dist = Math.abs(root.scrollTop - lock.targetTop);
        // If scroll jumped significantly away from the programmatic target (e.g. scrollbar drag or scripted scrollTo),
        // release the lock immediately so scroll-spy responds right away.
        if (dist <= 2) {
          clearJumpLock();
          return;
        }
        if (dist > lock.lastDistance + 40) {
          navigationTargetRef.current = null;
          clearJumpLock();
        } else {
          lock.lastDistance = dist;
          return;
        }
      }
      const sections = Array.from(root.querySelectorAll<HTMLElement>(SECTION)).map((element) => ({
        id: element.dataset.editorSection as T,
        top: element.getBoundingClientRect().top,
      }));
      const current = resolveActiveEditorSection(
        sections,
        root.getBoundingClientRect().top,
        root.scrollTop,
        root.clientHeight,
        root.scrollHeight,
      );
      if (current) reportSection(current);
    };

    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(sync);
    };

    if (!scrollToSection(initialSection, false)) {
      const first = root.querySelector<HTMLElement>(SECTION)?.dataset.editorSection;
      if (first) scrollToSection(first, false);
    }

    // Deferred media sections can grow during a jump. Keep its destination anchored until the user resumes scrolling
    // or editing the form directly.
    const releaseNavigation = () => {
      navigationTargetRef.current = null;
      clearJumpLock();
    };
    const onScrollEnd = () => {
      clearJumpLock();
    };
    const gestures = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
    root.addEventListener("scroll", onScroll, { passive: true });
    root.addEventListener("scrollend", onScrollEnd, { passive: true });
    for (const gesture of gestures) root.addEventListener(gesture, releaseNavigation, { passive: true });

    const observer = new ResizeObserver(() => {
      const target = navigationTargetRef.current;
      if (target && root.contains(target)) {
        const nextTop = anchorTop(root, target);
        if (jumpLockRef.current) {
          const clamped = Math.min(nextTop, Math.max(0, root.scrollHeight - root.clientHeight));
          jumpLockRef.current.targetTop = clamped;
          jumpLockRef.current.lastDistance = 0;
        }
        root.scrollTo({ top: nextTop, behavior: "instant" });
      } else {
        onScroll();
      }
    });
    observer.observe(root);
    if (root.firstElementChild) observer.observe(root.firstElementChild);

    return () => {
      root.removeEventListener("scroll", onScroll);
      root.removeEventListener("scrollend", onScrollEnd);
      for (const gesture of gestures) root.removeEventListener(gesture, releaseNavigation);
      releaseNavigation();
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [editorKey, ready, initialSection, clearJumpLock, reportSection, scrollToSection]);

  return { contentRef, scrollToSection, scrollToElement };
}
