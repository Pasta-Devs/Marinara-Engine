import type { CardFieldAlternative } from "../schemas/card-field-alternative.schema.js";
import type { WardrobeItem } from "../schemas/wardrobe.schema.js";
import type {
  CharacterTrackerCustomFieldDefault,
  CombatIconChoice,
  ConvoBehaviorConfig,
  RPGStatsConfig,
} from "./character.js";
import type { AvatarCrop } from "./avatar-crop.js";

/** A user persona (the player's character/identity). */
export interface Persona {
  cardFieldAlternatives?: CardFieldAlternative[];
  wardrobe?: { items: WardrobeItem[] };
  id: string;
  name: string;
  /** Short comment shown under the name (for disambiguation) */
  comment: string;
  /** Creator/author of this persona card. */
  creator: string;
  /** Human-visible persona card version string. */
  personaVersion: string;
  /** Retain prior card revisions and automatically advance personaVersion on edits. */
  versioningEnabled: boolean;
  /** Private notes about intended use, quirks, or recommended settings. */
  creatorNotes: string;
  /** Optional pronunciation override used when this persona name is sent to TTS. */
  phoneticName?: string;
  /** Metadata synopsis for library previews. Not sent to the model. */
  summary?: string;
  /** Sample exchanges teaching the persona's voice. */
  mes_example?: string;
  description: string;
  personality: string;
  scenario: string;
  backstory: string;
  appearance: string;
  /** The card minus its private parts, for prompts about others. Never in the persona's own card. */
  publicFace?: string;
  /** Marinara Engine: use `imageAppearance` instead of `appearance` in image prompts. */
  imageAppearanceEnabled?: boolean;
  /** Marinara Engine: appearance text used for image prompts when the override is enabled. */
  imageAppearance?: string;
  /** Marinara Engine: negative image tags used while the image tags checkmark is on. */
  imageNegativeTags?: string;
  /** Avatar image path */
  avatarPath: string | null;
  /** Persona gallery image selected as the optional character sheet. */
  characterSheetImageId?: string | null;
  /** Prefer the selected character sheet over the avatar for likeness references. */
  useCharacterSheetAsReference?: boolean;
  /** Avatar crop settings for the circle avatar. Accepts both the current
   *  source-rectangle shape and the legacy zoom+offset shape (kept readable so
   *  previously saved crops display unchanged until the user re-edits). */
  avatarCrop?: AvatarCrop | null;
  /** @deprecated Inert legacy flag. Personas are selected explicitly per chat. */
  isActive: boolean;
  /** Name display color/gradient (CSS value) */
  nameColor: string;
  /** Dialogue highlight color — quoted text bold + colored */
  dialogueColor: string;
  /** Chat bubble / dialogue box background color */
  boxColor: string;
  /** Tracker card color source + optional custom palette. */
  trackerCardColors: TrackerCardColorConfig;
  /** Persona status bars configuration (Satiety, Energy, etc.) */
  personaStats?: PersonaStatsConfig;
  /** The Persona Stats custom fields the card starts with (#11940). */
  trackerCustomFieldDefaults?: CharacterTrackerCustomFieldDefault[];
  /** Tags for organizing personas */
  tags: string[];
  /** Saved Conversation mode activity/status text options for this persona */
  savedStatusOptions: string[];
  /** Other names the persona answers to; they get the persona's name color in chat prose. */
  nameAliases: string[];
  /** Conversation mode ONLY: display name shown as the user's sender label in Convo. */
  convoDisplayName?: string;
  /** Conversation mode ONLY: public "about me" profile (cross-chat default). */
  aboutMe?: string;
  /** Conversation mode ONLY: behavior directive + insertion strategy for the persona. */
  convoBehavior?: ConvoBehaviorConfig;
  createdAt: string;
  updatedAt: string;
}

export type TrackerCardColorMode = "default" | "chat" | "custom";
export type TrackerCardPortraitStageBackground = "ambient" | "spotlight" | "soft" | "plain";

export interface TrackerCardColorConfig {
  mode?: TrackerCardColorMode;
  /** Authored tracker stat icons. Kept outside semantic stat/prompt data. */
  statIcons?: import("../constants/stat-icons.js").TrackerStatIconAssignment[];
  /** Whether the Display channel is allowed to contribute paint. */
  displayEnabled?: boolean;
  /** Tracker card display color/gradient. */
  nameColor?: string;
  /** Tracker card display paint opacity, 0-100. */
  nameColorOpacity?: number;
  /** Whether the Accent channel is allowed to contribute paint. */
  accentEnabled?: boolean;
  /** Tracker card dialogue/accent color. */
  dialogueColor?: string;
  /** Tracker card dialogue/accent paint opacity, 0-100. */
  dialogueColorOpacity?: number;
  /** Whether the Surface channel is allowed to contribute paint. */
  surfaceEnabled?: boolean;
  /** Tracker card surface tint color. */
  boxColor?: string;
  /** Tracker card surface paint opacity, 0-100. */
  boxColorOpacity?: number;
  /** Deprecated: old tracker material tint control. */
  tintIntensity?: number;
  /** Tracker card material brightness, 0 = nearly black, 50 = unchanged, 100 = nearly white. */
  materialBrightness?: number;
  /** How strongly selected colors affect glows, borders, and hairlines, 0-100. */
  glowIntensity?: number;
  /** How much neutral readability veil sits over the card, 0-100. */
  contrastIntensity?: number;
  /** Portrait stage background treatment behind transparent sprites. */
  portraitStageBackground?: TrackerCardPortraitStageBackground;
  /** Tracker portrait horizontal focus, 0 = left, 100 = right. */
  portraitFocusX?: number;
  /** Tracker portrait vertical focus, 0 = top, 100 = bottom; expression sprites may exceed 100 to dip below the frame. */
  portraitFocusY?: number;
  /** Tracker portrait zoom multiplier. */
  portraitZoom?: number;
}

/** Which end of a status bar is the bad one. Missing means `low_bad`. */
export type PersonaStatBarDirection = "low_bad" | "high_bad" | "neutral";

/** One stretch of a status bar: what a value from `min` to `max` means. */
export interface PersonaStatRange {
  min: number;
  max: number;
  label: string;
  /** The bar's fill while the value is in this range. */
  color?: string;
  /** What the story's model reads while the value is in this range. Macros run each time a prompt is built. */
  effect?: string;
}

/** A single persona status bar definition. Only name, value, max and color are ever copied into a chat's tracker. */
export interface PersonaStatBar {
  name: string;
  value: number;
  max: number;
  /** Hex color for the stat bar */
  color: string;
  /** The lowest value. Missing means 0. */
  min?: number;
  direction?: PersonaStatBarDirection;
  /** How the bar is to be tracked. Only the Persona Stats agent reads it. */
  trackingNote?: string;
  /** What the values mean. The first range that holds the value counts. */
  ranges?: PersonaStatRange[];
}

/** Configuration for persona status bars (needs/physical state). */
export interface PersonaStatsConfig {
  /** Whether persona stat tracking is enabled */
  enabled: boolean;
  /** The stat bars to track */
  bars: PersonaStatBar[];
  /** Optional Game mode RPG stats stored alongside the persona status bars. */
  rpgStats?: RPGStatsConfig;
  /** The picture on the persona's fight token. Missing means the avatar. */
  combatIcon?: CombatIconChoice;
  /** Starting builds for Game Mode rulesets, keyed by ruleset id. A game copies the one it needs. */
  rulesetSheets?: Record<string, unknown>;
  /** Classic games: the starting tree and the stats they are strong and weak in (MarinaraCardClassic). */
  classic?: { tree?: string; strong?: string[]; weak?: string };
}
