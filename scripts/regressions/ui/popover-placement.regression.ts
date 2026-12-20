// Where a Popover sits next to its anchor (soup step 7, #9623).
//
// `placePopover` is the maths behind `ui/Popover`. It must:
//   - flip above the anchor when there is no room below, and sit `gap` from it;
//   - keep a panel inside the visible window when its anchor has scrolled out of view, with the room below the
//     clamped top as its max height, so a tall panel stops at the bottom edge;
//   - clamp a panel to the visible part of a zoomed-in window, unless it is wider than that part, then to the page,
//     so panning reaches its far edge instead of dragging it along;
//   - pick the side from `sideHeight` when one is given, so a panel that a search shortens stays on its side.
import assert from "node:assert/strict";
import { placePopover, POPOVER_WINDOW_PADDING as PAD } from "../../../packages/client/src/lib/popover-placement.js";

const view = { top: 0, left: 0, bottom: 800, right: 1000 };
const anchorAt = (top: number, left = 100, height = 20, width = 40) => ({
  top,
  bottom: top + height,
  left,
  right: left + width,
  width,
});
const base = { view, pageWidth: 1000, side: "bottom" as const, align: "start" as const, gap: 6 };

// ── 1. Room below: it opens below, `gap` under the anchor ──
{
  const p = placePopover({ ...base, anchor: anchorAt(100), width: 200, height: 150 });
  assert.equal(p.top, 126, "Opens gap below the anchor");
  assert.equal(p.left, 100, "Starts at the anchor's left edge");
  assert.equal(p.maxHeight, 800 - 120 - 6 - PAD, "Max height is the room below");
}

// ── 2. No room below: it flips above, its bottom edge gap above the anchor ──
{
  const p = placePopover({ ...base, anchor: anchorAt(700), width: 200, height: 150 });
  assert.equal(p.top + 150, 700 - 6, "Flipped panel ends gap above the anchor");
}

// ── 3. An anchor scrolled out of view above: a tall panel stays inside the window ──
{
  const p = placePopover({ ...base, anchor: anchorAt(-60), width: 200, height: 810 });
  assert.equal(p.top, PAD, "Top clamped to the window's padding");
  assert.ok(p.top + p.maxHeight <= view.bottom - PAD, "A tall panel's bottom stops at the window's edge");
}

// ── 4. Zoomed in: a panel that fits the visible part stays inside it ──
{
  const zoomed = { top: 0, left: 300, bottom: 400, right: 600 };
  const p = placePopover({ ...base, view: zoomed, anchor: anchorAt(100, 550), width: 200, height: 100 });
  assert.equal(p.left, 600 - PAD - 200, "Clamped to the visible part's right edge");
}

// ── 5. Zoomed in: a panel wider than the visible part is clamped to the page, so it holds still while panning ──
{
  const placeAt = (left: number) =>
    placePopover({
      ...base,
      view: { top: 0, left, bottom: 400, right: left + 200 },
      anchor: anchorAt(100, 350),
      width: 280,
      height: 100,
    }).left;
  assert.equal(placeAt(300), 350, "Sits at its anchor");
  assert.equal(placeAt(400), 350, "Panning doesn't drag it along, so its far edge comes into view");
}

// ── 6. A side height keeps a panel on its side while a search shortens it (the stat icon picker, #10729) ──
{
  const placeWith = (height: number) =>
    placePopover({
      ...base,
      view: { top: 0, left: 0, bottom: 814, right: 1000 },
      anchor: anchorAt(420, 100, 32),
      width: 320,
      height,
      sideHeight: 352,
    });
  const full = placeWith(352);
  const filtered = placeWith(120);
  assert.equal(full.top + 352, 420 - 6, "The whole list doesn't fit below, so it opens above");
  assert.equal(filtered.top + 120, 420 - 6, "A shorter list stays above, next to the anchor");
}

// A help panel can sit to the right so it does not cover the controls below. It falls back when the screen is narrow.
{
  const right = { ...base, side: "right" as const, align: "center" as const, width: 200, height: 80 };
  const beside = placePopover({ ...right, anchor: anchorAt(100) });
  assert.equal(beside.left, 146, "Opens the requested gap to the right");
  assert.equal(beside.top, 70, "Centers short help on its anchor");
  const left = { ...right, side: "left" as const };
  assert.equal(
    placePopover({ ...left, anchor: anchorAt(100, 930) }).left,
    724,
    "Leaves the row clear on a right sidebar",
  );
  assert.equal(
    placePopover({ ...left, anchor: anchorAt(100) }).top,
    126,
    "Falls below when the left side is too narrow",
  );
  const nearTop = placePopover({ ...right, anchor: anchorAt(10) });
  assert.equal(nearTop.top, PAD, "Keeps help inside the top edge");
  const narrow = placePopover({ ...right, anchor: anchorAt(100, 930) });
  assert.equal(narrow.top, 126, "Opens below when the panel does not fit on the right");
  assert.equal(narrow.left, 1000 - PAD - 200, "Keeps fallback inside the narrow space");
}

console.log("popover-placement: ok");
