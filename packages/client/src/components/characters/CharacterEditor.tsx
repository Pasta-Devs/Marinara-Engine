import { scrollBehavior } from "../../lib/reduced-motion";
import { VersionDiffText } from "../cards/VersionDiffText";
import { defaultAvatarCropFor, focusAvatarCrop } from "../../lib/avatar-default-crop";
import { cardGalleryTileSrc } from "../../lib/card-gallery-tile-src";
import { Images as VersionImagesIcon } from "lucide-react";
import { ImageGenerateIcon } from "../ui/image-generate-icon";
import { CardProseSectionHeader as SectionHeader, CardProseTextarea as TextareaTab } from "../cards/CardProse";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import { CARD_IMAGES_SUBSECTIONS, CardImagesTab, SelfieInstructionsField } from "../cards/CardImagesTab";
import { useCardEditorDraft } from "../../hooks/use-card-editor-draft";
import { useCardEditorSave } from "../../hooks/use-card-editor-save";
import { CardEditor } from "../cards/CardEditor";
import { CardFieldsTab, type CardFieldsTabField } from "../cards/CardFieldsTab";
import { useWardrobeSpriteJumps, type CardWardrobeJumps } from "../cards/use-wardrobe-sprite-jumps";
import { CardRpgFields, DEFAULT_RPG_STATS } from "../cards/CardRpgFields";
import { CardColors } from "../cards/CardColors";
import { useCardGallerySelection } from "../cards/use-card-gallery-selection";
import { CardIdentityFields } from "../cards/CardIdentityFields";
import { SpriteImageImport } from "./SpriteImageImport";
import { SpritesInChats } from "./SpritesInChats";
import {
  useSpriteLibrary,
  SpriteLibraryShell,
  SpriteSelection,
  SpriteFolderGrid,
  type SpriteLibraryWardrobe,
  SpriteFolderSelect,
} from "./SpriteLibrary";
// ──────────────────────────────────────────────
// Character Editor — Full-page detail view
// Replaces the chat area when editing a character.
// Sections: Metadata, Card, Convo, Lorebook, Sprites, Gallery, Colors, Voice, Stats, Advanced
// ──────────────────────────────────────────────
import {
  useState,
  useEffect,
  useRef,
  useCallback,
  useId,
  useMemo,
  useEffectEvent,
  useLayoutEffect,
  type ChangeEvent,
  type ReactNode,
  type SyntheticEvent,
} from "react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  useCharacter,
  useCharacters,
  useAllCharacterCatalog,
  useCharacterCatalogTags,
  useUpdateCharacter,
  useGenerateCharacterConvoProfile,
  useUploadAvatar,
  useRemoveAvatar,
  useDeleteCharacter,
  useDuplicateCharacter,
  useCreatePersona,
  useUploadPersonaAvatar,
  useCharacterSprites,
  useImportSpriteFolder,
  spriteLabelForFile,
  useCharacterGalleryImages,
  useCharacterSheetImageUrl,
  useUploadCharacterGalleryImage,
  useBakeCharacterGalleryImages,
  useSetCharacterGalleryImageAsAvatar,
  useTagCharacterGalleryImage,
  useUploadSprite,
  useDeleteSprite,
  useRenameSprite,
  useExportSprites,
  useCleanupSavedSprites,
  useRestoreSpriteCleanupBackup,
  useSpriteCapabilities,
  characterKeys,
  spriteKeys,
  type CharacterCallVideoGenerationInput,
  type CharacterGalleryClip,
  type CharacterGalleryImage,
  type SpriteInfo,
  useCardGalleryClips,
  useCardVersions,
  useDeleteCardGalleryClip,
  useDeleteCardGalleryImage,
  useDeleteCardVersion,
  useGenerateCardCallVideoClips,
  useGenerateCardCustomCallVideoClip,
  useRenameCardVersion,
  useResetCardVersions,
  useRestoreCardVersion,
  useUpdateCardGalleryClipTrim,
  useUploadCardGalleryClip,
  useUploadCardGalleryVideo,
  usePersonaCardRows,
} from "../../hooks/use-characters";
import { ConvoProfileFields } from "./ConvoProfileFields";
import { CharacterGreetingWand } from "./CharacterGreetingWand";
import { ONBOARDING_FIELD_COPY } from "./onboarding-field-copy";
import { CharacterScheduleEditorModal } from "../chat/CharacterScheduleEditorModal";
import {
  getLinkedCharacterNames,
  getOutOfDateLinkPartners,
  readScheduleLinkRoster,
} from "../../lib/character-schedule-links";
import { useUIStore } from "../../stores/ui.store";
import { lorebookKeys, useLorebook, useUpdateLorebook } from "../../hooks/use-lorebooks";
import { useConnections } from "../../hooks/use-connections";
import { useInstalledCapabilityPackages } from "../../hooks/use-capability-packages";
import { RulesetSheetsSection } from "../rulesets/RulesetSheetsSection";
import { CharacterCombatIconSection } from "./GameModeIconSection";
import { showChoiceDialog, showConfirmDialog, showPromptDialog } from "../../lib/app-dialogs";
import {
  cardVersionRowLines,
  COMPARE_CHANGES_ONLY_BY_DEFAULT,
  formatCardVersionTimestamp,
  getCardVersionTitle,
  showsComparedField,
} from "../../lib/card-version-history";
import { dataImageUrlToFile } from "../../lib/data-image-file";
import { galleryCreateSeeds, saveGalleryCreation } from "../../lib/gallery-create-save";
import { omitUnchangedKeys, rebaseForm } from "../../lib/form-rebase";
import { formFieldValue, withFormFieldValue } from "../../lib/mari-editor-fields";
import { MariFieldReview, MariFieldReviewProvider, useMariFieldReview } from "./MariFieldReview";
import { listEmbeddedCardChanges, readCharacterCardData } from "../../lib/character-import";
import { parsePngCharacterCard } from "../../lib/png-parser";
import {
  openSpriteGenerator,
  SpriteGeneratorSlot,
  useSpriteGeneratorOpen,
  useSpriteLibraryReturn,
  type SpriteGeneratorProps,
} from "../ui/SpriteGeneratorHost";
import {
  AvatarGenerationModal,
  type GalleryCreateResult,
  type GeneratedImageMetadata,
} from "../ui/AvatarGenerationModal";
import { AvatarCropWidget, FullImageView } from "../ui/AvatarCropWidget";
import { AvatarReplaceActions } from "../ui/AvatarReplaceActions";
import { EditorAvatarTileActions } from "../ui/EditorAvatarTileActions";
import { CallClipGenerationModal } from "../ui/CallClipGenerationModal";
import { ImageUploadDropzone } from "../ui/ImageUploadDropzone";
import { CustomEmojiTagButton } from "../ui/CustomEmojiTagButton";
import { GalleryCleanUpButton } from "../ui/GalleryCleanUpButton";
import { GalleryDescribeButton } from "../ui/GalleryDescribeButton";
import { useSaveGalleryDescription } from "../../hooks/use-gallery-descriptions";
import { CharacterRegexSection } from "./CharacterRegexSection";
import { CharacterVoicePicker } from "./CharacterVoicePicker";
import { NameAliasesSection } from "../ui/NameAliasesSection";
import {
  ArrowDown,
  ArrowRightLeft,
  ArrowUp,
  User,
  IdCard,
  Settings2,
  Library,
  Camera,
  Copy,
  Trash2,
  Star,
  StarOff,
  Tag,
  X,
  AlertTriangle,
  Image,
  Upload,
  Plus,
  Palette,
  Film,
  Link2,
  Swords,
  Dices,
  Crop,
  ImageDown,
  Download,
  Eraser,
  Wand2,
  UserPlus,
  Code2,
  Columns2,
  History,
  RotateCcw,
  Scissors,
  MessageCircleQuestion,
  MessageCircle,
  Pencil,
  Check,
  Volume2,
  Sparkles,
  ChevronUp,
} from "lucide-react";
import { PresetVariablesEditor } from "../presets/PresetVariablesEditor";
import { requestProfessorMariOpen } from "../../lib/professor-mari-open";
import { MariContextChip } from "../chat/MariContextChip";
import { DescriptionSplitDialog } from "./DescriptionSplitDialog";
import { requestMariDescriptionSplit } from "../../lib/description-split-mari";
import {
  GREETING_LIST_MIN,
  parseGreeting,
  parseGreetings,
  setGreetingHeader,
  splitGreetingHeader,
} from "../../lib/character-greetings";
import { GreetingHeaderFields, GreetingListFilter, GreetingRow } from "./CharacterGreetingList";
import { cn, copyToClipboard, generateClientId, getAvatarCropStyle } from "../../lib/utils";
import { tabPlaceKey, useTabPlace } from "../../lib/tab-place";
import {
  applyBakedGreetingImages,
  applyDescriptionSplit,
  DESCRIPTION_SPLIT_VERSION,
  findGreetingImageUrls,
  getCardVariableChipNames,
  readConvoBehaviorInstruction,
  getGreetingVariableChipNames,
  normalizeAvatarCrop,
  readBakedGreetingImages,
  hasBakedGreetingImages,
  restoreBakedGreetingImages,
  splitCharacterDescription,
  bumpCardVersion,
  type DescriptionSplitResult,
  type WeekSchedule,
} from "@marinara-engine/shared";
import { buildCardAssetMarkdown } from "../../lib/card-asset-links";
import { HelpTooltip } from "../ui/HelpTooltip";
import { api } from "../../lib/api-client";
import { downloadSpriteFile } from "../../lib/sprite-download";
import { downloadUrlToDevice, shouldUseIosImageShare } from "../../lib/file-download";
import { EntityImageLightbox } from "../ui/EntityImageLightbox";
import { EntityAvatarLightbox } from "../ui/EntityAvatarLightbox";
import { usePrepareAvatarEdit, type EntityEditableImage } from "../../hooks/use-entity-image-edit";
import type { GalleryImageUploadMetadata } from "../../hooks/use-characters";
import { StatIconPicker } from "../ui/StatIconPicker";
import { MacroTextarea } from "../ui/MacroTextarea";
import { Modal } from "../ui/Modal";
import { useCharacterCardUpdate } from "./useCharacterCardUpdate";
import {
  SHEET_BUTTON_DESTRUCTIVE,
  SHEET_BUTTON_PRIMARY,
  SHEET_BUTTON_QUIET,
  SHEET_BUTTON_SECONDARY,
} from "../ui/neutral-surface-styles";
import { SpriteFrameEditor } from "../ui/SpriteFrameEditor";
import { SpriteWandCleanupEditor } from "../ui/SpriteWandCleanupEditor";
import { ContextMenu, type ContextMenuItem } from "../ui/ContextMenu";
import { CardExportDialog } from "./CardExportDialog";
import { useEditorSections } from "../../hooks/use-editor-sections";
import { useMariCompanionEditor, useMariEditorFields } from "../../hooks/use-mari-editor-fields";
import { useEditorLeaveSave, useEditorSaveVersionShortcut } from "../../hooks/use-editor-leave-save";
import { useMoveCard } from "../../hooks/use-move-card";
import { LazyEditorSection } from "../ui/LazyEditorSection";
import { leaveWithoutSaving } from "../../lib/editor-leave";
import { EditorSectionAnchor, EditorSectionJumps } from "../ui/EditorSectionJumps";
import { SETTINGS_BUTTON_CLASS, SettingsSwitch } from "../panels/settings/SettingControls";
import {
  characterOnboardingSchema,
  findPersonaVariableUses,
  getOnboardingVariables,
  getRelevantOnboardingVariables,
  hasOnboardingContent,
  MAX_CARD_VARIABLES,
  normalizeSpriteExpressionLabel,
  normalizeRpgStatPools,
  ONBOARDING_MAX_QUESTIONS,
  ONBOARDING_PERSONA_FIELDS,
  ONBOARDING_PLAYER_VARIABLE,
  resolveOnboardingPersona,
  resolveOnboardingQuestions,
  withUniqueOnboardingIds,
  validateOnboarding,
  type CharacterCardVersion,
  normalizeCardFieldAlternatives,
  normalizeWardrobeItems,
  type CardFieldKey,
  type CardFieldDraft,
  independentCardFields,
  personaFromCard,
  type CharacterData,
  type CharacterOnboarding,
  type CharacterOnboardingVariable,
  type OnboardingAnswers,
  type OnboardingCardFields,
  type OnboardingIssue,
  type OnboardingPersonaField,
  type CharacterTrackerCustomFieldDefault,
  type ConversationCallCharacterVideoClipKind,
  type ConvoBehaviorConfig,
  type RPGStatsConfig,
  type RPGStatPool,
  syncRpgHpFromPools,
  PROFESSOR_MARI_ID,
} from "@marinara-engine/shared";
import { parseTrackerCardColorConfig, serializeTrackerCardColorConfig } from "../../lib/tracker-card-colors";
import {
  getStatNameOccurrence,
  remapStatIconAssignments,
  resolveStatIconAssignment,
  setStatIconAssignment,
} from "../../lib/stat-icon-assignments";
import { useQuoteFormatter } from "../../hooks/use-quote-formatter";
import { LorebookAssignmentSection } from "../lorebooks/LorebookAssignmentSection";
import { isOverhaulLook, useOverhaulLook, useOverhaulMobile, useOverhaulStore } from "../../stores/overhaul.store";
import { useThreePaneSidebarFold } from "../../hooks/use-three-pane-sidebar-fold";
import { useMatchMedia } from "../../hooks/use-match-media";
import { GameModeSheet } from "../overhaul/GameModeSheet";
import { ClassicCardSection } from "../overhaul/ClassicCardSection";
import { AddFieldChips, EditorRail } from "../overhaul/EditorRail";
import { CardInspector } from "../overhaul/ultrawide/CardInspector";
import { CardTokenTotal } from "../overhaul/CardTokenTotal";
import { OvEditorHead, saveVersionLabels } from "../overhaul/EditorChrome";
import { CopyIdLine } from "../overhaul/CopyIdLine";
import { openLibrarySection } from "../overhaul/library-navigation";
import { CharacterChatButton } from "../overhaul/CharacterChatButton";
import { useTranslation, useTranslation as useUiTranslation } from "react-i18next";
import { Spinner } from "../ui/Spinner";
import { Select } from "../ui/Select";
import { characterFavoriteUpdate } from "./character-export-lorebooks";
import { quotedName, toastMovedToRecentlyDeleted } from "../../lib/library-trash";

// ── Tabs ──
const TABS = [
  { id: "metadata", label: "Metadata", icon: User },
  { id: "card", label: "Card", icon: IdCard },
  { id: "onboarding", label: "Player Setup", icon: UserPlus },
  { id: "convo", label: "Convo", icon: MessageCircle },
  { id: "lorebook", label: "Lorebook", icon: Library },
  { id: "images", label: "Images", icon: Image },
  { id: "colors", label: "Colors", icon: Palette },
  { id: "voice", label: "Voice", icon: Volume2 },
  { id: "rpstats", label: "Roleplay stats", icon: Dices },
  { id: "stats", label: "Stats", icon: Swords },
  { id: "advanced", label: "Advanced", icon: Settings2 },
] as const;

/** The classic look keeps roleplay stats inside its Stats tab; only the new layout splits them out. */
const CLASSIC_TABS = TABS.filter((tab) => tab.id !== "rpstats");
/** Sub-sections of Images (Sprites, Gallery...): a jump to one waits for Images to load. */
const CARD_IMAGES_SUBSECTION_IDS = Object.values(CARD_IMAGES_SUBSECTIONS);

type TabId = (typeof TABS)[number]["id"];

/** UI overhaul: plain names for the sections in the editor's left rail. */
const OVERHAUL_SECTION_LABELS: Record<TabId, string> = {
  metadata: "Details",
  card: "Card",
  onboarding: "Player setup",
  convo: "Conversation profile",
  lorebook: "Character lorebook",
  images: "Images",
  colors: "Colors",
  voice: "Voice",
  rpstats: "Roleplay stats",
  stats: "Game Mode",
  advanced: "Advanced",
};

/** UI overhaul: the card comes first; Details (creator, version…) sits near the end. */
const OVERHAUL_TAB_ORDER = (
  [
    "card",
    "onboarding",
    "lorebook",
    "images",
    "colors",
    "voice",
    // The mode sections sit together, in mode order (owner 2026-11-07).
    "convo",
    "rpstats",
    "stats",
    "metadata",
    "advanced",
  ] as const
).map((id) => TABS.find((tab) => tab.id === id)!);

/** UI overhaul: card fields that only show once they hold text or are added. */
const OVERHAUL_OPTIONAL_CARD_FIELDS = [
  { id: "summary", label: "Summary" },
  { id: "personality", label: "Personality" },
  { id: "backstory", label: "Backstory" },
  { id: "appearance", label: "Appearance" },
  { id: "wardrobe", label: "Wardrobe" },
  { id: "scenario", label: "Scenario" },
  { id: "publicFace", label: "Public summary" },
] as const;
/** Section anchor of an optional card field ("publicFace" lives at character-card-public-face). */
function overhaulCardAnchor(id: string) {
  return id === "publicFace" ? "character-card-public-face" : `character-card-${id}`;
}
/** Dialogue fields that, in the overhaul, also start hidden behind "+" chips. */
const OVERHAUL_OPTIONAL_DIALOGUE_FIELDS = [{ id: "mes_example", label: "Example dialogue" }] as const;

function overhaulHasText(value: unknown) {
  return typeof value === "string" && value.trim().length > 0;
}

const CHARACTER_CARD_SECTIONS = [
  { id: "character-card-summary", label: "Summary" },
  { id: "character-card-description", label: "Description" },
  { id: "character-card-personality", label: "Personality" },
  { id: "character-card-backstory", label: "Backstory" },
  { id: "character-card-appearance", label: "Appearance" },
  { id: "character-card-wardrobe", label: "Wardrobe", labelKey: "ui.cards.wardrobe.title" },
  { id: "character-card-scenario", label: "Scenario" },
  {
    id: "character-card-public-face",
    label: "Public summary",
    labelKey: "chat.settings.inlineEditor.fields.publicFace",
  },
  { id: "character-card-dialogue", label: "Dialogue" },
] as const;

const CHARACTER_ONBOARDING_SECTIONS = [
  {
    id: "character-onboarding-card-questions",
    label: "Character questions",
    labelKey: "ui.characters.onboarding.cardQuestions",
  },
  // Persona questions come second in the tab, not last: the persona FIELDS they
  // fill are rendered after them, so listing this after Scenario made the nav
  // disagree with the page it scrolls.
  { id: "character-onboarding-questions", label: "Persona questions", labelKey: "ui.characters.onboarding.questions" },
  // One entry for the whole group, the way "Dialogue" covers Dialogue &
  // Greetings. The five fields it holds are a single template, so five chips
  // repeated the same thing five times.
  {
    id: "character-onboarding-template",
    label: "Persona template",
    labelKey: "ui.characters.onboarding.personaTemplate",
  },
  { id: "character-onboarding-preview", label: "Rendered preview" },
] as const;

/**
 * The Card-tab fields that offer card-variable chips. `description`,
 * `personality` and `scenario` are top-level character fields; `backstory` and
 * `appearance` live under `extensions`, which is why inserting into those two
 * goes through `updateExtension` instead of `updateField`.
 */
type CardVariableField = "description" | "personality" | "backstory" | "appearance" | "scenario";

type CharacterSheetUpdate = {
  characterSheetImageId?: string | null;
  useCharacterSheetAsReference?: boolean;
};

function isCardVariableField(field: CardFieldKey): field is CardVariableField {
  return field !== "summary" && field !== "mes_example" && field !== "publicFace";
}

const ONBOARDING_ISSUE_KEYS: Record<Exclude<OnboardingIssue["code"], "plainIf" | "unknownName">, string> = {
  emptyName: "ui.characters.onboarding.issueEmptyName",
  invalidName: "ui.characters.onboarding.issueInvalidName",
  reservedName: "ui.characters.onboarding.issueReservedName",
  duplicateName: "ui.characters.onboarding.issueDuplicateName",
  unused: "ui.characters.onboarding.issueUnused",
  unknownOptionName: "ui.characters.onboarding.issueUnknownOptionName",
};

const CHARACTER_METADATA_HELP =
  "Use metadata for identity, sharing, and library organization. The avatar identifies the character throughout Marinara, name is used as {{char}}, creator/version help track authorship and revisions, tags make the card searchable, talkativeness affects group chat response frequency, and creator notes stay private.";

const CHARACTER_CARD_HELP =
  "Write the fields that define how the model sees and plays the character. Description, personality, backstory, appearance, scenario, and dialogue are kept together here so you can treat the card as one writing document.";

// The Onboarding tab's own help. It lives in the catalog rather than beside the
// other CHARACTER_*_HELP constants: those are grandfathered English, and this one
// is new text, so the localization rule applies to it. Converting the whole set
// is tracked as its own follow-up, together with the Colors-tab help texts.
//
// Its wording names the lists rather than saying "the questions above": Character
// Questions render first, and their answers are the ones that never become a
// persona, so a positional phrase here would say the opposite of the truth.

const CHARACTER_DESCRIPTION_HELP =
  "The character's general identity and role. This is sent in every prompt as part of who the character is.";

const CHARACTER_PERSONALITY_HELP =
  "A concise summary of temperament, behavior, speech habits, preferences, and emotional patterns.";

const CHARACTER_BACKSTORY_HELP =
  "History, origin, important relationships, and formative events that explain how the character became who they are.";

const CHARACTER_APPEARANCE_HELP =
  "Physical description, clothing, posture, distinguishing marks, and visual details the model should remember.";

const CHARACTER_SCENARIO_HELP =
  "The default setting or situation for new interactions. Use it to establish where the scene starts and what is already happening.";

const CHARACTER_DIALOGUE_HELP =
  "First message opens new Roleplay chats. Alternate greetings are other openings to swipe to. Example dialogue teaches voice and formatting; use <START> to separate examples and {{user}} / {{char}} as placeholders.";

const CHARACTER_ADVANCED_HELP =
  "Character-specific prompt controls. System prompt is injected through the preset's character block, Post-history instructions appear near generation time, and Depth prompt inserts a reminder at a selected point in chat history.";

const CHARACTER_GALLERY_HELP =
  "These images belong to the character, so deleting a chat does not remove them. Use this for reference sheets, outfit variants, or imported ST-style character image packs. Chat gallery is still best for scene-specific illustrations and generated message attachments.";

const CHARACTER_STATS_HELP =
  "HP is injected into the prompt so the AI knows the character's current health. Attributes are custom stats, like STR or DEX, that define the character's capabilities. The Character Tracker agent can adjust values based on combat, healing, and narrative events. Values set here serve as the initial/default state for new conversations.";

const CHARACTER_COLORS_HELP =
  "Name color is applied to the character's display name in chat. Gradients use CSS linear-gradient. Dialogue color applies to text inside dialogue quotation marks and can optionally be bolded from Settings. Box color sets the background color of the character's message bubble in roleplay mode. An empty dialogue color uses the default from Settings > Appearance; other empty fields use theme colors.";

const CHARACTER_LOREBOOK_HELP =
  "Attach lorebook/world-info entries to this character. Entries trigger from keywords during conversation; embedded card lorebooks can be imported into Marinara as linked lorebooks for deeper editing.";

interface ParsedCharacter {
  id: string;
  data: string;
  comment: string;
  avatarPath: string | null;
  spriteFolderPath: string | null;
}

function getPersistedCharacterName(character: ParsedCharacter | undefined) {
  if (!character) return null;
  try {
    const data = typeof character.data === "string" ? JSON.parse(character.data) : character.data;
    return typeof data?.name === "string" && data.name.trim() ? data.name.trim() : null;
  } catch {
    return null;
  }
}

function appendNewTags(existingTags: string[], rawInput: string) {
  const seen = new Set(existingTags);
  const additions: string[] = [];

  for (const tag of rawInput.split(",").map((part) => part.trim())) {
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    additions.push(tag);
  }

  return additions.length > 0 ? [...existingTags, ...additions] : existingTags;
}

const MAX_TAG_SUGGESTIONS = 50;

const CHARACTER_QUOTE_FIELD_KEYS = new Set<string>([
  "description",
  "personality",
  "scenario",
  "first_mes",
  "mes_example",
  "system_prompt",
  "post_history_instructions",
  "creator_notes",
]);

const CHARACTER_QUOTE_EXTENSION_KEYS = new Set(["appearance", "backstory", "publicFace"]);

function readSavedCardData(row: unknown): CharacterData | undefined {
  const raw = (row as { data?: unknown } | null)?.data;
  try {
    const data = typeof raw === "string" ? JSON.parse(raw) : raw;
    return data && typeof data === "object" && typeof data.name === "string" ? (data as CharacterData) : undefined;
  } catch {
    return undefined;
  }
}

function formatCharacterFieldValue<K extends keyof CharacterData>(
  key: K,
  value: CharacterData[K],
  formatQuotes: (value: string) => string,
): CharacterData[K] {
  if (CHARACTER_QUOTE_FIELD_KEYS.has(String(key)) && typeof value === "string") {
    return formatQuotes(value) as CharacterData[K];
  }
  if (key === "alternate_greetings" && Array.isArray(value)) {
    return value.map((entry) => (typeof entry === "string" ? formatQuotes(entry) : entry)) as CharacterData[K];
  }
  return value;
}

function formatCharacterExtensionValue(key: string, value: unknown, formatQuotes: (value: string) => string): unknown {
  if (CHARACTER_QUOTE_EXTENSION_KEYS.has(key) && typeof value === "string") return formatQuotes(value);
  if (key === "depth_prompt" && value && typeof value === "object" && "prompt" in value) {
    const depthPrompt = value as { prompt?: unknown };
    if (typeof depthPrompt.prompt === "string") return { ...value, prompt: formatQuotes(depthPrompt.prompt) };
  }
  return value;
}

/** A link that opens a section (the game's "Edit sheet") shows it even before it's in use. */
function initialOverhaulSections(): string[] {
  const tab = useUIStore.getState().characterDetailInitialTab;
  return tab && tab !== "card" && tab !== "metadata" ? [tab] : [];
}

/** The example-dialogue separator every frontend reads; passed into the help text, where a literal tag would read as markup. */
const EXAMPLE_START_TAG = "<START>";

export function CharacterEditor() {
  const { t: localizeUi, i18n } = useUiTranslation();
  const characterId = useUIStore((s) => s.characterDetailId);
  const closeDetail = useUIStore((s) => s.closeCharacterDetail);
  const { data: rawCharacter, isLoading, refetch: refetchCharacter } = useCharacter(characterId);
  const updateCharacter = useUpdateCharacter();
  const updateSheet = useUpdateCharacter();
  const queryClient = useQueryClient();
  // Tags already used in the library, suggested while typing a new one (Nov 30 panel p3-18).
  const { data: libraryTags } = useCharacterCatalogTags();
  const uploadAvatar = useUploadAvatar();
  const applyGalleryAvatar = useSetCharacterGalleryImageAsAvatar(characterId ?? "");
  const removeAvatar = useRemoveAvatar();
  const deleteCharacter = useDeleteCharacter();
  const duplicateCharacter = useDuplicateCharacter();
  const moveCard = useMoveCard();
  const createPersona = useCreatePersona();
  const uploadPersonaAvatar = useUploadPersonaAvatar();
  const uploadCharacterSheet = useUploadCharacterGalleryImage(characterId ?? "");
  const { data: connectionsList } = useConnections();

  const [activeTab, setActiveTab] = useState<TabId>(
    () => (useUIStore.getState().characterDetailInitialTab as TabId | null) ?? (isOverhaulLook() ? "card" : "metadata"),
  );
  const [formData, setFormData, formDataRef] = useCardEditorDraft<CharacterData>();
  // Same rule as the Onboarding tab: only a missing block is empty, so a block
  // the schema can't read blocks saving until the author starts over.
  const storedOnboarding = formData?.extensions?.onboarding;
  const unreadableOnboarding = useMemo(
    () => storedOnboarding !== undefined && !characterOnboardingSchema.safeParse(storedOnboarding).success,
    [storedOnboarding],
  );
  const { contentRef, scrollToSection, scrollToElement } = useEditorSections(
    characterId,
    !!formData,
    (useUIStore.getState().characterDetailInitialTab as TabId | null) ?? (isOverhaulLook() ? "card" : "metadata"),
    setActiveTab,
  );
  const wardrobeJumps = useWardrobeSpriteJumps(scrollToSection, scrollToElement, characterId);
  // Report the focused field to the omnibar so "make this warmer" knows the target; show Prof. Mari's fields.
  // The content (and its scroll root) only renders when this holds; see the loading return below.
  const editorReady = !isLoading && !!formData;
  const { workingOffscreen, revealWorkingField } = useMariEditorFields(
    contentRef,
    characterId,
    editorReady,
    scrollToElement,
  );
  useMariCompanionEditor(contentRef, editorReady);
  const [characterComment, setCharacterComment] = useState("");
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const loadedCharacterIdRef = useRef<string | null>(null);
  const activeCharacterIdRef = useRef<string | null>(characterId);
  const formatQuotes = useQuoteFormatter();
  const dirtyRef = useRef(false);
  const editRevisionRef = useRef(0);
  const setEditorDirty = useUIStore((s) => s.setEditorDirty);
  const lorebookEmbedInFlightRef = useRef(false);
  const [lorebookEmbedding, setLorebookEmbedding] = useState(false);
  const setDirtyState = useCallback((nextDirty: boolean) => {
    dirtyRef.current = nextDirty;
    setDirty(nextDirty);
  }, []);
  const setLorebookEmbedInFlight = useCallback((inFlight: boolean) => {
    lorebookEmbedInFlightRef.current = inFlight;
    setLorebookEmbedding(inFlight);
  }, []);
  const isLorebookEmbeddingInFlight = useCallback(() => lorebookEmbedInFlightRef.current, []);
  const markDirty = useCallback(() => {
    editRevisionRef.current += 1;
    setDirtyState(true);
  }, [setDirtyState]);
  useEffect(() => {
    dirtyRef.current = dirty;
    setEditorDirty(dirty);
  }, [dirty, setEditorDirty]);
  // Reloading or closing the window with unsaved edits asks first, rather than dropping them
  // without a word (2026-10-24, Alyssa: warn on leave). Leaving through the editor saves as before.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const { saving, runSave, pendingSave } = useCardEditorSave(characterId);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [avatarGeneratorOpen, setAvatarGeneratorOpen] = useState(false);
  const [avatarEditImage, setAvatarEditImage] = useState<{ ownerId: string; image: EntityEditableImage } | null>(null);
  const avatarEditSessionRef = useRef(0);
  useLayoutEffect(() => {
    setAvatarEditImage(null);
    return () => {
      avatarEditSessionRef.current += 1;
    };
  }, [characterId]);
  const prepareAvatarEdit = usePrepareAvatarEdit({ kind: "character", id: characterId ?? "" });
  const openAvatarEditor = async () => {
    if (!characterId || prepareAvatarEdit.isPending || avatarUploading || saving) return;
    const editingOwnerId = characterId;
    const editingSession = avatarEditSessionRef.current;
    try {
      const image = await prepareAvatarEdit.mutateAsync();
      if (avatarEditSessionRef.current !== editingSession) return;
      setAvatarEditImage({ ownerId: editingOwnerId, image });
    } catch (error) {
      if (avatarEditSessionRef.current !== editingSession) return;
      toast.error(error instanceof Error ? error.message : localizeUi("images.entity.openFailed"));
    }
  };

  const [characterSheetGeneratorOpen, setCharacterSheetGeneratorOpen] = useState(false);
  const [galleryCreateOpen, setGalleryCreateOpen] = useState(false);
  const tagGalleryCreation = useTagCharacterGalleryImage(characterId ?? "");
  const { data: characterSheetSprites } = useCharacterSprites(
    characterSheetGeneratorOpen || galleryCreateOpen ? characterId : null,
  );
  const [newTag, setNewTag] = useState("");
  const overhaulActive = useOverhaulLook();
  const overhaulMobile = useOverhaulMobile();
  // Its section rail, the card and the Library sidebar: a narrow window (a tablet held sideways) folds the sidebar.
  useThreePaneSidebarFold(overhaulActive && !overhaulMobile);
  const narrowEditor = useMatchMedia("(max-width: 767px)");
  // Sections and fields you added to the page stay there while you are in another tab (lib/tab-place).
  const placeKey = tabPlaceKey("character", characterId);
  const [overhaulAddedSections, setOverhaulAddedSections] = useTabPlace<string[]>(
    placeKey,
    "addedSections",
    initialOverhaulSections,
  );
  const [overhaulAddedFields, setOverhaulAddedFields] = useTabPlace<string[]>(placeKey, "addedFields", []);
  useEffect(() => {
    // Opened at a section on purpose: it shows even when the tab already had its own list.
    const opening = initialOverhaulSections();
    if (opening.length) setOverhaulAddedSections((prev) => [...prev, ...opening.filter((id) => !prev.includes(id))]);
  }, [characterId, setOverhaulAddedSections]);
  const { data: overhaulSprites } = useCharacterSprites(overhaulActive ? characterId : null);
  const { data: overhaulGallery } = useCharacterGalleryImages(overhaulActive ? characterId : null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const latestAvatarUploadRef = useRef<{ token: string; characterId: string } | null>(null);
  const avatarUploadInFlightRef = useRef(false);
  const imageGenerationAvailable =
    Array.isArray(connectionsList) &&
    (connectionsList as Array<{ provider?: string }>).some((connection) => connection.provider === "image_generation");

  useEffect(() => {
    activeCharacterIdRef.current = characterId;
    const upload = latestAvatarUploadRef.current;
    if (upload && upload.characterId !== characterId) {
      latestAvatarUploadRef.current = null;
      avatarUploadInFlightRef.current = false;
      setAvatarUploading(false);
    }
  }, [characterId]);

  // The card as the form last loaded or saved it: the merge base for refetches.
  const loadedDataRef = useRef<CharacterData | null>(null);
  // A refetch while the form has unsaved edits (an approved Professor Mari
  // change, an avatar upload) is merged in, so Save cannot write old values back.
  const rebaseUnsavedEdits = useEffectEvent((server: CharacterData) => {
    const base = loadedDataRef.current;
    loadedDataRef.current = server;
    if (!base || !formData) return;
    const { merged, conflicts } = rebaseForm(base, formData, server);
    setFormData(merged);
    if (conflicts.length === 0) return;
    const id = characterId;
    toast.warning(localizeUi("ui.characters.charactereditor.changedElsewhereKeptYourEdits"), {
      id: `character-rebase-${id}`,
      duration: 12_000,
      action: {
        label: localizeUi("ui.characters.charactereditor.useTheNewVersion"),
        onClick: () => {
          // The toast can outlive a switch to another character.
          if (useUIStore.getState().characterDetailId !== id) return;
          updateFormData((prev) => rebaseForm(base, server, prev).merged);
        },
      },
    });
  });

  // Parse the character when it first loads, or when switching characters.
  useEffect(() => {
    if (!rawCharacter) return;
    const char = rawCharacter as ParsedCharacter;
    const isSwitchingCharacter = loadedCharacterIdRef.current !== char.id;
    if (!isSwitchingCharacter && dirtyRef.current) {
      try {
        rebaseUnsavedEdits((typeof char.data === "string" ? JSON.parse(char.data) : char.data) as CharacterData);
      } catch {
        // Unreadable refetch: keep the unsaved form as it is.
      }
      return;
    }

    loadedCharacterIdRef.current = char.id;

    try {
      const parsed = typeof char.data === "string" ? JSON.parse(char.data) : char.data;
      loadedDataRef.current = parsed as CharacterData;
      setFormData(parsed as CharacterData);
      setCharacterComment(char.comment ?? "");
      setAvatarPreview(char.avatarPath);
      setDirtyState(false);
    } catch {
      loadedDataRef.current = null;
      setFormData(null);
      setCharacterComment("");
      setAvatarPreview(null);
      setDirtyState(false);
    }
  }, [setFormData, rawCharacter, setDirtyState]);
  // Edits put back as saved (typed, then deleted again) leave nothing unsaved (QC panel 6, p6-12). Checked once typing
  // pauses, since a card with a big embedded lorebook is costly to compare on every key.
  const savedComment = (rawCharacter as ParsedCharacter | undefined)?.comment ?? "";
  useEffect(() => {
    if (!dirty || !formData) return;
    const timer = window.setTimeout(() => {
      const saved = loadedDataRef.current;
      if (saved && characterComment === savedComment && JSON.stringify(formData) === JSON.stringify(saved)) {
        setDirtyState(false);
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [dirty, formData, characterComment, savedComment, setDirtyState]);
  const persistedCharacterName = useMemo(
    () => getPersistedCharacterName(rawCharacter as ParsedCharacter | undefined),
    [rawCharacter],
  );

  const updateField = useCallback(
    <K extends keyof CharacterData>(key: K, value: CharacterData[K]) => {
      const nextValue = formatCharacterFieldValue(key, value, formatQuotes);
      setFormData((prev) => (prev ? { ...prev, [key]: nextValue } : prev));
      markDirty();
    },
    [setFormData, formatQuotes, markDirty],
  );

  // Applies an edit to the latest form state, e.g. once greeting images finish downloading.
  const updateFormData = useCallback(
    (update: (data: CharacterData) => CharacterData) => {
      setFormData((prev) => (prev ? update(prev) : prev));
      markDirty();
    },
    [setFormData, markDirty],
  );

  const updateCharacterComment = useCallback(
    (value: string) => {
      setCharacterComment(value);
      markDirty();
    },
    [markDirty],
  );

  const setExtensionValue = useCallback(
    (key: string, value: unknown) => {
      setFormData((prev) => {
        if (!prev) return prev;
        return { ...prev, extensions: { ...(prev.extensions ?? {}), [key]: value } };
      });
    },
    [setFormData],
  );

  // Embedding a lorebook into the card mutates the character server-side
  // (data.character_book + the embeddedLorebook pointer). Mirror that mutation
  // in local formData immediately. Besides preserving dirty edits, this lets
  // the Embed action react before the query refetch.
  const handleLorebookEmbedded = useCallback(
    (lorebookId: string, characterBook: unknown) => {
      setFormData((prev) => {
        if (!prev) return prev;
        const extensions = { ...(prev.extensions ?? {}) } as Record<string, unknown>;
        const importMetadata = { ...((extensions.importMetadata as Record<string, unknown>) ?? {}) };
        const embeddedLorebook = { ...((importMetadata.embeddedLorebook as Record<string, unknown>) ?? {}) };
        importMetadata.embeddedLorebook = { ...embeddedLorebook, hasEmbeddedLorebook: true, lorebookId };
        extensions.importMetadata = importMetadata;
        return {
          ...prev,
          character_book: characterBook as CharacterData["character_book"],
          extensions: extensions as CharacterData["extensions"],
        };
      });
    },
    [setFormData],
  );

  // "Remove from card" clears the embedded lorebook server-side
  // (data.character_book + the embeddedLorebook pointer) immediately. Mirror
  // handleLorebookEmbedded's reconciliation immediately so the Embed action
  // becomes available again without waiting for a query refetch. The linked
  // standalone lorebook, if any, is left untouched.
  const handleLorebookUnembedded = useCallback(() => {
    if (lorebookEmbedInFlightRef.current) {
      toast.error(localizeUi("ui.characters.charactereditor.waitForTheEmbeddedLorebookUpdateToFinishBefore"));
      return;
    }
    setFormData((prev) => {
      if (!prev) return prev;
      const extensions = { ...(prev.extensions ?? {}) } as Record<string, unknown>;
      const importMetadata =
        extensions.importMetadata && typeof extensions.importMetadata === "object"
          ? { ...(extensions.importMetadata as Record<string, unknown>) }
          : null;
      if (importMetadata) {
        delete importMetadata.embeddedLorebook;
        extensions.importMetadata = importMetadata;
      }
      return {
        ...prev,
        character_book: null,
        extensions: extensions as CharacterData["extensions"],
      };
    });
  }, [setFormData, localizeUi]);

  const updateExtension = useCallback(
    (key: string, value: unknown) => {
      setExtensionValue(key, formatCharacterExtensionValue(key, value, formatQuotes));
      markDirty();
    },
    [formatQuotes, markDirty, setExtensionValue],
  );

  // Same write, WITHOUT the quote normalisation. `formatQuotes` converts a field
  // to the user's preferred quote style, which is right when they type into it
  // but wrong for a chip click: inserting `{{name}}` would also rewrite every
  // quote already in the author's backstory or appearance, an edit they did not
  // ask for and cannot see why they got. The chip only appends a tag.
  const updateExtensionVerbatim = useCallback(
    (key: string, value: unknown) => {
      setExtensionValue(key, value);
      markDirty();
    },
    [markDirty, setExtensionValue],
  );

  // Slice 5: Prof. Mari's in-field review. Keep in a field first saves the user's unsaved text, so
  // her change lands on a saved card and Undo restores that saved text. Fields the user took over
  // with Edit get the user's text back after her change lands, unsaved, for the user's own Save.
  const takenOverRef = useRef<{ characterId: string; values: Record<string, string> } | null>(null);
  useEffect(() => {
    takenOverRef.current = null;
  }, [characterId]);
  const mariReview = useMariFieldReview({
    entityId: characterId,
    current: (fieldId) => formFieldValue(formData, fieldId),
    touched: (fieldId) => dirty && formFieldValue(formData, fieldId) !== formFieldValue(loadedDataRef.current, fieldId),
    edit: (fieldId, text) => updateFormData((prev) => withFormFieldValue(prev, fieldId, text)),
    beforeKeep: async (takenOver) => {
      if (takenOver)
        takenOverRef.current = characterId
          ? {
              characterId,
              values: Object.fromEntries(
                takenOver.map((fieldId) => [fieldId, formFieldValue(formDataRef.current, fieldId)]),
              ),
            }
          : null;
      if (!dirtyRef.current) return "clean";
      const pending = pendingSave.current;
      const previous = pending && (await pending);
      if (previous !== "failed" && (dirtyRef.current ? await latestSave.current?.() : previous === "saved")) {
        return "saved";
      }
      if (takenOver) takenOverRef.current = null;
      return "failed";
    },
    keepDropped: () => {
      takenOverRef.current = null;
    },
  });
  const handledKeptRef = useRef(mariReview.review?.mode === "kept" ? mariReview.review.key : null);
  const reviewModeRef = useRef(mariReview.review?.mode);
  const restoreTakenOver = useEffectEvent(async () => {
    const taken = takenOverRef.current;
    takenOverRef.current = null;
    const mine = taken?.characterId === characterId ? taken.values : {};
    if (!characterId || Object.keys(mine).length === 0) return;
    const fresh = (await refetchCharacter()).data as ParsedCharacter | undefined;
    if (!fresh || fresh.id !== characterId) return;
    let server: CharacterData;
    try {
      server = (typeof fresh.data === "string" ? JSON.parse(fresh.data) : fresh.data) as CharacterData;
    } catch {
      return;
    }
    let merged = rebaseForm(loadedDataRef.current ?? server, formDataRef.current ?? server, server).merged;
    for (const [fieldId, text] of Object.entries(mine)) merged = withFormFieldValue(merged, fieldId, text);
    loadedDataRef.current = server;
    toast.dismiss(`character-rebase-${characterId}`);
    updateFormData(() => merged);
  });
  useEffect(() => {
    const review = mariReview.review;
    const wasBusy = reviewModeRef.current === "busy";
    reviewModeRef.current = review?.mode;
    // Her apply failed and the change waits again: the text captured for that Keep is stale.
    const taken = takenOverRef.current;
    if (wasBusy && review?.mode === "waiting" && review.fields.some((field) => field.entityId === taken?.characterId))
      takenOverRef.current = null;
    if (review?.mode !== "kept" || handledKeptRef.current === review.key) return;
    handledKeptRef.current = review.key;
    if (review.fields.some((field) => field.entityId === characterId)) void restoreTakenOver();
  }, [mariReview.review, characterId]);

  // Moves labelled text out of the description into the other card fields. The dialog summarises the
  // split first; applying it saves the card straight away as a new version, so the unsplit card
  // stays in the version history.
  const [descriptionSplit, setDescriptionSplit] = useState<DescriptionSplitResult | null>(null);
  const [descriptionSplitOpen, setDescriptionSplitOpen] = useState(false);
  const handleSplitDescription = useCallback(
    (force = false) => {
      if (!formData) return;
      setDescriptionSplit(splitCharacterDescription(formData, { force }));
      setDescriptionSplitOpen(true);
    },
    [formData],
  );
  const applyDescriptionSplitResult = async () => {
    setDescriptionSplitOpen(false);
    if (descriptionSplit?.status !== "changed" || !formData) return;
    const next = applyDescriptionSplit(formData, descriptionSplit.after);
    updateFormData(() => next);
    const fields = descriptionSplit.changed
      .filter((field) => field !== "description")
      .map((field) => localizeUi(`ui.characters.descriptionsplitdialog.field.${field}`))
      .join(", ");
    const saved = await saveCard(next, DESCRIPTION_SPLIT_VERSION);
    toast.success(
      localizeUi(
        !saved
          ? "ui.characters.metadatatab.splitDescriptionMovedTextInto"
          : next.extensions.versioningEnabled !== false
            ? "ui.characters.metadatatab.splitDescriptionSavedAsVersion"
            : "ui.characters.metadatatab.splitDescriptionSaved",
        { fields },
      ),
    );
  };
  // Hands the split to Professor Mari, who edits the saved card; nothing is sent until the user does.
  const askMariToSplitDescription = useCallback(() => {
    if (!characterId || !formData) return;
    setDescriptionSplitOpen(false);
    requestMariDescriptionSplit(
      { id: characterId, name: formData.name },
      localizeUi("ui.characters.descriptionsplitdialog.mariDraft", { name: formData.name }),
    );
  }, [characterId, formData, localizeUi]);

  const updateCharacterSheet = useCallback(
    async (extensions: CharacterSheetUpdate) => {
      if (!characterId) return;
      await pendingSave.current;
      await updateSheet.mutateAsync({ id: characterId, data: { extensions } });
    },
    [characterId, pendingSave, updateSheet],
  );

  const handleGeneratedCharacterSheet = useCallback(
    async (dataUrl: string, metadata?: GeneratedImageMetadata) => {
      const { sourceImageId, ...uploadMetadata } = metadata ?? {};
      let image: { id: string } | undefined = sourceImageId ? { id: sourceImageId } : undefined;
      if (!image) {
        let file: File;
        try {
          file = dataImageUrlToFile(dataUrl, `${formData?.name || "character"}-sheet`);
        } catch {
          throw new Error(localizeUi("ui.characters.charactersheet.generatedSaveFailed"));
        }
        const uploaded = await uploadCharacterSheet.mutateAsync({ files: [file], ...uploadMetadata });
        image = uploaded[0];
      }
      if (!image) throw new Error(localizeUi("ui.characters.charactersheet.generatedSaveFailed"));
      // "Created and selected": a new sheet is also the one used as the likeness reference.
      await updateCharacterSheet({ characterSheetImageId: image.id, useCharacterSheetAsReference: true });
      toast.success(localizeUi("ui.characters.charactersheet.created"));
    },
    [formData?.name, localizeUi, updateCharacterSheet, uploadCharacterSheet],
  );

  /** Every finished picture from the generators lands in the gallery at once, so closing never loses it. */
  const keepGeneratedInGallery = useCallback(
    async (dataUrl: string, metadata: GalleryImageUploadMetadata) => {
      const [saved] = await uploadCharacterSheet.mutateAsync({
        files: [dataImageUrlToFile(dataUrl, `${formData?.name || "character"}-generated`)],
        ...metadata,
      });
      return saved?.id;
    },
    [formData?.name, uploadCharacterSheet],
  );

  const handleGalleryCreation = useCallback(
    (result: GalleryCreateResult) =>
      saveGalleryCreation(result, {
        fileStem: formData?.name || "character",
        upload: (files) => uploadCharacterSheet.mutateAsync(files),
        tag: (args) => tagGalleryCreation.mutateAsync(args),
        saveCharacterSheet: handleGeneratedCharacterSheet,
        localizeUi,
      }),
    [formData?.name, handleGeneratedCharacterSheet, localizeUi, tagGalleryCreation, uploadCharacterSheet],
  );

  const beginAvatarUpload = useCallback(() => {
    if (avatarUploadInFlightRef.current) return false;
    avatarUploadInFlightRef.current = true;
    setAvatarUploading(true);
    return true;
  }, []);

  const isCurrentAvatarUpload = useCallback((uploadToken: string, uploadCharacterId: string) => {
    const upload = latestAvatarUploadRef.current;
    return (
      upload?.token === uploadToken &&
      upload.characterId === uploadCharacterId &&
      activeCharacterIdRef.current === uploadCharacterId
    );
  }, []);

  const finishAvatarUpload = useCallback((uploadToken: string, uploadCharacterId: string) => {
    const upload = latestAvatarUploadRef.current;
    if (upload?.token !== uploadToken || upload.characterId !== uploadCharacterId) return;
    latestAvatarUploadRef.current = null;
    avatarUploadInFlightRef.current = false;
    setAvatarUploading(false);
  }, []);

  // Save (Ctrl+S, and the save offered on leaving or before an export) keeps the card's version number; only Save
  // version (Ctrl+Shift+S, or the ⌄ beside Save) raises it (QC panel 6, p3-06/p6-13).
  const handleSave = () => saveCard(formDataRef.current);
  const handleSaveVersion = () => {
    const data = formDataRef.current;
    const label = (version: string | undefined) => version?.trim() || "1.0";
    // A number typed in the Version field and not saved yet is the one Save version raises.
    if (data && label(data.character_version) !== label(loadedDataRef.current?.character_version)) {
      return saveCard({ ...data, character_version: bumpCardVersion(label(data.character_version)) });
    }
    return saveCard(data, undefined, { bumpVersion: true });
  };
  // A Keep or pre-send can outlast a render while it waits for the first PATCH.
  const latestSave = useRef<(() => Promise<boolean>) | null>(null);
  useLayoutEffect(() => {
    // Saving the open edits before a Mari change is kept is not a deliberate Save: the version stays.
    latestSave.current = () => saveCard(formDataRef.current);
    return () => {
      latestSave.current = null;
    };
  });
  // Saves `data` as the card. `version` labels the version snapshot (the default is a manual save).
  const saveCard = async (
    data: CharacterData | null,
    version?: { source: string; reason: string },
    options?: { bumpVersion?: boolean },
  ) => {
    if (!characterId || !data) return false;
    if (updateSheet.isPending) return false;
    // The server would reject the whole card; say why instead (the Onboarding
    // tab offers Start over). Also covers the leave-page save, which stays put.
    if (unreadableOnboarding) {
      toast.error(localizeUi("ui.characters.onboarding.unreadable"));
      return false;
    }
    if (avatarUploadInFlightRef.current) {
      toast.error(localizeUi("ui.characters.charactereditor.waitForTheCurrentAvatarUploadToFinishBefore"));
      return false;
    }
    if (lorebookEmbedInFlightRef.current) {
      toast.error(localizeUi("ui.characters.charactereditor.waitForTheEmbeddedLorebookUpdateToFinishBefore_5148080"));
      return false;
    }
    const revision = editRevisionRef.current;
    // The embedded lorebook goes only when this tab changed it: a lorebook save keeps the card's copy in step.
    const payload = omitUnchangedKeys(data, loadedDataRef.current, ["character_book"]);
    return runSave(
      async () => {
        const saved = await updateCharacter.mutateAsync({
          id: characterId,
          data: payload as unknown as Record<string, unknown>,
          comment: characterComment,
          ...(version && { versionSource: version.source, versionReason: version.reason }),
          ...(options?.bumpVersion && { bumpVersion: true }),
        });
        // The server answers an update of a deleted card with nothing: that is not a save (TP16).
        if (!saved) throw new Error(localizeUi("editor.save.itemGone"));
        return saved;
      },
      (reply) => {
        // Use the persisted values, including server normalization of name and summary.
        const savedData = readSavedCardData(reply);
        loadedDataRef.current = savedData ?? data;
        void queryClient.invalidateQueries({ queryKey: lorebookKeys.embeddedStatus(characterId) });
        // Unsent, the embedded lorebook kept the server's copy: show that one.
        if (savedData && !("character_book" in payload)) {
          const sentBook = JSON.stringify(data.character_book ?? null);
          setFormData((prev) =>
            prev && JSON.stringify(prev.character_book ?? null) === sentBook
              ? { ...prev, character_book: savedData.character_book }
              : prev,
          );
        }
        const current = editRevisionRef.current === revision;
        if (current) setDirtyState(false);
        return current;
      },
      (error) => {
        console.error("[CharacterEditor] Save failed:", error);
        toast.error(
          error instanceof Error
            ? error.message
            : localizeUi("ui.characters.charactereditor.failedToSaveCharacterCheckTheConsoleForDetails"),
        );
      },
    );
  };

  const versioningOn = formData?.extensions.versioningEnabled !== false;
  useEditorSaveVersionShortcut(
    handleSaveVersion,
    saving || updateSheet.isPending || avatarUploading || lorebookEmbedding,
    !characterId || !versioningOn,
  );
  useEditorLeaveSave(
    `characterDetailId:${characterId}`,
    dirty,
    handleSave,
    saving || updateSheet.isPending || avatarUploading || lorebookEmbedding,
    {
      ready: formData !== null && loadedCharacterIdRef.current === characterId,
      name: formData?.name,
      // The card as it was loaded goes with the edits, so a restore only puts back what you changed and
      // keeps anything saved since on another device (keyboard QC round 2, TP11).
      get: () => ({ formData, comment: characterComment, base: loadedDataRef.current }),
      restore: (value) => {
        const kept = value as { formData?: CharacterData; comment?: string; base?: CharacterData | null } | null;
        if (!kept?.formData || typeof kept.formData !== "object") return;
        const server = loadedDataRef.current;
        if (kept.base && typeof kept.base === "object" && server) {
          const { merged, conflicts } = rebaseForm(kept.base, kept.formData, server);
          setFormData(merged);
          if (conflicts.length > 0) {
            toast.warning(localizeUi("ui.characters.charactereditor.changedElsewhereKeptYourEdits"), {
              id: `character-rebase-${characterId}`,
              duration: 12_000,
            });
          }
        } else setFormData(kept.formData);
        if (typeof kept.comment === "string") setCharacterComment(kept.comment);
        markDirty();
      },
    },
  );

  const cardUpdate = useCharacterCardUpdate({
    characterId,
    name: formData?.name ?? "",
    botBrowserSource: formData?.extensions.botBrowserSource,
    dirty,
  });

  /**
   * A PNG avatar can carry a character card. Using it only as a picture is the default; updating the card from it
   * is an explicit choice that opens the same update as ⋯ → Update from card file… (#10056). Resolves "image",
   * "card", or null when the question is dismissed (nothing is uploaded then).
   */
  const askAboutEmbeddedCard = async (file: File): Promise<"image" | "card" | null> => {
    if (!formData || !(file.type === "image/png" || file.name.toLowerCase().endsWith(".png"))) return "image";
    let card: Awaited<ReturnType<typeof parsePngCharacterCard>>;
    try {
      card = await parsePngCharacterCard(file);
    } catch {
      return "image"; // Ordinary PNG avatars carry no card.
    }
    const changes = listEmbeddedCardChanges(formData, card.json);
    if (changes.length === 0) return "image";
    const cardData = readCharacterCardData(card.json);
    // Same precedence as the merge: `name` when the card has it, else a legacy card's `char_name`.
    const embeddedName = Object.hasOwn(cardData, "name") ? cardData.name : cardData.char_name;
    const message = localizeUi("editor.avatar.cardChoice.message", {
      name:
        typeof embeddedName === "string" && embeddedName.trim()
          ? embeddedName
          : localizeUi("editor.avatar.cardChoice.unnamed"),
      fields: new Intl.ListFormat(i18n.resolvedLanguage ?? i18n.language, { type: "conjunction" }).format(
        changes.map((field) => localizeUi(`editor.avatar.cardChoice.field.${field}`)),
      ),
    });
    // The card update refuses to run over unsaved edits, so with edits pending it isn't offered at all.
    const hasEdits = dirtyRef.current;
    const choice = await showChoiceDialog({
      title: localizeUi("editor.avatar.cardChoice.title"),
      message: hasEdits ? `${message} ${localizeUi("editor.avatar.cardChoice.saveFirst")}` : message,
      choices: [
        // Tinted chrome like the delete confirm's button, not the bright filled primary.
        { key: "image", label: localizeUi("editor.avatar.cardChoice.imageOnly"), tone: "accent" as const },
        ...(hasEdits ? [] : [{ key: "card", label: localizeUi("editor.avatar.cardChoice.updateCard") }]),
      ],
    });
    return choice === "image" || choice === "card" ? choice : null;
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !characterId) return;
    if (saving) {
      toast.error(localizeUi("ui.characters.charactereditor.waitForTheCurrentSaveToFinishBeforeUploading"));
      return;
    }
    if (avatarUploading) {
      toast.error(localizeUi("ui.characters.charactereditor.waitForTheCurrentAvatarUploadToFinish"));
      return;
    }
    const choice = await askAboutEmbeddedCard(file);
    // Another character may be open by now; this file was meant for the one it was picked in.
    if (choice === null || useUIStore.getState().characterDetailId !== characterId) return;
    if (choice === "card") {
      cardUpdate.updateFromFile(file, dirtyRef.current);
      return;
    }
    if (!beginAvatarUpload()) {
      toast.error(localizeUi("ui.characters.charactereditor.waitForTheCurrentAvatarUploadToFinish"));
      return;
    }

    const uploadCharacterId = characterId;
    const uploadToken = generateClientId();
    latestAvatarUploadRef.current = { token: uploadToken, characterId: uploadCharacterId };
    const fallbackAvatarPreview = avatarPreview;
    const fallbackAvatarCrop = formData?.extensions.avatarCrop;
    const shouldClearAvatarCrop = fallbackAvatarCrop !== undefined;
    const fallbackDirty = dirtyRef.current;
    const editRevisionAtUploadStart = editRevisionRef.current;

    const reader = new FileReader();
    reader.onload = async () => {
      if (!isCurrentAvatarUpload(uploadToken, uploadCharacterId)) return;
      const dataUrl = reader.result as string;
      // A tall picture starts framed near its top (QC panel 5, p3-14); the server keeps that crop with the picture.
      const startCrop = await defaultAvatarCropFor(dataUrl);
      if (!isCurrentAvatarUpload(uploadToken, uploadCharacterId)) return;
      setAvatarPreview(dataUrl);
      // Replace any saved avatarCrop — the new image almost certainly has different
      // framing, so the prior normalized crop coords are meaningless and would
      // produce a stale framing on the new file.
      if (shouldClearAvatarCrop || startCrop) {
        setExtensionValue("avatarCrop", startCrop);
      }
      if (fallbackDirty || shouldClearAvatarCrop) {
        setDirtyState(true);
      }
      try {
        // Image only: an embedded card is applied through the card update instead (askAboutEmbeddedCard).
        await uploadAvatar.mutateAsync({
          id: uploadCharacterId,
          avatar: dataUrl,
          ...(startCrop ? { data: { extensions: { avatarCrop: startCrop } } } : {}),
        });
      } catch {
        if (!isCurrentAvatarUpload(uploadToken, uploadCharacterId)) return;
        setAvatarPreview(fallbackAvatarPreview);
        if (shouldClearAvatarCrop || startCrop) {
          setExtensionValue("avatarCrop", fallbackAvatarCrop ?? null);
        }
        if (editRevisionRef.current === editRevisionAtUploadStart) {
          setDirtyState(fallbackDirty);
        }
      } finally {
        finishAvatarUpload(uploadToken, uploadCharacterId);
      }
    };
    reader.onerror = () => {
      if (!isCurrentAvatarUpload(uploadToken, uploadCharacterId)) return;
      toast.error(localizeUi("ui.characters.charactereditor.failedToReadAvatarImage"));
      finishAvatarUpload(uploadToken, uploadCharacterId);
    };
    try {
      reader.readAsDataURL(file);
    } catch {
      toast.error(localizeUi("ui.characters.charactereditor.failedToReadAvatarImage"));
      finishAvatarUpload(uploadToken, uploadCharacterId);
    }
  };

  const handleGeneratedAvatar = useCallback(
    async (avatarDataUrl: string, metadata?: GalleryImageUploadMetadata & { sourceImageId?: string }) => {
      if (!characterId) return;
      if (saving) {
        throw new Error("Wait for the current save to finish before uploading an avatar.");
      }
      if (!beginAvatarUpload()) {
        throw new Error("Wait for the current avatar upload to finish.");
      }
      const uploadCharacterId = characterId;
      const uploadToken = generateClientId();
      latestAvatarUploadRef.current = { token: uploadToken, characterId: uploadCharacterId };
      const fallbackAvatarPreview = avatarPreview;
      const fallbackAvatarCrop = formData?.extensions.avatarCrop;
      const shouldClearAvatarCrop = fallbackAvatarCrop !== undefined;
      const fallbackDirty = dirtyRef.current;
      const editRevisionAtUploadStart = editRevisionRef.current;

      setAvatarPreview(avatarDataUrl);
      if (shouldClearAvatarCrop) {
        setExtensionValue("avatarCrop", null);
      }
      if (fallbackDirty || shouldClearAvatarCrop) {
        setDirtyState(true);
      }
      try {
        let sourceImageId = metadata?.sourceImageId;
        if (!sourceImageId && metadata?.generation) {
          const [saved] = await uploadCharacterSheet.mutateAsync({
            files: [dataImageUrlToFile(avatarDataUrl, `character-avatar`)],
            ...metadata,
          });
          if (!saved) throw new Error(localizeUi("images.entity.openFailed"));
          sourceImageId = saved.id;
        }
        if (!isCurrentAvatarUpload(uploadToken, uploadCharacterId)) return;
        if (sourceImageId) await applyGalleryAvatar.mutateAsync(sourceImageId);
        else await uploadAvatar.mutateAsync({ id: uploadCharacterId, avatar: avatarDataUrl });
        if (isCurrentAvatarUpload(uploadToken, uploadCharacterId)) {
          toast.success(localizeUi("ui.characters.charactereditor.characterAvatarGenerated"));
        }
      } catch (error) {
        if (isCurrentAvatarUpload(uploadToken, uploadCharacterId)) {
          setAvatarPreview(fallbackAvatarPreview);
          if (shouldClearAvatarCrop) {
            setExtensionValue("avatarCrop", fallbackAvatarCrop);
          }
          if (editRevisionRef.current === editRevisionAtUploadStart) {
            setDirtyState(fallbackDirty);
          }
        }
        throw error;
      } finally {
        finishAvatarUpload(uploadToken, uploadCharacterId);
      }
    },
    [
      avatarPreview,
      beginAvatarUpload,
      characterId,
      finishAvatarUpload,
      formData?.extensions.avatarCrop,
      isCurrentAvatarUpload,
      saving,
      setDirtyState,
      setExtensionValue,
      uploadAvatar,
      localizeUi,
      applyGalleryAvatar,
      uploadCharacterSheet,
    ],
  );

  const handleAvatarRemove = useCallback(async () => {
    if (!characterId || !avatarPreview) return;
    if (saving) {
      toast.error(localizeUi("ui.characters.charactereditor.waitForTheCurrentSaveToFinishBeforeRemoving"));
      return;
    }
    if (avatarUploadInFlightRef.current) {
      toast.error(localizeUi("ui.characters.charactereditor.waitForTheCurrentAvatarUploadToFinishBefore_bee1ef8"));
      return;
    }

    const confirmed = await showConfirmDialog({
      title: localizeUi("ui.characters.charactereditor.removeAvatar"),
      message: localizeUi("ui.characters.charactereditor.removeTheAvatarFromValue1ThisClearsTheCharacter", {
        value1: formData?.name || localizeUi("ui.characters.charactereditor.thisCharacter"),
      }),
      confirmLabel: localizeUi("settings.notifications.customSound.actions.remove"),
      tone: "destructive",
    });
    if (!confirmed) return;

    try {
      await removeAvatar.mutateAsync(characterId);
      setAvatarPreview(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      toast.success(localizeUi("ui.characters.charactereditor.avatarRemoved"));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : localizeUi("ui.characters.charactereditor.failedToRemoveAvatar"),
      );
    }
  }, [avatarPreview, characterId, formData?.name, removeAvatar, saving, localizeUi]);

  const handleDelete = async () => {
    if (!characterId) return;
    if (
      !(await showConfirmDialog({
        title: localizeUi("ui.characters.charactereditor.deleteCharacter_07d0983"),
        message: localizeUi("dialog.delete.namedToTrash", {
          name:
            getPersistedCharacterName(rawCharacter as ParsedCharacter | undefined) ||
            localizeUi("ui.characters.charactereditor.thisCharacter"),
        }),
        confirmLabel: localizeUi("lorebook.editor.batch.delete"),
        tone: "destructive",
      }))
    ) {
      return;
    }
    await deleteCharacter.mutateAsync(characterId);
    // It waits in Recently deleted, with Undo on the toast (QC panel 7 p2-01).
    toastMovedToRecentlyDeleted(
      "character",
      [characterId],
      quotedName(getPersistedCharacterName(rawCharacter as ParsedCharacter | undefined)),
    );
    leaveWithoutSaving(closeDetail);
  };

  const getAvatarDataUrl = useCallback(async (src: string) => {
    if (src.startsWith("data:")) return src;

    const response = await fetch(src);
    if (!response.ok) {
      throw new Error("Failed to read character avatar");
    }

    const blob = await response.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === "string") {
          resolve(reader.result);
          return;
        }
        reject(new Error("Failed to convert avatar"));
      };
      reader.onerror = () => reject(reader.error ?? new Error("Failed to convert avatar"));
      reader.readAsDataURL(blob);
    });
  }, []);

  const handleImportAsPersona = useCallback(async () => {
    if (!formData) return;

    const personaName = formData.name.trim();
    if (!personaName) {
      toast.error(localizeUi("ui.characters.charactereditor.characterNeedsANameBeforeItCanBeImported"));
      return;
    }

    try {
      const authored = independentCardFields(personaFromCard(formData));
      const created = (await createPersona.mutateAsync({
        ...authored,
        name: personaName,
        comment: formData.creator_notes ?? "",
        trackerCardColors: parseTrackerCardColorConfig(formData.extensions.trackerCardColors),
      })) as { id?: string };

      const personaId = created?.id;
      if (!personaId) {
        throw new Error("Persona was created without an id");
      }

      if (avatarPreview) {
        try {
          const avatarDataUrl = await getAvatarDataUrl(avatarPreview);
          const extMatch = avatarDataUrl.match(/^data:image\/([\w+]+)/);
          const ext = extMatch?.[1]?.replace("+xml", "") || "png";
          await uploadPersonaAvatar.mutateAsync({
            id: personaId,
            avatar: avatarDataUrl,
            filename: `persona-${personaId}-${Date.now()}.${ext}`,
          });
        } catch (error) {
          console.warn("[CharacterEditor] Failed to copy avatar to imported persona:", error);
          toast.error(localizeUi("ui.characters.charactereditor.personaImportedButTheAvatarCouldNotBeCopied"));
          return;
        }
      }

      toast.success(localizeUi("ui.characters.charactereditor.importedValue1AsAPersona", { value1: personaName }));
    } catch (error) {
      console.error("[CharacterEditor] Failed to import character as persona:", error);
      toast.error(
        error instanceof Error
          ? error.message
          : localizeUi("ui.characters.charactereditor.failedToImportCharacterAsPersona"),
      );
    }
  }, [avatarPreview, createPersona, formData, getAvatarDataUrl, uploadPersonaAvatar, localizeUi]);

  const handleClose = useCallback(() => {
    if (avatarUploading) {
      toast.error(localizeUi("ui.characters.charactereditor.waitForTheCurrentAvatarUploadToFinish"));
      return;
    }
    if (lorebookEmbedding) {
      toast.error(localizeUi("ui.characters.lorebooktab.waitForTheEmbeddedLorebookUpdateToFinish"));
      return;
    }
    closeDetail();
  }, [avatarUploading, closeDetail, lorebookEmbedding, localizeUi]);

  const addTag = (value = newTag) => {
    if (!formData) return;
    const nextTags = appendNewTags(formData.tags, value);
    if (nextTags === formData.tags) return;
    updateField("tags", nextTags);
    setNewTag("");
  };

  const removeTag = (tag: string) => {
    if (!formData) return;
    updateField(
      "tags",
      formData.tags.filter((t) => t !== tag),
    );
  };

  const removeAllTags = () => {
    if (!formData || formData.tags.length === 0) return;
    updateField("tags", []);
  };

  if (isLoading || !formData) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="shimmer h-16 w-16 rounded-2xl" />
          <div className="shimmer h-3 w-32 rounded-full" />
        </div>
      </div>
    );
  }

  // Primary prose field for the current tab; drives the contextual Mari chip.
  const mariChipField: { field: string; value: string } | null =
    activeTab === "card"
      ? { field: "description", value: formData.description ?? "" }
      : activeTab === "convo"
        ? { field: "first_mes", value: formData.first_mes ?? "" }
        : null;

  const saveDisabled =
    !dirty || unreadableOnboarding || saving || updateSheet.isPending || avatarUploading || lorebookEmbedding;
  const saveLabel = avatarUploading
    ? localizeUi("editor.save.uploading")
    : lorebookEmbedding
      ? localizeUi("editor.save.embedding")
      : saving
        ? localizeUi("editor.save.saving")
        : localizeUi("editor.save.action");
  const saveButtonClass = cn(
    "mari-editor-action mari-editor-action--primary mari-editor-action--save inline-flex",
    saveDisabled && "cursor-not-allowed opacity-50",
  );

  const favoriteLabel = formData.extensions.fav
    ? localizeUi("ui.characters.charactereditor.removeFromFavorites")
    : localizeUi("ui.characters.charactereditor.addToFavorites");

  // A favourite is a library mark like the Library card's star: saved at once, outside the card's unsaved edits and
  // its version history (QC panel 3, p3-04). Unsaved edits stay unsaved; the saved copy the editor compares with
  // takes the new mark too, so a later refetch keeps it.
  const toggleFavorite = () => {
    if (!characterId) return;
    const next = !formData.extensions.fav;
    const apply = (value: boolean) => {
      setExtensionValue("fav", value);
      const saved = loadedDataRef.current;
      if (saved) loadedDataRef.current = { ...saved, extensions: { ...saved.extensions, fav: value } };
    };
    apply(next);
    updateCharacter.mutate(characterFavoriteUpdate(characterId, next), {
      onError: () => {
        if (activeCharacterIdRef.current === characterId) apply(!next);
        toast.error(localizeUi("ui.characters.charactereditor.favoriteSaveFailed"));
      },
    });
  };

  const headerActions = (
    <button
      type="button"
      onClick={toggleFavorite}
      data-character-favorite-toggle
      data-favorite={formData.extensions.fav ? "true" : "false"}
      className="mari-editor-action mari-editor-action--favorite inline-flex"
      title={favoriteLabel}
      aria-label={favoriteLabel}
    >
      {formData.extensions.fav ? <Star size="1rem" fill="currentColor" /> : <StarOff size="1rem" />}
    </button>
  );

  const headerMenuItems: ContextMenuItem[] = [
    // The shared row-menu order (row-menu-order.ts): Duplicate, Move/Copy to, Export, the card's own actions, Delete.
    {
      label: localizeUi("ui.characters.charactereditor.duplicateCharacter"),
      icon: <Copy size="0.75rem" />,
      disabled: !characterId || duplicateCharacter.isPending,
      onSelect: () => {
        if (!characterId) return;
        duplicateCharacter.mutate(characterId, {
          onSuccess: (copy) => {
            toast.success(localizeUi("ui.characters.charactereditor.characterDuplicated"));
            // The copy opens, so the next edit lands on it rather than the original (Nov 30 panel p3-09).
            const copyId = (copy as { id?: unknown } | null)?.id;
            if (typeof copyId === "string") useUIStore.getState().openCharacterDetail(copyId);
          },
        });
      },
    },
    // The same card, filed under Personas (#10015, D4c). Professor Mari stays a character.
    ...(characterId && characterId !== PROFESSOR_MARI_ID
      ? [
          {
            label: localizeUi("ui.cards.move.toPersonas"),
            icon: <ArrowRightLeft size="0.75rem" />,
            disabled: saving,
            onSelect: () => void moveCard({ id: characterId, name: formData.name, from: "character" }),
          },
        ]
      : []),
    {
      label: localizeUi("ui.characters.charactereditor.importCharacterAsPersona"),
      icon: <UserPlus size="0.75rem" />,
      disabled: createPersona.isPending || uploadPersonaAvatar.isPending,
      onSelect: () => void handleImportAsPersona(),
    },
    {
      label: localizeUi("ui.characters.charactereditor.exportCharacter"),
      icon: <Upload size="0.75rem" />,
      onSelect: () => setExportDialogOpen(true),
    },
    ...cardUpdate.menuItems,
    {
      label: localizeUi("professorMari.handoff.ask"),
      icon: <MessageCircleQuestion size="0.75rem" />,
      disabled: !characterId,
      onSelect: () => {
        if (!characterId) return;
        requestProfessorMariOpen({
          destination: "omnibar",
          draft: localizeUi("professorMari.handoff.explainResourceDraft"),
          context: {
            source: "character-editor",
            capability: "explain",
            resource: { kind: "character", id: characterId, label: formData.name },
          },
        });
      },
    },
    {
      label: localizeUi("ui.characters.charactereditor.deleteCharacter"),
      icon: <Trash2 size="0.75rem" />,
      destructive: true,
      onSelect: () => void handleDelete(),
    },
  ];

  // ── UI overhaul: only the sections and card fields this character uses ──
  const overhaulExt = formData.extensions as Record<string, unknown>;
  const overhaulSectionInUse: Record<TabId, boolean> = {
    metadata: true,
    card: true,
    onboarding: overhaulExt.onboarding != null,
    convo:
      overhaulHasText(overhaulExt.convoBehavior) ||
      overhaulHasText(overhaulExt.aboutMe) ||
      overhaulHasText(overhaulExt.convoDisplayName) ||
      overhaulHasText(overhaulExt.conversationImageInstructions),
    lorebook: true,
    images:
      (overhaulSprites?.length ?? 0) > 0 ||
      (overhaulGallery?.length ?? 0) > 0 ||
      typeof overhaulExt.characterSheetImageId === "string" ||
      overhaulHasText(overhaulExt.conversationImageInstructions),
    colors:
      overhaulHasText(overhaulExt.nameColor) ||
      overhaulHasText(overhaulExt.dialogueColor) ||
      overhaulHasText(overhaulExt.boxColor) ||
      (Array.isArray(overhaulExt.nameAliases) && overhaulExt.nameAliases.length > 0),
    voice: overhaulHasText(overhaulExt.phoneticName),
    rpstats:
      Boolean((overhaulExt.rpgStats as { enabled?: boolean } | undefined)?.enabled) ||
      (Array.isArray(overhaulExt.trackerCustomFieldDefaults) && overhaulExt.trackerCustomFieldDefaults.length > 0),
    stats:
      overhaulExt.classic != null ||
      overhaulExt.combatIcon != null ||
      Object.keys((overhaulExt.rulesetSheets as Record<string, unknown> | undefined) ?? {}).length > 0,
    advanced:
      overhaulHasText(formData.system_prompt) ||
      overhaulHasText(formData.post_history_instructions) ||
      overhaulHasText((overhaulExt.depth_prompt as { prompt?: unknown } | undefined)?.prompt),
  };
  const showSection = (id: TabId) => !overhaulActive || overhaulSectionInUse[id] || overhaulAddedSections.includes(id);
  const overhaulCardFieldInUse: Record<string, boolean> = {
    summary: overhaulHasText(formData.summary),
    personality: overhaulHasText(formData.personality),
    backstory: overhaulHasText(overhaulExt.backstory),
    // Image tags live on the Appearance field's second tab, so they keep it shown too.
    appearance: overhaulHasText(overhaulExt.appearance) || overhaulHasText(overhaulExt.imageAppearance),
    wardrobe: normalizeWardrobeItems(formData.extensions.wardrobe).length > 0,
    scenario: overhaulHasText(formData.scenario),
    publicFace: overhaulHasText(overhaulExt.publicFace),
    mes_example: overhaulHasText(formData.mes_example),
  };
  const overhaulVisibleFields = new Set<string>(
    [...OVERHAUL_OPTIONAL_CARD_FIELDS, ...OVERHAUL_OPTIONAL_DIALOGUE_FIELDS]
      .map((field) => field.id)
      .filter((id) => overhaulCardFieldInUse[id] || overhaulAddedFields.includes(id)),
  );
  const addOverhaulField = (id: string) => {
    setOverhaulAddedFields((prev) => (prev.includes(id) ? prev : [...prev, id]));
    if (id === "alternate_greetings" && formData.alternate_greetings.length === 0) {
      updateField("alternate_greetings", [""]);
    }
    window.setTimeout(() => {
      const anchor = document.getElementById(overhaulCardAnchor(id));
      anchor?.scrollIntoView({ behavior: scrollBehavior(), block: "center" });
      const areas = anchor?.querySelectorAll<HTMLTextAreaElement>("textarea");
      areas?.[areas.length - 1]?.focus({ preventScroll: true });
    }, 60);
  };
  const addOverhaulSection = (id: string) => {
    setOverhaulAddedSections((prev) => (prev.includes(id) ? prev : [...prev, id]));
    window.setTimeout(() => scrollToSection(id as TabId), 60);
  };
  // Phones: Professor Mari's two helpers become one button in the header row, so the first field shows without
  // scrolling (QC panel 4 #23a). Crop and Replace stay under the picture, as on the persona editor (QC panel 5, p3-03).
  const phoneEditor = overhaulMobile && narrowEditor;
  const overhaulHead = overhaulActive ? (
    <OvEditorHead
      phoneOneRow={phoneEditor}
      section="characters"
      sectionLabel="Characters"
      onBack={() => openLibrarySection("characters")}
      title={formData.name}
      onTitleChange={(value) => updateField("name", value)}
      titlePlaceholder={localizeUi("ui.characters.charactereditor.characterName")}
      meta={<CardTokenTotal kind="character" data={formData} />}
      actions={
        characterId ? (
          <>
            <CharacterChatButton
              characterId={characterId}
              characterName={formData.name}
              saveFirst={dirty ? handleSave : undefined}
            />
            {phoneEditor ? (
              <MariContextChip
                single
                entryPoint="character-editor"
                surface="character-editor"
                resource={{ kind: "character", id: characterId, label: formData.name }}
                field={mariChipField?.field ?? "description"}
                value={mariChipField?.value ?? formData.description ?? ""}
                subject={formData.name}
                className="ov-edbtn ov-edbtn--icon ov-mari-assist"
              />
            ) : null}
          </>
        ) : null
      }
      save={{
        dirty,
        onSave: handleSave,
        disabled: saveDisabled,
        version: versioningOn
          ? saveVersionLabels(
              formData.character_version,
              handleSaveVersion,
              unreadableOnboarding || saving || updateSheet.isPending || avatarUploading || lorebookEmbedding,
            )
          : undefined,
      }}
      menu={headerMenuItems.flatMap((item) => [
        // Favorite sits where it does in the row ⋯ menu: after Move and Copy, before Export (QC panel 7, p2-08).
        ...(item.label === localizeUi("ui.characters.charactereditor.exportCharacter")
          ? [
              {
                label: favoriteLabel,
                icon: formData.extensions.fav ? <Star size={14} fill="currentColor" /> : <StarOff size={14} />,
                onSelect: toggleFavorite,
              },
            ]
          : []),
        {
          label: item.label,
          icon: item.icon,
          disabled: item.disabled,
          danger: item.destructive,
          onSelect: item.onSelect,
        },
      ])}
    />
  ) : null;
  const overhaulRail = overhaulActive ? (
    <EditorRail
      avatarUrl={avatarPreview}
      avatarStyle={getAvatarCropStyle(normalizeAvatarCrop(formData.extensions.avatarCrop))}
      placeholderIcon={User}
      onReplaceAvatar={() => fileInputRef.current?.click()}
      avatarActions={
        <>
          {avatarPreview ? (
            <button
              type="button"
              className="ov-chip-btn"
              title={localizeUi("ui.overhaul.crop", { defaultValue: "Crop" })}
              onClick={() => focusAvatarCrop()}
            >
              <Crop size={12} aria-hidden="true" />
              {localizeUi("ui.overhaul.crop", { defaultValue: "Crop" })}
            </button>
          ) : null}
          {imageGenerationAvailable ? (
            <button
              type="button"
              className="ov-chip-btn"
              title={localizeUi("ui.overhaul.generate", { defaultValue: "Generate" })}
              onClick={() => setAvatarGeneratorOpen(true)}
            >
              <ImageGenerateIcon size={12} aria-hidden="true" />
              {localizeUi("ui.overhaul.generate", { defaultValue: "Generate" })}
            </button>
          ) : null}
        </>
      }
      subtitle={characterComment}
      onSubtitleChange={updateCharacterComment}
      // A phone's narrow field cut the example to "(e.g. 'Modern Al" (QC panel 7, p9-19): there it is just the name.
      subtitlePlaceholder={localizeUi(
        phoneEditor
          ? "ui.characters.metadatatab.titleComment"
          : "ui.characters.charactereditor.titleCommentEGModernAuVersion",
      )}
      byline={
        <>
          {formData.creator
            ? localizeUi("ui.characters.charactereditor.byValue1", { value1: formData.creator })
            : localizeUi("ui.characters.charactereditor.noCreator")}
          {localizeUi("ui.characters.charactereditor.v_0286fbd")}
          {formData.character_version || "1.0"}
        </>
      }
      tags={formData.tags}
      tagSuggestions={libraryTags}
      onAddTag={(value) => addTag(value)}
      onRemoveTag={removeTag}
      assist={
        characterId ? (
          <MariContextChip
            entryPoint="character-editor"
            surface="character-editor"
            resource={{ kind: "character", id: characterId, label: formData.name }}
            field={mariChipField?.field ?? "description"}
            value={mariChipField?.value ?? formData.description ?? ""}
            subject={formData.name}
            className="ov-mari-assist"
          />
        ) : null
      }
      sectionsTitle={localizeUi("ui.overhaul.onThisCard", { defaultValue: "On this card" })}
      sections={OVERHAUL_TAB_ORDER.filter((tab) => showSection(tab.id)).map((tab) => ({
        id: tab.id,
        label: OVERHAUL_SECTION_LABELS[tab.id],
        children:
          tab.id === "card"
            ? [
                ...(overhaulVisibleFields.has("summary") ? [{ id: "character-card-summary", label: "Summary" }] : []),
                { id: "character-card-description", label: "Description" },
                ...OVERHAUL_OPTIONAL_CARD_FIELDS.filter(
                  (field) => field.id !== "summary" && overhaulVisibleFields.has(field.id),
                ).map((field) => ({ id: overhaulCardAnchor(field.id), label: field.label })),
                { id: "character-card-dialogue", label: "Dialogue & greetings" },
              ]
            : undefined,
      }))}
      activeSection={activeTab}
      onJump={(id) => scrollToSection(id as TabId)}
      addable={OVERHAUL_TAB_ORDER.filter((tab) => !showSection(tab.id)).map((tab) => ({
        id: tab.id,
        label: OVERHAUL_SECTION_LABELS[tab.id],
      }))}
      onAdd={addOverhaulSection}
    />
  ) : null;

  const metadataSection = (
    <section data-editor-section="metadata">
      <MetadataTab
        characterId={characterId}
        formData={formData}
        characterComment={characterComment}
        updateCharacterComment={updateCharacterComment}
        updateField={updateField}
        updateExtension={updateExtension}
        newTag={newTag}
        setNewTag={setNewTag}
        addTag={addTag}
        removeTag={removeTag}
        removeAllTags={removeAllTags}
        avatarPreview={avatarPreview}
        onSelectAvatar={() => fileInputRef.current?.click()}
        onEditAvatar={avatarPreview && characterId ? () => void openAvatarEditor() : undefined}
        avatarEditPreparing={prepareAvatarEdit.isPending}
        onOpenGallery={characterId ? () => scrollToSection("gallery") : undefined}
        onGenerateAvatar={() => setAvatarGeneratorOpen(true)}
        imageGenerationAvailable={imageGenerationAvailable}
        avatarUploading={avatarUploading}
        onRemoveAvatar={handleAvatarRemove}
        removingAvatar={removeAvatar.isPending}
        hasUnsavedChanges={dirty}
        onSplitDescription={() => handleSplitDescription()}
        compact={overhaulActive}
      />
    </section>
  );
  return (
    <MariFieldReviewProvider value={mariReview.value}>
      <div className="mari-editor-shell mari-editor-legacy-bridge flex flex-1 flex-col overflow-hidden">
        {cardUpdate.element}
        <CardExportDialog
          kind="character"
          open={exportDialogOpen}
          cardId={characterId}
          extensions={formData?.extensions ?? null}
          extraNotices={
            // The file is made from the saved card: unsaved edits (a new avatar crop) are not in it (p3-02).
            dirty
              ? [
                  {
                    id: "unsaved",
                    text: localizeUi("ui.characters.charactereditor.exportUnsavedNotice"),
                    actions: [
                      {
                        id: "save",
                        label: localizeUi("ui.characters.charactereditor.exportSaveFirst"),
                        disabled: saveDisabled,
                        onClick: () => void handleSave(),
                      },
                    ],
                  },
                ]
              : []
          }
          onClose={() => setExportDialogOpen(false)}
        />
        <DescriptionSplitDialog
          open={descriptionSplitOpen}
          result={descriptionSplit}
          hasUnsavedChanges={dirty}
          onAskMari={characterId ? askMariToSplitDescription : undefined}
          onApply={applyDescriptionSplitResult}
          onSplitAnyway={() => handleSplitDescription(true)}
          onClose={() => setDescriptionSplitOpen(false)}
        />
        {avatarEditImage && avatarEditImage.ownerId === characterId && (
          <EntityAvatarLightbox
            key={`${characterId}-${avatarEditImage.image.id}`}
            owner={{ kind: "character", id: characterId! }}
            image={avatarEditImage.image}
            onUseAvatar={handleGeneratedAvatar}
            onClose={() => setAvatarEditImage((current) => (current === avatarEditImage ? null : current))}
          />
        )}
        <AvatarGenerationModal
          open={avatarGeneratorOpen}
          title={localizeUi("ui.characters.charactereditor.generateCharacterAvatar")}
          entityName={formData.name}
          defaultAppearance={imageAppearanceGeneratorSeed(
            formData.extensions,
            (formData.extensions.appearance as string | undefined) || formData.description || formData.personality,
          )}
          negativeTags={imageNegativeTagsGeneratorSeed(formData.extensions)}
          defaultAvatarUrl={avatarPreview}
          referenceGallery={{ kind: "character", id: characterId }}
          saveToGallery={characterId ? keepGeneratedInGallery : undefined}
          onClose={() => setAvatarGeneratorOpen(false)}
          onUseAvatar={handleGeneratedAvatar}
        />
        <AvatarGenerationModal
          open={characterSheetGeneratorOpen}
          mode="character-sheet"
          title={localizeUi("ui.characters.charactersheet.createTitle")}
          entityName={formData.name || localizeUi("ui.characters.charactersheet.characterFallback")}
          defaultAppearance={imageAppearanceGeneratorSeed(
            formData.extensions,
            (formData.extensions.appearance as string | undefined) || formData.description || formData.personality,
          )}
          defaultAvatarUrl={avatarPreview}
          referenceGallery={{ kind: "character", id: characterId }}
          saveToGallery={characterId ? keepGeneratedInGallery : undefined}
          neutralFullBodyReferenceUrl={
            characterSheetSprites?.find((sprite) => sprite.expression === "full_neutral")?.url
          }
          onClose={() => setCharacterSheetGeneratorOpen(false)}
          onUseAvatar={handleGeneratedCharacterSheet}
        />
        <AvatarGenerationModal
          open={galleryCreateOpen}
          title={localizeUi("ui.characters.charactersheet.createWithAi")}
          entityName={formData.name || localizeUi("ui.characters.charactersheet.characterFallback")}
          galleryCreate={{
            seeds: galleryCreateSeeds(
              imageAppearanceGeneratorSeed(
                formData.extensions,
                (formData.extensions.appearance as string | undefined) || formData.description || formData.personality,
              ),
              formData.scenario,
              formData.name,
            ),
            onSave: handleGalleryCreation,
          }}
          defaultAvatarUrl={avatarPreview}
          referenceGallery={{ kind: "character", id: characterId }}
          saveToGallery={characterId ? keepGeneratedInGallery : undefined}
          neutralFullBodyReferenceUrl={
            characterSheetSprites?.find((sprite) => sprite.expression === "full_neutral")?.url
          }
          onClose={() => setGalleryCreateOpen(false)}
          onUseAvatar={handleGeneratedCharacterSheet}
        />

        <CardEditor
          variant="character"
          onBack={handleClose}
          name={formData.name}
          onNameChange={(value) => updateField("name", value)}
          comment={characterComment}
          onCommentChange={updateCharacterComment}
          creator={formData.creator}
          version={formData.character_version}
          avatarUrl={avatarPreview}
          avatarCropStyle={getAvatarCropStyle(normalizeAvatarCrop(formData.extensions.avatarCrop))}
          avatarActions={
            <EditorAvatarTileActions
              generationAvailable={imageGenerationAvailable}
              onGenerate={() => setAvatarGeneratorOpen(true)}
            />
          }
          fileInputRef={fileInputRef}
          onAvatarFileChange={handleAvatarUpload}
          tabs={CLASSIC_TABS}
          activeTab={activeTab}
          onTabChange={scrollToSection}
          saveLabel={saveLabel}
          saveDisabled={saveDisabled}
          saveButtonClassName={saveButtonClass}
          onSave={handleSave}
          contentRef={contentRef}
          workingOffscreen={workingOffscreen}
          onRevealWorkingField={revealWorkingField}
          actionsSlot={headerActions}
          menuItems={overhaulActive ? undefined : headerMenuItems}
          hideHeader={overhaulActive}
          wrapBody={(body) =>
            overhaulActive ? (
              <div className="ov-edpage" data-phone-compact={phoneEditor ? "" : undefined}>
                {overhaulHead}
                <div className="ov-ed">
                  {overhaulRail}
                  {body}
                  <CardInspector
                    kind="character"
                    ownerId={characterId}
                    name={formData.name}
                    avatarUrl={avatarPreview}
                    avatarStyle={getAvatarCropStyle(normalizeAvatarCrop(formData.extensions.avatarCrop))}
                    data={formData}
                    versions={
                      <CharacterVersionHistoryPanel
                        characterId={characterId}
                        currentData={formData}
                        currentComment={characterComment}
                        currentAvatarPath={avatarPreview}
                        hasUnsavedChanges={dirty}
                      />
                    }
                    onJump={addOverhaulSection}
                  />
                </div>
              </div>
            ) : (
              <div className="contents">{body}</div>
            )
          }
        >
          {!overhaulActive && characterId && mariChipField && (
            <div className="mb-3 flex justify-end">
              <MariContextChip
                entryPoint="character-editor"
                surface="character-editor"
                resource={{ kind: "character", id: characterId, label: formData.name }}
                field={mariChipField.field}
                value={mariChipField.value}
                subject={formData.name}
              />
            </div>
          )}
          {/* Classic: Details first. New layout: Details after the card's sections, in the DOM too, so Tab and screen
              readers meet them in the order they show (QC panel 7, p7-03: CSS `order` moved it down, Tab went there first). */}
          {overhaulActive ? null : metadataSection}
          <section data-editor-section="card">
            <CharacterCardTab
              formData={formData}
              avatarPreview={avatarPreview}
              updateField={updateField}
              updateExtension={updateExtension}
              updateExtensionVerbatim={updateExtensionVerbatim}
              updateFormData={updateFormData}
              overhaul={overhaulActive ? { visible: overhaulVisibleFields, onAdd: addOverhaulField } : undefined}
              wardrobeJumps={wardrobeJumps.wardrobe}
            />
          </section>
          {showSection("onboarding") && (
            <section data-editor-section="onboarding">
              <OnboardingTab characterId={characterId} formData={formData} updateExtension={updateExtension} />
            </section>
          )}
          {showSection("convo") && (
            <section data-editor-section="convo">
              <ConvoTab
                formData={formData}
                updateExtension={updateExtension}
                kind="character"
                characterId={characterId ?? undefined}
              />
            </section>
          )}
          {showSection("lorebook") && (
            <LazyEditorSection key={`lorebook:${characterId}`} id="lorebook">
              <LorebookTab
                characterId={characterId}
                formData={formData}
                embedding={lorebookEmbedding}
                isEmbeddingInFlight={isLorebookEmbeddingInFlight}
                onEmbedded={handleLorebookEmbedded}
                onEmbeddingChange={setLorebookEmbedInFlight}
                onUnembed={handleLorebookUnembedded}
              />
            </LazyEditorSection>
          )}
          {/* Sprites, the gallery and the character sheet load once the section nears the view, like the lorebook:
              mounting them with the editor made a card with sprites and a book open in 2.6-5.6 s (panel 4 #12). */}
          {showSection("images") && (
            <LazyEditorSection key={`images:${characterId}`} id="images" holds={CARD_IMAGES_SUBSECTION_IDS}>
              {characterId && (
                <CardImagesTab
                  variant="character"
                  entityKey={characterId}
                  onJump={scrollToSection}
                  onOpenAppearance={() => {
                    // The overhaul hides an empty Appearance until it is added; adding it also scrolls there.
                    if (overhaulActive) return addOverhaulField("appearance");
                    const appearance = document.getElementById("character-card-appearance");
                    if (appearance) scrollToElement(appearance);
                  }}
                  sheet={
                    <CharacterSheetSection
                      characterId={characterId}
                      characterName={formData.name ?? ""}
                      characterSheetImageId={
                        typeof formData.extensions.characterSheetImageId === "string"
                          ? formData.extensions.characterSheetImageId
                          : null
                      }
                      useAsReference={formData.extensions.useCharacterSheetAsReference === true}
                      onChange={updateCharacterSheet}
                      saving={saving || updateSheet.isPending}
                      onCreateCharacterSheet={() => setGalleryCreateOpen(true)}
                    />
                  }
                  instructions={
                    <SelfieInstructionsField
                      value={(formData.extensions.conversationImageInstructions as string) ?? ""}
                      onChange={(value) => updateExtension("conversationImageInstructions", value)}
                    />
                  }
                  sprites={
                    <SpritesTab
                      characterId={characterId}
                      characterName={formData.name}
                      // The same look the avatar generator starts from: an empty Appearance falls back to the
                      // description, which `??` didn't do, so the sprite generator often opened with no look.
                      defaultAppearance={imageAppearanceGeneratorSeed(
                        formData.extensions,
                        (formData.extensions.appearance as string | undefined) ||
                          formData.description ||
                          formData.personality,
                      )}
                      defaultAvatarUrl={avatarPreview}
                      characterSheetImageId={
                        typeof formData.extensions.characterSheetImageId === "string"
                          ? formData.extensions.characterSheetImageId
                          : null
                      }
                      characterSheetIsReference={formData.extensions.useCharacterSheetAsReference === true}
                      wardrobe={wardrobeJumps.sprites(normalizeWardrobeItems(formData.extensions.wardrobe))}
                    />
                  }
                  gallery={
                    <CharacterGalleryTab
                      characterId={characterId}
                      characterName={formData.name}
                      onCreateCharacterSheet={() => setGalleryCreateOpen(true)}
                    />
                  }
                />
              )}
            </LazyEditorSection>
          )}
          {showSection("colors") && (
            <section data-editor-section="colors">
              <ColorsTab formData={formData} updateExtension={updateExtension} avatarUrl={avatarPreview} />
            </section>
          )}
          {showSection("voice") && (
            <LazyEditorSection key={`voice:${characterId}`} id="voice">
              {characterId && (
                <VoiceTab
                  characterId={characterId}
                  characterName={persistedCharacterName ?? formData.name}
                  formData={formData}
                  updateExtension={updateExtension}
                />
              )}
            </LazyEditorSection>
          )}
          {overhaulActive && showSection("rpstats") && (
            <section data-editor-section="rpstats">
              <StatsTab
                formData={formData}
                updateExtension={updateExtension}
                onDraftChange={markDirty}
                characterId={characterId}
                avatarUrl={avatarPreview}
                overhaul
                part="roleplay"
              />
            </section>
          )}
          {showSection("stats") && (
            <section data-editor-section="stats">
              <StatsTab
                formData={formData}
                updateExtension={updateExtension}
                onDraftChange={markDirty}
                characterId={characterId}
                avatarUrl={avatarPreview}
                overhaul={overhaulActive}
                part={overhaulActive ? "game" : undefined}
              />
            </section>
          )}
          {overhaulActive ? metadataSection : null}
          {showSection("advanced") && (
            <section data-editor-section="advanced">
              <AdvancedTab
                formData={formData}
                updateField={updateField}
                updateExtension={updateExtension}
                characterId={characterId}
              />
            </section>
          )}
        </CardEditor>
      </div>
    </MariFieldReviewProvider>
  );
}

// ──────────────────────────────────────────────
// Sub-tab components
// ──────────────────────────────────────────────

function VariableChip({ name, onInsert }: { name: string; onInsert: (name: string) => void }) {
  const { t: localizeUi } = useUiTranslation();
  return (
    <button
      type="button"
      onClick={() => onInsert(name)}
      title={name}
      aria-label={localizeUi("ui.characters.onboarding.insertCardVariable", { value1: `{{${name}}}` })}
      className={cn(
        SETTINGS_BUTTON_CLASS,
        "mari-chrome-control--chip mari-chrome-control--regular-label font-mono text-[0.6rem]",
      )}
    >
      <Code2 size="0.625rem" />
      {"{{" + name + "}}"}
    </button>
  );
}

/** A greeting resolves both kinds of answer, so its chips list both, split by who answers them. */
function GreetingVariableChips({
  names,
  onInsert,
}: {
  names: { character: string[]; persona: string[] };
  onInsert: (name: string) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const groups = [
    { label: localizeUi("ui.characters.onboarding.cardQuestions"), names: names.character },
    { label: localizeUi("ui.characters.onboarding.questions"), names: names.persona },
  ].filter((group) => group.names.length > 0);
  if (groups.length === 0) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">
        {localizeUi("ui.panels.promptoverrideseditorbody.availableVariables")}
      </span>
      {groups.map((group) => (
        <div key={group.label} className="flex flex-col gap-1">
          <span className="text-[0.625rem] text-[var(--muted-foreground)]/70">{group.label}</span>
          <div className="flex flex-wrap gap-1.5">
            {group.names.map((name) => (
              <VariableChip key={name} name={name} onInsert={onInsert} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function CharacterCardTab({
  formData,
  updateField,
  updateExtension,
  updateExtensionVerbatim,
  updateFormData,
  overhaul,
  wardrobeJumps,
  avatarPreview,
}: {
  formData: CharacterData;
  updateField: <K extends keyof CharacterData>(key: K, value: CharacterData[K]) => void;
  updateExtension: (key: string, value: unknown) => void;
  /** `updateExtension` without quote normalisation, for chip inserts. */
  updateExtensionVerbatim: (key: string, value: unknown) => void;
  updateFormData: (update: (data: CharacterData) => CharacterData) => void;
  /** UI overhaul: optional fields show only when used or added. */
  overhaul?: { visible: ReadonlySet<string>; onAdd: (id: string) => void };
  wardrobeJumps: CardWardrobeJumps;
  /** The card's picture, the wardrobe wand's reference for an outfit's picture. */
  avatarPreview: string | null;
}) {
  const { t: localizeUi } = useUiTranslation();
  const characterId = useUIStore((state) => state.characterDetailId);
  const seedHint = localizeUi("ui.cardFields.seedPlaceholder");
  const values: Record<CardFieldKey, string> = {
    summary: formData.summary ?? "",
    description: formData.description,
    personality: formData.personality,
    backstory: String(formData.extensions.backstory ?? ""),
    appearance: String(formData.extensions.appearance ?? ""),
    scenario: formData.scenario,
    publicFace: String(formData.extensions.publicFace ?? ""),
    mes_example: formData.mes_example,
  };
  const updateCardField = (key: CardFieldKey, value: string) => {
    if (key === "backstory" || key === "appearance" || key === "publicFace") updateExtension(key, value);
    else updateField(key, value);
  };
  const alternatives = useMemo(
    () => normalizeCardFieldAlternatives(formData.extensions.cardFieldAlternatives),
    [formData.extensions.cardFieldAlternatives],
  );
  const wardrobe = useMemo(() => normalizeWardrobeItems(formData.extensions.wardrobe), [formData.extensions.wardrobe]);
  // Read from this tab's own draft: the onboarding block is edited on a sibling
  // tab, and `safeParse` (not `parse`) is what keeps a malformed or null block
  // from throwing during render — the Onboarding tab reads it the same way, so
  // the two cannot disagree about what is readable.
  const parsedOnboarding = useMemo(
    () => characterOnboardingSchema.safeParse(formData.extensions.onboarding ?? {}),
    [formData.extensions.onboarding],
  );
  const onboarding = parsedOnboarding.success ? parsedOnboarding.data : null;
  // Shared with the regression, so the "which names are offered" rule has one
  // home: a question may legitimately be inserted in more than one field, and the
  // unused warning already reports the "nothing reads this" case on the
  // Onboarding tab. Offering every declared name is what makes a freshly written
  // question insertable at all.
  const chipNames = useMemo(() => getCardVariableChipNames(onboarding), [onboarding]);
  // Which field last had the caret, so its chips are the ones on screen — the
  // Onboarding tab's fields behave this way, and the Card tab should not differ.
  const [activeField, setActiveField] = useState<CardFieldKey | null>(null);
  const fieldRefs = useRef<Partial<Record<CardFieldKey, HTMLTextAreaElement | null>>>({});

  const insertVariable = (field: CardVariableField, name: string) => {
    const token = "{{" + name + "}}";
    const textarea = fieldRefs.current[field];
    const current = values[field];
    const start = textarea?.selectionStart ?? current.length;
    const end = textarea?.selectionEnd ?? current.length;
    const next = current.slice(0, start) + token + current.slice(end);
    // Written WITHOUT quote normalisation: `description`, `personality` and
    // `scenario` normalise through `updateField`, and `backstory` / `appearance`
    // through the extension setter, so both paths would otherwise rewrite every
    // quote already in the author's text as a side effect of inserting one tag.
    if (field === "backstory" || field === "appearance") updateExtensionVerbatim(field, next);
    else updateFormData((data) => ({ ...data, [field]: next }));
    requestAnimationFrame(() => {
      textarea?.focus();
      textarea?.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const chipsFor = (field: CardFieldKey) => {
    if (!isCardVariableField(field) || activeField !== field || chipNames.length === 0) return undefined;
    return (
      <div className="flex flex-col gap-1">
        <span className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">
          {localizeUi("ui.panels.promptoverrideseditorbody.availableVariables")}
        </span>
        <div className="flex flex-wrap gap-1.5">
          {chipNames.map((name) => (
            <VariableChip key={name} name={name} onInsert={(chip) => insertVariable(field, chip)} />
          ))}
        </div>
      </div>
    );
  };

  const fields: CardFieldsTabField[] = [
    {
      key: "summary",
      sectionId: "character-card-summary",
      render: ({ actions, footer }) => (
        <CharacterSummaryField formData={formData} updateField={updateField} actions={actions} footer={footer} />
      ),
    },
    {
      key: "description",
      sectionId: "character-card-description",
      title: localizeUi("chat.settings.inlineEditor.fields.description"),
      subtitle: localizeUi("ui.characters.characterdescriptiontab.theCharacterSGeneralDescriptionThisIsSentIn"),
      helpText: CHARACTER_DESCRIPTION_HELP,
      placeholder:
        localizeUi("ui.characters.characterdescriptiontab.describeWhoThisCharacterIsTheirRoleAndTheir") +
        " " +
        seedHint,
    },
    {
      key: "personality",
      sectionId: "character-card-personality",
      mariField: "personality",
      title: localizeUi("chat.settings.inlineEditor.fields.personality"),
      subtitle: localizeUi("ui.characters.charactercardtab.aConciseSummaryOfTheCharacterSPersonalityTraits"),
      helpText: CHARACTER_PERSONALITY_HELP,
      placeholder:
        localizeUi("ui.characters.charactercardtab.energeticCuriousAndFiercelyLoyalSpeaksInShortBursts") +
        " " +
        seedHint,
      rows: 8,
    },
    {
      key: "backstory",
      sectionId: "character-card-backstory",
      mariField: "extensions.backstory",
      title: localizeUi("chat.settings.inlineEditor.fields.backstory"),
      subtitle: localizeUi("ui.characters.charactercardtab.theCharacterSHistoryOriginStoryAndFormativeLife"),
      helpText: CHARACTER_BACKSTORY_HELP,
      placeholder: localizeUi("ui.characters.charactercardtab.bornInASmallVillageOnTheOutskirtsOf") + " " + seedHint,
      rows: 12,
    },
    {
      key: "appearance",
      sectionId: "character-card-appearance",
      mariField: "extensions.appearance",
      title: localizeUi("chat.settings.inlineEditor.fields.appearance"),
      subtitle: localizeUi(
        "ui.characters.charactercardtab.detailedPhysicalDescriptionHeightBuildHairEyesClothingDistinguishing",
      ),
      helpText: CHARACTER_APPEARANCE_HELP,
      placeholder:
        localizeUi("ui.characters.charactercardtab.tallAndWillowyWithSilverStreakedDarkHairWears") + " " + seedHint,
      rows: 8,
    },
    {
      key: "scenario",
      sectionId: "character-card-scenario",
      mariField: "scenario",
      title: localizeUi("chat.settings.inlineEditor.fields.scenario"),
      subtitle: localizeUi("ui.characters.charactercardtab.theDefaultSettingOrSituationWhereInteractionsTakePlace"),
      helpText: CHARACTER_SCENARIO_HELP,
      placeholder:
        localizeUi("ui.characters.charactercardtab.aBustlingPortCityDuringATradeFestivalThe") + " " + seedHint,
      rows: 8,
    },
    {
      key: "publicFace",
      sectionId: "character-card-public-face",
      mariField: "extensions.publicFace",
      title: localizeUi("chat.settings.inlineEditor.fields.publicFace"),
      subtitle: localizeUi("ui.cardFields.publicFace.subtitle"),
      helpText: localizeUi("ui.cardFields.publicFace.help"),
      placeholder: localizeUi("ui.cardFields.publicFace.placeholder"),
      rows: 8,
    },
    {
      key: "mes_example",
      sectionId: "character-card-dialogue",
      // The dialogue section also owns the greetings and onboarding.
      render: ({ card, actions, footer }) => (
        <DialogueTab
          formData={formData}
          updateField={updateField}
          updateFormData={updateFormData}
          card={card}
          exampleActions={actions}
          exampleFooter={footer}
          overhaulVisible={overhaul?.visible}
        />
      ),
    },
  ];

  return (
    <div>
      <SectionHeader
        title={localizeUi("editor.tabs.card")}
        subtitle={localizeUi("ui.characters.charactercardtab.writeTheCharacterSCoreCardFieldsInOne")}
        helpText={CHARACTER_CARD_HELP}
      />
      <CardFieldsTab
        variant="character"
        entityId={characterId}
        name={formData.name}
        values={values}
        onFieldChange={updateCardField}
        fields={
          overhaul
            ? fields.filter(
                (field) =>
                  field.key === "description" || field.key === "mes_example" || overhaul.visible.has(field.key),
              )
            : fields
        }
        imageAppearance={{
          enabled: formData.extensions.imageAppearanceEnabled === true,
          onToggle: (enabled) => updateExtension("imageAppearanceEnabled", enabled),
          value: String(formData.extensions.imageAppearance ?? ""),
          onChange: (value) => updateExtension("imageAppearance", value),
          negative: String(formData.extensions.imageNegativeTags ?? ""),
          onNegativeChange: (value) => updateExtension("imageNegativeTags", value),
        }}
        alternatives={alternatives}
        onAlternativesChange={(next) => updateExtension("cardFieldAlternatives", next)}
        wardrobe={wardrobe}
        onWardrobeChange={(items) => updateExtension("wardrobe", { items })}
        wardrobeJumps={wardrobeJumps}
        avatarUrl={avatarPreview}
        showWardrobe={overhaul ? overhaul.visible.has("wardrobe") : true}
        renderJumps={() =>
          overhaul ? null : (
            <EditorSectionJumps
              items={CHARACTER_CARD_SECTIONS.map((section) =>
                "labelKey" in section ? { ...section, label: localizeUi(section.labelKey) } : section,
              )}
            />
          )
        }
        renderFooter={chipsFor}
        onTextareaRef={(key, element) => {
          fieldRefs.current[key] = element;
        }}
        onFieldFocus={setActiveField}
      />
      {overhaul ? (
        <AddFieldChips
          items={[...OVERHAUL_OPTIONAL_CARD_FIELDS, ...OVERHAUL_OPTIONAL_DIALOGUE_FIELDS].filter(
            (field) => !overhaul.visible.has(field.id),
          )}
          onAdd={overhaul.onAdd}
        />
      ) : null}
    </div>
  );
}

/**
 * A new onboarding question: free text until the author adds options.
 * Both lists share one name space — the validator rejects a name used twice
 * across them, because the two are answered in one window — so the suggestion
 * has to consider the other list's names too.
 */
function createOnboardingVariable(
  existing: CharacterOnboardingVariable[],
  otherList: CharacterOnboardingVariable[] = [],
): CharacterOnboardingVariable {
  const names = new Set([...existing, ...otherList].map((variable) => variable.variableName));
  let index = existing.length + 1;
  while (names.has(`question_${index}`)) index++;
  return {
    id: generateClientId(),
    variableName: `question_${index}`,
    question: "",
    options: [],
    allowCustom: false,
    multiSelect: false,
    separator: ", ",
    displayMode: "auto",
    optionSort: "manual",
  };
}

/**
 * The card's skeleton persona: the persona Card fields, the questions players
 * answer, and a preview resolved with example answers. Turning it off keeps
 * everything written here; only `enabled` changes.
 */
function OnboardingTab({
  characterId,
  formData,
  updateExtension,
}: {
  characterId: string | null;
  formData: CharacterData;
  updateExtension: (key: string, value: unknown) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const parsedOnboarding = useMemo(
    // Only a missing block means "empty"; a stored `null` is unreadable like any other bad value.
    () =>
      characterOnboardingSchema.safeParse(
        formData.extensions.onboarding === undefined ? {} : formData.extensions.onboarding,
      ),
    [formData.extensions.onboarding],
  );
  // A block the schema can't read is never shown as empty defaults: any edit
  // would then replace the author's data. It stays untouched until the author
  // explicitly starts over.
  const unreadable = !parsedOnboarding.success;
  const onboarding = useMemo(
    () =>
      // Unique ids: edits, deletes and reorders go by id (a hand-edited card may repeat one).
      (parsedOnboarding.success
        ? withUniqueOnboardingIds(parsedOnboarding.data as CharacterOnboarding)
        : characterOnboardingSchema.parse({})) as CharacterOnboarding,
    [parsedOnboarding],
  );
  // Edits can land in the same tick (e.g. two debounced option inputs), so each
  // one merges onto the latest value instead of this render's snapshot.
  const latestRef = useRef(onboarding);
  useEffect(() => {
    latestRef.current = onboarding;
  }, [onboarding]);
  const update = (
    patch: Partial<CharacterOnboarding> | ((latest: CharacterOnboarding) => Partial<CharacterOnboarding>),
  ) => {
    if (unreadable) return;
    const latest = latestRef.current;
    const next = { ...latest, ...(typeof patch === "function" ? patch(latest) : patch) };
    latestRef.current = next;
    updateExtension("onboarding", next);
  };
  const setVariables = (change: (variables: CharacterOnboardingVariable[]) => CharacterOnboardingVariable[]) =>
    update((latest) => ({ variables: change(latest.variables) }));
  const setCardVariables = (change: (variables: CharacterOnboardingVariable[]) => CharacterOnboardingVariable[]) =>
    update((latest) => ({ cardVariables: change(latest.cardVariables) }));

  // The text a card question's `{{name}}` has to appear in to be asked: what the
  // prompt macro-resolves for this character. Passing it lets the validator say
  // which card questions nothing uses yet.
  const cardFields: OnboardingCardFields = useMemo(
    () => ({
      description: formData.description,
      personality: formData.personality,
      backstory: (formData.extensions.backstory as string) ?? "",
      appearance: (formData.extensions.appearance as string) ?? "",
      scenario: formData.scenario,
      aboutMe: (formData.extensions.aboutMe as string) ?? "",
      convoBehavior: readConvoBehaviorInstruction(formData.extensions.convoBehavior),
    }),
    [
      formData.description,
      formData.personality,
      formData.scenario,
      formData.extensions.backstory,
      formData.extensions.appearance,
      formData.extensions.aboutMe,
      formData.extensions.convoBehavior,
    ],
  );
  const issues = useMemo(() => validateOnboarding(onboarding, cardFields), [onboarding, cardFields]);
  const plainIfFields = new Set<OnboardingPersonaField>();
  const unknownNames: Partial<Record<OnboardingPersonaField, string[]>> = {};
  for (const issue of issues) {
    if (issue.code === "plainIf") plainIfFields.add(issue.field);
    else if (issue.code === "unknownName") (unknownNames[issue.field] ??= []).push(issue.name);
  }
  // An issue carries its question's id and name but no list tag, and the two
  // lists may repeat an id (withUniqueOnboardingIds keeps ids unique per list, not
  // across them). The pair is therefore what says which list an issue is about,
  // bar a question typed identically into both — same id, same name, which
  // `duplicateName` reports anyway. ponytail: a `list` on OnboardingIssue would
  // make this exact, but that changes a shared result shape every caller reads.
  const questionKey = (variableId: string, name: string) => `${variableId}\u0000${name}`;
  const issuesByQuestion = (
    variables: CharacterOnboardingVariable[],
    unusedKey: string | undefined,
  ): Record<string, string> => {
    const keys = new Set(variables.map((variable) => questionKey(variable.id, variable.variableName)));
    const messages: Record<string, string> = {};
    // One message per question, and a real problem wins over the "unused" warning.
    for (const issue of [...issues].sort((a, b) => Number(a.code === "unused") - Number(b.code === "unused"))) {
      if (issue.code === "plainIf" || issue.code === "unknownName") continue;
      if (!keys.has(questionKey(issue.variableId, issue.name))) continue;
      const key = issue.code === "unused" && unusedKey ? unusedKey : ONBOARDING_ISSUE_KEYS[issue.code];
      messages[issue.variableId] ??= localizeUi(key, { value1: issue.name });
    }
    return messages;
  };
  const variableIssues = issuesByQuestion(onboarding.variables, undefined);
  // `unused` is the one code whose text differs: each list names its own fields.
  const cardVariableIssues = issuesByQuestion(
    onboarding.cardVariables ?? [],
    "ui.characters.onboarding.issueUnusedCard",
  );
  // A greeting that uses a persona question's name is filled in only when the
  // player creates that persona in the wizard; otherwise the tag shows as written.
  const greetingPersonaUses = useMemo(
    () =>
      findPersonaVariableUses(onboarding, [
        formData.first_mes,
        ...((formData.alternate_greetings as string[] | undefined) ?? []),
      ]),
    [onboarding, formData.first_mes, formData.alternate_greetings],
  );

  // Example answers, like the prompt-override preview: the first option of a
  // choice, the variable's own name for free text.
  const preview = useMemo(() => {
    // No prototype, so a question named `__proto__` or `toString` is just a key.
    const answers: OnboardingAnswers = Object.create(null);
    answers[ONBOARDING_PLAYER_VARIABLE] = { text: `‹${ONBOARDING_PLAYER_VARIABLE}›` };
    for (const variable of onboarding.variables) {
      const first = variable.options[0];
      answers[variable.variableName] = first ? { optionIds: [first.id] } : { text: `‹${variable.variableName}›` };
    }
    return {
      answers,
      persona: resolveOnboardingPersona(onboarding, answers),
      asked: getRelevantOnboardingVariables(onboarding, answers),
    };
  }, [onboarding]);
  const previewQuestions = useMemo(
    () => resolveOnboardingQuestions(onboarding, preview.answers, formData.name),
    [onboarding, preview.answers, formData.name],
  );
  const previewText = ONBOARDING_PERSONA_FIELDS.filter((field) => preview.persona[field])
    .map((field) => `${localizeUi(ONBOARDING_FIELD_COPY[field].title)}:\n${preview.persona[field]}`)
    .join("\n\n");
  const codeClass = "mari-editor-chip mari-editor-chip--accent rounded px-1 font-mono text-[0.625rem]";

  // Variable chips (like the prompt-override editor) show under the field last
  // focused; clicking one inserts it at the caret.
  const [activeField, setActiveField] = useState<OnboardingPersonaField | null>(null);
  const fieldRefs = useRef<Partial<Record<OnboardingPersonaField, HTMLTextAreaElement | null>>>({});
  const variableNames = [
    ...new Set(
      getOnboardingVariables(onboarding)
        .map((variable) => variable.variableName.trim())
        .filter(Boolean),
    ),
  ];
  const insertVariable = (field: OnboardingPersonaField, name: string) => {
    const token = "{{" + name + "}}";
    const textarea = fieldRefs.current[field];
    const current = latestRef.current[field];
    const start = textarea?.selectionStart ?? current.length;
    const end = textarea?.selectionEnd ?? current.length;
    update({ [field]: current.slice(0, start) + token + current.slice(end) });
    requestAnimationFrame(() => {
      textarea?.focus();
      textarea?.setSelectionRange(start + token.length, start + token.length);
    });
  };

  return (
    <div data-mari-field="extensions.onboarding">
      <SectionHeader
        title={localizeUi("editor.tabs.onboarding")}
        subtitle={localizeUi("ui.characters.onboarding.subtitle")}
        helpText={localizeUi("ui.characters.onboarding.tabHelp")}
      />
      {unreadable && (
        <div
          role="status"
          className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] p-3 text-xs"
        >
          <AlertTriangle size="0.875rem" className="shrink-0 text-[var(--marinara-app-accent-static)]" aria-hidden />
          <span className="min-w-0 flex-1">{localizeUi("ui.characters.onboarding.unreadable")}</span>
          <button
            type="button"
            onClick={() => updateExtension("onboarding", characterOnboardingSchema.parse({}))}
            className="mari-editor-action mari-editor-action--compact px-2 py-1 text-[0.625rem]"
          >
            {localizeUi("ui.characters.onboarding.startOver")}
          </button>
        </div>
      )}
      <SettingsSwitch
        label={<span className="font-medium">{localizeUi("ui.characters.onboarding.enable")}</span>}
        description={localizeUi("ui.characters.onboarding.enableHelp")}
        checked={onboarding.enabled}
        disabled={unreadable}
        onChange={(enabled) => update({ enabled })}
        labelPosition="start"
        className="justify-between rounded-xl border border-[var(--border)] bg-[var(--card)] p-4"
      />
      {onboarding.enabled && (
        <>
          {!hasOnboardingContent(onboarding) && (
            <p
              role="status"
              className="mt-3 flex items-start gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--card)] p-3 text-[0.6875rem] text-[var(--muted-foreground)]"
            >
              <AlertTriangle
                size="0.75rem"
                className="mt-0.5 shrink-0 text-[var(--marinara-app-accent-static)]"
                aria-hidden
              />
              <span>{localizeUi("ui.characters.onboarding.emptyOnboarding")}</span>
            </p>
          )}
          <div className="mari-editor-panel mt-4 space-y-2 p-3 text-xs">
            <p className="flex items-center gap-1.5 font-semibold">
              <Sparkles size="0.875rem" className="mari-chrome-accent-icon mari-accent-animated" />
              {localizeUi("ui.characters.onboarding.tutorialTitle")}
            </p>
            <ol className="list-decimal space-y-1.5 pl-5 text-[var(--muted-foreground)]">
              <li>
                {localizeUi("ui.characters.onboarding.tutorialQuestionsBefore")}{" "}
                <code className={codeClass}>faction</code>
                {localizeUi("ui.characters.onboarding.tutorialQuestionsMiddle")}{" "}
                <code className={codeClass}>{"{{faction}}"}</code>{" "}
                {localizeUi("ui.characters.onboarding.tutorialQuestionsAfter")}
              </li>
              <li>{localizeUi("ui.characters.onboarding.tutorialFields")}</li>
              <li>{localizeUi("ui.characters.onboarding.tutorialCardQuestions")}</li>
              <li>
                {localizeUi("ui.characters.onboarding.tutorialPlayerBefore")}{" "}
                <code className={codeClass}>{ONBOARDING_PLAYER_VARIABLE}</code>{" "}
                {localizeUi("ui.characters.onboarding.tutorialPlayerAfter")}
              </li>
              <li>
                {localizeUi("ui.characters.onboarding.tutorialIfBefore")}{" "}
                <code className={codeClass}>{"{{#if met == yes}}…{{/if}}"}</code>{" "}
                {localizeUi("ui.characters.onboarding.tutorialIfAfter")}
              </li>
            </ol>
            <p className="text-[var(--muted-foreground)]">
              {localizeUi("ui.characters.onboarding.tutorialResultBefore")}{" "}
              <code className={codeClass}>{localizeUi("ui.characters.onboarding.modalTitle")}</code>{" "}
              {localizeUi("ui.characters.onboarding.tutorialResultAfter")}
            </p>
          </div>
          <div className="mt-4">
            <EditorSectionJumps
              items={CHARACTER_ONBOARDING_SECTIONS.map((section) => ({
                id: section.id,
                // These two are new sections, so they name their key directly
                // instead of relying on `EditorSectionJumps`' English reverse
                // lookup. The older entries keep that bridge: their labels
                // ("Description", "Scenario", …) each match several unrelated
                // keys, but every candidate is the same word in every locale, so
                // resolving to the first is harmless. Tidy-up candidate, not a
                // bug — leave the shared primitive's contract alone.
                label: "labelKey" in section ? localizeUi(section.labelKey) : section.label,
              }))}
            />
          </div>
          <div className="space-y-10">
            <EditorSectionAnchor id="character-onboarding-card-questions">
              <p className="mb-2 text-xs text-[var(--muted-foreground)]">
                {localizeUi("ui.characters.onboarding.cardQuestionsHelp")}
              </p>
              <PresetVariablesEditor
                variant="onboarding-card"
                variables={onboarding.cardVariables}
                issues={cardVariableIssues}
                maxCount={MAX_CARD_VARIABLES}
                onCreate={() =>
                  setCardVariables((variables) =>
                    variables.length >= MAX_CARD_VARIABLES
                      ? variables
                      : [...variables, createOnboardingVariable(variables, latestRef.current.variables)],
                  )
                }
                onUpdate={(variableId, patch) =>
                  setCardVariables((variables) =>
                    variables.map((variable) => (variable.id === variableId ? { ...variable, ...patch } : variable)),
                  )
                }
                onDelete={(variableId) =>
                  setCardVariables((variables) => variables.filter((variable) => variable.id !== variableId))
                }
                onReorder={(variableIds) =>
                  setCardVariables((variables) => {
                    const pool = new Map(variables.map((variable) => [variable.id, variable]));
                    const ordered = variableIds.flatMap((id) => {
                      const variable = pool.get(id);
                      pool.delete(id);
                      return variable ? [variable] : [];
                    });
                    return [...ordered, ...pool.values()];
                  })
                }
              />
            </EditorSectionAnchor>
            <EditorSectionAnchor id="character-onboarding-questions">
              <PresetVariablesEditor
                variant="onboarding"
                variables={onboarding.variables}
                issues={variableIssues}
                maxCount={ONBOARDING_MAX_QUESTIONS}
                onCreate={() =>
                  setVariables((variables) =>
                    variables.length >= ONBOARDING_MAX_QUESTIONS
                      ? variables
                      : [...variables, createOnboardingVariable(variables, latestRef.current.cardVariables)],
                  )
                }
                onUpdate={(variableId, patch) =>
                  setVariables((variables) =>
                    variables.map((variable) => (variable.id === variableId ? { ...variable, ...patch } : variable)),
                  )
                }
                onDelete={(variableId) =>
                  setVariables((variables) => variables.filter((variable) => variable.id !== variableId))
                }
                onReorder={(variableIds) =>
                  // Each question is taken once, so a reorder can never grow the list.
                  setVariables((variables) => {
                    const pool = new Map(variables.map((variable) => [variable.id, variable]));
                    const ordered = variableIds.flatMap((id) => {
                      const variable = pool.get(id);
                      pool.delete(id);
                      return variable ? [variable] : [];
                    });
                    return [...ordered, ...pool.values()];
                  })
                }
              />
              {greetingPersonaUses.size > 0 && (
                <p role="status" className="mt-1.5 flex items-start gap-1 text-[0.625rem] text-[var(--foreground)]">
                  <AlertTriangle
                    size="0.625rem"
                    className="mt-0.5 shrink-0 text-[var(--marinara-app-accent-static)]"
                    aria-hidden
                  />
                  <span>
                    {localizeUi("ui.characters.onboarding.personaQuestionInGreeting", {
                      value1: [...greetingPersonaUses].map((name) => `{{${name}}}`).join(", "),
                    })}
                  </span>
                </p>
              )}
            </EditorSectionAnchor>
            {/* One anchor and one nav chip for the whole group: the five fields
                below are a single template a card provides, so listing five
                separate chips said the same thing five times. This mirrors
                Dialogue & Greetings, which is one chip over several fields. */}
            <EditorSectionAnchor id="character-onboarding-template">
              <SectionHeader
                className="mt-6"
                title={localizeUi("ui.characters.onboarding.personaTemplate")}
                subtitle={localizeUi("ui.characters.onboarding.personaTemplateHelp")}
              />
            </EditorSectionAnchor>
            {ONBOARDING_PERSONA_FIELDS.map((field) => {
              const copy = ONBOARDING_FIELD_COPY[field];
              return (
                <div key={field}>
                  <TextareaTab
                    cardId={characterId}
                    title={localizeUi(copy.title)}
                    subtitle={localizeUi(copy.subtitle)}
                    value={onboarding[field]}
                    onChange={(value) => update({ [field]: value })}
                    placeholder={localizeUi(copy.placeholder)}
                    rows={copy.rows}
                    textareaRef={(element) => {
                      fieldRefs.current[field] = element;
                    }}
                    onFocus={() => setActiveField(field)}
                    footer={
                      activeField === field && variableNames.length > 0 ? (
                        <div className="flex flex-col gap-1">
                          <span className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                            {localizeUi("ui.panels.promptoverrideseditorbody.availableVariables")}
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {variableNames.map((name) => (
                              <VariableChip key={name} name={name} onInsert={(chip) => insertVariable(field, chip)} />
                            ))}
                          </div>
                        </div>
                      ) : undefined
                    }
                  />
                  {plainIfFields.has(field) && (
                    <p
                      role="status"
                      className="mt-1.5 flex flex-wrap items-center gap-1 text-[0.625rem] text-[var(--foreground)]"
                    >
                      <AlertTriangle
                        size="0.625rem"
                        className="shrink-0 text-[var(--marinara-app-accent-static)]"
                        aria-hidden
                      />
                      {localizeUi("ui.characters.onboarding.plainIfBefore")}{" "}
                      <code className={codeClass}>{"{{#if …}}"}</code>{" "}
                      {localizeUi("ui.characters.onboarding.plainIfAfter")}
                    </p>
                  )}
                  {unknownNames[field] && (
                    <p
                      role="status"
                      className="mt-1.5 flex flex-wrap items-center gap-1 text-[0.625rem] text-[var(--foreground)]"
                    >
                      <AlertTriangle
                        size="0.625rem"
                        className="shrink-0 text-[var(--marinara-app-accent-static)]"
                        aria-hidden
                      />
                      {localizeUi("ui.characters.onboarding.unknownNames", {
                        value1: unknownNames[field].join(", "),
                      })}
                    </p>
                  )}
                </div>
              );
            })}
            <EditorSectionAnchor id="character-onboarding-preview">
              <div className="mari-editor-panel space-y-2 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">
                    {localizeUi("ui.panels.promptoverrideseditorbody.renderedPreview")}
                  </span>
                  <span className="text-[0.625rem] text-[var(--muted-foreground)]">
                    {localizeUi("ui.panels.promptoverrideseditorbody.exampleValues")}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[0.625rem] text-[var(--muted-foreground)]">
                  <span>{localizeUi("ui.characters.onboarding.questionsAsked")}</span>
                  {preview.asked.map((variable) => (
                    <span key={variable.id} className="mari-editor-chip px-1.5 py-0.5">
                      {previewQuestions.get(variable.id) ||
                        (variable.variableName === ONBOARDING_PLAYER_VARIABLE
                          ? localizeUi("ui.characters.onboarding.nameQuestion")
                          : variable.variableName)}
                    </span>
                  ))}
                </div>
                <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-md bg-[var(--secondary)]/70 p-2 font-mono text-[0.6875rem] leading-relaxed text-[var(--foreground)]">
                  {previewText || localizeUi("ui.panels.promptoverrideseditorbody.nothingToPreview")}
                </pre>
              </div>
            </EditorSectionAnchor>
          </div>
        </>
      )}
    </div>
  );
}

function CharacterSummaryField({
  formData,
  updateField,
  actions,
  footer,
}: {
  formData: CharacterData;
  updateField: <K extends keyof CharacterData>(key: K, value: CharacterData[K]) => void;
  actions: ReactNode;
  footer?: ReactNode;
}) {
  const { t: localizeUi } = useUiTranslation();
  const characterId = useUIStore((state) => state.characterDetailId);
  return (
    <div className="mari-editor-panel space-y-3 p-3" data-mari-field="summary">
      <div className="flex items-start justify-between gap-3">
        <SectionHeader
          title={localizeUi("ui.characters.summary.label")}
          subtitle={localizeUi("ui.characters.summary.help")}
        />
        {actions}
      </div>
      <MariFieldReview field="summary">
        <MacroTextarea
          value={formData.summary ?? ""}
          onChange={(value) => updateField("summary", value)}
          rows={4}
          title={localizeUi("ui.characters.summary.label")}
          ariaLabel={localizeUi("ui.characters.summary.label")}
          placeholder={
            localizeUi("ui.characters.summary.placeholder") + " " + localizeUi("ui.cardFields.seedPlaceholder")
          }
          showMarkdownPreview
          showTokenCount
          selfCharacterId={characterId}
          className="w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--secondary)] p-3 text-sm leading-relaxed outline-none placeholder:text-[var(--muted-foreground)]/40 focus:border-[var(--primary)]/40 focus:ring-1 focus:ring-[var(--primary)]/20"
        />
      </MariFieldReview>
      {footer}
    </div>
  );
}

/** Connects the character editor's unsaved card draft to Conversation profile controls. */
function ConvoTab({
  formData,
  updateExtension,
  kind,
  characterId,
}: {
  formData: CharacterData;
  updateExtension: (key: string, value: unknown) => void;
  kind: "character" | "persona";
  characterId?: string;
}) {
  const ext = formData.extensions;
  const { t: localizeUi } = useUiTranslation();
  // The Conversation prompt resolves About me and Behavior like the Card tab's
  // fields, so the card's character questions are offered here too (#10001).
  const chipNames = useMemo(() => {
    if (kind !== "character") return [];
    const parsed = characterOnboardingSchema.safeParse(ext.onboarding ?? {});
    return getCardVariableChipNames(parsed.success ? parsed.data : null);
  }, [ext.onboarding, kind]);
  const generateCharacterConvoProfile = useGenerateCharacterConvoProfile();
  const currentCharacterIdRef = useRef(characterId);
  currentCharacterIdRef.current = characterId;
  const currentConvoProfileDraft = {
    name: formData.name,
    description: formData.description,
    personality: formData.personality,
    scenario: formData.scenario,
    backstory: (ext.backstory as string) ?? "",
    appearance: (ext.appearance as string) ?? "",
  };
  const currentConvoProfileDraftRef = useRef(currentConvoProfileDraft);
  currentConvoProfileDraftRef.current = currentConvoProfileDraft;
  const [scheduleOpen, setScheduleOpen] = useState(false);
  // The schedule is runtime state, not card content, so it saves on its own
  // rather than through the editor form. Routing it through `updateExtension`
  // would mark the card dirty and raise a discard prompt for a routine that is
  // regenerated every week.
  const updateCharacter = useUpdateCharacter();
  const savedCharacter = useCharacter(characterId ?? null);
  const savedData = readSavedCardData(savedCharacter.data);
  const savedExtensions = savedData?.extensions;
  // Read the saved card, not the form: the schedule saves on its own, so the
  // in-progress form copy goes stale as soon as the editor writes one.
  const schedule =
    (savedExtensions?.conversationSchedule as WeekSchedule | undefined) ??
    (ext.conversationSchedule as WeekSchedule | undefined);
  // Shared time: the characters this schedule is linked with, named on the schedule card.
  const { data: characterRows } = useCharacters(kind === "character" && !!characterId);
  const { data: personaCardRows } = usePersonaCardRows(kind === "character" && !!characterId);
  // And the linked ones whose schedule changed since this one was planned around it.
  const { sharedTimeNames, outOfDateNames } = useMemo(() => {
    if (kind !== "character" || !characterId) return { sharedTimeNames: [], outOfDateNames: [] };
    const roster = readScheduleLinkRoster(characterRows);
    for (const [id, entry] of readScheduleLinkRoster(personaCardRows)) if (!roster.has(id)) roster.set(id, entry);
    return {
      sharedTimeNames: getLinkedCharacterNames(roster, characterId),
      outOfDateNames: getOutOfDateLinkPartners(roster, characterId, schedule).map((partner) => partner.name),
    };
  }, [characterId, characterRows, personaCardRows, kind, schedule]);
  return (
    // Key by the edited character so transient edit state resets on switch. The
    // editor reuses this component instance while moving between characters.
    <>
      <ConvoProfileFields
        key={characterId ?? "new-character"}
        kind={kind}
        entityKey={characterId ?? "new-character"}
        baseName={formData.name}
        displayName={(ext.convoDisplayName as string) ?? ""}
        onDisplayNameChange={(v) => updateExtension("convoDisplayName", v)}
        displayNameInCard={ext.convoDisplayNameInCard === true}
        onDisplayNameInCardChange={(v) => updateExtension("convoDisplayNameInCard", v)}
        aboutMe={(ext.aboutMe as string) ?? ""}
        onAboutMeChange={(v) => updateExtension("aboutMe", v)}
        behavior={ext.convoBehavior as ConvoBehaviorConfig | undefined}
        onBehaviorChange={(b) => updateExtension("convoBehavior", b)}
        renderVariableChips={
          chipNames.length > 0
            ? (insert) => (
                <div className="flex flex-col gap-1">
                  <span className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                    {localizeUi("ui.panels.promptoverrideseditorbody.availableVariables")}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {chipNames.map((name) => (
                      <VariableChip key={name} name={name} onInsert={insert} />
                    ))}
                  </div>
                </div>
              )
            : undefined
        }
        generateConvoProfile={
          characterId
            ? (target) =>
                (() => {
                  const draft = currentConvoProfileDraftRef.current;
                  return generateCharacterConvoProfile
                    .mutateAsync({
                      id: characterId,
                      target,
                      draft,
                    })
                    .then((result) => {
                      const currentDraft = currentConvoProfileDraftRef.current;
                      const draftUnchanged = Object.keys(draft).every(
                        (key) => draft[key as keyof typeof draft] === currentDraft[key as keyof typeof currentDraft],
                      );
                      return currentCharacterIdRef.current === characterId && draftUnchanged ? result : null;
                    });
                })()
            : undefined
        }
        schedule={schedule}
        scheduleSharedWith={sharedTimeNames}
        scheduleOutOfDateWith={outOfDateNames}
        onEditSchedule={
          kind === "character" && characterId
            ? () =>
                // New layout: the schedule editor is the Character schedules page, opened on this character.
                isOverhaulLook() ? useOverhaulStore.getState().openSchedules(characterId) : setScheduleOpen(true)
            : undefined
        }
      />
      {/* No chatId: the schedule belongs to the character, so the editor works
        without a chat open. The draft routes fall back to the default connection. */}
      <CharacterScheduleEditorModal
        open={scheduleOpen && !!characterId}
        characterId={characterId ?? ""}
        characterName={formData.name}
        schedule={schedule}
        onClose={() => setScheduleOpen(false)}
        onSave={(savedCharacterId, updated, links) =>
          // The editor waits for this and shows a failure itself.
          updateCharacter.mutateAsync({
            id: savedCharacterId,
            data: {
              extensions: { conversationSchedule: updated, ...(links ? { conversationScheduleLinks: links } : {}) },
            },
            skipVersionSnapshot: true,
          })
        }
      />
    </>
  );
}

function MetadataTab({
  characterId,
  formData,
  characterComment,
  updateCharacterComment,
  updateField,
  updateExtension,
  newTag,
  setNewTag,
  addTag,
  removeTag,
  removeAllTags,
  avatarPreview,
  onSelectAvatar,
  onGenerateAvatar,
  onEditAvatar,
  avatarEditPreparing,
  onOpenGallery,
  imageGenerationAvailable,
  avatarUploading,
  onRemoveAvatar,
  removingAvatar,
  hasUnsavedChanges,
  onSplitDescription,
  compact = false,
}: {
  /** UI overhaul: name, title, avatar and tags live in the left rail instead. */
  compact?: boolean;
  characterId: string | null;
  formData: CharacterData;
  characterComment: string;
  updateCharacterComment: (value: string) => void;
  updateField: <K extends keyof CharacterData>(key: K, value: CharacterData[K]) => void;
  updateExtension: (key: string, value: unknown) => void;
  newTag: string;
  setNewTag: (v: string) => void;
  addTag: (value?: string) => void;
  removeTag: (tag: string) => void;
  removeAllTags: () => void;
  avatarPreview: string | null;
  onSelectAvatar: () => void;
  onGenerateAvatar: () => void;
  onEditAvatar?: () => void;
  avatarEditPreparing: boolean;
  onOpenGallery?: () => void;
  imageGenerationAvailable: boolean;
  avatarUploading: boolean;
  onRemoveAvatar: () => void;
  removingAvatar: boolean;
  hasUnsavedChanges: boolean;
  onSplitDescription: () => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const { t } = useTranslation();
  const [tagSuggestionsOpen, setTagSuggestionsOpen] = useState(false);
  const [activeTagSuggestionIndex, setActiveTagSuggestionIndex] = useState(-1);
  // The whole library is only downloaded once the tag field is first focused.
  const [tagCatalogRequested, setTagCatalogRequested] = useState(false);
  const { data: allCharacters } = useAllCharacterCatalog(tagCatalogRequested);
  const tagListboxId = useId();
  const talkativenessId = useId();
  // A card saved without one (an import or an older Mari card) reads as the schema default, not "NaN%".
  const rawTalkativeness = formData.extensions.talkativeness as number | null | undefined;
  const talkativeness =
    typeof rawTalkativeness === "number" && Number.isFinite(rawTalkativeness) ? rawTalkativeness : 0.5;
  const tagSuggestionsContainerRef = useRef<HTMLDivElement>(null);
  const tagSuggestionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const existingTagCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const character of allCharacters ?? []) {
      for (const tag of character.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [allCharacters]);
  const existingTagSet = useMemo(() => new Set(formData.tags.map((tag) => tag.toLowerCase())), [formData.tags]);
  const tagFilter = newTag.split(",").at(-1)?.trim().toLowerCase() ?? "";
  const tagSuggestions = existingTagCounts
    .filter(([tag]) => !existingTagSet.has(tag.toLowerCase()) && tag.toLowerCase().includes(tagFilter))
    .slice(0, MAX_TAG_SUGGESTIONS);
  const tagSuggestionsShown = tagSuggestionsOpen && tagSuggestions.length > 0;
  const activeSuggestionIndex = activeTagSuggestionIndex < tagSuggestions.length ? activeTagSuggestionIndex : -1;
  const pickTagSuggestion = (tag: string) => {
    // Replace only the part being typed, so earlier comma-separated tags in the draft are kept.
    addTag([...newTag.split(",").slice(0, -1), tag].join(","));
    setTagSuggestionsOpen(false);
    setActiveTagSuggestionIndex(-1);
  };
  useEffect(() => {
    if (!tagSuggestionsOpen || activeSuggestionIndex < 0) return;
    tagSuggestionRefs.current[activeSuggestionIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeSuggestionIndex, tagSuggestionsOpen]);
  // Read existing crop in either current or legacy shape; the widget handles both
  // and writes back the current shape on first interaction.
  const savedCrop = normalizeAvatarCrop(formData.extensions.avatarCrop);
  const overhaulMeta = useOverhaulLook();
  const copyCharacterId = async () => {
    if (!characterId) return;
    const copied = await copyToClipboard(characterId);
    if (copied) toast.success(localizeUi("ui.characters.metadatatab.characterIdCopied"));
    else toast.error(localizeUi("ui.characters.metadatatab.couldNotCopyTheCharacterId"));
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        // The new layout's rail calls this section Details; its title says the same (QC panel 5, p3-09).
        title={localizeUi(overhaulMeta ? "editor.tabs.details" : "editor.tabs.metadata")}
        subtitle={localizeUi("ui.characters.metadatatab.basicCharacterInfoAvatarNameTitleCreatorVersionTags")}
        helpText={CHARACTER_METADATA_HELP}
      />

      {characterId && !overhaulMeta && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--secondary)]/70 px-3 py-2">
          <span className="text-[0.625rem] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
            {localizeUi("ui.characters.metadatatab.characterId")}
          </span>
          <code className="min-w-0 flex-1 break-all rounded-lg bg-[var(--background)] px-2 py-1 text-[0.6875rem] text-[var(--foreground)]">
            {characterId}
          </code>
          <button
            type="button"
            onClick={async () => {
              const copied = await copyToClipboard(characterId);
              if (copied) toast.success(localizeUi("ui.characters.metadatatab.characterIdCopied"));
              else toast.error(localizeUi("ui.characters.metadatatab.couldNotCopyTheCharacterId"));
            }}
            className="mari-editor-action inline-flex h-8 px-2 text-[0.6875rem]"
            title={localizeUi("ui.characters.metadatatab.copyCharacterId")}
          >
            <Copy size="0.75rem" />
            {localizeUi("lorebook.editor.batch.copy")}
          </button>
        </div>
      )}

      {compact && !avatarPreview ? null : (
        <div className="space-y-1.5" id="ov-avatar-crop">
          <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--muted-foreground)]">
            {t("editor.avatar.label")}
            <HelpTooltip text={t("editor.avatar.character.help")} />
          </span>

          {/* Avatar Crop */}
          {avatarPreview && (
            <AvatarCropWidget
              src={avatarPreview}
              alt={formData.name}
              crop={savedCrop}
              onChange={(next) => updateExtension("avatarCrop", next)}
              onRemove={onRemoveAvatar}
              removing={removingAvatar}
            />
          )}

          {compact ? null : (
            <AvatarReplaceActions
              hasAvatar={Boolean(avatarPreview)}
              uploading={avatarUploading}
              generationAvailable={imageGenerationAvailable}
              onUpload={onSelectAvatar}
              onGenerate={onGenerateAvatar}
              onEdit={onEditAvatar}
              editing={avatarEditPreparing}
              onOpenGallery={onOpenGallery}
              hint={t("editor.avatar.character.cardHint")}
            />
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <CardIdentityFields
          kind="character"
          fields={{ name: formData.name, creator: formData.creator, comment: characterComment }}
          onChange={(key, value) => {
            if (key === "comment") updateCharacterComment(value);
            else if (key !== "phoneticName") updateField(key, value);
          }}
          hide={compact ? ["name", "comment"] : undefined}
          otherNames={
            <NameAliasesSection
              kind="character"
              aliases={
                Array.isArray(formData.extensions.nameAliases)
                  ? formData.extensions.nameAliases.filter((alias): alias is string => typeof alias === "string")
                  : []
              }
              onChange={(next) => updateExtension("nameAliases", next)}
              nameColor={(formData.extensions.nameColor as string | undefined) || undefined}
            />
          }
        />
        {overhaulMeta && characterId ? (
          <CopyIdLine
            label={localizeUi("ui.characters.metadatatab.characterId")}
            id={characterId}
            copyLabel={localizeUi("ui.characters.metadatatab.copyCharacterId")}
            onCopy={() => void copyCharacterId()}
          />
        ) : null}
        <div className="space-y-1.5" data-mari-field="character_version">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--muted-foreground)]">
              {localizeUi("ui.characters.metadatatab.version")}{" "}
              <HelpTooltip
                text={localizeUi("ui.characters.metadatatab.versionNumberForTrackingChangesToThisCharacterDefinition")}
              />
            </span>
            <SettingsSwitch
              checked={formData.extensions.versioningEnabled !== false}
              onChange={(enabled) => {
                updateExtension("versioningEnabled", enabled);
                if (enabled && !formData.character_version.trim()) updateField("character_version", "1.0");
              }}
              label={localizeUi("ui.cardversionhistory.automaticVersioning")}
              labelPosition="end"
              title={localizeUi("ui.cardversionhistory.versionHistoryDescription")}
              className="min-h-11 gap-2 rounded-md px-1 py-0"
              labelClassName="text-xs font-medium text-[var(--muted-foreground)]"
            />
          </div>
          <MariFieldReview field="character_version">
            <input
              value={formData.character_version}
              onChange={(e) => updateField("character_version", e.target.value)}
              aria-label={localizeUi("ui.characters.metadatatab.version")}
              disabled={formData.extensions.versioningEnabled === false}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--secondary)] px-3 py-2 text-sm outline-none focus:border-[var(--primary)]/40 focus:ring-1 focus:ring-[var(--primary)]/20 disabled:cursor-not-allowed disabled:opacity-50"
              placeholder="1.0"
            />
          </MariFieldReview>
          <button
            type="button"
            onClick={onSplitDescription}
            disabled={!formData.description.trim()}
            title={localizeUi("ui.characters.metadatatab.splitDescriptionHelp")}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--secondary)] px-3 py-2 text-xs font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Scissors size="0.875rem" />
            {localizeUi("ui.characters.metadatatab.splitDescription")}
          </button>
        </div>
        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--muted-foreground)]">
            <label htmlFor={talkativenessId}>{localizeUi("ui.characters.metadatatab.talkativeness")}</label>{" "}
            <HelpTooltip text={localizeUi("ui.characters.metadatatab.howOftenThisCharacterSpeaksInGroupChats0")} />
          </span>
          <input
            id={talkativenessId}
            type="range"
            min={0}
            max={1}
            step={0.05}
            aria-valuetext={`${Math.round(talkativeness * 100)}%`}
            value={talkativeness}
            onChange={(e) => updateExtension("talkativeness", parseFloat(e.target.value))}
            className="w-full accent-[var(--primary)]"
          />
          <span className="text-[0.625rem] text-[var(--muted-foreground)]" aria-hidden="true">
            {Math.round(talkativeness * 100)}%
          </span>
        </div>
        {/* The whole row, so a revision's details read in full instead of cut beside Talkativeness (panel 4 #49). */}
        <div className="col-span-full">
          <CharacterVersionHistoryPanel
            characterId={characterId}
            currentData={formData}
            currentComment={characterComment}
            currentAvatarPath={avatarPreview}
            hasUnsavedChanges={hasUnsavedChanges}
          />
        </div>
      </div>

      {/* Tags */}
      <div className={cn("space-y-2", compact && "hidden")} data-mari-field="tags">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--muted-foreground)]">
            {localizeUi("ui.characters.metadatatab.tags")}{" "}
            <HelpTooltip
              text={localizeUi("ui.characters.metadatatab.labelsForOrganizingCharactersUseTagsLikeFantasySci")}
            />
          </span>
          {formData.tags.length > 0 && (
            <button
              type="button"
              onClick={removeAllTags}
              className="mari-editor-action mari-editor-action--compact px-2.5 py-1 text-[0.6875rem]"
            >
              {localizeUi("ui.characters.metadatatab.removeAll")}
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {formData.tags.map((tag) => (
            <span key={tag} className="mari-chrome-control mari-chrome-control--compact group/tag">
              <Tag size="0.625rem" />
              {tag}
              <button
                type="button"
                onClick={() => removeTag(tag)}
                className="mari-hit-24 ml-0.5 rounded-full p-0.5 transition-colors hover:bg-[var(--primary)]/15 hover:text-[var(--primary)]"
                title={localizeUi("ui.characters.metadatatab.removeTagValue1", { value1: tag })}
                aria-label={localizeUi("ui.characters.metadatatab.removeTagValue1", { value1: tag })}
              >
                <X size="0.625rem" />
              </button>
            </span>
          ))}
        </div>
        <div className="flex gap-1.5">
          <div ref={tagSuggestionsContainerRef} className="relative min-w-0 flex-1">
            <input
              value={newTag}
              onFocus={() => {
                setTagCatalogRequested(true);
                setTagSuggestionsOpen(true);
                setActiveTagSuggestionIndex(-1);
              }}
              onBlur={(event) => {
                if (
                  !(event.relatedTarget instanceof Node) ||
                  !tagSuggestionsContainerRef.current?.contains(event.relatedTarget)
                ) {
                  setTagSuggestionsOpen(false);
                  setActiveTagSuggestionIndex(-1);
                }
              }}
              onChange={(event) => {
                setNewTag(event.target.value);
                setActiveTagSuggestionIndex(-1);
                setTagSuggestionsOpen(true);
              }}
              onKeyDown={(event) => {
                // Keys pressed while an input method is composing belong to the composition.
                if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                if (event.key === "ArrowDown" && tagSuggestions.length > 0) {
                  event.preventDefault();
                  setTagSuggestionsOpen(true);
                  setActiveTagSuggestionIndex((current) => (current < 0 ? 0 : (current + 1) % tagSuggestions.length));
                } else if (event.key === "ArrowUp" && tagSuggestions.length > 0) {
                  event.preventDefault();
                  setTagSuggestionsOpen(true);
                  setActiveTagSuggestionIndex((current) =>
                    current < 0
                      ? tagSuggestions.length - 1
                      : (current - 1 + tagSuggestions.length) % tagSuggestions.length,
                  );
                } else if (event.key === "Enter") {
                  event.preventDefault();
                  if (tagSuggestionsOpen && activeSuggestionIndex >= 0) {
                    pickTagSuggestion(tagSuggestions[activeSuggestionIndex][0]);
                  } else {
                    addTag();
                  }
                } else if (event.key === "Escape" && tagSuggestionsOpen) {
                  event.preventDefault();
                  setTagSuggestionsOpen(false);
                  setActiveTagSuggestionIndex(-1);
                }
              }}
              role="combobox"
              aria-label={localizeUi("ui.characters.metadatatab.tags")}
              aria-autocomplete="list"
              aria-expanded={tagSuggestionsShown}
              aria-controls={tagSuggestionsShown ? tagListboxId : undefined}
              aria-activedescendant={
                tagSuggestionsShown && activeSuggestionIndex >= 0
                  ? `${tagListboxId}-${activeSuggestionIndex}`
                  : undefined
              }
              placeholder={localizeUi("ui.characters.metadatatab.addTag")}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--secondary)] px-3 py-1.5 text-xs outline-none focus:border-[var(--primary)]/40"
            />
            {tagSuggestionsShown && (
              <div
                id={tagListboxId}
                role="listbox"
                aria-label={localizeUi("ui.characters.metadatatab.tags")}
                className="absolute z-30 mt-1 max-h-48 w-full overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--background)] py-1 shadow-lg"
              >
                {tagSuggestions.map(([tag, count], index) => (
                  <button
                    key={tag}
                    ref={(element) => {
                      tagSuggestionRefs.current[index] = element;
                    }}
                    id={`${tagListboxId}-${index}`}
                    type="button"
                    role="option"
                    tabIndex={-1}
                    aria-selected={index === activeSuggestionIndex}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => pickTagSuggestion(tag)}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs transition-colors",
                      index === activeSuggestionIndex
                        ? "bg-[var(--primary)]/10 text-[var(--primary)]"
                        : "text-[var(--foreground)] hover:bg-[var(--secondary)]",
                    )}
                  >
                    <span className="min-w-0 truncate">{tag}</span>
                    <span className="shrink-0 text-[0.625rem] text-[var(--muted-foreground)]">{count}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => addTag()}
            className="mari-chrome-control mari-chrome-control--compact mari-chrome-control--selected px-3 py-1.5"
          >
            {localizeUi("ui.characters.metadatatab.add")}
          </button>
        </div>
      </div>

      {/* Creator Notes */}
      <div className="block space-y-1.5" data-mari-field="creator_notes">
        <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--muted-foreground)]">
          {localizeUi("ui.characters.metadatatab.creatorNotes")}{" "}
          <HelpTooltip text={localizeUi("ui.characters.metadatatab.privateNotesAboutThisCharacterTipsForUseKnown")} />
        </span>
        <MariFieldReview field="creator_notes">
          <MacroTextarea
            value={formData.creator_notes}
            onChange={(value) => updateField("creator_notes", value)}
            rows={4}
            title={localizeUi("ui.characters.metadatatab.creatorNotes")}
            showMarkdownPreview
            selfCharacterId={characterId}
            className="w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--secondary)] p-3 text-sm outline-none placeholder:text-[var(--muted-foreground)]/40 focus:border-[var(--primary)]/40 focus:ring-1 focus:ring-[var(--primary)]/20"
            placeholder={localizeUi("ui.characters.metadatatab.notesAboutThisCharacterIntendedUseTipsForBest")}
          />
        </MariFieldReview>
      </div>
    </div>
  );
}

const VERSION_COMPARE_FIELDS: Array<{ key: string; label: string; labelKey?: string }> = [
  { key: "name", label: "Name" },
  { key: "summary", label: "Summary" },
  { key: "description", label: "Description" },
  { key: "personality", label: "Personality" },
  { key: "scenario", label: "Scenario" },
  { key: "first_mes", label: "First message" },
  { key: "mes_example", label: "Example dialogue" },
  { key: "extensions.backstory", label: "Backstory" },
  { key: "extensions.appearance", label: "Appearance" },
  { key: "extensions.publicFace", label: "Public summary", labelKey: "chat.settings.inlineEditor.fields.publicFace" },
  { key: "extensions.imageAppearance", label: "Image appearance override" },
  { key: "extensions.imageAppearanceEnabled", label: "Use Image Appearance Override" },
  {
    key: "extensions.imageNegativeTags",
    label: "Negative image tags",
    labelKey: "ui.cards.appearanceImageTags.negativeTags",
  },
  { key: "creator_notes", label: "Creator notes" },
  { key: "system_prompt", label: "System prompt" },
  { key: "post_history_instructions", label: "Post-history instructions" },
];

/**
 * #7053: the avatar / character-sheet generator seeds its editable prompt with
 * the card appearance. It must seed the image override instead when one is on
 * and filled, or the generated portrait ignores the very tags the user wrote
 * for image models. Mirrors `readImageAppearanceOverride` in shared, but the
 * editor holds a draft `extensions` object rather than a stored card.
 */
function imageAppearanceGeneratorSeed(extensions: Record<string, unknown>, fallback: string | undefined): string {
  const enabled = extensions.imageAppearanceEnabled === true;
  const override = typeof extensions.imageAppearance === "string" ? extensions.imageAppearance.trim() : "";
  if (enabled && override) return override;
  return fallback ?? "";
}

/** The draft's negative tags for the avatar generator: only while the image tags checkmark is on. */
function imageNegativeTagsGeneratorSeed(extensions: Record<string, unknown>): string {
  if (extensions.imageAppearanceEnabled !== true) return "";
  return typeof extensions.imageNegativeTags === "string" ? extensions.imageNegativeTags.trim() : "";
}

function getVersionFieldValue(data: CharacterData, key: string): string {
  if (key.startsWith("extensions.")) {
    const extensionKey = key.split(".")[1] ?? "";
    const value = data.extensions?.[extensionKey];
    // #7053: the image-appearance switch is a boolean. Render it as On/Off so a
    // comparison shows the toggle change that decides which text image prompts
    // use, instead of collapsing to "" and hiding it.
    if (typeof value === "boolean") return value ? "On" : "Off";
    return typeof value === "string" ? value : "";
  }
  const value = data[key as keyof CharacterData];
  if (Array.isArray(value)) return value.join(", ");
  return typeof value === "string" ? value : "";
}

function CharacterVersionHistoryPanel({
  characterId,
  currentData,
  currentComment,
  currentAvatarPath,
  hasUnsavedChanges,
}: {
  characterId: string | null;
  currentData: CharacterData;
  currentComment: string;
  currentAvatarPath: string | null;
  hasUnsavedChanges: boolean;
}) {
  const { t: localizeUi } = useUiTranslation();
  const { data: versions = [], isLoading } = useCardVersions<CharacterCardVersion>("character", characterId);
  const restoreVersion = useRestoreCardVersion("character");
  const deleteVersion = useDeleteCardVersion("character");
  const renameVersion = useRenameCardVersion("character");
  const resetVersions = useResetCardVersions("character");
  const [selectedVersion, setSelectedVersion] = useState<CharacterCardVersion | null>(null);
  // The compare window lists only the fields that changed unless asked for all (panel 4 #49).
  const [changesOnly, setChangesOnly] = useState(COMPARE_CHANGES_ONLY_BY_DEFAULT);
  const savedVersionCount = versions.filter((version) => !version.isCurrent).length;
  const getVersionTitle = (version: CharacterCardVersion) => getCardVersionTitle(version, localizeUi);
  const versionMutationPending =
    restoreVersion.isPending || deleteVersion.isPending || renameVersion.isPending || resetVersions.isPending;

  if (!characterId) return null;

  const handleRestore = async (version: CharacterCardVersion) => {
    const confirmed = await showConfirmDialog({
      title: localizeUi("ui.characters.characterversionhistorypanel.restoreCharacterVersion"),
      message: localizeUi("ui.characters.characterversionhistorypanel.restoreValue1ToValue2TheCurrentCardWillBecome", {
        value1: currentData.name || localizeUi("ui.characters.charactereditor.thisCharacter"),
        value2: getVersionTitle(version),
      }),
      confirmLabel: localizeUi("ui.chat.databaseworkspaceapprovalcard.restore"),
    });
    if (!confirmed) return;
    try {
      await restoreVersion.mutateAsync({ id: characterId, versionId: version.id });
      toast.success(
        localizeUi("ui.characters.characterversionhistorypanel.restoredValue1", { value1: getVersionTitle(version) }),
      );
      setSelectedVersion(null);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : localizeUi("ui.characters.characterversionhistorypanel.failedToRestoreCharacterVersion"),
      );
    }
  };

  const handleDeleteVersion = async (version: CharacterCardVersion) => {
    const confirmed = await showConfirmDialog({
      title: localizeUi("ui.characters.characterversionhistorypanel.deleteSavedVersion"),
      message: localizeUi(
        "ui.characters.characterversionhistorypanel.deleteValue1FromVersionHistoryThisDoesNotChange",
        { value1: getVersionTitle(version) },
      ),
      confirmLabel: localizeUi("lorebook.editor.batch.delete"),
      tone: "destructive",
    });
    if (!confirmed) return;
    try {
      await deleteVersion.mutateAsync({ id: characterId, versionId: version.id });
      toast.success(
        localizeUi("ui.characters.characterversionhistorypanel.deletedValue1", { value1: getVersionTitle(version) }),
      );
      setSelectedVersion((current) => (current?.id === version.id ? null : current));
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : localizeUi("ui.characters.characterversionhistorypanel.failedToDeleteCharacterVersion"),
      );
    }
  };

  const handleRenameVersion = async (version: CharacterCardVersion) => {
    const nextVersion = await showPromptDialog({
      title: localizeUi("ui.cardversionhistory.renameVersion"),
      message: localizeUi("ui.cardversionhistory.renameVersionMessage", {
        value1: getVersionTitle(version),
      }),
      defaultValue: version.version,
      placeholder: localizeUi("ui.cardversionhistory.versionPlaceholder"),
      confirmLabel: localizeUi("ui.cardversionhistory.save"),
      tone: "accent",
    });
    const trimmedVersion = nextVersion?.trim();
    if (!trimmedVersion || trimmedVersion === version.version) return;
    try {
      await renameVersion.mutateAsync({ id: characterId, versionId: version.id, version: trimmedVersion });
      toast.success(
        localizeUi("ui.cardversionhistory.renamedVersion", {
          value1: getVersionTitle(version),
          value2: trimmedVersion,
        }),
      );
      setSelectedVersion(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : localizeUi("ui.cardversionhistory.failedToRenameVersion"));
    }
  };

  const handleResetVersions = async () => {
    const characterName = currentData.name || localizeUi("ui.characters.charactereditor.thisCharacter");
    const confirmed = await showConfirmDialog({
      title: localizeUi("ui.cardversionhistory.resetVersioningForValue1", { value1: characterName }),
      message: localizeUi("ui.cardversionhistory.resetVersioningMessage", { value1: characterName }),
      confirmLabel: localizeUi("ui.cardversionhistory.reset"),
      tone: "destructive",
    });
    if (!confirmed) return;
    try {
      await resetVersions.mutateAsync(characterId);
      toast.success(localizeUi("ui.cardversionhistory.resetVersioningSuccess", { value1: characterName }));
      setSelectedVersion(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : localizeUi("ui.cardversionhistory.failedToResetVersioning"));
    }
  };

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--secondary)]/70 p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[0.6875rem] font-medium text-[var(--muted-foreground)]">
          <History size="0.75rem" />
          {localizeUi("ui.characters.characterversionhistorypanel.versionHistory")}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleResetVersions}
            disabled={isLoading || versionMutationPending || hasUnsavedChanges}
            className="mari-editor-action mari-editor-action--compact inline-flex h-7 px-2 text-[0.625rem]"
            title={localizeUi(
              hasUnsavedChanges
                ? "ui.cardversionhistory.saveOrDiscardEditsBeforeResettingVersioning"
                : "ui.cardversionhistory.resetVersioning",
            )}
          >
            {resetVersions.isPending ? <Spinner size="sm" /> : <RotateCcw size="0.75rem" />}
            {localizeUi("ui.cardversionhistory.reset")}
          </button>
          <span className="mari-editor-chip mari-editor-chip--accent h-7 px-2.5 text-[0.625rem]">
            {isLoading
              ? localizeUi("ui.characters.characterversionhistorypanel.loading")
              : localizeUi("ui.characters.characterversionhistorypanel.value1Saved", { value1: savedVersionCount })}
          </span>
        </div>
      </div>

      {versions.length === 0 ? (
        <p className="mt-2 text-[0.6875rem] leading-relaxed text-[var(--muted-foreground)]">
          {localizeUi("ui.characters.characterversionhistorypanel.previousCardStatesWillAppearHereAfterTheNext")}
        </p>
      ) : (
        <div className="mt-2 flex max-h-36 flex-col gap-1.5 overflow-y-auto pr-1">
          {versions.map((version) => (
            <div
              key={version.id}
              className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2 py-1.5"
            >
              <button
                type="button"
                onClick={() => {
                  if (!version.isCurrent) setSelectedVersion(version);
                }}
                disabled={version.isCurrent}
                className="min-w-0 flex-1 text-left disabled:cursor-default"
                title={
                  version.isCurrent
                    ? undefined
                    : localizeUi("ui.characters.characterversionhistorypanel.compareWithCurrentCard")
                }
              >
                {/* A saved revision is named by its date (two can share "Card v1.1" when the card's version
                    didn't change); what it is and why it was saved wrap onto a muted line (panel 4 #49). */}
                <span className="block truncate text-[0.6875rem] font-medium text-[var(--foreground)]">
                  {cardVersionRowLines(version, localizeUi).main}
                </span>
                <span className="block break-words text-[0.625rem] text-[var(--muted-foreground)] [overflow-wrap:anywhere]">
                  {cardVersionRowLines(version, localizeUi).detail}
                  {/* "manual" is every saved edit, automatic versioning or not: it says nothing, so only a restore
                      is named (QC panel 5, p3-15). */}
                  {!version.isCurrent && version.source && version.source !== "manual"
                    ? localizeUi("ui.characters.characterversionhistorypanel.value1", { value1: version.source })
                    : ""}
                  {!version.isCurrent && version.reason
                    ? localizeUi("ui.characters.characterversionhistorypanel.value1", { value1: version.reason })
                    : ""}
                </span>
              </button>
              {!version.isCurrent && (
                <>
                  {/* A visible Compare, not only a click on the row (QC panel 6, p3-07). */}
                  <button
                    type="button"
                    onClick={() => setSelectedVersion(version)}
                    className="mari-editor-action mari-editor-action--compact inline-flex h-7 w-7 rounded-lg p-0"
                    title={localizeUi("ui.characters.characterversionhistorypanel.compareWithCurrentCard")}
                    aria-label={localizeUi("ui.characters.characterversionhistorypanel.compareWithCurrentCard")}
                  >
                    <Columns2 size="0.75rem" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRenameVersion(version)}
                    disabled={versionMutationPending}
                    className="mari-editor-action mari-editor-action--compact inline-flex h-7 w-7 rounded-lg p-0"
                    title={localizeUi("ui.cardversionhistory.renameThisSavedVersion")}
                  >
                    {renameVersion.isPending && renameVersion.variables?.versionId === version.id ? (
                      <Spinner size="sm" />
                    ) : (
                      <Pencil size="0.75rem" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRestore(version)}
                    disabled={versionMutationPending}
                    className="mari-editor-action mari-editor-action--compact inline-flex h-7 w-7 rounded-lg p-0"
                    title={localizeUi("ui.characters.characterversionhistorypanel.restoreThisVersion")}
                  >
                    {restoreVersion.isPending ? <Spinner size="sm" /> : <RotateCcw size="0.75rem" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteVersion(version)}
                    disabled={versionMutationPending}
                    className="mari-editor-action mari-editor-action--compact mari-editor-action--accent inline-flex h-7 w-7 rounded-lg p-0"
                    title={localizeUi("ui.characters.characterversionhistorypanel.deleteThisSavedVersion")}
                  >
                    {deleteVersion.isPending && deleteVersion.variables?.versionId === version.id ? (
                      <Spinner size="sm" />
                    ) : (
                      <Trash2 size="0.75rem" />
                    )}
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal
        open={!!selectedVersion}
        onClose={() => setSelectedVersion(null)}
        title={
          selectedVersion
            ? localizeUi("ui.characters.characterversionhistorypanel.compareValue1", {
                value1: getVersionTitle(selectedVersion),
              })
            : localizeUi("ui.characters.characterversionhistorypanel.compareVersion")
        }
        width="max-w-5xl"
      >
        {selectedVersion && (
          <div className="flex max-h-[75vh] flex-col gap-4 overflow-y-auto">
            <div className="grid gap-3 rounded-xl border border-[var(--border)] bg-[var(--secondary)] p-3 text-xs md:grid-cols-2">
              <div>
                <p className="font-semibold text-[var(--foreground)]">
                  {localizeUi("ui.characters.characterversionhistorypanel.currentCard")}
                </p>
                <p className="mt-1 text-[var(--muted-foreground)]">
                  {localizeUi("ui.characters.charactereditor.v")}
                  {currentData.character_version || "1.0"}
                  {currentComment
                    ? localizeUi("ui.characters.characterversionhistorypanel.value1", { value1: currentComment })
                    : ""}
                  {currentAvatarPath ? localizeUi("ui.characters.characterversionhistorypanel.hasAvatar") : ""}
                </p>
              </div>
              <div>
                <p className="font-semibold text-[var(--foreground)]">{getVersionTitle(selectedVersion)}</p>
                <p className="mt-1 text-[var(--muted-foreground)]">
                  {formatCardVersionTimestamp(selectedVersion.createdAt)}
                  {selectedVersion.reason
                    ? localizeUi("ui.characters.characterversionhistorypanel.value1", {
                        value1: selectedVersion.reason,
                      })
                    : ""}
                  {selectedVersion.avatarPath ? localizeUi("ui.characters.characterversionhistorypanel.hasAvatar") : ""}
                </p>
              </div>
            </div>

            <SettingsSwitch
              checked={changesOnly}
              onChange={setChangesOnly}
              label={localizeUi("ui.characters.characterversionhistorypanel.changesOnly")}
              labelPosition="end"
              className="self-start"
              labelClassName="text-xs"
            />
            <div className="space-y-3">
              {VERSION_COMPARE_FIELDS.map((field) => {
                const currentValue = getVersionFieldValue(currentData, field.key);
                const savedValue = getVersionFieldValue(selectedVersion.data, field.key);
                const changed = currentValue !== savedValue;
                if (!showsComparedField(currentValue, savedValue, changesOnly)) return null;
                return (
                  <div key={field.key} className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--foreground)]">
                        {field.labelKey ? localizeUi(field.labelKey) : field.label}
                      </span>
                      {changed && (
                        <span className="rounded-full bg-[var(--primary)]/10 px-2 py-0.5 text-[0.625rem] font-medium text-[var(--primary)]">
                          {localizeUi("ui.characters.characterversionhistorypanel.changed")}
                        </span>
                      )}
                    </div>
                    <div className="grid gap-2 md:grid-cols-2">
                      <div className="min-h-20 min-w-0 whitespace-pre-wrap break-words [overflow-wrap:anywhere] rounded-lg bg-[var(--secondary)] p-2 text-xs leading-relaxed text-[var(--foreground)]">
                        {currentValue ? (
                          <VersionDiffText current={currentValue} saved={savedValue} side="current" />
                        ) : (
                          <span className="text-[var(--muted-foreground)]">
                            {localizeUi("ui.characters.characterversionhistorypanel.empty")}
                          </span>
                        )}
                      </div>
                      <div className="min-h-20 min-w-0 whitespace-pre-wrap break-words [overflow-wrap:anywhere] rounded-lg bg-[var(--secondary)] p-2 text-xs leading-relaxed text-[var(--foreground)]">
                        {savedValue ? (
                          <VersionDiffText current={currentValue} saved={savedValue} side="saved" />
                        ) : (
                          <span className="text-[var(--muted-foreground)]">
                            {localizeUi("ui.characters.characterversionhistorypanel.empty")}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end border-t border-[var(--border)] pt-3">
              <button
                type="button"
                onClick={() => handleRestore(selectedVersion)}
                disabled={restoreVersion.isPending}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--primary)] px-4 py-2 text-xs font-medium text-[var(--primary-foreground)] transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {restoreVersion.isPending ? <Spinner size="sm" /> : <RotateCcw size="0.75rem" />}
                {localizeUi("ui.characters.characterversionhistorypanel.restoreThisVersion")}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function DialogueTab({
  formData,
  updateField,
  updateFormData,
  card,
  exampleActions,
  exampleFooter,
  overhaulVisible,
}: {
  formData: CharacterData;
  card: CardFieldDraft;
  exampleActions?: ReactNode;
  exampleFooter?: ReactNode;
  updateField: <K extends keyof CharacterData>(key: K, value: CharacterData[K]) => void;
  updateFormData: (update: (data: CharacterData) => CharacterData) => void;
  /** Overhaul: which optional dialogue fields are shown; the rest are "+" chips under the card. */
  overhaulVisible?: ReadonlySet<string>;
}) {
  const showDialogueField = (id: string) => !overhaulVisible || overhaulVisible.has(id);
  const { t: localizeUi } = useUiTranslation();
  const selfCharacterId = useUIStore((s) => s.characterDetailId);
  const greetingKeysRef = useRef<string[]>([]);
  const bakeImages = useBakeCharacterGalleryImages(selfCharacterId ?? "");
  const greetingImageUrls = findGreetingImageUrls(formData);
  const hasBakedImages = hasBakedGreetingImages(formData);

  // Only on this explicit click: download the greetings' web images into the
  // gallery, then point the greetings at the saved copies (#7221).
  const saveGreetingImages = async () => {
    const characterId = selfCharacterId;
    if (!characterId || greetingImageUrls.length === 0 || bakeImages.isPending) return;
    const results = await bakeImages.mutateAsync({
      urls: greetingImageUrls,
      bakedImages: readBakedGreetingImages(formData.extensions),
    });
    if (useUIStore.getState().characterDetailId !== characterId) return;
    const saved = results.flatMap((result) => (result.file ? [{ file: result.file, url: result.url }] : []));
    const failed = results.filter((result) => !result.file);
    if (saved.length > 0) {
      updateFormData((data) => applyBakedGreetingImages(data, saved));
      toast.success(localizeUi("ui.characters.dialoguetab.greetingImagesSaved", { count: saved.length }));
    }
    if (failed.length > 0) {
      console.warn("[CharacterEditor] Some greeting images could not be saved:", failed);
      toast.error(
        localizeUi("ui.characters.dialoguetab.greetingImagesFailed", {
          count: failed.length,
          reason: failed[0]?.error ?? "",
        }),
      );
    }
  };

  const restoreGreetingImages = () => {
    updateFormData(restoreBakedGreetingImages);
    toast.success(localizeUi("ui.characters.dialoguetab.greetingImagesRestored"));
  };

  while (greetingKeysRef.current.length < formData.alternate_greetings.length) {
    greetingKeysRef.current.push(generateClientId());
  }
  if (greetingKeysRef.current.length > formData.alternate_greetings.length) {
    greetingKeysRef.current.length = formData.alternate_greetings.length;
  }

  const addGreeting = () => {
    const key = generateClientId();
    greetingKeysRef.current.push(key);
    updateField("alternate_greetings", [...formData.alternate_greetings, ""]);
    setOpenGreeting(key);
    // Lists open a new greeting with its Title field ready; the short layout has no such field.
    requestAnimationFrame(() => document.getElementById(`greeting-title-${key}`)?.focus());
  };

  const updateGreeting = (i: number, value: string) => {
    const copy = [...formData.alternate_greetings];
    copy[i] = value;
    updateField("alternate_greetings", copy);
  };

  const removeGreeting = (i: number) => {
    greetingKeysRef.current.splice(i, 1);
    updateField(
      "alternate_greetings",
      formData.alternate_greetings.filter((_, idx) => idx !== i),
    );
  };

  const moveGreeting = (i: number, offset: -1 | 1) => {
    const nextIndex = i + offset;
    if (nextIndex < 0 || nextIndex >= formData.alternate_greetings.length) return;

    const nextGreetings = [...formData.alternate_greetings];
    const [movedGreeting] = nextGreetings.splice(i, 1);
    nextGreetings.splice(nextIndex, 0, movedGreeting ?? "");

    const nextKeys = [...greetingKeysRef.current];
    const [movedKey] = nextKeys.splice(i, 1);
    nextKeys.splice(nextIndex, 0, movedKey ?? generateClientId());
    greetingKeysRef.current = nextKeys;

    updateField("alternate_greetings", nextGreetings);
  };

  const greetingActionButtonClassName =
    "mari-editor-action inline-flex h-10 w-10 items-center justify-center rounded-lg disabled:cursor-not-allowed disabled:opacity-40";
  const groupOnlyGreetings = Array.isArray(formData.group_only_greetings)
    ? formData.group_only_greetings.filter((greeting): greeting is string => typeof greeting === "string")
    : [];

  // Same read as the Card tab: `safeParse` keeps a malformed block from throwing in render.
  const greetingChipNames = useMemo(() => {
    const parsed = characterOnboardingSchema.safeParse(formData.extensions.onboarding ?? {});
    return getGreetingVariableChipNames(parsed.success ? parsed.data : null);
  }, [formData.extensions.onboarding]);
  // The greeting that last had the caret, so its chips are the ones on screen:
  // `first`, or an alternate's stable key (moving a greeting keeps its key).
  const [activeGreeting, setActiveGreeting] = useState<string | null>(null);
  const greetingList = formData.alternate_greetings.length + 1 >= GREETING_LIST_MIN;
  const [openGreeting, setOpenGreeting] = useTabPlace<string | null>(
    tabPlaceKey("character", selfCharacterId),
    "greeting",
    null,
  );
  const [rawGreeting, setRawGreeting] = useState(false);
  const [greetingQuery, setGreetingQuery] = useState("");
  const [greetingFilter, setGreetingFilter] = useState<string[]>([]);
  // Brackets are tags once two greetings open with them, as in the picker. A greeting the user tags here also
  // reads its own brackets as tags; every other lone `[OOC]` opener stays text.
  const [taggedGreetingKeys, setTaggedGreetingKeys] = useState<ReadonlySet<string>>(() => new Set());
  const cardTagged = parseGreetings([formData.first_mes, ...formData.alternate_greetings]).some(
    (entry) => entry.tags.length > 0,
  );
  const greetingHeaders = useMemo(
    () =>
      formData.alternate_greetings.map((greeting, index) =>
        splitGreetingHeader(greeting, cardTagged || taggedGreetingKeys.has(greetingKeysRef.current[index] ?? "")),
      ),
    [formData.alternate_greetings, cardTagged, taggedGreetingKeys],
  );
  const greetingTagOptions = useMemo(
    () =>
      [...new Set(greetingHeaders.flatMap((header) => header.tags))].sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true }),
      ),
    [greetingHeaders],
  );
  const greetingNeedle = greetingQuery.trim().toLowerCase();
  const greetingShown = (i: number) =>
    (!greetingNeedle || formData.alternate_greetings[i]!.toLowerCase().includes(greetingNeedle)) &&
    greetingFilter.every((tag) => greetingHeaders[i]!.tags.includes(tag));
  const greetingFieldRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});

  const insertGreetingVariable = (target: string, name: string) => {
    const token = "{{" + name + "}}";
    const textarea = greetingFieldRefs.current[target];
    const alternateIndex = greetingKeysRef.current.indexOf(target);
    const raw = target === "first" ? formData.first_mes : (formData.alternate_greetings[alternateIndex] ?? "");
    // Text boxes report positions with plain line breaks: count in that form, then map back so CRLF stays.
    const current = raw.replace(/\r\n/g, "\n");
    const toRaw = (position: number) => {
      let index = 0;
      for (let seen = 0; seen < position && index < raw.length; seen++) index += raw.startsWith("\r\n", index) ? 2 : 1;
      return index;
    };
    // The list's text box can hold only the text under the title and tags, which is the end of the greeting.
    const offset = textarea ? current.length - textarea.value.length : 0;
    const start = offset + (textarea?.selectionStart ?? current.length);
    const end = offset + (textarea?.selectionEnd ?? current.length);
    const next = raw.slice(0, toRaw(start)) + token + raw.slice(toRaw(end));
    // Without quote normalisation, as on the Card tab: inserting one tag must not
    // rewrite every quote already in the author's text.
    updateFormData((data) =>
      target === "first"
        ? { ...data, first_mes: next }
        : {
            ...data,
            alternate_greetings: data.alternate_greetings.map((greeting, i) =>
              i === alternateIndex ? next : greeting,
            ),
          },
    );
    requestAnimationFrame(() => {
      textarea?.focus();
      textarea?.setSelectionRange(start - offset + token.length, start - offset + token.length);
    });
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title={localizeUi("ui.characters.dialoguetab.dialogueGreetings")}
        subtitle={localizeUi("ui.characters.dialoguetab.firstMessageExampleDialogueAndAlternateGreetings")}
        helpText={CHARACTER_DIALOGUE_HELP}
      />

      {(greetingImageUrls.length > 0 || hasBakedImages) && (
        <div className="flex flex-wrap items-center gap-2">
          {greetingImageUrls.length > 0 && (
            <span className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => void saveGreetingImages()}
                disabled={bakeImages.isPending}
                className="mari-editor-action mari-editor-action--compact inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs disabled:cursor-not-allowed disabled:opacity-60"
              >
                {bakeImages.isPending ? <Spinner size="sm" /> : <ImageDown size="0.75rem" />}
                {bakeImages.isPending
                  ? localizeUi("ui.characters.dialoguetab.savingGreetingImages")
                  : localizeUi("ui.characters.dialoguetab.saveGreetingImages")}
              </button>
              <HelpTooltip text={localizeUi("ui.characters.dialoguetab.saveGreetingImagesHelp")} />
            </span>
          )}
          {hasBakedImages && (
            <span className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={restoreGreetingImages}
                disabled={bakeImages.isPending}
                className="mari-editor-action mari-editor-action--compact inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs disabled:cursor-not-allowed disabled:opacity-60"
              >
                <RotateCcw size="0.75rem" />
                {localizeUi("ui.characters.dialoguetab.restoreGreetingImages")}
              </button>
              <HelpTooltip text={localizeUi("ui.characters.dialoguetab.restoreGreetingImagesHelp")} />
            </span>
          )}
        </div>
      )}

      {/* First Message, with its Alternate Greetings: every new chat offers them as swipes. */}
      <TextareaTab
        cardId={selfCharacterId}
        title={localizeUi("ui.characters.dialoguetab.firstMessage")}
        subtitle={localizeUi("ui.characters.dialoguetab.greetingsRoleplayOnly")}
        helpText={localizeUi("ui.characters.dialoguetab.theCharacterSOpeningMessageWhenANewChat")}
        mariField="first_mes"
        value={formData.first_mes}
        onChange={(value) => updateField("first_mes", value)}
        textareaRef={(element) => {
          greetingFieldRefs.current.first = element;
        }}
        onFocus={() => setActiveGreeting("first")}
        rows={6}
        placeholder={
          localizeUi("ui.characters.dialoguetab.whatIsTheCharacterSFirstMessageWhenA") +
          " " +
          localizeUi("ui.cardFields.seedPlaceholder")
        }
        actions={
          <CharacterGreetingWand
            entityId={selfCharacterId}
            card={card}
            value={formData.first_mes}
            onApply={(text) => updateField("first_mes", text)}
            label={localizeUi("ui.characters.dialoguetab.firstMessage")}
          />
        }
        footer={
          <>
            {activeGreeting === "first" && (
              <GreetingVariableChips
                names={greetingChipNames}
                onInsert={(name) => insertGreetingVariable("first", name)}
              />
            )}
            <div className="space-y-3" data-mari-field="alternate_greetings">
              <div className="flex items-center gap-1 text-xs font-medium text-[var(--muted-foreground)]">
                {localizeUi("ui.characters.dialoguetab.alternateGreetings")}
                {formData.alternate_greetings.length})
                <HelpTooltip
                  text={localizeUi("ui.characters.dialoguetab.alternativeFirstMessagesForVarietyWhenStartingANew")}
                />
              </div>
              {greetingList && (
                <GreetingListFilter
                  query={greetingQuery}
                  onQuery={setGreetingQuery}
                  tags={greetingTagOptions}
                  picked={greetingFilter}
                  onPicked={setGreetingFilter}
                  shown={formData.alternate_greetings.filter((_, index) => greetingShown(index)).length}
                  total={formData.alternate_greetings.length}
                />
              )}
              {formData.alternate_greetings.map((g, i) => {
                const greetingKey = greetingKeysRef.current[i] ?? String(i);
                const tagsOn = cardTagged || taggedGreetingKeys.has(greetingKey);
                if (greetingList && greetingKey !== openGreeting) {
                  return greetingShown(i) ? (
                    <GreetingRow
                      key={greetingKey}
                      number={i + 2}
                      text={g}
                      allowTags={tagsOn}
                      onOpen={() => {
                        setOpenGreeting(greetingKey);
                        setRawGreeting(false);
                      }}
                    />
                  ) : null;
                }
                const header = greetingHeaders[i]!;
                const fields = greetingList && !rawGreeting;
                const greetingText = fields ? header.rest : g;
                return (
                  <section
                    key={greetingKeysRef.current[i] ?? i}
                    aria-label={localizeUi("ui.characters.dialoguetab.greetingNumber", { number: i + 2 })}
                    className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--secondary)]/40 p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold">
                        {localizeUi("ui.characters.dialoguetab.greeting")}
                        {/* First Message is greeting #1. */}
                        {i + 2}
                      </h3>
                      <div className="flex shrink-0 items-center gap-1">
                        {greetingList && (
                          <button
                            type="button"
                            onClick={() => setRawGreeting(!rawGreeting)}
                            aria-pressed={rawGreeting}
                            className={greetingActionButtonClassName}
                            aria-label={localizeUi("ui.characters.dialoguetab.greetingRawText")}
                            title={localizeUi("ui.characters.dialoguetab.greetingRawText")}
                          >
                            <Code2 size="0.875rem" aria-hidden />
                          </button>
                        )}
                        {greetingList && (
                          <button
                            type="button"
                            onClick={() => setOpenGreeting(null)}
                            className={greetingActionButtonClassName}
                            aria-label={localizeUi("ui.characters.dialoguetab.closeGreeting")}
                            title={localizeUi("ui.characters.dialoguetab.closeGreeting")}
                          >
                            <ChevronUp size="0.875rem" aria-hidden />
                          </button>
                        )}
                        <CharacterGreetingWand
                          entityId={selfCharacterId}
                          card={card}
                          value={g}
                          onApply={(text) => updateGreeting(i, text)}
                          label={localizeUi("ui.characters.dialoguetab.greetingNumber", { number: i + 2 })}
                        />
                        <button
                          type="button"
                          onClick={() => moveGreeting(i, -1)}
                          disabled={i === 0}
                          className={greetingActionButtonClassName}
                          aria-label={localizeUi("ui.characters.dialoguetab.moveGreetingNumberUp", {
                            number: i + 2,
                          })}
                          title={localizeUi("ui.characters.dialoguetab.moveUp")}
                        >
                          <ArrowUp size="0.875rem" aria-hidden />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveGreeting(i, 1)}
                          disabled={i === formData.alternate_greetings.length - 1}
                          className={greetingActionButtonClassName}
                          aria-label={localizeUi("ui.characters.dialoguetab.moveGreetingNumberDown", {
                            number: i + 2,
                          })}
                          title={localizeUi("ui.characters.dialoguetab.moveDown")}
                        >
                          <ArrowDown size="0.875rem" aria-hidden />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeGreeting(i)}
                          className={greetingActionButtonClassName}
                          aria-label={localizeUi("ui.characters.dialoguetab.removeGreetingNumber", {
                            number: i + 2,
                          })}
                          title={localizeUi("ui.characters.dialoguetab.removeGreeting")}
                        >
                          <Trash2 size="0.875rem" aria-hidden />
                        </button>
                      </div>
                    </div>
                    {fields && (
                      <GreetingHeaderFields
                        id={greetingKey}
                        title={header.title}
                        titlePlaceholder={parseGreeting(g).title}
                        tags={header.tags}
                        tagOptions={greetingTagOptions}
                        onChange={(tags, title) => {
                          if (tags.length) setTaggedGreetingKeys((keys) => new Set(keys).add(greetingKey));
                          updateGreeting(i, setGreetingHeader(g, tags, title, tagsOn));
                        }}
                      />
                    )}
                    <MacroTextarea
                      ariaLabel={localizeUi("ui.characters.dialoguetab.greetingNumber", { number: i + 2 })}
                      showTokenCount
                      value={greetingText}
                      onChange={(value) =>
                        updateGreeting(
                          i,
                          fields
                            ? // A title line needs its line break before any text can follow it.
                              header.tagText +
                                header.titleText +
                                (value && header.titleText && !header.titleText.endsWith("\n") ? "\n" : "") +
                                value
                            : value,
                        )
                      }
                      textareaRef={(element) => {
                        const key = greetingKeysRef.current[i];
                        if (key) greetingFieldRefs.current[key] = element;
                      }}
                      onFocus={() => setActiveGreeting(greetingKeysRef.current[i] ?? null)}
                      rows={5}
                      title={localizeUi("ui.characters.dialoguetab.greetingNumber", { number: i + 2 })}
                      showMarkdownPreview
                      selfCharacterId={selfCharacterId}
                      className="w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--secondary)] p-3 text-sm leading-relaxed outline-none placeholder:text-[var(--muted-foreground)]/40 focus:border-[var(--primary)]/40 focus:ring-1 focus:ring-[var(--primary)]/20"
                      placeholder={
                        localizeUi("ui.characters.dialoguetab.greetingValue1", { value1: i + 2 }) +
                        " " +
                        localizeUi("ui.cardFields.seedPlaceholder")
                      }
                    />
                    {activeGreeting === greetingKeysRef.current[i] && (
                      <GreetingVariableChips
                        names={greetingChipNames}
                        onInsert={(name) => insertGreetingVariable(greetingKeysRef.current[i] ?? "", name)}
                      />
                    )}
                  </section>
                );
              })}
              <button
                type="button"
                onClick={addGreeting}
                className="mari-editor-action inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 py-2 text-xs"
              >
                <Plus size="0.875rem" aria-hidden />
                {localizeUi("ui.characters.dialoguetab.addAlternateGreeting")}
              </button>
            </div>
            {/* V3 cards can carry greetings meant only for group chats (QC panel 3, p2-09). Marinara keeps them on the
                card and in exports, so they are shown and editable here whenever a card has them. */}
            {groupOnlyGreetings.length > 0 && (
              <div className="space-y-3" data-mari-field="group_only_greetings">
                <div className="flex items-center gap-1 text-xs font-medium text-[var(--muted-foreground)]">
                  {localizeUi("ui.characters.dialoguetab.groupOnlyGreetings", { count: groupOnlyGreetings.length })}
                  <HelpTooltip text={localizeUi("ui.characters.dialoguetab.groupOnlyGreetingsHelp")} />
                </div>
                {groupOnlyGreetings.map((greeting, i) => (
                  <section
                    key={i}
                    aria-label={localizeUi("ui.characters.dialoguetab.groupOnlyGreetingNumber", { number: i + 1 })}
                    className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--secondary)]/40 p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold">
                        {localizeUi("ui.characters.dialoguetab.groupOnlyGreetingNumber", { number: i + 1 })}
                      </h3>
                      <button
                        type="button"
                        onClick={() =>
                          updateField(
                            "group_only_greetings",
                            groupOnlyGreetings.filter((_, idx) => idx !== i),
                          )
                        }
                        className={greetingActionButtonClassName}
                        aria-label={localizeUi("ui.characters.dialoguetab.removeGroupOnlyGreetingNumber", {
                          number: i + 1,
                        })}
                        title={localizeUi("ui.characters.dialoguetab.removeGreeting")}
                      >
                        <Trash2 size="0.875rem" aria-hidden />
                      </button>
                    </div>
                    <MacroTextarea
                      ariaLabel={localizeUi("ui.characters.dialoguetab.groupOnlyGreetingNumber", { number: i + 1 })}
                      showTokenCount
                      value={greeting}
                      onChange={(value) =>
                        updateField(
                          "group_only_greetings",
                          groupOnlyGreetings.map((entry, idx) => (idx === i ? value : entry)),
                        )
                      }
                      rows={5}
                      title={localizeUi("ui.characters.dialoguetab.groupOnlyGreetingNumber", { number: i + 1 })}
                      showMarkdownPreview
                      selfCharacterId={selfCharacterId}
                      className="w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--secondary)] p-3 text-sm leading-relaxed outline-none placeholder:text-[var(--muted-foreground)]/40 focus:border-[var(--primary)]/40 focus:ring-1 focus:ring-[var(--primary)]/20"
                    />
                  </section>
                ))}
              </div>
            )}
          </>
        }
      />

      {/* Example Messages */}
      {showDialogueField("mes_example") ? (
        <div id="character-card-mes_example">
          <TextareaTab
            cardId={selfCharacterId}
            title={localizeUi("chat.settings.inlineEditor.fields.exampleDialogue")}
            subtitle={localizeUi("ui.characters.dialoguetab.useStartToSeparateExchangesUseUserAndChar", {
              startTag: EXAMPLE_START_TAG,
            })}
            helpText={localizeUi("ui.characters.dialoguetab.sampleConversationsShowingHowTheCharacterTalksHelpsThe")}
            mariField="mes_example"
            value={formData.mes_example}
            onChange={(value) => updateField("mes_example", value)}
            rows={10}
            textareaClassName="mari-prompt-font text-xs"
            placeholder={
              localizeUi("ui.characters.dialoguetab.startUserHelloCharWavesExcitedlyHeyThere", {
                startTag: EXAMPLE_START_TAG,
              }) +
              " " +
              localizeUi("ui.cardFields.seedPlaceholder")
            }
            actions={exampleActions}
            footer={exampleFooter}
          />
        </div>
      ) : null}
    </div>
  );
}

function AdvancedTab({
  formData,
  updateField,
  updateExtension,
  characterId,
}: {
  formData: CharacterData;
  updateField: <K extends keyof CharacterData>(key: K, value: CharacterData[K]) => void;
  updateExtension: (key: string, value: unknown) => void;
  characterId: string | null;
}) {
  const { t: localizeUi } = useUiTranslation();
  const depthPrompt = formData.extensions.depth_prompt ?? { prompt: "", depth: 4, role: "system" as const };

  return (
    <div className="space-y-6">
      <SectionHeader
        title={localizeUi("settings.tabs.advanced.label")}
        subtitle={localizeUi("ui.characters.advancedtab.systemPromptPostHistoryInstructionsAndDepthPromptInjection")}
        helpText={CHARACTER_ADVANCED_HELP}
      />

      <div className="block space-y-1.5" data-mari-field="system_prompt">
        <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--muted-foreground)]">
          {localizeUi("ui.characters.advancedtab.systemPrompt")}{" "}
          <HelpTooltip
            text={localizeUi("ui.characters.advancedtab.characterSpecificInstructionsInsertedByThePromptPresetS")}
          />
        </span>
        <MariFieldReview field="system_prompt">
          <MacroTextarea
            showTokenCount
            value={formData.system_prompt}
            onChange={(value) => updateField("system_prompt", value)}
            rows={6}
            title={localizeUi("ui.characters.advancedtab.systemPrompt")}
            showMarkdownPreview
            selfCharacterId={characterId}
            className="w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--secondary)] p-4 text-sm outline-none placeholder:text-[var(--muted-foreground)]/40 focus:border-[var(--primary)]/40 focus:ring-1 focus:ring-[var(--primary)]/20"
            placeholder={localizeUi(
              "ui.characters.advancedtab.characterSpecificInstructionsInsertedThroughCharsysinfoOrTheCharacter",
            )}
          />
        </MariFieldReview>
      </div>

      <div className="block space-y-1.5" data-mari-field="post_history_instructions">
        <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--muted-foreground)]">
          {localizeUi("ui.characters.advancedtab.postHistoryInstructions")}{" "}
          <HelpTooltip text={localizeUi("ui.characters.advancedtab.textInsertedAfterTheChatHistoryRightBeforeThe")} />
        </span>
        <MariFieldReview field="post_history_instructions">
          <MacroTextarea
            showTokenCount
            value={formData.post_history_instructions}
            onChange={(value) => updateField("post_history_instructions", value)}
            rows={4}
            title={localizeUi("ui.characters.advancedtab.postHistoryInstructions")}
            showMarkdownPreview
            selfCharacterId={characterId}
            className="w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--secondary)] p-4 text-sm outline-none placeholder:text-[var(--muted-foreground)]/40 focus:border-[var(--primary)]/40 focus:ring-1 focus:ring-[var(--primary)]/20"
            placeholder={localizeUi("ui.characters.advancedtab.textInsertedAfterTheChatHistoryButBeforeGeneration")}
          />
        </MariFieldReview>
      </div>

      {/* Depth Prompt */}
      <div
        className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4"
        data-mari-field="extensions.depth_prompt"
      >
        <span className="inline-flex items-center gap-1 text-xs font-semibold">
          {localizeUi("ui.characters.advancedtab.depthPrompt")}{" "}
          <HelpTooltip text={localizeUi("ui.characters.advancedtab.injectsTextAtASpecificPositionInTheChat")} />
        </span>
        <MacroTextarea
          showTokenCount
          value={depthPrompt.prompt}
          tokenCountAlign="start"
          onChange={(value) => updateExtension("depth_prompt", { ...depthPrompt, prompt: value })}
          rows={4}
          title={localizeUi("ui.characters.advancedtab.depthPrompt")}
          showMarkdownPreview
          selfCharacterId={characterId}
          className="w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--secondary)] p-3 text-sm outline-none focus:border-[var(--primary)]/40"
          placeholder={localizeUi("ui.characters.advancedtab.promptInjectedAtASpecificDepthInTheChat")}
          tokenCountFooter={
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 text-xs">
                <span className="text-[var(--muted-foreground)]">{localizeUi("ui.characters.advancedtab.depth")}</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={depthPrompt.depth}
                  onChange={(e) =>
                    updateExtension("depth_prompt", { ...depthPrompt, depth: parseInt(e.target.value) || 0 })
                  }
                  className="w-16 rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-2 py-1 text-center text-xs outline-none"
                />
              </label>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-[var(--muted-foreground)]">{localizeUi("ui.characters.advancedtab.role")}</span>
                <Select
                  label={localizeUi("ui.characters.advancedtab.role")}
                  value={depthPrompt.role}
                  onChange={(next) => updateExtension("depth_prompt", { ...depthPrompt, role: next })}
                  className="rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-2 py-1 text-xs outline-none"
                  options={[
                    { value: "system", label: localizeUi("ui.characters.advancedtab.system") },
                    { value: "user", label: localizeUi("ui.characters.advancedtab.user") },
                    { value: "assistant", label: localizeUi("ui.characters.advancedtab.assistant") },
                  ]}
                />
              </div>
            </div>
          }
        />
      </div>

      <CharacterRegexSection characterId={characterId} characterName={formData.name} />
    </div>
  );
}

// ── Gallery Tab ──

type CharacterGalleryMediaTab = "images" | "clips";

function characterGalleryClipSourceLabel(source: CharacterGalleryClip["source"]) {
  switch (source) {
    case "conversation-call":
      return "Call presence";
    case "conversation-call-custom":
      return "Custom call clip";
    case "game-scene":
      return "Game scene";
    case "scene-video":
      return "Scene video";
    case "uploaded-video":
      return "Uploaded video";
    default:
      return "Video";
  }
}

function formatClipDate(value: string | null) {
  if (!value) return "Not generated";
  return new Date(value).toLocaleDateString();
}

function canDeleteCharacterGalleryClip(clip: CharacterGalleryClip) {
  if (clip.status === "generating") return false;
  if (clip.source === "conversation-call" && clip.status === "missing") return false;
  return true;
}

function characterGalleryClipDeleteMessage(clip: CharacterGalleryClip) {
  if (clip.source === "conversation-call") {
    return "Delete this call clip? The standard slot will stay available for regeneration or upload.";
  }
  return "Delete this clip everywhere it appears in Marinara? This can't be undone.";
}

function isCharacterCallVideoClip(clip: CharacterGalleryClip) {
  return clip.source === "conversation-call" || clip.source === "conversation-call-custom";
}

function isCharacterGalleryVideoClip(clip: CharacterGalleryClip) {
  return !isCharacterCallVideoClip(clip);
}

function forceSilentCharacterCallClipVideo(video: HTMLVideoElement | null) {
  if (!video) return;
  if (!video.defaultMuted) video.defaultMuted = true;
  if (!video.muted) video.muted = true;
  if (video.volume !== 0) video.volume = 0;
}

function keepCharacterCallClipVideoSilent(event: SyntheticEvent<HTMLVideoElement>) {
  forceSilentCharacterCallClipVideo(event.currentTarget);
}

function readClipTrimStart(clip: Pick<CharacterGalleryClip, "trimStartSeconds">) {
  const value = clip.trimStartSeconds;
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;
}

function readClipTrimEnd(clip: Pick<CharacterGalleryClip, "trimEndSeconds">) {
  const value = clip.trimEndSeconds;
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

function roundClipTrimSecond(value: number) {
  return Math.round(Math.max(0, value) * 1000) / 1000;
}

function seekCharacterCallClipToTrimStart(video: HTMLVideoElement, clip: CharacterGalleryClip) {
  const start = readClipTrimStart(clip);
  const end = readClipTrimEnd(clip);
  if (video.duration > 0 && end !== null && start >= end) return;
  if (video.currentTime + 0.03 < start || (end !== null && video.currentTime >= end)) {
    video.currentTime = start;
  }
}

function handleCharacterCallClipTimeUpdate(
  video: HTMLVideoElement,
  clip: CharacterGalleryClip,
  options?: { loop?: boolean },
) {
  const start = readClipTrimStart(clip);
  // The looping trim preview wraps to 0 at the natural end; a playing preview goes back to the trim start.
  if (options?.loop && !video.paused && video.currentTime < start - 0.03) {
    video.currentTime = start;
    return;
  }
  const end = readClipTrimEnd(clip);
  if (end === null || video.currentTime < end - 0.03) return;
  video.currentTime = start;
  if (options?.loop) {
    void video.play().catch(() => undefined);
  } else {
    video.pause();
  }
}

function formatTrimSecond(value: number | null | undefined) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "full";
  return `${roundClipTrimSecond(value).toFixed(2)}s`;
}

function characterClipTrimLabel(clip: CharacterGalleryClip) {
  const start = readClipTrimStart(clip);
  const end = readClipTrimEnd(clip);
  if (start <= 0 && end === null) return null;
  return `${formatTrimSecond(start)} -> ${formatTrimSecond(end)}`;
}

function CharacterSheetSection({
  characterId,
  characterName,
  characterSheetImageId,
  useAsReference,
  onChange,
  saving,
  onCreateCharacterSheet,
}: {
  characterId: string;
  characterName: string;
  characterSheetImageId: string | null;
  useAsReference: boolean;
  onChange: (patch: CharacterSheetUpdate) => Promise<void>;
  saving: boolean;
  onCreateCharacterSheet: () => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const { data: images, isLoading } = useCharacterGalleryImages(characterId);
  const upload = useUploadCharacterGalleryImage(characterId);
  const [expanded, setExpanded] = useState(false);
  const [showFullView, setShowFullView] = useState(false);
  const referenceId = useId();
  const selectedImage = images?.find((image) => image.id === characterSheetImageId) ?? null;
  const selectionMissing = Boolean(characterSheetImageId && !isLoading && !selectedImage);

  const pending = upload.isPending || saving;

  const handleUpload = useCallback(
    async (files: File[]) => {
      const file = files[0];
      if (!file) return;
      try {
        const uploaded = await upload.mutateAsync([file]);
        const image = uploaded[0];
        if (image) await onChange({ characterSheetImageId: image.id });
      } catch (error) {
        toast.error(error instanceof Error ? error.message : localizeUi("ui.characters.charactersheet.uploadFailed"));
      }
    },
    [onChange, localizeUi, upload],
  );

  const handleChange = useCallback(
    async (patch: CharacterSheetUpdate) => {
      try {
        await onChange(patch);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : localizeUi("ui.characters.charactersheet.saveFailed"));
      }
    },
    [localizeUi, onChange],
  );

  return (
    <section className="space-y-4 border-y border-[var(--border)] py-3">
      <div className="flex items-center gap-3">
        {selectedImage ? (
          <button
            type="button"
            onClick={(event) => {
              event.currentTarget.focus();
              setShowFullView(true);
            }}
            aria-label={localizeUi("ui.ui.avatarcropwidget.openFullImage")}
            aria-haspopup="dialog"
            className="shrink-0 cursor-zoom-in rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
          >
            <img src={selectedImage.url} alt="" className="h-14 w-24 rounded-lg bg-[var(--secondary)] object-contain" />
          </button>
        ) : (
          <Image size={20} className="shrink-0 text-[var(--muted-foreground)]" />
        )}
        <h3 className="min-w-0 flex-1 text-sm font-semibold">{localizeUi("ui.characters.charactersheet.title")}</h3>
        <button
          type="button"
          className="mari-editor-action min-h-[44px]! shrink-0 px-3 md:min-h-9!"
          aria-expanded={expanded}
          aria-controls={referenceId}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? <X size={14} /> : <Pencil size={14} />}
          {localizeUi(expanded ? "sprites.library.close" : "sprites.library.manage")}
        </button>
      </div>
      {/* Under the row, full width: between the picture and Manage it was a 140px column five lines tall on a
          phone (mobile QC m3 L5). */}
      <p className="-mt-2 text-xs text-[var(--muted-foreground)]">
        {localizeUi("ui.characters.charactersheet.description")}
      </p>
      {expanded && (
        <div
          id={referenceId}
          className="grid gap-5 border-t border-[var(--border)] pt-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(18rem,0.8fr)]"
        >
          <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)]">
            {selectedImage ? (
              <button
                type="button"
                onClick={(event) => {
                  event.currentTarget.focus();
                  setShowFullView(true);
                }}
                aria-label={localizeUi("ui.ui.avatarcropwidget.openFullImage")}
                aria-haspopup="dialog"
                className="block w-full cursor-zoom-in focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--primary)]"
              >
                <img
                  src={selectedImage.url}
                  alt={localizeUi("ui.characters.charactersheet.previewAlt", { name: characterName })}
                  className="max-h-[32rem] w-full bg-[var(--secondary)] object-contain"
                />
              </button>
            ) : (
              <div className="flex min-h-64 flex-col items-center justify-center gap-3 bg-[var(--secondary)] px-6 text-center">
                <Image size="2rem" className="text-[var(--muted-foreground)]/50" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold">{localizeUi("ui.characters.charactersheet.emptyTitle")}</p>
                  <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                    {localizeUi("ui.characters.charactersheet.emptyDescription")}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-4">
            <button
              type="button"
              onClick={onCreateCharacterSheet}
              disabled={pending}
              className="mari-editor-action mari-editor-action--primary inline-flex w-full justify-center disabled:cursor-wait disabled:opacity-60"
            >
              <ImageGenerateIcon size="0.875rem" />
              {localizeUi("ui.characters.charactersheet.createWithAi")}
            </button>

            <ImageUploadDropzone
              multiple={false}
              label={
                selectedImage
                  ? localizeUi("ui.characters.charactersheet.replace")
                  : localizeUi("ui.characters.charactersheet.upload")
              }
              pending={pending}
              pendingLabel={localizeUi("ui.ui.imageuploaddropzone.uploadingImages")}
              dragLabel={localizeUi("ui.characters.charactersheet.dropImage")}
              onFilesSelected={(files) => void handleUpload(files)}
              icon={<Upload size="1rem" />}
              className="w-full"
            />

            <SettingsSwitch
              label={<span className="font-medium">{localizeUi("ui.characters.charactersheet.useAsReference")}</span>}
              description={localizeUi("ui.characters.charactersheet.useAsReferenceDescription")}
              checked={Boolean(selectedImage) && useAsReference}
              disabled={!selectedImage || pending}
              onChange={(checked) => void handleChange({ useCharacterSheetAsReference: checked })}
              labelPosition="start"
              className="justify-between rounded-xl border border-[var(--border)] bg-[var(--card)] p-4"
            />

            {(selectedImage || selectionMissing) && (
              <button
                type="button"
                onClick={() => void handleChange({ characterSheetImageId: null, useCharacterSheetAsReference: false })}
                disabled={pending}
                className="mari-editor-action inline-flex w-full justify-center text-[var(--marinara-app-accent-static)] disabled:cursor-wait disabled:opacity-60"
              >
                <X size="0.875rem" />
                {localizeUi("ui.characters.charactersheet.remove")}
              </button>
            )}
          </div>
        </div>
      )}
      {selectedImage && showFullView && (
        <FullImageView
          src={selectedImage.url}
          alt={localizeUi("ui.characters.charactersheet.previewAlt", { name: characterName })}
          onClose={() => setShowFullView(false)}
        />
      )}
    </section>
  );
}

function CharacterGalleryTab({
  characterId,
  characterName,
  onCreateCharacterSheet,
}: {
  characterId: string;
  characterName?: string;
  onCreateCharacterSheet: () => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const [mediaTab, setMediaTab] = useTabPlace<CharacterGalleryMediaTab>(
    tabPlaceKey("character", characterId),
    "galleryMedia",
    "images",
  );
  const { data: images, isLoading } = useCharacterGalleryImages(characterId);
  const upload = useUploadCharacterGalleryImage(characterId);
  const remove = useDeleteCardGalleryImage("character", characterId);
  const setAvatar = useSetCharacterGalleryImageAsAvatar(characterId);
  const tag = useTagCharacterGalleryImage(characterId);
  const saveDescription = useSaveGalleryDescription(
    { scope: "character", ownerId: characterId },
    characterKeys.gallery(characterId),
  );
  const {
    lightbox,
    displayedImages,
    versionCounts,
    setLightbox,
    selectingImages,
    setSelectingImages,
    selectedImageIds,
    setSelectedImageIds,
    selectedImages,
    leaveImageSelection,
    toggleImageSelection,
  } = useCardGallerySelection(images);

  const handleUpload = useCallback(
    (files: File[]) => {
      if (files.length === 0) return;
      upload.mutate(files);
    },
    [upload],
  );

  const handleDelete = useCallback(
    async (image: CharacterGalleryImage) => {
      if (
        !(await showConfirmDialog({
          title: localizeUi("ui.characters.charactergallerytab.deleteCharacterImage"),
          message: localizeUi("ui.characters.charactergallerytab.deleteThisCharacterGalleryImage"),
          confirmLabel: localizeUi("lorebook.editor.batch.delete"),
          tone: "destructive",
        }))
      ) {
        return;
      }
      try {
        await remove.mutateAsync(image.id);
        if (lightbox) setLightbox(null);
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : localizeUi("ui.characters.charactergallerytab.failedToDeleteCharacterImage"),
        );
      }
    },
    [setLightbox, lightbox, remove, localizeUi],
  );

  const handleSetAvatar = useCallback(
    async (image: CharacterGalleryImage) => {
      try {
        await setAvatar.mutateAsync(image.id);
        toast.success(localizeUi("ui.characters.charactergallerytab.characterAvatarUpdated"));
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : localizeUi("ui.characters.charactergallerytab.failedToUpdateCharacterAvatar"),
        );
      }
    },
    [setAvatar, localizeUi],
  );

  const handleDownloadImage = async (image: CharacterGalleryImage) => {
    if (shouldUseIosImageShare()) {
      setLightbox(image);
      return;
    }
    try {
      await downloadUrlToDevice(image.url, image.filePath.split(/[\\/]/).pop() || `gallery-${image.id}.png`);
    } catch {
      toast.error(localizeUi("ui.chat.chatgallery.downloadFailed"));
    }
  };

  const handleBatchDownload = useCallback(async () => {
    if (selectedImages.length === 0) return;
    if (
      !(await showConfirmDialog({
        title: localizeUi("ui.gallery.batch.downloadTitle"),
        message: localizeUi("ui.gallery.batch.downloadMessage", { count: selectedImages.length }),
        confirmLabel: localizeUi("ui.gallery.batch.download"),
      }))
    ) {
      return;
    }
    try {
      let failedDownloads = 0;
      for (const [index, image] of selectedImages.entries()) {
        try {
          await downloadUrlToDevice(image.url, image.filePath.split("/").pop() || `character-gallery-${index + 1}.png`);
        } catch {
          failedDownloads += 1;
        }
      }
      if (failedDownloads > 0) {
        toast.error(
          localizeUi("ui.gallery.batch.downloadPartial", {
            completed: selectedImages.length - failedDownloads,
            count: selectedImages.length,
            failed: failedDownloads,
          }),
        );
        return;
      }
      toast.success(localizeUi("ui.gallery.batch.downloadStarted", { count: selectedImages.length }));
    } catch {
      toast.error(localizeUi("ui.gallery.batch.downloadFailed"));
    }
  }, [localizeUi, selectedImages]);

  const handleBatchDelete = useCallback(async () => {
    if (selectedImages.length === 0) return;
    if (
      !(await showConfirmDialog({
        title: localizeUi("ui.gallery.batch.deleteTitle"),
        message: localizeUi("ui.gallery.batch.deleteMessage", { count: selectedImages.length }),
        confirmLabel: localizeUi("ui.gallery.batch.delete"),
        tone: "destructive",
      }))
    ) {
      return;
    }
    try {
      for (const image of selectedImages) await remove.mutateAsync(image.id);
      toast.success(localizeUi("ui.gallery.batch.deleted", { count: selectedImages.length }));
      leaveImageSelection();
    } catch {
      toast.error(localizeUi("ui.characters.charactergallerytab.failedToDeleteCharacterImage"));
    }
  }, [leaveImageSelection, localizeUi, remove, selectedImages]);

  // Copies the PORTABLE image reference (card://self/gallery/<file>) — resolves
  // to whichever character speaks the message, so it survives export/import
  // where character ids are regenerated. Filenames round-trip in native exports.
  const handleCopyReference = useCallback(
    async (image: CharacterGalleryImage) => {
      const filename = image.filePath.split("/").pop() ?? "";
      if (!filename) return;
      const label = image.prompt.trim() || filename.replace(/\.[^.]+$/, "");
      const ok = await copyToClipboard(
        buildCardAssetMarkdown(label, `card://self/gallery/${encodeURIComponent(filename)}`),
      );
      if (ok) toast.success(localizeUi("ui.characters.charactergallerytab.referenceCopied"));
      else toast.error(localizeUi("ui.characters.charactergallerytab.failedToCopyReference"));
    },
    [localizeUi],
  );

  return (
    <div className="space-y-6">
      <SectionHeader
        title={localizeUi("ui.characters.charactergallerytab.characterGallery")}
        subtitle={localizeUi("ui.characters.charactergallerytab.keepCharacterImagesAndGeneratedVideosAttachedToThis")}
        helpText={CHARACTER_GALLERY_HELP}
      />

      <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--secondary)] p-1">
        {[
          { id: "images" as const, label: "Images", icon: Camera, count: displayedImages.length },
          { id: "clips" as const, label: "Videos", icon: Film, count: null },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = mediaTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMediaTab(tab.id)}
              aria-pressed={active}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
                active
                  ? "bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm"
                  : "text-[var(--muted-foreground)] hover:bg-[var(--muted)] hover:text-[var(--foreground)]",
              )}
            >
              <Icon size="0.8rem" />
              <span>{tab.label}</span>
              {typeof tab.count === "number" ? <span className="text-[0.65rem] opacity-70">{tab.count}</span> : null}
            </button>
          );
        })}
      </div>

      {mediaTab === "images" ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (selectingImages) leaveImageSelection();
                  else setSelectingImages(true);
                }}
                className="mari-editor-action inline-flex"
              >
                {selectingImages ? <X size="0.875rem" /> : <Check size="0.875rem" />}
                {localizeUi(selectingImages ? "ui.gallery.batch.cancel" : "ui.gallery.batch.selectImages")}
              </button>
              {/* One way in: Select images; Select all only once selecting (panel 7 p10-13). */}
              {selectingImages ? (
                <button
                  type="button"
                  disabled={!images?.length}
                  onClick={() => setSelectedImageIds(new Set(displayedImages.map((image) => image.id)))}
                  className="mari-editor-action inline-flex disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Check size="0.875rem" />
                  {localizeUi("ui.gallery.batch.selectAll")}
                </button>
              ) : null}
              {selectingImages ? (
                <span className="text-xs font-semibold text-[var(--muted-foreground)]">
                  {localizeUi("ui.gallery.batch.selected", { count: selectedImages.length })}
                </span>
              ) : null}
              {selectingImages ? (
                <>
                  <GalleryDescribeButton
                    images={selectedImages}
                    target={{ scope: "character", ownerId: characterId }}
                    queryKey={characterKeys.gallery(characterId)}
                  />
                  <GalleryCleanUpButton
                    images={selectedImages}
                    replacePath={(imageId) => `/characters/${characterId}/gallery/${imageId}/replace`}
                    queryKey={characterKeys.gallery(characterId)}
                  />
                </>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onCreateCharacterSheet}
              className="mari-editor-action mari-editor-action--primary inline-flex max-sm:w-full max-sm:justify-center"
            >
              <ImageGenerateIcon size="0.875rem" />
              {localizeUi("ui.characters.charactersheet.createWithAi")}
            </button>
          </div>

          <ImageUploadDropzone
            label={localizeUi("ui.characters.charactergallerytab.uploadCharacterImages")}
            pending={upload.isPending}
            pendingLabel="Uploading…"
            dragLabel="Drop character images to upload"
            onFilesSelected={handleUpload}
            icon={<Upload size="1rem" />}
            className="w-full"
          />

          {isLoading ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 md:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="shimmer aspect-square rounded-xl" />
              ))}
            </div>
          ) : images && images.length > 0 ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 md:grid-cols-4">
              {displayedImages.map((image) => (
                <div
                  key={image.id}
                  className={cn(
                    "mari-gallery-card group relative overflow-hidden rounded-xl border bg-[var(--card)] transition-all hover:shadow-md",
                    selectedImageIds.has(image.id)
                      ? "border-[var(--primary)] ring-2 ring-[var(--primary)]/45"
                      : "border-[var(--border)] hover:border-[var(--primary)]/30",
                  )}
                >
                  {(versionCounts.get(image.id) ?? 0) > 1 && (
                    <span
                      className="pointer-events-none absolute left-2 top-2 z-10 inline-flex items-center gap-1 rounded-md bg-[var(--sidebar)] px-2 py-1 text-xs text-[var(--foreground)] shadow-sm"
                      aria-label={localizeUi("chat.imageVersions.count", { count: versionCounts.get(image.id) })}
                    >
                      <VersionImagesIcon size="0.875rem" />
                      {versionCounts.get(image.id)}
                    </span>
                  )}
                  {!selectingImages ? (
                    <CustomEmojiTagButton
                      image={image}
                      allowBackground
                      onApply={(patch) => tag.mutate({ imageId: image.id, patch })}
                      onDescribe={(description) => saveDescription.mutate({ imageId: image.id, description })}
                    />
                  ) : (
                    <button
                      type="button"
                      aria-pressed={selectedImageIds.has(image.id)}
                      aria-label={localizeUi("ui.gallery.batch.toggleImage")}
                      onClick={() => toggleImageSelection(image.id)}
                      className={cn(
                        "absolute right-2 top-2 z-10 flex h-7 w-7 items-center justify-center rounded-full border shadow-lg transition-colors",
                        selectedImageIds.has(image.id)
                          ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                          : "border-white/65 bg-black/55 text-transparent hover:bg-black/75",
                      )}
                    >
                      <Check size="0.9rem" />
                    </button>
                  )}
                  <button
                    type="button"
                    className="block aspect-square w-full bg-[var(--secondary)]"
                    onClick={() => (selectingImages ? toggleImageSelection(image.id) : setLightbox(image))}
                  >
                    <img
                      src={cardGalleryTileSrc(image.url)}
                      alt={image.prompt || characterName || "Character image"}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                  </button>
                  <div
                    className={cn(
                      "absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/75 via-black/25 to-transparent p-2 transition-opacity",
                      selectingImages && !selectedImageIds.has(image.id)
                        ? "pointer-events-none opacity-0"
                        : "opacity-0 group-hover:opacity-100 group-[&:focus-within]:opacity-100 max-md:opacity-100",
                    )}
                  >
                    <span className="max-w-[8rem] truncate text-[0.6875rem] font-medium text-white/85 max-md:hidden">
                      {new Date(image.createdAt).toLocaleDateString()}
                    </span>
                    <div className="ml-auto flex gap-1">
                      {!selectingImages ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleCopyReference(image)}
                            className="rounded-lg bg-white/15 p-1.5 text-white transition-colors hover:bg-white/25"
                            title={localizeUi("ui.characters.charactergallerytab.copyImageReference")}
                          >
                            <Link2 size="0.75rem" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleSetAvatar(image)}
                            disabled={setAvatar.isPending}
                            className="inline-flex items-center justify-center rounded-lg bg-white/15 p-1.5 text-white transition-colors hover:bg-white/25 disabled:opacity-50"
                            title={localizeUi("ui.characters.charactergallerytab.setAsAvatar")}
                          >
                            {setAvatar.isPending ? <Spinner size="sm" /> : <User size="0.75rem" />}
                          </button>
                        </>
                      ) : null}
                      {selectingImages ? (
                        <button
                          type="button"
                          onClick={() => void handleBatchDownload()}
                          className="rounded-lg bg-white/15 p-1.5 text-white transition-colors hover:bg-white/25"
                          title={localizeUi("ui.gallery.batch.download")}
                        >
                          <Download size="0.75rem" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="rounded-lg bg-white/15 p-1.5 text-white transition-colors hover:bg-white/25"
                          title={localizeUi("ui.characters.charactergallerytab.download")}
                          onClick={(event) => {
                            event.stopPropagation();
                            void handleDownloadImage(image);
                          }}
                        >
                          <Download size="0.75rem" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void (selectingImages ? handleBatchDelete() : handleDelete(image))}
                        disabled={remove.isPending}
                        className="rounded-lg bg-white/15 p-1.5 text-white transition-colors hover:bg-white/25"
                        title={localizeUi(selectingImages ? "ui.gallery.batch.delete" : "lorebook.editor.batch.delete")}
                      >
                        <Trash2 size="0.75rem" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-[var(--border)] py-12 text-center">
              <Camera size="1.75rem" className="text-[var(--muted-foreground)]/40" />
              <div>
                <p className="text-sm font-medium text-[var(--muted-foreground)]">
                  {localizeUi("ui.characters.charactergallerytab.noCharacterImagesYet")}
                </p>
                <p className="mt-0.5 text-xs text-[var(--muted-foreground)]/60">
                  {localizeUi("ui.characters.charactergallerytab.uploadImagesHereToKeepThemTiedTo")}{" "}
                  {characterName || "this character"}{" "}
                  {localizeUi("ui.characters.charactergallerytab.insteadOfASpecificChat")}
                </p>
              </div>
            </div>
          )}
        </>
      ) : (
        <CharacterVideosGallery characterId={characterId} characterName={characterName} />
      )}

      {lightbox && (
        <EntityImageLightbox
          owner={{ kind: "character", id: characterId }}
          image={lightbox}
          images={images}
          onClose={() => setLightbox(null)}
          onUseImage={(image) => void handleSetAvatar(image)}
          onDelete={(image) => void handleDelete(image)}
          busy={setAvatar.isPending}
        />
      )}
    </div>
  );
}

function CharacterVideosGallery({ characterId, characterName }: { characterId: string; characterName?: string }) {
  const { t: localizeUi } = useUiTranslation();
  const { data, isLoading } = useCardGalleryClips("character", characterId);
  const deleteClip = useDeleteCardGalleryClip("character", characterId);
  const uploadVideo = useUploadCardGalleryVideo("character", characterId);
  const [deletingClipId, setDeletingClipId] = useState<string | null>(null);
  const clips = (data?.clips ?? []).filter(isCharacterGalleryVideoClip);

  const handleUploadVideos = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;
      try {
        for (const file of files) {
          await uploadVideo.mutateAsync({ file });
        }
        toast.success(
          files.length === 1
            ? localizeUi("ui.characters.charactervideosgallery.videoUploaded")
            : localizeUi("ui.characters.charactervideosgallery.videosUploaded"),
        );
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : localizeUi("ui.characters.charactervideosgallery.couldNotUploadVideo"),
        );
      }
    },
    [uploadVideo, localizeUi],
  );

  const handleDeleteClip = useCallback(
    async (clip: CharacterGalleryClip) => {
      if (!canDeleteCharacterGalleryClip(clip)) return;
      if (
        !(await showConfirmDialog({
          title: localizeUi("ui.characters.charactervideosgallery.deleteClip"),
          message: characterGalleryClipDeleteMessage(clip),
          confirmLabel: localizeUi("lorebook.editor.batch.delete"),
          tone: "destructive",
        }))
      ) {
        return;
      }

      setDeletingClipId(clip.id);
      try {
        await deleteClip.mutateAsync(clip.id);
        toast.success(localizeUi("ui.characters.charactervideosgallery.videoDeleted"));
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : localizeUi("ui.characters.charactervideosgallery.couldNotDeleteVideo"),
        );
      } finally {
        setDeletingClipId(null);
      }
    },
    [deleteClip, localizeUi],
  );

  if (isLoading) {
    return (
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="shimmer aspect-video rounded-xl" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ImageUploadDropzone
        label={localizeUi("ui.characters.charactervideosgallery.uploadCharacterVideos")}
        pending={uploadVideo.isPending}
        pendingLabel="Uploading…"
        dragLabel="Drop character videos to upload"
        onFilesSelected={handleUploadVideos}
        icon={<Upload size="1rem" />}
        accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
        fileKind="video"
        className="w-full"
      />

      {clips.length > 0 ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {clips.map((clip) => (
            <CharacterClipCard
              key={clip.id}
              clip={clip}
              characterName={characterName}
              deleting={deletingClipId === clip.id}
              generating={false}
              uploading={false}
              uploadDisabled
              generationDisabled
              onGenerate={() => undefined}
              onUpload={() => undefined}
              onDelete={handleDeleteClip}
              onEditTrim={() => undefined}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-[var(--border)] py-12 text-center">
          <Film size="1.75rem" className="text-[var(--muted-foreground)]/40" />
          <div>
            <p className="text-sm font-medium text-[var(--muted-foreground)]">
              {localizeUi("ui.characters.charactervideosgallery.noCharacterVideosYet")}
            </p>
            <p className="mt-0.5 text-xs text-[var(--muted-foreground)]/60">
              {localizeUi("ui.characters.charactervideosgallery.uploadVideosOrGenerateSceneVideosWith")}{" "}
              {characterName || "this character"}.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function CharacterCallClipsGallery({ characterId, characterName }: { characterId: string; characterName?: string }) {
  const { t: localizeUi } = useUiTranslation();
  const { data, isLoading } = useCardGalleryClips("character", characterId);
  const generateCallClips = useGenerateCardCallVideoClips("character", characterId);
  const generateCustomCallClip = useGenerateCardCustomCallVideoClip("character", characterId);
  const deleteClip = useDeleteCardGalleryClip("character", characterId);
  const updateClipTrim = useUpdateCardGalleryClipTrim("character", characterId);
  const uploadClip = useUploadCardGalleryClip("character", characterId);
  const [deletingClipId, setDeletingClipId] = useState<string | null>(null);
  const [generatingClipId, setGeneratingClipId] = useState<string | null>(null);
  const [uploadingClipId, setUploadingClipId] = useState<string | null>(null);
  const [trimClip, setTrimClip] = useState<CharacterGalleryClip | null>(null);
  const [generationDialogOpen, setGenerationDialogOpen] = useState(false);
  const [generationInitialKind, setGenerationInitialKind] = useState<ConversationCallCharacterVideoClipKind | null>(
    null,
  );
  const clipUploadInputRef = useRef<HTMLInputElement | null>(null);
  const pendingClipUploadRef = useRef<{ kind: string | null; label: string | null; clipId: string } | null>(null);
  const clips = (data?.clips ?? []).filter(isCharacterCallVideoClip);
  const standardCallClips = clips.filter((clip) => clip.source === "conversation-call");
  const customCallClipCount = clips.filter((clip) => clip.source === "conversation-call-custom").length;
  const readyCallClipCount = standardCallClips.filter((clip) => clip.status === "ready").length;
  const generationLockActive =
    data?.callVideoGenerating === true ||
    clips.some((clip) => isCharacterCallVideoClip(clip) && clip.status === "generating") ||
    generateCallClips.isPending ||
    generateCustomCallClip.isPending;
  const batchGenerationPending =
    (generateCallClips.isPending || generateCustomCallClip.isPending) && generatingClipId === null;

  const openGenerationDialog = useCallback((clip?: CharacterGalleryClip) => {
    const kind =
      clip?.source === "conversation-call" ? (clip.clipKind as ConversationCallCharacterVideoClipKind | null) : null;
    if (clip && !kind) return;
    setGenerationInitialKind(kind ?? null);
    setGenerationDialogOpen(true);
  }, []);

  const handleGenerateCallClips = useCallback(
    async (input: CharacterCallVideoGenerationInput) => {
      const standardKinds = input.clipKinds?.length ? input.clipKinds : input.clipKind ? [input.clipKind] : [];
      const customClip = input.customClip?.label.trim() && input.customClip.prompt.trim() ? input.customClip : null;
      const singleKind = standardKinds.length === 1 && !customClip ? standardKinds[0] : null;
      setGeneratingClipId(
        singleKind ? `call:${singleKind}` : customClip && standardKinds.length === 0 ? "custom-call:pending" : null,
      );
      try {
        if (standardKinds.length > 0) {
          await generateCallClips.mutateAsync({
            ...input,
            clipKinds: standardKinds,
            clipCount: standardKinds.length,
            customClip: null,
          });
        }
        if (customClip) {
          await generateCustomCallClip.mutateAsync({
            ...input,
            customClip,
          });
        }
        toast.success(
          customClip && standardKinds.length === 0
            ? localizeUi("ui.characters.charactercallclipsgallery.customCallClipGenerationStarted")
            : singleKind
              ? localizeUi("ui.characters.charactercallclipsgallery.callClipGenerationStarted")
              : customClip
                ? localizeUi("ui.characters.charactercallclipsgallery.callClipAndCustomClipGenerationStarted")
                : localizeUi("ui.characters.charactercallclipsgallery.callClipGenerationBatchStarted"),
        );
        setGenerationDialogOpen(false);
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : localizeUi("ui.characters.charactercallclipsgallery.couldNotStartCallClipGeneration"),
        );
      } finally {
        setGeneratingClipId(null);
      }
    },
    [generateCallClips, generateCustomCallClip, localizeUi],
  );

  const handleUploadClipFile = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      const pending = pendingClipUploadRef.current;
      event.target.value = "";
      if (!file || !pending) return;

      setUploadingClipId(pending.clipId);
      try {
        await uploadClip.mutateAsync({
          file,
          label: pending.label,
          kind: pending.kind,
        });
        toast.success(
          pending.kind
            ? localizeUi("ui.characters.charactercallclipsgallery.value1Uploaded", {
                value1: pending.label || localizeUi("ui.characters.charactercallclipsgallery.callClip"),
              })
            : localizeUi("ui.characters.charactercallclipsgallery.clipUploaded"),
        );
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : localizeUi("ui.characters.charactercallclipsgallery.couldNotUploadClip"),
        );
      } finally {
        pendingClipUploadRef.current = null;
        setUploadingClipId(null);
      }
    },
    [uploadClip, localizeUi],
  );

  const handleUploadCallClip = useCallback(
    (clip?: CharacterGalleryClip) => {
      if (uploadClip.isPending) return;
      const kind = clip?.source === "conversation-call" ? clip.clipKind : null;
      if (clip && !kind) return;
      pendingClipUploadRef.current = {
        kind,
        label: kind ? (clip?.label ?? null) : null,
        clipId: clip?.id ?? "custom-call:upload",
      };
      clipUploadInputRef.current?.click();
    },
    [uploadClip.isPending],
  );

  const handleDeleteClip = useCallback(
    async (clip: CharacterGalleryClip) => {
      if (!canDeleteCharacterGalleryClip(clip)) return;
      if (
        !(await showConfirmDialog({
          title: localizeUi("ui.characters.charactervideosgallery.deleteClip"),
          message: characterGalleryClipDeleteMessage(clip),
          confirmLabel: localizeUi("lorebook.editor.batch.delete"),
          tone: "destructive",
        }))
      ) {
        return;
      }

      setDeletingClipId(clip.id);
      try {
        await deleteClip.mutateAsync(clip.id);
        toast.success(
          clip.source === "conversation-call"
            ? localizeUi("ui.characters.charactercallclipsgallery.callClipReset")
            : localizeUi("ui.characters.charactercallclipsgallery.clipDeleted"),
        );
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : localizeUi("ui.characters.charactercallclipsgallery.couldNotDeleteClip"),
        );
      } finally {
        setDeletingClipId(null);
      }
    },
    [deleteClip, localizeUi],
  );

  const handleSaveTrim = useCallback(
    async (clip: CharacterGalleryClip, trim: { trimStartSeconds: number | null; trimEndSeconds: number | null }) => {
      try {
        await updateClipTrim.mutateAsync({
          clipId: clip.id,
          ...trim,
        });
        toast.success(localizeUi("ui.characters.charactercallclipsgallery.clipTrimSaved"));
        setTrimClip(null);
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : localizeUi("ui.characters.charactercallclipsgallery.couldNotSaveClipTrim"),
        );
      }
    },
    [updateClipTrim, localizeUi],
  );

  if (isLoading) {
    return (
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="shimmer aspect-video rounded-xl" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <input
        ref={clipUploadInputRef}
        type="file"
        accept="video/mp4,.mp4"
        className="hidden"
        onChange={handleUploadClipFile}
      />
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] p-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[var(--foreground)]">
            {localizeUi("ui.characters.charactercallclipsgallery.videoCallClips")}
          </p>
          <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
            {readyCallClipCount}/{standardCallClips.length || 6}{" "}
            {localizeUi("ui.characters.charactercallclipsgallery.standardReady")} {customCallClipCount}{" "}
            {localizeUi("ui.characters.charactercallclipsgallery.custom")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleUploadCallClip()}
            disabled={uploadClip.isPending}
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-3 py-2 text-xs font-semibold text-[var(--foreground)] transition-colors hover:border-[var(--primary)]/50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {uploadClip.isPending && uploadingClipId === "custom-call:upload" ? (
              <Spinner size="sm" />
            ) : (
              <Upload size="0.85rem" />
            )}
            {localizeUi("ui.characters.charactercallclipsgallery.uploadExtra")}
          </button>
          <button
            type="button"
            onClick={() => openGenerationDialog()}
            disabled={generationLockActive}
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--primary)] px-3 py-2 text-xs font-semibold text-[var(--primary-foreground)] transition-all hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60"
          >
            {batchGenerationPending ? <Spinner size="sm" /> : <Wand2 size="0.85rem" />}
            {batchGenerationPending
              ? localizeUi("ui.characters.charactercallclipsgallery.generating")
              : localizeUi("ui.characters.charactercallclipsgallery.generateClips")}
          </button>
        </div>
      </div>

      {clips.length > 0 ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {clips.map((clip) => (
            <CharacterClipCard
              key={clip.id}
              clip={clip}
              characterName={characterName}
              deleting={deletingClipId === clip.id}
              generating={generatingClipId === clip.id}
              uploading={uploadingClipId === clip.id}
              uploadDisabled={uploadClip.isPending}
              generationDisabled={generationLockActive}
              onGenerate={openGenerationDialog}
              onUpload={handleUploadCallClip}
              onDelete={handleDeleteClip}
              onEditTrim={setTrimClip}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-[var(--border)] py-12 text-center">
          <Film size="1.75rem" className="text-[var(--muted-foreground)]/40" />
          <div>
            <p className="text-sm font-medium text-[var(--muted-foreground)]">
              {localizeUi("ui.characters.charactercallclipsgallery.noCallClipsYet")}
            </p>
            <p className="mt-0.5 text-xs text-[var(--muted-foreground)]/60">
              {localizeUi("ui.characters.charactercallclipsgallery.generateOrUploadVideoCallLoopsFor")}{" "}
              {characterName || "this character"}.
            </p>
          </div>
        </div>
      )}
      <CharacterClipTrimModal
        clip={trimClip}
        saving={updateClipTrim.isPending}
        onClose={() => setTrimClip(null)}
        onSave={handleSaveTrim}
      />
      <CallClipGenerationModal
        open={generationDialogOpen}
        entityName={characterName || "this character"}
        initialKind={generationInitialKind}
        generating={generateCallClips.isPending || generateCustomCallClip.isPending}
        onClose={() => setGenerationDialogOpen(false)}
        onGenerate={handleGenerateCallClips}
      />
    </div>
  );
}

function CharacterClipPreviewVideo({ clip }: { clip: CharacterGalleryClip }) {
  const isCallVideoClip = isCharacterCallVideoClip(clip);
  return (
    <video
      src={clip.url ?? undefined}
      controls
      muted={isCallVideoClip}
      preload="metadata"
      className="h-full w-full bg-black object-contain"
      onLoadedMetadata={(event) => {
        if (isCallVideoClip) keepCharacterCallClipVideoSilent(event);
        seekCharacterCallClipToTrimStart(event.currentTarget, clip);
      }}
      onPlay={(event) => {
        if (isCallVideoClip) keepCharacterCallClipVideoSilent(event);
        seekCharacterCallClipToTrimStart(event.currentTarget, clip);
      }}
      onTimeUpdate={(event) => handleCharacterCallClipTimeUpdate(event.currentTarget, clip)}
      onVolumeChange={isCallVideoClip ? keepCharacterCallClipVideoSilent : undefined}
    />
  );
}

function CharacterClipTrimModal({
  clip,
  saving,
  onClose,
  onSave,
}: {
  clip: CharacterGalleryClip | null;
  saving: boolean;
  onClose: () => void;
  onSave: (
    clip: CharacterGalleryClip,
    trim: { trimStartSeconds: number | null; trimEndSeconds: number | null },
  ) => void | Promise<void>;
}) {
  const { t: localizeUi } = useUiTranslation();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [duration, setDuration] = useState<number | null>(null);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(0);
  const [endIsNatural, setEndIsNatural] = useState(true);

  useEffect(() => {
    if (!clip) return;
    const nextStart = readClipTrimStart(clip);
    const nextEnd = readClipTrimEnd(clip);
    setDuration(null);
    setStart(nextStart);
    setEnd(nextEnd ?? 0);
    setEndIsNatural(nextEnd === null);
  }, [clip]);

  const handleLoadedMetadata = useCallback(
    (event: SyntheticEvent<HTMLVideoElement>) => {
      const video = event.currentTarget;
      keepCharacterCallClipVideoSilent(event);
      const videoDuration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
      const nextEnd = readClipTrimEnd(clip ?? { trimEndSeconds: null }) ?? videoDuration;
      setDuration(videoDuration);
      setEnd((current) => (current > 0 ? Math.min(current, videoDuration || current) : nextEnd));
      video.currentTime = readClipTrimStart(clip ?? { trimStartSeconds: null });
    },
    [clip],
  );

  if (!clip || !clip.url || !isCharacterCallVideoClip(clip)) return null;

  const resolvedDuration = duration && duration > 0 ? duration : Math.max(end, readClipTrimEnd(clip) ?? 0, 1);
  const minGap = Math.min(0.1, Math.max(0.02, resolvedDuration / 20));
  const safeStart = Math.min(start, Math.max(0, end - minGap));
  const safeEnd = Math.max(end || resolvedDuration, safeStart + minGap);
  const canSave = safeEnd > safeStart + 0.01;

  const handleStartChange = (event: ChangeEvent<HTMLInputElement>) => {
    const value = Number(event.target.value);
    if (!Number.isFinite(value)) return;
    setStart(Math.min(roundClipTrimSecond(value), Math.max(0, safeEnd - minGap)));
  };

  const handleEndChange = (event: ChangeEvent<HTMLInputElement>) => {
    const value = Number(event.target.value);
    if (!Number.isFinite(value)) return;
    setEnd(Math.max(roundClipTrimSecond(value), safeStart + minGap));
    setEndIsNatural(false);
  };

  const handleReset = () => {
    setStart(0);
    setEnd(resolvedDuration);
    setEndIsNatural(true);
    if (videoRef.current) videoRef.current.currentTime = 0;
  };

  const handleSave = () => {
    const trimStartSeconds = safeStart > 0.01 ? roundClipTrimSecond(safeStart) : null;
    const trimEndSeconds =
      endIsNatural || (duration !== null && safeEnd >= duration - 0.05) ? null : roundClipTrimSecond(safeEnd);
    void onSave(clip, { trimStartSeconds, trimEndSeconds });
  };

  const previewClip: CharacterGalleryClip = {
    ...clip,
    trimStartSeconds: safeStart > 0.01 ? safeStart : null,
    trimEndSeconds: endIsNatural ? null : safeEnd,
  };

  return (
    <Modal
      open={Boolean(clip)}
      onClose={onClose}
      title={localizeUi("ui.characters.charactercliptrimmodal.trimValue1", {
        value1: clip.label || localizeUi("ui.panels.ttsconfigcard.clip"),
      })}
      width="max-w-2xl"
      closeButtonClassName="max-sm:hidden"
      footer={
        <>
          <button type="button" onClick={handleSave} disabled={saving || !canSave} className={SHEET_BUTTON_PRIMARY}>
            {saving ? <Spinner size="sm" /> : <Scissors size="0.85rem" />}
            {localizeUi("ui.characters.charactercliptrimmodal.saveTrim")}
          </button>
          <button type="button" onClick={handleReset} className={SHEET_BUTTON_SECONDARY}>
            <RotateCcw size="0.85rem" />
            {localizeUi("ui.characters.charactercliptrimmodal.reset")}
          </button>
          <button type="button" onClick={onClose} className={SHEET_BUTTON_QUIET}>
            {localizeUi("chat.delete.dialog.cancel")}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-black">
          <video
            ref={videoRef}
            key={clip.id}
            src={clip.url}
            controls
            loop
            muted
            playsInline
            preload="metadata"
            className="aspect-video w-full object-contain"
            onLoadedMetadata={handleLoadedMetadata}
            onPlay={(event) => {
              keepCharacterCallClipVideoSilent(event);
              seekCharacterCallClipToTrimStart(event.currentTarget, previewClip);
            }}
            onTimeUpdate={(event) =>
              handleCharacterCallClipTimeUpdate(event.currentTarget, previewClip, { loop: true })
            }
            onVolumeChange={keepCharacterCallClipVideoSilent}
          />
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted-foreground)]">
            <span>
              {localizeUi("ui.characters.charactercliptrimmodal.start")} {formatTrimSecond(safeStart)}
            </span>
            <span>
              {localizeUi("ui.characters.charactercliptrimmodal.end")}{" "}
              {endIsNatural ? localizeUi("ui.characters.charactercliptrimmodal.naturalEnd") : formatTrimSecond(safeEnd)}
            </span>
          </div>
          <div className="mt-3 grid gap-3">
            <label className="grid gap-1 text-xs font-medium text-[var(--foreground)]">
              {localizeUi("ui.characters.charactercliptrimmodal.start")}
              <input
                type="range"
                min={0}
                max={Math.max(0, safeEnd - minGap)}
                step={0.05}
                value={safeStart}
                onChange={handleStartChange}
                className="w-full accent-[var(--primary)]"
              />
            </label>
            <label className="grid gap-1 text-xs font-medium text-[var(--foreground)]">
              {localizeUi("ui.characters.charactercliptrimmodal.end")}
              <input
                type="range"
                min={Math.min(resolvedDuration, safeStart + minGap)}
                max={resolvedDuration}
                step={0.05}
                value={Math.min(safeEnd, resolvedDuration)}
                onChange={handleEndChange}
                className="w-full accent-[var(--primary)]"
              />
            </label>
          </div>
        </div>
      </div>
    </Modal>
  );
}

function CharacterClipCard({
  clip,
  characterName,
  deleting,
  generating,
  uploading,
  uploadDisabled,
  generationDisabled,
  onGenerate,
  onUpload,
  onDelete,
  onEditTrim,
}: {
  clip: CharacterGalleryClip;
  characterName?: string;
  deleting: boolean;
  generating: boolean;
  uploading: boolean;
  uploadDisabled: boolean;
  generationDisabled: boolean;
  onGenerate: (clip: CharacterGalleryClip) => void | Promise<void>;
  onUpload: (clip: CharacterGalleryClip) => void;
  onDelete: (clip: CharacterGalleryClip) => void | Promise<void>;
  onEditTrim: (clip: CharacterGalleryClip) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const sourceLabel = clip.origin === "uploaded" ? "Uploaded" : characterGalleryClipSourceLabel(clip.source);
  const dateLabel = formatClipDate(clip.updatedAt ?? clip.createdAt);
  const isReady = clip.status === "ready" && Boolean(clip.url);
  const canDelete = canDeleteCharacterGalleryClip(clip);
  const isCallVideoClip = isCharacterCallVideoClip(clip);
  const canTrim = isReady && isCallVideoClip;
  const canGenerate =
    clip.source === "conversation-call" &&
    Boolean(clip.clipKind) &&
    (clip.status === "missing" || clip.status === "error");
  const canUploadSlot = clip.source === "conversation-call" && Boolean(clip.clipKind);
  const clipDetails = [clip.durationSeconds ? `${clip.durationSeconds}s` : null, clip.aspectRatio]
    .filter(Boolean)
    .join(" · ");
  const trimLabel = characterClipTrimLabel(clip);

  return (
    <div className="group overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] transition-all hover:border-[var(--primary)]/30 hover:shadow-md">
      <div className="relative aspect-video bg-[var(--secondary)]">
        {isReady && clip.url ? (
          <CharacterClipPreviewVideo clip={clip} />
        ) : (
          <div className="absolute inset-0">
            <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-xs text-[var(--muted-foreground)]">
              {clip.status === "generating" ? (
                <Spinner size="lg" className="text-[var(--primary)]" />
              ) : clip.status === "error" ? (
                <AlertTriangle size="1.25rem" className="text-[var(--destructive)]" />
              ) : (
                <Film size="1.25rem" className="opacity-50" />
              )}
              <span>
                {clip.status === "missing" ? localizeUi("ui.characters.characterclipcard.notGenerated") : clip.status}
              </span>
            </div>
            {canGenerate || canUploadSlot ? (
              <div className="absolute inset-x-2 bottom-2 flex flex-wrap items-center justify-center gap-1.5">
                {canGenerate ? (
                  <button
                    type="button"
                    onClick={() => void onGenerate(clip)}
                    disabled={generationDisabled || generating}
                    className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 py-1 text-[0.7rem] font-semibold text-[var(--foreground)] opacity-0 shadow-sm transition-all hover:border-[var(--primary)]/50 hover:text-[var(--primary)] focus-visible:opacity-100 disabled:cursor-not-allowed disabled:text-[var(--muted-foreground)] group-hover:opacity-100 max-md:opacity-100"
                    title={localizeUi("ui.characters.characterclipcard.generateValue1", {
                      value1: clip.label || localizeUi("ui.characters.characterclipcard.callClip"),
                    })}
                  >
                    {generating ? <Spinner size="sm" /> : <Wand2 size="0.75rem" />}
                    <span>{localizeUi("ui.characters.characterclipcard.generate")}</span>
                  </button>
                ) : null}
                {canUploadSlot ? (
                  <button
                    type="button"
                    onClick={() => onUpload(clip)}
                    disabled={uploading || uploadDisabled || generationDisabled}
                    className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 py-1 text-[0.7rem] font-semibold text-[var(--foreground)] opacity-0 shadow-sm transition-all hover:border-[var(--primary)]/50 hover:text-[var(--primary)] focus-visible:opacity-100 disabled:cursor-not-allowed disabled:text-[var(--muted-foreground)] group-hover:opacity-100 max-md:opacity-100"
                    title={localizeUi("ui.characters.characterclipcard.uploadValue1", {
                      value1: clip.label || localizeUi("ui.characters.characterclipcard.callClip"),
                    })}
                  >
                    {uploading ? <Spinner size="sm" /> : <Upload size="0.75rem" />}
                    <span>{localizeUi("ui.characters.characterclipcard.upload")}</span>
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        )}
        <div className="pointer-events-none absolute left-2 top-2 rounded-md bg-black/65 px-2 py-1 text-[0.65rem] font-semibold text-white">
          {sourceLabel}
        </div>
        {trimLabel ? (
          <div className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-black/65 px-2 py-1 text-[0.65rem] font-semibold text-white">
            {trimLabel}
          </div>
        ) : null}
      </div>
      <div className="space-y-2 p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[var(--foreground)]">
              {clip.label || characterName || "Clip"}
            </p>
            <p className="mt-0.5 truncate text-[0.6875rem] text-[var(--muted-foreground)]">
              {clip.chatName
                ? localizeUi("ui.characters.characterclipcard.value1Value2", {
                    value1: clip.chatName,
                    value2: dateLabel,
                  })
                : dateLabel}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {canTrim ? (
              <button
                type="button"
                onClick={() => onEditTrim(clip)}
                className="rounded-lg border border-[var(--border)] bg-[var(--secondary)] p-1.5 text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)]"
                title={localizeUi("ui.characters.characterclipcard.trimLoop")}
                aria-label={localizeUi("ui.characters.charactercliptrimmodal.trimValue1", {
                  value1: clip.label || localizeUi("ui.panels.ttsconfigcard.clip"),
                })}
              >
                <Scissors size="0.75rem" />
              </button>
            ) : null}
            {canUploadSlot ? (
              <button
                type="button"
                onClick={() => onUpload(clip)}
                disabled={uploading || uploadDisabled || generationDisabled}
                className="inline-flex items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--secondary)] p-1.5 text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-60"
                title={localizeUi("ui.characters.characterclipcard.uploadReplacement")}
                aria-label={localizeUi("ui.characters.characterclipcard.uploadReplacementForValue1", {
                  value1: clip.label || localizeUi("ui.panels.ttsconfigcard.clip"),
                })}
              >
                {uploading ? <Spinner size="sm" /> : <Upload size="0.75rem" />}
              </button>
            ) : null}
            {isReady && clip.url ? (
              <a
                href={clip.url}
                download
                className="rounded-lg border border-[var(--border)] bg-[var(--secondary)] p-1.5 text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)]"
                title={localizeUi("ui.characters.charactergallerytab.download")}
              >
                <Download size="0.75rem" />
              </a>
            ) : null}
            {canDelete ? (
              <button
                type="button"
                onClick={() => void onDelete(clip)}
                disabled={deleting}
                className="inline-flex items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--secondary)] p-1.5 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-60"
                title={localizeUi("lorebook.editor.batch.delete")}
                aria-label={localizeUi("ui.characters.characterclipcard.deleteValue1", {
                  value1: clip.label || localizeUi("ui.panels.ttsconfigcard.clip"),
                })}
              >
                {deleting ? <Spinner size="sm" /> : <Trash2 size="0.75rem" />}
              </button>
            ) : null}
          </div>
        </div>
        {clip.prompt ? (
          <p className="line-clamp-2 text-xs leading-relaxed text-[var(--muted-foreground)]">{clip.prompt}</p>
        ) : null}
        {clipDetails ? <p className="text-[0.65rem] text-[var(--muted-foreground)]/70">{clipDetails}</p> : null}
      </div>
    </div>
  );
}

// ── Sprites Tab ──

const DEFAULT_EXPRESSIONS = [
  "neutral",
  "happy",
  "sad",
  "angry",
  "surprised",
  "embarrassed",
  "thinking",
  "laughing",
  "worried",
  "scared",
  "disgusted",
  "love",
  "smirk",
  "crying",
  "determined",
  "hurt",
];

function sanitizeSpriteExportFolderName(value: string, fallback: string): string {
  const sanitized = value
    .replace(/[\\/]/g, "_")
    .replace(/[^a-z0-9._ -]+/gi, "_")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[.\s_-]+|[.\s_-]+$/g, "");
  return sanitized || fallback;
}

function SpritesTab({
  characterId,
  characterName,
  defaultAppearance,
  defaultAvatarUrl,
  characterSheetImageId,
  characterSheetIsReference,
  wardrobe,
}: {
  characterId: string;
  characterName?: string;
  defaultAppearance?: string;
  defaultAvatarUrl?: string | null;
  characterSheetImageId?: string | null;
  characterSheetIsReference?: boolean;
  /** Wardrobe badges on folders and the wardrobe's "Show folder" request (#10095). */
  wardrobe?: SpriteLibraryWardrobe;
}) {
  const { t: localizeUi } = useUiTranslation();
  type SpriteCategory = "expressions" | "full-body" | "clips";
  const characterSheetUrl = useCharacterSheetImageUrl("character", characterId, characterSheetImageId);

  const { data: sprites, isLoading } = useCharacterSprites(characterId);
  const { data: spriteCapabilities } = useSpriteCapabilities();
  const { data: installedCapabilities = [] } = useInstalledCapabilityPackages(true);
  const conversationCallsInstalled = installedCapabilities.some(
    (item) => item.status === "active" && item.manifest.kind.includes("conversation-calls"),
  );
  const uploadSprite = useUploadSprite();
  const importFolder = useImportSpriteFolder();
  const deleteSprite = useDeleteSprite();
  const renameSprite = useRenameSprite();
  const exportSprites = useExportSprites();
  const cleanupSavedSprites = useCleanupSavedSprites();
  const restoreSpriteCleanupBackup = useRestoreSpriteCleanupBackup();
  const queryClient = useQueryClient();
  const [category, setCategory] = useTabPlace<SpriteCategory>(
    tabPlaceKey("character", characterId),
    "spriteCategory",
    "expressions",
  );
  const [addOpen, setAddOpen] = useState(false);
  const [cleanupOpen, setCleanupOpen] = useState(false);
  const [detailsExpression, setDetailsExpression] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [cleaningSprites, setCleaningSprites] = useState(false);
  const [savedCleanupStrength, setSavedCleanupStrength] = useState(35);
  const [restoringCleanup, setRestoringCleanup] = useState(false);
  const [lastCleanupBackupId, setLastCleanupBackupId] = useState<string | null>(null);
  const [exportAnchor, setExportAnchor] = useState<{ x: number; y: number } | null>(null);
  const [framingSprite, setFramingSprite] = useState<SpriteInfo | null>(null);
  const [savingFrame, setSavingFrame] = useState(false);
  const [wandCleanupSprite, setWandCleanupSprite] = useState<SpriteInfo | null>(null);
  const [savingWandCleanup, setSavingWandCleanup] = useState(false);
  const [deleteSpriteRequest, setDeleteSpriteRequest] = useState<SpriteInfo | null>(null);
  const [deletingSprites, setDeletingSprites] = useState<"single" | "selected" | null>(null);
  const [folderProgress, setFolderProgress] = useState<{ done: number; total: number } | null>(null);
  // The generator's run lives at the app root, so leaving this tab mid-run doesn't stop it (SpriteGeneratorHost).
  const spriteGenKey = `character:${characterId}`;
  const spriteGenOpen = useSpriteGeneratorOpen(spriteGenKey);
  const spriteLibraryRef = useSpriteLibraryReturn<HTMLDivElement>(spriteGenOpen);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingExpressionRef = useRef("");
  const pendingReplaceRef = useRef(false);

  const allSprites = useMemo(() => sprites ?? [], [sprites]);
  const categorySprites = allSprites.filter((s) =>
    category === "clips"
      ? false
      : category === "full-body"
        ? s.expression.startsWith("full_")
        : !s.expression.startsWith("full_"),
  );
  const library = useSpriteLibrary(
    characterId,
    categorySprites,
    category === "full-body" ? "full-body" : "expressions",
  );
  // A wardrobe item's "Show folder" (#10095) lands in the folder's own family (faces or bodies).
  const focusCategory = wardrobe?.focus
    ? library.query.data?.folders.find((folder) => folder.id === wardrobe.focus?.folderId)?.category
    : undefined;
  // Once per request: picking another tab while the folder is still loading is the user's call.
  const focusNonce = wardrobe?.focus?.nonce;
  useEffect(() => {
    if (focusCategory && focusCategory !== category) setCategory(focusCategory);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per request and once its folder is known
  }, [focusNonce, focusCategory]);
  const visibleSprites = library.visible;
  const selectedSprites = visibleSprites.filter((sprite) => library.selected.includes(sprite.expression));
  const detailSprite = allSprites.find((sprite) => sprite.expression === detailsExpression) ?? null;
  const detailPanelRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (detailsExpression) detailPanelRef.current?.scrollIntoView({ block: "nearest", behavior: scrollBehavior() });
  }, [detailsExpression]);
  const spriteBusy =
    uploading || !!folderProgress || cleaningSprites || !!deletingSprites || savingFrame || savingWandCleanup;
  const spriteActionClass = "mari-editor-action min-h-[44px]! px-3 md:min-h-9!";
  const addPanelId = useId();
  const cleanupPanelId = useId();
  useEffect(() => {
    if (library.selected.length === 0) setCleanupOpen(false);
  }, [library.selected.length]);
  const portraitExpressionSprites = allSprites.filter((sprite) => !sprite.expression.toLowerCase().startsWith("full_"));
  const existingExpressions = new Set(
    categorySprites.map((sprite) =>
      category === "full-body"
        ? (sprite.label ?? sprite.expression).replace(/^full_/, "")
        : (sprite.label ?? sprite.expression),
    ),
  );
  const suggestedExpressions = DEFAULT_EXPRESSIONS.filter((e) => !existingExpressions.has(e));
  const spriteGenerationUnavailable = spriteCapabilities?.spriteGenerationAvailable === false;
  const spriteGenerationReason = spriteCapabilities?.reason ?? "Sprite generation is unavailable on this platform.";
  const backgroundCleanupUnavailable = spriteCapabilities?.backgroundRemovalAvailable === false;
  const backgroundCleanupReason = spriteCapabilities?.reason ?? "Background cleanup is unavailable on this platform.";

  const categoryTabs = (
    <div className="inline-flex rounded-xl bg-[var(--secondary)] p-1 ring-1 ring-[var(--border)] max-md:w-full max-md:[&>button]:min-w-0 max-md:[&>button]:flex-1">
      {[
        { id: "expressions" as const, label: localizeUi("sprites.library.expressions") },
        { id: "full-body" as const, label: localizeUi("sprites.library.fullBody") },
        ...(conversationCallsInstalled ? [{ id: "clips" as const, label: localizeUi("sprites.library.clips") }] : []),
      ].map((tab) => (
        <button
          key={tab.id}
          type="button"
          disabled={spriteBusy}
          onClick={() => {
            setCategory(tab.id);
            // A tab the user picks wins over a folder jump still waiting for its sprites.
            wardrobe?.onCancelFocus?.();
            library.setSelected([]);
            setCleanupOpen(false);
          }}
          aria-pressed={category === tab.id}
          className={cn(
            "min-h-[44px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 md:min-h-9",
            category === tab.id
              ? "bg-[var(--primary)]/15 text-[var(--primary)]"
              : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
          )}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );

  const normalizeExpressionForCategory = useCallback(
    (raw: string) => normalizeSpriteExpressionLabel(raw, { fullBody: category === "full-body" }),
    [category],
  );

  const displayExpression = useCallback(
    (stored: string) => {
      const label = allSprites.find((sprite) => sprite.expression === stored)?.label ?? stored;
      return category === "full-body" ? label.replace(/^full_/, "") : label;
    },
    [allSprites, category],
  );

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const expression = pendingExpressionRef.current;
    if (!expression) return;

    setUploading(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await uploadSprite.mutateAsync({
          characterId,
          expression,
          image: reader.result as string,
          ...(!pendingReplaceRef.current ? { folderId: null } : {}),
        });
        pendingExpressionRef.current = "";
      } catch (error) {
        toast.error(error instanceof Error ? error.message : String(error));
      } finally {
        setUploading(false);
      }
    };
    reader.onerror = () => {
      toast.error(localizeUi("sprites.library.readFailed"));
      setUploading(false);
    };
    reader.readAsDataURL(file);
    // Reset input so same file can be re-selected
    e.target.value = "";
  };

  /** Open the sprite picker unless another single-file upload is already running. */
  const startUpload = (expression: string, replace = false) => {
    if (uploading || !expression) return;
    pendingExpressionRef.current = expression;
    pendingReplaceRef.current = replace;
    fileInputRef.current?.click();
  };

  const handleImageFiles = async (files: File[]) => {
    if (!files.length || spriteBusy) return;
    setFolderProgress({ done: 0, total: files.length });
    try {
      const result = await importFolder.mutateAsync({
        characterId,
        files,
        folderId: null,
        preserveFolders: false,
        fullBody: category === "full-body",
        onProgress: setFolderProgress,
        nameHints: characterName ? [characterName] : [],
      });
      const notify =
        result.imported === 0
          ? result.failed
            ? toast.error
            : toast.warning
          : result.failed
            ? toast.warning
            : toast.success;
      notify(
        localizeUi(
          result.imported
            ? "sprites.library.importResult"
            : result.failed
              ? "sprites.library.importFailed"
              : "sprites.library.noImages",
          { count: result.imported || result.failed },
        ),
        {
          description:
            [
              result.imported > 0 &&
                result.failed > 0 &&
                localizeUi("sprites.library.importFailed", { count: result.failed }),
              result.firstError,
            ]
              .filter(Boolean)
              .join(" ") || undefined,
        },
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
    } finally {
      setFolderProgress(null);
    }
  };

  const handleDeleteSingleSprite = useCallback(async () => {
    if (!deleteSpriteRequest) return;
    setDeletingSprites("single");
    try {
      await deleteSprite.mutateAsync({ characterId, expression: deleteSpriteRequest.expression });
      setDeleteSpriteRequest(null);
      setDetailsExpression(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
    } finally {
      setDeletingSprites(null);
    }
  }, [characterId, deleteSprite, deleteSpriteRequest]);

  // Rename happens in the sprite's detail panel, not a dialog over it (QC Nov 28 p2 M1).
  const [renameDraft, setRenameDraft] = useState<string | null>(null);
  useEffect(() => setRenameDraft(null), [detailsExpression]);
  const handleRenameSprite = useCallback(
    async (sprite: SpriteInfo, nextExpression: string) => {
      const normalized = normalizeExpressionForCategory(nextExpression);
      if (!normalized || normalized === (sprite.label ?? sprite.expression)) {
        setRenameDraft(null);
        return;
      }
      try {
        await renameSprite.mutateAsync({
          characterId,
          expression: sprite.expression,
          nextExpression: normalized,
        });
        setRenameDraft(null);
        toast.success(localizeUi("ui.characters.spritestab.renamedSprite"));
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : localizeUi("ui.characters.spritestab.failedToRenameSprite"),
        );
      }
    },
    [characterId, localizeUi, normalizeExpressionForCategory, renameSprite],
  );

  const handleDeleteSelectedSprites = async () => {
    const targets = selectedSprites;
    if (!targets.length || spriteBusy) return;
    if (
      !(await showConfirmDialog({
        title: localizeUi("sprites.library.deleteSelectedTitle", { count: targets.length }),
        message: localizeUi("sprites.library.deleteSelectedMessage", { count: targets.length }),
        confirmLabel: localizeUi("lorebook.editor.batch.delete"),
        tone: "destructive",
      }))
    )
      return;
    setDeletingSprites("selected");
    try {
      for (const sprite of targets) {
        await deleteSprite.mutateAsync({ characterId, expression: sprite.expression });
      }
      library.setSelected([]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
    } finally {
      setDeletingSprites(null);
    }
  };

  const handleExportSprites = useCallback(
    async (spritesToExport: SpriteInfo[], modeLabel: "visible" | "all") => {
      if (spritesToExport.length === 0) return;

      setExporting(true);

      try {
        const scopeLabel =
          modeLabel === "all" ? "sprites" : category === "full-body" ? "full-body-sprites" : "expressions";
        const folderName = sanitizeSpriteExportFolderName(`${characterName || "character"}-${scopeLabel}`, "sprites");
        const saveStatus = await exportSprites.mutateAsync({
          characterId,
          expressions: spritesToExport.map((sprite) => sprite.expression),
          folderName,
        });
        if (saveStatus === "saved")
          toast.success(
            modeLabel === "all"
              ? localizeUi("ui.characters.spritestab.exportedValue1SpriteValue2AsAFolder", {
                  value1: spritesToExport.length,
                  value2: spritesToExport.length === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
                })
              : localizeUi("ui.characters.spritestab.exportedValue1Value2SpriteValue3AsAFolder", {
                  value1: spritesToExport.length,
                  value2:
                    category === "full-body"
                      ? localizeUi("ui.characters.spritestab.fullBody_0fbbc4a")
                      : localizeUi("ui.characters.spritestab.expression"),
                  value3: spritesToExport.length === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
                }),
          );
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : localizeUi("ui.characters.spritestab.noSpritesWereExportedPleaseTryAgain"),
        );
      } finally {
        setExporting(false);
      }
    },
    [category, characterId, characterName, exportSprites, localizeUi],
  );

  const handleCleanVisibleSprites = useCallback(async () => {
    const cleanupSprites = visibleSprites.filter((sprite) => library.selected.includes(sprite.expression));
    if (cleanupSprites.length === 0) return;

    const modeLabel = category === "full-body" ? "full-body" : "expression";
    if (
      !(await showConfirmDialog({
        title: localizeUi("ui.characters.spritestab.cleanSpriteBackgrounds"),
        message: localizeUi("ui.characters.spritestab.cleanBackgroundsOnValue1SavedValue2SpriteValue3At", {
          value1: cleanupSprites.length,
          value2: modeLabel,
          value3: cleanupSprites.length === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
          value4: savedCleanupStrength,
        }),
        confirmLabel: localizeUi("ui.characters.spritestab.clean"),
      }))
    ) {
      return;
    }

    setCleaningSprites(true);
    try {
      const result = await cleanupSavedSprites.mutateAsync({
        characterId,
        expressions: cleanupSprites.map((sprite) => sprite.expression),
        cleanupStrength: savedCleanupStrength,
        engine: "auto",
      });

      if (result.processed > 0) {
        setLastCleanupBackupId(result.backupId ?? null);
        const engineDetails =
          result.backgroundRemoverProcessed && result.builtinProcessed
            ? ` with automatic matte cleanup and AI fallback`
            : result.backgroundRemoverProcessed
              ? ` with AI fallback`
              : ` with automatic matte cleanup`;
        toast.success(
          localizeUi("ui.characters.spritestab.cleanedValue1SavedSpriteValue2Value3", {
            value1: result.processed,
            value2: result.processed === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
            value3: engineDetails,
          }),
        );
      }
      if (result.failed.length > 0) {
        toast.warning(
          localizeUi("ui.characters.spritestab.value1SpriteValue2CouldNotBeCleaned", {
            value1: result.failed.length,
            value2: result.failed.length === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
          }),
        );
      }
    } catch (err: any) {
      toast.error(err?.message || localizeUi("ui.characters.spritestab.failedToCleanSavedSprites"));
    } finally {
      setCleaningSprites(false);
      setCleanupOpen(false);
    }
  }, [library.selected, category, characterId, cleanupSavedSprites, savedCleanupStrength, visibleSprites, localizeUi]);

  const handleRestoreLastCleanup = useCallback(async () => {
    if (!lastCleanupBackupId) return;
    setRestoringCleanup(true);
    try {
      const result = await restoreSpriteCleanupBackup.mutateAsync({
        characterId,
        backupId: lastCleanupBackupId,
      });
      if (result.restored > 0) {
        toast.success(
          localizeUi("ui.characters.spritestab.restoredValue1SpriteValue2FromTheCleanupBackup", {
            value1: result.restored,
            value2: result.restored === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
          }),
        );
      }
      if (result.failed.length > 0) {
        toast.warning(
          localizeUi("ui.characters.spritestab.value1SpriteValue2CouldNotBeRestored", {
            value1: result.failed.length,
            value2: result.failed.length === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
          }),
        );
      } else {
        setLastCleanupBackupId(null);
      }
    } catch (err: any) {
      toast.error(err?.message || localizeUi("ui.characters.spritestab.failedToRestoreSpriteCleanupBackup"));
    } finally {
      setRestoringCleanup(false);
    }
  }, [characterId, lastCleanupBackupId, restoreSpriteCleanupBackup, localizeUi]);

  const handleApplySpriteFrame = useCallback(
    async (croppedDataUrl: string) => {
      if (!framingSprite) return;

      setSavingFrame(true);
      try {
        await uploadSprite.mutateAsync({
          characterId,
          expression: framingSprite.expression,
          image: croppedDataUrl,
        });
        toast.success(
          localizeUi("ui.characters.spritestab.framedValue1Sprite", {
            value1: displayExpression(framingSprite.expression),
          }),
        );
        setFramingSprite(null);
      } finally {
        setSavingFrame(false);
      }
    },
    [characterId, displayExpression, framingSprite, uploadSprite, localizeUi],
  );

  const handleApplyWandCleanup = useCallback(
    async (cleanedDataUrl: string) => {
      if (!wandCleanupSprite) return;

      setSavingWandCleanup(true);
      try {
        await uploadSprite.mutateAsync({
          characterId,
          expression: wandCleanupSprite.expression,
          image: cleanedDataUrl,
        });
        toast.success(
          localizeUi("ui.characters.spritestab.cleanedValue1Sprite", {
            value1: displayExpression(wandCleanupSprite.expression),
          }),
        );
        setWandCleanupSprite(null);
      } finally {
        setSavingWandCleanup(false);
      }
    },
    [characterId, displayExpression, uploadSprite, wandCleanupSprite, localizeUi],
  );

  if (category === "clips") {
    return (
      <div className="space-y-6">
        <SectionHeader
          title={localizeUi("ui.characters.spritestab.characterSprites")}
          subtitle={localizeUi("ui.characters.spritestab.uploadVnStyleSpritesAndVideoCallClipsFor")}
          helpText={localizeUi("sprites.library.help")}
        />

        {categoryTabs}

        <CharacterCallClipsGallery characterId={characterId} characterName={characterName} />
      </div>
    );
  }

  const spriteGenProps: SpriteGeneratorProps = {
    entityId: characterId,
    entityName: characterName,
    referenceGallery: { kind: "character", id: characterId },
    initialSpriteType: category === "full-body" ? "full-body" : "expressions",
    existingExpressionSprites: portraitExpressionSprites,
    defaultAppearance: defaultAppearance,
    defaultAvatarUrl: defaultAvatarUrl,
    characterSheetUrl: characterSheetUrl,
    characterSheetIsReference,
    onSpritesGenerated: () => {
      queryClient.invalidateQueries({ queryKey: spriteKeys.list(characterId) });
    },
  };

  if (spriteGenOpen) {
    // The generator is a page of the Sprites tab: it takes the library's place until it is saved or left.
    return (
      <div className="space-y-5">
        <SectionHeader
          title={localizeUi("ui.characters.spritestab.characterSprites")}
          subtitle={localizeUi("sprites.library.intro")}
          helpText={localizeUi("sprites.library.help")}
        />
        <SpriteGeneratorSlot sessionKey={spriteGenKey} {...spriteGenProps} />
      </div>
    );
  }

  return (
    <div ref={spriteLibraryRef} className="space-y-5">
      <SectionHeader
        title={localizeUi("ui.characters.spritestab.characterSprites")}
        subtitle={localizeUi("sprites.library.intro")}
        helpText={localizeUi("sprites.library.help")}
      />
      <SpritesInChats characterId={characterId} characterName={characterName} hasSprites={allSprites.length > 0} />
      <SpriteLibraryShell
        library={library}
        busy={spriteBusy}
        toolbar={
          <>
            {categoryTabs}
            <div className="flex flex-wrap items-center gap-2 max-md:grid max-md:w-full max-md:grid-cols-2">
              <button
                type="button"
                className={spriteActionClass}
                disabled={exporting || !allSprites.length || spriteBusy}
                aria-haspopup="menu"
                aria-expanded={!!exportAnchor}
                onClick={(event) => {
                  const rect = event.currentTarget.getBoundingClientRect();
                  setExportAnchor({ x: rect.right - 192, y: rect.bottom + 4 });
                }}
              >
                <ImageDown size={14} />
                {localizeUi(exporting ? "ui.characters.spritestab.exporting" : "ui.characters.spritestab.export")}
              </button>
              <button
                type="button"
                className={cn(spriteActionClass, "mari-editor-action--primary mari-editor-action--accent")}
                disabled={spriteBusy}
                aria-expanded={addOpen}
                aria-controls={addPanelId}
                onClick={() => setAddOpen(!addOpen)}
              >
                {addOpen ? <X size={14} /> : <Plus size={14} />}
                {localizeUi(addOpen ? "sprites.library.close" : "sprites.library.addSprites")}
              </button>
            </div>
          </>
        }
        selectionActions={
          <>
            <button
              type="button"
              className={spriteActionClass}
              disabled={spriteBusy || backgroundCleanupUnavailable || selectedSprites.length === 0}
              title={backgroundCleanupUnavailable ? backgroundCleanupReason : undefined}
              aria-expanded={cleanupOpen}
              aria-controls={cleanupPanelId}
              onClick={() => setCleanupOpen(!cleanupOpen)}
            >
              <Eraser size={14} />
              {localizeUi("ui.characters.spritestab.cleanBackgrounds")}
            </button>
            <button
              type="button"
              className={cn(spriteActionClass, "mari-editor-action--danger")}
              disabled={spriteBusy || selectedSprites.length === 0}
              onClick={() => void handleDeleteSelectedSprites()}
            >
              <Trash2 size={14} />
              {localizeUi("sprites.library.deleteSelected")}
            </button>
          </>
        }
      >
        <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleUpload} />

        {exportAnchor && (
          <ContextMenu
            x={exportAnchor.x}
            y={exportAnchor.y}
            autoFocus
            onClose={() => setExportAnchor(null)}
            items={[
              {
                label: localizeUi(
                  category === "full-body"
                    ? "ui.characters.spritestab.fullBodyOnly"
                    : "ui.characters.spritestab.expressionsOnly",
                ),
                icon: <ImageDown size={14} />,
                disabled: !categorySprites.length,
                onSelect: () => void handleExportSprites(categorySprites, "visible"),
              },
              {
                label: localizeUi("ui.characters.spritestab.allSprites"),
                icon: <ImageDown size={14} />,
                onSelect: () => void handleExportSprites(allSprites, "all"),
              },
            ]}
          />
        )}

        {addOpen && (
          <section
            id={addPanelId}
            className="space-y-3 rounded-xl border border-[var(--border)] p-4"
            aria-label={localizeUi("sprites.library.addSprites")}
          >
            <div className="grid grid-cols-2 items-stretch gap-2 md:flex md:flex-wrap md:items-center">
              <SpriteImageImport
                disabled={spriteBusy}
                pending={!!folderProgress || uploading}
                onImport={handleImageFiles}
                labelFor={(file) =>
                  spriteLabelForFile(file.name, characterName ? [characterName] : [], category === "full-body")
                }
              />
              <button
                type="button"
                className={cn(spriteActionClass, "col-span-2")}
                disabled={spriteGenerationUnavailable || spriteBusy}
                title={spriteGenerationUnavailable ? spriteGenerationReason : undefined}
                onClick={() => openSpriteGenerator(spriteGenKey, spriteGenProps)}
              >
                <ImageGenerateIcon size={14} />
                {localizeUi("ui.characters.spritestab.generateSprite")}
              </button>
            </div>
            {spriteGenerationUnavailable && (
              <p className="text-xs text-[var(--muted-foreground)]">{spriteGenerationReason}</p>
            )}
            {category === "expressions" && suggestedExpressions.length > 0 && (
              <div>
                <p className="mb-2 text-xs text-[var(--muted-foreground)]">
                  {localizeUi("ui.characters.spritestab.quickAdd")}
                </p>
                <div className="flex flex-wrap gap-2">
                  {suggestedExpressions.slice(0, 12).map((expression) => (
                    <button
                      type="button"
                      key={expression}
                      className={spriteActionClass}
                      disabled={spriteBusy}
                      onClick={() => startUpload(expression)}
                    >
                      {expression}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {folderProgress && (
          <p role="status" className="flex items-center gap-2 text-xs text-[var(--muted-foreground)]">
            <Spinner size="sm" />
            {localizeUi("ui.noodle.noodleprofilesurface.uploading_de27240")} {folderProgress.done}/
            {folderProgress.total}
          </p>
        )}
        {cleanupOpen && selectedSprites.length > 0 && (
          <section
            id={cleanupPanelId}
            className="space-y-3 rounded-xl border border-[var(--border)] p-4"
            aria-label={localizeUi("ui.characters.spritestab.cleanBackgrounds")}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-semibold">{localizeUi("ui.characters.spritestab.cleanBackgrounds")}</h4>
              <span className="text-xs text-[var(--muted-foreground)]">
                {localizeUi("sprites.library.selected", { count: selectedSprites.length })}
              </span>
            </div>
            <label htmlFor={cleanupPanelId + "-strength"} className="block text-xs font-medium">
              {localizeUi("ui.characters.spritestab.cleanupStrength")}
            </label>
            <div className="flex items-center gap-3 text-xs text-[var(--muted-foreground)]">
              <span>{localizeUi("ui.characters.spritestab.soft")}</span>
              <input
                id={cleanupPanelId + "-strength"}
                type="range"
                min={0}
                max={100}
                step={1}
                value={savedCleanupStrength}
                disabled={cleaningSprites}
                onChange={(event) => setSavedCleanupStrength(Number(event.target.value))}
                className="min-w-0 flex-1 accent-[var(--primary)]"
              />
              <span>{localizeUi("ui.characters.spritestab.aggressive")}</span>
              <output htmlFor={cleanupPanelId + "-strength"} className="tabular-nums">
                {savedCleanupStrength}
              </output>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={cn(spriteActionClass, "mari-editor-action--primary")}
                disabled={spriteBusy}
                onClick={() => void handleCleanVisibleSprites()}
              >
                <Eraser size={14} />
                {localizeUi("sprites.library.cleanSelected", { count: selectedSprites.length })}
              </button>
              <button
                type="button"
                className={spriteActionClass}
                disabled={cleaningSprites}
                onClick={() => setCleanupOpen(false)}
              >
                {localizeUi("sprites.library.cancel")}
              </button>
            </div>
          </section>
        )}
        {cleaningSprites && (
          <p role="status" className="flex items-center gap-2 text-xs text-[var(--muted-foreground)]">
            <Spinner size="sm" />
            {localizeUi("ui.characters.spritestab.applyingAutomaticMatteCleanupToSavedSprites")}
          </p>
        )}
        {lastCleanupBackupId && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted-foreground)]">
            <span>{localizeUi("ui.characters.spritestab.lastCleanupHasARestorePoint")}</span>
            <button
              type="button"
              className={spriteActionClass}
              disabled={restoringCleanup || spriteBusy}
              onClick={() => void handleRestoreLastCleanup()}
            >
              <RotateCcw size={14} />
              {localizeUi("ui.characters.spritestab.undoCleanup")}
            </button>
          </div>
        )}

        {detailSprite && (
          // The sprite's details open in the Sprites tab itself, above the library, instead of a window over it
          // (QC Nov 28 p2 M1, standing rule 1).
          <section
            ref={detailPanelRef}
            aria-labelledby="sprite-detail-title"
            className="mari-editor-shell space-y-4 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 [overflow-wrap:anywhere]"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 id="sprite-detail-title" className="min-w-0 truncate text-sm font-semibold capitalize">
                {framingSprite
                  ? localizeUi("ui.characters.spritestab.frame")
                  : displayExpression(detailSprite.expression)}
              </h3>
              <button
                type="button"
                className={spriteActionClass}
                disabled={savingFrame || savingWandCleanup || uploading}
                aria-label={localizeUi("sprites.library.close")}
                onClick={() => {
                  setDetailsExpression(null);
                  setFramingSprite(null);
                  setWandCleanupSprite(null);
                }}
              >
                <X size={14} />
              </button>
            </div>
            {detailSprite &&
              (framingSprite ? (
                <SpriteFrameEditor
                  imageUrl={framingSprite.url}
                  label={displayExpression(framingSprite.expression)}
                  applying={savingFrame}
                  onApply={handleApplySpriteFrame}
                  onClose={() => {
                    if (!savingFrame) setFramingSprite(null);
                  }}
                />
              ) : (
                <div className="grid gap-5 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
                  <div className="flex min-h-0 items-center justify-center rounded-xl bg-[var(--secondary)]">
                    <img
                      src={detailSprite.url}
                      alt={displayExpression(detailSprite.expression)}
                      className="max-h-[55vh] w-full object-contain"
                    />
                  </div>
                  <div className="min-w-0 space-y-4">
                    {renameDraft !== null ? (
                      <form
                        className="space-y-2"
                        onSubmit={(event) => {
                          event.preventDefault();
                          void handleRenameSprite(detailSprite, renameDraft);
                        }}
                      >
                        <label
                          className="block text-xs font-medium"
                          htmlFor={`sprite-rename-${detailSprite.expression}`}
                        >
                          {localizeUi("ui.characters.spritestab.renameSprite")}
                        </label>
                        <input
                          id={`sprite-rename-${detailSprite.expression}`}
                          autoFocus
                          value={renameDraft}
                          onChange={(event) => setRenameDraft(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === "Escape") {
                              event.stopPropagation();
                              setRenameDraft(null);
                            }
                          }}
                          placeholder={localizeUi("ui.characters.spritestab.expressionNameEGHappySadAngry")}
                          className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 text-sm outline-none focus:border-[var(--primary)]/60"
                        />
                        {/* The name is saved as a sprite key (lower case, no punctuation): show it before saving. */}
                        {normalizeExpressionForCategory(renameDraft) &&
                          normalizeExpressionForCategory(renameDraft) !== renameDraft.trim() && (
                            <p className="text-xs text-[var(--muted-foreground)]">
                              {localizeUi("ui.characters.spritestab.savedAsValue1", {
                                value1: normalizeExpressionForCategory(renameDraft).replace(/^full_/u, ""),
                              })}
                            </p>
                          )}
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="submit"
                            className={spriteActionClass}
                            disabled={renameSprite.isPending || !normalizeExpressionForCategory(renameDraft)}
                          >
                            <Check size={14} />
                            {localizeUi("ui.characters.spritestab.rename")}
                          </button>
                          <button
                            type="button"
                            className={spriteActionClass}
                            disabled={renameSprite.isPending}
                            onClick={() => setRenameDraft(null)}
                          >
                            {localizeUi("sprites.library.cancel")}
                          </button>
                        </div>
                      </form>
                    ) : (
                      <p className="text-xs text-[var(--muted-foreground)]">
                        {localizeUi(
                          category === "full-body" ? "sprites.library.fullBody" : "sprites.library.expressions",
                        )}
                      </p>
                    )}
                    <SpriteFolderSelect library={library} sprite={detailSprite} busy={spriteBusy} />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className={spriteActionClass}
                        disabled={spriteBusy || library.mutation.isPending || renameDraft !== null}
                        onClick={() => setRenameDraft(displayExpression(detailSprite.expression))}
                      >
                        <Pencil size={14} />
                        {localizeUi("ui.characters.spritestab.rename")}
                      </button>
                      <button
                        type="button"
                        className={spriteActionClass}
                        disabled={spriteBusy || library.mutation.isPending}
                        onClick={() => startUpload(detailSprite.expression, true)}
                      >
                        <Upload size={14} />
                        {localizeUi("settings.notifications.customSound.actions.replace")}
                      </button>
                      <button
                        type="button"
                        className={spriteActionClass}
                        disabled={spriteBusy || library.mutation.isPending}
                        onClick={() => setFramingSprite(detailSprite)}
                      >
                        <Crop size={14} />
                        {localizeUi("ui.characters.spritestab.frame")}
                      </button>
                      <button
                        type="button"
                        className={spriteActionClass}
                        disabled={spriteBusy || library.mutation.isPending}
                        onClick={() => {
                          setWandCleanupSprite(detailSprite);
                          setDetailsExpression(null);
                        }}
                      >
                        <Eraser size={14} />
                        {localizeUi("ui.characters.spritestab.cleanBackgrounds")}
                      </button>
                      <button
                        type="button"
                        className={spriteActionClass}
                        disabled={spriteBusy || library.mutation.isPending}
                        onClick={() => void downloadSpriteFile(detailSprite)}
                      >
                        <ImageDown size={14} />
                        {localizeUi("ui.characters.charactergallerytab.download")}
                      </button>
                    </div>
                    <div className="border-t border-[var(--border)] pt-3">
                      <button
                        type="button"
                        className={cn(spriteActionClass, "mari-editor-action--danger")}
                        disabled={spriteBusy || library.mutation.isPending}
                        onClick={() => {
                          setDetailsExpression(null);
                          setDeleteSpriteRequest(detailSprite);
                        }}
                      >
                        <Trash2 size={14} />
                        {localizeUi("ui.characters.spritestab.deleteSprite")}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
          </section>
        )}

        {isLoading ? (
          <div className="grid grid-cols-2 gap-3 @md:grid-cols-3 @xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="shimmer aspect-[3/4] rounded-xl" />
            ))}
          </div>
        ) : visibleSprites.length || library.folders.length ? (
          <SpriteFolderGrid
            key={category}
            library={library}
            busy={spriteBusy}
            wardrobe={wardrobe}
            renderSprite={(sprite) => (
              <div
                key={sprite.expression}
                data-sprite-card
                className={cn(
                  "group relative overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] transition-colors hover:border-[var(--primary)]/30",
                  library.selected.includes(sprite.expression) &&
                    "border-[var(--primary)] ring-1 ring-[var(--primary)]/20",
                )}
              >
                <SpriteSelection library={library} sprite={sprite} disabled={spriteBusy} />
                <button
                  type="button"
                  className="block w-full text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--primary)]"
                  disabled={spriteBusy}
                  aria-label={localizeUi("sprites.library.previewSprite", {
                    name: displayExpression(sprite.expression),
                  })}
                  data-drag-surface
                  onClick={() => setDetailsExpression(sprite.expression)}
                >
                  <div className="aspect-[3/4] w-full bg-[var(--secondary)]">
                    <img
                      src={sprite.url}
                      alt={sprite.label ?? sprite.expression}
                      loading="lazy"
                      draggable={false}
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <span className="block break-words p-3 text-xs font-medium capitalize">
                    {displayExpression(sprite.expression)}
                  </span>
                </button>
              </div>
            )}
          />
        ) : (
          <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-[var(--border)] py-12 text-center">
            <Image size="1.75rem" className="text-[var(--muted-foreground)]/40" />
            <div>
              <p className="text-sm font-medium text-[var(--muted-foreground)]">
                {localizeUi(library.search ? "sprites.library.noMatches" : "sprites.library.emptyType")}
              </p>
              <p className="mt-0.5 text-xs text-[var(--muted-foreground)]/60">
                {localizeUi(library.search ? "sprites.library.tryAnotherSearch" : "sprites.library.emptyHint")}
              </p>
            </div>
          </div>
        )}

        {wandCleanupSprite && (
          <SpriteWandCleanupEditor
            imageUrl={wandCleanupSprite.url}
            label={displayExpression(wandCleanupSprite.expression)}
            applying={savingWandCleanup}
            onApply={handleApplyWandCleanup}
            onClose={() => {
              if (!savingWandCleanup) setWandCleanupSprite(null);
            }}
          />
        )}

        {deleteSpriteRequest && (
          <Modal
            open
            onClose={() => {
              if (!deletingSprites) setDeleteSpriteRequest(null);
            }}
            title={localizeUi("ui.characters.spritestab.deleteSprite")}
            width="max-w-sm"
            pullToClose={false}
            closeButtonClassName="max-sm:hidden"
            closeDisabled={!!deletingSprites}
            footer={
              <>
                <button
                  type="button"
                  onClick={() => void handleDeleteSingleSprite()}
                  disabled={!!deletingSprites}
                  className={SHEET_BUTTON_DESTRUCTIVE}
                >
                  {deletingSprites === "single" && <Spinner size="sm" />}
                  {localizeUi("ui.personas.personaspritestab.deleteSprite")}
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteSpriteRequest(null)}
                  disabled={!!deletingSprites}
                  className={SHEET_BUTTON_QUIET}
                >
                  {localizeUi("chat.delete.dialog.cancel")}
                </button>
              </>
            }
          >
            <div className="space-y-4">
              <p className="text-sm leading-relaxed text-[var(--foreground)]">
                {localizeUi("ui.characters.spritestab.deleteSpriteFor")}
                {displayExpression(deleteSpriteRequest.expression)}"?
              </p>
            </div>
          </Modal>
        )}
      </SpriteLibraryShell>
    </div>
  );
}

// ── Stats Tab ──

function createNewRpgPool(existing: readonly RPGStatPool[]): RPGStatPool {
  const used = new Set(existing.map((pool) => pool.name.trim().toLowerCase()).filter(Boolean));
  let index = existing.length + 1;
  let name = `Pool ${index}`;
  while (used.has(name.toLowerCase())) {
    name = `Pool ${++index}`;
  }
  return { name, value: 100, max: 100, color: "#a78bfa" };
}

function StatsTab({
  formData,
  updateExtension,
  onDraftChange,
  characterId,
  avatarUrl,
  overhaul = false,
  part,
}: {
  /** UI overhaul: the compact Game Mode sheet replaces the RPG stats cards. */
  overhaul?: boolean;
  /** UI overhaul: the Game Mode section (MRPG picks, token icon, ruleset sheets) or the Roleplay Stats
   *  section (attributes, pools, tracker fields), each its own section (owner 2026-11-07). Both when unset. */
  part?: "game" | "roleplay";
  formData: CharacterData;
  updateExtension: (key: string, value: unknown) => void;
  onDraftChange: () => void;
  characterId: string | null;
  avatarUrl: string | null;
}) {
  const { t: localizeUi } = useUiTranslation();
  const stats: RPGStatsConfig = (formData.extensions.rpgStats as RPGStatsConfig) ?? DEFAULT_RPG_STATS;
  const pools = normalizeRpgStatPools(stats);
  const trackerCustomFieldDefaults = Array.isArray(formData.extensions.trackerCustomFieldDefaults)
    ? (formData.extensions.trackerCustomFieldDefaults as CharacterTrackerCustomFieldDefault[])
    : [];
  const trackerCardAppearance = parseTrackerCardColorConfig(formData.extensions.trackerCardColors);

  const updateStatIcons = (statIcons: NonNullable<typeof trackerCardAppearance.statIcons>) => {
    updateExtension("trackerCardColors", serializeTrackerCardColorConfig({ ...trackerCardAppearance, statIcons }));
  };

  const update = (patch: Partial<RPGStatsConfig>) => {
    updateExtension("rpgStats", { ...stats, ...patch });
  };

  const updatePools = (nextPools: RPGStatPool[]) => {
    update({
      pools: nextPools,
      hp: syncRpgHpFromPools(nextPools, stats.hp),
    });
  };

  const updatePool = (index: number, patch: Partial<RPGStatPool>) => {
    const nextPools = pools.map((pool, poolIndex) => (poolIndex === index ? { ...pool, ...patch } : pool));
    if (typeof patch.name === "string" && patch.name !== pools[index]?.name) {
      updateStatIcons(
        remapStatIconAssignments(trackerCardAppearance.statIcons ?? [], pools, nextPools, (nextIndex) => nextIndex),
      );
    }
    updatePools(nextPools);
  };

  const removePool = (index: number) => {
    const nextPools = pools.filter((_, poolIndex) => poolIndex !== index);
    updateStatIcons(
      remapStatIconAssignments(trackerCardAppearance.statIcons ?? [], pools, nextPools, (nextIndex) =>
        nextIndex < index ? nextIndex : nextIndex + 1,
      ),
    );
    updatePools(nextPools);
  };

  const updateAttribute = (index: number, field: string, value: string | number) => {
    const next = [...stats.attributes];
    next[index] = { ...next[index], [field]: value };
    update({ attributes: next });
  };

  const addAttribute = () => {
    update({ attributes: [...stats.attributes, { name: "NEW", value: 10 }] });
  };

  const removeAttribute = (index: number) => {
    update({ attributes: stats.attributes.filter((_, i) => i !== index) });
  };

  const updateTrackerCustomFieldDefault = (index: number, patch: Partial<CharacterTrackerCustomFieldDefault>) => {
    updateExtension(
      "trackerCustomFieldDefaults",
      trackerCustomFieldDefaults.map((field, fieldIndex) => (fieldIndex === index ? { ...field, ...patch } : field)),
    );
  };

  const showGame = part !== "roleplay";
  const showRoleplay = part !== "game";

  return (
    <div className="space-y-6">
      {overhaul ? (
        <>
          {showGame ? (
            <>
              <SectionHeader title={localizeUi("game.style.label")} />
              <ClassicCardSection
                value={formData.extensions.classic}
                onChange={(classic) => updateExtension("classic", classic)}
                description={[formData.description, formData.personality].filter(Boolean).join(" ")}
              />
            </>
          ) : null}
          {showRoleplay ? (
            <>
              <SectionHeader
                title={localizeUi("ui.characters.statstab.roleplayStats")}
                subtitle={localizeUi("ui.characters.statstab.roleplayStatsNote")}
              />
              <GameModeSheet
                attributesNote={localizeUi("ui.characters.statstab.attributesNote")}
                poolsNote={localizeUi("ui.characters.statstab.poolsNote")}
                rpgEnabled={stats.enabled}
                onRpgEnabled={(enabled) => update({ enabled })}
                attributes={stats.attributes}
                onAttributeChange={(index, patch) => {
                  const [key, value] = Object.entries(patch)[0] ?? [];
                  if (key) updateAttribute(index, key, value as string | number);
                }}
                onAddAttribute={addAttribute}
                onRemoveAttribute={removeAttribute}
                pools={pools}
                onPoolChange={updatePool}
                onAddPool={() => updatePools([...pools, createNewRpgPool(pools)])}
                onRemovePool={removePool}
                renderPoolIcon={(i) => {
                  const pool = pools[i];
                  if (!pool) return null;
                  return (
                    <StatIconPicker
                      value={resolveStatIconAssignment(
                        trackerCardAppearance.statIcons ?? [],
                        pool.name,
                        getStatNameOccurrence(pools, i),
                      )}
                      statName={pool.name}
                      onSelect={(icon) =>
                        updateStatIcons(
                          setStatIconAssignment(
                            trackerCardAppearance.statIcons ?? [],
                            pool.name,
                            getStatNameOccurrence(pools, i),
                            icon ?? undefined,
                          ),
                        )
                      }
                    />
                  );
                }}
              />
            </>
          ) : null}
        </>
      ) : (
        <>
          {/* MRPG: the card's starting tree and strong and weak stats for MRPG games. */}
          <ClassicCardSection
            value={formData.extensions.classic}
            onChange={(classic) => updateExtension("classic", classic)}
            description={[formData.description, formData.personality].filter(Boolean).join(" ")}
          />
          <SectionHeader
            title={localizeUi("ui.characters.statstab.rpgStats")}
            subtitle={localizeUi("ui.characters.statstab.toggleStatTrackingForThisCharacterWhenEnabledThe")}
            helpText={CHARACTER_STATS_HELP}
          />

          <SettingsSwitch
            label={<span className="font-medium">{localizeUi("ui.characters.statstab.enableRpgStats")}</span>}
            description={localizeUi("ui.characters.statstab.statsWillBeInjectedIntoThePromptAndTracked")}
            checked={stats.enabled}
            onChange={(checked) => update({ enabled: checked })}
            labelPosition="start"
            className="justify-between rounded-xl border border-[var(--border)] bg-[var(--card)] p-4"
            labelClassName="text-sm"
          />

          {stats.enabled && (
            <CardRpgFields
              attributes={stats.attributes}
              pools={pools}
              hp={stats.hp}
              onChange={update}
              poolNameMode="draft"
              onDraftChange={onDraftChange}
              labels={{
                pools: localizeUi("ui.characters.statstab.pools"),
                attributes: localizeUi("ui.characters.statstab.attributes"),
                add: localizeUi("ui.characters.metadatatab.add"),
                name: localizeUi("ui.characters.metadatatab.name"),
                poolFallback: localizeUi("ui.characters.statstab.pool"),
                removePoolFallback: localizeUi("ui.characters.statstab.pool_51a4b13"),
                poolAria: {
                  color: (value1) => localizeUi("ui.characters.statstab.value1Color", { value1 }),
                  value: (value1) => localizeUi("ui.characters.statstab.value1Value", { value1 }),
                  max: (value1) => localizeUi("ui.characters.statstab.value1Max", { value1 }),
                  remove: (value1) => localizeUi("ui.characters.statstab.removeValue1", { value1 }),
                },
              }}
              poolIcons={{
                render: (pool, index) => (
                  <StatIconPicker
                    value={resolveStatIconAssignment(
                      trackerCardAppearance.statIcons ?? [],
                      pool.name,
                      getStatNameOccurrence(pools, index),
                    )}
                    statName={pool.name}
                    onSelect={(icon) =>
                      updateStatIcons(
                        setStatIconAssignment(
                          trackerCardAppearance.statIcons ?? [],
                          pool.name,
                          getStatNameOccurrence(pools, index),
                          icon ?? undefined,
                        ),
                      )
                    }
                  />
                ),
                onRemap: (previousPools, nextPools, mapIndex) =>
                  updateStatIcons(
                    remapStatIconAssignments(trackerCardAppearance.statIcons ?? [], previousPools, nextPools, mapIndex),
                  ),
              }}
            />
          )}
        </>
      )}

      {showRoleplay ? (
        <div className="space-y-3 border-t border-[var(--border)] pt-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold">{localizeUi("ui.characters.statstab.trackerCustomFields")}</h3>
              <p className="mt-0.5 text-[0.6875rem] leading-relaxed text-[var(--muted-foreground)]">
                {localizeUi("ui.characters.statstab.trackerCustomFieldsDescription")}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                updateExtension("trackerCustomFieldDefaults", [...trackerCustomFieldDefaults, { name: "", value: "" }])
              }
              className="mari-chrome-accent-surface mari-accent-animated flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-[0.6875rem] font-medium transition-colors"
            >
              <Plus size="0.75rem" />
              {localizeUi("ui.characters.metadatatab.add")}
            </button>
          </div>

          {trackerCustomFieldDefaults.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--border)] px-3 py-4 text-center text-xs text-[var(--muted-foreground)]">
              {localizeUi("ui.characters.statstab.noTrackerCustomFields")}
            </p>
          ) : (
            <div className="space-y-2">
              {trackerCustomFieldDefaults.map((field, index) => (
                <div
                  key={index}
                  className="grid gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_auto] sm:items-center"
                >
                  <input
                    value={field.name}
                    onChange={(event) => updateTrackerCustomFieldDefault(index, { name: event.target.value })}
                    className="min-w-0 rounded-lg border border-[var(--border)] bg-[var(--input)] px-2 py-1 text-xs font-medium"
                    placeholder={localizeUi("ui.characters.statstab.trackerFieldName")}
                    aria-label={localizeUi("ui.characters.statstab.trackerFieldName")}
                  />
                  <input
                    value={field.value}
                    onChange={(event) => updateTrackerCustomFieldDefault(index, { value: event.target.value })}
                    className="min-w-0 rounded-lg border border-[var(--border)] bg-[var(--input)] px-2 py-1 text-xs"
                    placeholder={localizeUi("ui.characters.statstab.initialValue")}
                    aria-label={localizeUi("ui.characters.statstab.initialValue")}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      updateExtension(
                        "trackerCustomFieldDefaults",
                        trackerCustomFieldDefaults.filter((_, fieldIndex) => fieldIndex !== index),
                      )
                    }
                    className="rounded-lg p-1 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--primary)]/15 hover:text-[var(--primary)]"
                    title={localizeUi("ui.characters.statstab.removeTrackerField")}
                    aria-label={localizeUi("ui.characters.statstab.removeTrackerField")}
                  >
                    <X size="0.75rem" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {showGame ? (
        <>
          <CharacterCombatIconSection
            characterId={characterId}
            name={formData.name}
            avatarUrl={avatarUrl}
            value={formData.extensions.combatIcon}
            onChange={(choice) => updateExtension("combatIcon", choice ?? null)}
          />

          <RulesetSheetsSection
            sheets={formData.extensions.rulesetSheets as Record<string, unknown> | undefined}
            onChange={(sheets) => updateExtension("rulesetSheets", sheets)}
          />
        </>
      ) : null}
    </div>
  );
}

// ── Colors Tab ──

function ColorsTab({
  formData,
  updateExtension,
  avatarUrl,
}: {
  formData: CharacterData;
  updateExtension: (key: string, value: unknown) => void;
  avatarUrl: string | null;
}) {
  const { t: localizeUi } = useUiTranslation();
  const nameColor = (formData.extensions.nameColor as string) ?? "";

  return (
    <CardColors
      variant="character"
      header={
        <SectionHeader
          title={localizeUi("ui.characters.colorstab.characterColors")}
          subtitle={localizeUi("ui.characters.colorstab.customizeHowThisCharacterAppearsInChatsColorsAre")}
          helpText={CHARACTER_COLORS_HELP}
        />
      }
      name={formData.name}
      avatarUrl={avatarUrl}
      avatarStyle={getAvatarCropStyle(normalizeAvatarCrop(formData.extensions.avatarCrop))}
      nameColor={nameColor}
      dialogueColor={(formData.extensions.dialogueColor as string) ?? ""}
      boxColor={(formData.extensions.boxColor as string) ?? ""}
      onColorChange={(key, value) => updateExtension(key, value)}
    />
  );
}

function VoiceTab({
  characterId,
  characterName,
  formData,
  updateExtension,
}: {
  characterId: string;
  characterName: string;
  formData: CharacterData;
  updateExtension: (key: string, value: unknown) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const phoneticName = typeof formData.extensions?.phoneticName === "string" ? formData.extensions.phoneticName : "";

  return (
    <div className="space-y-5">
      <SectionHeader
        title={localizeUi("editor.tabs.voice")}
        subtitle={localizeUi("ui.characters.voice.subtitle")}
        helpText={localizeUi("ui.characters.voice.help")}
      />
      <div className="space-y-1.5">
        <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--muted-foreground)]">
          {localizeUi("ui.characters.voice.label")}
        </span>
        <CharacterVoicePicker
          characterId={characterId}
          characterName={characterName}
          spokenName={phoneticName.trim() || formData.name}
        />
      </div>
      <label className="block space-y-1.5">
        <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--muted-foreground)]">
          {localizeUi("ui.characters.metadatatab.phoneticName")}{" "}
          <HelpTooltip
            text={localizeUi("ui.characters.metadatatab.optionalPronunciationOverrideUsedOnlyWhenThisCharacterS")}
          />
        </span>
        <input
          value={phoneticName}
          onChange={(e) => updateExtension("phoneticName", e.target.value)}
          className="w-full rounded-xl border border-[var(--border)] bg-[var(--secondary)] px-3 py-2 text-sm outline-none focus:border-[var(--primary)]/40 focus:ring-1 focus:ring-[var(--primary)]/20"
          placeholder={formData.name}
        />
      </label>
    </div>
  );
}

function LorebookTab({
  characterId,
  formData,
  embedding,
  isEmbeddingInFlight,
  onEmbedded,
  onEmbeddingChange,
  onUnembed,
}: {
  characterId: string | null;
  formData: CharacterData;
  embedding?: boolean;
  isEmbeddingInFlight?: () => boolean;
  onEmbedded?: (lorebookId: string, characterBook: unknown) => void;
  onEmbeddingChange?: (embedding: boolean) => void;
  onUnembed?: () => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const localize = useLocalizedUiText();
  const book = formData.character_book;
  const entries = book?.entries ?? [];
  const qc = useQueryClient();
  const openLorebookDetail = useUIStore((s) => s.openLorebookDetail);
  const [importing, setImporting] = useState(false);
  const [removing, setRemoving] = useState(false);
  const importMetadata =
    formData.extensions.importMetadata && typeof formData.extensions.importMetadata === "object"
      ? (formData.extensions.importMetadata as Record<string, unknown>)
      : {};
  const embeddedLorebookMetadata =
    importMetadata.embeddedLorebook && typeof importMetadata.embeddedLorebook === "object"
      ? (importMetadata.embeddedLorebook as Record<string, unknown>)
      : {};
  const rawLinkedLorebookId =
    typeof embeddedLorebookMetadata.lorebookId === "string" ? embeddedLorebookMetadata.lorebookId : null;
  // Verify the pointed-to lorebook actually exists. Cards exported from
  // another Marinara instance can carry a stale `lorebookId` in their
  // extensions, and an auto-import that errored silently can leave the
  // pointer set without a real DB row. If we trust the raw pointer the
  // "Edit embedded lorebook" button opens an editor that can never resolve
  // (its loading state is `isLoading || !lorebook`, and a 404'd query
  // satisfies the second clause forever), so verify before showing it.
  const linkedLorebookQuery = useLorebook(rawLinkedLorebookId);
  const updateLorebook = useUpdateLorebook();
  const linkedLorebookId =
    rawLinkedLorebookId && (linkedLorebookQuery.isLoading || linkedLorebookQuery.data) ? rawLinkedLorebookId : null;
  const hasEmbeddedLorebook = entries.length > 0 || embeddedLorebookMetadata.hasEmbeddedLorebook === true;
  // The embedded book has its own row in the list above (linked to this character): its less common actions are in
  // that row's ⋯ menu. Unlinked, they stay here so they can still be reached.
  const linkedBook = linkedLorebookQuery.data as { characterIds?: string[]; characterId?: string | null } | undefined;
  const embeddedRowShown =
    !!linkedLorebookId &&
    !!characterId &&
    (linkedBook?.characterIds?.includes(characterId) === true || linkedBook?.characterId === characterId);

  const isRemoveBlockedByEmbedding = () => {
    if (embedding || isEmbeddingInFlight?.()) {
      toast.error(localizeUi("ui.characters.charactereditor.waitForTheEmbeddedLorebookUpdateToFinishBefore"));
      return true;
    }
    return false;
  };

  const handleImportEmbeddedLorebook = async () => {
    if (!characterId) return;
    if (removing) {
      toast.error(localizeUi("ui.characters.lorebooktab.waitForTheEmbeddedLorebookRemovalToFinishBefore"));
      return;
    }
    setImporting(true);
    try {
      const result = await api.post<{
        success: boolean;
        lorebookId: string;
        entriesImported: number;
        reimported?: boolean;
      }>(`/characters/${characterId}/embedded-lorebook/import`);
      qc.invalidateQueries({ queryKey: lorebookKeys.all });
      if (result.lorebookId) {
        qc.invalidateQueries({ queryKey: characterKeys.detail(characterId) });
      }
      toast.success(
        result.reimported
          ? localizeUi("ui.characters.lorebooktab.reimportedEmbeddedLorebookEntries", {
              count: result.entriesImported,
            })
          : localizeUi("ui.characters.lorebooktab.importedEmbeddedLorebookEntries", {
              count: result.entriesImported,
            }),
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : localizeUi("ui.characters.lorebooktab.failedToImportEmbeddedLorebook"),
      );
    } finally {
      setImporting(false);
    }
  };

  const handleRemoveFromCard = async () => {
    if (!characterId || removing) return;
    if (importing) {
      toast.error(localizeUi("ui.characters.lorebooktab.waitForTheEmbeddedLorebookImportToFinishBefore"));
      return;
    }
    if (isRemoveBlockedByEmbedding()) return;
    if (
      !(await showConfirmDialog({
        title: localizeUi("ui.characters.lorebooktab.removeEmbeddedLorebook"),
        message: localizeUi("ui.characters.lorebooktab.removeTheEmbeddedLorebookFromThisCharacterSCard"),
        confirmLabel: localizeUi("ui.characters.lorebooktab.removeFromCard"),
        tone: "destructive",
      }))
    )
      return;
    if (isRemoveBlockedByEmbedding()) return;
    setRemoving(true);
    try {
      await api.delete(`/characters/${characterId}/embedded-lorebook`);
      // Reconcile the editor (patches formData when dirty) then refresh caches so
      // the tab, entries list, and Embedded badge update from server state.
      onUnembed?.();
      qc.invalidateQueries({ queryKey: characterKeys.detail(characterId) });
      qc.invalidateQueries({ queryKey: lorebookKeys.all });
      toast.success(localizeUi("ui.characters.lorebooktab.removedTheEmbeddedLorebookFromTheCard"));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : localizeUi("ui.characters.lorebooktab.failedToRemoveEmbeddedLorebook"),
      );
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className="space-y-4">
      <SectionHeader
        title={localizeUi("ui.characters.lorebooktab.characterLorebook")}
        subtitle={localizeUi("ui.characters.lorebooktab.worldBuildingEntriesEmbeddedInThisCharacterTriggeredBy")}
        // Which way each copy goes (QC panel 3, p3-15) is a one-time note: it sits in the ? tip, not under the buttons
        // on every visit (QC panel 6, p3-12).
        helpText={
          embeddedRowShown
            ? `${localize(CHARACTER_LOREBOOK_HELP)} ${localizeUi("ui.characters.lorebooktab.embeddedCopyHelp")}`
            : CHARACTER_LOREBOOK_HELP
        }
      />

      <LorebookAssignmentSection
        ownerType="character"
        ownerId={characterId}
        ownerName={formData.name}
        embeddedLorebookId={linkedLorebookId}
        slotOccupied={hasEmbeddedLorebook}
        onEmbedded={(result) => onEmbedded?.(result.lorebookId, result.characterBook)}
        onEmbeddingChange={onEmbeddingChange}
        embeddedActions={
          embeddedRowShown
            ? {
                onOverwriteLibrary: () => void handleImportEmbeddedLorebook(),
                onRemoveFromCard: () => void handleRemoveFromCard(),
                busy: !characterId || importing || removing || embedding,
              }
            : undefined
        }
      />

      {hasEmbeddedLorebook && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--secondary)] px-3 py-2.5">
          {/* A linked book's Overwrite library copy and Remove from card are in its row's ⋯ menu (panel 4 #49). */}
          {embeddedRowShown ? null : (
            <button
              type="button"
              onClick={handleImportEmbeddedLorebook}
              disabled={!characterId || importing || removing}
              className="mari-editor-action mari-editor-action--accent mari-row-control"
            >
              {importing ? <Spinner size="sm" /> : <Library size="0.75rem" />}
              {linkedLorebookId
                ? localizeUi("ui.characters.lorebooktab.reimportEmbeddedLorebook")
                : localizeUi("ui.characters.lorebooktab.importEmbeddedLorebook")}
            </button>
          )}
          {linkedLorebookId && (
            <button
              type="button"
              onClick={() => openLorebookDetail(linkedLorebookId)}
              className="mari-editor-action mari-editor-action--accent mari-row-control"
            >
              <Library size="0.75rem" />
              {localizeUi("ui.characters.lorebooktab.editEmbeddedLorebook")}
            </button>
          )}
          {linkedLorebookId && linkedLorebookQuery.data && (
            <SettingsSwitch
              label={localizeUi("ui.characters.lorebooktab.showInLorebookLibrary")}
              description={localizeUi("ui.characters.lorebooktab.hiddenLorebooksRemainEmbeddedAndEditable")}
              checked={!linkedLorebookQuery.data.hiddenFromLibrary}
              disabled={updateLorebook.isPending}
              onChange={(visible) => {
                updateLorebook.mutate(
                  { id: linkedLorebookId, hiddenFromLibrary: !visible },
                  {
                    onError: (error) =>
                      toast.error(
                        error instanceof Error
                          ? error.message
                          : localizeUi("ui.characters.lorebooktab.failedToUpdateLorebookVisibility"),
                      ),
                  },
                );
              }}
              labelPosition="start"
              className="w-full justify-between rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 sm:w-auto sm:min-w-72"
              labelClassName="text-xs"
            />
          )}
          {embeddedRowShown ? null : (
            <button
              type="button"
              onClick={handleRemoveFromCard}
              disabled={!characterId || removing || importing || embedding}
              className="mari-editor-action mari-row-control"
              title={
                embedding
                  ? localizeUi("ui.characters.lorebooktab.waitForTheEmbeddedLorebookUpdateToFinish")
                  : localizeUi("ui.characters.lorebooktab.removeTheEmbeddedLorebookDataCharacterBookFromThe")
              }
            >
              {removing || embedding ? <Spinner size="sm" /> : <Trash2 size="0.75rem" />}
              {localizeUi("ui.characters.lorebooktab.removeFromCard")}
            </button>
          )}
          {/* Linked, how edits sync is the ? tip's note; the line keeps the entry count (QC panel 6, p3-12). */}
          <span className="text-[0.6875rem] text-[var(--muted-foreground)]">
            {[
              entries.length > 0
                ? localizeUi("chat.settings.inlineLorebook.entryCount", { count: entries.length })
                : null,
              linkedLorebookId
                ? null
                : localizeUi("ui.characters.lorebooktab.importBakesThisEmbeddedLorebookIntoMarinaraAsAn"),
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </div>
      )}
    </div>
  );
}
