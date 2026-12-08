// ──────────────────────────────────────────────
// Sprite Overlay — VN-style character sprites in chat
// Supports persisted free placement to avoid group-chat overlap.
// ──────────────────────────────────────────────
import { useState, useEffect, useLayoutEffect, useMemo, useRef, type CSSProperties, type RefObject } from "react";
import { motion, AnimatePresence, type TargetAndTransition } from "framer-motion";
import { Check } from "lucide-react";
import {
  detectExpressionKeyword,
  type SpriteCharacterVisualSettings,
  type SpritePlacement,
  type SpriteSide,
  type WardrobeSpriteLink,
} from "@marinara-engine/shared";
import { useCharacterSprites, useSpriteCatalog } from "../../hooks/use-characters";
import { resolveSpriteFigure } from "./sprite-display-expression";
import { wardrobeSpriteList } from "./wardrobe-sprite-list";
import {
  resolveSpriteTransition,
  type SpriteRenderMode,
  type SpriteTransition as Transition,
} from "../../lib/sprite-transition";
import { useAgentStore } from "../../stores/agent.store";
import {
  SPRITE_DISPLAY_OPACITY_MAX,
  SPRITE_DISPLAY_OPACITY_MIN,
  SPRITE_DISPLAY_SCALE_MAX,
  SPRITE_DISPLAY_SCALE_MIN,
  normalizeSpriteDisplayModes,
  type SpriteDisplayMode,
} from "./sprite-display-modes";
import {
  clampSpritePlacement,
  getDefaultSpritePlacement,
  keepSpriteOnStage,
  type SpritePlacementMap,
} from "./sprite-placement";
import { useSpritePlacementDrag } from "./use-sprite-placement-drag";
import { useTranslation as useUiTranslation } from "react-i18next";
import { cn } from "../../lib/utils";

interface SpriteOverlayProps {
  /** IDs of characters with sprites enabled in this chat */
  characterIds: string[];
  /** The worn wardrobe item's sprite folder per character (#10076): only that folder's sprites (and stand-ins) show. */
  wardrobeSpriteLinks?: Record<string, WardrobeSpriteLink>;
  /** Characters whose wardrobe isn't loaded yet: their sprite waits rather than showing the plain one first. */
  wardrobeLoadingIds?: string[];
  /** The last N messages to detect expressions from */
  messages: Array<{ role: string; characterId?: string | null; content: string }>;
  /** Which side the sidebar / default sprite layout prefers */
  side: SpriteSide | "center";
  /** Which sprite file families roleplay mode should resolve against. */
  spriteDisplayModes?: SpriteDisplayMode[];
  /** Saved expressions per character (from chat metadata) */
  spriteExpressions?: Record<string, string>;
  /** Saved freeform placements per character (from chat metadata) */
  spritePlacements?: SpritePlacementMap;
  /** Sparse display overrides keyed by character or persona ID. */
  characterVisualSettings?: Record<string, SpriteCharacterVisualSettings>;
  /** Whether the overlay is currently in drag-to-arrange mode */
  editing?: boolean;
  /** Called when a sprite is moved (to persist it) */
  onPlacementChange?: (placementKey: string, placement: SpritePlacement) => void;
  /** Called when the user confirms placement from an individual sprite control. */
  onFinishPlacement?: () => void;
  /** When true, only show full-body sprites (full_ prefix) and hide characters without any */
  fullBodyOnly?: boolean;
  /** Multiplier for sprite size. Game mode passes this for full-body sprites. */
  spriteScale?: number;
  /** Multiplier for roleplay expression sprite size. Falls back to spriteScale. */
  expressionSpriteScale?: number;
  /** Multiplier for roleplay full-body sprite size. Falls back to spriteScale. */
  fullBodySpriteScale?: number;
  /** Opacity multiplier for visible sprites. */
  spriteOpacity?: number;
  /** Opacity multiplier for roleplay expression sprites. Falls back to spriteOpacity. */
  expressionSpriteOpacity?: number;
  /** Opacity multiplier for roleplay full-body sprites. Falls back to spriteOpacity. */
  fullBodySpriteOpacity?: number;
  /** Scene-wide size adjustment, applied after individual sprite settings. */
  spriteScaleMultiplier?: number;
  /** When supplied, sprites outside this turn's expression results are dimmed. */
  activeCharacterIds?: readonly string[];
  /** When supplied, only these owners are visible; an empty completed result hides all sprites. */
  visibleCharacterIds?: readonly string[];
  /**
   * "stage" (Visual Novel, Game): the sprites stand anywhere on the whole scene. "column" (classic roleplay): each
   * side the sprites use gets a column of its own beside the messages, and the transcript leaves that room free,
   * so a sprite is never drawn over or behind message text at any width.
   */
  layout?: "stage" | "column";
}

type ColumnSide = "left" | "right";

interface CharacterExpressionState {
  expression: string;
  transition: Transition;
}

interface VisibleSpriteEntry {
  characterId: string;
  /** The column the sprite stands in ("column" layout only). */
  column: ColumnSide;
  /** How many sprites share that column. */
  columnCount: number;
  placementKey: string;
  placement: SpritePlacement;
  zIndex: number;
  fullBodySpriteScale: number;
  expressionSpriteScale: number;
  fullBodySpriteOpacity: number;
  expressionSpriteOpacity: number;
}

function getSpritePlacementKey(characterId: string, renderMode: SpriteRenderMode) {
  return `${characterId}:${renderMode}`;
}

/** Simple keyword-based expression detection from message text (the shared expression keyword list). */
export function detectExpression(text: string): string {
  return detectExpressionKeyword(text);
}

export function SpriteOverlay({
  characterIds,
  wardrobeSpriteLinks,
  wardrobeLoadingIds,
  messages,
  side,
  spriteDisplayModes,
  spriteExpressions,
  spritePlacements,
  characterVisualSettings,
  editing = false,
  onPlacementChange,
  onFinishPlacement,
  fullBodyOnly = false,
  spriteScale = 1,
  expressionSpriteScale,
  fullBodySpriteScale,
  spriteOpacity = 1,
  expressionSpriteOpacity,
  fullBodySpriteOpacity,
  spriteScaleMultiplier = 1,
  activeCharacterIds,
  visibleCharacterIds,
  layout = "stage",
}: SpriteOverlayProps) {
  const { t: localizeUi } = useUiTranslation();
  const stageRef = useRef<HTMLDivElement>(null);
  const leftColumnRef = useRef<HTMLDivElement>(null);
  const rightColumnRef = useRef<HTMLDivElement>(null);
  const columnLayout = layout === "column";
  const resolvedSpriteDisplayModes = useMemo(
    () => normalizeSpriteDisplayModes(spriteDisplayModes),
    [spriteDisplayModes],
  );

  // Subscribe to agent expression results
  const expressionResult = useAgentStore((s) => s.lastResults.get("expression"));
  // Track which agent result we already applied so we don't re-fire for stale results
  const appliedResultRef = useRef<unknown>(null);

  // Track current expression + transition per character
  const [states, setStates] = useState<Record<string, CharacterExpressionState>>(() => {
    const initial: Record<string, CharacterExpressionState> = {};
    if (spriteExpressions) {
      for (const [id, expr] of Object.entries(spriteExpressions)) {
        initial[id] = { expression: expr, transition: "none" };
      }
    }
    return initial;
  });

  // When agent result arrives, prefer it over keyword detection.
  // Persistence happens server-side after validation; this layer only reflects the live result.
  useEffect(() => {
    // Full-body sprites use poses from spriteExpressions (game mode); the facial-expression agent would overwrite them with values like "happy" that don't match any full_* sprite.
    if (fullBodyOnly) return;
    if (expressionResult?.success && expressionResult.data && expressionResult !== appliedResultRef.current) {
      const data = expressionResult.data as {
        expressions?: Array<{ characterId: string; expression: string; transition?: string }>;
      };
      if (data.expressions?.length) {
        appliedResultRef.current = expressionResult;
        const updates: Array<{ characterId: string; expression: string; transition: Transition }> = [];
        for (const e of data.expressions) {
          const t = (["crossfade", "bounce", "shake", "hop", "none"] as Transition[]).includes(
            e.transition as Transition,
          )
            ? (e.transition as Transition)
            : "crossfade";
          updates.push({ characterId: e.characterId, expression: e.expression, transition: t });
        }
        setStates((prev) => {
          const next = { ...prev };
          for (const u of updates) {
            next[u.characterId] = { expression: u.expression, transition: u.transition };
          }
          return next;
        });
        return;
      }
    }
  }, [expressionResult, fullBodyOnly]);

  // Apply saved per-swipe expressions whenever the prop changes (e.g. user swipes).
  // This runs independently of the agent store so swiping always updates the sprite.
  const prevSpriteExpressionsRef = useRef(spriteExpressions);
  useEffect(() => {
    if (spriteExpressions === prevSpriteExpressionsRef.current) return;
    prevSpriteExpressionsRef.current = spriteExpressions;
    if (!spriteExpressions || Object.keys(spriteExpressions).length === 0) return;
    setStates((prev) => {
      const next = { ...prev };
      for (const [id, expr] of Object.entries(spriteExpressions)) {
        // Only update if the expression actually changed to avoid unnecessary re-renders
        if (next[id]?.expression !== expr) {
          next[id] = { expression: expr, transition: "crossfade" };
        }
      }
      return next;
    });
  }, [spriteExpressions]);

  // Fallback: keyword-based detection when no agent result.
  useEffect(() => {
    // Same reason as the agent effect: keyword detection produces facial expressions, not full-body poses.
    if (fullBodyOnly) return;
    if (!messages?.length) return;
    // Only skip fallback when the current agent result has already been applied
    if (expressionResult?.success && expressionResult === appliedResultRef.current) return;

    const newStates: Record<string, CharacterExpressionState> = {};

    for (const id of characterIds) {
      const saved = spriteExpressions?.[id];
      if (saved) {
        newStates[id] = { expression: saved, transition: "none" };
      }
    }

    const recentAssistant = messages.filter((m) => m.role === "assistant").slice(-5);
    for (const msg of recentAssistant) {
      if (msg.characterId && !newStates[msg.characterId]) {
        const expr = detectExpression(msg.content);
        newStates[msg.characterId] = { expression: expr, transition: "crossfade" };
      }
    }

    for (const id of characterIds) {
      if (!newStates[id]) {
        const lastMsg = [...messages].reverse().find((m) => m.characterId === id && m.role === "assistant");
        const expr = lastMsg ? detectExpression(lastMsg.content) : "neutral";
        newStates[id] = { expression: expr, transition: "crossfade" };
      }
    }

    setStates(newStates);
  }, [messages, characterIds, expressionResult, spriteExpressions, fullBodyOnly]);

  const renderModes = useMemo<SpriteRenderMode[]>(() => {
    if (fullBodyOnly) return ["full-body"];
    const modes: SpriteRenderMode[] = [];
    if (resolvedSpriteDisplayModes.includes("full-body")) modes.push("full-body");
    if (resolvedSpriteDisplayModes.includes("expressions")) modes.push("expressions");
    return modes;
  }, [fullBodyOnly, resolvedSpriteDisplayModes]);
  const resolvedExpressionSpriteScale = expressionSpriteScale ?? spriteScale;
  const resolvedFullBodySpriteScale = fullBodySpriteScale ?? spriteScale;
  const resolvedExpressionSpriteOpacity = expressionSpriteOpacity ?? spriteOpacity;
  const resolvedFullBodySpriteOpacity = fullBodySpriteOpacity ?? spriteOpacity;
  const visibleSpriteEntries = useMemo<VisibleSpriteEntry[]>(() => {
    const entries: VisibleSpriteEntry[] = [];
    // A character drawn from both families stands as one figure: its body, with the face above it. The
    // body's place is the figure's place, so Arrange moves both together.
    const primaryMode: SpriteRenderMode = renderModes.includes("full-body") ? "full-body" : "expressions";

    const shown = characterIds.filter((charId) => !visibleCharacterIds || visibleCharacterIds.includes(charId));
    const columnOf = (charId: string): ColumnSide =>
      (characterVisualSettings?.[charId]?.spritePosition ?? side) === "left" ? "left" : "right";
    const columnMembers = (column: ColumnSide) => shown.filter((charId) => columnOf(charId) === column);
    for (const [index, charId] of characterIds.entries()) {
      if (visibleCharacterIds && !visibleCharacterIds.includes(charId)) continue;
      const characterSettings = characterVisualSettings?.[charId];
      const characterSide = characterSettings?.spritePosition ?? side;
      const placementKey = getSpritePlacementKey(charId, primaryMode);
      const savedPlacement =
        spritePlacements?.[placementKey] ??
        spritePlacements?.[getSpritePlacementKey(charId, "expressions")] ??
        spritePlacements?.[charId];
      const column = columnOf(charId);
      const members = columnMembers(column);
      // In a column, sprites share its width side by side; a saved place is read inside the column.
      const defaultPlacement = columnLayout
        ? getDefaultSpritePlacement(members.indexOf(charId), members.length, "center")
        : getDefaultSpritePlacement(index, characterIds.length, characterSide);
      entries.push({
        characterId: charId,
        column,
        columnCount: members.length,
        placementKey,
        placement: clampSpritePlacement(savedPlacement ?? defaultPlacement),
        zIndex: 10 + index,
        fullBodySpriteScale: characterSettings?.fullBodySpriteScale ?? resolvedFullBodySpriteScale,
        expressionSpriteScale: characterSettings?.expressionSpriteScale ?? resolvedExpressionSpriteScale,
        fullBodySpriteOpacity: characterSettings?.fullBodySpriteOpacity ?? resolvedFullBodySpriteOpacity,
        expressionSpriteOpacity: characterSettings?.expressionSpriteOpacity ?? resolvedExpressionSpriteOpacity,
      });
    }

    return entries;
  }, [
    characterIds,
    characterVisualSettings,
    columnLayout,
    renderModes,
    resolvedExpressionSpriteOpacity,
    resolvedExpressionSpriteScale,
    resolvedFullBodySpriteOpacity,
    resolvedFullBodySpriteScale,
    side,
    spritePlacements,
    visibleCharacterIds,
  ]);

  const usedColumns = columnLayout
    ? (["left", "right"] as const).filter((column) => visibleSpriteEntries.some((entry) => entry.column === column))
    : [];
  const columnKey = usedColumns.join(" ");
  // Figures share their column's width, so a column widens with the most figures it holds (globals.css caps it).
  const columnFigures = Math.max(
    1,
    ...usedColumns.map((column) => visibleSpriteEntries.filter((entry) => entry.column === column).length),
  );
  // The transcript leaves the columns free (globals.css: [data-sprite-column]).
  useLayoutEffect(() => {
    const root = stageRef.current?.closest<HTMLElement>('[data-chat-mode="roleplay"]');
    if (!root || !columnKey) return;
    root.setAttribute("data-sprite-column", columnKey);
    root.style.setProperty("--mari-sprite-column-count", String(columnFigures));
    return () => {
      root.removeAttribute("data-sprite-column");
      root.style.removeProperty("--mari-sprite-column-count");
    };
  }, [columnFigures, columnKey]);

  if (visibleSpriteEntries.length === 0) return null;

  const stageZIndexClass = editing ? "z-[35]" : "z-[5]";
  const renderSprite = (entry: VisibleSpriteEntry, ref: RefObject<HTMLDivElement | null>) => {
    const dimmed = !editing && activeCharacterIds && !activeCharacterIds.includes(entry.characterId);
    return (
      <CharacterSprite
        key={entry.characterId}
        characterId={entry.characterId}
        wardrobeSpriteLink={wardrobeSpriteLinks?.[entry.characterId] ?? null}
        wardrobePending={wardrobeLoadingIds?.includes(entry.characterId) ?? false}
        placementKey={entry.placementKey}
        expression={states[entry.characterId]?.expression ?? "neutral"}
        transition={states[entry.characterId]?.transition ?? "crossfade"}
        placement={entry.placement}
        spriteCount={characterIds.length}
        columnCount={columnLayout ? entry.columnCount : undefined}
        editing={editing}
        zIndex={entry.zIndex}
        stageRef={ref}
        onPlacementChange={onPlacementChange}
        fullBodyOnly={fullBodyOnly}
        spriteDisplayModes={renderModes}
        fullBodySpriteScale={entry.fullBodySpriteScale * spriteScaleMultiplier}
        expressionSpriteScale={entry.expressionSpriteScale * spriteScaleMultiplier}
        fullBodySpriteOpacity={entry.fullBodySpriteOpacity * (dimmed ? 0.45 : 1)}
        expressionSpriteOpacity={entry.expressionSpriteOpacity * (dimmed ? 0.45 : 1)}
      />
    );
  };
  return (
    <div ref={stageRef} className={`pointer-events-none absolute inset-0 overflow-hidden ${stageZIndexClass}`}>
      {columnLayout
        ? usedColumns.map((column) => (
            <div
              key={column}
              ref={column === "left" ? leftColumnRef : rightColumnRef}
              className={`mari-sprite-column mari-sprite-column--${column}`}
              data-mari-part="sprite-column"
            >
              {visibleSpriteEntries
                .filter((entry) => entry.column === column)
                .map((entry) => renderSprite(entry, column === "left" ? leftColumnRef : rightColumnRef))}
            </div>
          ))
        : visibleSpriteEntries.map((entry) => renderSprite(entry, stageRef))}

      {editing && (
        // One bar for the whole stage (QC Nov 28 p2 M4): per-sprite handles piled up on overlapping sprites.
        // It sits under the top bar, clear of the composer.
        <div className="pointer-events-auto absolute left-1/2 top-[max(4.5rem,calc(env(safe-area-inset-top)+3.5rem))] z-[50] flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-2 rounded-full border border-white/10 bg-black/70 py-1 pl-3 pr-1 text-[0.6875rem] font-medium text-white/85 shadow-lg backdrop-blur-md">
          <span className="min-w-0">{localizeUi("ui.chat.spriteoverlay.dragSpritesToMoveThem")}</span>
          <button
            type="button"
            onClick={() => onFinishPlacement?.()}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--primary)] px-2.5 py-1 text-[0.6875rem] font-semibold text-[var(--primary-foreground)] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          >
            <Check size="0.75rem" strokeWidth={2.4} />
            {localizeUi("ui.chat.spriteoverlay.done")}
          </button>
        </div>
      )}
    </div>
  );
}

// ── Transition animation variants ──────────────────────────

interface SpriteVariant {
  initial: TargetAndTransition;
  animate: TargetAndTransition;
  exit: TargetAndTransition;
}

const CROSSFADE: SpriteVariant = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.4, ease: "easeInOut" } },
  exit: { opacity: 0, transition: { duration: 0.3 } },
};

const BOUNCE: SpriteVariant = {
  initial: { opacity: 0, scale: 0.85 },
  animate: { opacity: 1, scale: [0.85, 1.08, 0.97, 1], transition: { duration: 0.5, times: [0, 0.4, 0.7, 1] } },
  exit: { opacity: 0, scale: 0.9, transition: { duration: 0.25 } },
};

const SHAKE: SpriteVariant = {
  initial: { opacity: 0 },
  animate: { opacity: 1, x: [0, -6, 6, -4, 4, -2, 2, 0], transition: { duration: 0.45, ease: "easeOut" } },
  exit: { opacity: 0, transition: { duration: 0.2 } },
};

const HOP: SpriteVariant = {
  initial: { opacity: 0, y: 0 },
  animate: { opacity: 1, y: [0, -18, 0, -8, 0], transition: { duration: 0.5, times: [0, 0.3, 0.55, 0.75, 1] } },
  exit: { opacity: 0, transition: { duration: 0.2 } },
};

const NONE_VARIANT: SpriteVariant = {
  initial: { opacity: 1 },
  animate: { opacity: 1, transition: { duration: 0 } },
  exit: { opacity: 0, transition: { duration: 0 } },
};

const TRANSITION_VARIANTS: Record<Transition, SpriteVariant> = {
  crossfade: CROSSFADE,
  bounce: BOUNCE,
  shake: SHAKE,
  hop: HOP,
  none: NONE_VARIANT,
};

// ── Character Sprite ───────────────────────────────────────

function CharacterSprite({
  characterId,
  placementKey,
  expression,
  transition,
  placement,
  spriteCount,
  columnCount,
  editing,
  zIndex,
  stageRef,
  onPlacementChange,
  fullBodyOnly = false,
  spriteDisplayModes,
  fullBodySpriteScale = 1,
  expressionSpriteScale = 1,
  fullBodySpriteOpacity = 1,
  expressionSpriteOpacity = 1,
  wardrobeSpriteLink,
  wardrobePending,
}: {
  characterId: string;
  wardrobeSpriteLink: WardrobeSpriteLink | null;
  wardrobePending: boolean;
  placementKey: string;
  expression: string;
  transition: Transition;
  placement: SpritePlacement;
  spriteCount: number;
  /** Set in the "column" layout: the sprite fits its share of the column's width instead of a share of the screen. */
  columnCount?: number;
  editing: boolean;
  zIndex: number;
  stageRef: RefObject<HTMLDivElement | null>;
  onPlacementChange?: (placementKey: string, placement: SpritePlacement) => void;
  fullBodyOnly?: boolean;
  spriteDisplayModes: readonly SpriteRenderMode[];
  fullBodySpriteScale?: number;
  expressionSpriteScale?: number;
  fullBodySpriteOpacity?: number;
  expressionSpriteOpacity?: number;
}) {
  const { t: localizeUi } = useUiTranslation();
  const { data: allSprites } = useCharacterSprites(characterId);
  // The catalog carries the folders; it's only fetched while something with a sprite folder is worn.
  const { data: catalog, isError: catalogFailed } = useSpriteCatalog(wardrobeSpriteLink ? characterId : null);
  const sprites = useMemo(
    () => wardrobeSpriteList(allSprites, catalog, wardrobeSpriteLink, { pending: wardrobePending, catalogFailed }),
    [allSprites, catalog, catalogFailed, wardrobePending, wardrobeSpriteLink],
  );
  const prevExpressionRef = useRef(expression);
  const figureRef = useRef<HTMLDivElement>(null);
  const [activeTransition, setActiveTransition] = useState<Transition>(transition);
  const [figureWidths, setFigureWidths] = useState({ figure: 0, stage: 0 });
  const {
    placement: currentPlacement,
    dragging: isDragging,
    onPointerDown,
  } = useSpritePlacementDrag({ placement, placementKey, editing, stageRef, onPlacementChange });

  const figure = useMemo(
    () => resolveSpriteFigure(sprites, expression, fullBodyOnly ? ["full-body"] : spriteDisplayModes),
    [sprites, expression, fullBodyOnly, spriteDisplayModes],
  );
  const renderMode: SpriteRenderMode = figure?.renderMode ?? "expressions";
  const spriteUrl = figure?.sprite.url ?? null;
  const badgeUrl = figure?.face?.url ?? null;
  const spriteScale = renderMode === "full-body" ? fullBodySpriteScale : expressionSpriteScale;
  const spriteOpacity = renderMode === "full-body" ? fullBodySpriteOpacity : expressionSpriteOpacity;

  const standardSizeClass =
    spriteCount >= 3
      ? "h-[calc(50vh*var(--game-sprite-scale))] max-w-[calc(55vw*var(--game-sprite-scale))] md:h-[calc(44vh*var(--game-sprite-scale))] md:max-w-[calc(26vw*var(--game-sprite-scale))]"
      : spriteCount === 2
        ? "h-[calc(55vh*var(--game-sprite-scale))] max-w-[calc(60vw*var(--game-sprite-scale))] md:h-[calc(52vh*var(--game-sprite-scale))] md:max-w-[calc(32vw*var(--game-sprite-scale))]"
        : "h-[calc(65vh*var(--game-sprite-scale))] max-w-[calc(80vw*var(--game-sprite-scale))] md:h-[calc(60vh*var(--game-sprite-scale))] md:max-w-[calc(38vw*var(--game-sprite-scale))]";
  const fullBodySizeClass =
    spriteCount >= 3
      ? "h-[calc(54vh*var(--game-sprite-scale))] max-w-[calc(58vw*var(--game-sprite-scale))] md:h-[calc(50vh*var(--game-sprite-scale))] md:max-w-[calc(28vw*var(--game-sprite-scale))]"
      : spriteCount === 2
        ? "h-[calc(60vh*var(--game-sprite-scale))] max-w-[calc(64vw*var(--game-sprite-scale))] md:h-[calc(56vh*var(--game-sprite-scale))] md:max-w-[calc(34vw*var(--game-sprite-scale))]"
        : "h-[calc(64vh*var(--game-sprite-scale))] max-w-[calc(86vw*var(--game-sprite-scale))] md:h-[calc(62vh*var(--game-sprite-scale))] md:max-w-[calc(44vw*var(--game-sprite-scale))]";
  const sizeClass = renderMode === "full-body" ? fullBodySizeClass : standardSizeClass;
  const spriteScaleStyle = useMemo<CSSProperties>(
    () =>
      ({
        "--game-sprite-scale": clampScale(spriteScale),
      }) as CSSProperties,
    [spriteScale],
  );
  // The face above a body is a quarter of the body's height at 100 %; Expression size scales it.
  const badgeHeightPercent = 26 * clampScale(expressionSpriteScale);

  useEffect(() => {
    if (prevExpressionRef.current !== expression) {
      setActiveTransition(transition);
      prevExpressionRef.current = expression;
    }
  }, [expression, transition]);

  // Keep the whole figure on the stage: a phone pushed the first of three sprites partly off screen.
  useLayoutEffect(() => {
    const figureElement = figureRef.current;
    // The stage is the figure's parent. Its ref is not attached yet when this first runs (children lay out first).
    const stage = figureElement?.parentElement;
    if (!figureElement || !stage) return;
    const measure = () => {
      const next = { figure: figureElement.offsetWidth, stage: stage.clientWidth };
      setFigureWidths((previous) =>
        previous.figure === next.figure && previous.stage === next.stage ? previous : next,
      );
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(figureElement);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [spriteUrl]);

  if (!spriteUrl) return null;

  // Full-body stage changes should not blink when an agent explicitly returns `none`.
  const variant = TRANSITION_VARIANTS[resolveSpriteTransition(renderMode, activeTransition)];
  const left = keepSpriteOnStage(currentPlacement.x, figureWidths.figure, figureWidths.stage);
  const spriteAlt = (mode: SpriteRenderMode) =>
    localizeUi("ui.chat.charactersprite.value1Value2Sprite", {
      value1:
        mode === "full-body"
          ? localizeUi("ui.chat.charactersprite.fullBody")
          : localizeUi("ui.chat.charactersprite.expression"),
      value2: expression,
    });

  return (
    <div
      ref={figureRef}
      className={cn(
        "absolute -translate-x-1/2 -translate-y-full select-none",
        editing
          ? "pointer-events-auto cursor-grab rounded-xl outline-dashed outline-2 outline-offset-2 outline-white/45 active:cursor-grabbing"
          : "pointer-events-none",
      )}
      style={{
        left: `${left}%`,
        top: `${currentPlacement.y}%`,
        zIndex: isDragging ? 40 : zIndex,
        touchAction: editing ? "none" : "auto",
        ...(columnCount ? { width: `calc(100% / ${columnCount})` } : {}),
      }}
      onPointerDown={onPointerDown}
    >
      <div className="relative grid" style={{ opacity: clampOpacity(spriteOpacity) }}>
        <AnimatePresence mode="sync">
          <motion.img
            key={`${placementKey}-${expression}`}
            src={spriteUrl}
            alt={spriteAlt(renderMode)}
            className={cn(
              columnCount ? "mari-sprite-column__img" : `${sizeClass} w-auto`,
              "col-start-1 row-start-1 object-contain drop-shadow-[0_0_20px_rgba(0,0,0,0.5)]",
            )}
            style={spriteScaleStyle}
            draggable={false}
            initial={variant.initial}
            animate={variant.animate}
            exit={variant.exit}
          />
        </AnimatePresence>
      </div>

      {badgeUrl && (
        <div
          className="absolute bottom-[calc(100%+0.5rem)] left-1/2 aspect-square -translate-x-1/2 overflow-hidden rounded-2xl bg-black/35 shadow-lg ring-1 ring-white/15"
          style={{ height: `${badgeHeightPercent}%`, opacity: clampOpacity(expressionSpriteOpacity) }}
        >
          <AnimatePresence mode="sync">
            <motion.img
              key={`${placementKey}-face-${expression}`}
              src={badgeUrl}
              alt={spriteAlt("expressions")}
              className="absolute inset-0 h-full w-full object-contain"
              draggable={false}
              initial={TRANSITION_VARIANTS[activeTransition].initial}
              animate={TRANSITION_VARIANTS[activeTransition].animate}
              exit={TRANSITION_VARIANTS[activeTransition].exit}
            />
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}

function clampScale(scale: number) {
  return Math.max(SPRITE_DISPLAY_SCALE_MIN, Math.min(SPRITE_DISPLAY_SCALE_MAX, scale));
}

function clampOpacity(opacity: number) {
  return Math.max(SPRITE_DISPLAY_OPACITY_MIN, Math.min(SPRITE_DISPLAY_OPACITY_MAX, opacity));
}
