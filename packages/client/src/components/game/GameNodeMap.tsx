// ──────────────────────────────────────────────
// Game: Node Map (dungeons/interiors)
// ──────────────────────────────────────────────
import { useState, useCallback, type ReactNode } from "react";
import { cn } from "../../lib/utils";
import type { GameMap } from "@marinara-engine/shared";
import { useTranslation as useUiTranslation } from "react-i18next";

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

  // Calculate SVG bounds from node positions. The padding leaves room for the place names under the nodes.
  const xs = nodes.map((n) => n.x);
  const ys = nodes.map((n) => n.y);
  const padding = 40;
  let minX = Math.min(...xs) - padding;
  let maxX = Math.max(...xs) + padding;
  let minY = Math.min(...ys) - padding;
  let maxY = Math.max(...ys) + padding + 12;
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

  // Build adjacency for current node highlighting
  const adjacentIds = new Set<string>();
  for (const edge of edges) {
    if (edge.from === currentNodeId) adjacentIds.add(edge.to);
    if (edge.to === currentNodeId) adjacentIds.add(edge.from);
  }

  const visualScale = Math.pow(Math.max(zoom, 1), -1.12);
  const edgeStrokeWidth = 2 * visualScale;
  const nodeRadius = 16 * visualScale;
  const emojiFontSize = 12 * visualScale;
  const labelOffset = nodeRadius + 10 * visualScale;
  const labelFontSize = 9 * visualScale;

  return (
    <div className="relative" onMouseLeave={() => setHoveredNodeId(null)}>
      <div
        className={cn(
          "relative w-full rounded-lg",
          compactFit && zoom <= 1 ? "flex justify-center overflow-hidden" : "overflow-auto",
        )}
        style={{
          aspectRatio: `${viewWidth} / ${viewHeight}`,
          maxHeight: mapViewportMaxHeight,
        }}
      >
        <div
          className="relative"
          style={{
            width: mapWidth,
            marginLeft: zoom <= 1 ? "auto" : undefined,
            marginRight: zoom <= 1 ? "auto" : undefined,
          }}
        >
          {topLeftAction}
          {topRightAction}
          <svg
            viewBox={`${visibleMinX} ${visibleMinY} ${visibleViewWidth} ${visibleViewHeight}`}
            className="block w-full rounded-lg border border-[var(--marinara-chat-chrome-input-border)] bg-[var(--marinara-chat-chrome-input-bg)]"
          >
            {/* Edges */}
            {edges.map((edge) => {
              const from = nodes.find((n) => n.id === edge.from);
              const to = nodes.find((n) => n.id === edge.to);
              if (!from || !to) return null;
              const isTraversed = from.discovered && to.discovered;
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
              const isHovered = hoveredNodeId === node.id;
              const name = isDiscovered ? node.label : localizeUi("ui.game.gamegridmap.undiscovered");

              return (
                <g
                  key={node.id}
                  onClick={() => handleTap(node.id, isClickable)}
                  onMouseEnter={() => setHoveredNodeId(node.id)}
                  className={cn(isClickable && "cursor-pointer")}
                  role="img"
                  aria-label={name}
                >
                  <title>{name}</title>
                  {/* Background circle */}
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={nodeRadius}
                    fill={
                      isCurrent
                        ? "rgba(255, 255, 255, 0.2)"
                        : isSelected
                          ? "rgba(56, 189, 248, 0.18)"
                          : node.discovered
                            ? "rgba(100, 100, 100, 0.3)"
                            : "rgba(50, 50, 50, 0.4)"
                    }
                    stroke={
                      isCurrent
                        ? "#ffffff"
                        : isSelected
                          ? "#38bdf8"
                          : isAdjacent && !disabled
                            ? "#a8a29e"
                            : isDiscovered && !disabled
                              ? "rgba(148, 163, 184, 0.45)"
                              : "transparent"
                    }
                    strokeWidth={(isCurrent || isSelected ? 2 : 1) * visualScale}
                  />
                  {/* Emoji */}
                  <text
                    x={node.x}
                    y={node.y}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={emojiFontSize}
                    className="pointer-events-none"
                  >
                    {node.discovered ? node.emoji : "❓"}
                  </text>
                  {/* Place name under every discovered node, not only on hover (panel p8-02). */}
                  {isDiscovered && node.label && (
                    <text
                      x={node.x}
                      y={node.y + labelOffset}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={labelFontSize}
                      fontWeight={isCurrent || isHovered ? 600 : 400}
                      fill="var(--marinara-chat-chrome-panel-text, currentColor)"
                      stroke="var(--marinara-chat-chrome-input-bg, transparent)"
                      strokeWidth={3 * visualScale}
                      paintOrder="stroke"
                      className="pointer-events-none"
                    >
                      {node.label.length > 18 ? node.label.slice(0, 17) + "…" : node.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </div>
  );
}
