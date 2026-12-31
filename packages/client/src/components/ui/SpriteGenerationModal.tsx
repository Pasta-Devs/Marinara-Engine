// ──────────────────────────────────────────────
// Sprite generator
// ──────────────────────────────────────────────
// Generates a character expression sheet via image generation,
// slices it into individual sprites, and lets the user label/save them.
// A page of the Sprites tab (and of a 2D avatar's face maker): it replaces the sprite library while open, and its
// prompt review and model picker open inside it, not in windows over it (owner rule: no modals for editors).
import { pickFiles } from "../../lib/pick-files";
import { scrollBehavior } from "../../lib/reduced-motion";
import { useState, useRef, useMemo, useCallback, useEffect, useId } from "react";
import { X, Check, ArrowLeft, Crop, RotateCcw, Film, Loader2, AlertTriangle, Pencil } from "lucide-react";
import { ImageGenerateIcon } from "./image-generate-icon";
import { SHEET_BUTTON_PRIMARY, SHEET_BUTTON_QUIET, SHEET_BUTTON_SECONDARY } from "./neutral-surface-styles";
import { NeedsModelChip } from "../connections/NeedsModelChip";
import { ConnectionSelect } from "../connections/ConnectionSelect";
import { cn } from "../../lib/utils";
import { useConnections, useImageReferencePictureLimit } from "../../hooks/use-connections";
import { rowUsesMediaSource } from "../../lib/media-source";
import { characterSheetReferenceStartsOn, spriteImageRequestCount } from "../../lib/sprite-references";
import { sentImageReferences } from "../../lib/image-references";
import { useCharacterGalleryImages, usePersonaGalleryImages } from "../../hooks/use-characters";
import {
  galleryPictureRole,
  pictureCaption,
  GlobalGalleryReferenceGrid,
  ImageReferenceChooser,
  ImageReferenceGrid,
  ImageReferenceRow,
  imageUrlToDataUrl,
  readFileAsDataUrl,
  type ImageReferenceSource,
  type PickedImageReference,
} from "./ImageReferencePicker";
import { useSpriteCapabilities, type SpriteInfo } from "../../hooks/use-characters";
import { useUIStore } from "../../stores/ui.store";
import { api } from "../../lib/api-client";
import { clampPercent, cropSpriteDataUrl, percentToPixels } from "./SpriteFrameEditor";
import { ImagePromptReviewModal, type ImagePromptOverride, type ImagePromptReviewItem } from "./ImagePromptReviewModal";
import {
  imageConnectionMakesTransparentPicture,
  isOpenAIGptImageModel,
  normalizeSpriteExpressionLabel,
  MAX_IMAGE_REFERENCE_PICTURES,
  supportsOpenAIImageCustomSize,
} from "@marinara-engine/shared";
import { useTranslation as useUiTranslation } from "react-i18next";
import { toast } from "sonner";
import { Spinner } from "./Spinner";
import { Checkbox } from "./Checkbox";
import { VisionDecisionHint } from "./VisionDecisionHint";
import { useDecisionReadsPictures } from "../../hooks/use-decision-model";
import { GenerationStylePicker, useGenerationStyle } from "../image-settings/GenerationStylePicker";
import { Slider } from "./Slider";
import { translate } from "../../localization/i18n";

// Types

interface SpriteGenerationModalProps {
  open: boolean;
  onClose: () => void;
  /** Entity ID — character or persona */
  entityId: string;
  /** Optional initial mode shown when opening */
  initialSpriteType?: "expressions" | "full-body";
  /** Existing portrait sprites that full-body generation can mirror */
  existingExpressionSprites?: Array<{ expression: string; label?: string; url: string }>;
  /** Pre-filled appearance description */
  defaultAppearance?: string;
  /** Pre-filled avatar (base64 data URL) for reference */
  defaultAvatarUrl?: string | null;
  /** The saved character sheet's picture, offered as a reference beside the avatar */
  characterSheetUrl?: string | null;
  /** The card's "Use Character Sheet as Reference": the sheet then starts chosen for portrait faces too. */
  characterSheetIsReference?: boolean;
  /** Callback after sprites are saved, with the label each was saved as and the face it was drawn as */
  onSpritesGenerated?: (saved: Array<{ label: string; drawnAs?: string }>) => void;
  /** Expressions offered instead of the full list, in order; grids larger than the list are hidden. The
   *  default 6 (2×3) grid needs at least six, and the first six start chosen. Any number of them can be chosen;
   *  they are drawn in this order, as many pictures as they need. */
  expressionChoices?: readonly string[];
  /** The offered expressions shown one row per group, the group's main expression first. */
  expressionGroups?: ReadonlyArray<readonly string[]>;
  /** Faces for a 2D avatar's talking head: every face is drawn with open eyes and a closed mouth, so its
   *  blink and talk pictures can close and open them. */
  talkingHeadFaces?: boolean;
  /** The offered expressions with no saved sprite yet: Missing faces chooses only these, so saved faces are not
   *  drawn again. */
  missingFaces?: readonly string[];
  /** The line under those buttons with the saved count and the missing faces' names, worded by the caller so the
   *  names are its translated face labels. */
  savedFacesStatus?: string;
  /** The expressions chosen when it opens, instead of the grid's first ones. */
  initialExpressions?: readonly string[];
  /** The character's or persona's name, for the reference chooser's own tab. */
  entityName?: string;
  /** Whose gallery the reference chooser offers beside the avatar, sheet and saved sprite. */
  referenceGallery?: { kind: "character" | "persona"; id: string | null };
}

/** The reference pictures the window offers by itself, by key. */
const AVATAR_REFERENCE = "avatar";
const SHEET_REFERENCE = "character-sheet";
const SAVED_SPRITE_REFERENCE = "saved-sprite";
/** Larger uploads are refused, as in Create with AI. */
const MAX_REFERENCE_UPLOAD_BYTES = 20 * 1024 * 1024;

interface SlicedCell {
  expression: string;
  /** The expression it was drawn as, before any rename. */
  drawnAs?: string;
  rawDataUrl: string;
  dataUrl: string;
  selected: boolean;
  sourceSheetDataUrl?: string | null;
  sourceCellIndex?: number;
  sourceGrid?: SpriteGrid;
  /** The decision model thought the face does not show this expression. */
  mismatch?: boolean;
  /** Asked for a see-through picture, the image model drew a solid background; left as drawn until cleaned. */
  opaque?: boolean;
}

interface SpriteCleanupResult {
  cells: Array<{ expression: string; base64: string }>;
}

interface SpriteGrid {
  cols: number;
  rows: number;
}

interface GenerateSheetResult {
  sheetBase64: string;
  cells: Array<{ expression: string; base64: string; mimeType?: string; mismatch?: boolean; opaque?: boolean }>;
  failedExpressions?: Array<{ expression: string; error: string }>;
}

interface GenerateSheetPreviewResult {
  items: ImagePromptReviewItem[];
}

interface GeneratedSheetPreview {
  id: string;
  label: string;
  dataUrl: string;
  grid: SpriteGrid;
}

/** The picture a batch run stopped at, with every picture of the run so Retry can go on from it. */
interface FailedSpriteBatch {
  batchIndex: number;
  batches: string[][];
  error: string;
}

type GenerationConnectionOption = {
  id: string;
  name: string;
  model?: string;
  provider?: string;
  defaultForAgents?: boolean | string;
  baseUrl?: string | null;
  imageGenerationSource?: string | null;
  imageService?: string | null;
  imageTransparency?: "supported" | "unsupported" | null;
  defaultParameters?: unknown;
  takesReferencePictures?: boolean;
  referencePicturesDrawnBy?: string | null;
};

interface SliceAdjustments {
  marginX: number;
  marginY: number;
  gapX: number;
  gapY: number;
  offsetX: number;
  offsetY: number;
  cropLeft: number;
  cropRight: number;
  cropTop: number;
  cropBottom: number;
  colCuts: number[];
  rowCuts: number[];
}

type NumericSliceAdjustmentKey = Exclude<keyof SliceAdjustments, "colCuts" | "rowCuts">;

interface SpriteFrameAdjustments {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

type SpriteFrameAdjustmentKey = keyof SpriteFrameAdjustments;

class SpritePromptReviewCancelledError extends Error {
  constructor() {
    super(translate("ui.ui.spritegenerationmodal.spriteGenerationCancelled"));
    this.name = "SpritePromptReviewCancelledError";
  }
}

function isSpritePromptReviewCancelled(error: unknown): error is SpritePromptReviewCancelledError {
  return error instanceof SpritePromptReviewCancelledError;
}

class SpriteGenerationAbortedError extends Error {
  constructor() {
    super(translate("ui.ui.spritegenerationmodal.spriteGenerationCancelled"));
    this.name = "SpriteGenerationAbortedError";
  }
}

function isSpriteGenerationAborted(error: unknown): error is SpriteGenerationAbortedError {
  return error instanceof SpriteGenerationAbortedError;
}

/** The client stopped waiting, but the server may still be making (and charging for) the picture, so it is not
 *  retried automatically. */
class SpriteGenerationRequestTimeoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SpriteGenerationRequestTimeoutError";
  }
}

// Constants

const EXPRESSION_PRESETS = {
  "1 (1×1)": {
    cols: 1,
    rows: 1,
    expressions: ["neutral"],
  },
  "6 (2×3)": {
    cols: 2,
    rows: 3,
    expressions: ["neutral", "happy", "sad", "angry", "surprised", "smirk"],
  },
  "9 (3×3)": {
    cols: 3,
    rows: 3,
    expressions: ["neutral", "happy", "sad", "angry", "surprised", "scared", "disgusted", "thinking", "laughing"],
  },
  "12 (3×4)": {
    cols: 3,
    rows: 4,
    expressions: [
      "neutral",
      "happy",
      "sad",
      "angry",
      "surprised",
      "scared",
      "disgusted",
      "thinking",
      "laughing",
      "crying",
      "determined",
      "confused",
    ],
  },
  "16 (4×4)": {
    cols: 4,
    rows: 4,
    expressions: [
      "neutral",
      "happy",
      "sad",
      "angry",
      "surprised",
      "scared",
      "disgusted",
      "thinking",
      "laughing",
      "crying",
      "blushing",
      "smirk",
      "embarrassed",
      "determined",
      "confused",
      "sleepy",
    ],
  },
} as const;

type PresetKey = keyof typeof EXPRESSION_PRESETS;

/** The expressions a grid starts with: the first offered ones when the modal offers its own list. */
function presetExpressions(key: PresetKey, choices?: readonly string[]): string[] {
  const { cols, rows, expressions } = EXPRESSION_PRESETS[key];
  return [...(choices ? choices.slice(0, cols * rows) : expressions)];
}

/** The expressions chosen when the modal opens: the ones asked for, else the default grid's. */
function openingExpressions(initial: readonly string[] | undefined, choices?: readonly string[]): string[] {
  return initial?.length ? [...initial] : presetExpressions(DEFAULT_SPRITE_PRESET, choices);
}

type SpriteType = "expressions" | "full-body";

const DEFAULT_SPRITE_PRESET: PresetKey = "6 (2×3)";
const MATCHED_FULL_BODY_EXPRESSION_LIMIT = 16;
// One expression per request keeps the client timeout scoped to one provider generation.
const MATCHED_FULL_BODY_BATCH_SIZE = 1;
const SPRITE_GENERATION_REQUEST_TIMEOUT_MS = 305_000;
const SPRITE_ANIMATED_GENERATION_REQUEST_TIMEOUT_MS = 1_830_000;
// Cells per cleanup request, so a run of many faces doesn't start a background remover for each at once.
const SPRITE_CLEANUP_CHUNK_SIZE = 6;

const FULL_BODY_POSE_PRESETS: Record<PresetKey, string[]> = {
  "1 (1×1)": ["idle"],
  "6 (2×3)": ["idle", "walk", "battle_stance", "casting", "defend", "victory"],
  "9 (3×3)": ["idle", "walk", "run", "battle_stance", "attack", "defend", "casting", "hurt", "victory"],
  "12 (3×4)": [
    "idle",
    "walk",
    "run",
    "battle_stance",
    "attack",
    "defend",
    "casting",
    "hurt",
    "jump",
    "thinking",
    "cheer",
    "victory",
  ],
  "16 (4×4)": [
    "idle",
    "walk",
    "run",
    "battle_stance",
    "attack",
    "defend",
    "casting",
    "hurt",
    "jump",
    "thinking",
    "cheer",
    "victory",
    "wave",
    "sit",
    "kneel",
    "point",
  ],
};

const ALL_EXPRESSIONS = [
  "neutral",
  "happy",
  "sad",
  "angry",
  "surprised",
  "scared",
  "disgusted",
  "thinking",
  "laughing",
  "crying",
  "blushing",
  "smirk",
  "embarrassed",
  "determined",
  "confused",
  "sleepy",
];

const ALL_FULL_BODY_POSES = [
  "idle",
  "walk",
  "run",
  "battle_stance",
  "attack",
  "defend",
  "casting",
  "hurt",
  "jump",
  "thinking",
  "cheer",
  "victory",
  "wave",
  "sit",
  "kneel",
  "point",
];

const DEFAULT_SLICE_ADJUSTMENTS: SliceAdjustments = {
  marginX: 0,
  marginY: 0,
  gapX: 0,
  gapY: 0,
  offsetX: 0,
  offsetY: 0,
  cropLeft: 0,
  cropRight: 0,
  cropTop: 0,
  cropBottom: 0,
  colCuts: [],
  rowCuts: [],
};

const DEFAULT_SPRITE_FRAME_ADJUSTMENTS: SpriteFrameAdjustments = {
  top: 0,
  bottom: 0,
  left: 0,
  right: 0,
};

const SLICE_GRID_CONTROLS: Array<{
  key: NumericSliceAdjustmentKey;
  label: string;
  min: number;
  max: number;
  step: number;
  /** Zero is in the middle (min = -max): the track fills from there. */
  centered?: boolean;
}> = [
  { key: "marginX", label: "ui.ui.spritegenerationmodal.sideMargin", min: 0, max: 18, step: 0.1 },
  { key: "marginY", label: "ui.ui.spritegenerationmodal.topBottomMargin", min: 0, max: 18, step: 0.1 },
  { key: "gapX", label: "ui.ui.spritegenerationmodal.columnGap", min: 0, max: 24, step: 0.1 },
  { key: "gapY", label: "ui.ui.spritegenerationmodal.rowGap", min: 0, max: 24, step: 0.1 },
  { key: "offsetX", label: "ui.ui.spritegenerationmodal.nudgeX", min: -12, max: 12, step: 0.1, centered: true },
  { key: "offsetY", label: "ui.ui.spritegenerationmodal.nudgeY", min: -12, max: 12, step: 0.1, centered: true },
];

const SLICE_EDGE_CONTROLS: Array<{
  key: NumericSliceAdjustmentKey;
  label: string;
  min: number;
  max: number;
  step: number;
}> = [
  { key: "cropTop", label: "ui.ui.spritegenerationmodal.cropTop", min: 0, max: 40, step: 0.5 },
  { key: "cropBottom", label: "ui.ui.spritegenerationmodal.cropBottom", min: 0, max: 40, step: 0.5 },
  { key: "cropLeft", label: "ui.ui.spritegenerationmodal.cropLeft", min: 0, max: 40, step: 0.5 },
  { key: "cropRight", label: "ui.ui.spritegenerationmodal.cropRight", min: 0, max: 40, step: 0.5 },
];

const SPRITE_FRAME_CONTROLS: Array<{
  key: SpriteFrameAdjustmentKey;
  label: string;
}> = [
  { key: "top", label: "settings.notifications.position.top" },
  { key: "bottom", label: "ui.ui.spriteframeeditor.bottom" },
  { key: "left", label: "settings.appearance.sidebarSideLeft" },
  { key: "right", label: "settings.appearance.sidebarSideRight" },
];

const SPRITE_FRAME_MAX_PAIR_CROP = 90;

function createDefaultSliceAdjustments(grid?: { cols: number; rows: number }): SliceAdjustments {
  return {
    ...DEFAULT_SLICE_ADJUSTMENTS,
    colCuts: Array.from({ length: Math.max(0, (grid?.cols ?? 1) - 1) }, () => 0),
    rowCuts: Array.from({ length: Math.max(0, (grid?.rows ?? 1) - 1) }, () => 0),
  };
}

function chunkItems<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

function getMatchedFullBodyBatchGrid(count: number): SpriteGrid {
  if (count <= 1) return { cols: 1, rows: 1 };
  if (count <= 2) return { cols: 2, rows: 1 };
  return { cols: 2, rows: 2 };
}

function imageDataUrl(base64: string, mimeType = "image/png"): string {
  return `data:${mimeType};base64,${base64}`;
}

function getGenerationErrorMessage(err: unknown): string {
  if (
    err &&
    typeof err === "object" &&
    "message" in err &&
    typeof (err as { message?: unknown }).message === "string"
  ) {
    return (err as { message: string }).message;
  }
  return translate("ui.game.gamesurfacecomponent.imageGenerationFailed");
}

function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === "AbortError") ||
    (!!err && typeof err === "object" && "name" in err && err.name === "AbortError")
  );
}

function isDefaultGenerationConnection(connection: GenerationConnectionOption): boolean {
  return connection.defaultForAgents === true || connection.defaultForAgents === "true";
}

async function postSpriteGenerationRequest<T>(
  endpoint: string,
  body: unknown,
  signal?: AbortSignal,
  timeoutMs = SPRITE_GENERATION_REQUEST_TIMEOUT_MS,
): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const abortFromParent = () => controller.abort(signal?.reason);
  if (signal?.aborted) {
    controller.abort(signal.reason);
  } else {
    signal?.addEventListener("abort", abortFromParent, { once: true });
  }
  const timeout = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await api.post<T>(endpoint, body, { signal: controller.signal });
  } catch (err) {
    if (isAbortError(err)) {
      if (!timedOut && signal?.aborted) {
        throw new SpriteGenerationAbortedError();
      }
      throw new SpriteGenerationRequestTimeoutError(
        timeoutMs > SPRITE_GENERATION_REQUEST_TIMEOUT_MS
          ? translate("ui.ui.spritegenerationmodal.animatedTimedOut")
          : translate("ui.ui.spritegenerationmodal.generationTimedOut"),
      );
    }
    throw err;
  } finally {
    signal?.removeEventListener("abort", abortFromParent);
    window.clearTimeout(timeout);
  }
}

function createGeneratedSpritesFromResult(
  result: GenerateSheetResult,
  grid: SpriteGrid,
  label: string,
): { sheet: GeneratedSheetPreview | null; cells: SlicedCell[] } {
  const sheet = result.sheetBase64
    ? {
        id: `${label}-${result.sheetBase64.slice(0, 16)}`,
        label,
        dataUrl: imageDataUrl(result.sheetBase64),
        grid,
      }
    : null;
  const sourceSheetDataUrl = sheet?.dataUrl ?? null;

  return {
    sheet,
    cells: result.cells.map((cell, index) => ({
      expression: cell.expression,
      drawnAs: cell.expression,
      rawDataUrl: imageDataUrl(cell.base64, cell.mimeType),
      dataUrl: imageDataUrl(cell.base64, cell.mimeType),
      selected: true,
      sourceSheetDataUrl,
      sourceCellIndex: sourceSheetDataUrl ? index : undefined,
      sourceGrid: sourceSheetDataUrl ? grid : undefined,
      ...(cell.mismatch ? { mismatch: true } : {}),
      ...(cell.opaque ? { opaque: true } : {}),
    })),
  };
}

function clampBoundaries(boundaries: number[], minSpan: number): number[] {
  const next = [...boundaries];
  for (let i = 1; i < next.length; i++) {
    const current = next[i];
    const previous = next[i - 1];
    if (current !== undefined && previous !== undefined) {
      next[i] = Math.max(current, previous + minSpan);
    }
  }
  for (let i = next.length - 2; i >= 0; i--) {
    const current = next[i];
    const following = next[i + 1];
    if (current !== undefined && following !== undefined) {
      next[i] = Math.min(current, following - minSpan);
    }
  }
  return next;
}

function buildSliceBoundaries(
  size: number,
  count: number,
  marginPercent: number,
  offsetPercent: number,
  cutOffsets: number[],
): number[] {
  const margin = percentToPixels(size, marginPercent);
  const offset = percentToPixels(size, offsetPercent);
  const start = margin + offset;
  const end = size - margin + offset;
  const span = end - start;
  const boundaries = Array.from({ length: count + 1 }, (_, index) => {
    if (index === 0) return start;
    if (index === count) return end;
    return start + (span * index) / count + percentToPixels(size, cutOffsets[index - 1] ?? 0);
  });

  return clampBoundaries(boundaries, Math.max(8, Math.floor(size * 0.03)));
}

function normalizeSpriteLabel(raw: string): string {
  return normalizeSpriteExpressionLabel(raw);
}

function getMatchedFullBodyGrid(count: number): { cols: number; rows: number } {
  if (count <= 1) return { cols: 1, rows: 1 };
  if (count <= 2) return { cols: 2, rows: 1 };
  if (count <= 3) return { cols: 3, rows: 1 };
  if (count <= 4) return { cols: 2, rows: 2 };
  if (count <= 6) return { cols: 3, rows: 2 };
  if (count <= 9) return { cols: 3, rows: 3 };
  if (count <= 12) return { cols: 4, rows: 3 };
  return { cols: 4, rows: 4 };
}

// Component

export function SpriteGenerationModal({
  open,
  onClose,
  entityId,
  initialSpriteType = "expressions",
  existingExpressionSprites = [],
  defaultAppearance,
  defaultAvatarUrl,
  characterSheetUrl,
  characterSheetIsReference = false,
  onSpritesGenerated,
  expressionChoices,
  expressionGroups,
  talkingHeadFaces = false,
  missingFaces,
  savedFacesStatus,
  initialExpressions,
  entityName = "",
  referenceGallery,
}: SpriteGenerationModalProps) {
  // Unique per generator: several can be open at once, kept by SpriteGeneratorHost.
  const titleId = useId();
  const { t: localizeUi } = useUiTranslation();
  // Step: 0 = configure, 1 = generating, 2 = preview & label
  const [step, setStep] = useState<0 | 1 | 2>(0);

  // Sprite type: expressions (portrait) or full-body
  const [spriteType, setSpriteType] = useState<SpriteType>(initialSpriteType);
  const [animatedPortraits, setAnimatedPortraits] = useState(false);

  // Config state
  const [appearance, setAppearance] = useState(defaultAppearance ?? "");
  // The References row, as in Create with AI: numbered pictures in send order, each with its job.
  const [references, setReferences] = useState<PickedImageReference[]>([]);
  /** Until the row is changed by hand, it follows the starting pictures (sprite type, a sheet that loads later). */
  const referencesTouchedRef = useRef(false);
  const uploadCountRef = useRef(0);
  const [chooserOpen, setChooserOpen] = useState(false);
  const [chooserTab, setChooserTab] = useState("own");
  const [chooserSelection, setChooserSelection] = useState<ImageReferenceSource[]>([]);
  /** The sheet read into a data URL, since the server reads only avatar and sprite links itself. */
  const [characterSheetData, setCharacterSheetData] = useState<{ url: string; dataUrl: string } | null>(null);
  const [preset, setPreset] = useState<PresetKey>(DEFAULT_SPRITE_PRESET);
  const [selectedExpressions, setSelectedExpressions] = useState<string[]>(() =>
    openingExpressions(initialExpressions, expressionChoices),
  );
  const [matchExistingExpressions, setMatchExistingExpressions] = useState(false);
  const [nativeTransparentPng, setNativeTransparentPng] = useState(true);
  // Off unless asked: each face costs the decision model a moment.
  const [checkExpressions, setCheckExpressions] = useState(false);
  const decisionReadsPictures = useDecisionReadsPictures();
  const [noBackground, setNoBackground] = useState(true);
  const [cleanupStrength, setCleanupStrength] = useState(35);
  const [connectionId, setConnectionId] = useState<string | null>(null);
  const [videoConnectionId, setVideoConnectionId] = useState<string | null>(null);

  // Generation state
  const [generatedSheet, setGeneratedSheet] = useState<string | null>(null);
  const [generatedSheets, setGeneratedSheets] = useState<GeneratedSheetPreview[]>([]);
  const [cells, setCells] = useState<SlicedCell[]>([]);
  const [neutralFullBodyCandidate, setNeutralFullBodyCandidate] = useState<SlicedCell | null>(null);
  const [failedBatch, setFailedBatch] = useState<FailedSpriteBatch | null>(null);
  const [generationProgress, setGenerationProgress] = useState<string | null>(null);
  const [cleanupApplying, setCleanupApplying] = useState(false);
  const [cleanupApplied, setCleanupApplied] = useState(false);
  const [sliceAdjustments, setSliceAdjustments] = useState<SliceAdjustments>(DEFAULT_SLICE_ADJUSTMENTS);
  const [sliceApplying, setSliceApplying] = useState(false);
  const [activeFrameIndex, setActiveFrameIndex] = useState<number | null>(null);
  const [frameAdjustments, setFrameAdjustments] = useState<SpriteFrameAdjustments>(DEFAULT_SPRITE_FRAME_ADJUSTMENTS);
  const [framePreviewUrl, setFramePreviewUrl] = useState<string | null>(null);
  const [frameApplying, setFrameApplying] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [promptReviewItems, setPromptReviewItems] = useState<ImagePromptReviewItem[]>([]);
  const [promptReviewSubmitting, setPromptReviewSubmitting] = useState(false);
  /** The failed picture's prompt is loading or open for an edit before its retry. */
  const [failedBatchReview, setFailedBatchReview] = useState<"loading" | "open" | null>(null);

  const promptReviewResolveRef = useRef<((overrides: ImagePromptOverride[] | null) => void) | null>(null);
  /** The prompts reviewed for a run of faces, and a failed picture's edited ones, which a Retry sends again. */
  const facePromptOverridesRef = useRef<ImagePromptOverride[] | undefined>(undefined);
  const generationControllerRef = useRef<AbortController | null>(null);
  const generationRunIdRef = useRef(0);
  const framePreviewRequestRef = useRef(0);
  const wasOpenRef = useRef(false);
  const previousEntityIdRef = useRef(entityId);
  const reviewImagePromptsBeforeSend = useUIStore((s) => s.reviewImagePromptsBeforeSend);

  const { data: connectionsList } = useConnections();
  const { data: spriteCapabilities } = useSpriteCapabilities();
  const imageConnections = useMemo(() => {
    if (!connectionsList) return [];
    return (connectionsList as GenerationConnectionOption[])
      .filter((c) => c.provider === "image_generation")
      .sort((a, b) => Number(isDefaultGenerationConnection(b)) - Number(isDefaultGenerationConnection(a)));
  }, [connectionsList]);
  const videoConnections = useMemo(() => {
    if (!connectionsList) return [];
    return (connectionsList as GenerationConnectionOption[])
      .filter((c) => c.provider === "video_generation")
      .sort((a, b) => Number(isDefaultGenerationConnection(b)) - Number(isDefaultGenerationConnection(a)));
  }, [connectionsList]);
  const spriteGenerationUnavailable = spriteCapabilities?.spriteGenerationAvailable === false;
  const spriteGenerationReason = spriteCapabilities?.reason ?? localizeUi("ui.cards.sprites.generationUnavailable");
  const existingPortraitSprites = useMemo(() => {
    const seen = new Set<string>();
    return existingExpressionSprites.flatMap((sprite) => {
      const expression = normalizeSpriteLabel(sprite.label ?? sprite.expression);
      if (!expression || !sprite.url || seen.has(expression)) return [];
      seen.add(expression);
      return [{ expression, url: sprite.url }];
    });
  }, [existingExpressionSprites]);
  const existingPortraitExpressions = useMemo(
    () => existingPortraitSprites.map((sprite) => sprite.expression),
    [existingPortraitSprites],
  );
  const matchedFullBodyExpressions = useMemo(
    () =>
      ["neutral", ...existingPortraitExpressions.filter((expression) => expression !== "neutral")].slice(
        0,
        MATCHED_FULL_BODY_EXPRESSION_LIMIT,
      ),
    [existingPortraitExpressions],
  );
  const matchedPortraitExpressionCount = useMemo(
    () => matchedFullBodyExpressions.filter((expression) => existingPortraitExpressions.includes(expression)).length,
    [existingPortraitExpressions, matchedFullBodyExpressions],
  );
  const matchedFullBodyGrid = useMemo(
    () => getMatchedFullBodyGrid(matchedFullBodyExpressions.length),
    [matchedFullBodyExpressions.length],
  );
  const matchedFullBodyBatches = useMemo(
    () =>
      chunkItems(
        matchedFullBodyExpressions.filter((expression) => expression !== "neutral"),
        MATCHED_FULL_BODY_BATCH_SIZE,
      ),
    [matchedFullBodyExpressions],
  );
  const matchedFullBodySliceGrid = useMemo(
    () => getMatchedFullBodyBatchGrid(Math.min(matchedFullBodyExpressions.length, MATCHED_FULL_BODY_BATCH_SIZE)),
    [matchedFullBodyExpressions.length],
  );
  const fullBodyExpressionMode =
    spriteType === "full-body" && matchExistingExpressions && matchedFullBodyExpressions.length > 0;
  const animatedExpressionMode = spriteType === "expressions" && animatedPortraits;
  /** Offered faces are drawn in as many pictures as the chosen ones need, each in the chosen grid. */
  const faceBatchMode = !!expressionChoices && spriteType === "expressions" && !animatedExpressionMode;
  const generationUnavailable = !animatedExpressionMode && spriteGenerationUnavailable;
  const generationUnavailableReason = animatedExpressionMode ? "" : spriteGenerationReason;
  /** Expression grids the offered expressions can fill. */
  const expressionPresetKeys = useMemo(
    () =>
      (Object.keys(EXPRESSION_PRESETS) as PresetKey[]).filter(
        (key) =>
          !expressionChoices || EXPRESSION_PRESETS[key].cols * EXPRESSION_PRESETS[key].rows <= expressionChoices.length,
      ),
    [expressionChoices],
  );
  const generationGrid = fullBodyExpressionMode ? matchedFullBodyGrid : EXPRESSION_PRESETS[preset];
  const sliceAdjustmentGrid = fullBodyExpressionMode ? matchedFullBodySliceGrid : generationGrid;
  const generationCapacity = generationGrid.cols * generationGrid.rows;
  const selectedTargetCount = fullBodyExpressionMode ? matchedFullBodyExpressions.length : generationCapacity;
  const singleImageMode = generationCapacity === 1;
  const cappedSelectedExpressions = useMemo(
    () =>
      fullBodyExpressionMode
        ? matchedFullBodyExpressions
        : faceBatchMode
          ? (expressionChoices ?? []).filter((choice) => selectedExpressions.includes(choice))
          : selectedExpressions.slice(0, generationCapacity),
    [
      expressionChoices,
      faceBatchMode,
      fullBodyExpressionMode,
      generationCapacity,
      matchedFullBodyExpressions,
      selectedExpressions,
    ],
  );
  const assignmentListId = useId();
  const assignmentOptions = useMemo(() => {
    const fallbackOptions =
      spriteType === "full-body" && !fullBodyExpressionMode
        ? ALL_FULL_BODY_POSES
        : spriteType === "expressions" && expressionChoices
          ? expressionChoices
          : ALL_EXPRESSIONS;
    const seen = new Set<string>();

    return [...cappedSelectedExpressions, ...fallbackOptions].map(normalizeSpriteLabel).filter((label) => {
      if (!label || seen.has(label)) return false;
      seen.add(label);
      return true;
    });
  }, [cappedSelectedExpressions, expressionChoices, fullBodyExpressionMode, spriteType]);
  const previewColumnCount = animatedExpressionMode
    ? Math.min(3, Math.max(1, Math.ceil(Math.sqrt(Math.max(1, cells.length || cappedSelectedExpressions.length)))))
    : faceBatchMode
      ? Math.min(4, Math.max(generationGrid.cols, Math.ceil(Math.sqrt(cells.length))))
      : generationGrid.cols;
  const canAdjustSlices = !animatedExpressionMode && cells.some((cell) => !!cell.sourceSheetDataUrl);
  // Pictures still showing the solid background a see-through Model sent back (not cleaned yet).
  const opaqueCellCount = cells.filter((cell) => cell.opaque && cell.dataUrl === cell.rawDataUrl).length;
  const activeFrameCell = activeFrameIndex === null ? null : (cells[activeFrameIndex] ?? null);
  // The saved face the character rests on (neutral when there is one), drawn from as a reference.
  const savedSpriteReferenceUrl = useMemo(
    () =>
      (
        existingPortraitSprites.find((sprite) => sprite.expression === "neutral") ??
        existingPortraitSprites.find((sprite) => ["idle", "default", "calm", "normal"].includes(sprite.expression)) ??
        existingPortraitSprites[0]
      )?.url ?? null,
    [existingPortraitSprites],
  );
  const characterSheetReferenceOn =
    !!characterSheetUrl && references.some((reference) => reference.key === SHEET_REFERENCE);
  const characterSheetDataUrl =
    characterSheetData && characterSheetData.url === characterSheetUrl ? characterSheetData.dataUrl : null;
  const characterSheetLoading = characterSheetReferenceOn && !characterSheetDataUrl;
  // Read the character sheet once it is chosen, so the image model receives the picture itself.
  useEffect(() => {
    if (!characterSheetReferenceOn || !characterSheetUrl || characterSheetDataUrl) return;
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch(characterSheetUrl, { credentials: "same-origin" });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const blob = await response.blob();
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = () => reject(reader.error ?? new Error("read failed"));
          reader.readAsDataURL(blob);
        });
        if (!cancelled) setCharacterSheetData({ url: characterSheetUrl, dataUrl });
      } catch {
        if (cancelled) return;
        setReferences((current) => current.filter((reference) => reference.key !== SHEET_REFERENCE));
        toast.error(localizeUi("ui.ui.spritegenerationmodal.characterSheetReferenceFailed"));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [characterSheetDataUrl, characterSheetReferenceOn, characterSheetUrl, localizeUi]);

  const defaultImageConnectionId = imageConnections.find(isDefaultGenerationConnection)?.id ?? null;
  const defaultVideoConnectionId = videoConnections.find(isDefaultGenerationConnection)?.id ?? null;
  const effectiveConnectionId = animatedExpressionMode
    ? (videoConnectionId ?? defaultVideoConnectionId ?? videoConnections[0]?.id ?? null)
    : (connectionId ?? defaultImageConnectionId ?? imageConnections[0]?.id ?? null);
  const activeGenerationConnections = animatedExpressionMode ? videoConnections : imageConnections;
  const selectedImageConnection = useMemo(
    () =>
      animatedExpressionMode
        ? null
        : (imageConnections.find((connection) => connection.id === effectiveConnectionId) ?? null),
    [animatedExpressionMode, effectiveConnectionId, imageConnections],
  );
  // The server hands a request with reference pictures to the connection the chosen one names for them.
  const referenceImageConnection =
    references.length > 0 && selectedImageConnection?.referencePicturesDrawnBy
      ? imageConnections.find((connection) => connection.id === selectedImageConnection.referencePicturesDrawnBy)
      : undefined;
  const drawingImageConnection = referenceImageConnection ?? selectedImageConnection;
  const drawingImageModel = drawingImageConnection?.model?.trim().toLowerCase() ?? "";
  const generationStyle = useGenerationStyle(open, drawingImageConnection?.defaultParameters);
  // The same limit Create with AI uses: what the chosen connection takes (all of them while it is unknown).
  const referenceLimit = useImageReferencePictureLimit(open && !animatedExpressionMode ? effectiveConnectionId : null);
  // Video models take up to 4 (and use the first); pictures past the limit stay in the row, marked "Not sent".
  const referenceRowLimit = animatedExpressionMode ? 4 : referenceLimit;
  // The connection the limit is for: the one the chosen connection names for reference pictures, else itself.
  const referenceModelName = (
    (animatedExpressionMode
      ? undefined
      : imageConnections.find((connection) => connection.id === selectedImageConnection?.referencePicturesDrawnBy)) ??
    activeGenerationConnections.find((connection) => connection.id === effectiveConnectionId)
  )?.name;
  /** The pictures sent, in order, with their jobs: the sheet goes as the picture read above. */
  const sentReferences = useMemo(
    () =>
      sentImageReferences(references, referenceRowLimit)
        .map((reference) => ({
          url: reference.key === SHEET_REFERENCE ? characterSheetDataUrl : reference.url,
          role: reference.role,
        }))
        .filter((reference): reference is { url: string; role: PickedImageReference["role"] } => !!reference.url),
    [characterSheetDataUrl, referenceRowLimit, references],
  );
  /** The sheet shows the looks, so with it among the sent pictures the appearance may stay empty (#11975). */
  const sheetSent =
    characterSheetReferenceOn &&
    !!characterSheetDataUrl &&
    sentReferences.some((reference) => reference.url === characterSheetDataUrl);
  const effectiveReferenceImages = useMemo(() => sentReferences.map((reference) => reference.url), [sentReferences]);
  const effectiveReferenceRoles = useMemo(() => sentReferences.map((reference) => reference.role), [sentReferences]);

  /** The avatar and the character sheet start as the likeness, a saved sprite as the style to match. */
  const startingReferences = useCallback(
    (forType: SpriteType): PickedImageReference[] => {
      const starting: PickedImageReference[] = [];
      if (defaultAvatarUrl) {
        starting.push({
          key: AVATAR_REFERENCE,
          url: defaultAvatarUrl,
          label: localizeUi("ui.ui.imagereferencepicker.avatar"),
          role: "likeness",
        });
      }
      if (
        characterSheetUrl &&
        characterSheetReferenceStartsOn(forType, characterSheetUrl, defaultAvatarUrl, characterSheetIsReference)
      ) {
        starting.push({
          key: SHEET_REFERENCE,
          url: characterSheetUrl,
          label: localizeUi("ui.ui.imagereferencepicker.fullBody"),
          role: "likeness",
        });
      }
      // A saved sprite keeps new art looking like the art the character already has.
      if (savedSpriteReferenceUrl) {
        starting.push({
          key: SAVED_SPRITE_REFERENCE,
          url: savedSpriteReferenceUrl,
          label: localizeUi("ui.spriteGeneration.savedSpriteReference.short"),
          role: "style",
        });
      }
      return starting;
    },
    [characterSheetIsReference, characterSheetUrl, defaultAvatarUrl, localizeUi, savedSpriteReferenceUrl],
  );
  const changeReferences = useCallback((next: PickedImageReference[]) => {
    referencesTouchedRef.current = true;
    setReferences(next);
  }, []);
  const addReferences = useCallback(
    (items: PickedImageReference[]) => {
      if (items.length === 0) return;
      setReferences((current) => {
        const fresh = items.filter((item) => !current.some((reference) => reference.key === item.key));
        const room = Math.max(0, MAX_IMAGE_REFERENCE_PICTURES - current.length);
        if (fresh.length > room) toast.warning(localizeUi("ui.ui.imagereferencepicker.tooMany", { count: room }));
        return [...current, ...fresh.slice(0, room)];
      });
      referencesTouchedRef.current = true;
    },
    [localizeUi],
  );
  const addReferenceFiles = useCallback(
    async (files: File[]) => {
      const picked: PickedImageReference[] = [];
      for (const file of files) {
        if (!file.type.startsWith("image/")) {
          toast.error(localizeUi("ui.ui.imagereferencepicker.notAnImage", { name: file.name }));
          continue;
        }
        if (file.size > MAX_REFERENCE_UPLOAD_BYTES) {
          toast.error(localizeUi("ui.ui.imagereferencepicker.tooLarge", { name: file.name }));
          continue;
        }
        try {
          uploadCountRef.current += 1;
          picked.push({
            key: `upload:${uploadCountRef.current}`,
            url: await readFileAsDataUrl(file),
            label: file.name,
            role: "other",
          });
        } catch {
          toast.error(localizeUi("ui.ui.imagereferencepicker.readFailed", { name: file.name }));
        }
      }
      addReferences(picked);
    },
    [addReferences, localizeUi],
  );
  // The chooser: this character's own pictures and gallery, the Engine's gallery, and the device.
  const characterGallery = useCharacterGalleryImages(
    chooserOpen && referenceGallery?.kind === "character" ? referenceGallery.id : null,
  );
  const personaGallery = usePersonaGalleryImages(
    chooserOpen && referenceGallery?.kind === "persona" ? referenceGallery.id : null,
  );
  const ownGallery = referenceGallery?.kind === "persona" ? personaGallery : characterGallery;
  const ownReferenceSources = useMemo<ImageReferenceSource[]>(() => {
    const sources: ImageReferenceSource[] = startingReferences("full-body");
    if (characterSheetUrl && !sources.some((source) => source.key === SHEET_REFERENCE)) {
      sources.splice(defaultAvatarUrl ? 1 : 0, 0, {
        key: SHEET_REFERENCE,
        url: characterSheetUrl,
        label: localizeUi("ui.ui.imagereferencepicker.fullBody"),
        role: "likeness",
      });
    }
    for (const image of ownGallery.data ?? []) {
      sources.push({
        key: `gallery:${image.id}`,
        url: image.url,
        label:
          image.customName ||
          pictureCaption(image.description || image.prompt) ||
          localizeUi("ui.ui.imagereferencepicker.galleryPicture"),
        role: galleryPictureRole(image.customKind),
      });
    }
    return sources;
  }, [characterSheetUrl, defaultAvatarUrl, localizeUi, ownGallery.data, startingReferences]);
  const addedReferenceKeys = useMemo(() => new Set(references.map((reference) => reference.key)), [references]);
  const chooserRoom = Math.max(0, MAX_IMAGE_REFERENCE_PICTURES - references.length);
  const toggleChooserSource = useCallback(
    (source: ImageReferenceSource) =>
      setChooserSelection((current) =>
        current.some((item) => item.key === source.key)
          ? current.filter((item) => item.key !== source.key)
          : current.length >= chooserRoom
            ? current
            : [...current, source],
      ),
    [chooserRoom],
  );
  const openChooser = () => {
    setChooserSelection([]);
    setChooserTab("own");
    setChooserOpen(true);
  };
  const closeChooser = () => {
    setChooserOpen(false);
    setChooserSelection([]);
  };
  const [chooserAdding, setChooserAdding] = useState(false);
  /** Gallery pictures are read into the request's own pictures (the server reads only avatar and sprite links). */
  const confirmChooser = async () => {
    setChooserAdding(true);
    try {
      const picked = await Promise.all(
        chooserSelection.map(async (source) =>
          source.key.startsWith("gallery:") || source.key.startsWith("global:")
            ? {
                ...source,
                url: await imageUrlToDataUrl(
                  source.url,
                  localizeUi("ui.ui.avatargenerationmodal.referenceImageReadFailed"),
                ).catch(() => null),
              }
            : source,
        ),
      );
      const readable = picked.filter((source): source is PickedImageReference => !!source.url);
      if (readable.length < picked.length)
        toast.error(localizeUi("ui.ui.avatargenerationmodal.referenceImageReadFailed"));
      addReferences(readable);
      closeChooser();
    } finally {
      setChooserAdding(false);
    }
  };

  // Whether the Model that draws makes see-through pictures (its Transparent backgrounds setting, or a known model).
  const drawsTransparency = drawingImageConnection
    ? imageConnectionMakesTransparentPicture({
        source: drawingImageConnection.imageGenerationSource || drawingImageConnection.model || "",
        baseUrl: drawingImageConnection.baseUrl || "https://image.pollinations.ai",
        serviceHint:
          drawingImageConnection.imageService ||
          drawingImageConnection.imageGenerationSource ||
          drawingImageConnection.model ||
          "",
        model: drawingImageConnection.model || "",
        imageTransparency: drawingImageConnection.imageTransparency,
      })
    : false;
  // Older GPT Image models and NovelAI (a tag model can't be held to a grid) draw every face as its own image, so
  // each request asks for one face: it stays within the request timeout and past the server's eight-face limit.
  const oneFacePerRequest =
    (isOpenAIGptImageModel(drawingImageModel) && !supportsOpenAIImageCustomSize(drawingImageModel)) ||
    (!!drawingImageConnection && rowUsesMediaSource(drawingImageConnection, "novelai"));
  const faceBatches = useMemo(
    () => (faceBatchMode ? chunkItems(cappedSelectedExpressions, oneFacePerRequest ? 1 : generationCapacity) : []),
    [cappedSelectedExpressions, faceBatchMode, generationCapacity, oneFacePerRequest],
  );
  /** How many requests one run sends to the image service, said before it starts (each can cost credits). */
  const imageRequestCount = spriteImageRequestCount({
    portraitStill: spriteType === "expressions" && !animatedExpressionMode,
    faceBatchCount: faceBatchMode ? faceBatches.length : null,
    facesDrawnEach: oneFacePerRequest,
    faceCount: cappedSelectedExpressions.length,
  });
  const mainFaces = useMemo(() => expressionGroups?.map((group) => group[0] ?? "").filter(Boolean), [expressionGroups]);

  const openPromptReview = useCallback((items: ImagePromptReviewItem[]) => {
    return new Promise<ImagePromptOverride[] | null>((resolve) => {
      promptReviewResolveRef.current = resolve;
      setPromptReviewSubmitting(false);
      setPromptReviewItems(items);
    });
  }, []);

  const closePromptReview = useCallback((overrides: ImagePromptOverride[] | null) => {
    const resolve = promptReviewResolveRef.current;
    promptReviewResolveRef.current = null;
    setPromptReviewSubmitting(false);
    setPromptReviewItems([]);
    resolve?.(overrides);
  }, []);

  const abortActiveGeneration = useCallback(() => {
    generationRunIdRef.current += 1;
    generationControllerRef.current?.abort();
    generationControllerRef.current = null;
    closePromptReview(null);
    setFailedBatchReview(null);
  }, [closePromptReview]);

  useEffect(() => {
    return () => {
      generationRunIdRef.current += 1;
      generationControllerRef.current?.abort();
      generationControllerRef.current = null;
      const resolve = promptReviewResolveRef.current;
      promptReviewResolveRef.current = null;
      resolve?.(null);
    };
  }, []);

  useEffect(() => {
    if (!open) {
      if (wasOpenRef.current) {
        abortActiveGeneration();
        setStep(0);
        setGeneratedSheet(null);
        setGeneratedSheets([]);
        setCells([]);
        setNeutralFullBodyCandidate(null);
        setFailedBatch(null);
        setGenerationProgress(null);
        setCleanupApplying(false);
        setCleanupApplied(false);
        setSliceAdjustments(DEFAULT_SLICE_ADJUSTMENTS);
        setSliceApplying(false);
        setActiveFrameIndex(null);
        setFrameAdjustments(DEFAULT_SPRITE_FRAME_ADJUSTMENTS);
        setFramePreviewUrl(null);
        setFrameApplying(false);
        setSaving(false);
        setError(null);
        setPromptReviewSubmitting(false);
        setAnimatedPortraits(false);
      }
      wasOpenRef.current = false;
      return;
    }

    if (wasOpenRef.current) return;
    wasOpenRef.current = true;
    previousEntityIdRef.current = entityId;
    setSpriteType(initialSpriteType);
    setAnimatedPortraits(false);
    setPreset(DEFAULT_SPRITE_PRESET);
    setSelectedExpressions(
      initialSpriteType === "full-body"
        ? [...FULL_BODY_POSE_PRESETS[DEFAULT_SPRITE_PRESET]]
        : openingExpressions(initialExpressions, expressionChoices),
    );
    setMatchExistingExpressions(false);
    setAnimatedPortraits(false);
    setNativeTransparentPng(true);
    setNoBackground(true);
    setAppearance(defaultAppearance ?? "");
    referencesTouchedRef.current = false;
    setReferences(startingReferences(initialSpriteType));
    setChooserOpen(false);
    setChooserSelection([]);
    setStep(0);
    setGeneratedSheet(null);
    setGeneratedSheets([]);
    setCells([]);
    setNeutralFullBodyCandidate(null);
    setFailedBatch(null);
    setGenerationProgress(null);
    setCleanupApplying(false);
    setCleanupApplied(false);
    setSliceAdjustments(DEFAULT_SLICE_ADJUSTMENTS);
    setSliceApplying(false);
    setActiveFrameIndex(null);
    setFrameAdjustments(DEFAULT_SPRITE_FRAME_ADJUSTMENTS);
    setFramePreviewUrl(null);
    setFrameApplying(false);
    setSaving(false);
    setError(null);
  }, [
    abortActiveGeneration,
    characterSheetUrl,
    defaultAppearance,
    defaultAvatarUrl,
    entityId,
    expressionChoices,
    initialExpressions,
    initialSpriteType,
    open,
  ]);

  // Reset reference image & appearance only when the target character/persona changes.
  useEffect(() => {
    if (previousEntityIdRef.current === entityId) return;
    previousEntityIdRef.current = entityId;
    abortActiveGeneration();
    setAppearance(defaultAppearance ?? "");
    referencesTouchedRef.current = false;
    setReferences(startingReferences(spriteType));
    setChooserOpen(false);
    setChooserSelection([]);
    setStep(0);
    setGeneratedSheet(null);
    setGeneratedSheets([]);
    setCells([]);
    setNeutralFullBodyCandidate(null);
    setFailedBatch(null);
    setGenerationProgress(null);
    setSliceAdjustments(DEFAULT_SLICE_ADJUSTMENTS);
    setActiveFrameIndex(null);
    setFrameAdjustments(DEFAULT_SPRITE_FRAME_ADJUSTMENTS);
    setFramePreviewUrl(null);
    setMatchExistingExpressions(false);
    setNativeTransparentPng(true);
    setNoBackground(true);
    setError(null);
    // Only the target changing resets this; the sprite type it starts from is read, not watched.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abortActiveGeneration, characterSheetUrl, defaultAppearance, defaultAvatarUrl, entityId]);

  // Until the row is changed by hand it follows the starting pictures: a sheet that loads after the window opened
  // (or one newly saved) starts chosen for full-body sprites, switching between portrait and full-body sprites picks
  // that type's pictures, and a saved sprite that loads late joins as the style.
  useEffect(() => {
    if (referencesTouchedRef.current) return;
    setReferences(startingReferences(spriteType));
  }, [spriteType, startingReferences]);

  useEffect(() => {
    if (activeFrameIndex !== null && activeFrameIndex >= cells.length) {
      setActiveFrameIndex(null);
      setFrameAdjustments(DEFAULT_SPRITE_FRAME_ADJUSTMENTS);
      setFramePreviewUrl(null);
    }
  }, [activeFrameIndex, cells.length]);

  useEffect(() => {
    if (!activeFrameCell) {
      setFramePreviewUrl(null);
      return;
    }

    const requestId = framePreviewRequestRef.current + 1;
    framePreviewRequestRef.current = requestId;
    let cancelled = false;
    let rafId: number | null = null;
    const timeoutId = window.setTimeout(() => {
      rafId = window.requestAnimationFrame(() => {
        cropSpriteDataUrl(activeFrameCell.dataUrl, frameAdjustments)
          .then((preview) => {
            if (!cancelled && framePreviewRequestRef.current === requestId) setFramePreviewUrl(preview);
          })
          .catch(() => {
            if (!cancelled && framePreviewRequestRef.current === requestId) setFramePreviewUrl(activeFrameCell.dataUrl);
          });
      });
    }, 90);

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [activeFrameCell, frameAdjustments]);

  // Handlers

  const handleReferenceUpload = useCallback(
    (picked: FileList) => {
      const files = Array.from(picked);
      if (files.length === 0) return;
      void addReferenceFiles(files);
      closeChooser();
    },
    // closeChooser only sets state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [addReferenceFiles],
  );

  const handlePresetChange = useCallback(
    (key: PresetKey) => {
      setPreset(key);
      // Chosen faces stay chosen: the grid only sets how many go in each picture.
      if (faceBatchMode) return;
      setSelectedExpressions(
        spriteType === "full-body" ? [...FULL_BODY_POSE_PRESETS[key]] : presetExpressions(key, expressionChoices),
      );
    },
    [expressionChoices, faceBatchMode, spriteType],
  );

  const toggleExpression = useCallback(
    (expr: string) => {
      setSelectedExpressions((prev) => {
        if (prev.includes(expr)) {
          return prev.filter((entry) => entry !== expr);
        }
        if (faceBatchMode) {
          return [...prev, expr];
        }
        if (singleImageMode) {
          return [expr];
        }
        if (prev.length >= selectedTargetCount) {
          return [...prev.slice(1), expr];
        }
        return [...prev, expr];
      });
    },
    [faceBatchMode, selectedTargetCount, singleImageMode],
  );

  const sheetRequestBody = useCallback(
    (expressions: string[], grid: SpriteGrid, matchedFullBodyMode: boolean, neutralFullBodyReference?: string) => ({
      connectionId: effectiveConnectionId,
      appearance,
      ...(sheetSent ? { characterSheetReference: true } : {}),
      referenceImages: effectiveReferenceImages.length > 0 ? effectiveReferenceImages : undefined,
      referenceRoles: effectiveReferenceImages.length > 0 ? effectiveReferenceRoles : undefined,
      expressions,
      cols: grid.cols,
      rows: grid.rows,
      spriteType,
      fullBodyExpressionMode: matchedFullBodyMode,
      nativeTransparentPng,
      noBackground,
      cleanupStrength,
      neutralFullBodyReference,
      expressionReferences: matchedFullBodyMode
        ? existingPortraitSprites
            .filter((sprite) => expressions.includes(sprite.expression))
            .map((sprite) => ({ expression: sprite.expression, image: sprite.url }))
        : undefined,
      ...(talkingHeadFaces ? { talkingHeadFaces: true } : {}),
      ...(checkExpressions && decisionReadsPictures && spriteType === "expressions" ? { checkExpressions: true } : {}),
      styleProfileId: generationStyle.style.sentId,
    }),
    [
      generationStyle.style.sentId,
      appearance,
      sheetSent,
      effectiveConnectionId,
      effectiveReferenceImages,
      effectiveReferenceRoles,
      nativeTransparentPng,
      noBackground,
      cleanupStrength,
      existingPortraitSprites,
      spriteType,
      talkingHeadFaces,
      checkExpressions,
      decisionReadsPictures,
    ],
  );

  const requestGeneratedSheet = useCallback(
    async (
      expressions: string[],
      grid: SpriteGrid,
      matchedFullBodyMode: boolean,
      neutralFullBodyReference?: string,
      reviewedPrompts?: ImagePromptOverride[],
    ): Promise<GenerateSheetResult> => {
      if (!effectiveConnectionId) throw new Error(localizeUi("ui.ui.spritegenerationmodal.imageConnectionRequired"));
      const signal = generationControllerRef.current?.signal;
      if (signal?.aborted) throw new SpriteGenerationAbortedError();

      const payload = sheetRequestBody(expressions, grid, matchedFullBodyMode, neutralFullBodyReference);

      // Prompts already reviewed with the run's other pictures; the server picks this picture's by id.
      if (reviewedPrompts) {
        return postSpriteGenerationRequest<GenerateSheetResult>(
          "/sprites/generate-sheet",
          { ...payload, promptOverrides: reviewedPrompts },
          signal,
        );
      }

      if (reviewImagePromptsBeforeSend) {
        const preview = await api.post<GenerateSheetPreviewResult>("/sprites/generate-sheet/preview", payload, {
          signal,
        });
        if (signal?.aborted) throw new SpriteGenerationAbortedError();
        if (preview.items.length > 0) {
          const overrides = await openPromptReview(preview.items);
          if (!overrides) throw new SpritePromptReviewCancelledError();
          if (signal?.aborted) throw new SpriteGenerationAbortedError();
          setPromptReviewSubmitting(true);
          try {
            return await postSpriteGenerationRequest<GenerateSheetResult>(
              "/sprites/generate-sheet",
              {
                ...payload,
                promptOverrides: overrides,
              },
              signal,
            );
          } finally {
            setPromptReviewSubmitting(false);
          }
        }
      }

      return postSpriteGenerationRequest<GenerateSheetResult>("/sprites/generate-sheet", payload, signal);
    },
    [effectiveConnectionId, openPromptReview, reviewImagePromptsBeforeSend, sheetRequestBody, localizeUi],
  );

  const requestGeneratedAnimatedExpressions = useCallback(
    async (expressions: string[]): Promise<GenerateSheetResult> => {
      if (!effectiveConnectionId) throw new Error(localizeUi("ui.ui.spritegenerationmodal.videoConnectionRequired"));
      const signal = generationControllerRef.current?.signal;
      if (signal?.aborted) throw new SpriteGenerationAbortedError();

      const payload = {
        connectionId: effectiveConnectionId,
        appearance,
        ...(sheetSent ? { characterSheetReference: true } : {}),
        referenceImages: effectiveReferenceImages.length > 0 ? effectiveReferenceImages : undefined,
        expressions,
        nativeTransparentPng,
        noBackground,
      };

      if (reviewImagePromptsBeforeSend) {
        const preview = await api.post<GenerateSheetPreviewResult>(
          "/sprites/generate-animated-expressions/preview",
          payload,
          {
            signal,
          },
        );
        if (signal?.aborted) throw new SpriteGenerationAbortedError();
        if (preview.items.length > 0) {
          const overrides = await openPromptReview(preview.items);
          if (!overrides) throw new SpritePromptReviewCancelledError();
          if (signal?.aborted) throw new SpriteGenerationAbortedError();
          setPromptReviewSubmitting(true);
          try {
            return await postSpriteGenerationRequest<GenerateSheetResult>(
              "/sprites/generate-animated-expressions",
              {
                ...payload,
                promptOverrides: overrides,
              },
              signal,
              SPRITE_ANIMATED_GENERATION_REQUEST_TIMEOUT_MS,
            );
          } finally {
            setPromptReviewSubmitting(false);
          }
        }
      }

      return postSpriteGenerationRequest<GenerateSheetResult>(
        "/sprites/generate-animated-expressions",
        payload,
        signal,
        SPRITE_ANIMATED_GENERATION_REQUEST_TIMEOUT_MS,
      );
    },
    [
      appearance,
      sheetSent,
      effectiveConnectionId,
      effectiveReferenceImages,
      nativeTransparentPng,
      noBackground,
      openPromptReview,
      reviewImagePromptsBeforeSend,
      localizeUi,
    ],
  );

  /** One picture of a batch run, tried twice: a matched full-body sprite drawn from the accepted neutral, or
   *  faces in the chosen grid. */
  const generateSpriteBatch = useCallback(
    async (
      batchExpressions: string[],
      batchIndex: number,
      totalBatches: number,
      neutralFullBodyReference?: string,
      reviewedPrompts?: ImagePromptOverride[],
    ) => {
      const matched = neutralFullBodyReference !== undefined;
      const grid = matched ? getMatchedFullBodyBatchGrid(batchExpressions.length) : generationGrid;
      let lastError = localizeUi("ui.game.gamesurfacecomponent.imageGenerationFailed");

      for (let attempt = 0; attempt < 2; attempt += 1) {
        if (generationControllerRef.current?.signal.aborted) throw new SpriteGenerationAbortedError();
        setGenerationProgress(
          matched
            ? localizeUi(
                attempt === 1 ? "ui.spriteGeneration.matched.progressRetrying" : "ui.spriteGeneration.matched.progress",
                {
                  value1: batchIndex + 1,
                  value2: totalBatches,
                  value3: batchExpressions[0]?.replace(/_/g, " ") ?? "",
                },
              )
            : localizeUi(
                attempt === 1 ? "ui.spriteGeneration.batch.progressRetrying" : "ui.spriteGeneration.batch.progress",
                { current: batchIndex + 1, total: totalBatches },
              ),
        );

        try {
          const result = await requestGeneratedSheet(
            batchExpressions,
            grid,
            matched,
            neutralFullBodyReference,
            reviewedPrompts,
          );
          if (result.failedExpressions?.length) {
            throw new Error(result.failedExpressions.map((entry) => `${entry.expression}: ${entry.error}`).join("; "));
          }
          if (result.cells.length < batchExpressions.length) {
            throw new Error(localizeUi("ui.ui.spritegenerationmodal.theProviderReturnedFewerSpritesThanRequested"));
          }
          return createGeneratedSpritesFromResult(
            result,
            grid,
            matched
              ? localizeUi("ui.ui.spritegenerationmodal.spriteNumber", { number: batchIndex + 1 })
              : localizeUi("ui.spriteGeneration.batch.pictureLabel", { number: batchIndex + 1 }),
          );
        } catch (err) {
          if (
            isSpritePromptReviewCancelled(err) ||
            isSpriteGenerationAborted(err) ||
            err instanceof SpriteGenerationRequestTimeoutError
          )
            throw err;
          lastError = getGenerationErrorMessage(err);
        }
      }

      throw new Error(lastError);
    },
    [generationGrid, localizeUi, requestGeneratedSheet],
  );

  const generateNeutralFullBodyCandidate = useCallback(async () => {
    let lastError = localizeUi("ui.game.gamesurfacecomponent.imageGenerationFailed");
    const grid = { cols: 1, rows: 1 };

    for (let attempt = 0; attempt < 2; attempt += 1) {
      if (generationControllerRef.current?.signal.aborted) throw new SpriteGenerationAbortedError();
      setGenerationProgress(
        attempt === 0
          ? localizeUi("ui.spriteGeneration.neutral.generating")
          : localizeUi("ui.spriteGeneration.neutral.retrying"),
      );

      try {
        const result = await requestGeneratedSheet(["neutral"], grid, true);
        if (result.failedExpressions?.length) {
          throw new Error(result.failedExpressions.map((entry) => `${entry.expression}: ${entry.error}`).join("; "));
        }
        if (result.cells.length < 1) {
          throw new Error(localizeUi("ui.ui.spritegenerationmodal.neutralMissing"));
        }
        return createGeneratedSpritesFromResult(
          result,
          grid,
          localizeUi("ui.ui.spritegenerationmodal.neutralFullBody"),
        );
      } catch (err) {
        if (
          isSpritePromptReviewCancelled(err) ||
          isSpriteGenerationAborted(err) ||
          err instanceof SpriteGenerationRequestTimeoutError
        )
          throw err;
        lastError = getGenerationErrorMessage(err);
      }
    }

    throw new Error(lastError);
  }, [localizeUi, requestGeneratedSheet]);

  /** Makes the pictures one after another, keeping each one's sprites as it arrives. A failed picture pauses the
   *  run with a Retry; a cancel keeps what was made. */
  const runSpriteBatches = useCallback(
    async ({
      batches,
      startIndex,
      initialCells,
      initialSheets,
      generateBatch,
    }: {
      batches: string[][];
      startIndex: number;
      initialCells: SlicedCell[];
      initialSheets: GeneratedSheetPreview[];
      generateBatch: (
        batchExpressions: string[],
        batchIndex: number,
        totalBatches: number,
      ) => ReturnType<typeof generateSpriteBatch>;
    }) => {
      let nextCells = [...initialCells];
      let nextSheets = [...initialSheets];

      setFailedBatch(null);

      for (let batchIndex = startIndex; batchIndex < batches.length; batchIndex += 1) {
        if (generationControllerRef.current?.signal.aborted) {
          setGenerationProgress(null);
          setStep(nextCells.length > 0 ? 2 : 0);
          return;
        }
        const batchExpressions = batches[batchIndex] ?? [];
        if (batchExpressions.length === 0) continue;

        try {
          const generated = await generateBatch(batchExpressions, batchIndex, batches.length);
          if (generationControllerRef.current?.signal.aborted) {
            setGenerationProgress(null);
            setStep(0);
            return;
          }
          nextCells = [...nextCells, ...generated.cells];
          if (generated.sheet) nextSheets = [...nextSheets, generated.sheet];
          setCells(nextCells);
          setGeneratedSheets(nextSheets);
          setGeneratedSheet(nextSheets[0]?.dataUrl ?? null);
        } catch (err) {
          if (isSpritePromptReviewCancelled(err) || isSpriteGenerationAborted(err)) {
            setCells(nextCells);
            setGeneratedSheets(nextSheets);
            setGeneratedSheet(nextSheets[0]?.dataUrl ?? null);
            setStep(nextCells.length > 0 ? 2 : 0);
            setError(null);
            setGenerationProgress(null);
            return;
          }
          const message = getGenerationErrorMessage(err);
          setCells(nextCells);
          setGeneratedSheets(nextSheets);
          setGeneratedSheet(nextSheets[0]?.dataUrl ?? null);
          setFailedBatch({ batchIndex, batches, error: message });
          setCleanupApplied(noBackground);
          setGenerationProgress(null);
          setStep(2);
          setError(
            faceBatchMode
              ? localizeUi("ui.spriteGeneration.batch.failed", {
                  current: batchIndex + 1,
                  total: batches.length,
                  error: message,
                })
              : localizeUi("ui.spriteGeneration.matched.failed", {
                  value1: batchIndex + 1,
                  value2: batches.length,
                  value3: message,
                }),
          );
          return;
        }
      }

      setCells(nextCells);
      setGeneratedSheets(nextSheets);
      setGeneratedSheet(nextSheets[0]?.dataUrl ?? null);
      setFailedBatch(null);
      setCleanupApplied(noBackground);
      setGenerationProgress(null);
      setError(null);
      setStep(2);
    },
    [faceBatchMode, localizeUi, noBackground],
  );

  const handleGenerate = useCallback(async () => {
    if (generationUnavailable || !effectiveConnectionId || cappedSelectedExpressions.length === 0) return;

    generationControllerRef.current?.abort();
    const controller = new AbortController();
    generationControllerRef.current = controller;
    const runId = generationRunIdRef.current + 1;
    generationRunIdRef.current = runId;
    facePromptOverridesRef.current = undefined;

    setStep(1);
    setError(null);
    setGeneratedSheet(null);
    setGeneratedSheets([]);
    setCells([]);
    setNeutralFullBodyCandidate(null);
    setFailedBatch(null);
    setGenerationProgress(null);
    setCleanupApplied(false);
    setActiveFrameIndex(null);
    setFrameAdjustments(DEFAULT_SPRITE_FRAME_ADJUSTMENTS);
    setFramePreviewUrl(null);
    setSliceAdjustments(createDefaultSliceAdjustments(sliceAdjustmentGrid));

    try {
      if (animatedExpressionMode) {
        const result = await requestGeneratedAnimatedExpressions(cappedSelectedExpressions);
        if (controller.signal.aborted) throw new SpriteGenerationAbortedError();
        const generated = createGeneratedSpritesFromResult(
          result,
          { cols: 1, rows: result.cells.length },
          localizeUi("ui.ui.spritegenerationmodal.animatedExpressions"),
        );

        setGeneratedSheet(null);
        setGeneratedSheets([]);
        setCells(generated.cells);
        setCleanupApplied(false);
        setStep(2);

        if (result.failedExpressions?.length) {
          const names = result.failedExpressions.map((f) => f.expression).join(", ");
          setError(localizeUi("ui.ui.spritegenerationmodal.animatedPartlyFailed", { names }));
        } else {
          setError(null);
        }
        return;
      }

      if (fullBodyExpressionMode) {
        const generated = await generateNeutralFullBodyCandidate();
        if (controller.signal.aborted) throw new SpriteGenerationAbortedError();
        const candidate = generated.cells[0];
        if (!candidate) throw new Error(localizeUi("ui.ui.spritegenerationmodal.neutralMissing"));
        setNeutralFullBodyCandidate(candidate);
        setGeneratedSheet(generated.sheet?.dataUrl ?? null);
        setGeneratedSheets(generated.sheet ? [generated.sheet] : []);
        setCells([]);
        setCleanupApplied(noBackground);
        setGenerationProgress(null);
        setStep(2);
        return;
      }

      if (faceBatchMode) {
        let reviewedPrompts: ImagePromptOverride[] | undefined;
        if (reviewImagePromptsBeforeSend) {
          // One review for every picture of the run, not a dialog per picture.
          // ponytail: every picture's request carries all the reviewed prompts and the server picks its own by id;
          // fine for 29 faces, send each picture only its own ids if runs grow much larger.
          const items: ImagePromptReviewItem[] = [];
          for (const [index, batch] of faceBatches.entries()) {
            const preview = await api.post<GenerateSheetPreviewResult>(
              "/sprites/generate-sheet/preview",
              sheetRequestBody(batch, generationGrid, false),
              { signal: controller.signal },
            );
            // The pictures share a grid, so the server's titles match; name each card after its faces. The ids
            // stay, so each reviewed prompt still reaches its own picture.
            const faces = batch.map((expression) => expression.replace(/_/g, " ")).join(", ");
            const title = `${localizeUi("ui.spriteGeneration.batch.pictureLabel", { number: index + 1 })}: ${faces}`;
            items.push(...preview.items.map((item) => ({ ...item, title })));
          }
          if (controller.signal.aborted) throw new SpriteGenerationAbortedError();
          if (items.length > 0) {
            reviewedPrompts = (await openPromptReview(items)) ?? undefined;
            if (!reviewedPrompts) throw new SpritePromptReviewCancelledError();
          }
        }
        facePromptOverridesRef.current = reviewedPrompts;
        await runSpriteBatches({
          batches: faceBatches,
          startIndex: 0,
          initialCells: [],
          initialSheets: [],
          generateBatch: (batchExpressions, batchIndex, totalBatches) =>
            generateSpriteBatch(batchExpressions, batchIndex, totalBatches, undefined, reviewedPrompts),
        });
        return;
      }

      const result = await requestGeneratedSheet(cappedSelectedExpressions, generationGrid, false);
      if (controller.signal.aborted) throw new SpriteGenerationAbortedError();
      const generated = createGeneratedSpritesFromResult(
        result,
        generationGrid,
        localizeUi("ui.ui.spritegenerationmodal.generatedSheet"),
      );

      setGeneratedSheet(generated.sheet?.dataUrl ?? null);
      setGeneratedSheets(generated.sheet ? [generated.sheet] : []);
      setCells(generated.cells);
      setCleanupApplied(noBackground);
      setStep(2);

      const warnings: string[] = [];
      if (result.failedExpressions?.length) {
        const names = result.failedExpressions.map((f) => f.expression).join(", ");
        warnings.push(
          spriteType === "full-body"
            ? localizeUi("ui.ui.spritegenerationmodal.posesPartlyFailed", { names })
            : localizeUi("ui.ui.spritegenerationmodal.expressionsPartlyFailed", { names }),
        );
      }
      setError(warnings.length > 0 ? warnings.join(" ") : null);
    } catch (err) {
      if (isSpritePromptReviewCancelled(err) || isSpriteGenerationAborted(err) || controller.signal.aborted) {
        setError(null);
        setStep(0);
        return;
      }
      setError(getGenerationErrorMessage(err));
      setStep(0);
    } finally {
      if (generationRunIdRef.current === runId && generationControllerRef.current === controller) {
        generationControllerRef.current = null;
      }
    }
  }, [
    generationUnavailable,
    effectiveConnectionId,
    cappedSelectedExpressions,
    sliceAdjustmentGrid,
    animatedExpressionMode,
    requestGeneratedAnimatedExpressions,
    fullBodyExpressionMode,
    generateNeutralFullBodyCandidate,
    faceBatchMode,
    reviewImagePromptsBeforeSend,
    faceBatches,
    sheetRequestBody,
    openPromptReview,
    runSpriteBatches,
    generateSpriteBatch,
    requestGeneratedSheet,
    generationGrid,
    localizeUi,
    spriteType,
    noBackground,
  ]);

  const handleAcceptNeutralFullBody = useCallback(async () => {
    if (!neutralFullBodyCandidate || spriteGenerationUnavailable || !effectiveConnectionId) return;

    generationControllerRef.current?.abort();
    const controller = new AbortController();
    generationControllerRef.current = controller;
    const runId = generationRunIdRef.current + 1;
    generationRunIdRef.current = runId;
    const acceptedNeutral = {
      ...neutralFullBodyCandidate,
      expression: "neutral",
      selected: true,
    };

    setNeutralFullBodyCandidate(null);
    setCells([acceptedNeutral]);
    setStep(1);
    setError(null);
    setGenerationProgress(localizeUi("ui.spriteGeneration.neutral.accepted"));

    try {
      await runSpriteBatches({
        batches: matchedFullBodyBatches,
        startIndex: 0,
        initialCells: [acceptedNeutral],
        initialSheets: generatedSheets,
        generateBatch: (batchExpressions, batchIndex, totalBatches) =>
          generateSpriteBatch(batchExpressions, batchIndex, totalBatches, acceptedNeutral.dataUrl),
      });
    } catch (err) {
      if (isSpritePromptReviewCancelled(err) || isSpriteGenerationAborted(err)) {
        setError(null);
        setStep(0);
        return;
      }
      setError(getGenerationErrorMessage(err));
      setStep(2);
    } finally {
      if (generationRunIdRef.current === runId && generationControllerRef.current === controller) {
        generationControllerRef.current = null;
      }
    }
  }, [
    effectiveConnectionId,
    generateSpriteBatch,
    generatedSheets,
    localizeUi,
    matchedFullBodyBatches,
    neutralFullBodyCandidate,
    runSpriteBatches,
    spriteGenerationUnavailable,
  ]);

  const handleRetryFailedBatch = useCallback(async () => {
    if (!failedBatch || spriteGenerationUnavailable || !effectiveConnectionId) return;

    const neutralReference = fullBodyExpressionMode
      ? cells.find((cell) => normalizeSpriteLabel(cell.expression) === "neutral")?.dataUrl
      : undefined;
    if (fullBodyExpressionMode && !neutralReference) {
      setError(localizeUi("ui.spriteGeneration.neutral.missing"));
      setStep(2);
      return;
    }

    generationControllerRef.current?.abort();
    const controller = new AbortController();
    generationControllerRef.current = controller;
    const runId = generationRunIdRef.current + 1;
    generationRunIdRef.current = runId;

    setStep(1);
    setError(null);
    setActiveFrameIndex(null);
    setFrameAdjustments(DEFAULT_SPRITE_FRAME_ADJUSTMENTS);
    setFramePreviewUrl(null);

    const reviewedPrompts = facePromptOverridesRef.current;

    try {
      await runSpriteBatches({
        batches: failedBatch.batches,
        startIndex: failedBatch.batchIndex,
        initialCells: cells,
        initialSheets: generatedSheets,
        generateBatch: (batchExpressions, batchIndex, totalBatches) =>
          generateSpriteBatch(batchExpressions, batchIndex, totalBatches, neutralReference, reviewedPrompts),
      });
    } finally {
      if (generationRunIdRef.current === runId && generationControllerRef.current === controller) {
        generationControllerRef.current = null;
      }
    }
  }, [
    cells,
    effectiveConnectionId,
    failedBatch,
    fullBodyExpressionMode,
    generateSpriteBatch,
    generatedSheets,
    localizeUi,
    runSpriteBatches,
    spriteGenerationUnavailable,
  ]);
  // The review's retry runs with the faces as they are when the edit is confirmed, not as they were when it opened:
  // a cleanup or a label change made meanwhile stays.
  const retryFailedBatchRef = useRef(handleRetryFailedBatch);
  useEffect(() => {
    retryFailedBatchRef.current = handleRetryFailedBatch;
  });

  /** Shows the failed picture's prompt as its retry sends it (the run's reviewed prompt when it has one) and
   *  retries with the edit. Only this picture's prompt changes: the faces made so far stay, and the later pictures
   *  keep their own prompts. */
  const handleReviewFailedBatch = useCallback(async () => {
    if (!failedBatch || !faceBatchMode || spriteGenerationUnavailable || !effectiveConnectionId) return;
    const batch = failedBatch.batches[failedBatch.batchIndex] ?? [];
    // Held like a run's, so a reset or close cancels the preview and clears the review.
    const controller = new AbortController();
    generationControllerRef.current = controller;
    const runId = generationRunIdRef.current;
    const saved = facePromptOverridesRef.current ?? [];
    setFailedBatchReview("loading");
    try {
      const preview = await api.post<GenerateSheetPreviewResult>(
        "/sprites/generate-sheet/preview",
        sheetRequestBody(batch, generationGrid, false),
        { signal: controller.signal },
      );
      if (generationRunIdRef.current !== runId) return;
      const faces = batch.map((expression) => expression.replace(/_/g, " ")).join(", ");
      const title = `${localizeUi("ui.spriteGeneration.batch.pictureLabel", { number: failedBatch.batchIndex + 1 })}: ${faces}`;
      const items = preview.items.map((item) => {
        const override = saved.find((entry) => entry.id === item.id);
        return {
          ...item,
          title,
          details: [
            item.width && item.height ? `${item.width}x${item.height}` : "",
            drawingImageConnection?.name,
            drawingImageConnection?.model,
          ]
            .filter(Boolean)
            .join(" | "),
          ...(override
            ? { prompt: override.prompt, negativePrompt: override.negativePrompt ?? item.negativePrompt }
            : {}),
        };
      });
      setFailedBatchReview("open");
      const reviewed = await openPromptReview(items);
      if (!reviewed || generationRunIdRef.current !== runId) return;
      // A prompt left as shown keeps what the picture had; an edited one replaces only this picture's.
      const edited = reviewed.filter((entry) => {
        const item = items.find((candidate) => candidate.id === entry.id);
        return (
          entry.prompt !== item?.prompt.trim() || (entry.negativePrompt ?? "") !== (item?.negativePrompt ?? "").trim()
        );
      });
      if (edited.length > 0) {
        facePromptOverridesRef.current = [
          ...saved.filter((entry) => !edited.some((change) => change.id === entry.id)),
          ...edited,
        ];
      }
    } catch (err) {
      if (generationRunIdRef.current === runId) setError(getGenerationErrorMessage(err));
      return;
    } finally {
      // A stale preview leaves the state to the review or run that replaced it.
      if (generationRunIdRef.current === runId && generationControllerRef.current === controller) {
        generationControllerRef.current = null;
        setFailedBatchReview(null);
      }
    }
    await retryFailedBatchRef.current();
  }, [
    effectiveConnectionId,
    faceBatchMode,
    failedBatch,
    generationGrid,
    localizeUi,
    openPromptReview,
    drawingImageConnection,
    sheetRequestBody,
    spriteGenerationUnavailable,
  ]);

  const handleCancelGeneration = useCallback(() => {
    abortActiveGeneration();
    setGenerationProgress(null);
    setPromptReviewSubmitting(false);
    setNeutralFullBodyCandidate(null);
    setStep((fullBodyExpressionMode || faceBatchMode) && cells.length > 0 ? 2 : 0);
    setError(null);
  }, [abortActiveGeneration, cells.length, faceBatchMode, fullBodyExpressionMode]);

  const performCleanup = useCallback(
    async (cellsToClean: SlicedCell[]): Promise<SpriteCleanupResult> => {
      const cleaned: SpriteCleanupResult["cells"] = [];
      for (const chunk of chunkItems(cellsToClean, SPRITE_CLEANUP_CHUNK_SIZE)) {
        const result = await api.post<SpriteCleanupResult>("/sprites/cleanup", {
          cleanupStrength,
          engine: "auto",
          cells: chunk.map((cell) => ({
            expression: cell.expression,
            base64: cell.rawDataUrl,
          })),
        });
        // Keep positions lined up with the cells sent, even if a chunk comes back short.
        cleaned.push(...chunk.map((cell, index) => result.cells[index] ?? { expression: cell.expression, base64: "" }));
      }
      return { cells: cleaned };
    },
    [cleanupStrength],
  );

  const handleApplyCleanup = useCallback(async () => {
    if (!noBackground || cells.length === 0) return;

    setCleanupApplying(true);
    setError(null);

    try {
      const result = await performCleanup(cells);

      setCells((prev) =>
        prev.map((cell, i) => ({
          ...cell,
          dataUrl: result.cells[i]?.base64 ? `data:image/png;base64,${result.cells[i]!.base64}` : cell.dataUrl,
        })),
      );
      setCleanupApplied(true);
    } catch (err: any) {
      setError(err?.message || localizeUi("ui.ui.spritegenerationmodal.failedToApplyBackgroundCleanup"));
    } finally {
      setCleanupApplying(false);
    }
  }, [cells, noBackground, performCleanup, localizeUi]);

  const handleUseOriginal = useCallback(() => {
    setCells((prev) => prev.map((cell) => ({ ...cell, dataUrl: cell.rawDataUrl })));
    setCleanupApplied(false);
  }, []);

  const handleOpenCellFrame = useCallback((index: number) => {
    setActiveFrameIndex(index);
    setFrameAdjustments(DEFAULT_SPRITE_FRAME_ADJUSTMENTS);
    setError(null);
  }, []);

  const handleCloseCellFrame = useCallback(() => {
    setActiveFrameIndex(null);
    setFrameAdjustments(DEFAULT_SPRITE_FRAME_ADJUSTMENTS);
    setFramePreviewUrl(null);
    setFrameApplying(false);
  }, []);

  const handleFrameAdjustmentChange = useCallback((key: SpriteFrameAdjustmentKey, value: number) => {
    setFrameAdjustments((prev) => {
      const next = { ...prev, [key]: clampPercent(value) };

      if (key === "left" || key === "right") {
        const opposite = key === "left" ? "right" : "left";
        const overflow = next.left + next.right - SPRITE_FRAME_MAX_PAIR_CROP;
        if (overflow > 0) next[opposite] = Math.max(0, next[opposite] - overflow);
      } else {
        const opposite = key === "top" ? "bottom" : "top";
        const overflow = next.top + next.bottom - SPRITE_FRAME_MAX_PAIR_CROP;
        if (overflow > 0) next[opposite] = Math.max(0, next[opposite] - overflow);
      }

      return next;
    });
  }, []);

  const handleApplyCellFrame = useCallback(async () => {
    if (activeFrameIndex === null || !activeFrameCell) return;

    setFrameApplying(true);
    setError(null);

    try {
      const croppedRaw = await cropSpriteDataUrl(activeFrameCell.rawDataUrl, frameAdjustments);
      const croppedDisplay =
        activeFrameCell.dataUrl === activeFrameCell.rawDataUrl
          ? croppedRaw
          : await cropSpriteDataUrl(activeFrameCell.dataUrl, frameAdjustments);

      setCells((prev) =>
        prev.map((cell, index) =>
          index === activeFrameIndex
            ? {
                ...cell,
                rawDataUrl: croppedRaw,
                dataUrl: croppedDisplay,
              }
            : cell,
        ),
      );
      handleCloseCellFrame();
    } catch (err: any) {
      setError(err?.message || localizeUi("ui.ui.spriteframeeditor.failedToFrameSprite"));
    } finally {
      setFrameApplying(false);
    }
  }, [activeFrameCell, activeFrameIndex, frameAdjustments, handleCloseCellFrame, localizeUi]);

  const handleSliceAdjustmentChange = useCallback((key: NumericSliceAdjustmentKey, value: number) => {
    setSliceAdjustments((prev) => ({ ...prev, [key]: value }));
  }, []);

  const handleSliceCutChange = useCallback((axis: "colCuts" | "rowCuts", index: number, value: number) => {
    setSliceAdjustments((prev) => ({
      ...prev,
      [axis]: prev[axis].map((entry, i) => (i === index ? value : entry)),
    }));
  }, []);

  const handleResetSliceAdjustments = useCallback(() => {
    setSliceAdjustments(createDefaultSliceAdjustments(sliceAdjustmentGrid));
  }, [sliceAdjustmentGrid]);

  const handleApplySliceAdjustments = useCallback(async () => {
    if (!canAdjustSlices || singleImageMode || cells.length === 0) return;

    setSliceApplying(true);
    setError(null);

    try {
      const imageCache = new Map<string, Promise<HTMLImageElement>>();
      const loadSourceImage = (src: string) => {
        const cached = imageCache.get(src);
        if (cached) return cached;
        const promise = new Promise<HTMLImageElement>((resolve, reject) => {
          const image = new Image();
          image.onload = () => resolve(image);
          image.onerror = () =>
            reject(new Error(localizeUi("ui.ui.spritegenerationmodal.generatedSheetCouldNotBeLoaded")));
          image.src = src;
        });
        imageCache.set(src, promise);
        return promise;
      };

      const slicedCells = await Promise.all(
        cells.map(async (cell, index) => {
          const sourceSheet = cell.sourceSheetDataUrl ?? generatedSheet;
          if (!sourceSheet) return cell;

          const image = await loadSourceImage(sourceSheet);
          const grid = cell.sourceGrid ?? generationGrid;
          const { cols, rows } = grid;
          const sourceIndex = cell.sourceCellIndex ?? index;
          const row = Math.floor(sourceIndex / cols);
          const col = sourceIndex % cols;
          const gapXPx = percentToPixels(image.naturalWidth, sliceAdjustments.gapX);
          const gapYPx = percentToPixels(image.naturalHeight, sliceAdjustments.gapY);
          const colBoundaries = buildSliceBoundaries(
            image.naturalWidth,
            cols,
            sliceAdjustments.marginX,
            sliceAdjustments.offsetX,
            sliceAdjustments.colCuts,
          );
          const rowBoundaries = buildSliceBoundaries(
            image.naturalHeight,
            rows,
            sliceAdjustments.marginY,
            sliceAdjustments.offsetY,
            sliceAdjustments.rowCuts,
          );
          const gapLeft = col > 0 ? gapXPx / 2 : 0;
          const gapRight = col < cols - 1 ? gapXPx / 2 : 0;
          const gapTop = row > 0 ? gapYPx / 2 : 0;
          const gapBottom = row < rows - 1 ? gapYPx / 2 : 0;
          let sx = Math.ceil((colBoundaries[col] ?? 0) + gapLeft);
          let ex = Math.floor((colBoundaries[col + 1] ?? image.naturalWidth) - gapRight);
          let sy = Math.ceil((rowBoundaries[row] ?? 0) + gapTop);
          let ey = Math.floor((rowBoundaries[row + 1] ?? image.naturalHeight) - gapBottom);

          const cellWidth = ex - sx;
          const cellHeight = ey - sy;
          if (cellWidth <= 0 || cellHeight <= 0) {
            throw new Error(localizeUi("ui.ui.spritegenerationmodal.sliceSettingsLeaveNoUsableCellArea"));
          }

          sx += percentToPixels(cellWidth, sliceAdjustments.cropLeft);
          ex -= percentToPixels(cellWidth, sliceAdjustments.cropRight);
          sy += percentToPixels(cellHeight, sliceAdjustments.cropTop);
          ey -= percentToPixels(cellHeight, sliceAdjustments.cropBottom);
          sx = Math.max(0, Math.min(image.naturalWidth, sx));
          ex = Math.max(0, Math.min(image.naturalWidth, ex));
          sy = Math.max(0, Math.min(image.naturalHeight, sy));
          ey = Math.max(0, Math.min(image.naturalHeight, ey));

          const outputWidth = ex - sx;
          const outputHeight = ey - sy;
          if (outputWidth <= 0 || outputHeight <= 0) {
            throw new Error(localizeUi("ui.ui.spritegenerationmodal.sliceSettingsLeaveNoUsableCellArea"));
          }

          const canvas = document.createElement("canvas");
          canvas.width = outputWidth;
          canvas.height = outputHeight;
          const ctx = canvas.getContext("2d");
          if (!ctx) throw new Error(localizeUi("ui.ui.canvasUnavailable"));
          ctx.drawImage(image, sx, sy, outputWidth, outputHeight, 0, 0, outputWidth, outputHeight);
          const dataUrl = canvas.toDataURL("image/png");

          return {
            ...cell,
            rawDataUrl: dataUrl,
            dataUrl,
          };
        }),
      );

      let adjustedCells = slicedCells;
      let reappliedCleanup = false;
      if (noBackground) {
        try {
          const cleaned = await performCleanup(slicedCells);
          adjustedCells = slicedCells.map((cell, index) => ({
            ...cell,
            dataUrl: cleaned.cells[index]?.base64
              ? `data:image/png;base64,${cleaned.cells[index]!.base64}`
              : cell.dataUrl,
          }));
          reappliedCleanup = true;
        } catch (cleanupError: any) {
          setError(cleanupError?.message || localizeUi("ui.ui.spritegenerationmodal.cleanupNotReapplied"));
        }
      }

      setCells(adjustedCells);
      setCleanupApplied(reappliedCleanup);
      setActiveFrameIndex(null);
      setFrameAdjustments(DEFAULT_SPRITE_FRAME_ADJUSTMENTS);
      setFramePreviewUrl(null);
    } catch (err: any) {
      setError(err?.message || localizeUi("ui.ui.spritegenerationmodal.failedToAdjustSpriteSlices"));
    } finally {
      setSliceApplying(false);
    }
  }, [
    canAdjustSlices,
    cells,
    generatedSheet,
    generationGrid,
    noBackground,
    performCleanup,
    singleImageMode,
    sliceAdjustments,
    localizeUi,
  ]);

  const handleCellToggle = useCallback((idx: number) => {
    setCells((prev) => prev.map((c, i) => (i === idx ? { ...c, selected: !c.selected } : c)));
  }, []);

  const handleCellRename = useCallback((idx: number, name: string) => {
    setCells((prev) => prev.map((c, i) => (i === idx ? { ...c, expression: name, mismatch: false } : c)));
  }, []);

  const handleCellRenameBlur = useCallback((idx: number) => {
    setCells((prev) => prev.map((c, i) => (i === idx ? { ...c, expression: normalizeSpriteLabel(c.expression) } : c)));
  }, []);

  const handleSave = useCallback(async () => {
    const toSave = cells.filter((c) => c.selected && c.expression);
    if (toSave.length === 0) return;

    const saveTargets = toSave.map((cell) => {
      const cleaned = normalizeSpriteLabel(cell.expression);
      const expression =
        spriteType === "full-body" ? (cleaned.startsWith("full_") ? cleaned : `full_${cleaned}`) : cleaned;
      return { cell, expression };
    });
    if (saveTargets.some(({ expression }) => !expression || expression === "full_")) {
      setError(localizeUi("ui.ui.spritegenerationmodal.labelNeeded"));
      return;
    }
    const counts = new Map<string, number>();
    for (const { expression } of saveTargets) {
      counts.set(expression, (counts.get(expression) ?? 0) + 1);
    }
    const duplicateExpressions = [...counts.entries()]
      .filter(([, count]) => count > 1)
      .map(([expression]) => expression);
    if (duplicateExpressions.length > 0) {
      setError(
        localizeUi("ui.ui.spritegenerationmodal.labelsNotUnique", {
          names: duplicateExpressions
            .map((expression) => expression.replace(/^full_/, "").replace(/_/g, " "))
            .join(", "),
        }),
      );
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const existing = await api.get<SpriteInfo[]>(`/sprites/${entityId}`);
      const results = await Promise.allSettled(
        saveTargets.map(({ cell, expression }) => {
          const matches = existing.filter(
            (sprite) =>
              normalizeSpriteExpressionLabel(sprite.label ?? sprite.expression, {
                fullBody: sprite.expression.startsWith("full_"),
              }) === expression,
          );
          return api.post(`/sprites/${entityId}`, {
            expression: matches.length === 1 ? matches[0]!.expression : expression,
            image: cell.dataUrl,
            ...(matches.length === 1 ? {} : { folderId: null, replaceExisting: true }),
          });
        }),
      );
      const failed = results
        .map((result, index) => ({ result, target: saveTargets[index]! }))
        .filter((entry): entry is { result: PromiseRejectedResult; target: (typeof saveTargets)[number] } => {
          return entry.result.status === "rejected";
        });
      const saved = saveTargets.filter((_, index) => results[index]?.status === "fulfilled");

      if (saved.length > 0) {
        onSpritesGenerated?.(saved.map(({ cell, expression }) => ({ label: expression, drawnAs: cell.drawnAs })));
      }

      if (failed.length > 0) {
        const savedExpressions = new Set(saved.map((target) => target.expression));
        setCells((prev) =>
          prev.map((cell) => {
            const cleaned = normalizeSpriteLabel(cell.expression);
            const expression =
              spriteType === "full-body" ? (cleaned.startsWith("full_") ? cleaned : `full_${cleaned}`) : cleaned;
            return savedExpressions.has(expression) ? { ...cell, selected: false } : cell;
          }),
        );
        setError(
          localizeUi("ui.ui.spritegenerationmodal.savedPartly", {
            count: saved.length,
            failed: failed.length,
            details: `${failed
              .slice(0, 3)
              .map(({ target, result }) => {
                const message =
                  result.reason instanceof Error
                    ? result.reason.message
                    : localizeUi("ui.ui.spritegenerationmodal.saveFailed");
                return `${target.expression.replace(/^full_/, "").replace(/_/g, " ")} (${message})`;
              })
              .join("; ")}${failed.length > 3 ? "; ..." : ""}`,
          }),
        );
        return;
      }

      onClose();
      // Reset for next use
      setStep(0);
      setGeneratedSheet(null);
      setGeneratedSheets([]);
      setCells([]);
      setNeutralFullBodyCandidate(null);
      setFailedBatch(null);
      setGenerationProgress(null);
      handleCloseCellFrame();
    } catch (err: any) {
      setError(err?.message || localizeUi("ui.ui.spritegenerationmodal.failedToSaveSprites"));
    } finally {
      setSaving(false);
    }
  }, [cells, entityId, handleCloseCellFrame, onSpritesGenerated, onClose, spriteType, localizeUi]);

  const handleReset = useCallback(() => {
    // A failed picture's review still loading is dropped with the run it belongs to.
    abortActiveGeneration();
    setStep(0);
    setGeneratedSheet(null);
    setGeneratedSheets([]);
    setCells([]);
    setNeutralFullBodyCandidate(null);
    setFailedBatch(null);
    setGenerationProgress(null);
    handleCloseCellFrame();
    setCleanupApplied(false);
    setCleanupApplying(false);
    setSliceAdjustments(DEFAULT_SLICE_ADJUSTMENTS);
    setSliceApplying(false);
    setError(null);
  }, [abortActiveGeneration, handleCloseCellFrame]);

  const handleClose = useCallback(() => {
    setSaving(false);
    setPromptReviewSubmitting(false);
    // handleReset aborts the active run.
    handleReset();
    onClose();
  }, [handleReset, onClose]);

  const selectedCount = cells.filter((c) => c.selected).length;
  const reviewingPrompts = promptReviewItems.length > 0;

  // The page opens where its button was, often far down the Images tab: bring its top into view.
  const pageRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (open) pageRef.current?.scrollIntoView({ block: "start", behavior: scrollBehavior() });
  }, [open]);

  // Render

  if (!open) return null;

  const footer =
    step === 0 && !chooserOpen ? (
      <>
        <button
          onClick={handleGenerate}
          disabled={
            generationUnavailable ||
            !effectiveConnectionId ||
            cappedSelectedExpressions.length === 0 ||
            (!appearance.trim() && !sheetSent) ||
            characterSheetLoading
          }
          title={generationUnavailable ? generationUnavailableReason : undefined}
          className={SHEET_BUTTON_PRIMARY}
        >
          <ImageGenerateIcon size={14} />
          {animatedExpressionMode
            ? singleImageMode
              ? localizeUi("ui.ui.spritegenerationmodal.generateAnimatedPortrait")
              : localizeUi("ui.ui.spritegenerationmodal.generateAnimatedPortraits_9591e33")
            : fullBodyExpressionMode
              ? localizeUi("ui.ui.spritegenerationmodal.generateMatchedBatches")
              : spriteType === "full-body"
                ? singleImageMode
                  ? localizeUi("ui.ui.spritegenerationmodal.generatePose")
                  : localizeUi("ui.ui.spritegenerationmodal.generatePoseSheet")
                : faceBatches.length > 1
                  ? localizeUi("ui.ui.spritegenerationmodal.generateSprites")
                  : singleImageMode
                    ? localizeUi("ui.characters.spritestab.generateSprite")
                    : localizeUi("ui.ui.spritegenerationmodal.generateSpriteCount", {
                        count: cappedSelectedExpressions.length,
                      })}
        </button>
        <button onClick={handleClose} className={SHEET_BUTTON_QUIET}>
          {localizeUi("chat.delete.dialog.cancel")}
        </button>
      </>
    ) : step === 2 && neutralFullBodyCandidate ? (
      <>
        <button type="button" onClick={handleAcceptNeutralFullBody} className={SHEET_BUTTON_PRIMARY}>
          <Check size={14} />
          {localizeUi("ui.spriteGeneration.neutral.useAndContinue")}
        </button>
        <button type="button" onClick={handleGenerate} className={SHEET_BUTTON_SECONDARY}>
          <RotateCcw size={13} />
          {localizeUi("ui.spriteGeneration.neutral.regenerate")}
        </button>
      </>
    ) : step === 2 ? (
      <>
        <button onClick={handleSave} disabled={saving || selectedCount === 0} className={SHEET_BUTTON_PRIMARY}>
          {saving ? (
            <>
              <Spinner size="sm" />
              {localizeUi("chat.settings.inlineEditor.saving")}
            </>
          ) : (
            <>
              <Check size={14} />
              {localizeUi(
                animatedExpressionMode
                  ? "ui.ui.spritegenerationmodal.saveGifSprites"
                  : "ui.ui.spritegenerationmodal.saveSprites",
                { count: selectedCount },
              )}
            </>
          )}
        </button>
        <button onClick={handleReset} className={SHEET_BUTTON_SECONDARY}>
          <RotateCcw size={13} />
          {localizeUi("ui.agents.secretplotpanel.regenerate")}
        </button>
      </>
    ) : undefined;

  return (
    <section
      ref={pageRef}
      aria-labelledby={titleId}
      data-sprite-generator
      className="mari-editor-shell scroll-mt-4 space-y-4 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 [overflow-wrap:anywhere]"
    >
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleClose}
          disabled={saving}
          className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:opacity-50 max-md:min-h-11 touch:min-h-11"
        >
          <ArrowLeft size={14} aria-hidden />
          {localizeUi("common.back")}
        </button>
        <h3 id={titleId} className="min-w-0 truncate text-sm font-semibold text-[var(--foreground)]">
          {localizeUi("ui.ui.spritegenerationmodal.generateSprites")}
        </h3>
      </div>

      {reviewingPrompts && (
        <ImagePromptReviewModal
          inline
          open
          items={promptReviewItems}
          isSubmitting={promptReviewSubmitting}
          notice={
            failedBatchReview === "open" && failedBatch ? (
              <div className="rounded-lg bg-[var(--marinara-app-accent-static)]/10 px-3 py-2 text-xs leading-relaxed">
                <p className="text-[var(--marinara-app-accent-static)]">
                  {localizeUi("ui.spriteGeneration.batch.failed", {
                    current: failedBatch.batchIndex + 1,
                    total: failedBatch.batches.length,
                    error: failedBatch.error,
                  })}
                </p>
                <p className="mt-1 text-[var(--muted-foreground)]">
                  {localizeUi("ui.spriteGeneration.batch.reviewHelp")}
                </p>
              </div>
            ) : undefined
          }
          confirmLabel={failedBatchReview === "open" ? localizeUi("ui.spriteGeneration.batch.retry") : undefined}
          onCancel={() => closePromptReview(null)}
          onConfirm={(overrides) => closePromptReview(overrides)}
        />
      )}
      <div className="space-y-4" hidden={reviewingPrompts}>
        {/* Step 0: picking reference pictures is a page of the window, as in Create with AI on touch screens */}
        {step === 0 && chooserOpen && (
          <div className="space-y-3" data-sprite-reference-chooser="">
            <ImageReferenceChooser
              activeTab={chooserTab}
              onTabChange={setChooserTab}
              onBack={closeChooser}
              onChooseFiles={() => pickFiles({ accept: "image/*", multiple: true, onSelect: handleReferenceUpload })}
              tabs={[
                {
                  id: "own",
                  // The whole name ("Captain" alone named nobody); the tab truncates a long one, its title shows all.
                  label: entityName.trim() || localizeUi("ui.ui.imagereferencepicker.galleryPicture"),
                  title: entityName.trim() || undefined,
                  content: (
                    <ImageReferenceGrid
                      sources={ownReferenceSources}
                      addedKeys={addedReferenceKeys}
                      selectedKeys={chooserSelection.map((item) => item.key)}
                      onToggle={toggleChooserSource}
                      loading={ownGallery.isLoading}
                    />
                  ),
                },
                {
                  id: "gallery",
                  label: localizeUi("ui.ui.imagereferencepicker.tabGallery"),
                  content: (
                    <GlobalGalleryReferenceGrid
                      addedKeys={addedReferenceKeys}
                      selectedKeys={chooserSelection.map((item) => item.key)}
                      onToggle={toggleChooserSource}
                    />
                  ),
                },
              ]}
            />
            <div className="flex flex-wrap items-center justify-end gap-2">
              <span className="mr-auto text-[0.6875rem] tabular-nums text-[var(--muted-foreground)] max-sm:text-[13px]">
                {localizeUi("ui.ui.imagereferencepicker.roomLeft", {
                  selected: chooserSelection.length,
                  count: Math.max(0, chooserRoom - chooserSelection.length),
                })}
              </span>
              <button
                type="button"
                onClick={() => void confirmChooser()}
                disabled={chooserSelection.length === 0 || chooserAdding}
                className={SHEET_BUTTON_PRIMARY}
                data-reference-confirm=""
              >
                {chooserAdding && <Spinner size="sm" />}
                {localizeUi("ui.ui.imagereferencepicker.addSelected", { count: chooserSelection.length })}
              </button>
            </div>
          </div>
        )}
        {/* Step 0: Configuration */}
        {step === 0 && !chooserOpen && (
          <div className="space-y-4">
            {/* Sprite Type Tabs: a talking head's faces are portraits only */}
            {!talkingHeadFaces && (
              <div className="flex gap-2">
                <button
                  type="button"
                  aria-pressed={spriteType === "expressions"}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-xs font-medium transition-colors ring-1 max-sm:min-h-11",
                    spriteType === "expressions"
                      ? "bg-[var(--primary)]/15 text-[var(--primary)] ring-[var(--primary)]/40"
                      : "bg-[var(--secondary)] text-[var(--muted-foreground)] ring-[var(--border)] hover:ring-[var(--primary)]/20",
                  )}
                  onClick={() => {
                    // Full-body grids include ones the offered expressions can't fill.
                    const next = expressionPresetKeys.includes(preset) ? preset : DEFAULT_SPRITE_PRESET;
                    setSpriteType("expressions");
                    setMatchExistingExpressions(false);
                    setPreset(next);
                    setSelectedExpressions(presetExpressions(next, expressionChoices));
                  }}
                >
                  {localizeUi("ui.ui.spritegenerationmodal.expressionsPortrait")}
                </button>
                <button
                  type="button"
                  aria-pressed={spriteType === "full-body"}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-xs font-medium transition-colors ring-1 max-sm:min-h-11",
                    spriteType === "full-body"
                      ? "bg-[var(--primary)]/15 text-[var(--primary)] ring-[var(--primary)]/40"
                      : "bg-[var(--secondary)] text-[var(--muted-foreground)] ring-[var(--border)] hover:ring-[var(--primary)]/20",
                  )}
                  onClick={() => {
                    setSpriteType("full-body");
                    setAnimatedPortraits(false);
                    setSelectedExpressions([...FULL_BODY_POSE_PRESETS[preset]]);
                  }}
                >
                  {localizeUi("ui.ui.spritegenerationmodal.fullBody")}
                </button>
              </div>
            )}
            {error && (
              <div className="rounded-lg bg-[var(--destructive)]/10 px-3 py-2 text-xs text-[var(--destructive)]">
                {error}
              </div>
            )}
            {!animatedExpressionMode && spriteGenerationUnavailable && (
              <div className="rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs text-[var(--muted-foreground)]">
                {spriteGenerationReason}
              </div>
            )}

            {spriteType === "expressions" && !talkingHeadFaces && (
              <label className="flex items-start gap-3 rounded-lg bg-[var(--secondary)]/60 p-2.5 text-xs text-[var(--foreground)] ring-1 ring-[var(--border)]/60">
                <Checkbox
                  checked={animatedPortraits}
                  onChange={(e) => setAnimatedPortraits(e.target.checked)}
                  className="mt-0.5 accent-[var(--primary)]"
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 font-medium">
                    <Film size={13} className="text-[var(--primary)]" />
                    {localizeUi("ui.ui.spritegenerationmodal.generateAnimatedPortraits")}
                  </span>
                  <span className="mt-0.5 block text-[0.625rem] max-sm:text-[13px] leading-relaxed text-[var(--muted-foreground)]">
                    {localizeUi("ui.ui.spritegenerationmodal.usesAVideoGenerationConnectionToMakeShortExpression")}
                  </span>
                </span>
              </label>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--foreground)]">
                {animatedExpressionMode
                  ? localizeUi("ui.ui.callclipgenerationmodal.videoGenerationConnection")
                  : localizeUi("ui.agents.agenteditor.imageGenerationConnection")}
              </label>
              {activeGenerationConnections.length === 0 ? (
                <NeedsModelChip kind={animatedExpressionMode ? "video" : "image"} />
              ) : (
                <ConnectionSelect
                  inlinePicker
                  job={localizeUi("connections.picker.job.sprites")}
                  kind={animatedExpressionMode ? "video" : "image"}
                  value={effectiveConnectionId}
                  onChange={animatedExpressionMode ? setVideoConnectionId : setConnectionId}
                  className="rounded-lg px-3 py-2 text-xs"
                />
              )}
              {!animatedExpressionMode && (
                <div className="mt-1.5">
                  <GenerationStylePicker
                    style={generationStyle.style}
                    picked={generationStyle.picked}
                    onPick={generationStyle.setPicked}
                    profiles={generationStyle.profiles}
                    disabled={generationProgress !== null}
                  />
                </div>
              )}
            </div>

            {/* Reference pictures: the Create with AI row, each picture numbered with its job */}
            <div className="space-y-1.5">
              <ImageReferenceRow
                references={references}
                onChange={changeReferences}
                limit={referenceRowLimit}
                onAdd={openChooser}
                modelName={referenceModelName}
              />
              {sheetSent && (
                <p className="text-[0.625rem] leading-relaxed text-[var(--muted-foreground)] max-sm:text-[13px]">
                  {localizeUi("ui.characterSheetReference.appearanceOptional")}
                </p>
              )}
              {characterSheetLoading && (
                <p className="flex items-center gap-1.5 text-[0.625rem] text-[var(--muted-foreground)] max-sm:text-[13px]">
                  <Loader2 size={12} className="shrink-0 animate-spin" aria-hidden />
                  {localizeUi("ui.ui.spritegenerationmodal.characterSheetReference")}
                </p>
              )}
              {animatedExpressionMode && (
                <p className="text-[0.625rem] text-[var(--muted-foreground)] max-sm:text-[13px]">
                  {localizeUi("ui.spriteGeneration.references.videoFirstOnly")}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--foreground)]">
                {localizeUi("ui.ui.spritegenerationmodal.appearanceDescription")}
              </label>
              <textarea
                value={appearance}
                onChange={(e) => setAppearance(e.target.value)}
                placeholder={localizeUi("ui.ui.spritegenerationmodal.blueEyesBlondeHairAnimeStyleWearingAHoodie")}
                rows={3}
                className="w-full resize-none rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs max-sm:text-base text-[var(--foreground)] outline-none ring-1 ring-transparent transition-all placeholder:text-[var(--muted-foreground)] focus:ring-[var(--primary)]/40"
              />
            </div>

            <label className="flex items-start gap-3 rounded-lg bg-[var(--secondary)]/60 p-2.5 text-xs text-[var(--foreground)] ring-1 ring-[var(--border)]/60">
              <Checkbox
                checked={nativeTransparentPng}
                onChange={(e) => {
                  const enabled = e.target.checked;
                  setNativeTransparentPng(enabled);
                  setNoBackground(enabled);
                }}
                className="mt-0.5 accent-[var(--primary)]"
              />
              <span className="min-w-0 flex-1">
                <span className="block font-medium">
                  {animatedExpressionMode
                    ? localizeUi("ui.ui.spritegenerationmodal.preferCleanTransparentStyleBackground")
                    : localizeUi("ui.ui.spritegenerationmodal.transparentSpriteBackground")}
                </span>
                <span className="mt-0.5 block text-[0.625rem] max-sm:text-[13px] leading-relaxed text-[var(--muted-foreground)]">
                  {animatedExpressionMode
                    ? localizeUi("ui.ui.spritegenerationmodal.addsAFlatTransparentFriendlyBackgroundInstructionToThe")
                    : localizeUi(
                        "ui.ui.spritegenerationmodal.usesNativeTransparencyWhenAvailableOtherwiseMarinaraChoosesA",
                      )}
                </span>
                {!animatedExpressionMode && drawingImageConnection && nativeTransparentPng && (
                  <span className="mt-1 block text-[0.625rem] max-sm:text-[13px] leading-relaxed text-[var(--muted-foreground)]">
                    {localizeUi(
                      drawsTransparency
                        ? "ui.spriteGeneration.transparency.native"
                        : "ui.spriteGeneration.transparency.flatColor",
                    )}
                  </span>
                )}
              </span>
            </label>

            {spriteType === "expressions" && !animatedExpressionMode && (
              <div className="flex items-start gap-3 rounded-lg bg-[var(--secondary)]/60 p-2.5 text-xs text-[var(--foreground)] ring-1 ring-[var(--border)]/60">
                <label className={cn("flex min-w-0 flex-1 items-start gap-3", !decisionReadsPictures && "opacity-50")}>
                  <Checkbox
                    checked={checkExpressions && decisionReadsPictures}
                    disabled={!decisionReadsPictures}
                    onChange={(e) => setCheckExpressions(e.target.checked)}
                    className="mt-0.5 accent-[var(--primary)]"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">
                      {localizeUi("ui.spriteGeneration.checkExpressions.label")}
                    </span>
                    <span className="mt-0.5 block text-[0.625rem] max-sm:text-[13px] leading-relaxed text-[var(--muted-foreground)]">
                      {localizeUi("ui.spriteGeneration.checkExpressions.help")}
                    </span>
                  </span>
                </label>
                {/* Outside the greyed-out label so it can still be opened. */}
                {!decisionReadsPictures && <VisionDecisionHint />}
              </div>
            )}

            {/* Preset and Expression Selection (Expressions mode) */}
            {spriteType === "expressions" && (
              <>
                {/* Expression Preset: in a run of faces, how many go in each picture */}
                {!(faceBatchMode && oneFacePerRequest) && (
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[var(--foreground)]">
                      {faceBatchMode
                        ? localizeUi("ui.spriteGeneration.batch.facesPerPicture")
                        : localizeUi("ui.ui.spritegenerationmodal.expressionCount")}
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {expressionPresetKeys.map((key) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => handlePresetChange(key)}
                          aria-pressed={preset === key}
                          className={cn(
                            "rounded-md px-3 py-1.5 text-xs transition-colors ring-1 max-sm:min-h-11",
                            preset === key
                              ? "bg-[var(--primary)]/15 text-[var(--primary)] ring-[var(--primary)]/40"
                              : "bg-[var(--secondary)] text-[var(--muted-foreground)] ring-[var(--border)] hover:ring-[var(--primary)]/20",
                          )}
                        >
                          {key}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <label className="block text-xs font-medium text-[var(--foreground)]">
                      {localizeUi("ui.ui.spritegenerationmodal.expressionsSelected", {
                        count: selectedExpressions.length,
                      })}
                    </label>
                    {faceBatchMode && (
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { faces: expressionChoices ?? [], label: localizeUi("ui.spriteGeneration.batch.allFaces") },
                          ...(mainFaces
                            ? [{ faces: mainFaces, label: localizeUi("ui.spriteGeneration.batch.mainFaces") }]
                            : []),
                          ...(missingFaces
                            ? [{ faces: missingFaces, label: localizeUi("ui.spriteGeneration.batch.missingFaces") }]
                            : []),
                        ].map(({ faces, label }) => (
                          <button
                            key={label}
                            type="button"
                            disabled={!faces.length}
                            onClick={() => setSelectedExpressions([...faces])}
                            className="rounded-md px-2 py-0.5 text-[0.6875rem] max-sm:text-[13px] text-[var(--muted-foreground)] ring-1 ring-[var(--border)] transition-colors hover:text-[var(--foreground)] hover:ring-[var(--primary)]/30 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {faceBatchMode && savedFacesStatus && (
                    <p className="mb-1.5 text-[0.625rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
                      {savedFacesStatus}
                    </p>
                  )}
                  <div className="space-y-2.5">
                    {(expressionGroups ?? [expressionChoices ?? ALL_EXPRESSIONS]).map((group) => (
                      <div key={group[0]} className="flex flex-wrap gap-1.5">
                        {group.map((expr, index) => (
                          <button
                            key={expr}
                            type="button"
                            onClick={() => toggleExpression(expr)}
                            aria-pressed={selectedExpressions.includes(expr)}
                            className={cn(
                              "rounded-md px-2.5 py-1 text-[0.6875rem] max-sm:min-h-11 max-sm:text-[13px] capitalize transition-colors",
                              expressionGroups && index === 0 && "font-semibold",
                              selectedExpressions.includes(expr)
                                ? "bg-[var(--primary)]/20 text-[var(--primary)] ring-1 ring-[var(--primary)]/40"
                                : "bg-[var(--secondary)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
                            )}
                          >
                            {expr}
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                  <p className="mt-1 text-[0.625rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
                    {faceBatchMode
                      ? localizeUi("ui.spriteGeneration.batch.summary", {
                          count: cappedSelectedExpressions.length,
                          pictures: localizeUi("ui.spriteGeneration.batch.pictureCount", {
                            count: faceBatches.length,
                          }),
                        })
                      : singleImageMode
                        ? localizeUi("ui.ui.spritegenerationmodal.generateOnePortraitSpritePickTheExpressionYouWant")
                        : localizeUi("ui.ui.spritegenerationmodal.selectExactlyValue1ExpressionsForAValue2Value3Grid", {
                            value1: selectedTargetCount,
                            value2: EXPRESSION_PRESETS[preset].cols,
                            value3: EXPRESSION_PRESETS[preset].rows,
                          })}
                    {imageRequestCount > 1 && (
                      <> {localizeUi("ui.spriteGeneration.requests.count", { count: imageRequestCount })}</>
                    )}
                  </p>
                </div>
              </>
            )}

            {/* Full-body options */}
            {spriteType === "full-body" && (
              <>
                {existingPortraitExpressions.length > 0 && (
                  <label className="flex items-start gap-3 rounded-lg bg-[var(--secondary)]/60 p-2.5 text-xs text-[var(--foreground)] ring-1 ring-[var(--border)]/60">
                    <Checkbox
                      checked={matchExistingExpressions}
                      onChange={(e) => setMatchExistingExpressions(e.target.checked)}
                      className="mt-0.5 accent-[var(--primary)]"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">
                        {localizeUi("ui.ui.spritegenerationmodal.matchExistingExpressionSprites")}
                      </span>
                      <span className="mt-0.5 block text-[0.625rem] max-sm:text-[13px] leading-relaxed text-[var(--muted-foreground)]">
                        {localizeUi("ui.ui.spritegenerationmodal.generatesIdleFullBodySpritesNamedAfterThePortrait")}
                      </span>
                    </span>
                  </label>
                )}

                {fullBodyExpressionMode && (
                  <div className="rounded-lg bg-[var(--secondary)]/60 p-2.5 ring-1 ring-[var(--border)]/60">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[var(--foreground)]">
                        {localizeUi("ui.ui.spritegenerationmodal.matchedExpressions")}
                        {matchedFullBodyExpressions.length})
                      </span>
                      <span className="text-[0.625rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
                        {localizeUi("ui.spriteGeneration.matched.requestCount", {
                          value1: matchedFullBodyBatches.length,
                        })}
                      </span>
                      {existingPortraitExpressions.length > matchedPortraitExpressionCount && (
                        <span className="text-[0.625rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
                          {localizeUi("ui.ui.spritegenerationmodal.first")} {MATCHED_FULL_BODY_EXPRESSION_LIMIT}{" "}
                          {localizeUi("ui.ui.spritegenerationmodal.used")}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {matchedFullBodyExpressions.map((expr) => (
                        <span
                          key={expr}
                          className="rounded-full bg-[var(--primary)]/15 px-2.5 py-1 text-[0.6875rem] max-sm:min-h-11 max-sm:text-[13px] text-[var(--primary)] ring-1 ring-[var(--primary)]/30"
                        >
                          {expr.replace(/_/g, " ")}
                        </span>
                      ))}
                    </div>
                    <p className="mt-2 text-[0.625rem] max-sm:text-[13px] leading-relaxed text-[var(--muted-foreground)]">
                      {localizeUi("ui.spriteGeneration.matched.referenceFlow")}
                    </p>
                  </div>
                )}

                {!fullBodyExpressionMode && (
                  <>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[var(--foreground)]">
                        {localizeUi("ui.ui.spritegenerationmodal.poseCount")}
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {(Object.keys(EXPRESSION_PRESETS) as PresetKey[]).map((key) => (
                          <button
                            key={key}
                            type="button"
                            onClick={() => handlePresetChange(key)}
                            aria-pressed={preset === key}
                            className={cn(
                              "rounded-md px-3 py-1.5 text-xs transition-colors ring-1 max-sm:min-h-11",
                              preset === key
                                ? "bg-[var(--primary)]/15 text-[var(--primary)] ring-[var(--primary)]/40"
                                : "bg-[var(--secondary)] text-[var(--muted-foreground)] ring-[var(--border)] hover:ring-[var(--primary)]/20",
                            )}
                          >
                            {key}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[var(--foreground)]">
                        {localizeUi("ui.ui.spritegenerationmodal.posesSelected", { count: selectedExpressions.length })}
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {ALL_FULL_BODY_POSES.map((pose) => (
                          <button
                            key={pose}
                            type="button"
                            onClick={() => toggleExpression(pose)}
                            aria-pressed={selectedExpressions.includes(pose)}
                            className={cn(
                              "rounded-md px-2.5 py-1 text-[0.6875rem] max-sm:min-h-11 max-sm:text-[13px] capitalize transition-colors",
                              selectedExpressions.includes(pose)
                                ? "bg-[var(--primary)]/20 text-[var(--primary)] ring-1 ring-[var(--primary)]/40"
                                : "bg-[var(--secondary)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
                            )}
                          >
                            {pose.replace(/_/g, " ")}
                          </button>
                        ))}
                      </div>
                      <p className="mt-1 text-[0.625rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
                        {singleImageMode
                          ? localizeUi("ui.ui.spritegenerationmodal.generateOneFullBodyPoseImagePickThePose")
                          : localizeUi("ui.ui.spritegenerationmodal.selectExactlyValue1GeneralPosesForAValue2Value3", {
                              value1: selectedTargetCount,
                              value2: EXPRESSION_PRESETS[preset].cols,
                              value3: EXPRESSION_PRESETS[preset].rows,
                            })}
                      </p>
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        )}

        {/* Step 1: Generating */}
        {step === 1 && (
          <div className="flex flex-col items-center gap-4 py-12">
            <Spinner size="lg" className="text-[var(--primary)] h-[2rem] w-[2rem]" />
            <div className="text-center">
              <p className="text-sm font-medium">
                {animatedExpressionMode
                  ? localizeUi("ui.ui.spritegenerationmodal.generatingAnimatedPortraitGifs")
                  : fullBodyExpressionMode
                    ? localizeUi("ui.ui.spritegenerationmodal.generatingMatchedFullBodyBatches")
                    : spriteType === "full-body"
                      ? singleImageMode
                        ? localizeUi("ui.ui.spritegenerationmodal.generatingFullBodyPose")
                        : localizeUi("ui.ui.spritegenerationmodal.generatingFullBodyPoseSheet")
                      : singleImageMode
                        ? localizeUi("ui.ui.spritegenerationmodal.generatingPortraitSprite")
                        : localizeUi("ui.ui.spritegenerationmodal.generatingExpressionSheet")}
              </p>
              {generationProgress && <p className="mt-1 text-xs text-[var(--primary)]">{generationProgress}</p>}
              <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                {animatedExpressionMode
                  ? localizeUi("ui.ui.spritegenerationmodal.eachExpressionBecomesAShortVideoFirstThenMarinara")
                  : fullBodyExpressionMode
                    ? localizeUi("ui.spriteGeneration.matched.automaticRetry")
                    : faceBatches.length > 1
                      ? localizeUi("ui.spriteGeneration.batch.automaticRetry")
                      : spriteType === "full-body"
                        ? singleImageMode
                          ? localizeUi("ui.ui.spritegenerationmodal.thisMayTake3060SecondsDependingOnThe")
                          : localizeUi("ui.ui.spritegenerationmodal.thisMayTake3060SecondsDependingOnThe_d8728f7")
                        : localizeUi("ui.ui.spritegenerationmodal.thisMayTake3060SecondsDependingOnThe")}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCancelGeneration}
              className="rounded-lg px-3 py-1.5 text-xs text-[var(--muted-foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--secondary)] hover:text-[var(--foreground)]"
            >
              {localizeUi("ui.ui.spritegenerationmodal.stopGenerating")}
            </button>
          </div>
        )}

        {/* Neutral full-body approval gate */}
        {step === 2 && neutralFullBodyCandidate && (
          <div className="space-y-4">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-[var(--foreground)]">
                {localizeUi("ui.spriteGeneration.neutral.reviewTitle")}
              </h3>
              <p className="max-w-[70ch] text-xs leading-relaxed text-[var(--muted-foreground)]">
                {localizeUi("ui.spriteGeneration.neutral.reviewDescription")}
              </p>
            </div>

            <div className="mx-auto w-full max-w-sm overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--secondary)]/60 p-3">
              <div className="mx-auto aspect-[2/3] max-h-[56vh] overflow-hidden rounded-lg bg-[var(--background)] ring-1 ring-[var(--border)]">
                <img
                  src={neutralFullBodyCandidate.dataUrl}
                  alt={localizeUi("ui.spriteGeneration.neutral.previewAlt")}
                  className="h-full w-full object-contain"
                />
              </div>
            </div>
          </div>
        )}

        {/* Step 2: Preview & Label */}
        {step === 2 && !neutralFullBodyCandidate && (
          <div className="space-y-4">
            {error && (
              <div className="rounded-lg bg-[var(--destructive)]/10 px-3 py-2 text-xs text-[var(--destructive)]">
                {error}
              </div>
            )}
            {failedBatch && (
              <div className="rounded-lg bg-[var(--secondary)]/60 p-3 ring-1 ring-[var(--border)]/70">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  {/* On a phone the text keeps the width and the buttons wrap below it. */}
                  <div className="min-w-0 flex-1 basis-60">
                    <p className="text-xs font-medium text-[var(--foreground)]">
                      {faceBatchMode
                        ? localizeUi("ui.spriteGeneration.batch.paused", {
                            current: failedBatch.batchIndex + 1,
                            total: failedBatch.batches.length,
                          })
                        : localizeUi("ui.spriteGeneration.matched.paused", {
                            value1: failedBatch.batchIndex + 1,
                            value2: failedBatch.batches.length,
                          })}
                    </p>
                    <p className="mt-1 text-[0.625rem] max-sm:text-[13px] leading-relaxed text-[var(--muted-foreground)]">
                      {(failedBatch.batches[failedBatch.batchIndex] ?? [])
                        .map((expr) => expr.replace(/_/g, " "))
                        .join(", ")}
                    </p>
                    <p className="mt-1 text-[0.625rem] max-sm:text-[13px] leading-relaxed text-[var(--muted-foreground)]">
                      {faceBatchMode
                        ? localizeUi("ui.spriteGeneration.batch.retryHelp")
                        : localizeUi("ui.spriteGeneration.matched.retryHelp")}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {faceBatchMode && (
                      <button
                        type="button"
                        onClick={handleReviewFailedBatch}
                        disabled={spriteGenerationUnavailable || !effectiveConnectionId || failedBatchReview !== null}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--background)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] disabled:opacity-50"
                      >
                        {failedBatchReview === "loading" ? <Spinner size="sm" /> : <Pencil size={13} />}
                        {localizeUi("ui.spriteGeneration.batch.reviewPrompt")}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleRetryFailedBatch}
                      disabled={spriteGenerationUnavailable || !effectiveConnectionId || failedBatchReview !== null}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:opacity-90 disabled:opacity-50"
                    >
                      <RotateCcw size={13} />
                      {faceBatchMode
                        ? localizeUi("ui.spriteGeneration.batch.retry")
                        : localizeUi("ui.spriteGeneration.matched.retry")}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Full sheet preview (collapsed) */}
            {generatedSheets.length > 0 && (
              <details className="group">
                <summary className="cursor-pointer text-xs text-[var(--muted-foreground)] hover:text-[var(--foreground)]">
                  {generatedSheets.length > 1
                    ? localizeUi("ui.ui.spritegenerationmodal.viewBatchSheets", {
                        count: generatedSheets.length,
                      })
                    : singleImageMode
                      ? localizeUi("ui.ui.spritegenerationmodal.viewGeneratedSourceImage")
                      : localizeUi("ui.ui.spritegenerationmodal.viewFullGeneratedSheet")}
                </summary>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {generatedSheets.map((sheet) => (
                    <figure key={sheet.id} className="space-y-1">
                      <img
                        src={sheet.dataUrl}
                        alt={sheet.label}
                        className="w-full rounded-lg ring-1 ring-[var(--border)]"
                      />
                      <figcaption className="text-[0.625rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
                        {sheet.label} · {sheet.grid.cols}×{sheet.grid.rows}
                      </figcaption>
                    </figure>
                  ))}
                </div>
              </details>
            )}

            {canAdjustSlices && !singleImageMode && (
              <div className="rounded-lg bg-[var(--secondary)]/60 p-2.5 ring-1 ring-[var(--border)]/60">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-medium text-[var(--foreground)]">
                    {localizeUi("ui.ui.spritegenerationmodal.adjustSlice")}
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleResetSliceAdjustments}
                      disabled={sliceApplying}
                      className="rounded-lg px-2.5 py-1 text-[0.6875rem] max-sm:text-[13px] text-[var(--muted-foreground)] ring-1 ring-[var(--border)] transition-colors hover:text-[var(--foreground)] disabled:opacity-50"
                    >
                      {localizeUi("ui.characters.charactercliptrimmodal.reset")}
                    </button>
                    <button
                      type="button"
                      onClick={handleApplySliceAdjustments}
                      disabled={sliceApplying}
                      className="rounded-lg bg-[var(--primary)] px-2.5 py-1 text-[0.6875rem] max-sm:text-[13px] font-medium text-white transition-colors hover:opacity-90 disabled:opacity-50"
                    >
                      {sliceApplying
                        ? localizeUi("ui.ui.spritegenerationmodal.applying")
                        : localizeUi("ui.ui.spritegenerationmodal.applySlice")}
                    </button>
                  </div>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {SLICE_GRID_CONTROLS.map(({ key, label, min, max, step, centered }) => (
                    <label
                      key={key}
                      className="flex items-center gap-2 text-[0.6875rem] max-sm:text-[13px] text-[var(--muted-foreground)]"
                    >
                      <span className="w-28 shrink-0 text-[var(--foreground)]">{localizeUi(label)}</span>
                      <Slider
                        min={min}
                        max={max}
                        step={step}
                        value={sliceAdjustments[key]}
                        onChange={(value) => handleSliceAdjustmentChange(key, value)}
                        className={cn("min-w-0 flex-1", centered && "mari-range-centered")}
                      />
                      <span className="w-12 text-right tabular-nums">{sliceAdjustments[key].toFixed(1)}%</span>
                    </label>
                  ))}
                </div>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {SLICE_EDGE_CONTROLS.map(({ key, label, min, max, step }) => (
                    <label
                      key={key}
                      className="flex items-center gap-2 text-[0.6875rem] max-sm:text-[13px] text-[var(--muted-foreground)]"
                    >
                      <span className="w-28 shrink-0 text-[var(--foreground)]">{localizeUi(label)}</span>
                      <Slider
                        min={min}
                        max={max}
                        step={step}
                        value={sliceAdjustments[key]}
                        onChange={(value) => handleSliceAdjustmentChange(key, value)}
                        className="min-w-0 flex-1"
                      />
                      <span className="w-12 text-right tabular-nums">{sliceAdjustments[key].toFixed(1)}%</span>
                    </label>
                  ))}
                </div>
                {(sliceAdjustments.rowCuts.length > 0 || sliceAdjustments.colCuts.length > 0) && (
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {sliceAdjustments.rowCuts.map((value, index) => (
                      <label
                        key={`row-cut-${index}`}
                        className="flex items-center gap-2 text-[0.6875rem] max-sm:text-[13px] text-[var(--muted-foreground)]"
                      >
                        <span className="w-28 shrink-0 text-[var(--foreground)]">
                          {localizeUi("ui.ui.spritegenerationmodal.rowCut")} {index + 1}
                        </span>
                        <Slider
                          min={-12}
                          max={12}
                          step={0.1}
                          value={value}
                          onChange={(next) => handleSliceCutChange("rowCuts", index, next)}
                          className="mari-range-centered min-w-0 flex-1"
                        />
                        <span className="w-12 text-right tabular-nums">{value.toFixed(1)}%</span>
                      </label>
                    ))}
                    {sliceAdjustments.colCuts.map((value, index) => (
                      <label
                        key={`col-cut-${index}`}
                        className="flex items-center gap-2 text-[0.6875rem] max-sm:text-[13px] text-[var(--muted-foreground)]"
                      >
                        <span className="w-28 shrink-0 text-[var(--foreground)]">
                          {localizeUi("ui.ui.spritegenerationmodal.columnCut")} {index + 1}
                        </span>
                        <Slider
                          min={-12}
                          max={12}
                          step={0.1}
                          value={value}
                          onChange={(next) => handleSliceCutChange("colCuts", index, next)}
                          className="mari-range-centered min-w-0 flex-1"
                        />
                        <span className="w-12 text-right tabular-nums">{value.toFixed(1)}%</span>
                      </label>
                    ))}
                  </div>
                )}
                <p className="mt-2 text-[0.625rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
                  {localizeUi("ui.ui.spritegenerationmodal.sliceAgainHelp", { count: generatedSheets.length })}
                </p>
              </div>
            )}

            {/* Cell grid */}
            <div>
              {animatedExpressionMode ? (
                <div className="mb-3 rounded-lg bg-[var(--secondary)]/60 p-2.5 text-xs text-[var(--muted-foreground)] ring-1 ring-[var(--border)]/60">
                  {localizeUi("ui.ui.spritegenerationmodal.animatedPortraitSpritesAreSavedAsLoopingGifsStatic")}
                </div>
              ) : (
                <div className="mb-3 rounded-lg bg-[var(--secondary)]/60 p-2.5">
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-2 text-xs text-[var(--foreground)]">
                      <Checkbox
                        checked={noBackground}
                        onChange={(e) => {
                          const enabled = e.target.checked;
                          setNoBackground(enabled);
                          if (!enabled) {
                            handleUseOriginal();
                          }
                        }}
                        className="accent-[var(--primary)]"
                      />
                      {localizeUi("ui.ui.spritegenerationmodal.transparentBackground")}
                    </label>
                    {noBackground && (
                      <>
                        <div className="flex min-w-52 flex-1 items-center gap-2">
                          <span className="whitespace-nowrap text-[0.6875rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
                            {localizeUi("ui.characters.spritestab.soft")}
                          </span>
                          <Slider
                            min={0}
                            max={100}
                            step={1}
                            value={cleanupStrength}
                            onChange={setCleanupStrength}
                            className="w-full"
                          />
                          <span className="whitespace-nowrap text-[0.6875rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
                            {localizeUi("ui.characters.spritestab.aggressive")}
                          </span>
                        </div>
                        <span className="text-[0.6875rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
                          {cleanupStrength}
                        </span>
                        <button
                          onClick={handleApplyCleanup}
                          disabled={cleanupApplying || cells.length === 0}
                          className="rounded-lg bg-[var(--primary)] px-2.5 py-1 text-[0.6875rem] max-sm:text-[13px] font-medium text-white transition-colors hover:opacity-90 disabled:opacity-50"
                          title={localizeUi("ui.ui.spritegenerationmodal.rerunAutomaticMatteCleanup")}
                        >
                          {cleanupApplying
                            ? localizeUi("ui.ui.spritegenerationmodal.applying")
                            : cleanupApplied && opaqueCellCount === 0
                              ? localizeUi("ui.ui.spritegenerationmodal.reapplyCleanup")
                              : localizeUi("ui.ui.spritewandcleanupeditor.applyCleanup")}
                        </button>
                        {cleanupApplied && (
                          <button
                            onClick={handleUseOriginal}
                            disabled={cleanupApplying}
                            className="rounded-lg px-2.5 py-1 text-[0.6875rem] max-sm:text-[13px] text-[var(--muted-foreground)] ring-1 ring-[var(--border)] transition-colors hover:text-[var(--foreground)]"
                          >
                            {localizeUi("ui.ui.spritegenerationmodal.useOriginal")}
                          </button>
                        )}
                      </>
                    )}
                  </div>
                  <p className="mt-1 text-[0.625rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
                    {localizeUi("ui.ui.spritegenerationmodal.cleanupIsAppliedAfterGenerationWhenEnabledItPreserves")}
                  </p>
                  {noBackground && opaqueCellCount > 0 && (
                    <p
                      role="status"
                      className="mt-2 rounded-md bg-amber-500/10 px-2 py-1.5 text-[0.6875rem] max-sm:text-[13px] leading-relaxed text-[var(--foreground)] ring-1 ring-amber-500/30"
                    >
                      {localizeUi("ui.spriteGeneration.transparency.opaqueResult", { count: opaqueCellCount })}
                    </p>
                  )}
                </div>
              )}
              {!animatedExpressionMode && activeFrameCell && (
                <div className="mb-3 rounded-lg border border-[var(--border)] bg-[var(--secondary)]/50 p-3">
                  <div className="flex items-start gap-3 max-sm:flex-col">
                    <div className="aspect-square w-32 shrink-0 overflow-hidden rounded-lg bg-[var(--background)] ring-1 ring-[var(--border)] max-sm:w-full">
                      <img
                        src={framePreviewUrl ?? activeFrameCell.dataUrl}
                        alt={activeFrameCell.expression}
                        className="h-full w-full object-contain"
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-medium text-[var(--foreground)]">
                          <Crop size={14} className="shrink-0 text-[var(--primary)]" />
                          <span className="truncate capitalize">
                            {localizeUi("ui.characters.spritestab.frame")} {activeFrameCell.expression}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={handleCloseCellFrame}
                          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                          aria-label={localizeUi("ui.ui.spriteframeeditor.closeFrameEditor")}
                          title={localizeUi("capabilities.actions.close")}
                        >
                          <X size={14} />
                        </button>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {SPRITE_FRAME_CONTROLS.map(({ key, label }) => (
                          <label key={key} className="flex items-center gap-2 text-[0.6875rem] max-sm:text-[13px]">
                            <span className="w-12 shrink-0 text-[var(--foreground)]">{localizeUi(label)}</span>
                            <Slider
                              min={0}
                              max={80}
                              step={0.5}
                              value={frameAdjustments[key]}
                              onChange={(value) => handleFrameAdjustmentChange(key, value)}
                              className="min-w-0 flex-1"
                            />
                            <span className="w-12 text-right tabular-nums text-[var(--muted-foreground)]">
                              {frameAdjustments[key].toFixed(1)}%
                            </span>
                          </label>
                        ))}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setFrameAdjustments(DEFAULT_SPRITE_FRAME_ADJUSTMENTS)}
                          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[0.6875rem] max-sm:text-[13px] text-[var(--muted-foreground)] ring-1 ring-[var(--border)] transition-colors hover:text-[var(--foreground)]"
                        >
                          <RotateCcw size={12} />
                          {localizeUi("ui.characters.charactercliptrimmodal.reset")}
                        </button>
                        <button
                          type="button"
                          onClick={handleApplyCellFrame}
                          disabled={frameApplying}
                          className="inline-flex items-center gap-1 rounded-lg bg-[var(--primary)] px-2.5 py-1 text-[0.6875rem] max-sm:text-[13px] font-medium text-white transition-colors hover:opacity-90 disabled:opacity-50"
                        >
                          {frameApplying ? <Spinner size="sm" /> : <Crop size={12} />}
                          {localizeUi("ui.ui.spriteframeeditor.applyFrame")}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
              <label className="mb-2 block text-xs font-medium text-[var(--foreground)]">
                {localizeUi("ui.ui.spritegenerationmodal.reviewLabel")}{" "}
                {animatedExpressionMode
                  ? localizeUi("ui.ui.spritegenerationmodal.animatedPortraits")
                  : fullBodyExpressionMode
                    ? localizeUi("ui.ui.spritegenerationmodal.fullBodyExpressions")
                    : spriteType === "full-body"
                      ? localizeUi("ui.ui.spritegenerationmodal.poses_bcddeb2")
                      : localizeUi("editor.tabs.sprites")}{" "}
                ({localizeUi("ui.selection.selectedCount", { count: selectedCount })})
              </label>
              <p className="mb-3 text-[0.625rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
                {localizeUi("ui.ui.spritegenerationmodal.clickAnItemToToggleSelectionAssignOrEdit")}
              </p>
              <datalist id={assignmentListId}>
                {assignmentOptions.map((option) => (
                  <option key={option} value={option} />
                ))}
              </datalist>
              <div
                className="grid gap-3"
                style={{
                  gridTemplateColumns: `repeat(${previewColumnCount}, 1fr)`,
                }}
              >
                {cells.map((cell, i) => {
                  return (
                    <div
                      key={i}
                      className={cn(
                        "group relative overflow-hidden rounded-xl border-2 transition-all",
                        cell.selected ? "border-[var(--primary)] shadow-md" : "border-[var(--border)] opacity-50",
                      )}
                    >
                      <button onClick={() => handleCellToggle(i)} className="block w-full">
                        <div className="aspect-square bg-[var(--secondary)]">
                          <img src={cell.dataUrl} alt={cell.expression} className="h-full w-full object-contain" />
                        </div>
                      </button>

                      {cell.mismatch && (
                        <div
                          className="absolute left-1.5 top-1.5 flex h-5 items-center gap-1 rounded-full bg-amber-500/90 px-1.5 text-[0.625rem] font-medium text-black"
                          title={localizeUi("ui.spriteGeneration.checkExpressions.mismatch", {
                            expression: cell.expression.replace(/_/g, " "),
                          })}
                          aria-label={localizeUi("ui.spriteGeneration.checkExpressions.mismatch", {
                            expression: cell.expression.replace(/_/g, " "),
                          })}
                        >
                          <AlertTriangle size={11} />
                          {localizeUi("ui.spriteGeneration.checkExpressions.badge")}
                        </div>
                      )}

                      {/* Selected indicator */}
                      <div
                        className={cn(
                          "absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full transition-colors",
                          cell.selected ? "bg-[var(--primary)] text-white" : "bg-black/40 text-white/60",
                        )}
                      >
                        {cell.selected ? <Check size={12} /> : <X size={12} />}
                      </div>

                      <div className="space-y-1.5 p-1.5">
                        {/* One field: type a name, or pick a listed expression (a dropdown beside it showed the
                            same name twice, "Neutral" and "neutral"). */}
                        <input
                          value={cell.expression}
                          list={assignmentListId}
                          onChange={(e) => handleCellRename(i, e.target.value)}
                          onBlur={() => handleCellRenameBlur(i)}
                          className="w-full rounded bg-[var(--secondary)] px-2 py-1 text-center text-[0.6875rem] max-sm:text-[13px] text-[var(--foreground)] outline-none focus:ring-1 focus:ring-[var(--primary)]/40"
                          aria-label={localizeUi("ui.ui.spritegenerationmodal.assignExpressionForSpriteValue1", {
                            value1: i + 1,
                          })}
                        />
                        {!animatedExpressionMode && (
                          <div className="flex justify-center">
                            <button
                              type="button"
                              onClick={() => handleOpenCellFrame(i)}
                              className={cn(
                                "inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--muted-foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]",
                                activeFrameIndex === i &&
                                  "bg-[var(--primary)] text-white ring-[var(--primary)] hover:bg-[var(--primary)] hover:text-white",
                              )}
                              aria-label={localizeUi("ui.ui.spritegenerationmodal.frameValue1", {
                                value1: cell.expression,
                              })}
                              title={localizeUi("ui.ui.spritegenerationmodal.frameSprite")}
                            >
                              <Crop size={13} />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
        {footer && (
          <div className="flex flex-row-reverse flex-wrap items-center justify-start gap-2 border-t border-[var(--border)] pt-3 max-sm:flex-col max-sm:items-stretch max-sm:[&>button]:min-h-12 max-sm:[&>button]:justify-center">
            {footer}
          </div>
        )}
      </div>
    </section>
  );
}
