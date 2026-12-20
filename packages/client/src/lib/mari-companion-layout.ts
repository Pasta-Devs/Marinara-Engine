/**
 * Where Prof. Mari's desktop companion panel sits beside an open editor. Pure, so use-mari-companion (the panel and
 * the editor's field column) and the floating window's snap preview share one answer and the regression can drive it
 * without a DOM.
 */

/** Companion panel width. The minimum lets her dock at 1440px with both sidebars open; her tabs still fit. */
export const MARI_COMPANION_WIDTH_MIN_REM = 20;
export const MARI_COMPANION_WIDTH_DEFAULT_REM = 24;
export const MARI_COMPANION_WIDTH_MAX_REM = 32;

export const MARI_COMPANION_GAP_PX = 12;
/** The editor's field column keeps at least this much room; the panel stops growing first. */
export const MARI_COMPANION_MIN_COLUMN_REM = 24;
/** The editor's section rail, full and folded to icons. Must match `.mari-editor-section-panel` and the
 *  `[data-mari-rail="icons"]` rules in editor-shell.css. */
export const MARI_EDITOR_RAIL_FULL_REM = 16.75;
export const MARI_EDITOR_RAIL_ICONS_REM = 3.75;

export type MariCompanionRail = "full" | "icons";

export type MariCompanionLayout = {
  /** The rail beside her: whole, folded to icons, or null when the editor has no section rail. */
  rail: MariCompanionRail | null;
  /** Her left edge, in the same pixels as the inputs. */
  left: number;
  /** Her drawn width in px. */
  width: number;
  /** The widest she can be (beside the folded rail, when there is one); below the minimum she does not fit. */
  maxRem: number;
};

const halfRem = (value: number) => Math.floor(value * 2) / 2;

/**
 * The editor shell starts at `shellLeft`; the editor's content box ends at `contentRight`, inside its right padding,
 * the right edge the field column can use. A scrollbar is not subtracted, so its appearing cannot flip the choice. An editor with a section rail passes the rail's `railLeft`:
 * she docks beside the whole rail when her width, a gap, and the minimum field column still fit there, otherwise the
 * rail folds to icons and she docks beside that. Two gaps are reserved, the one after the rail (or the shell's left
 * edge) and the one after her, which is what the field column is given. Only that geometry and the requested
 * `widthRem` decide, never the rail's current width, so the choice cannot flip back and forth. Without a rail she
 * sits at the shell's left edge.
 */
export function resolveMariCompanionLayout(input: {
  shellLeft: number;
  contentRight: number;
  railLeft: number | null;
  rem: number;
  widthRem: number;
}): MariCompanionLayout {
  const { shellLeft, contentRight, railLeft, rem, widthRem } = input;
  const gap = MARI_COMPANION_GAP_PX;
  // The room she, the gaps around her and the minimum column share, after what stands left of her.
  const roomRem = (from: number, railRem: number) =>
    (contentRight - from - 2 * gap) / rem - railRem - MARI_COMPANION_MIN_COLUMN_REM;
  const maxFor = (from: number, railRem: number) =>
    halfRem(Math.min(MARI_COMPANION_WIDTH_MAX_REM, roomRem(from, railRem)));
  const drawn = (max: number) => Math.max(MARI_COMPANION_WIDTH_MIN_REM, Math.min(widthRem, max));

  if (railLeft === null) {
    const maxRem = maxFor(shellLeft, 0);
    return { rail: null, left: shellLeft + gap, width: drawn(maxRem) * rem, maxRem };
  }
  const maxRem = maxFor(railLeft, MARI_EDITOR_RAIL_ICONS_REM);
  const width = drawn(maxRem);
  const full = width <= maxFor(railLeft, MARI_EDITOR_RAIL_FULL_REM);
  const railRem = full ? MARI_EDITOR_RAIL_FULL_REM : MARI_EDITOR_RAIL_ICONS_REM;
  return { rail: full ? "full" : "icons", left: railLeft + railRem * rem + gap, width: width * rem, maxRem };
}
