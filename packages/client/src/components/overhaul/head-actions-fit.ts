// ──────────────────────────────────────────────
// UI overhaul: which Library page-header actions fit (pure, no DOM)
//
// Every Library page header ends in the same row: the secondary actions, a ⋯ holding the ones that don't fit,
// then the primary action. When the row runs out of room the secondary actions go into the ⋯ one by one, the
// least important first, instead of a lone button wrapping onto a line of its own. The primary action keeps
// its full label while anything else can still go; only then does it fall back to its short label.
// ──────────────────────────────────────────────

export type HeadFitInput = {
  /** Width of the row the actions sit in. */
  available: number;
  /** Space between two buttons. */
  gap: number;
  /** Width of the ⋯ button. */
  more: number;
  /** The secondary actions in their order on screen: natural width and how long each stays (higher stays longer). */
  items: readonly { width: number; keep: number }[];
  /** The primary action with its full label, and with its short label (the same when it has none); 0 without one. */
  primary: number;
  primaryShort: number;
  /** The ⋯ shows whatever fits, because it also holds the page's own actions (Agents: Install all, Refresh). */
  alwaysMore?: boolean;
};

export type HeadFit = {
  /** Per secondary action: shown in the row (true) or in the ⋯ (false). */
  shown: boolean[];
  /** The primary action shows its short label. */
  short: boolean;
};

function rowWidth(input: HeadFitInput, shown: readonly boolean[], primary: number) {
  let width = 0;
  let count = 0;
  input.items.forEach((item, index) => {
    if (!shown[index]) return;
    width += item.width;
    count += 1;
  });
  if (input.alwaysMore || shown.some((on) => !on)) {
    width += input.more;
    count += 1;
  }
  if (primary > 0) {
    width += primary;
    count += 1;
  }
  return width + input.gap * Math.max(0, count - 1);
}

/** The index of the next action to move into the ⋯: the lowest `keep`, the first on screen among equals. */
function nextToHide(input: HeadFitInput, shown: readonly boolean[]) {
  let pick = -1;
  input.items.forEach((item, index) => {
    if (!shown[index]) return;
    if (pick < 0 || item.keep < input.items[pick]!.keep) pick = index;
  });
  return pick;
}

export function fitHeadActions(input: HeadFitInput): HeadFit {
  const passes = input.primaryShort > 0 && input.primaryShort < input.primary ? [false, true] : [false];
  let shown: boolean[] = input.items.map(() => true);
  for (const short of passes) {
    const primary = short ? input.primaryShort : input.primary;
    shown = input.items.map(() => true);
    for (;;) {
      if (rowWidth(input, shown, primary) <= input.available) return { shown, short };
      const hide = nextToHide(input, shown);
      if (hide < 0) break;
      shown[hide] = false;
    }
  }
  return { shown, short: passes.length > 1 };
}

/**
 * The narrowest the row may get beside the title before it takes a line of its own under it: the most important
 * secondary action with its label, the ⋯ for the rest and the primary action with its full label. So a phone shows
 * "Import" and "+ New character" on the line under the title instead of squeezing both into icons beside it.
 */
export function headActionsMinWidth(input: Omit<HeadFitInput, "available">): number {
  if (!input.items.length) return input.primary;
  let top = 0;
  input.items.forEach((item, index) => {
    if (item.keep > input.items[top]!.keep) top = index;
  });
  const shown = input.items.map((_, index) => index === top);
  return rowWidth({ ...input, available: 0 }, shown, input.primary);
}
