// ──────────────────────────────────────────────
// Game: Node map layout
// ──────────────────────────────────────────────
// Places a node map's circles and place names so they never cover each other. Maps come in any coordinate scale
// (0–100 percentages from the GM, or hundreds of units from a generator), so the drawing is spread until the closest
// two places sit far enough apart for their circles and a line of text, and every name is placed above or below its
// node and shortened to the room its neighbours leave it.

/** The size of a node circle, its name and the gaps between them, in map units at 100% zoom. */
export const NODE_MAP_NODE_RADIUS = 16;
export const NODE_MAP_LABEL_FONT_SIZE = 10;
const LABEL_LINE_HEIGHT = 1.25;
const LABEL_GAP = 4;
/** How far a name's middle sits from its node's middle: clear of its circle by more than the gap. */
export const NODE_MAP_LABEL_OFFSET =
  NODE_MAP_NODE_RADIUS + (NODE_MAP_LABEL_FONT_SIZE * LABEL_LINE_HEIGHT) / 2 + LABEL_GAP + 1;
/** Closest two places may sit: two circles with a line of text between them. */
export const NODE_MAP_MIN_SPACING =
  2 * NODE_MAP_NODE_RADIUS + NODE_MAP_LABEL_FONT_SIZE * LABEL_LINE_HEIGHT + 3 * LABEL_GAP;
/** Room around the outermost places; the map is widened further where an outer place's name needs it. */
export const NODE_MAP_PADDING_X = 48;
export const NODE_MAP_PADDING_Y = 40;
/** The widest a name is drawn (about 26 letters); longer ones are shortened, with the whole name in the tooltip. */
const MAX_LABEL_WIDTH = 160;
/** Space kept between an outer place's name and the map's edge. */
const LABEL_EDGE_GAP = 4;
/** Spreading stops once the map is this wide or tall; any places still too close are pushed apart. */
const MAX_SPAN = 1600;
/** The smallest the map is drawn at 100% zoom, in CSS pixels per map unit, so names stay readable; it pans instead. */
export const NODE_MAP_MIN_PIXELS_PER_UNIT = 1;

export interface NodeMapLayoutInput {
  id: string;
  x: number;
  y: number;
  /** The name to show, or nothing for a place with no shown name (undiscovered). */
  label?: string | null;
}

export interface NodeMapLabel {
  /** The name as drawn, shortened with an ellipsis when it did not fit. */
  text: string;
  placement: "above" | "below";
  /** The label's middle. */
  x: number;
  y: number;
  /** The width the name may take, in map units. */
  maxWidth: number;
}

export interface NodeMapLayout {
  positions: Map<string, { x: number; y: number }>;
  labels: Map<string, NodeMapLabel>;
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
}

/** A rough width for text in map units: wide characters (CJK, emoji) take a full em, the rest a little over half. */
export function estimateLabelWidth(text: string, fontSize: number): number {
  let width = 0;
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    width += (code >= 0x2e80 ? 1 : char === " " ? 0.32 : 0.6) * fontSize;
  }
  return width;
}

/** The longest start of the text that fits the width, with an ellipsis when shortened; empty when hardly any fits. */
export function fitLabelText(text: string, maxWidth: number, fontSize: number): string {
  if (estimateLabelWidth(text, fontSize) <= maxWidth) return text;
  const chars = Array.from(text);
  const ellipsis = estimateLabelWidth("…", fontSize);
  let width = 0;
  let count = 0;
  for (const char of chars) {
    const next = width + estimateLabelWidth(char, fontSize);
    if (next + ellipsis > maxWidth) break;
    width = next;
    count += 1;
  }
  if (count < 2) return "";
  return `${chars.slice(0, count).join("").trimEnd()}…`;
}

function spreadPositions(nodes: NodeMapLayoutInput[]): Map<string, { x: number; y: number }> {
  const points = nodes.map((node) => ({ id: node.id, x: Number(node.x) || 0, y: Number(node.y) || 0 }));
  let closest = Infinity;
  for (let i = 0; i < points.length; i += 1) {
    for (let j = i + 1; j < points.length; j += 1) {
      const distance = Math.hypot(points[i]!.x - points[j]!.x, points[i]!.y - points[j]!.y);
      if (distance > 0) closest = Math.min(closest, distance);
    }
  }
  if (Number.isFinite(closest) && closest < NODE_MAP_MIN_SPACING) {
    const xs = points.map((point) => point.x);
    const ys = points.map((point) => point.y);
    const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    const scale = Math.min(NODE_MAP_MIN_SPACING / closest, span > 0 ? Math.max(1, MAX_SPAN / span) : 1);
    for (const point of points) {
      point.x *= scale;
      point.y *= scale;
    }
  }
  // Places still too close (same spot, or a cluster in a huge map) are pushed apart along the line between them.
  for (let round = 0; round < 40; round += 1) {
    let moved = false;
    for (let i = 0; i < points.length; i += 1) {
      for (let j = i + 1; j < points.length; j += 1) {
        const a = points[i]!;
        const b = points[j]!;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let distance = Math.hypot(dx, dy);
        if (distance >= NODE_MAP_MIN_SPACING - 0.01) continue;
        if (distance === 0) {
          dx = 1;
          dy = 0;
          distance = 1;
        }
        const push = (NODE_MAP_MIN_SPACING - Math.hypot(b.x - a.x, b.y - a.y)) / 2;
        a.x -= (dx / distance) * push;
        a.y -= (dy / distance) * push;
        b.x += (dx / distance) * push;
        b.y += (dy / distance) * push;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return new Map(points.map((point) => [point.id, { x: point.x, y: point.y }]));
}

/**
 * Lays out a node map. `visualScale` shrinks circles and text when zoomed in (the map itself is drawn larger), which
 * leaves names more room; positions and bounds do not change with it, so places stay put while zooming.
 */
export function layoutNodeMap(nodes: NodeMapLayoutInput[], visualScale = 1): NodeMapLayout {
  const positions = spreadPositions(nodes);
  const labels = new Map<string, NodeMapLabel>();
  if (positions.size === 0) return { positions, labels, bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0 } };

  const xs = [...positions.values()].map((point) => point.x);
  const ys = [...positions.values()].map((point) => point.y);
  const bounds = {
    minX: Math.min(...xs) - NODE_MAP_PADDING_X,
    maxX: Math.max(...xs) + NODE_MAP_PADDING_X,
    minY: Math.min(...ys) - NODE_MAP_PADDING_Y,
    maxY: Math.max(...ys) + NODE_MAP_PADDING_Y,
  };
  // An outer place's name is not cut short by the map's edge: the map is widened to hold it (panel p10-11). Worked
  // out at 100% zoom, where names are widest, so the bounds stay the same at every zoom.
  for (const node of nodes) {
    const text = typeof node.label === "string" ? node.label.trim() : "";
    const point = positions.get(node.id);
    if (!text || !point) continue;
    const half = Math.min(estimateLabelWidth(text, NODE_MAP_LABEL_FONT_SIZE), MAX_LABEL_WIDTH) / 2 + LABEL_EDGE_GAP;
    bounds.minX = Math.min(bounds.minX, point.x - half);
    bounds.maxX = Math.max(bounds.maxX, point.x + half);
  }

  const radius = NODE_MAP_NODE_RADIUS * visualScale;
  const fontSize = NODE_MAP_LABEL_FONT_SIZE * visualScale;
  const offset = NODE_MAP_LABEL_OFFSET * visualScale;
  const labelHeight = fontSize * LABEL_LINE_HEIGHT;
  const gap = LABEL_GAP * visualScale;
  const maxLabelWidth = MAX_LABEL_WIDTH * visualScale;

  const named = nodes
    .filter((node) => typeof node.label === "string" && node.label.trim())
    .map((node) => {
      const point = positions.get(node.id)!;
      const text = node.label!.trim();
      return { id: node.id, x: point.x, y: point.y, text, need: estimateLabelWidth(text, fontSize) / 2 };
    })
    .sort((a, b) => a.x - b.x || a.y - b.y);
  const needs = new Map(named.map((entry) => [entry.id, entry.need]));

  const placed = new Map<string, { y: number; placement: "above" | "below" }>();
  const labelY = (y: number, placement: "above" | "below") => (placement === "below" ? y + offset : y - offset);

  /**
   * Half the width a name may take at this spot. Against another name in the same band each side gets at least half
   * the distance between them (less the gap), and more when the other name is shorter than its half, so two names
   * sized this way never meet. Circles in the band and the map's edges cut it too.
   */
  const room = (id: string, x: number, y: number, others: Map<string, { y: number }>) => {
    let half = Math.min(maxLabelWidth / 2, x - bounds.minX, bounds.maxX - x);
    for (const [otherId, point] of positions) {
      if (otherId === id) continue;
      if (Math.abs(point.y - y) < radius + labelHeight / 2 + gap) {
        half = Math.min(half, Math.abs(point.x - x) - radius - gap);
      }
    }
    for (const [otherId, other] of others) {
      if (otherId === id || Math.abs(other.y - y) >= labelHeight + gap) continue;
      const otherX = positions.get(otherId)!.x;
      const distance = Math.abs(otherX - x);
      const fairShare = (distance - gap) / 2;
      half = Math.min(half, distance - gap - Math.min(needs.get(otherId) ?? 0, fairShare));
    }
    return Math.max(0, half);
  };

  // Choose a side for each name, left to right: below when the whole name fits there, else above when it fits
  // there, else whichever side leaves more room.
  for (const entry of named) {
    const below = room(entry.id, entry.x, labelY(entry.y, "below"), placed);
    const above = room(entry.id, entry.x, labelY(entry.y, "above"), placed);
    const placement = below >= entry.need || below >= above ? "below" : "above";
    placed.set(entry.id, { y: labelY(entry.y, placement), placement });
  }

  // Size every name against all the others, now that each side is chosen.
  for (const entry of named) {
    const spot = placed.get(entry.id)!;
    const maxWidth = 2 * room(entry.id, entry.x, spot.y, placed);
    const text = fitLabelText(entry.text, maxWidth, fontSize);
    if (!text) continue;
    labels.set(entry.id, { text, placement: spot.placement, x: entry.x, y: spot.y, maxWidth });
  }
  return { positions, labels, bounds };
}
