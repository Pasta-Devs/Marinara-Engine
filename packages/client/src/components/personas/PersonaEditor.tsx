import { scrollBehavior } from "../../lib/reduced-motion";
import { VersionDiffText } from "../cards/VersionDiffText";
import { focusAvatarCrop } from "../../lib/avatar-default-crop";
import { cardGalleryTileSrc } from "../../lib/card-gallery-tile-src";
import { Images as VersionImagesIcon } from "lucide-react";
import { ImageGenerateIcon } from "../ui/image-generate-icon";
import { CardProseSectionHeader, type CardProseSectionHeaderProps } from "../cards/CardProse";
import { CardImagesTab } from "../cards/CardImagesTab";
import { ClassicCardSection } from "../overhaul/ClassicCardSection";
import { parsePersonaBarsJson } from "../../lib/persona-bars-json";
import { lowestPersonaBarMax, PersonaBarOptions } from "../cards/PersonaBarOptions";
import { useCharacterSheetReference } from "../ui/character-sheet-reference";
import { TrackerCustomFieldsCard } from "../cards/TrackerCustomFieldsCard";
import { layoutStateJson, stateValuesEqual } from "../../lib/state-editor/state-editor-json";
import { StateEditModeSwitch, type StateEditMode } from "../ui/state-editor/StateEditModeSwitch";
import { StateJsonError, StateJsonField } from "../ui/state-editor/StateJsonField";
import { useCardEditorDraft } from "../../hooks/use-card-editor-draft";
import { useCardEditorSave } from "../../hooks/use-card-editor-save";
import { CardEditor } from "../cards/CardEditor";
import { CardFieldsTab, type CardFieldsTabField } from "../cards/CardFieldsTab";
import { useWardrobeSpriteJumps, type CardWardrobeJumps } from "../cards/use-wardrobe-sprite-jumps";
import { CardRpgFields, DEFAULT_RPG_STATS } from "../cards/CardRpgFields";
import { CardColors } from "../cards/CardColors";
import { useCardGallerySelection } from "../cards/use-card-gallery-selection";
import { CardIdentityFields } from "../cards/CardIdentityFields";
import { NameAliasesSection } from "../ui/NameAliasesSection";
import {
  useSpriteLibrary,
  SpriteLibraryShell,
  SpriteSelection,
  SpriteFolderGrid,
  type SpriteLibraryWardrobe,
  SpriteFolderSelect,
} from "../characters/SpriteLibrary";
// ──────────────────────────────────────────────
// Persona Editor — Full-page detail view
// Replaces the chat area when editing a persona.
// Sections: Metadata, Card, Convo, Lorebook, Sprites, Gallery, Colors, Stats
// ──────────────────────────────────────────────
import {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useCallback,
  useEffectEvent,
  useMemo,
  type ChangeEvent,
} from "react";
import { toast } from "sonner";
import {
  useCreateCharacter,
  usePersonas,
  useUpdatePersona,
  useUploadAvatar,
  useUploadPersonaAvatar,
  useRemovePersonaAvatar,
  useDeletePersona,
  useDuplicatePersona,
  usePersonaGalleryImages,
  useCharacterSheetImageUrl,
  useUploadPersonaGalleryImage,
  useSetPersonaGalleryImageAsAvatar,
  useTagPersonaGalleryImage,
  characterKeys,
  type CharacterCallVideoGenerationInput,
  type CharacterGalleryClip,
  type PersonaGalleryImage,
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
  useUploadCardGalleryClip,
  useUploadCardGalleryVideo,
} from "../../hooks/use-characters";
import { useConnections } from "../../hooks/use-connections";
import { useUIStore } from "../../stores/ui.store";
import {
  User,
  IdCard,
  Camera,
  Trash2,
  AlertTriangle,
  Palette,
  Activity,
  Dices,
  Plus,
  X,
  Braces,
  Tag,
  Image,
  Upload,
  Download,
  FolderOpen,
  Film,
  Columns2,
  History,
  Copy,
  UserPlus,
  ArrowRightLeft,
  Wand2,
  ImageDown,
  Eraser,
  RotateCcw,
  Crop,
  Library,
  MessageCircle,
  Pencil,
  Check,
  MessageCircleQuestion,
} from "lucide-react";
import type { AvatarCrop } from "@marinara-engine/shared";
import {
  normalizePersonaStatBarParts,
  PERSONA_STAT_RANGE_LABEL_MAX,
  PERSONA_STAT_RANGES_MAX,
  TRACKING_NOTE_MAX,
  type PersonaStatBarPart,
} from "@marinara-engine/shared";
import {
  bumpCardVersion,
  cardFromPersona,
  defaultPersonaBars,
  independentCardFields,
  normalizeAvatarCrop,
} from "@marinara-engine/shared";
import { cn, generateClientId, getAvatarCropStyle } from "../../lib/utils";
import { tabPlaceKey, useTabPlace } from "../../lib/tab-place";
import { showConfirmDialog, showPromptDialog } from "../../lib/app-dialogs";
import { confirmSoftDelete } from "../../lib/soft-delete-confirm";
import { formatCardVersionTimestamp, getCardVersionTitle } from "../../lib/card-version-history";
import { dataImageUrlToFile } from "../../lib/data-image-file";
import { HelpTooltip } from "../ui/HelpTooltip";
import type { ContextMenuItem } from "../ui/ContextMenu";
import { RulesetSheetsSection } from "../rulesets/RulesetSheetsSection";
import { PersonaCombatIconSection } from "../characters/GameModeIconSection";
import { StatIconPicker } from "../ui/StatIconPicker";
import { MacroTextarea } from "../ui/MacroTextarea";
import { ImageUploadDropzone } from "../ui/ImageUploadDropzone";
import { CustomEmojiTagButton } from "../ui/CustomEmojiTagButton";
import { GalleryCleanUpButton } from "../ui/GalleryCleanUpButton";
import { GalleryDescribeButton } from "../ui/GalleryDescribeButton";
import { useSaveGalleryDescription } from "../../hooks/use-gallery-descriptions";
import { CallClipGenerationModal } from "../ui/CallClipGenerationModal";
import { formatFirstApiValidationIssue } from "../../lib/api-client";
import { downloadSpriteFile } from "../../lib/sprite-download";
import { downloadUrlToDevice, shouldUseIosImageShare } from "../../lib/file-download";
import { EntityImageLightbox } from "../ui/EntityImageLightbox";
import { EntityAvatarLightbox } from "../ui/EntityAvatarLightbox";
import { canEditAvatar, usePrepareAvatarEdit, type EntityEditableImage } from "../../hooks/use-entity-image-edit";
import type { GalleryImageUploadMetadata } from "../../hooks/use-characters";
import { parseTrackerCardColorConfig, serializeTrackerCardColorConfig } from "../../lib/tracker-card-colors";
import {
  getStatNameOccurrence,
  remapStatIconAssignments,
  resolveStatIconAssignment,
  setStatIconAssignment,
} from "../../lib/stat-icon-assignments";
import {
  useCharacterSprites,
  useImportSpriteFolder,
  useUploadSprite,
  useDeleteSprite,
  useExportSprites,
  useCleanupSavedSprites,
  useRestoreSpriteCleanupBackup,
  useSpriteCapabilities,
  spriteKeys,
  type SpriteInfo,
} from "../../hooks/use-characters";
import { useQueryClient } from "@tanstack/react-query";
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
import { galleryCreateSeeds, saveGalleryCreation } from "../../lib/gallery-create-save";
import { AvatarCropWidget } from "../ui/AvatarCropWidget";
import { AvatarReplaceActions } from "../ui/AvatarReplaceActions";
import { EditorAvatarTileActions } from "../ui/EditorAvatarTileActions";
import { SpriteFrameEditor } from "../ui/SpriteFrameEditor";
import { SpriteWandCleanupEditor } from "../ui/SpriteWandCleanupEditor";
import { CardExportDialog } from "../characters/CardExportDialog";
import { Modal } from "../ui/Modal";
import {
  SHEET_BUTTON_DESTRUCTIVE,
  SHEET_BUTTON_PRIMARY,
  SHEET_BUTTON_QUIET,
  SHEET_BUTTON_SECONDARY,
} from "../ui/neutral-surface-styles";
import { requestProfessorMariOpen } from "../../lib/professor-mari-open";
import { formFieldValue } from "../../lib/mari-editor-fields";
import { useMariCompanionEditor, useMariEditorFields } from "../../hooks/use-mari-editor-fields";
import { MariFieldReview, MariFieldReviewProvider, useMariFieldReview } from "../characters/MariFieldReview";
import { useEditorSections } from "../../hooks/use-editor-sections";
import { useEditorLeaveSave, useEditorSaveVersionShortcut } from "../../hooks/use-editor-leave-save";
import { useMoveCard } from "../../hooks/use-move-card";
import { LazyEditorSection } from "../ui/LazyEditorSection";
import { leaveWithoutSaving } from "../../lib/editor-leave";
import { isOverhaulLook, useOverhaulLook } from "../../stores/overhaul.store";
import { AddFieldChips, EditorRail } from "../overhaul/EditorRail";
import { CardInspector } from "../overhaul/ultrawide/CardInspector";
import { CardTokenTotal } from "../overhaul/CardTokenTotal";
import { OvEditorHead, saveVersionLabels } from "../overhaul/EditorChrome";
import { MariContextChip } from "../chat/MariContextChip";
import { CopyIdLine } from "../overhaul/CopyIdLine";
import { GameModeSheet } from "../overhaul/GameModeSheet";
import { openLibrarySection } from "../overhaul/library-navigation";
import { EditorSectionJumps } from "../ui/EditorSectionJumps";
import { SettingsSwitch } from "../panels/settings/SettingControls";
import {
  normalizeSpriteExpressionLabel,
  normalizeRpgStatPools,
  syncRpgHpFromPools,
  normalizeCardFieldAlternatives,
  normalizeWardrobeItems,
  type WardrobeItem,
  type CardFieldAlternative,
  type CharacterData,
  type ConvoBehaviorConfig,
  type Persona,
  type PersonaCardSnapshot,
  type PersonaCardVersion,
  type PersonaStatBar,
  type PersonaStatsConfig,
  type PersonaUpdateInput,
  type RPGStatsConfig,
  type RPGStatPool,
  type TrackerCardColorConfig,
} from "@marinara-engine/shared";
import { useQuoteFormatter } from "../../hooks/use-quote-formatter";
import { LorebookAssignmentSection } from "../lorebooks/LorebookAssignmentSection";
import { ConvoProfileFields } from "../characters/ConvoProfileFields";
import { useTranslation, useTranslation as useUiTranslation } from "react-i18next";
import {
  mergeAuthoritativePersonaEditorDraft,
  personaEditorFieldsDifferingFromBaseline,
  pickPersonaEditorFields,
  reconcileVersionedPersonaEditorSave,
} from "./persona-editor-transitions";
import { Spinner } from "../ui/Spinner";
import { ColorField } from "../ui/ColorPicker";
import { quotedName, toastMovedToRecentlyDeleted } from "../../lib/library-trash";

// ── Tabs ──
const TABS = [
  { id: "metadata", label: "Metadata", icon: User },
  { id: "card", label: "Card", icon: IdCard },
  { id: "convo", label: "Convo", icon: MessageCircle },
  { id: "lorebook", label: "Lorebook", icon: Library },
  { id: "images", label: "Images", icon: Image },
  { id: "colors", label: "Colors", icon: Palette },
  { id: "rpstats", label: "Roleplay stats", icon: Dices },
  { id: "stats", label: "Stats", icon: Activity },
] as const;

/** The classic look keeps roleplay stats inside its Stats tab; only the new layout splits them out. */
const CLASSIC_TABS = TABS.filter((tab) => tab.id !== "rpstats");

type TabId = (typeof TABS)[number]["id"];

const PERSONA_CARD_SECTIONS = [
  { id: "persona-card-summary", field: "summary" },
  { id: "persona-card-description", field: "description" },
  { id: "persona-card-personality", field: "personality" },
  { id: "persona-card-backstory", field: "backstory" },
  { id: "persona-card-appearance", field: "appearance" },
  { id: "persona-card-wardrobe", labelKey: "ui.cards.wardrobe.title" },
  { id: "persona-card-scenario", field: "scenario" },
  { id: "persona-card-public-face", field: "publicFace" },
  { id: "persona-card-dialogue", field: "mes_example" },
] as const;

const PERSONA_METADATA_HELP =
  "Use metadata for identity, sharing, and library organization. Name is injected as your persona name, creator/version help track authorship and revisions, tags make the persona searchable, and creator notes stay private.";

const PERSONA_DESCRIPTION_HELP =
  "Your persona's general identity and role. This is sent in prompts so the AI knows who you are in the scene.";

const PERSONA_PERSONALITY_HELP = "Your temperament, behavior, speech habits, preferences, and emotional patterns.";

const PERSONA_BACKSTORY_HELP =
  "History, origin, important relationships, and formative events that explain your persona.";

const PERSONA_APPEARANCE_HELP =
  "Physical description, clothing, posture, distinguishing marks, and visual details the model should remember.";

const PERSONA_SCENARIO_HELP =
  "Your default situation or context for roleplays. Use it to establish where your persona starts and what is already true.";

const PERSONA_LOREBOOK_HELP =
  "Attach lorebook/world-info entries to this persona. Entries can be used as extra context when your persona needs private background, abilities, or relationships.";

const PERSONA_SPRITES_HELP =
  "Upload sprites one by one, or use Upload Folder to bulk-import a folder of PNGs. Each filename becomes the expression name, for example admiration.png becomes admiration. To rotate variants, share a prefix before an underscore, for example happy_01.png and happy_blush.png. Persona sprites can be used in Game Mode and roleplay with the Expression Engine. Use transparent PNGs for best results.";

const PERSONA_COLORS_HELP =
  "Name color is applied to your persona's display name in chat. Gradients use CSS linear-gradient. Dialogue color applies to text inside dialogue quotation marks and can optionally be bolded from Settings. Box color sets the background color of your persona's message bubble. An empty dialogue color uses the default from Settings › Appearance; other empty fields use theme colors.";

const PERSONA_STATS_HELP =
  "Status bars represent your persona's physical and mental state, such as hunger, energy, or mood. The Persona Stats agent adjusts values realistically based on what happens in the narrative. Bars are displayed in the HUD widget during chat with color-coded gradients. Values set here serve as the initial defaults for new conversations.";

const PERSONA_RPG_ATTRIBUTES_HELP =
  "HP is injected into the prompt so the AI knows your persona's current health. Attributes are custom stats, like STR or DEX, that define your persona's capabilities. The Character Tracker agent can adjust values based on combat, healing, and narrative events. Values set here serve as the initial/default state for new conversations.";

/** UI overhaul: plain names for the sections in the editor's left rail. */
const OVERHAUL_SECTION_LABELS: Record<TabId, string> = {
  metadata: "Details",
  card: "Card",
  convo: "Conversation profile",
  lorebook: "Persona lorebook",
  images: "Images",
  colors: "Colors",
  rpstats: "Roleplay stats",
  stats: "Game Mode",
};
// The mode sections sit together, in mode order (owner 2026-11-07).
const OVERHAUL_TAB_ORDER = (
  ["card", "lorebook", "images", "colors", "convo", "rpstats", "stats", "metadata"] as const
).map((id) => TABS.find((tab) => tab.id === id)!);
const OVERHAUL_OPTIONAL_CARD_FIELDS = [
  { id: "summary", label: "Summary" },
  { id: "personality", label: "Personality" },
  { id: "backstory", label: "Backstory" },
  { id: "appearance", label: "Appearance" },
  { id: "wardrobe", label: "Wardrobe" },
  { id: "scenario", label: "Scenario" },
  { id: "publicFace", label: "Public summary" },
  { id: "mes_example", label: "Example dialogue" },
] as const;
function overhaulHasText(value: unknown) {
  return typeof value === "string" && value.trim().length > 0;
}

interface PersonaFormData {
  name: string;
  comment: string;
  phoneticName: string;
  creator: string;
  personaVersion: string;
  versioningEnabled: boolean;
  creatorNotes: string;
  cardFieldAlternatives: CardFieldAlternative[];
  wardrobe: { items: WardrobeItem[] };
  summary: string;
  mes_example: string;
  description: string;
  personality: string;
  scenario: string;
  backstory: string;
  appearance: string;
  publicFace: string;
  /** Mirrors the card's image-prompt override: `imageAppearance` is used instead of
   *  `appearance` in image prompts while `imageAppearanceEnabled` is on. */
  imageAppearanceEnabled: boolean;
  imageAppearance: string;
  /** Negative image tags (#10009), under the same checkmark. */
  imageNegativeTags: string;
  characterSheetImageId: string | null;
  useCharacterSheetAsReference: boolean;
  nameColor: string;
  dialogueColor: string;
  boxColor: string;
  trackerCardColors: TrackerCardColorConfig;
  /** Status bars + RPG stats, kept decoded in form state; serialized at save/snapshot boundaries. */
  personaStats: PersonaStatsConfig | null;
  /** Persona Stats custom fields the card starts with (#11940). */
  trackerCustomFieldDefaults?: Persona["trackerCustomFieldDefaults"];
  tags: string[];
  /** Saved Conversation mode activity/status options, kept decoded in form state. */
  savedStatusOptions: string[];
  /** Other names the persona goes by (Metadata → Other names): inline name coloring in chats. */
  nameAliases: string[];
  /** Conversation-mode-only fields. */
  convoDisplayName: string;
  aboutMe: string;
  convoBehavior: ConvoBehaviorConfig | null;
  /** Avatar crop region (hydrated from the decoded Persona; kept decoded in form
   *  state and serialized back to JSON at save/snapshot boundaries).
   *  May be the current source-relative shape, the legacy zoom+offset shape (held
   *  through until the user re-edits via the cropper), or null when unset. */
  avatarCrop: AvatarCrop | null;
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

const PERSONA_QUOTE_FIELD_KEYS = new Set<string>([
  "description",
  "personality",
  "scenario",
  "backstory",
  "appearance",
  "publicFace",
]);

function formatPersonaFieldValue<K extends keyof PersonaFormData>(
  key: K,
  value: PersonaFormData[K],
  formatQuotes: (value: string) => string,
): PersonaFormData[K] {
  if (PERSONA_QUOTE_FIELD_KEYS.has(String(key)) && typeof value === "string") {
    return formatQuotes(value) as PersonaFormData[K];
  }
  return value;
}

// ── Editor save/reconciliation model ──

/** Persona mutations the editor coordinates. Only one may run at a time,
 *  because each writes or removes the same Persona row. */
type PersonaMutationKind = "save" | "avatar" | "gallery-avatar" | "remove-avatar" | "delete";

/** The decoded PATCH contract this editor writes: the shared update input plus
 *  the character-sheet fields the Persona route still handles separately. */
type PersonaUpdatableFields = PersonaUpdateInput & {
  characterSheetImageId?: string | null;
  useCharacterSheetAsReference?: boolean;
};

/** Every form field must map onto the same-named decoded update field. Indexing
 *  the update contract here is what turns a form key with no matching update
 *  field — or an incompatible value type — into a compile error instead of a
 *  silently dropped save. */
type PersonaUpdateFieldValues = { [K in keyof PersonaFormData]: PersonaUpdatableFields[K] };

/** Draft values as they would be written. The one semantic transform is a blank
 *  conversation behavior, which is an explicit clear rather than an empty object. */
function personaUpdateValues(formData: PersonaFormData): PersonaUpdateFieldValues {
  return {
    ...formData,
    convoBehavior: formData.convoBehavior?.instruction?.trim() ? formData.convoBehavior : null,
  };
}

/**
 * Fields whose decoded write-boundary values differ from the authoritative
 * baseline. A blank conversation behavior and null are therefore equivalent.
 */
function personaFieldsDifferingFromBaseline(
  draft: PersonaFormData,
  baseline: PersonaFormData,
): (keyof PersonaFormData)[] {
  return personaEditorFieldsDifferingFromBaseline(personaUpdateValues(draft), personaUpdateValues(baseline));
}

function pickPersonaUpdateFields(
  formData: PersonaFormData,
  keys: Iterable<keyof PersonaFormData>,
): Partial<PersonaUpdatableFields> {
  // `PersonaUpdateFieldValues` proves each copied value is legal for the decoded
  // update contract; the pure helper retains that key/value relationship.
  return pickPersonaEditorFields(personaUpdateValues(formData), keys);
}

/** The authoritative projected Persona, expressed in the editor's form shape. */
function personaFormFromPersona(persona: Persona): PersonaFormData {
  return {
    name: persona.name,
    comment: persona.comment ?? "",
    phoneticName: persona.phoneticName ?? "",
    creator: persona.creator ?? "",
    personaVersion: persona.personaVersion ?? "1.0",
    versioningEnabled: persona.versioningEnabled !== false,
    creatorNotes: persona.creatorNotes ?? "",
    cardFieldAlternatives: normalizeCardFieldAlternatives(persona.cardFieldAlternatives),
    wardrobe: { items: normalizeWardrobeItems(persona.wardrobe) },
    summary: persona.summary ?? "",
    mes_example: persona.mes_example ?? "",
    description: persona.description,
    personality: persona.personality ?? "",
    scenario: persona.scenario ?? "",
    backstory: persona.backstory ?? "",
    appearance: persona.appearance ?? "",
    publicFace: persona.publicFace ?? "",
    imageAppearanceEnabled: persona.imageAppearanceEnabled === true,
    imageAppearance: persona.imageAppearance ?? "",
    imageNegativeTags: persona.imageNegativeTags ?? "",
    characterSheetImageId: persona.characterSheetImageId ?? null,
    useCharacterSheetAsReference: persona.useCharacterSheetAsReference === true,
    nameColor: persona.nameColor ?? "",
    dialogueColor: persona.dialogueColor ?? "",
    boxColor: persona.boxColor ?? "",
    trackerCardColors: parseTrackerCardColorConfig(persona.trackerCardColors),
    personaStats: persona.personaStats ?? null,
    trackerCustomFieldDefaults: persona.trackerCustomFieldDefaults,
    tags: persona.tags ?? [],
    savedStatusOptions: persona.savedStatusOptions ?? [],
    nameAliases: persona.nameAliases ?? [],
    convoDisplayName: persona.convoDisplayName ?? "",
    aboutMe: persona.aboutMe ?? "",
    convoBehavior: persona.convoBehavior ?? null,
    // Defensive: accept either the current source-relative shape or the legacy
    // zoom+offset shape (already decoded by the persona projector). Anything
    // malformed is silently dropped so the editor falls back to defaults instead
    // of producing NaN transforms or an off-screen overlay.
    avatarCrop: normalizeAvatarCrop(persona.avatarCrop),
  };
}

// ── Gallery Tab ──

type PersonaGalleryMediaTab = "images" | "clips";

function personaGalleryClipSourceLabel(source: CharacterGalleryClip["source"]) {
  switch (source) {
    case "game-scene":
      return "Game scene";
    case "scene-video":
      return "Scene video";
    case "conversation-call":
      return "Call presence";
    case "conversation-call-custom":
      return "Custom call clip";
    case "uploaded-video":
      return "Uploaded video";
    default:
      return "Video";
  }
}

function formatPersonaClipDate(value: string | null) {
  if (!value) return "Not generated";
  return new Date(value).toLocaleDateString();
}

function canDeletePersonaGalleryClip(clip: CharacterGalleryClip) {
  if (clip.source === "conversation-call" && clip.status === "missing") return false;
  return clip.status !== "generating";
}

function isPersonaCallVideoClip(clip: CharacterGalleryClip) {
  return clip.source === "conversation-call" || clip.source === "conversation-call-custom";
}

function PersonaGalleryTab({
  personaId,
  personaName,
  onCreateCharacterSheet,
  // Assigning a gallery image replaces the Persona avatar, so the editor owns the
  // call and lends this tab its live mutation-busy state instead of a local flag.
  editorBusy,
  galleryAvatarPending,
  onSetAvatar,
}: {
  personaId: string;
  personaName?: string;
  onCreateCharacterSheet: () => void;
  editorBusy: boolean;
  galleryAvatarPending: boolean;
  onSetAvatar: (image: PersonaGalleryImage) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const [mediaTab, setMediaTab] = useTabPlace<PersonaGalleryMediaTab>(
    tabPlaceKey("persona", personaId),
    "galleryMedia",
    "images",
  );
  const { data: images, isLoading } = usePersonaGalleryImages(personaId);
  const upload = useUploadPersonaGalleryImage(personaId);
  const remove = useDeleteCardGalleryImage("persona", personaId);
  const tag = useTagPersonaGalleryImage(personaId);
  const saveDescription = useSaveGalleryDescription(
    { scope: "persona", ownerId: personaId },
    characterKeys.personaGallery(personaId),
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
      upload.mutate(files, { onError: (err) => toast.error(err.message) });
    },
    [upload],
  );

  const handleDelete = useCallback(
    async (image: PersonaGalleryImage) => {
      if (
        !(await showConfirmDialog({
          title: localizeUi("ui.personas.personagallerytab.deletePersonaImage"),
          message: localizeUi("ui.personas.personagallerytab.deleteThisPersonaGalleryImage"),
          confirmLabel: localizeUi("lorebook.editor.batch.delete"),
          tone: "destructive",
        }))
      ) {
        return;
      }
      try {
        await remove.mutateAsync(image.id);
        if (lightbox) setLightbox(null);
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : localizeUi("ui.personas.personagallerytab.failedToDeletePersonaImage"),
        );
      }
    },
    [setLightbox, lightbox, remove, localizeUi],
  );

  const handleDownloadImage = async (image: PersonaGalleryImage) => {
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
          await downloadUrlToDevice(image.url, image.filePath.split("/").pop() || `persona-gallery-${index + 1}.png`);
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
      toast.error(localizeUi("ui.personas.personagallerytab.failedToDeletePersonaImage"));
    }
  }, [leaveImageSelection, localizeUi, remove, selectedImages]);

  return (
    <div className="space-y-6">
      <div className="mb-4">
        <h2 className="text-lg font-bold">{localizeUi("ui.personas.personagallerytab.personaGallery")}</h2>
        <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
          {localizeUi("ui.personas.personagallerytab.keepReferenceArtAlternateLooksAndGeneratedVideosAttached")}
        </p>
      </div>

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
                    target={{ scope: "persona", ownerId: personaId }}
                    queryKey={characterKeys.personaGallery(personaId)}
                  />
                  <GalleryCleanUpButton
                    images={selectedImages}
                    replacePath={(imageId) => `/characters/personas/${personaId}/gallery/${imageId}/replace`}
                    queryKey={characterKeys.personaGallery(personaId)}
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
            label={localizeUi("ui.personas.personagallerytab.uploadPersonaImages")}
            pending={upload.isPending}
            pendingLabel="Uploading…"
            dragLabel="Drop persona images to upload"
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
                      alt={image.prompt || personaName || "Persona image"}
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
                        <button
                          type="button"
                          onClick={() => onSetAvatar(image)}
                          disabled={editorBusy}
                          className="rounded-lg bg-white/15 p-1.5 text-white transition-colors hover:bg-white/25 disabled:opacity-50"
                          title={localizeUi("ui.personas.personagallerytab.setAsAvatar")}
                        >
                          {galleryAvatarPending ? <Spinner size="sm" /> : <User size="0.75rem" />}
                        </button>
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
                          title={localizeUi("ui.personas.personagallerytab.download")}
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
                        className="rounded-lg bg-white/15 p-1.5 text-white transition-colors hover:bg-white/25 disabled:opacity-50"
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
                  {localizeUi("ui.personas.personagallerytab.noPersonaImagesYet")}
                </p>
                <p className="mt-0.5 text-xs text-[var(--muted-foreground)]/60">
                  {localizeUi("ui.personas.personagallerytab.uploadImagesHereToKeepThemTiedTo")}{" "}
                  {personaName || "this persona"} {localizeUi("ui.personas.personagallerytab.insteadOfASpecificChat")}
                </p>
              </div>
            </div>
          )}
        </>
      ) : (
        <PersonaVideosGallery personaId={personaId} personaName={personaName} />
      )}

      {lightbox && (
        <EntityImageLightbox
          owner={{ kind: "persona", id: personaId }}
          image={lightbox}
          images={images}
          onClose={() => setLightbox(null)}
          onUseImage={onSetAvatar}
          onDelete={(image) => void handleDelete(image)}
          busy={editorBusy}
        />
      )}
    </div>
  );
}

function PersonaVideosGallery({ personaId, personaName }: { personaId: string; personaName?: string }) {
  const { t: localizeUi } = useUiTranslation();
  const { data, isLoading } = useCardGalleryClips("persona", personaId);
  const uploadVideo = useUploadCardGalleryVideo("persona", personaId);
  const deleteClip = useDeleteCardGalleryClip("persona", personaId);
  const [deletingClipId, setDeletingClipId] = useState<string | null>(null);
  const clips = (data?.clips ?? []).filter((clip) => !isPersonaCallVideoClip(clip));

  const handleUploadVideos = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;
      try {
        for (const file of files) {
          await uploadVideo.mutateAsync({ file });
        }
        toast.success(
          files.length === 1
            ? localizeUi("ui.personas.personavideosgallery.videoUploaded")
            : localizeUi("ui.personas.personavideosgallery.videosUploaded"),
        );
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : localizeUi("ui.personas.personavideosgallery.couldNotUploadVideo"),
        );
      }
    },
    [uploadVideo, localizeUi],
  );

  const handleDeleteClip = useCallback(
    async (clip: CharacterGalleryClip) => {
      if (!canDeletePersonaGalleryClip(clip)) return;
      if (
        !(await showConfirmDialog({
          title: localizeUi("ui.personas.personavideosgallery.deleteClip"),
          message: localizeUi("ui.personas.personavideosgallery.deleteThisClipEverywhereItAppearsInMarinaraThis"),
          confirmLabel: localizeUi("lorebook.editor.batch.delete"),
          tone: "destructive",
        }))
      ) {
        return;
      }

      setDeletingClipId(clip.id);
      try {
        await deleteClip.mutateAsync(clip.id);
        toast.success(localizeUi("ui.personas.personavideosgallery.videoDeleted"));
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : localizeUi("ui.personas.personavideosgallery.couldNotDeleteVideo"),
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
        label={localizeUi("ui.personas.personavideosgallery.uploadPersonaVideos")}
        pending={uploadVideo.isPending}
        pendingLabel="Uploading…"
        dragLabel="Drop persona videos to upload"
        onFilesSelected={handleUploadVideos}
        icon={<Upload size="1rem" />}
        accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
        fileKind="video"
        className="w-full"
      />

      {clips.length > 0 ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {clips.map((clip) => (
            <PersonaClipCard
              key={clip.id}
              clip={clip}
              personaName={personaName}
              deleting={deletingClipId === clip.id}
              onDelete={handleDeleteClip}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-[var(--border)] py-12 text-center">
          <Film size="1.75rem" className="text-[var(--muted-foreground)]/40" />
          <div>
            <p className="text-sm font-medium text-[var(--muted-foreground)]">
              {localizeUi("ui.personas.personavideosgallery.noPersonaVideosYet")}
            </p>
            <p className="mt-0.5 text-xs text-[var(--muted-foreground)]/60">
              {localizeUi("ui.personas.personavideosgallery.uploadVideosOrGenerateGameAndSceneVideosFrom")}{" "}
              {personaName || "this persona"}.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function PersonaCallClipsGallery({ personaId, personaName }: { personaId: string; personaName?: string }) {
  const { t: localizeUi } = useUiTranslation();
  const { data, isLoading } = useCardGalleryClips("persona", personaId);
  const uploadClip = useUploadCardGalleryClip("persona", personaId);
  const deleteClip = useDeleteCardGalleryClip("persona", personaId);
  const generateCallClips = useGenerateCardCallVideoClips("persona", personaId);
  const generateCustomCallClip = useGenerateCardCustomCallVideoClip("persona", personaId);
  const [deletingClipId, setDeletingClipId] = useState<string | null>(null);
  const [generationDialogOpen, setGenerationDialogOpen] = useState(false);
  const clipUploadInputRef = useRef<HTMLInputElement | null>(null);
  const clips = (data?.clips ?? []).filter(isPersonaCallVideoClip);
  const standardCallClips = clips.filter((clip) => clip.source === "conversation-call");
  const customCallClipCount = clips.filter((clip) => clip.source === "conversation-call-custom").length;
  const readyCallClipCount = standardCallClips.filter((clip) => clip.status === "ready").length;
  const generationLockActive =
    data?.callVideoGenerating === true ||
    clips.some((clip) => clip.status === "generating") ||
    generateCallClips.isPending ||
    generateCustomCallClip.isPending;

  const handleUploadClipFile = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) return;

      try {
        await uploadClip.mutateAsync({ file });
        toast.success(localizeUi("ui.personas.personacallclipsgallery.callClipUploaded"));
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : localizeUi("ui.personas.personacallclipsgallery.couldNotUploadClip"),
        );
      }
    },
    [uploadClip, localizeUi],
  );

  const handleGenerateCallClips = useCallback(
    async (input: CharacterCallVideoGenerationInput) => {
      const standardKinds = input.clipKinds?.length ? input.clipKinds : input.clipKind ? [input.clipKind] : [];
      const customClip = input.customClip?.label.trim() && input.customClip.prompt.trim() ? input.customClip : null;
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
            ? localizeUi("ui.personas.personacallclipsgallery.customCallClipGenerationStarted")
            : customClip
              ? localizeUi("ui.personas.personacallclipsgallery.callClipAndCustomClipGenerationStarted")
              : localizeUi("ui.personas.personacallclipsgallery.callClipGenerationStarted"),
        );
        setGenerationDialogOpen(false);
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : localizeUi("ui.personas.personacallclipsgallery.couldNotStartCallClipGeneration"),
        );
      }
    },
    [generateCallClips, generateCustomCallClip, localizeUi],
  );

  const handleDeleteClip = useCallback(
    async (clip: CharacterGalleryClip) => {
      if (!canDeletePersonaGalleryClip(clip)) return;
      if (
        !(await showConfirmDialog({
          title: localizeUi("ui.personas.personavideosgallery.deleteClip"),
          message: localizeUi("ui.personas.personacallclipsgallery.deleteThisCallClipThisCannotBeUndone"),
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
            ? localizeUi("ui.personas.personacallclipsgallery.callClipReset")
            : localizeUi("ui.personas.personacallclipsgallery.clipDeleted"),
        );
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : localizeUi("ui.personas.personacallclipsgallery.couldNotDeleteClip"),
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
            {localizeUi("ui.personas.personacallclipsgallery.videoCallClips")}
          </p>
          <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
            {readyCallClipCount}/{standardCallClips.length || 6}{" "}
            {localizeUi("ui.personas.personacallclipsgallery.standardReady")} {customCallClipCount}{" "}
            {localizeUi("ui.personas.personacallclipsgallery.custom")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => clipUploadInputRef.current?.click()}
            disabled={uploadClip.isPending}
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-3 py-2 text-xs font-semibold text-[var(--foreground)] transition-colors hover:border-[var(--primary)]/50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {uploadClip.isPending ? <Spinner size="sm" /> : <Upload size="0.85rem" />}
            {localizeUi("ui.personas.personacallclipsgallery.uploadExtra")}
          </button>
          <button
            type="button"
            onClick={() => setGenerationDialogOpen(true)}
            disabled={generationLockActive}
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--primary)] px-3 py-2 text-xs font-semibold text-[var(--primary-foreground)] transition-all hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60"
          >
            {generateCallClips.isPending || generateCustomCallClip.isPending ? (
              <Spinner size="sm" />
            ) : (
              <Wand2 size="0.85rem" />
            )}
            {generateCallClips.isPending || generateCustomCallClip.isPending
              ? localizeUi("ui.personas.personacallclipsgallery.generating")
              : localizeUi("ui.personas.personacallclipsgallery.generateClips")}
          </button>
        </div>
      </div>

      {clips.length > 0 ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {clips.map((clip) => (
            <PersonaClipCard
              key={clip.id}
              clip={clip}
              personaName={personaName}
              deleting={deletingClipId === clip.id}
              onDelete={handleDeleteClip}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-[var(--border)] py-12 text-center">
          <Film size="1.75rem" className="text-[var(--muted-foreground)]/40" />
          <div>
            <p className="text-sm font-medium text-[var(--muted-foreground)]">
              {localizeUi("ui.personas.personacallclipsgallery.noCallClipsYet")}
            </p>
            <p className="mt-0.5 text-xs text-[var(--muted-foreground)]/60">
              {localizeUi("ui.personas.personacallclipsgallery.generateOrUploadVideoCallLoopsFor")}{" "}
              {personaName || "this persona"}.
            </p>
          </div>
        </div>
      )}
      <CallClipGenerationModal
        open={generationDialogOpen}
        entityName={personaName || "this persona"}
        generating={generateCallClips.isPending || generateCustomCallClip.isPending}
        onClose={() => setGenerationDialogOpen(false)}
        onGenerate={handleGenerateCallClips}
      />
    </div>
  );
}

function PersonaClipCard({
  clip,
  personaName,
  deleting,
  onDelete,
}: {
  clip: CharacterGalleryClip;
  personaName?: string;
  deleting: boolean;
  onDelete: (clip: CharacterGalleryClip) => void | Promise<void>;
}) {
  const { t: localizeUi } = useUiTranslation();
  const sourceLabel = clip.origin === "uploaded" ? "Uploaded" : personaGalleryClipSourceLabel(clip.source);
  const dateLabel = formatPersonaClipDate(clip.updatedAt ?? clip.createdAt);
  const isReady = clip.status === "ready" && Boolean(clip.url);
  const canDelete = canDeletePersonaGalleryClip(clip);
  const isCallVideoClip = clip.source === "conversation-call" || clip.source === "conversation-call-custom";
  const clipDetails = [clip.durationSeconds ? `${clip.durationSeconds}s` : null, clip.aspectRatio]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="group overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] transition-all hover:border-[var(--primary)]/30 hover:shadow-md">
      <div className="relative aspect-video bg-[var(--secondary)]">
        {isReady && clip.url ? (
          <video
            src={clip.url}
            controls
            muted={isCallVideoClip}
            preload="metadata"
            className="h-full w-full bg-black object-contain"
          />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center text-xs text-[var(--muted-foreground)]">
            {clip.status === "generating" ? (
              <Spinner size="lg" className="text-[var(--primary)]" />
            ) : clip.status === "error" ? (
              <AlertTriangle size="1.25rem" className="text-[var(--destructive)]" />
            ) : (
              <Film size="1.25rem" className="opacity-50" />
            )}
            <span>
              {clip.status === "missing" ? localizeUi("ui.personas.personaclipcard.notGenerated") : clip.status}
            </span>
          </div>
        )}
        <div className="pointer-events-none absolute left-2 top-2 rounded-md bg-black/65 px-2 py-1 text-[0.65rem] font-semibold text-white">
          {sourceLabel}
        </div>
      </div>
      <div className="space-y-2 p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[var(--foreground)]">
              {clip.label || personaName || "Clip"}
            </p>
            <p className="mt-0.5 truncate text-[0.6875rem] text-[var(--muted-foreground)]">
              {clip.chatName
                ? localizeUi("ui.personas.personaclipcard.value1Value2", { value1: clip.chatName, value2: dateLabel })
                : dateLabel}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {isReady && clip.url ? (
              <a
                href={clip.url}
                download
                className="rounded-lg border border-[var(--border)] bg-[var(--secondary)] p-1.5 text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)]"
                title={localizeUi("ui.personas.personagallerytab.download")}
              >
                <Download size="0.75rem" />
              </a>
            ) : null}
            {canDelete ? (
              <button
                type="button"
                onClick={() => void onDelete(clip)}
                disabled={deleting}
                className="rounded-lg border border-[var(--border)] bg-[var(--secondary)] p-1.5 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-60"
                title={localizeUi("lorebook.editor.batch.delete")}
                aria-label={localizeUi("ui.personas.personaclipcard.deleteValue1", {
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

function createCharacterDataFromPersona(formData: PersonaFormData): CharacterData {
  return cardFromPersona(
    independentCardFields({
      ...formData,
      name: formData.name.trim(),
      phoneticName: formData.phoneticName.trim() || undefined,
      personaStats: formData.personaStats ?? undefined,
      convoBehavior: formData.convoBehavior?.instruction?.trim() ? formData.convoBehavior : undefined,
    }),
  );
}

export function PersonaEditor() {
  const { t: localizeUi } = useUiTranslation();
  const personaId = useUIStore((s) => s.personaDetailId);
  const personaInitialTab = useUIStore((s) => s.personaDetailInitialTab) as TabId | null;
  const closeDetail = useUIStore((s) => s.closePersonaDetail);
  const { data: allPersonas, isLoading, refetch: refetchPersonas } = usePersonas();
  const createCharacter = useCreateCharacter();
  const updatePersona = useUpdatePersona();
  const uploadCharacterAvatar = useUploadAvatar();
  const uploadAvatar = useUploadPersonaAvatar();
  const removeAvatar = useRemovePersonaAvatar();
  const setGalleryImageAsAvatar = useSetPersonaGalleryImageAsAvatar(personaId ?? "");
  const deletePersona = useDeletePersona();
  const duplicatePersona = useDuplicatePersona();
  const moveCard = useMoveCard();
  const uploadCharacterSheet = useUploadPersonaGalleryImage(personaId ?? "");
  const { data: connectionsList } = useConnections();

  const overhaulActive = useOverhaulLook();
  const defaultTab: TabId = isOverhaulLook() ? "card" : "metadata";
  const [activeTab, setActiveTab] = useState<TabId>(() => personaInitialTab ?? defaultTab);
  useEffect(() => {
    setActiveTab(personaInitialTab ?? (isOverhaulLook() ? "card" : "metadata"));
  }, [personaId, personaInitialTab]);
  // Sections and fields you added to the page stay there while you are in another tab (lib/tab-place).
  const placeKey = tabPlaceKey("persona", personaId);
  const [overhaulAddedSections, setOverhaulAddedSections] = useTabPlace<string[]>(placeKey, "addedSections", []);
  const [overhaulAddedFields, setOverhaulAddedFields] = useTabPlace<string[]>(placeKey, "addedFields", []);
  // ── Editor state machine ──
  // The draft and the authoritative baseline are each held in a ref *and* in
  // state, always written together through the commit helpers below. The refs are
  // what asynchronous save/upload continuations read, so reconciliation never
  // depends on a render having happened; the state is what re-renders the UI.
  const [formData, commitFormData, formDataRef] = useCardEditorDraft<PersonaFormData>();
  const { contentRef, scrollToSection, scrollToElement } = useEditorSections(
    personaId,
    !!formData,
    personaInitialTab ?? defaultTab,
    setActiveTab,
  );
  const wardrobeJumps = useWardrobeSpriteJumps(scrollToSection, scrollToElement, personaId);
  const [baselineForm, setBaselineFormState] = useState<PersonaFormData | null>(null);
  const baselineFormRef = useRef<PersonaFormData | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [avatarGeneratorOpen, setAvatarGeneratorOpen] = useState(false);
  const [avatarEditImage, setAvatarEditImage] = useState<{ ownerId: string; image: EntityEditableImage } | null>(null);
  const prepareAvatarEdit = usePrepareAvatarEdit({ kind: "persona", id: personaId ?? "" });
  const openAvatarEditor = async () => {
    if (!personaId || prepareAvatarEdit.isPending || mutationBusy) return;
    const editingOwnerId = personaId;
    const editingSession = editorSessionRef.current;
    try {
      const image = await prepareAvatarEdit.mutateAsync();
      if (!isCurrentEditorSession(editingSession)) return;
      setAvatarEditImage({ ownerId: editingOwnerId, image });
    } catch (error) {
      if (!isCurrentEditorSession(editingSession)) return;
      toast.error(error instanceof Error ? error.message : localizeUi("images.entity.openFailed"));
    }
  };

  const characterSheet = useCharacterSheetReference("persona", personaId, formData);
  const [characterSheetGeneratorOpen, setCharacterSheetGeneratorOpen] = useState(false);
  const [galleryCreateOpen, setGalleryCreateOpen] = useState(false);
  const tagGalleryCreation = useTagPersonaGalleryImage(personaId ?? "");
  const { data: characterSheetSprites } = useCharacterSprites(
    characterSheetGeneratorOpen || galleryCreateOpen ? personaId : null,
  );
  const loadedPersonaIdRef = useRef<string | null>(null);
  /** Authoritative avatar path last reconciled into the editor. */
  const authoritativeAvatarPathRef = useRef<string | null>(null);
  /** Which image the *draft* crop is framed against. Crop ownership is bound to
   *  avatar identity, so a replacement image never inherits the old framing. */
  const avatarCropOwnerRef = useRef<string | null>(null);
  /** Per-field monotonic edit versions. Ordering evidence for reconciling an
   *  in-flight save only — never the source of truth for dirty. */
  const fieldVersionsRef = useRef<Map<keyof PersonaFormData, number>>(new Map());
  /** Identity token invalidated on Persona switch and unmount, so a stale
   *  completion can still update shared caches but never local editor state. */
  const editorSessionRef = useRef<string>(generateClientId());
  /** The single operation mutex: an immediate ref so two clicks in one tick
   *  cannot both pass, plus render state for the disabled/spinner UI. */
  const mutationTokenRef = useRef<string | null>(null);
  const mutationKindRef = useRef<PersonaMutationKind | null>(null);
  const [mutationKind, setMutationKind] = useState<PersonaMutationKind | null>(null);
  const formatQuotes = useQuoteFormatter();
  const setEditorDirty = useUIStore((s) => s.setEditorDirty);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const commitBaseline = useCallback((next: PersonaFormData | null) => {
    baselineFormRef.current = next;
    setBaselineFormState(next);
  }, []);

  // Dirty is a value comparison against the authoritative baseline, so a field
  // edited and then reverted stops being dirty and stops being sent.
  const changedFieldKeys = useMemo(
    () => (formData && baselineForm ? personaFieldsDifferingFromBaseline(formData, baselineForm) : []),
    [formData, baselineForm],
  );
  const dirty = changedFieldKeys.length > 0;
  useEffect(() => {
    setEditorDirty(dirty);
  }, [dirty, setEditorDirty]);

  const mutationBusy = mutationKind !== null;
  const { saving, runSave } = useCardEditorSave(personaId);
  const avatarUploading = mutationKind === "avatar" || mutationKind === "gallery-avatar";

  const beginMutation = useCallback((kind: PersonaMutationKind) => {
    if (mutationTokenRef.current) return null;
    const token = generateClientId();
    mutationTokenRef.current = token;
    mutationKindRef.current = kind;
    setMutationKind(kind);
    return token;
  }, []);

  const finishMutation = useCallback((token: string) => {
    if (mutationTokenRef.current !== token) return;
    mutationTokenRef.current = null;
    mutationKindRef.current = null;
    setMutationKind(null);
  }, []);

  /** True while the completion still belongs to the mounted editor session.
   *  Anything else may touch caches but not local state. */
  const isCurrentEditorSession = useCallback((session: string) => editorSessionRef.current === session, []);
  const imageGenerationAvailable =
    Array.isArray(connectionsList) &&
    (connectionsList as Array<{ provider?: string }>).some((connection) => connection.provider === "image_generation");

  // Find the persona from the decoded list returned by usePersonas.
  const rawPersona = allPersonas?.find((p) => p.id === personaId);
  // Tags already used on personas, suggested while typing a new one (Nov 30 panel p3-18).
  const personaLibraryTags = useMemo(
    () => [...new Set((allPersonas ?? []).flatMap((persona) => persona.tags ?? []))].sort((a, b) => a.localeCompare(b)),
    [allPersonas],
  );

  /**
   * Reconcile an authoritative Persona into the editor: untouched fields adopt
   * server values, local edits survive, and unchanged submitted versions force
   * canonical response values. The authoritative form becomes the new baseline,
   * so dirty always means "draft differs from current server truth".
   */
  const adoptAuthoritativePersona = useCallback(
    (
      persona: Persona,
      options: {
        submittedVersions?: ReadonlyMap<keyof PersonaFormData, number>;
        adoptAvatar?: boolean;
      } = {},
    ) => {
      const authoritative = personaFormFromPersona(persona);
      const draft = formDataRef.current;
      const baseline = baselineFormRef.current;
      let nextDraft = authoritative;

      if (draft && baseline) {
        nextDraft = options.submittedVersions
          ? reconcileVersionedPersonaEditorSave({
              draft,
              baseline,
              authoritative,
              submittedVersions: options.submittedVersions,
              currentVersions: fieldVersionsRef.current,
            })
          : mergeAuthoritativePersonaEditorDraft(draft, baseline, authoritative);
      }

      if (options.adoptAvatar !== false) {
        // Crop ownership is bound to avatar identity: when the image behind the
        // editor changed, a crop framed against the replaced image is discarded
        // rather than reapplied to a differently framed picture.
        if (avatarCropOwnerRef.current !== persona.avatarPath) {
          nextDraft = { ...nextDraft, avatarCrop: authoritative.avatarCrop };
          fieldVersionsRef.current.delete("avatarCrop");
          avatarCropOwnerRef.current = persona.avatarPath;
        }
        authoritativeAvatarPathRef.current = persona.avatarPath;
        setAvatarPreview(persona.avatarPath);
      }

      commitBaseline(authoritative);
      commitFormData(nextDraft);
    },
    [formDataRef, commitBaseline, commitFormData],
  );

  // Hydrate the form from the shared decoded persona. usePersonas returns projected
  // Persona values, so structured fields are already decoded here.
  // A Persona switch resets identity, baseline, draft, versions, and preview. A
  // same-id refetch merges authoritative changes into untouched fields — including
  // non-avatar fields changed by the inline editor, Tracker settings, or another
  // client — while every locally edited field survives.
  useEffect(() => {
    if (!rawPersona) return;

    if (loadedPersonaIdRef.current !== rawPersona.id) {
      const authoritative = personaFormFromPersona(rawPersona);
      loadedPersonaIdRef.current = rawPersona.id;
      editorSessionRef.current = generateClientId();
      mutationTokenRef.current = null;
      mutationKindRef.current = null;
      setMutationKind(null);
      fieldVersionsRef.current.clear();
      authoritativeAvatarPathRef.current = rawPersona.avatarPath;
      avatarCropOwnerRef.current = rawPersona.avatarPath;
      setAvatarPreview(rawPersona.avatarPath);
      commitBaseline(authoritative);
      commitFormData(authoritative);
      return;
    }

    // An avatar/gallery replacement owns the preview and crop until it settles;
    // an interim refetch must not flip the image back and forth underneath it.
    const avatarOperationActive =
      mutationKindRef.current === "avatar" ||
      mutationKindRef.current === "gallery-avatar" ||
      mutationKindRef.current === "remove-avatar";
    const baseline = baselineFormRef.current;
    const avatarUnchanged = authoritativeAvatarPathRef.current === rawPersona.avatarPath;
    if (
      baseline &&
      avatarUnchanged &&
      personaFieldsDifferingFromBaseline(personaFormFromPersona(rawPersona), baseline).length === 0
    ) {
      return;
    }
    adoptAuthoritativePersona(rawPersona, { adoptAvatar: !avatarOperationActive });
  }, [rawPersona, mutationKind, adoptAuthoritativePersona, commitBaseline, commitFormData]);

  // Forced teardown (unmount, or a Persona switch that never re-hydrates) drops the
  // local identity so an in-flight completion can still update shared caches through
  // the hooks but can no longer write this editor's state.
  useLayoutEffect(() => {
    setAvatarEditImage(null);
    return () => {
      editorSessionRef.current = generateClientId();
      loadedPersonaIdRef.current = null;
      mutationTokenRef.current = null;
      mutationKindRef.current = null;
      setMutationKind(null);
    };
  }, [personaId]);

  const updateField = useCallback(
    <K extends keyof PersonaFormData>(key: K, value: PersonaFormData[K]) => {
      const previous = formDataRef.current;
      if (!previous) return;
      const nextValue = formatPersonaFieldValue(key, value, formatQuotes);
      // Versions record *when* a field was edited, for save-completion ordering.
      // Whether it is dirty is decided by comparison against the baseline.
      fieldVersionsRef.current.set(key, (fieldVersionsRef.current.get(key) ?? 0) + 1);
      commitFormData({ ...previous, [key]: nextValue });
    },
    [formDataRef, commitFormData, formatQuotes],
  );

  const handleGeneratedCharacterSheet = useCallback(
    async (dataUrl: string, metadata?: GeneratedImageMetadata) => {
      const { sourceImageId, ...uploadMetadata } = metadata ?? {};
      let image: { id: string } | undefined = sourceImageId ? { id: sourceImageId } : undefined;
      if (!image) {
        let file: File;
        try {
          file = dataImageUrlToFile(dataUrl, `${formData?.name || "persona"}-sheet`);
        } catch {
          throw new Error(localizeUi("ui.characters.charactersheet.generatedSaveFailed"));
        }
        const uploaded = await uploadCharacterSheet.mutateAsync({ files: [file], ...uploadMetadata });
        image = uploaded[0];
      }
      if (!image) throw new Error(localizeUi("ui.characters.charactersheet.generatedSaveFailed"));
      updateField("characterSheetImageId", image.id);
      // "Created and selected": a new sheet is also the one used as the likeness reference.
      updateField("useCharacterSheetAsReference", true);
      toast.success(localizeUi("ui.characters.charactersheet.created"));
    },
    [formData?.name, localizeUi, updateField, uploadCharacterSheet],
  );

  /** Every finished picture from the generators lands in the gallery at once, so closing never loses it. */
  const keepGeneratedInGallery = useCallback(
    async (dataUrl: string, metadata: GalleryImageUploadMetadata) => {
      const [saved] = await uploadCharacterSheet.mutateAsync({
        files: [dataImageUrlToFile(dataUrl, `${formData?.name || "persona"}-generated`)],
        ...metadata,
      });
      return saved?.id;
    },
    [formData?.name, uploadCharacterSheet],
  );

  const handleGalleryCreation = useCallback(
    (result: GalleryCreateResult) =>
      saveGalleryCreation(result, {
        fileStem: formData?.name || "persona",
        upload: (files) => uploadCharacterSheet.mutateAsync(files),
        tag: (args) => tagGalleryCreation.mutateAsync(args),
        saveCharacterSheet: handleGeneratedCharacterSheet,
        localizeUi,
      }),
    [formData?.name, handleGeneratedCharacterSheet, localizeUi, tagGalleryCreation, uploadCharacterSheet],
  );

  /** Resolves true when the save landed and no later draft change is still unsaved. */
  // `bumpVersion`: Save version (Ctrl+Shift+S, or the ⌄ beside Save), the one save that raises the version number.
  // Save, the save offered on leaving and a save before a Mari change keep it (QC panel 6, p3-06/p6-13).
  const savePersonaDraft = useCallback(
    async (bumpVersion: boolean) => {
      let draft = formDataRef.current;
      const baseline = baselineFormRef.current;
      if (!personaId || !draft || !baseline) return false;
      const label = (version: string) => version.trim() || "1.0";
      // A number typed in the Version field and not saved yet is the one Save version raises.
      const typedVersion = bumpVersion && label(draft.personaVersion) !== label(baseline.personaVersion);
      if (typedVersion) draft = { ...draft, personaVersion: bumpCardVersion(label(draft.personaVersion)) };
      // Rejected locally: an empty name never reaches the network and the draft is kept.
      if (!draft.name.trim()) {
        toast.error(localizeUi("ui.personas.personaeditor.nameIsRequired"));
        return false;
      }

      const submittedFields = personaFieldsDifferingFromBaseline(draft, baseline);
      if (submittedFields.length === 0 && !bumpVersion) return true;

      const saveToken = beginMutation("save");
      if (!saveToken) return false;
      const session = editorSessionRef.current;
      const savedPersonaId = personaId;
      // Ordering snapshot: which fields went out, and at which edit version. Text
      // inputs stay editable during the save, so this is what tells a later edit
      // apart from a field the server may legitimately canonicalize.
      const submittedVersions = new Map(submittedFields.map((key) => [key, fieldVersionsRef.current.get(key) ?? 0]));

      try {
        return await runSave(
          () =>
            updatePersona.mutateAsync({
              id: savedPersonaId,
              ...(bumpVersion && !typedVersion && { bumpVersion: true }),
              ...pickPersonaUpdateFields(draft, submittedFields),
            }),
          (authoritativePersona) => {
            if (!isCurrentEditorSession(session)) return false;
            adoptAuthoritativePersona(authoritativePersona, { submittedVersions });
            return (
              !!formDataRef.current &&
              !!baselineFormRef.current &&
              personaFieldsDifferingFromBaseline(formDataRef.current, baselineFormRef.current).length === 0
            );
          },
          (error) => {
            if (!isCurrentEditorSession(session)) return;
            console.error("[PersonaEditor] Save failed:", error);
            toast.error(
              formatFirstApiValidationIssue(error, localizeUi("ui.personas.personaeditor.failedToSavePersona")),
            );
          },
        );
      } finally {
        finishMutation(saveToken);
      }
    },
    [
      formDataRef,
      adoptAuthoritativePersona,
      beginMutation,
      finishMutation,
      isCurrentEditorSession,
      localizeUi,
      personaId,
      runSave,
      updatePersona,
    ],
  );
  const handleSave = useCallback(() => savePersonaDraft(false), [savePersonaDraft]);
  const handleSaveVersion = useCallback(() => savePersonaDraft(true), [savePersonaDraft]);

  /**
   * Replace the Persona avatar from an already-read data URL. The caller owns the
   * mutex token; this owns the optimistic preview, the crop hand-off, and the
   * reconciliation of the authoritative Persona the upload route returns.
   */
  const replaceAvatar = useCallback(
    async ({
      avatar,
      filename,
      operationToken,
      uploadPersonaId,
      session,
      previousAvatarPreview,
      previousAvatarCrop,
    }: {
      avatar: string;
      filename: string;
      operationToken: string;
      uploadPersonaId: string;
      session: string;
      previousAvatarPreview: string | null;
      previousAvatarCrop: AvatarCrop | null;
    }) => {
      const stillCurrent = () => isCurrentEditorSession(session) && mutationTokenRef.current === operationToken;
      if (!stillCurrent()) return false;

      // The pending image is its own crop owner, so the incoming picture is never
      // framed with the replaced image's crop.
      avatarCropOwnerRef.current = operationToken;
      setAvatarPreview(avatar);
      updateField("avatarCrop", null);
      const clearedCropVersion = fieldVersionsRef.current.get("avatarCrop");

      try {
        const authoritativePersona = await uploadAvatar.mutateAsync({ id: uploadPersonaId, avatar, filename });
        if (!stillCurrent()) return false;
        // Adopt the authoritative avatar path and the crop the server cleared for
        // the new image, while every unrelated dirty field stays dirty.
        adoptAuthoritativePersona(authoritativePersona, { adoptAvatar: true });
        return true;
      } catch (error) {
        // Roll back only when nothing newer superseded this operation.
        if (stillCurrent() && fieldVersionsRef.current.get("avatarCrop") === clearedCropVersion) {
          const draft = formDataRef.current;
          avatarCropOwnerRef.current = authoritativeAvatarPathRef.current;
          setAvatarPreview(previousAvatarPreview);
          if (draft) commitFormData({ ...draft, avatarCrop: previousAvatarCrop });
        }
        throw error;
      }
    },
    [formDataRef, adoptAuthoritativePersona, commitFormData, isCurrentEditorSession, updateField, uploadAvatar],
  );

  const handleAvatarRemove = useCallback(async () => {
    if (!personaId || !avatarPreview) return;
    const token = beginMutation("remove-avatar");
    if (!token) return;
    const session = editorSessionRef.current;
    try {
      const confirmed = await showConfirmDialog({
        title: localizeUi("ui.ui.avatarcropwidget.removeAvatar"),
        message: localizeUi("persona.avatar.removeConfirm", { name: formDataRef.current?.name ?? "" }),
        confirmLabel: localizeUi("settings.notifications.customSound.actions.remove"),
        tone: "destructive",
      });
      if (!confirmed || !isCurrentEditorSession(session)) return;
      const updated = await removeAvatar.mutateAsync(personaId);
      if (!isCurrentEditorSession(session)) return;
      adoptAuthoritativePersona(updated, { adoptAvatar: true });
      toast.success(localizeUi("persona.avatar.removed"));
    } catch (error) {
      if (isCurrentEditorSession(session)) {
        toast.error(error instanceof Error ? error.message : localizeUi("persona.avatar.removeFailed"));
      }
    } finally {
      finishMutation(token);
    }
  }, [
    formDataRef,
    adoptAuthoritativePersona,
    avatarPreview,
    beginMutation,
    finishMutation,
    isCurrentEditorSession,
    localizeUi,
    personaId,
    removeAvatar,
  ]);

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !personaId) return;
    // Reserved before the asynchronous file read starts, not after it resolves:
    // the editor must already read as busy while the picture is being decoded.
    const mutationToken = beginMutation("avatar");
    if (!mutationToken) return;

    const uploadPersonaId = personaId;
    const session = editorSessionRef.current;
    const fallbackAvatarPreview = avatarPreview;
    const fallbackAvatarCrop = formDataRef.current?.avatarCrop ?? null;

    const reader = new FileReader();
    reader.onload = () => {
      void replaceAvatar({
        avatar: reader.result as string,
        filename: `persona-${uploadPersonaId}-${Date.now()}.${file.name.split(".").pop()}`,
        operationToken: mutationToken,
        uploadPersonaId,
        session,
        previousAvatarPreview: fallbackAvatarPreview,
        previousAvatarCrop: fallbackAvatarCrop,
      })
        .catch((error: unknown) => {
          if (!isCurrentEditorSession(session)) return;
          toast.error(
            formatFirstApiValidationIssue(error, localizeUi("ui.personas.personaeditor.failedToSavePersona")),
          );
        })
        .finally(() => finishMutation(mutationToken));
    };
    reader.onerror = () => {
      if (isCurrentEditorSession(session)) {
        toast.error(localizeUi("ui.personas.personaeditor.failedToSavePersona"));
      }
      finishMutation(mutationToken);
    };
    reader.readAsDataURL(file);
  };

  const handleGeneratedAvatar = useCallback(
    async (avatarDataUrl: string, metadata?: GalleryImageUploadMetadata & { sourceImageId?: string }) => {
      if (!personaId) return;
      const mutationToken = beginMutation("avatar");
      // The generator modal can outlive the click that opened it, so a write that
      // started meanwhile is reported instead of silently dropping the picture.
      if (!mutationToken) throw new Error(localizeUi("ui.personas.personaeditor.failedToSavePersona"));
      const uploadPersonaId = personaId;
      const session = editorSessionRef.current;
      try {
        let sourceImageId = metadata?.sourceImageId;
        if (!sourceImageId && metadata?.generation) {
          const [saved] = await uploadCharacterSheet.mutateAsync({
            files: [dataImageUrlToFile(avatarDataUrl, `persona-avatar`)],
            ...metadata,
          });
          if (!saved) throw new Error(localizeUi("images.entity.openFailed"));
          sourceImageId = saved.id;
        }
        if (!isCurrentEditorSession(session) || mutationTokenRef.current !== mutationToken) return;
        if (sourceImageId) {
          const updated = await setGalleryImageAsAvatar.mutateAsync(sourceImageId);
          if (isCurrentEditorSession(session) && mutationTokenRef.current === mutationToken) {
            adoptAuthoritativePersona(updated, { adoptAvatar: true });
            toast.success(localizeUi("ui.personas.personaeditor.personaAvatarGenerated"));
          }
          return;
        }
        const replaced = await replaceAvatar({
          avatar: avatarDataUrl,
          filename: `persona-${uploadPersonaId}-${Date.now()}.png`,
          operationToken: mutationToken,
          uploadPersonaId,
          session,
          previousAvatarPreview: avatarPreview,
          previousAvatarCrop: formDataRef.current?.avatarCrop ?? null,
        });
        if (replaced) toast.success(localizeUi("ui.personas.personaeditor.personaAvatarGenerated"));
      } finally {
        finishMutation(mutationToken);
      }
    },
    [
      formDataRef,
      avatarPreview,
      beginMutation,
      finishMutation,
      localizeUi,
      personaId,
      replaceAvatar,
      uploadCharacterSheet,
      setGalleryImageAsAvatar,
      isCurrentEditorSession,
      adoptAuthoritativePersona,
    ],
  );

  /** Assigning a gallery image replaces the avatar, so it shares the editor mutex
   *  and reconciles the same way an upload does. */
  const handleSetGalleryAvatar = useCallback(
    (image: PersonaGalleryImage) => {
      if (!personaId) return;
      const mutationToken = beginMutation("gallery-avatar");
      if (!mutationToken) return;
      const session = editorSessionRef.current;
      // The assigned image becomes the crop owner; an old dirty crop is dropped
      // rather than reapplied to the newly assigned picture.
      avatarCropOwnerRef.current = mutationToken;

      void setGalleryImageAsAvatar
        .mutateAsync(image.id)
        .then((authoritativePersona) => {
          if (!isCurrentEditorSession(session)) return;
          if (mutationTokenRef.current !== mutationToken) return;
          adoptAuthoritativePersona(authoritativePersona, { adoptAvatar: true });
          toast.success(localizeUi("ui.personas.personagallerytab.personaAvatarUpdated"));
        })
        .catch((error: unknown) => {
          if (!isCurrentEditorSession(session)) return;
          if (mutationTokenRef.current === mutationToken) {
            avatarCropOwnerRef.current = authoritativeAvatarPathRef.current;
          }
          toast.error(
            formatFirstApiValidationIssue(
              error,
              localizeUi("ui.personas.personagallerytab.failedToUpdatePersonaAvatar"),
            ),
          );
        })
        .finally(() => finishMutation(mutationToken));
    },
    [
      adoptAuthoritativePersona,
      beginMutation,
      finishMutation,
      isCurrentEditorSession,
      localizeUi,
      personaId,
      setGalleryImageAsAvatar,
    ],
  );

  const handleDelete = async () => {
    if (!personaId) return;
    // Confirmation belongs to the currently loaded Persona epoch, not whichever
    // Persona happens to occupy this reused editor when the dialog later settles.
    const deletedPersonaId = personaId;
    const session = editorSessionRef.current;
    if (!(await confirmSoftDelete({ name: quotedName(rawPersona?.name) }))) {
      return;
    }

    // A programmatic navigation can replace the editor while confirmation waits.
    // Stale confirmations silently do nothing; only the original owner may acquire
    // Delete's immediate mutex and issue the destructive request.
    if (!isCurrentEditorSession(session) || loadedPersonaIdRef.current !== deletedPersonaId) return;
    const deleteToken = beginMutation("delete");
    if (!deleteToken) return;
    try {
      await deletePersona.mutateAsync(deletedPersonaId);
      toastMovedToRecentlyDeleted("persona", [deletedPersonaId], quotedName(rawPersona?.name));
      if (isCurrentEditorSession(session) && loadedPersonaIdRef.current === deletedPersonaId)
        leaveWithoutSaving(closeDetail);
    } catch (error) {
      if (!isCurrentEditorSession(session) || loadedPersonaIdRef.current !== deletedPersonaId) return;
      console.error("[PersonaEditor] Delete failed:", error);
      toast.error(formatFirstApiValidationIssue(error, localizeUi("ui.personas.personaeditor.failedToDeletePersona")));
    } finally {
      // A failure retains the editor and draft; success closes once above. An old
      // completion cannot clear a newer session's operation token.
      finishMutation(deleteToken);
    }
  };

  const getAvatarDataUrl = useCallback(async (src: string) => {
    if (src.startsWith("data:")) return src;

    const response = await fetch(src);
    if (!response.ok) {
      throw new Error("Failed to read persona avatar");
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

  const handleAddAsCharacter = useCallback(async () => {
    if (!formData) return;

    const characterName = formData.name.trim();
    if (!characterName) {
      toast.error(localizeUi("ui.personas.personaeditor.personaNeedsANameBeforeItCanBeAdded"));
      return;
    }

    try {
      const created = (await createCharacter.mutateAsync({
        comment: formData.comment ?? "",
        data: createCharacterDataFromPersona(formData),
      })) as { id?: string };

      const characterId = created?.id;
      if (!characterId) {
        throw new Error("Character was created without an id");
      }

      if (avatarPreview) {
        try {
          await uploadCharacterAvatar.mutateAsync({
            id: characterId,
            avatar: await getAvatarDataUrl(avatarPreview),
          });
        } catch (error) {
          console.warn("[PersonaEditor] Failed to copy avatar to added character:", error);
          toast.error(localizeUi("ui.personas.personaeditor.characterAddedButTheAvatarCouldNotBeCopied"));
          return;
        }
      }

      toast.success(localizeUi("ui.personas.personaeditor.addedValue1AsACharacter", { value1: characterName }));
    } catch (error) {
      console.error("[PersonaEditor] Failed to add persona as character:", error);
      toast.error(
        error instanceof Error ? error.message : localizeUi("ui.personas.personaeditor.failedToAddPersonaAsCharacter"),
      );
    }
  }, [avatarPreview, createCharacter, formData, getAvatarDataUrl, uploadCharacterAvatar, localizeUi]);

  const handleClose = useCallback(() => {
    // Read immediate refs so a local Back click cannot race a write or draft update.
    if (mutationTokenRef.current) return;
    closeDetail();
  }, [closeDetail]);

  // Unsaved edits survive a reload, as in the Character editor (user panel 3, PN2).
  useEditorSaveVersionShortcut(handleSaveVersion, mutationBusy, !personaId || !formData?.versioningEnabled);
  useEditorLeaveSave(`personaDetailId:${personaId}`, dirty, handleSave, mutationBusy, {
    ready: !!formData && !!baselineForm && loadedPersonaIdRef.current === personaId,
    name: formData?.name,
    get: () => (formData ? Object.fromEntries(changedFieldKeys.map((key) => [key, formData[key]] as const)) : null),
    restore: (value) => {
      if (!value || typeof value !== "object" || !formDataRef.current) return;
      for (const [key, kept] of Object.entries(value as Record<string, unknown>)) {
        if (!(key in formDataRef.current)) continue;
        updateField(key as keyof PersonaFormData, kept as PersonaFormData[keyof PersonaFormData]);
      }
    },
  });

  // Prof. Mari and the persona's fields, as in the Character editor: focused field, reveal and
  // working glow, the companion panel or sheet, and her change reviewed in the fields.
  const editorReady = !isLoading && !!formData;
  const { workingOffscreen, revealWorkingField } = useMariEditorFields(
    contentRef,
    personaId,
    editorReady,
    scrollToElement,
  );
  useMariCompanionEditor(contentRef, editorReady);
  // Her change lands on a saved persona and Undo restores that saved text. Fields the user took over
  // with Edit get the user's text back after her change lands, unsaved, for the user's own Save.
  const takenOverRef = useRef<{ personaId: string; values: Record<string, string> } | null>(null);
  useEffect(() => {
    takenOverRef.current = null;
  }, [personaId]);
  const mariReview = useMariFieldReview({
    entityId: personaId,
    current: (fieldId) => formFieldValue(formData, fieldId),
    touched: (fieldId) => dirty && formFieldValue(formData, fieldId) !== formFieldValue(baselineForm, fieldId),
    edit: (fieldId, text) => updateField(fieldId as keyof PersonaFormData, text as never),
    beforeKeep: async (takenOver) => {
      if (takenOver)
        takenOverRef.current = personaId
          ? {
              personaId,
              values: Object.fromEntries(
                takenOver.map((fieldId) => [fieldId, formFieldValue(formDataRef.current, fieldId)]),
              ),
            }
          : null;
      const draft = formDataRef.current;
      const baseline = baselineFormRef.current;
      if (!draft || !baseline || personaFieldsDifferingFromBaseline(draft, baseline).length === 0) return "clean";
      // Saving the open edits before a Mari change is kept is not a deliberate Save: the version stays.
      if (await savePersonaDraft(false)) return "saved";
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
    const mine = taken?.personaId === personaId ? taken.values : {};
    if (!personaId || Object.keys(mine).length === 0) return;
    const session = editorSessionRef.current;
    const fresh = (await refetchPersonas()).data?.find((persona) => persona.id === personaId);
    if (!fresh || !isCurrentEditorSession(session)) return;
    adoptAuthoritativePersona(fresh);
    for (const [fieldId, text] of Object.entries(mine)) updateField(fieldId as keyof PersonaFormData, text as never);
  });
  useEffect(() => {
    const review = mariReview.review;
    const wasBusy = reviewModeRef.current === "busy";
    reviewModeRef.current = review?.mode;
    // Her apply failed and the change waits again: the text captured for that Keep is stale.
    const taken = takenOverRef.current;
    if (wasBusy && review?.mode === "waiting" && review.fields.some((field) => field.entityId === taken?.personaId))
      takenOverRef.current = null;
    if (review?.mode !== "kept" || handledKeptRef.current === review.key) return;
    handledKeptRef.current = review.key;
    if (review.fields.some((field) => field.entityId === personaId)) void restoreTakenOver();
  }, [mariReview.review, personaId]);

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

  const saveDisabled = !dirty || mutationBusy;
  const saveLabel = localizeUi(saving ? "editor.save.saving" : "editor.save.action");
  const saveButtonClass = cn(
    "mari-editor-action mari-editor-action--primary mari-editor-action--save inline-flex",
    saveDisabled && "cursor-not-allowed opacity-50",
  );
  // Every persona action sits behind "…" so the section pills keep their room.
  const headerMenuItems: ContextMenuItem[] = [
    // The same order as the character editor and the row menus (row-menu-order.ts).
    {
      label: localizeUi("ui.personas.personaeditor.duplicatePersona"),
      icon: <Copy size="0.75rem" />,
      disabled: !personaId || duplicatePersona.isPending,
      onSelect: () => {
        if (!personaId) return;
        duplicatePersona.mutate(personaId, {
          onSuccess: (copy) => {
            toast.success(localizeUi("ui.personas.personaeditor.personaDuplicated"));
            // As in the character editor: the copy opens, so the next edit lands on it.
            if (copy?.id) useUIStore.getState().openPersonaDetail(copy.id);
          },
        });
      },
    },
    // The same card, filed under Characters (#10015, D4c).
    {
      label: localizeUi("ui.cards.move.toCharacters"),
      icon: <ArrowRightLeft size="0.75rem" />,
      disabled: !personaId || mutationBusy,
      onSelect: () => {
        if (personaId) void moveCard({ id: personaId, name: formData.name, from: "persona" });
      },
    },
    {
      label: localizeUi("ui.personas.personaeditor.addPersonaAsCharacter"),
      icon: <UserPlus size="0.75rem" />,
      disabled: createCharacter.isPending || uploadCharacterAvatar.isPending,
      onSelect: () => void handleAddAsCharacter(),
    },
    {
      label: localizeUi("ui.personas.personaeditor.exportPersona"),
      icon: <Upload size="0.75rem" />,
      onSelect: () => setExportDialogOpen(true),
    },
    {
      label: localizeUi("professorMari.handoff.ask"),
      icon: <MessageCircleQuestion size="0.75rem" />,
      disabled: !personaId,
      onSelect: () => {
        if (!personaId) return;
        requestProfessorMariOpen({
          destination: "omnibar",
          draft: localizeUi("professorMari.handoff.explainResourceDraft"),
          context: {
            source: "persona-editor",
            capability: "explain",
            resource: { kind: "persona", id: personaId, label: formData.name },
          },
        });
      },
    },
    {
      label: localizeUi("ui.personas.personaeditor.deletePersona"),
      icon: <Trash2 size="0.75rem" />,
      destructive: true,
      disabled: mutationBusy,
      onSelect: () => void handleDelete(),
    },
  ];

  // ── UI overhaul: only the sections and card fields this persona uses ──
  const overhaulSectionInUse: Record<TabId, boolean> = {
    metadata: true,
    card: true,
    convo:
      overhaulHasText(formData.aboutMe) || overhaulHasText(formData.convoDisplayName) || formData.convoBehavior != null,
    lorebook: true,
    images: !!formData.characterSheetImageId,
    colors:
      overhaulHasText(formData.nameColor) ||
      overhaulHasText(formData.dialogueColor) ||
      overhaulHasText(formData.boxColor),
    rpstats: Boolean(
      formData.personaStats?.enabled ||
      formData.personaStats?.rpgStats?.enabled ||
      formData.trackerCustomFieldDefaults?.length,
    ),
    stats: formData.personaStats?.classic != null || Object.keys(formData.personaStats?.rulesetSheets ?? {}).length > 0,
  };
  const showSection = (id: TabId) => !overhaulActive || overhaulSectionInUse[id] || overhaulAddedSections.includes(id);
  const overhaulCardFieldInUse: Record<string, boolean> = {
    summary: overhaulHasText(formData.summary),
    mes_example: overhaulHasText(formData.mes_example),
    personality: overhaulHasText(formData.personality),
    backstory: overhaulHasText(formData.backstory),
    // Image tags live on the Appearance field's second tab, so they keep it shown too.
    appearance: overhaulHasText(formData.appearance) || overhaulHasText(formData.imageAppearance),
    wardrobe: formData.wardrobe.items.length > 0,
    scenario: overhaulHasText(formData.scenario),
    publicFace: overhaulHasText(formData.publicFace),
  };
  const overhaulVisibleFields = new Set<string>(
    OVERHAUL_OPTIONAL_CARD_FIELDS.map((field) => field.id).filter(
      (id) => overhaulCardFieldInUse[id] || overhaulAddedFields.includes(id),
    ),
  );
  const addOverhaulField = (id: string) => {
    setOverhaulAddedFields((prev) => (prev.includes(id) ? prev : [...prev, id]));
    window.setTimeout(() => {
      const anchor = document.getElementById(
        PERSONA_CARD_SECTIONS.find((section) => "field" in section && section.field === id)?.id ?? `persona-card-${id}`,
      );
      anchor?.scrollIntoView({ behavior: scrollBehavior(), block: "center" });
      anchor?.querySelector<HTMLTextAreaElement>("textarea")?.focus({ preventScroll: true });
    }, 60);
  };
  const addOverhaulSection = (id: string) => {
    setOverhaulAddedSections((prev) => (prev.includes(id) ? prev : [...prev, id]));
    window.setTimeout(() => scrollToSection(id as TabId), 60);
  };
  const overhaulHead = overhaulActive ? (
    <OvEditorHead
      section="personas"
      sectionLabel="Personas"
      onBack={() => openLibrarySection("personas")}
      title={formData.name}
      onTitleChange={(value) => updateField("name", value)}
      titlePlaceholder={localizeUi("ui.personas.personaeditor.personaName")}
      meta={<CardTokenTotal kind="persona" data={formData as unknown as Record<string, unknown>} />}
      save={{
        dirty,
        onSave: handleSave,
        disabled: saveDisabled,
        version: formData.versioningEnabled
          ? saveVersionLabels(formData.personaVersion, handleSaveVersion, mutationBusy)
          : undefined,
      }}
      menu={headerMenuItems.map((item) => ({
        label: item.label,
        icon: item.icon,
        disabled: item.disabled,
        danger: item.destructive,
        onSelect: item.onSelect,
      }))}
    />
  ) : null;
  const overhaulRail = overhaulActive ? (
    <EditorRail
      avatarUrl={avatarPreview}
      avatarStyle={getAvatarCropStyle(formData.avatarCrop)}
      placeholderIcon={User}
      onReplaceAvatar={() => {
        if (!mutationBusy) fileInputRef.current?.click();
      }}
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
              onClick={() => {
                if (!mutationBusy) setAvatarGeneratorOpen(true);
              }}
            >
              <ImageGenerateIcon size={12} aria-hidden="true" />
              {localizeUi("ui.overhaul.generate", { defaultValue: "Generate" })}
            </button>
          ) : null}
        </>
      }
      subtitle={formData.comment}
      onSubtitleChange={(value) => updateField("comment", value)}
      subtitlePlaceholder={localizeUi("ui.personas.personaeditor.titleCommentEGModernAuVersion")}
      byline={
        <>
          {formData.creator
            ? localizeUi("ui.personas.personaeditor.byValue1", { value1: formData.creator })
            : localizeUi("ui.personas.personaeditor.noCreator")}
          {localizeUi("ui.personas.personaeditor.v_0286fbd")}
          {formData.personaVersion || "1.0"}
        </>
      }
      tags={formData.tags}
      tagSuggestions={personaLibraryTags}
      onAddTag={(value) => updateField("tags", appendNewTags(formData.tags, value))}
      onRemoveTag={(tag) =>
        updateField(
          "tags",
          formData.tags.filter((item) => item !== tag),
        )
      }
      assist={
        personaId ? (
          <MariContextChip
            entryPoint="persona-editor"
            surface="character-editor"
            resource={{ kind: "persona", id: personaId, label: formData.name }}
            field="description"
            value={formData.description ?? ""}
            subject={formData.name || "my persona"}
            className="ov-mari-assist"
          />
        ) : null
      }
      sectionsTitle={localizeUi("ui.overhaul.onThisPersona", { defaultValue: "On this persona" })}
      sections={OVERHAUL_TAB_ORDER.filter((tab) => showSection(tab.id)).map((tab) => ({
        id: tab.id,
        label: OVERHAUL_SECTION_LABELS[tab.id],
        children:
          tab.id === "card"
            ? [
                { id: "persona-card-description", label: "Description" },
                ...OVERHAUL_OPTIONAL_CARD_FIELDS.filter((field) => overhaulVisibleFields.has(field.id)).map(
                  (field) => ({
                    id:
                      PERSONA_CARD_SECTIONS.find((section) => "field" in section && section.field === field.id)?.id ??
                      `persona-card-${field.id}`,
                    label: field.label,
                  }),
                ),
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
      <PersonaMetadataTab
        personaId={personaId}
        formData={formData}
        updateField={updateField}
        avatarPreview={avatarPreview}
        onSelectAvatar={() => {
          if (!mutationBusy) fileInputRef.current?.click();
        }}
        onRemoveAvatar={() => void handleAvatarRemove()}
        onEditAvatar={canEditAvatar(avatarPreview) && personaId ? () => void openAvatarEditor() : undefined}
        avatarEditPreparing={prepareAvatarEdit.isPending}
        onOpenGallery={personaId ? () => scrollToSection("gallery") : undefined}
        onGenerateAvatar={() => {
          if (!mutationBusy) setAvatarGeneratorOpen(true);
        }}
        imageGenerationAvailable={imageGenerationAvailable}
        avatarUploading={avatarUploading}
        avatarRemoving={
          mutationKind === "remove-avatar" && removeAvatar.isPending && removeAvatar.variables === personaId
        }
        hasUnsavedChanges={dirty}
        avatarMutationBusy={mutationBusy}
        compact={overhaulActive}
      />
    </section>
  );
  return (
    <div
      className="mari-editor-shell mari-editor-legacy-bridge flex flex-1 flex-col overflow-hidden"
      data-card-editor={personaId ?? undefined}
    >
      <CardExportDialog
        kind="persona"
        open={exportDialogOpen}
        cardId={personaId}
        extraNotices={
          // The file is made from the saved persona: unsaved edits (a new avatar crop) are not in it.
          dirty
            ? [
                {
                  id: "unsaved",
                  text: localizeUi("ui.personas.personaeditor.exportUnsavedNotice"),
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
      {avatarEditImage && avatarEditImage.ownerId === personaId && (
        <EntityAvatarLightbox
          key={`${personaId}-${avatarEditImage.image.id}`}
          owner={{ kind: "persona", id: personaId! }}
          image={avatarEditImage.image}
          onUseAvatar={handleGeneratedAvatar}
          onClose={() => setAvatarEditImage((current) => (current === avatarEditImage ? null : current))}
        />
      )}
      <AvatarGenerationModal
        open={avatarGeneratorOpen}
        title={localizeUi("ui.personas.personaeditor.generatePersonaAvatar")}
        entityName={formData.name}
        defaultAppearance={personaImageAppearanceGeneratorSeed(
          formData,
          formData.appearance || formData.description || formData.personality,
        )}
        negativeTags={formData.imageAppearanceEnabled ? formData.imageNegativeTags.trim() : ""}
        defaultAvatarUrl={avatarPreview}
        characterSheet={characterSheet}
        referenceGallery={{ kind: "persona", id: personaId }}
        saveToGallery={personaId ? keepGeneratedInGallery : undefined}
        onClose={() => setAvatarGeneratorOpen(false)}
        onUseAvatar={handleGeneratedAvatar}
      />
      <AvatarGenerationModal
        open={characterSheetGeneratorOpen}
        mode="character-sheet"
        title={localizeUi("ui.characters.charactersheet.createTitle")}
        entityName={formData.name || localizeUi("ui.characters.charactersheet.characterFallback")}
        defaultAppearance={personaImageAppearanceGeneratorSeed(
          formData,
          formData.appearance || formData.description || formData.personality,
        )}
        defaultAvatarUrl={avatarPreview}
        referenceGallery={{ kind: "persona", id: personaId }}
        saveToGallery={personaId ? keepGeneratedInGallery : undefined}
        neutralFullBodyReferenceUrl={characterSheetSprites?.find((sprite) => sprite.expression === "full_neutral")?.url}
        onClose={() => setCharacterSheetGeneratorOpen(false)}
        onUseAvatar={handleGeneratedCharacterSheet}
      />
      <AvatarGenerationModal
        open={galleryCreateOpen}
        title={localizeUi("ui.characters.charactersheet.createWithAi")}
        entityName={formData.name || localizeUi("ui.characters.charactersheet.characterFallback")}
        galleryCreate={{
          seeds: galleryCreateSeeds(
            personaImageAppearanceGeneratorSeed(
              formData,
              formData.appearance || formData.description || formData.personality,
            ),
            formData.scenario,
            formData.name,
          ),
          onSave: handleGalleryCreation,
        }}
        defaultAvatarUrl={avatarPreview}
        characterSheet={characterSheet}
        referenceGallery={{ kind: "persona", id: personaId }}
        saveToGallery={personaId ? keepGeneratedInGallery : undefined}
        neutralFullBodyReferenceUrl={characterSheetSprites?.find((sprite) => sprite.expression === "full_neutral")?.url}
        onClose={() => setGalleryCreateOpen(false)}
        onUseAvatar={handleGeneratedCharacterSheet}
      />

      <CardEditor
        variant="persona"
        onBack={handleClose}
        busy={mutationBusy}
        name={formData.name}
        onNameChange={(value) => updateField("name", value)}
        comment={formData.comment}
        onCommentChange={(value) => updateField("comment", value)}
        creator={formData.creator}
        version={formData.personaVersion}
        avatarUrl={avatarPreview}
        avatarCropStyle={getAvatarCropStyle(formData.avatarCrop)}
        avatarActions={
          <EditorAvatarTileActions
            generationAvailable={imageGenerationAvailable}
            onGenerate={() => {
              if (!mutationBusy) setAvatarGeneratorOpen(true);
            }}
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
        wrapContent={(content) => <MariFieldReviewProvider value={mariReview.value}>{content}</MariFieldReviewProvider>}
        menuItems={overhaulActive ? undefined : headerMenuItems}
        hideHeader={overhaulActive}
        wrapBody={(body) =>
          overhaulActive ? (
            <div className="ov-edpage">
              {overhaulHead}
              <div className="ov-ed">
                {overhaulRail}
                {body}
                <CardInspector
                  kind="persona"
                  ownerId={personaId}
                  name={formData.name}
                  avatarUrl={avatarPreview}
                  avatarStyle={getAvatarCropStyle(formData.avatarCrop)}
                  data={formData as unknown as Record<string, unknown>}
                  versions={
                    <PersonaVersionHistoryPanel
                      personaId={personaId}
                      currentData={formData}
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
        {/* Classic: Details first. New layout: Details last, in the DOM too, so Tab follows what shows (QC panel 7, p7-03). */}
        {overhaulActive ? null : metadataSection}
        <section data-editor-section="card">
          <PersonaCardTab
            avatarPreview={avatarPreview}
            wardrobeJumps={wardrobeJumps.wardrobe}
            formData={formData}
            updateField={updateField}
            overhaul={overhaulActive ? { visible: overhaulVisibleFields, onAdd: addOverhaulField } : undefined}
          />
        </section>
        {showSection("convo") && (
          <section data-editor-section="convo">
            <PersonaConvoTab
              key={personaId ?? "new-persona"}
              personaId={personaId}
              formData={formData}
              updateField={updateField}
            />
          </section>
        )}
        {showSection("lorebook") && (
          <LazyEditorSection key={`lorebook:${personaId}`} id="lorebook">
            {personaId && <PersonaLorebookTab personaId={personaId} personaName={formData.name} />}
          </LazyEditorSection>
        )}
        {showSection("images") && (
          <section data-editor-section="images">
            {personaId && (
              <CardImagesTab
                variant="persona"
                entityKey={personaId}
                onJump={scrollToSection}
                onOpenAppearance={() => {
                  // The overhaul hides an empty Appearance until it is added; adding it also scrolls there.
                  if (overhaulActive) return addOverhaulField("appearance");
                  const appearance = document.getElementById("persona-card-appearance");
                  if (appearance) scrollToElement(appearance);
                }}
                sheet={
                  <PersonaCharacterSheetSection
                    personaId={personaId}
                    personaName={formData.name ?? ""}
                    characterSheetImageId={formData.characterSheetImageId}
                    useAsReference={formData.useCharacterSheetAsReference}
                    updateField={updateField}
                    onCreateCharacterSheet={() => setGalleryCreateOpen(true)}
                  />
                }
                sprites={
                  <PersonaSpritesTab
                    personaId={personaId}
                    personaName={formData.name}
                    // The same look the avatar generator starts from (the image appearance when it is on).
                    defaultAppearance={personaImageAppearanceGeneratorSeed(
                      formData,
                      formData.appearance || formData.description || formData.personality,
                    )}
                    defaultAvatarUrl={avatarPreview}
                    characterSheetImageId={formData.characterSheetImageId}
                    characterSheetIsReference={formData.useCharacterSheetAsReference}
                    wardrobe={wardrobeJumps.sprites(formData.wardrobe.items)}
                  />
                }
                gallery={
                  <PersonaGalleryTab
                    personaId={personaId}
                    personaName={formData.name}
                    onCreateCharacterSheet={() => setGalleryCreateOpen(true)}
                    editorBusy={mutationBusy}
                    galleryAvatarPending={mutationKind === "gallery-avatar"}
                    onSetAvatar={handleSetGalleryAvatar}
                  />
                }
              />
            )}
          </section>
        )}
        {showSection("colors") && (
          <section data-editor-section="colors">
            <PersonaColorsTab
              personaId={personaId}
              formData={formData}
              updateField={updateField}
              avatarUrl={avatarPreview}
            />
          </section>
        )}
        {overhaulActive && showSection("rpstats") && (
          <section data-editor-section="rpstats">
            <PersonaStatsTab
              formData={formData}
              updateField={updateField}
              personaId={personaId}
              avatarUrl={avatarPreview}
              overhaul
              part="roleplay"
            />
          </section>
        )}
        {showSection("stats") && (
          <section data-editor-section="stats">
            <PersonaStatsTab
              formData={formData}
              updateField={updateField}
              personaId={personaId}
              avatarUrl={avatarPreview}
              overhaul={overhaulActive}
              part={overhaulActive ? "game" : undefined}
            />
          </section>
        )}
        {overhaulActive ? metadataSection : null}
      </CardEditor>
    </div>
  );
}

// ── Persona Sprites Tab ──

const DEFAULT_EXPRESSIONS = [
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

function PersonaSpritesTab({
  personaId,
  personaName,
  defaultAppearance,
  defaultAvatarUrl,
  characterSheetImageId,
  characterSheetIsReference,
  wardrobe,
}: {
  personaId: string;
  personaName?: string;
  defaultAppearance?: string;
  defaultAvatarUrl?: string | null;
  characterSheetImageId?: string | null;
  characterSheetIsReference?: boolean;
  /** Wardrobe badges on folders and the wardrobe's "Show folder" request (#10095). */
  wardrobe?: SpriteLibraryWardrobe;
}) {
  const { t: localizeUi } = useUiTranslation();
  type SpriteCategory = "expressions" | "full-body" | "clips";
  const characterSheetUrl = useCharacterSheetImageUrl("persona", personaId, characterSheetImageId);

  const { data: sprites, isLoading } = useCharacterSprites(personaId);
  const { data: spriteCapabilities } = useSpriteCapabilities();
  const uploadSprite = useUploadSprite();
  const importFolder = useImportSpriteFolder();
  const deleteSprite = useDeleteSprite();
  const exportSprites = useExportSprites();
  const cleanupSavedSprites = useCleanupSavedSprites();
  const restoreSpriteCleanupBackup = useRestoreSpriteCleanupBackup();
  const queryClient = useQueryClient();
  const [category, setCategory] = useTabPlace<SpriteCategory>(
    tabPlaceKey("persona", personaId),
    "spriteCategory",
    "expressions",
  );
  const [newExpression, setNewExpression] = useState("");
  const [uploading, setUploading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [cleaningSprites, setCleaningSprites] = useState(false);
  const [savedCleanupStrength, setSavedCleanupStrength] = useState(35);
  const [restoringCleanup, setRestoringCleanup] = useState(false);
  const [lastCleanupBackupId, setLastCleanupBackupId] = useState<string | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [framingSprite, setFramingSprite] = useState<SpriteInfo | null>(null);
  const [savingFrame, setSavingFrame] = useState(false);
  const [wandCleanupSprite, setWandCleanupSprite] = useState<SpriteInfo | null>(null);
  const [savingWandCleanup, setSavingWandCleanup] = useState(false);
  const [deleteSpriteRequest, setDeleteSpriteRequest] = useState<SpriteInfo | null>(null);
  const [movingExpression, setMovingExpression] = useState<string | null>(null);
  const [deletingSprites, setDeletingSprites] = useState<"single" | "all" | null>(null);
  const [folderProgress, setFolderProgress] = useState<{ done: number; total: number } | null>(null);
  // The generator's run lives at the app root, so leaving this tab mid-run doesn't stop it (SpriteGeneratorHost).
  const spriteGenKey = `persona:${personaId}`;
  const spriteGenOpen = useSpriteGeneratorOpen(spriteGenKey);
  const spriteLibraryRef = useSpriteLibraryReturn<HTMLDivElement>(spriteGenOpen);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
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
  const library = useSpriteLibrary(personaId, categorySprites, category === "full-body" ? "full-body" : "expressions");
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
  const movingSprite = categorySprites.find((sprite) => sprite.expression === movingExpression);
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
    <div className="inline-flex rounded-xl bg-[var(--secondary)] p-1 ring-1 ring-[var(--border)]">
      {[
        { id: "expressions" as const, label: "Facial Expressions" },
        { id: "full-body" as const, label: "Full-body" },
        { id: "clips" as const, label: "Clips" },
      ].map((tab) => (
        <button
          key={tab.id}
          type="button"
          onClick={() => {
            setCategory(tab.id);
            // A tab the user picks wins over a folder jump still waiting for its sprites.
            wardrobe?.onCancelFocus?.();
          }}
          aria-pressed={category === tab.id}
          className={cn(
            "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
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

  const normalizeExpressionForCategory = (raw: string) => {
    return normalizeSpriteExpressionLabel(raw, { fullBody: category === "full-body" });
  };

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
    const expression = pendingExpressionRef.current || normalizeExpressionForCategory(newExpression);
    if (!expression) return;

    setUploading(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await uploadSprite.mutateAsync({
          characterId: personaId,
          expression,
          image: reader.result as string,
          ...(!pendingReplaceRef.current ? { folderId: null } : {}),
        });
        setNewExpression("");
        pendingExpressionRef.current = "";
      } catch (error) {
        toast.error(error instanceof Error ? error.message : String(error));
      } finally {
        setUploading(false);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  /** Open the sprite picker unless another single-file upload is already running. */
  const startUpload = (expression: string, replace = false) => {
    if (uploading || !expression) return;
    pendingExpressionRef.current = expression;
    pendingReplaceRef.current = replace;
    fileInputRef.current?.click();
  };

  const handleFolderUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    try {
      const result = await importFolder.mutateAsync({
        characterId: personaId,
        files: Array.from(files),
        folderId: null,
        preserveFolders: true,
        fullBody: category === "full-body",
        onProgress: setFolderProgress,
        nameHints: personaName ? [personaName] : [],
      });
      const notify =
        result.imported === 0
          ? result.failed
            ? toast.error
            : toast.warning
          : result.failed || result.catalogIgnored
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
              result.catalogIgnored && localizeUi("sprites.library.catalogIgnored"),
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
    e.target.value = "";
  };

  const handleDeleteSingleSprite = useCallback(async () => {
    if (!deleteSpriteRequest) return;
    setDeletingSprites("single");
    try {
      await deleteSprite.mutateAsync({ characterId: personaId, expression: deleteSpriteRequest.expression });
      setDeleteSpriteRequest(null);
    } finally {
      setDeletingSprites(null);
    }
  }, [deleteSprite, deleteSpriteRequest, personaId]);

  const handleDeleteVisibleSprites = useCallback(async () => {
    if (categorySprites.length === 0) return;
    setDeletingSprites("all");
    try {
      for (const sprite of categorySprites) {
        await deleteSprite.mutateAsync({ characterId: personaId, expression: sprite.expression });
      }
      setDeleteSpriteRequest(null);
    } finally {
      setDeletingSprites(null);
    }
  }, [deleteSprite, personaId, categorySprites]);

  const handleExportSprites = useCallback(
    async (spritesToExport: SpriteInfo[], modeLabel: "visible" | "all") => {
      if (spritesToExport.length === 0) return;

      setExporting(true);

      try {
        const scopeLabel =
          modeLabel === "all" ? "sprites" : category === "full-body" ? "full-body-sprites" : "expressions";
        const folderName = sanitizeSpriteExportFolderName(`${personaName || "persona"}-${scopeLabel}`, "sprites");
        const saveStatus = await exportSprites.mutateAsync({
          characterId: personaId,
          expressions: spritesToExport.map((sprite) => sprite.expression),
          folderName,
        });
        if (saveStatus === "saved")
          toast.success(
            modeLabel === "all"
              ? localizeUi("ui.personas.personaspritestab.exportedValue1SpriteValue2AsAFolder", {
                  value1: spritesToExport.length,
                  value2: spritesToExport.length === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
                })
              : localizeUi("ui.personas.personaspritestab.exportedValue1Value2SpriteValue3AsAFolder", {
                  value1: spritesToExport.length,
                  value2:
                    category === "full-body"
                      ? localizeUi("ui.personas.personaspritestab.fullBody_0fbbc4a")
                      : localizeUi("ui.personas.personaspritestab.expression"),
                  value3: spritesToExport.length === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
                }),
          );
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : localizeUi("ui.personas.personaspritestab.noSpritesWereExportedPleaseTryAgain"),
        );
      } finally {
        setExporting(false);
      }
    },
    [category, exportSprites, personaId, personaName, localizeUi],
  );

  const handleCleanVisibleSprites = useCallback(async () => {
    const cleanupSprites = library.selected.length
      ? visibleSprites.filter((sprite) => library.selected.includes(sprite.expression))
      : visibleSprites;
    if (cleanupSprites.length === 0) return;

    const modeLabel = category === "full-body" ? "full-body" : "expression";
    if (
      !(await showConfirmDialog({
        title: localizeUi("ui.personas.personaspritestab.cleanSpriteBackgrounds"),
        message: localizeUi("ui.personas.personaspritestab.cleanBackgroundsOnValue1SavedValue2SpriteValue3At", {
          value1: cleanupSprites.length,
          value2: modeLabel,
          value3: cleanupSprites.length === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
          value4: savedCleanupStrength,
        }),
        confirmLabel: localizeUi("ui.personas.personaspritestab.clean"),
      }))
    ) {
      return;
    }

    setCleaningSprites(true);
    try {
      const result = await cleanupSavedSprites.mutateAsync({
        characterId: personaId,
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
          localizeUi("ui.personas.personaspritestab.cleanedValue1SavedSpriteValue2Value3", {
            value1: result.processed,
            value2: result.processed === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
            value3: engineDetails,
          }),
        );
      }
      if (result.failed.length > 0) {
        toast.warning(
          localizeUi("ui.personas.personaspritestab.value1SpriteValue2CouldNotBeCleaned", {
            value1: result.failed.length,
            value2: result.failed.length === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
          }),
        );
      }
    } catch (err: any) {
      toast.error(err?.message || localizeUi("ui.personas.personaspritestab.failedToCleanSavedSprites"));
    } finally {
      setCleaningSprites(false);
    }
  }, [library.selected, category, cleanupSavedSprites, personaId, savedCleanupStrength, visibleSprites, localizeUi]);

  const handleRestoreLastCleanup = useCallback(async () => {
    if (!lastCleanupBackupId) return;
    setRestoringCleanup(true);
    try {
      const result = await restoreSpriteCleanupBackup.mutateAsync({
        characterId: personaId,
        backupId: lastCleanupBackupId,
      });
      if (result.restored > 0) {
        toast.success(
          localizeUi("ui.personas.personaspritestab.restoredValue1SpriteValue2FromTheCleanupBackup", {
            value1: result.restored,
            value2: result.restored === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
          }),
        );
      }
      if (result.failed.length > 0) {
        toast.warning(
          localizeUi("ui.personas.personaspritestab.value1SpriteValue2CouldNotBeRestored", {
            value1: result.failed.length,
            value2: result.failed.length === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
          }),
        );
      } else {
        setLastCleanupBackupId(null);
      }
    } catch (err: any) {
      toast.error(err?.message || localizeUi("ui.personas.personaspritestab.failedToRestoreSpriteCleanupBackup"));
    } finally {
      setRestoringCleanup(false);
    }
  }, [lastCleanupBackupId, personaId, restoreSpriteCleanupBackup, localizeUi]);

  const handleApplySpriteFrame = useCallback(
    async (croppedDataUrl: string) => {
      if (!framingSprite) return;

      setSavingFrame(true);
      try {
        await uploadSprite.mutateAsync({
          characterId: personaId,
          expression: framingSprite.expression,
          image: croppedDataUrl,
        });
        toast.success(
          localizeUi("ui.personas.personaspritestab.framedValue1Sprite", {
            value1: displayExpression(framingSprite.expression),
          }),
        );
        setFramingSprite(null);
      } finally {
        setSavingFrame(false);
      }
    },
    [displayExpression, framingSprite, personaId, uploadSprite, localizeUi],
  );

  const handleApplyWandCleanup = useCallback(
    async (cleanedDataUrl: string) => {
      if (!wandCleanupSprite) return;

      setSavingWandCleanup(true);
      try {
        await uploadSprite.mutateAsync({
          characterId: personaId,
          expression: wandCleanupSprite.expression,
          image: cleanedDataUrl,
        });
        toast.success(
          localizeUi("ui.personas.personaspritestab.cleanedValue1Sprite", {
            value1: displayExpression(wandCleanupSprite.expression),
          }),
        );
        setWandCleanupSprite(null);
      } finally {
        setSavingWandCleanup(false);
      }
    },
    [displayExpression, personaId, uploadSprite, wandCleanupSprite, localizeUi],
  );

  if (category === "clips") {
    return (
      <div className="space-y-6">
        <SectionHeader
          title={localizeUi("ui.personas.personaspritestab.personaSprites")}
          subtitle={localizeUi("ui.personas.personaspritestab.uploadVnStyleSpritesAndVideoCallClipsFor")}
          helpText={PERSONA_SPRITES_HELP}
        />

        {categoryTabs}

        <PersonaCallClipsGallery personaId={personaId} personaName={personaName} />
      </div>
    );
  }

  const spriteGenProps: SpriteGeneratorProps = {
    entityId: personaId,
    entityName: personaName,
    referenceGallery: { kind: "persona", id: personaId },
    initialSpriteType: category === "full-body" ? "full-body" : "expressions",
    existingExpressionSprites: portraitExpressionSprites,
    defaultAppearance: defaultAppearance,
    defaultAvatarUrl: defaultAvatarUrl,
    characterSheetUrl: characterSheetUrl,
    characterSheetIsReference,
    onSpritesGenerated: () => {
      queryClient.invalidateQueries({ queryKey: spriteKeys.list(personaId) });
    },
  };

  if (spriteGenOpen) {
    // The generator is a page of the Sprites tab: it takes the library's place until it is saved or left.
    return (
      <div className="space-y-6">
        <SectionHeader
          title={localizeUi("ui.personas.personaspritestab.personaSprites")}
          subtitle={localizeUi("ui.personas.personaspritestab.uploadVnStyleSpritesForYourPersonaTheseAre")}
          helpText={PERSONA_SPRITES_HELP}
        />
        <SpriteGeneratorSlot sessionKey={spriteGenKey} {...spriteGenProps} />
      </div>
    );
  }

  return (
    <div ref={spriteLibraryRef} className="space-y-6">
      <SectionHeader
        title={localizeUi("ui.personas.personaspritestab.personaSprites")}
        subtitle={localizeUi("ui.personas.personaspritestab.uploadVnStyleSpritesForYourPersonaTheseAre")}
        helpText={PERSONA_SPRITES_HELP}
      />

      {categoryTabs}

      <SpriteLibraryShell library={library}>
        <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleUpload} />
        <input
          ref={folderInputRef}
          type="file"
          accept="image/*"
          multiple
          webkitdirectory=""
          className="hidden"
          onChange={handleFolderUpload}
        />

        {/* Upload new expression */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 space-y-3">
          <div className="flex flex-col gap-3 @lg:flex-row @lg:items-center @lg:justify-between">
            <h4 className="text-xs font-semibold flex shrink-0 items-center gap-1.5 whitespace-nowrap">
              <Upload size="0.8125rem" className="text-[var(--primary)]" />
              {localizeUi("ui.personas.personaspritestab.addSprite")}
            </h4>
            <div className="flex flex-wrap items-center gap-2 @lg:justify-end">
              <button
                type="button"
                onClick={() => openSpriteGenerator(spriteGenKey, spriteGenProps)}
                disabled={spriteGenerationUnavailable}
                className="mari-chrome-accent-surface mari-accent-animated flex min-w-0 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-center text-[0.6875rem] font-medium leading-tight transition-all disabled:cursor-not-allowed disabled:opacity-40 max-md:flex-1 max-md:basis-[calc(50%-0.25rem)] max-md:px-2.5"
                title={
                  spriteGenerationUnavailable
                    ? spriteGenerationReason
                    : localizeUi("ui.personas.personaspritestab.generateSpritesUsingAiImageGeneration")
                }
              >
                <ImageGenerateIcon size="0.8125rem" />
                {localizeUi("ui.personas.personaspritestab.generateSprite")}
              </button>
              <button
                type="button"
                onClick={() => folderInputRef.current?.click()}
                disabled={!!folderProgress}
                className="flex min-w-0 items-center justify-center gap-1.5 rounded-lg bg-[var(--secondary)] px-3 py-1.5 text-center text-[0.6875rem] font-medium leading-tight text-[var(--muted-foreground)] ring-1 ring-[var(--border)] transition-all hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:opacity-40 max-md:flex-1 max-md:basis-[calc(50%-0.25rem)] max-md:px-2.5"
                title={localizeUi("ui.personas.personaspritestab.selectAFolderOfPngs")}
              >
                <FolderOpen size="0.8125rem" />
                {localizeUi("ui.personas.personaspritestab.uploadFolder")}
              </button>
              <button
                type="button"
                onClick={() => void handleCleanVisibleSprites()}
                disabled={cleaningSprites || backgroundCleanupUnavailable || visibleSprites.length === 0}
                className="flex min-w-0 items-center justify-center gap-1.5 rounded-lg bg-[var(--secondary)] px-3 py-1.5 text-center text-[0.6875rem] font-medium leading-tight text-[var(--muted-foreground)] ring-1 ring-[var(--border)] transition-all hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:opacity-40 max-md:flex-1 max-md:basis-[calc(50%-0.25rem)] max-md:px-2.5"
                title={
                  backgroundCleanupUnavailable
                    ? backgroundCleanupReason
                    : localizeUi("ui.personas.personaspritestab.cleanBackgroundsOnTheCurrentlyVisibleSavedSprites")
                }
              >
                {cleaningSprites ? <Spinner size="sm" /> : <Eraser size="0.8125rem" />}
                {cleaningSprites
                  ? localizeUi("ui.personas.personaspritestab.cleaning")
                  : localizeUi("ui.personas.personaspritestab.cleanBackgrounds")}
              </button>
              <div className="relative max-md:flex-1 max-md:basis-[calc(50%-0.25rem)]">
                <button
                  type="button"
                  onClick={() => setExportMenuOpen((open) => !open)}
                  disabled={exporting || allSprites.length === 0}
                  className="flex w-full min-w-0 items-center justify-center gap-1.5 rounded-lg bg-[var(--secondary)] px-3 py-1.5 text-center text-[0.6875rem] font-medium leading-tight text-[var(--muted-foreground)] ring-1 ring-[var(--border)] transition-all hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:opacity-40 max-md:px-2.5"
                  title={localizeUi("ui.personas.personaspritestab.chooseWhichSavedSpritesToExport")}
                >
                  <ImageDown size="0.8125rem" />
                  {exporting
                    ? localizeUi("ui.personas.personaspritestab.exporting")
                    : localizeUi("ui.personas.personaspritestab.export")}
                </button>
                {exportMenuOpen && !exporting && (
                  <div className="absolute right-0 top-[calc(100%+0.35rem)] z-30 min-w-44 rounded-lg border border-[var(--border)] bg-[var(--card)] p-1 text-xs shadow-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setExportMenuOpen(false);
                        void handleExportSprites(
                          library.selected.length
                            ? visibleSprites.filter((sprite) => library.selected.includes(sprite.expression))
                            : visibleSprites,
                          "visible",
                        );
                      }}
                      disabled={visibleSprites.length === 0}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[var(--foreground)] transition-colors hover:bg-[var(--secondary)] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ImageDown size="0.75rem" />
                      {localizeUi(
                        library.selected.length ? "sprites.library.exportSelected" : "sprites.library.exportView",
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setExportMenuOpen(false);
                        void handleExportSprites(allSprites, "all");
                      }}
                      disabled={allSprites.length === 0}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[var(--foreground)] transition-colors hover:bg-[var(--secondary)] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ImageDown size="0.75rem" />
                      {localizeUi("ui.personas.personaspritestab.allSprites")}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-[var(--secondary)]/60 px-3 py-2">
            <span className="text-[0.6875rem] font-medium text-[var(--foreground)]">
              {localizeUi("ui.personas.personaspritestab.cleanupStrength")}
            </span>
            <span className="text-[0.625rem] text-[var(--muted-foreground)]">
              {localizeUi("ui.personas.personaspritestab.soft")}
            </span>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={savedCleanupStrength}
              onChange={(e) => setSavedCleanupStrength(Number(e.target.value))}
              disabled={cleaningSprites}
              className="min-w-40 flex-1 accent-[var(--primary)] disabled:opacity-50"
            />
            <span className="text-[0.625rem] text-[var(--muted-foreground)]">
              {localizeUi("ui.personas.personaspritestab.aggressive")}
            </span>
            <span className="w-8 text-right text-[0.6875rem] tabular-nums text-[var(--muted-foreground)]">
              {savedCleanupStrength}
            </span>
          </div>

          {folderProgress && (
            <div className="flex items-center gap-2 rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs text-[var(--muted-foreground)]">
              <Spinner size="sm" className="text-[var(--primary)]" />
              {localizeUi("ui.noodle.noodleprofilesurface.uploading_de27240")} {folderProgress.done}/
              {folderProgress.total} {localizeUi("ui.personas.personaspritestab.sprites")}
            </div>
          )}
          {cleaningSprites && (
            <div className="flex items-center gap-2 rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs text-[var(--muted-foreground)]">
              <Spinner size="sm" className="text-[var(--primary)]" />
              {localizeUi("ui.personas.personaspritestab.applyingAutomaticMatteCleanupToSavedSprites")}
            </div>
          )}
          {lastCleanupBackupId && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs text-[var(--muted-foreground)]">
              <span>{localizeUi("ui.personas.personaspritestab.lastCleanupHasARestorePoint")}</span>
              <button
                type="button"
                onClick={() => void handleRestoreLastCleanup()}
                disabled={restoringCleanup}
                className="flex items-center gap-1.5 rounded-md bg-[var(--card)] px-2.5 py-1 text-[0.6875rem] font-medium text-[var(--foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] disabled:opacity-40"
              >
                {restoringCleanup ? <Spinner size="sm" /> : <RotateCcw size="0.75rem" />}
                {localizeUi("ui.personas.personaspritestab.undoCleanup")}
              </button>
            </div>
          )}
          {spriteGenerationUnavailable && (
            <div className="rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs text-[var(--muted-foreground)]">
              {spriteGenerationReason}
            </div>
          )}
          {backgroundCleanupUnavailable && !spriteGenerationUnavailable && (
            <div className="rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs text-[var(--muted-foreground)]">
              {backgroundCleanupReason}
            </div>
          )}
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              value={newExpression}
              onChange={(e) => setNewExpression(e.target.value)}
              placeholder={
                category === "full-body"
                  ? localizeUi("ui.personas.personaspritestab.poseNameEGIdleWalkBattleStance")
                  : localizeUi("ui.personas.personaspritestab.expressionNameEGHappySadAngry")
              }
              className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--secondary)] px-3 py-2 text-sm outline-none focus:border-[var(--primary)]/40 focus:ring-1 focus:ring-[var(--primary)]/20"
              onKeyDown={(e) => {
                if (e.key === "Enter" && newExpression.trim()) {
                  startUpload(normalizeExpressionForCategory(newExpression));
                }
              }}
            />
            <button
              type="button"
              onClick={() => newExpression.trim() && startUpload(normalizeExpressionForCategory(newExpression))}
              disabled={!newExpression.trim() || uploading}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 py-2 text-xs font-medium text-[var(--primary-foreground)] shadow-sm transition-all hover:shadow-md disabled:opacity-40 sm:w-auto"
            >
              <Plus size="0.8125rem" />
              {localizeUi("ui.personas.personaspritestab.upload")}
            </button>
          </div>

          {category === "expressions" && suggestedExpressions.length > 0 && (
            <div>
              <p className="text-[0.625rem] text-[var(--muted-foreground)] mb-1.5">
                {localizeUi("ui.personas.personaspritestab.quickAdd")}
              </p>
              <div className="flex flex-wrap gap-1">
                {suggestedExpressions.slice(0, 12).map((expr) => (
                  <button
                    type="button"
                    key={expr}
                    onClick={() => startUpload(expr)}
                    className="rounded-lg bg-[var(--secondary)] px-2.5 py-1 text-[0.6875rem] font-medium text-[var(--muted-foreground)] ring-1 ring-[var(--border)] transition-all hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                  >
                    {expr}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Sprite grid */}
        {framingSprite && (
          <SpriteFrameEditor
            imageUrl={framingSprite.url}
            label={displayExpression(framingSprite.expression)}
            applying={savingFrame}
            onApply={handleApplySpriteFrame}
            onClose={() => setFramingSprite(null)}
          />
        )}

        {wandCleanupSprite && (
          <SpriteWandCleanupEditor
            imageUrl={wandCleanupSprite.url}
            label={displayExpression(wandCleanupSprite.expression)}
            applying={savingWandCleanup}
            onApply={handleApplyWandCleanup}
            onClose={() => setWandCleanupSprite(null)}
          />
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
            wardrobe={wardrobe}
            renderSprite={(sprite) => (
              <div
                key={sprite.expression}
                className="group relative overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] transition-all hover:border-[var(--primary)]/30 hover:shadow-md"
              >
                <SpriteSelection library={library} sprite={sprite} />
                <button
                  type="button"
                  onClick={() => setWandCleanupSprite(sprite)}
                  data-drag-surface
                  className="group/preview relative block aspect-[3/4] w-full bg-[var(--secondary)]"
                  title={localizeUi("ui.personas.personaspritestab.openWandCleanup")}
                >
                  <img
                    src={sprite.url}
                    alt={sprite.label ?? sprite.expression}
                    loading="lazy"
                    draggable={false}
                    className="h-full w-full object-contain"
                  />
                  <span className="pointer-events-none absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--card)]/90 text-[var(--primary)] opacity-0 shadow-lg ring-1 ring-[var(--border)] transition-opacity group-hover/preview:opacity-100 max-md:opacity-100">
                    <Wand2 size="0.875rem" />
                  </span>
                </button>
                <div className="flex flex-col items-start gap-2 p-2">
                  <span
                    className="w-full break-words text-xs font-medium capitalize"
                    title={displayExpression(sprite.expression)}
                  >
                    {displayExpression(sprite.expression)}
                  </span>
                  <div className="absolute bottom-2 left-2 right-2 flex flex-wrap gap-1 rounded-lg bg-[var(--card)] p-1 opacity-0 shadow-sm ring-1 ring-[var(--border)] transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 max-md:static max-md:opacity-100 pointer-coarse:static pointer-coarse:opacity-100">
                    {library.folders.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setMovingExpression(sprite.expression)}
                        className="rounded-lg p-1 text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                        title={localizeUi("sprites.library.moveSprite")}
                      >
                        <FolderOpen size="0.6875rem" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setFramingSprite(sprite)}
                      className="rounded-lg p-1 text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                      title={localizeUi("ui.personas.personaspritestab.frame")}
                    >
                      <Crop size="0.6875rem" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void downloadSpriteFile(sprite)}
                      className="rounded-lg p-1 text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                      title={localizeUi("ui.personas.personagallerytab.download")}
                    >
                      <ImageDown size="0.6875rem" />
                    </button>
                    <button
                      type="button"
                      onClick={() => startUpload(sprite.expression, true)}
                      className="rounded-lg p-1 text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                      title={localizeUi("settings.notifications.customSound.actions.replace")}
                    >
                      <Upload size="0.6875rem" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteSpriteRequest(sprite)}
                      className="rounded-lg p-1 text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                      title={localizeUi("lorebook.editor.batch.delete")}
                    >
                      <Trash2 size="0.6875rem" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          />
        ) : (
          <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-[var(--border)] py-12 text-center">
            <Image size="1.75rem" className="text-[var(--muted-foreground)]/40" />
            <div>
              <p className="text-sm font-medium text-[var(--muted-foreground)]">
                {localizeUi(
                  categorySprites.length && library.search
                    ? "sprites.library.noMatches"
                    : "ui.personas.personaspritestab.noSpritesYet",
                )}
              </p>
              <p className="mt-0.5 text-xs text-[var(--muted-foreground)]/60">
                {categorySprites.length && library.search
                  ? localizeUi("sprites.library.tryAnotherSearch")
                  : category === "full-body"
                    ? localizeUi("ui.personas.personaspritestab.uploadFullBodySpritesAboveUseTransparentPngsFor")
                    : localizeUi("ui.personas.personaspritestab.uploadExpressionSpritesAboveUseTransparentPngsForBest")}
              </p>
            </div>
          </div>
        )}

        {movingSprite && (
          <Modal
            open
            onClose={() => setMovingExpression(null)}
            title={localizeUi("sprites.library.moveSprite")}
            width="max-w-sm"
          >
            <SpriteFolderSelect library={library} sprite={movingSprite} busy={uploading || !!deletingSprites} />
          </Modal>
        )}
        {deleteSpriteRequest && (
          <Modal
            open
            onClose={() => setDeleteSpriteRequest(null)}
            closeDisabled={!!deletingSprites}
            pullToClose={false}
            closeButtonClassName="max-sm:hidden"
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
                {categorySprites.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => void handleDeleteVisibleSprites()}
                    disabled={!!deletingSprites}
                    className={SHEET_BUTTON_SECONDARY + " text-[var(--destructive)]"}
                  >
                    {deletingSprites === "all" ? <Spinner size="sm" /> : <Trash2 size="0.875rem" />}
                    {localizeUi("ui.personas.personaspritestab.deleteAll")}{" "}
                    {category === "full-body"
                      ? localizeUi("ui.personas.personaspritestab.fullBody")
                      : localizeUi("ui.personas.personaspritestab.expressions")}
                  </button>
                ) : null}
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
            title={localizeUi("ui.personas.personaspritestab.deleteSprite")}
            width="max-w-sm"
          >
            <div className="space-y-4">
              <p className="text-sm leading-relaxed text-[var(--foreground)]">
                {localizeUi("ui.personas.personaspritestab.deleteSpriteFor")}
                {displayExpression(deleteSpriteRequest.expression)}"?
              </p>
            </div>
          </Modal>
        )}
      </SpriteLibraryShell>
    </div>
  );
}

// ── Persona Colors Tab ──

function PersonaColorsTab({
  personaId,
  formData,
  updateField,
  avatarUrl,
}: {
  personaId: string | null;
  formData: PersonaFormData;
  updateField: <K extends keyof PersonaFormData>(key: K, value: PersonaFormData[K]) => void;
  avatarUrl: string | null;
}) {
  const { t: localizeUi } = useUiTranslation();

  return (
    <CardColors
      variant="persona"
      header={
        <SectionHeader
          title={localizeUi("ui.personas.personacolorstab.personaColors")}
          subtitle={localizeUi("ui.personas.personacolorstab.customizeHowYourPersonaAppearsInChatsColorsAre")}
          helpText={PERSONA_COLORS_HELP}
        />
      }
      id={personaId}
      name={formData.name}
      avatarUrl={avatarUrl}
      avatarStyle={getAvatarCropStyle(formData.avatarCrop)}
      nameColor={formData.nameColor}
      dialogueColor={formData.dialogueColor}
      boxColor={formData.boxColor}
      onColorChange={(key, value) => updateField(key, value)}
    />
  );
}

// ── Persona Stats Tab ──

/** Why the Status Bars JSON can't use an optional part of a bar. */
const PERSONA_BAR_PART_ERRORS: Record<PersonaStatBarPart, string> = {
  min: "ui.personas.personastatstab.barsJsonBadMin",
  direction: "ui.personas.personastatstab.barsJsonBadDirection",
  trackingNote: "ui.personas.personastatstab.barsJsonBadTrackingNote",
  ranges: "ui.personas.personastatstab.barsJsonBadRanges",
};

const DEFAULT_PERSONA_STATS: PersonaStatsConfig = {
  enabled: false,
  bars: defaultPersonaBars(),
  rpgStats: DEFAULT_RPG_STATS,
};

function createNewRpgPool(existing: readonly RPGStatPool[]): RPGStatPool {
  const used = new Set(existing.map((pool) => pool.name.trim().toLowerCase()).filter(Boolean));
  let index = existing.length + 1;
  let name = `Pool ${index}`;
  while (used.has(name.toLowerCase())) {
    name = `Pool ${++index}`;
  }
  return { name, value: 100, max: 100, color: "#a78bfa" };
}

function PersonaStatsTab({
  formData,
  updateField,
  personaId,
  avatarUrl,
  overhaul = false,
  part,
}: {
  formData: PersonaFormData;
  updateField: <K extends keyof PersonaFormData>(key: K, value: PersonaFormData[K]) => void;
  personaId: string | null;
  avatarUrl: string | null;
  /** UI overhaul: the compact Game Mode sheet (attribute tiles, pool and bar tables). */
  overhaul?: boolean;
  /** UI overhaul: the Game Mode section (MRPG picks, ruleset sheets) or the Roleplay Stats section
   *  (attributes, pools, status bars), each its own section (owner 2026-11-07). Both when unset. */
  part?: "game" | "roleplay";
}) {
  const { t: localizeUi } = useUiTranslation();
  // Form state keeps personaStats decoded (hydrated from the projected Persona);
  // serialization happens only at the save/snapshot boundaries.
  const parsed = formData.personaStats ?? DEFAULT_PERSONA_STATS;

  const save = (next: PersonaStatsConfig) => {
    updateField("personaStats", next);
  };

  // Status Bars as JSON (#10514): the typed text and the bars it sits on. It lasts until the bars change some other
  // way (Fields, another persona, a restored version); text that can't be used saves nothing and waits to be fixed.
  const [barsMode, setBarsMode] = useState<StateEditMode>("fields");
  const [openBars, setOpenBars] = useState<number[]>([]);
  const toggleBarOptions = (index: number) =>
    setOpenBars((open) => (open.includes(index) ? open.filter((other) => other !== index) : [...open, index]));
  const [barsJson, setBarsJson] = useState<{ personaId: string | null; bars: unknown; text: string } | null>(null);
  const barsDraft =
    barsJson && barsJson.personaId === personaId && stateValuesEqual(barsJson.bars, parsed.bars) ? barsJson.text : null;
  const barsDraftParse = barsDraft === null ? null : parsePersonaBarsJson(barsDraft);
  const barsError = barsDraftParse && !barsDraftParse.ok ? barsDraftParse : null;
  const editBarsJson = (text: string) => {
    const result = parsePersonaBarsJson(text);
    // Valid bars save the way the Fields view saves them; the icons stay with the bar names.
    if (result.ok && !stateValuesEqual(result.bars, parsed.bars)) save({ ...parsed, bars: result.bars });
    setBarsJson({ personaId, bars: result.ok ? result.bars : parsed.bars, text });
  };

  const updateStatIcons = (statIcons: NonNullable<TrackerCardColorConfig["statIcons"]>) => {
    updateField("trackerCardColors", { ...formData.trackerCardColors, statIcons });
  };

  const updateBar = (index: number, patch: Partial<PersonaStatBar>) => {
    const next = [...parsed.bars];
    const bar = normalizePersonaStatBarParts({ ...next[index]!, ...patch });
    next[index] = bar;
    if (bar.name !== parsed.bars[index]?.name) {
      updateStatIcons(
        remapStatIconAssignments(
          formData.trackerCardColors.statIcons ?? [],
          parsed.bars,
          next,
          (nextIndex) => nextIndex,
        ),
      );
    }
    save({ ...parsed, bars: next });
  };

  const addBar = () => {
    save({
      ...parsed,
      bars: [...parsed.bars, { name: "New Stat", value: 100, max: 100, color: "#38bdf8" }],
    });
  };

  const removeBar = (index: number) => {
    const nextBars = parsed.bars.filter((_, i) => i !== index);
    setOpenBars(openBars.filter((open) => open !== index).map((open) => (open > index ? open - 1 : open)));
    updateStatIcons(
      remapStatIconAssignments(formData.trackerCardColors.statIcons ?? [], parsed.bars, nextBars, (nextIndex) =>
        nextIndex < index ? nextIndex : nextIndex + 1,
      ),
    );
    save({ ...parsed, bars: nextBars });
  };

  // RPG Attributes helpers
  const rpgStats: RPGStatsConfig = parsed.rpgStats ?? DEFAULT_RPG_STATS;
  const rpgPools = normalizeRpgStatPools(rpgStats);

  const updateRpg = (patch: Partial<RPGStatsConfig>) => {
    save({ ...parsed, rpgStats: { ...rpgStats, ...patch } });
  };

  const updateRpgPools = (nextPools: RPGStatPool[]) => {
    updateRpg({
      pools: nextPools,
      hp: syncRpgHpFromPools(nextPools, rpgStats.hp),
    });
  };

  const updateRpgPool = (index: number, patch: Partial<RPGStatPool>) => {
    updateRpgPools(rpgPools.map((pool, poolIndex) => (poolIndex === index ? { ...pool, ...patch } : pool)));
  };

  const updateRpgAttribute = (index: number, field: string, value: string | number) => {
    const next = [...rpgStats.attributes];
    next[index] = { ...next[index], [field]: value };
    updateRpg({ attributes: next });
  };

  const addRpgAttribute = () => {
    updateRpg({ attributes: [...rpgStats.attributes, { name: "NEW", value: 10 }] });
  };

  const removeRpgAttribute = (index: number) => {
    updateRpg({ attributes: rpgStats.attributes.filter((_, i) => i !== index) });
  };

  const rulesetSheets = (
    <RulesetSheetsSection
      sheets={parsed.rulesetSheets}
      onChange={(rulesetSheets) => {
        const { rulesetSheets: _previous, ...rest } = parsed;
        save(rulesetSheets ? { ...rest, rulesetSheets } : rest);
      }}
    />
  );

  const barsErrorText = !barsError
    ? ""
    : barsError.error === "json"
      ? localizeUi("ui.stateEditor.editor.invalidJson")
      : barsError.error === "notList"
        ? localizeUi("ui.personas.personastatstab.barsJsonNotList")
        : barsError.error === "bar"
          ? localizeUi("ui.personas.personastatstab.barsJsonBadBar", { row: barsError.row })
          : localizeUi(PERSONA_BAR_PART_ERRORS[barsError.part], {
              row: barsError.row,
              max: TRACKING_NOTE_MAX,
              ranges: PERSONA_STAT_RANGES_MAX,
              label: PERSONA_STAT_RANGE_LABEL_MAX,
            });
  const barsErrorLine = barsError ? (
    <StateJsonError message={barsErrorText} detail={barsError.error === "json" ? barsError.detail : undefined} />
  ) : null;
  const barsJsonField = (
    <StateJsonField
      value={barsDraft ?? layoutStateJson(parsed.bars).text}
      onChange={editBarsJson}
      ariaLabel={localizeUi("ui.stateEditor.editor.ariaLabel", {
        section: localizeUi("ui.personas.personastatstab.statusBars"),
      })}
      invalid={barsError !== null}
      rows={16}
    />
  );
  const barsFixButton = (
    <button
      type="button"
      onClick={() => setBarsMode("json")}
      className="mari-chrome-accent-surface mari-accent-animated flex items-center gap-1 self-start rounded-lg px-2.5 py-1 text-[0.6875rem] font-medium transition-colors"
    >
      <Braces size="0.75rem" />
      {localizeUi("ui.stateEditor.fields.fixInJson")}
    </button>
  );

  const customFields = (
    <TrackerCustomFieldsCard
      value={formData.trackerCustomFieldDefaults}
      onChange={(fields) => updateField("trackerCustomFieldDefaults", fields)}
      description={localizeUi("ui.personas.personastatstab.trackerCustomFieldsDescription")}
      emptyText={localizeUi("ui.personas.personastatstab.noTrackerCustomFields")}
      withTrackingNotes
    />
  );
  /** The bars whose options are open, by position. */
  const renderBarOptions = (i: number, withToggle: boolean) => {
    const bar = parsed.bars[i];
    if (!bar) return null;
    return (
      <PersonaBarOptions
        bar={bar}
        open={openBars.includes(i)}
        onToggle={withToggle ? () => toggleBarOptions(i) : undefined}
        onChange={(patch) => updateBar(i, patch)}
      />
    );
  };

  if (overhaul) {
    const renderBarIcon = (i: number) => {
      const bar = parsed.bars[i];
      if (!bar) return null;
      return (
        <StatIconPicker
          value={resolveStatIconAssignment(
            formData.trackerCardColors.statIcons ?? [],
            bar.name,
            getStatNameOccurrence(parsed.bars, i),
          )}
          statName={bar.name}
          onSelect={(icon) =>
            updateStatIcons(
              setStatIconAssignment(
                formData.trackerCardColors.statIcons ?? [],
                bar.name,
                getStatNameOccurrence(parsed.bars, i),
                icon ?? undefined,
              ),
            )
          }
        />
      );
    };
    return (
      <div className="space-y-6">
        {part !== "roleplay" ? (
          <>
            <SectionHeader title={localizeUi("game.style.label")} />
            <ClassicCardSection
              value={parsed.classic}
              onChange={(classic) => {
                const { classic: _old, ...rest } = parsed;
                save(classic ? { ...rest, classic } : rest);
              }}
              description={formData.description ?? ""}
            />
          </>
        ) : null}
        {part !== "game" ? (
          <>
            <SectionHeader
              title={localizeUi("ui.characters.statstab.roleplayStats")}
              subtitle={localizeUi("ui.characters.statstab.roleplayStatsNote")}
            />
            <GameModeSheet
              attributesNote={localizeUi("ui.characters.statstab.attributesNote")}
              poolsNote={localizeUi("ui.characters.statstab.poolsNote")}
              rpgEnabled={rpgStats.enabled}
              onRpgEnabled={(enabled) => updateRpg({ enabled })}
              attributes={rpgStats.attributes}
              onAttributeChange={(index, patch) => {
                const [key, value] = Object.entries(patch)[0] ?? [];
                if (key) updateRpgAttribute(index, key, value as string | number);
              }}
              onAddAttribute={addRpgAttribute}
              onRemoveAttribute={removeRpgAttribute}
              pools={rpgPools}
              onPoolChange={updateRpgPool}
              onAddPool={() => updateRpgPools([...rpgPools, createNewRpgPool(rpgPools)])}
              onRemovePool={(index) => updateRpgPools(rpgPools.filter((_, poolIndex) => poolIndex !== index))}
              barsEnabled={parsed.enabled}
              onBarsEnabled={(enabled) => save({ ...parsed, enabled })}
              bars={parsed.bars}
              onBarChange={updateBar}
              onAddBar={addBar}
              onRemoveBar={removeBar}
              renderBarIcon={renderBarIcon}
              openBars={openBars}
              onToggleBarOptions={toggleBarOptions}
              renderBarOptions={(index) => renderBarOptions(index, false)}
              barsTools={<StateEditModeSwitch mode={barsMode} onChange={setBarsMode} />}
              barsNotice={barsErrorLine}
              barsAlt={barsMode === "json" ? barsJsonField : barsError ? barsFixButton : undefined}
            />
            {customFields}
          </>
        ) : null}
        {part !== "roleplay" ? rulesetSheets : null}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* MRPG: the persona's starting tree and strong and weak stats for MRPG games. */}
      <ClassicCardSection
        value={parsed.classic}
        onChange={(classic) => {
          const { classic: _old, ...rest } = parsed;
          save(classic ? { ...rest, classic } : rest);
        }}
        description={formData.description ?? ""}
      />
      <SectionHeader
        title={localizeUi("ui.personas.personastatstab.personaStatusBars")}
        subtitle={localizeUi("ui.personas.personastatstab.trackYourPersonaSPhysicalAndMentalNeedsThese")}
        helpText={PERSONA_STATS_HELP}
      />

      <SettingsSwitch
        label={<span className="font-medium">{localizeUi("ui.personas.personastatstab.enablePersonaStats")}</span>}
        description={localizeUi("ui.personas.personastatstab.trackedByThePersonaStatsAgentStatsAppearIn")}
        checked={parsed.enabled}
        onChange={(checked) => save({ ...parsed, enabled: checked })}
        labelPosition="start"
        className="justify-between rounded-xl border border-[var(--border)] bg-[var(--card)] p-4"
        labelClassName="text-sm"
      />

      {parsed.enabled && (
        <>
          {/* Stat bars */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">{localizeUi("ui.personas.personastatstab.statusBars")}</h3>
              <div className="flex items-center gap-2">
                <StateEditModeSwitch mode={barsMode} onChange={setBarsMode} />
                {barsMode === "fields" && !barsError && (
                  <button
                    type="button"
                    onClick={addBar}
                    className="mari-chrome-accent-surface mari-accent-animated flex items-center gap-1 rounded-lg px-2.5 py-1 text-[0.6875rem] font-medium transition-colors"
                  >
                    <Plus size="0.75rem" />
                    {localizeUi("ui.personas.personastatstab.add")}
                  </button>
                )}
              </div>
            </div>

            {barsError && (
              <StateJsonError
                message={barsErrorText}
                detail={barsError.error === "json" ? barsError.detail : undefined}
              />
            )}

            {barsMode === "json" ? (
              <StateJsonField
                value={barsDraft ?? layoutStateJson(parsed.bars).text}
                onChange={editBarsJson}
                ariaLabel={localizeUi("ui.stateEditor.editor.ariaLabel", {
                  section: localizeUi("ui.personas.personastatstab.statusBars"),
                })}
                invalid={barsError !== null}
                rows={16}
              />
            ) : barsError ? (
              <button
                type="button"
                onClick={() => setBarsMode("json")}
                className="mari-chrome-accent-surface mari-accent-animated flex items-center gap-1 self-start rounded-lg px-2.5 py-1 text-[0.6875rem] font-medium transition-colors"
              >
                <Braces size="0.75rem" />
                {localizeUi("ui.stateEditor.fields.fixInJson")}
              </button>
            ) : (
              <div className="space-y-2">
                {parsed.bars.map((bar, i) => (
                  <div key={i} className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-3 space-y-2">
                    <div className="flex items-center gap-2">
                      <ColorField value={bar.color} onChange={(color) => updateBar(i, { color })} label={bar.name} />
                      <StatIconPicker
                        value={resolveStatIconAssignment(
                          formData.trackerCardColors.statIcons ?? [],
                          bar.name,
                          getStatNameOccurrence(parsed.bars, i),
                        )}
                        statName={bar.name}
                        onSelect={(icon) =>
                          updateStatIcons(
                            setStatIconAssignment(
                              formData.trackerCardColors.statIcons ?? [],
                              bar.name,
                              getStatNameOccurrence(parsed.bars, i),
                              icon ?? undefined,
                            ),
                          )
                        }
                      />
                      <input
                        value={bar.name}
                        onChange={(e) => updateBar(i, { name: e.target.value })}
                        className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--input)] px-2 py-1 text-xs font-medium"
                        placeholder={localizeUi("ui.personas.personastatstab.statName")}
                      />
                      <span className="text-[0.625rem] text-[var(--muted-foreground)]">
                        {localizeUi("ui.personas.personastatstab.max")}
                      </span>
                      <input
                        type="number"
                        value={bar.max}
                        onChange={(e) =>
                          updateBar(i, { max: Math.max(lowestPersonaBarMax(bar), parseInt(e.target.value) || 1) })
                        }
                        className="w-14 rounded-lg border border-[var(--border)] bg-[var(--input)] px-2 py-1 text-center text-xs"
                        min={1}
                      />
                      <button
                        type="button"
                        onClick={() => removeBar(i)}
                        className="rounded-lg p-1 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--primary)]/15 hover:text-[var(--primary)]"
                      >
                        <X size="0.75rem" />
                      </button>
                    </div>
                    {renderBarOptions(i, true)}
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {customFields}

      {/* ── RPG Attributes ── */}
      <div className="border-t border-[var(--border)] pt-6">
        <SectionHeader
          title={localizeUi("ui.personas.personastatstab.rpgAttributes")}
          subtitle={localizeUi("ui.personas.personastatstab.defineYourPersonaSRpgStatsStrDexEtc")}
          helpText={PERSONA_RPG_ATTRIBUTES_HELP}
        />

        <SettingsSwitch
          label={<span className="font-medium">{localizeUi("ui.personas.personastatstab.enableRpgAttributes")}</span>}
          description={localizeUi("ui.personas.personastatstab.attributesAreInjectedIntoThePromptAndTrackedVia")}
          checked={rpgStats.enabled}
          onChange={(checked) => updateRpg({ enabled: checked })}
          labelPosition="start"
          className="justify-between rounded-xl border border-[var(--border)] bg-[var(--card)] p-4"
          labelClassName="text-sm"
        />

        {rpgStats.enabled && (
          <CardRpgFields
            attributes={rpgStats.attributes}
            pools={rpgPools}
            hp={rpgStats.hp}
            onChange={updateRpg}
            poolNameMode="live"
            poolsClassName="mt-4 space-y-3"
            attributesClassName="mt-4 space-y-3"
            labels={{
              pools: localizeUi("ui.personas.personastatstab.pools"),
              attributes: localizeUi("ui.personas.personastatstab.attributes"),
              add: localizeUi("ui.personas.personastatstab.add"),
              name: localizeUi("ui.personas.personastatstab.name"),
              poolFallback: localizeUi("ui.personas.personastatstab.pool"),
              removePoolFallback: localizeUi("ui.personas.personastatstab.pool_51a4b13"),
              removeAttributeFallback: localizeUi("ui.personas.personastatstab.attributeFallback"),
              poolAria: {
                color: (value1) => localizeUi("ui.personas.personastatstab.value1Color", { value1 }),
                value: (value1) => localizeUi("ui.personas.personastatstab.value1Value", { value1 }),
                max: (value1) => localizeUi("ui.personas.personastatstab.value1Max", { value1 }),
                remove: (value1) => localizeUi("ui.personas.personastatstab.removeValue1", { value1 }),
              },
            }}
          />
        )}
      </div>

      <PersonaCombatIconSection
        personaId={personaId}
        name={formData.name}
        avatarUrl={avatarUrl}
        value={parsed.combatIcon}
        onChange={(combatIcon) => {
          const { combatIcon: _previous, ...rest } = parsed;
          save(combatIcon ? { ...rest, combatIcon } : rest);
        }}
      />

      <RulesetSheetsSection
        sheets={parsed.rulesetSheets}
        onChange={(rulesetSheets) => {
          const { rulesetSheets: _previous, ...rest } = parsed;
          save(rulesetSheets ? { ...rest, rulesetSheets } : rest);
        }}
      />
    </div>
  );
}

// ──────────────────────────────────────────────
// Sub-components
// ──────────────────────────────────────────────

function PersonaMetadataTab({
  personaId,
  formData,
  updateField,
  avatarPreview,
  onSelectAvatar,
  onGenerateAvatar,
  onEditAvatar,
  avatarEditPreparing,
  onOpenGallery,
  onRemoveAvatar,
  imageGenerationAvailable,
  avatarUploading,
  avatarRemoving,
  hasUnsavedChanges,
  // The editor's live save/avatar/gallery mutex. Replacing or reframing the avatar
  // while one of those is running would race the image the server is about to
  // return, so both entry points and the cropper follow the same busy state.
  avatarMutationBusy,
  compact = false,
}: {
  /** UI overhaul: name, title, avatar and tags live in the left rail instead. */
  compact?: boolean;
  personaId: string | null;
  formData: PersonaFormData;
  updateField: <K extends keyof PersonaFormData>(key: K, value: PersonaFormData[K]) => void;
  avatarPreview: string | null;
  onSelectAvatar: () => void;
  onGenerateAvatar: () => void;
  onEditAvatar?: () => void;
  avatarEditPreparing: boolean;
  onOpenGallery?: () => void;
  onRemoveAvatar: () => void;
  imageGenerationAvailable: boolean;
  avatarUploading: boolean;
  avatarRemoving: boolean;
  hasUnsavedChanges: boolean;
  avatarMutationBusy: boolean;
}) {
  const { t: localizeUi } = useUiTranslation();
  const { t } = useTranslation();
  const [newTag, setNewTag] = useState("");

  const addTag = () => {
    const nextTags = appendNewTags(formData.tags, newTag);
    if (nextTags === formData.tags) return;
    updateField("tags", nextTags);
    setNewTag("");
  };

  const removeTag = (tag: string) => {
    updateField(
      "tags",
      formData.tags.filter((t) => t !== tag),
    );
  };

  const removeAllTags = () => {
    updateField("tags", []);
  };

  const overhaulMeta = useOverhaulLook();

  return (
    <div className="space-y-5">
      <SectionHeader
        // The new layout's rail calls this section Details; its title says the same (QC panel 5, p3-09).
        title={localizeUi(overhaulMeta ? "editor.tabs.details" : "editor.tabs.metadata")}
        subtitle={localizeUi("ui.personas.personametadatatab.basicPersonaInfoNameTitleCreatorVersionAvatarTags")}
        helpText={PERSONA_METADATA_HELP}
      />

      {personaId && !overhaulMeta && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--secondary)]/70 px-3 py-2">
          <span className="text-[0.625rem] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
            {localizeUi("ui.personas.personametadatatab.personaId")}
          </span>
          <code className="min-w-0 flex-1 break-all rounded-lg bg-[var(--background)] px-2 py-1 text-[0.6875rem] text-[var(--foreground)]">
            {personaId}
          </code>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(personaId);
              toast.success(localizeUi("ui.personas.personametadatatab.personaIdCopied"));
            }}
            className="mari-editor-action inline-flex h-8 px-2 text-[0.6875rem]"
            title={localizeUi("ui.personas.personametadatatab.copyPersonaId")}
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
            <HelpTooltip text={t("editor.avatar.persona.help")} />
          </span>

          {avatarPreview && (
            <fieldset
              disabled={avatarMutationBusy}
              className="min-w-0 border-0 p-0 disabled:pointer-events-none disabled:opacity-60"
            >
              <AvatarCropWidget
                src={avatarPreview}
                alt={formData.name}
                crop={formData.avatarCrop}
                onRemove={onRemoveAvatar}
                removing={avatarRemoving}
                onChange={(next) => {
                  if (avatarMutationBusy) return;
                  updateField("avatarCrop", next);
                }}
              />
            </fieldset>
          )}

          <fieldset
            disabled={avatarMutationBusy}
            className={cn("min-w-0 border-0 p-0 disabled:opacity-60", compact && "hidden")}
          >
            <AvatarReplaceActions
              hasAvatar={Boolean(avatarPreview)}
              uploading={avatarUploading}
              generationAvailable={imageGenerationAvailable}
              onUpload={onSelectAvatar}
              onGenerate={onGenerateAvatar}
              onEdit={onEditAvatar}
              editing={avatarEditPreparing}
              onOpenGallery={onOpenGallery}
            />
          </fieldset>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <CardIdentityFields
          kind="persona"
          fields={formData}
          onChange={updateField}
          hide={compact ? ["name", "comment"] : undefined}
          otherNames={
            <NameAliasesSection
              kind="persona"
              aliases={formData.nameAliases}
              onChange={(next) => updateField("nameAliases", next)}
              nameColor={formData.nameColor || undefined}
            />
          }
        />
        {overhaulMeta && personaId ? (
          <CopyIdLine
            label={localizeUi("ui.personas.personametadatatab.personaId")}
            id={personaId}
            copyLabel={localizeUi("ui.personas.personametadatatab.copyPersonaId")}
            onCopy={() => {
              void navigator.clipboard?.writeText(personaId);
              toast.success(localizeUi("ui.personas.personametadatatab.personaIdCopied"));
            }}
          />
        ) : null}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--muted-foreground)]">
              {localizeUi("ui.personas.personametadatatab.version")}{" "}
              <HelpTooltip
                text={localizeUi(
                  "ui.personas.personametadatatab.versionNumberForTrackingChangesToThisPersonaDefinition",
                )}
              />
            </span>
            <SettingsSwitch
              checked={formData.versioningEnabled}
              onChange={(enabled) => {
                updateField("versioningEnabled", enabled);
                if (enabled && !formData.personaVersion.trim()) {
                  updateField("personaVersion", "1.0");
                }
              }}
              label={localizeUi("ui.cardversionhistory.automaticVersioning")}
              labelPosition="end"
              title={localizeUi("ui.cardversionhistory.versionHistoryDescription")}
              className="min-h-11 gap-2 rounded-md px-1 py-0"
              labelClassName="text-xs font-medium text-[var(--muted-foreground)]"
            />
          </div>
          <input
            value={formData.personaVersion}
            onChange={(e) => updateField("personaVersion", e.target.value)}
            aria-label={localizeUi("ui.personas.personametadatatab.version")}
            disabled={!formData.versioningEnabled}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--secondary)] px-3 py-2 text-sm outline-none focus:border-[var(--primary)]/40 focus:ring-1 focus:ring-[var(--primary)]/20 disabled:cursor-not-allowed disabled:opacity-50"
            placeholder="1.0"
          />
          <PersonaVersionHistoryPanel
            personaId={personaId}
            currentData={formData}
            currentAvatarPath={avatarPreview}
            hasUnsavedChanges={hasUnsavedChanges}
          />
        </div>
      </div>

      <div className={cn("space-y-2", compact && "hidden")} data-mari-field="tags">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--muted-foreground)]">
            {localizeUi("ui.personas.personametadatatab.tags")}{" "}
            <HelpTooltip
              text={localizeUi("ui.personas.personametadatatab.labelsForOrganizingPersonasUseTagsLikeFantasyModern")}
            />
          </span>
          {formData.tags.length > 0 && (
            <button
              type="button"
              onClick={removeAllTags}
              className="mari-editor-action mari-editor-action--compact px-2.5 py-1 text-[0.6875rem]"
            >
              {localizeUi("ui.personas.personametadatatab.removeAll")}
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
                title={localizeUi("ui.personas.personametadatatab.removeTagValue1", { value1: tag })}
              >
                <X size="0.625rem" />
              </button>
            </span>
          ))}
        </div>
        <div className="flex gap-1.5">
          <input
            value={newTag}
            onChange={(e) => setNewTag(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addTag();
              }
            }}
            placeholder={localizeUi("ui.personas.personametadatatab.addTag")}
            className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--secondary)] px-3 py-1.5 text-xs outline-none focus:border-[var(--primary)]/40"
          />
          <button
            type="button"
            onClick={addTag}
            className="mari-chrome-control mari-chrome-control--compact mari-chrome-control--selected px-3 py-1.5"
          >
            {localizeUi("ui.personas.personastatstab.add")}
          </button>
        </div>
      </div>

      <div className="block space-y-1.5" data-mari-field="creatorNotes">
        <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--muted-foreground)]">
          {localizeUi("ui.personas.personametadatatab.creatorNotes")}{" "}
          <HelpTooltip
            text={localizeUi("ui.personas.personametadatatab.privateNotesAboutThisPersonaTipsForUseKnown")}
          />
        </span>
        <MariFieldReview field="creatorNotes">
          <MacroTextarea
            value={formData.creatorNotes}
            onChange={(value) => updateField("creatorNotes", value)}
            rows={4}
            title={localizeUi("ui.personas.personametadatatab.creatorNotes")}
            showMarkdownPreview
            className="w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--secondary)] p-3 text-sm outline-none placeholder:text-[var(--muted-foreground)]/40 focus:border-[var(--primary)]/40 focus:ring-1 focus:ring-[var(--primary)]/20"
            placeholder={localizeUi("ui.personas.personametadatatab.notesAboutThisPersonaIntendedUseTipsForBest")}
          />
        </MariFieldReview>
      </div>
    </div>
  );
}

function PersonaCharacterSheetSection({
  personaId,
  personaName,
  characterSheetImageId,
  useAsReference,
  updateField,
  onCreateCharacterSheet,
}: {
  personaId: string;
  personaName: string;
  characterSheetImageId: string | null;
  useAsReference: boolean;
  updateField: <K extends keyof PersonaFormData>(key: K, value: PersonaFormData[K]) => void;
  onCreateCharacterSheet: () => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const { data: images, isLoading } = usePersonaGalleryImages(personaId);
  const upload = useUploadPersonaGalleryImage(personaId);
  const selectedImage = images?.find((image) => image.id === characterSheetImageId) ?? null;
  const selectionMissing = Boolean(characterSheetImageId && !isLoading && !selectedImage);

  const handleUpload = useCallback(
    async (files: File[]) => {
      const file = files[0];
      if (!file) return;
      try {
        const uploaded = await upload.mutateAsync([file]);
        const image = uploaded[0];
        if (image) updateField("characterSheetImageId", image.id);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : localizeUi("ui.characters.charactersheet.uploadFailed"));
      }
    },
    [localizeUi, updateField, upload],
  );

  const clearSelection = useCallback(() => {
    updateField("characterSheetImageId", null);
    updateField("useCharacterSheetAsReference", false);
  }, [updateField]);

  return (
    <section className="space-y-6 border-t border-[var(--border)] pt-5">
      <SectionHeader
        title={localizeUi("ui.characters.charactersheet.title")}
        subtitle={localizeUi("ui.characters.charactersheet.subtitle")}
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(18rem,0.8fr)]">
        <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)]">
          {selectedImage ? (
            <img
              src={selectedImage.url}
              alt={localizeUi("ui.characters.charactersheet.previewAlt", { name: personaName })}
              className="max-h-[32rem] w-full bg-[var(--secondary)] object-contain"
            />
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
            disabled={upload.isPending}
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
            pending={upload.isPending}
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
            disabled={!selectedImage}
            onChange={(checked) => updateField("useCharacterSheetAsReference", checked)}
            labelPosition="start"
            className="justify-between rounded-xl border border-[var(--border)] bg-[var(--card)] p-4"
          />

          <p className="rounded-xl border border-[var(--border)] bg-[var(--secondary)] px-3 py-2 text-xs text-[var(--muted-foreground)]">
            {selectedImage && useAsReference
              ? localizeUi("ui.characters.charactersheet.activeStatus")
              : localizeUi("ui.characters.charactersheet.avatarFallbackStatus")}
          </p>

          {(selectedImage || selectionMissing) && (
            <button
              type="button"
              onClick={clearSelection}
              className="mari-editor-action inline-flex w-full justify-center text-[var(--marinara-app-accent-static)]"
            >
              <X size="0.875rem" />
              {localizeUi("ui.characters.charactersheet.remove")}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

const PERSONA_VERSION_COMPARE_FIELDS: Array<{ key: keyof PersonaCardSnapshot; label: string; labelKey?: string }> = [
  { key: "name", label: "Name" },
  { key: "creator", label: "Creator" },
  { key: "creatorNotes", label: "Creator notes" },
  { key: "summary", label: "Summary", labelKey: "ui.characters.summary.label" },
  { key: "mes_example", label: "Example dialogue", labelKey: "chat.settings.inlineEditor.fields.exampleDialogue" },
  { key: "description", label: "Description" },
  { key: "personality", label: "Personality" },
  { key: "scenario", label: "Scenario" },
  { key: "backstory", label: "Backstory" },
  { key: "appearance", label: "Appearance" },
  { key: "publicFace", label: "Public summary", labelKey: "chat.settings.inlineEditor.fields.publicFace" },
  { key: "imageAppearance", label: "Image appearance override" },
  { key: "imageAppearanceEnabled", label: "Use Image Appearance Override" },
  { key: "imageNegativeTags", label: "Negative image tags", labelKey: "ui.cards.appearanceImageTags.negativeTags" },
  { key: "wardrobe", label: "Wardrobe", labelKey: "ui.cards.wardrobe.title" },
  { key: "characterSheetImageId", label: "Character sheet" },
  { key: "useCharacterSheetAsReference", label: "Use Character Sheet as Reference" },
  { key: "avatarCrop", label: "Avatar Crop" },
  { key: "nameColor", label: "Name Color" },
  { key: "dialogueColor", label: "Dialogue Color" },
  { key: "boxColor", label: "Box Color" },
  { key: "personaStats", label: "Persona Stats" },
  {
    key: "trackerCustomFieldDefaults",
    label: "Tracker Custom Fields",
    labelKey: "ui.characters.statstab.trackerCustomFields",
  },
  { key: "tags", label: "Tags" },
  { key: "nameAliases", label: "Other names", labelKey: "ui.cards.otherNames.label" },
  { key: "savedStatusOptions", label: "Saved Status Options" },
  {
    key: "convoDisplayName",
    label: "Conversation display name",
    labelKey: "ui.characters.convoprofilefields.conversationDisplayName",
  },
  { key: "aboutMe", label: "About me" },
];

function buildCurrentPersonaSnapshot(formData: PersonaFormData): PersonaCardSnapshot {
  return {
    name: formData.name,
    creator: formData.creator,
    personaVersion: formData.personaVersion,
    versioningEnabled: String(formData.versioningEnabled),
    creatorNotes: formData.creatorNotes,
    cardFieldAlternatives: JSON.stringify(formData.cardFieldAlternatives),
    wardrobe: JSON.stringify(formData.wardrobe),
    summary: formData.summary,
    mes_example: formData.mes_example,
    description: formData.description,
    personality: formData.personality,
    scenario: formData.scenario,
    backstory: formData.backstory,
    appearance: formData.appearance,
    publicFace: formData.publicFace,
    imageAppearanceEnabled: String(formData.imageAppearanceEnabled),
    imageAppearance: formData.imageAppearance,
    imageNegativeTags: formData.imageNegativeTags,
    characterSheetImageId: formData.characterSheetImageId ?? "",
    useCharacterSheetAsReference: String(formData.useCharacterSheetAsReference),
    avatarCrop: formData.avatarCrop ? JSON.stringify(formData.avatarCrop) : "",
    nameColor: formData.nameColor,
    dialogueColor: formData.dialogueColor,
    boxColor: formData.boxColor,
    trackerCardColors: serializeTrackerCardColorConfig(formData.trackerCardColors),
    personaStats: formData.personaStats ? JSON.stringify(formData.personaStats) : "",
    ...(formData.trackerCustomFieldDefaults && {
      trackerCustomFieldDefaults: JSON.stringify(formData.trackerCustomFieldDefaults),
    }),
    tags: JSON.stringify(formData.tags),
    savedStatusOptions: JSON.stringify(formData.savedStatusOptions),
    nameAliases: JSON.stringify(formData.nameAliases),
    convoDisplayName: formData.convoDisplayName,
    aboutMe: formData.aboutMe,
    convoBehavior:
      formData.convoBehavior && formData.convoBehavior.instruction?.trim()
        ? JSON.stringify(formData.convoBehavior)
        : "",
  };
}

/**
 * #7053: the avatar / character-sheet generator seeds its editable prompt with
 * the persona appearance. Seed the image override instead when it is on and
 * filled, or the generated portrait ignores the tags the user wrote for image
 * models. Personas store the flag as a real boolean in the editor draft.
 */
function personaImageAppearanceGeneratorSeed(
  persona: { imageAppearanceEnabled?: boolean; imageAppearance?: string },
  fallback: string | undefined,
): string {
  const override = typeof persona.imageAppearance === "string" ? persona.imageAppearance.trim() : "";
  if (persona.imageAppearanceEnabled === true && override) return override;
  return fallback ?? "";
}

function formatPersonaVersionValue(data: PersonaCardSnapshot, key: keyof PersonaCardSnapshot): string {
  const value = data[key];
  if (typeof value !== "string") return "";
  // #7053: the image-appearance switch is snapshotted as the string "true"/"false".
  // Render it as On/Off so a comparison shows the toggle change that decides which
  // text image prompts use, instead of the raw storage string. Resolve this BEFORE
  // the generic empty-value bail-out: a snapshot written before this field existed
  // has "" here, and that means Off — rendering it blank would make an old version
  // look unchanged against a new one that explicitly stores "false".
  if (key === "imageAppearanceEnabled") return value === "true" ? "On" : "Off";
  if (!value.trim()) return "";
  if (
    key === "avatarCrop" ||
    key === "trackerCardColors" ||
    key === "personaStats" ||
    key === "trackerCustomFieldDefaults" ||
    key === "tags" ||
    key === "nameAliases"
  ) {
    try {
      return JSON.stringify(JSON.parse(value), null, 2);
    } catch {
      return value;
    }
  }
  return value;
}

function PersonaVersionHistoryPanel({
  personaId,
  currentData,
  currentAvatarPath,
  hasUnsavedChanges,
}: {
  personaId: string | null;
  currentData: PersonaFormData;
  currentAvatarPath: string | null;
  hasUnsavedChanges: boolean;
}) {
  const { t: localizeUi } = useUiTranslation();
  const { data: versions = [], isLoading } = useCardVersions<PersonaCardVersion>("persona", personaId);
  const restoreVersion = useRestoreCardVersion("persona");
  const deleteVersion = useDeleteCardVersion("persona");
  const renameVersion = useRenameCardVersion("persona");
  const resetVersions = useResetCardVersions("persona");
  const [selectedVersion, setSelectedVersion] = useState<PersonaCardVersion | null>(null);
  const savedVersionCount = versions.filter((version) => !version.isCurrent).length;
  const getPersonaVersionTitle = (version: PersonaCardVersion) => getCardVersionTitle(version, localizeUi);
  const versionMutationPending =
    restoreVersion.isPending || deleteVersion.isPending || renameVersion.isPending || resetVersions.isPending;

  if (!personaId) return null;

  const currentSnapshot = buildCurrentPersonaSnapshot(currentData);

  const handleRestore = async (version: PersonaCardVersion) => {
    const confirmed = await showConfirmDialog({
      title: localizeUi("ui.personas.personaversionhistorypanel.restorePersonaVersion"),
      message: localizeUi("ui.personas.personaversionhistorypanel.restoreValue1ToValue2TheCurrentPersonaCardWill", {
        value1: currentData.name || localizeUi("ui.personas.personaversionhistorypanel.thisPersona"),
        value2: getPersonaVersionTitle(version),
      }),
      confirmLabel: localizeUi("ui.chat.databaseworkspaceapprovalcard.restore"),
    });
    if (!confirmed) return;
    try {
      await restoreVersion.mutateAsync({ id: personaId, versionId: version.id });
      toast.success(
        localizeUi("ui.personas.personaversionhistorypanel.restoredValue1", {
          value1: getPersonaVersionTitle(version),
        }),
      );
      setSelectedVersion(null);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : localizeUi("ui.personas.personaversionhistorypanel.failedToRestorePersonaVersion"),
      );
    }
  };

  const handleDeleteVersion = async (version: PersonaCardVersion) => {
    const confirmed = await showConfirmDialog({
      title: localizeUi("ui.personas.personaversionhistorypanel.deleteSavedVersion"),
      message: localizeUi("ui.personas.personaversionhistorypanel.deleteValue1FromVersionHistoryThisDoesNotChange", {
        value1: getPersonaVersionTitle(version),
      }),
      confirmLabel: localizeUi("lorebook.editor.batch.delete"),
      tone: "destructive",
    });
    if (!confirmed) return;
    try {
      await deleteVersion.mutateAsync({ id: personaId, versionId: version.id });
      toast.success(
        localizeUi("ui.personas.personaversionhistorypanel.deletedValue1", { value1: getPersonaVersionTitle(version) }),
      );
      setSelectedVersion((current) => (current?.id === version.id ? null : current));
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : localizeUi("ui.personas.personaversionhistorypanel.failedToDeletePersonaVersion"),
      );
    }
  };

  const handleRenameVersion = async (version: PersonaCardVersion) => {
    const nextVersion = await showPromptDialog({
      title: localizeUi("ui.cardversionhistory.renameVersion"),
      message: localizeUi("ui.cardversionhistory.renameVersionMessage", {
        value1: getPersonaVersionTitle(version),
      }),
      defaultValue: version.version,
      placeholder: localizeUi("ui.cardversionhistory.versionPlaceholder"),
      confirmLabel: localizeUi("ui.cardversionhistory.save"),
      tone: "accent",
    });
    const trimmedVersion = nextVersion?.trim();
    if (!trimmedVersion || trimmedVersion === version.version) return;
    try {
      await renameVersion.mutateAsync({ id: personaId, versionId: version.id, version: trimmedVersion });
      toast.success(
        localizeUi("ui.cardversionhistory.renamedVersion", {
          value1: getPersonaVersionTitle(version),
          value2: trimmedVersion,
        }),
      );
      setSelectedVersion(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : localizeUi("ui.cardversionhistory.failedToRenameVersion"));
    }
  };

  const handleResetVersions = async () => {
    const personaName = currentData.name || localizeUi("ui.personas.personaversionhistorypanel.thisPersona");
    const confirmed = await showConfirmDialog({
      title: localizeUi("ui.cardversionhistory.resetVersioningForValue1", { value1: personaName }),
      message: localizeUi("ui.cardversionhistory.resetVersioningMessage", { value1: personaName }),
      confirmLabel: localizeUi("ui.cardversionhistory.reset"),
      tone: "destructive",
    });
    if (!confirmed) return;
    try {
      await resetVersions.mutateAsync(personaId);
      toast.success(localizeUi("ui.cardversionhistory.resetVersioningSuccess", { value1: personaName }));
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
          {localizeUi("ui.personas.personaversionhistorypanel.versionHistory")}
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
              ? localizeUi("ui.personas.personaversionhistorypanel.loading")
              : localizeUi("ui.personas.personaversionhistorypanel.value1Saved", { value1: savedVersionCount })}
          </span>
        </div>
      </div>

      {versions.length === 0 ? (
        <p className="mt-2 text-[0.6875rem] leading-relaxed text-[var(--muted-foreground)]">
          {localizeUi("ui.personas.personaversionhistorypanel.previousPersonaStatesWillAppearHereAfterTheNext")}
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
                    : localizeUi("ui.personas.personaversionhistorypanel.compareWithCurrentPersona")
                }
              >
                <span className="block truncate text-[0.6875rem] font-medium text-[var(--foreground)]">
                  {getPersonaVersionTitle(version)}
                </span>
                <span className="block truncate text-[0.625rem] text-[var(--muted-foreground)]">
                  {formatCardVersionTimestamp(version.createdAt)}
                  {!version.isCurrent && version.source && version.source !== "manual"
                    ? localizeUi("ui.personas.personaversionhistorypanel.value1", { value1: version.source })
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
                    title={localizeUi("ui.personas.personaversionhistorypanel.compareWithCurrentPersona")}
                    aria-label={localizeUi("ui.personas.personaversionhistorypanel.compareWithCurrentPersona")}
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
                    title={localizeUi("ui.personas.personaversionhistorypanel.restoreThisVersion")}
                  >
                    {restoreVersion.isPending ? <Spinner size="sm" /> : <RotateCcw size="0.75rem" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteVersion(version)}
                    disabled={versionMutationPending}
                    className="mari-editor-action mari-editor-action--compact mari-editor-action--accent inline-flex h-7 w-7 rounded-lg p-0"
                    title={localizeUi("ui.personas.personaversionhistorypanel.deleteThisSavedVersion")}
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
            ? localizeUi("ui.personas.personaversionhistorypanel.compareValue1", {
                value1: getPersonaVersionTitle(selectedVersion),
              })
            : localizeUi("ui.personas.personaversionhistorypanel.compareVersion")
        }
        width="max-w-5xl"
        footer={
          selectedVersion ? (
            <button
              type="button"
              onClick={() => handleRestore(selectedVersion)}
              disabled={restoreVersion.isPending}
              className={SHEET_BUTTON_PRIMARY}
            >
              {restoreVersion.isPending ? <Spinner size="sm" /> : <RotateCcw size="0.75rem" />}
              {localizeUi("ui.personas.personaversionhistorypanel.restoreThisVersion")}
            </button>
          ) : undefined
        }
      >
        {selectedVersion && (
          <div className="flex max-h-[75vh] flex-col gap-4 overflow-y-auto">
            <div className="grid gap-3 rounded-xl border border-[var(--border)] bg-[var(--secondary)] p-3 text-xs md:grid-cols-2">
              <div>
                <p className="font-semibold text-[var(--foreground)]">
                  {localizeUi("ui.personas.personaversionhistorypanel.currentPersona")}
                </p>
                <p className="mt-1 text-[var(--muted-foreground)]">
                  {localizeUi("ui.personas.personaeditor.v")}
                  {currentData.personaVersion || "1.0"}
                  {currentData.comment
                    ? localizeUi("ui.personas.personaversionhistorypanel.value1", { value1: currentData.comment })
                    : ""}
                  {currentAvatarPath ? localizeUi("ui.personas.personaversionhistorypanel.hasAvatar") : ""}
                </p>
              </div>
              <div>
                <p className="font-semibold text-[var(--foreground)]">{getPersonaVersionTitle(selectedVersion)}</p>
                <p className="mt-1 text-[var(--muted-foreground)]">
                  {formatCardVersionTimestamp(selectedVersion.createdAt)}
                  {selectedVersion.reason
                    ? localizeUi("ui.personas.personaversionhistorypanel.value1", { value1: selectedVersion.reason })
                    : ""}
                  {selectedVersion.avatarPath ? localizeUi("ui.personas.personaversionhistorypanel.hasAvatar") : ""}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {PERSONA_VERSION_COMPARE_FIELDS.map((field) => {
                const currentValue = formatPersonaVersionValue(currentSnapshot, field.key);
                const savedValue = formatPersonaVersionValue(selectedVersion.data, field.key);
                const changed = currentValue !== savedValue;
                if (!changed && !currentValue && !savedValue) return null;
                return (
                  <div key={field.key} className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--foreground)]">
                        {field.labelKey ? localizeUi(field.labelKey) : field.label}
                      </span>
                      {changed && (
                        <span className="rounded-full bg-[var(--primary)]/10 px-2 py-0.5 text-[0.625rem] font-medium text-[var(--primary)]">
                          {localizeUi("ui.personas.personaversionhistorypanel.changed")}
                        </span>
                      )}
                    </div>
                    <div className="grid gap-2 md:grid-cols-2">
                      <div className="min-h-20 min-w-0 whitespace-pre-wrap break-words [overflow-wrap:anywhere] rounded-lg bg-[var(--secondary)] p-2 text-xs leading-relaxed text-[var(--foreground)]">
                        {currentValue ? (
                          <VersionDiffText current={currentValue} saved={savedValue} side="current" />
                        ) : (
                          <span className="text-[var(--muted-foreground)]">
                            {localizeUi("ui.personas.personaversionhistorypanel.empty")}
                          </span>
                        )}
                      </div>
                      <div className="min-h-20 min-w-0 whitespace-pre-wrap break-words [overflow-wrap:anywhere] rounded-lg bg-[var(--secondary)] p-2 text-xs leading-relaxed text-[var(--foreground)]">
                        {savedValue ? (
                          <VersionDiffText current={currentValue} saved={savedValue} side="saved" />
                        ) : (
                          <span className="text-[var(--muted-foreground)]">
                            {localizeUi("ui.personas.personaversionhistorypanel.empty")}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function PersonaConvoTab({
  personaId,
  formData,
  updateField,
}: {
  personaId: string | null;
  formData: PersonaFormData;
  updateField: <K extends keyof PersonaFormData>(key: K, value: PersonaFormData[K]) => void;
}) {
  return (
    <ConvoProfileFields
      kind="persona"
      entityKey={personaId ?? "new-persona"}
      baseName={formData.name}
      displayName={formData.convoDisplayName}
      onDisplayNameChange={(v) => updateField("convoDisplayName", v)}
      aboutMe={formData.aboutMe}
      onAboutMeChange={(v) => updateField("aboutMe", v)}
      behavior={formData.convoBehavior}
      onBehaviorChange={(b) => updateField("convoBehavior", b)}
    />
  );
}

function PersonaCardTab({
  formData,
  updateField,
  overhaul,
  wardrobeJumps,
  avatarPreview,
}: {
  formData: PersonaFormData;
  updateField: <K extends keyof PersonaFormData>(key: K, value: PersonaFormData[K]) => void;
  /** UI overhaul: optional fields show only when used or added. */
  overhaul?: { visible: ReadonlySet<string>; onAdd: (id: string) => void };
  wardrobeJumps: CardWardrobeJumps;
  /** The persona's picture, the wardrobe wand's reference for an outfit's picture. */
  avatarPreview: string | null;
}) {
  const { t: localizeUi } = useUiTranslation();
  const personaId = useUIStore((state) => state.personaDetailId);
  const seedHint = localizeUi("ui.cardFields.seedPlaceholder");
  const fields: CardFieldsTabField[] = [
    {
      key: "summary",
      sectionId: "persona-card-summary",
      mariField: "summary",
      title: localizeUi("ui.characters.summary.label"),
      subtitle: localizeUi("ui.cardFields.personaSummaryHelp"),
      placeholder: localizeUi("ui.characters.summary.placeholder") + " " + seedHint,
      rows: 4,
    },
    {
      key: "description",
      sectionId: "persona-card-description",
      title: localizeUi("chat.settings.inlineEditor.fields.description"),
      subtitle: localizeUi("ui.personas.descriptiontab.yourGeneralDescriptionThisIsSentInEveryPrompt"),
      helpText: PERSONA_DESCRIPTION_HELP,
      placeholder: localizeUi("ui.personas.descriptiontab.describeWhoYouAreYourRoleInTheStory") + " " + seedHint,
    },
    {
      key: "personality",
      sectionId: "persona-card-personality",
      mariField: "personality",
      title: localizeUi("chat.settings.inlineEditor.fields.personality"),
      subtitle: localizeUi("ui.personas.personacardtab.yourPersonalityTraitsTemperamentAndBehavioralPatterns"),
      helpText: PERSONA_PERSONALITY_HELP,
      placeholder: localizeUi("ui.personas.personacardtab.calmAndAnalyticalButQuickToActWhenSomeone") + " " + seedHint,
      rows: 8,
    },
    {
      key: "backstory",
      sectionId: "persona-card-backstory",
      mariField: "backstory",
      title: localizeUi("chat.settings.inlineEditor.fields.backstory"),
      subtitle: localizeUi("ui.personas.personacardtab.yourCharacterSHistoryOriginStoryAndFormativeLife"),
      helpText: PERSONA_BACKSTORY_HELP,
      placeholder: localizeUi("ui.personas.personacardtab.grewUpInAFrontierTownApprenticedUnderA") + " " + seedHint,
      rows: 12,
    },
    {
      key: "appearance",
      sectionId: "persona-card-appearance",
      mariField: "appearance",
      title: localizeUi("chat.settings.inlineEditor.fields.appearance"),
      subtitle: localizeUi(
        "ui.personas.personacardtab.physicalDescriptionHeightBuildHairEyesClothingDistinguishingFeatures",
      ),
      helpText: PERSONA_APPEARANCE_HELP,
      placeholder:
        localizeUi("ui.personas.personacardtab.averageHeightDarkHairWornLoosePrefersPracticalClothing") +
        " " +
        seedHint,
      rows: 8,
    },
    {
      key: "scenario",
      sectionId: "persona-card-scenario",
      mariField: "scenario",
      title: localizeUi("chat.settings.inlineEditor.fields.scenario"),
      subtitle: localizeUi("ui.personas.personacardtab.yourDefaultSituationOrContextWithinRoleplays"),
      helpText: PERSONA_SCENARIO_HELP,
      placeholder:
        localizeUi("ui.personas.personacardtab.aWanderingAdventurerSeekingAnswersAboutAMysteriousArtifact") +
        " " +
        seedHint,
      rows: 8,
    },
    {
      key: "publicFace",
      sectionId: "persona-card-public-face",
      mariField: "publicFace",
      title: localizeUi("chat.settings.inlineEditor.fields.publicFace"),
      subtitle: localizeUi("ui.cardFields.publicFace.subtitle"),
      helpText: localizeUi("ui.cardFields.publicFace.help"),
      placeholder: localizeUi("ui.cardFields.publicFace.placeholder"),
      rows: 8,
    },
    {
      key: "mes_example",
      sectionId: "persona-card-dialogue",
      mariField: "mes_example",
      title: localizeUi("chat.settings.inlineEditor.fields.exampleDialogue"),
      subtitle: localizeUi("ui.cardFields.personaDialogueHelp"),
      placeholder: localizeUi("ui.cardFields.personaDialoguePlaceholder") + " " + seedHint,
      rows: 10,
    },
  ];
  const characterSheet = useCharacterSheetReference("persona", personaId, formData);
  return (
    <div>
      <SectionHeader
        title={localizeUi("editor.tabs.card")}
        subtitle={localizeUi("ui.personas.personacardtab.writeYourCorePersonaCardFieldsInOneFocused")}
        helpText={localizeUi("ui.cardFields.personaCardHelp")}
      />
      <CardFieldsTab
        variant="persona"
        entityId={personaId}
        name={formData.name}
        values={formData}
        onFieldChange={(key, value) => updateField(key, value)}
        fields={
          overhaul ? fields.filter((field) => field.key === "description" || overhaul.visible.has(field.key)) : fields
        }
        imageAppearance={{
          enabled: formData.imageAppearanceEnabled,
          onToggle: (enabled) => updateField("imageAppearanceEnabled", enabled),
          value: formData.imageAppearance,
          onChange: (value) => updateField("imageAppearance", value),
          negative: formData.imageNegativeTags,
          onNegativeChange: (value) => updateField("imageNegativeTags", value),
          mariField: "imageAppearance",
        }}
        alternatives={formData.cardFieldAlternatives}
        wardrobe={formData.wardrobe.items}
        onWardrobeChange={(items) => updateField("wardrobe", { items })}
        wardrobeJumps={wardrobeJumps}
        avatarUrl={avatarPreview}
        characterSheet={characterSheet}
        showWardrobe={overhaul ? overhaul.visible.has("wardrobe") : true}
        onAlternativesChange={(next) => updateField("cardFieldAlternatives", next)}
        renderJumps={(labels) =>
          overhaul ? null : (
            <EditorSectionJumps
              items={PERSONA_CARD_SECTIONS.map((section) => ({
                id: section.id,
                label: "field" in section ? labels[section.field] : localizeUi(section.labelKey),
              }))}
            />
          )
        }
      />
      {overhaul ? (
        <AddFieldChips
          items={OVERHAUL_OPTIONAL_CARD_FIELDS.filter((field) => !overhaul.visible.has(field.id))}
          onAdd={overhaul.onAdd}
        />
      ) : null}
    </div>
  );
}

function PersonaLorebookTab({ personaId, personaName }: { personaId: string; personaName: string }) {
  const { t: localizeUi } = useUiTranslation();
  return (
    <div className="space-y-4">
      <SectionHeader
        title={localizeUi("ui.personas.personalorebooktab.personaLorebook")}
        subtitle={localizeUi("ui.personas.personalorebooktab.worldBuildingEntriesAttachedToYourPersona")}
        helpText={PERSONA_LOREBOOK_HELP}
      />
      <LorebookAssignmentSection ownerType="persona" ownerId={personaId} ownerName={personaName} />
    </div>
  );
}

function SectionHeader(props: Omit<CardProseSectionHeaderProps, "variant">) {
  return <CardProseSectionHeader {...props} variant="persona" />;
}
