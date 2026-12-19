import { useState, useCallback, type ReactNode } from "react";
import { cn } from "../../lib/utils";
import { activateRowFromKey } from "../../lib/activate-row-from-key";
import type { GameMap } from "@marinara-engine/shared";
import { useTranslation as useUiTranslation } from "react-i18next";
import {
  layoutNodeMap,
  NODE_MAP_LABEL_FONT_SIZE,
  NODE_MAP_MIN_PIXELS_PER_UNIT,
  NODE_MAP_NODE_RADIUS,
} from "./node-map-layout";

interface GameNodeMapProps {
  map: GameMap;
  onNodeClick: (nodeId: string) => void;
  selectedNodeId?: string | null;
  /** When true, node clicks are disabled (e.g. narration still playing) */
  disabled?: boolean;
  showPartyPosition?: boolean;
  zoom?: number;
  topLeftAction?: ReactNode;
  topRightAction?: ReactNode;
  compactFit?: boolean;
}

export function GameNodeMap({
  map,
  onNodeClick,
  selectedNodeId,
  disabled,
  showPartyPosition = true,
  zoom = 1,
  topLeftAction,
  topRightAction,
  compactFit,
}: GameNodeMapProps) {
  const { t: localizeUi } = useUiTranslation();
  const nodes = map.nodes || [];
  const edges = map.edges || [];
  const currentNodeId = showPartyPosition && typeof map.partyPosition === "string" ? map.partyPosition : null;
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  const handleTap = useCallback(
    (nodeId: string, isClickable: boolean) => {
      // On mobile: first tap shows tooltip, second tap navigates
      if (hoveredNodeId === nodeId && isClickable) {
        onNodeClick(nodeId);
      } else {
        setHoveredNodeId(nodeId);
      }
    },
    [hoveredNodeId, onNodeClick],
  );

  // Guard against empty nodes — no SVG to render
  if (nodes.length === 0) {
    return (
      <div className="flex items-center justify-center rounded-lg border border-[var(--marinara-chat-chrome-input-border)] bg-[var(--marinara-chat-chrome-input-bg)] p-4 text-xs text-[var(--marinara-chat-chrome-panel-muted)]">
        {localizeUi("ui.game.gamenodemap.noMapNodesAvailable")}
      </div>
    );
  }

  // Spread the places so circles and names never cover each other, then frame them. The padding leaves room for
  // the place names beside the outermost nodes (panel p8-02, one-row maps at 375 px).
  const visualScale = Math.pow(Math.max(zoom, 1), -1.12);
  const layout = layoutNodeMap(
    nodes.map((n) => ({ id: n.id, x: n.x, y: n.y, label: n.discovered ? n.label : null })),
    visualScale,
  );
  let { minX, maxX, minY, maxY } = layout.bounds;
  const positionOf = (n: { id: string; x: number; y: number }) => layout.positions.get(n.id) ?? { x: n.x, y: n.y };
  // A map whose places sit in one column or row would otherwise be a thin strip: drawn at full width, its first
  // node filled a phone screen and the rest sat off the canvas (phone panel p8-02). Keep the view between
  // 1:1 and 2:1 by widening the short side around the middle.
  const spanX = maxX - minX;
  const spanY = maxY - minY;
  if (spanX < spanY) {
    minX -= (spanY - spanX) / 2;
    maxX += (spanY - spanX) / 2;
  } else if (spanY < spanX / 2) {
    minY -= (spanX / 2 - spanY) / 2;
    maxY += (spanX / 2 - spanY) / 2;
  }
  const viewWidth = maxX - minX || 200;
  const viewHeight = maxY - minY || 200;
  const zoomOutScale = Math.min(zoom, 1);
  const visibleViewWidth = viewWidth / zoomOutScale;
  const visibleViewHeight = viewHeight / zoomOutScale;
  const centerX = minX + viewWidth / 2;
  const centerY = minY + viewHeight / 2;
  const visibleMinX = centerX - visibleViewWidth / 2;
  const visibleMinY = centerY - visibleViewHeight / 2;
  const ratio = (viewWidth / viewHeight).toFixed(3);
  const mapViewportMaxHeight = compactFit ? "min(42dvh, 15rem)" : "min(52vh, 340px)";
  const compactFitWidth = `min(100%, ${((15 * viewWidth) / viewHeight).toFixed(3)}rem, ${((42 * viewWidth) / viewHeight).toFixed(3)}dvh)`;
  // At 100% or less the whole map fits the box (fit to view); zooming in makes it wider than the box, to scroll.
  const fitWidth = `min(100%, calc(${mapViewportMaxHeight} * ${ratio}))`;
  const mapWidth = zoom > 1 ? `${zoom * 100}%` : compactFit ? compactFitWidth : fitWidth;
  // At 100% never drawn so small that names can't be read: a narrow box pans sideways instead. Zoomed out, the
  // minimum shrinks with it, so the whole map fits the box at half size.
  const minContentWidth = Math.round(viewWidth * NODE_MAP_MIN_PIXELS_PER_UNIT * zoom);
  // The box is as tall as that drawing, with its 1px border, so panning sideways never adds a vertical scroll.
  const minContentHeight = `min(${mapViewportMaxHeight}, ${Math.ceil(minContentWidth / (viewWidth / viewHeight)) + 2}px)`;

  // Build adjacency for current node highlighting
  const adjacentIds = new Set<string>();
  for (const edge of edges) {
    if (edge.from === currentNodeId) adjacentIds.add(edge.to);
    if (edge.to === currentNodeId) adjacentIds.add(edge.from);
  }

  const edgeStrokeWidth = 2 * visualScale;
  const nodeRadius = NODE_MAP_NODE_RADIUS * visualScale;
  const emojiFontSize = 12 * visualScale;
  const labelFontSize = NODE_MAP_LABEL_FONT_SIZE * visualScale;

  return (
    <div className="relative" onMouseLeave={() => setHoveredNodeId(null)}>
      {/* The map controls sit on the box, not on the drawing, so they stay in view while the map pans. */}
      {topLeftAction}
      {topRightAction}
      <div
        className={cn(
          "relative w-full rounded-lg",
          // At 100% or less the map only ever pans sideways (its minimum width); the 1px border would otherwise
          // add a vertical scroll.
          zoom <= 1 ? "overflow-x-auto overflow-y-hidden" : "overflow-auto",
          compactFit && zoom <= 1 && "flex",
        )}
        data-node-map-min-width={minContentWidth}
        style={{
          aspectRatio: `${viewWidth} / ${viewHeight}`,
          maxHeight: mapViewportMaxHeight,
          minHeight: minContentHeight,
        }}
      >
        <div
          className="relative"
          style={{
            width: mapWidth,
            minWidth: `${minContentWidth}px`,
            flexShrink: 0,
            marginLeft: zoom <= 1 ? "auto" : undefined,
            marginRight: zoom <= 1 ? "auto" : undefined,
          }}
        >
          <svg
            viewBox={`${visibleMinX} ${visibleMinY} ${visibleViewWidth} ${visibleViewHeight}`}
            className="block w-full rounded-lg border border-[var(--marinara-chat-chrome-input-border)] bg-[var(--marinara-chat-chrome-input-bg)]"
          >
            {/* Edges */}
            {edges.map((edge) => {
              const fromNode = nodes.find((n) => n.id === edge.from);
              const toNode = nodes.find((n) => n.id === edge.to);
              if (!fromNode || !toNode) return null;
              const from = positionOf(fromNode);
              const to = positionOf(toNode);
              const isTraversed = fromNode.discovered && toNode.discovered;
              return (
                <line
                  key={`${edge.from}-${edge.to}`}
                  x1={from.x}
                  y1={from.y}
                  x2={to.x}
                  y2={to.y}
                  stroke={isTraversed ? "rgba(168, 162, 158, 0.5)" : "rgba(100, 100, 100, 0.2)"}
                  strokeWidth={edgeStrokeWidth}
                  strokeDasharray={isTraversed ? "none" : "4 4"}
                />
              );
            })}

            {/* Nodes */}
            {nodes.map((node) => {
              const isCurrent = node.id === currentNodeId;
              const isSelected = node.id === selectedNodeId;
              const isAdjacent = adjacentIds.has(node.id);
              const isDiscovered = !!node.discovered;
              const isClickable = !disabled && (isCurrent || isAdjacent || isDiscovered);
              const name = isDiscovered ? node.label : localizeUi("ui.game.gamegridmap.undiscovered");
              const { x: nodeX, y: nodeY } = positionOf(node);

              return (
                <g
                  key={node.id}
                  role="button"
                  tabIndex={isClickable ? 0 : undefined}
                  aria-disabled={isClickable ? undefined : true}
                  aria-label={node.discovered ? node.label : localizeUi("ui.game.gamegridmap.undiscovered")}
                  onClick={() => handleTap(node.id, isClickable)}
                  onKeyDown={(event) => activateRowFromKey(event, () => isClickable && onNodeClick(node.id))}
                  onFocus={() => setHoveredNodeId(node.id)}
                  onMouseEnter={() => setHoveredNodeId(node.id)}
                  className={cn(isClickable && "cursor-pointer")}
                >
                  <title>{name}</title>
                  {/* Background circle. Where you are is drawn in the accent, filled and ringed: a white ring and a
                      faint white fill vanished on a light theme (QC panel 6, p8-10). */}
                  <circle
                    cx={nodeX}
                    cy={nodeY}
                    r={nodeRadius}
                    fill={
                      isCurrent
                        ? "color-mix(in srgb, var(--marinara-app-accent-static, var(--primary)) 35%, transparent)"
                        : isSelected
                          ? "rgba(56, 189, 248, 0.18)"
                          : node.discovered
                            ? "rgba(100, 100, 100, 0.3)"
                            : "rgba(50, 50, 50, 0.4)"
                    }
                    stroke={
                      isCurrent
                        ? "var(--marinara-app-accent-static, var(--primary))"
                        : isSelected
                          ? "#38bdf8"
                          : isAdjacent && !disabled
                            ? "#a8a29e"
                            : isDiscovered && !disabled
                              ? "rgba(148, 163, 184, 0.45)"
                              : "transparent"
                    }
                    strokeWidth={(isCurrent ? 2.5 : isSelected ? 2 : 1) * visualScale}
                  />
                  {/* Emoji */}
                  <text
                    x={nodeX}
                    y={nodeY}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={emojiFontSize}
                    className="pointer-events-none"
                  >
                    {node.discovered ? node.emoji : "❓"}
                  </text>
                </g>
              );
            })}

            {/* Place names, drawn over every line and circle, each on a backing halo as wide as a letter gap, so a
                road running behind a name never shows through it (phone panel p8-09). Below the node, or above when
                a close neighbour's name sits below, shortened only when the neighbours leave no room. */}
            {nodes.map((node) => {
              const label = layout.labels.get(node.id);
              if (!node.discovered || !label) return null;
              const isCurrent = node.id === currentNodeId;
              const isHovered = hoveredNodeId === node.id;
              return (
                <text
                  key={`label-${node.id}`}
                  x={label.x}
                  y={label.y}
                  data-placement={label.placement}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={labelFontSize}
                  fontWeight={isCurrent || isHovered ? 600 : 400}
                  fill="var(--marinara-chat-chrome-panel-text, currentColor)"
                  stroke="var(--marinara-chat-chrome-input-bg, #111)"
                  strokeWidth={labelFontSize * 0.7}
                  strokeLinejoin="round"
                  paintOrder="stroke"
                  className="pointer-events-none"
                >
                  {label.text}
                </text>
              );
            })}
          </svg>
        </div>
      </div>
    </div>
  );
}
