import { CardImagesTab, SelfieInstructionsField } from "./CardImagesTab";
import { CardGalleryTab } from "./CardGalleryTab";
import { CardSpritesTab } from "./CardSpritesTab";
import { CardCharacterSheetSection, type CardCharacterSheetUpdate } from "./CardCharacterSheet";
import { CardVersionHistoryPanel } from "./CardVersionHistoryPanel";
import { cardDraftOfRow, useCardEditorSession, type CardSaveOutcome } from "../../hooks/use-card-editor-session";
import { useCardWriteLock } from "../../hooks/use-card-write-lock";
import { CardEditor } from "./CardEditor";
import { useWardrobeSpriteJumps } from "./use-wardrobe-sprite-jumps";
import { CardConvoSection } from "./CardConvoSection";
import { CardDetailsSection } from "./CardDetailsSection";
import { CardMetadataSection } from "./CardMetadataSection";
import { CardStorySection } from "./CardStorySection";
import { CardStatsSection } from "./CardStatsSection";
// ──────────────────────────────────────────────
// Character Editor — Full-page detail view
// Replaces the chat area when editing a character.
// Sections: Metadata, Card, Convo, Lorebook, Sprites, Gallery, Colors, Voice, Stats, Advanced
// ──────────────────────────────────────────────
import { useState, useEffect, useRef, useCallback, useMemo, useEffectEvent, useLayoutEffect } from "react";
import { toast } from "sonner";
import {
  useCharacter,
  useUpdateCharacter,
  useUploadAvatar,
  useRemoveAvatar,
  useDeleteCharacter,
  useDuplicateCharacter,
  useCreatePersona,
  useUploadPersonaAvatar,
  useCharacterSprites,
  useUploadCharacterGalleryImage,
  useSetCharacterGalleryImageAsAvatar,
  useTagCharacterGalleryImage,
} from "../../hooks/use-characters";
import { useUIStore } from "../../stores/ui.store";
import { useConnections } from "../../hooks/use-connections";
import { showChoiceDialog, showConfirmDialog } from "../../lib/app-dialogs";
import { estimateCharacterCardTokens, formatEstimatedTokens } from "../../lib/character-token-count";
import { dataImageUrlToFile } from "../../lib/data-image-file";
import { galleryCreateSeeds, saveGalleryCreation } from "../../lib/gallery-create-save";
import { formFieldValue, withFormFieldValue } from "../../lib/mari-editor-fields";
import { MariFieldReviewProvider, useMariFieldReview } from "../characters/MariFieldReview";
import { listEmbeddedCardChanges, readCharacterCardData } from "../../lib/character-import";
import { parsePngCharacterCard } from "../../lib/png-parser";
import { AvatarGenerationModal, type GalleryCreateResult } from "../ui/AvatarGenerationModal";
import { EditorAvatarTileActions } from "../ui/EditorAvatarTileActions";
import {
  ArrowRightLeft,
  IdCard,
  Copy,
  Trash2,
  Star,
  StarOff,
  Upload,
  Swords,
  UserPlus,
  MessageCircleQuestion,
  MessageCircle,
  FileText,
  Shirt,
  Palette,
  Volume2,
  Smile,
  MessagesSquare,
  CircleHelp,
  BookOpen,
  SlidersHorizontal,
  Info,
  Hash,
} from "lucide-react";
import { requestProfessorMariOpen } from "../../lib/professor-mari-open";
import { MariContextChip } from "../chat/MariContextChip";
import { DescriptionSplitDialog } from "../characters/DescriptionSplitDialog";
import { requestMariDescriptionSplit } from "../../lib/description-split-mari";
import { cn, generateClientId, getAvatarCropStyle } from "../../lib/utils";
import {
  applyDescriptionSplit,
  DESCRIPTION_SPLIT_VERSION,
  normalizeAvatarCrop,
  splitCharacterDescription,
  type DescriptionSplitResult,
} from "@marinara-engine/shared";
import { api } from "../../lib/api-client";
import { EntityAvatarLightbox } from "../ui/EntityAvatarLightbox";
import { usePrepareAvatarEdit, type EntityEditableImage } from "../../hooks/use-entity-image-edit";
import type { GalleryImageUploadMetadata } from "../../hooks/use-characters";
import { useCharacterCardUpdate } from "../characters/useCharacterCardUpdate";
import { type ContextMenuItem } from "../ui/ContextMenu";
import { ExportFormatDialog, type ExportFormatChoice } from "../ui/ExportFormatDialog";
import { useEditorSections } from "../../hooks/use-editor-sections";
import { useMariCompanionEditor, useMariEditorFields } from "../../hooks/use-mari-editor-fields";
import { useEditorLeaveSave } from "../../hooks/use-editor-leave-save";
import { useEditorSaveState } from "../../hooks/use-editor-save-state";
import { useMoveCard } from "../../hooks/use-move-card";
import { LazyEditorSection } from "../ui/LazyEditorSection";
import { leaveWithoutSaving } from "../../lib/editor-leave";
import {
  characterOnboardingSchema,
  normalizeWardrobeItems,
  independentCardFields,
  personaFromCard,
  type CardLibrary,
  type CharacterData,
  type CharacterOnboarding,
  type ConvoBehaviorConfig,
  type RPGStatsConfig,
  PROFESSOR_MARI_ID,
} from "@marinara-engine/shared";
import { parseTrackerCardColorConfig } from "../../lib/tracker-card-colors";
import { AVATAR_CROP_FIELD, cropAfterFailedUpload } from "./card-editor-fields";
import { useQuoteFormatter } from "../../hooks/use-quote-formatter";
import { useTranslation as useUiTranslation } from "react-i18next";
import { OnboardingTab } from "../characters/CharacterOnboardingTab";
import { DialogueTab } from "../characters/CharacterDialogueTab";
import { AdvancedTab } from "../characters/CharacterAdvancedTab";
import { VoiceTab } from "../characters/CharacterVoiceTab";
import { LorebookTab } from "../characters/CharacterLorebookTab";

// ── Tabs ──
const TABS = [
  { id: "metadata", label: "Basics", icon: IdCard, group: "Who they are", keywordsKey: "editor.keywords.cardBasics" },
  {
    id: "card",
    label: "Personality & story",
    icon: FileText,
    group: "Who they are",
    keywordsKey: "editor.keywords.cardStory",
  },
  {
    id: "appearance",
    label: "Appearance",
    labelKey: "editor.tabs.appearance",
    icon: Shirt,
    group: "How they look",
    keywordsKey: "editor.keywords.cardAppearance",
  },
  {
    id: "colors",
    label: "Colors",
    labelKey: "editor.tabs.colors",
    icon: Palette,
    group: "How they look",
    keywordsKey: "editor.keywords.cardColors",
  },
  { id: "images", label: "Images", icon: Smile, group: "How they look", keywordsKey: "editor.keywords.cardImages" },
  {
    id: "greetings",
    label: "Greetings & dialogue",
    icon: MessagesSquare,
    group: "How they talk",
    keywordsKey: "editor.keywords.cardGreetings",
  },
  {
    id: "onboarding",
    label: "Player Setup",
    icon: CircleHelp,
    group: "How they talk",
    keywordsKey: "editor.keywords.cardQuestions",
  },
  {
    id: "convo",
    label: "Conversation",
    labelKey: "editor.tabs.conversation",
    icon: MessageCircle,
    group: "How they talk",
    keywordsKey: "editor.keywords.cardConversation",
  },
  {
    id: "voice",
    label: "Voice",
    labelKey: "editor.tabs.voice",
    icon: Volume2,
    group: "How they talk",
    keywordsKey: "editor.keywords.cardVoice",
  },
  {
    id: "lorebook",
    label: "Lorebook",
    icon: BookOpen,
    group: "Their world",
    keywordsKey: "editor.keywords.cardLorebook",
  },
  { id: "stats", label: "Game stats", icon: Swords, group: "Their world", keywordsKey: "editor.keywords.cardStats" },
  {
    id: "advanced",
    label: "Prompts & scripts",
    icon: SlidersHorizontal,
    group: "Behind the scenes",
    keywordsKey: "editor.keywords.cardPrompts",
  },
  {
    id: "details",
    label: "Card details",
    icon: Info,
    group: "Behind the scenes",
    keywordsKey: "editor.keywords.cardDetails",
  },
] as const;

type TabId = (typeof TABS)[number]["id"];

// The Onboarding tab's own help. It lives in the catalog rather than beside the
// other CHARACTER_*_HELP constants: those are grandfathered English, and this one
// is new text, so the localization rule applies to it. Converting the whole set
// is tracked as its own follow-up, together with the Colors-tab help texts.
//
// Its wording names the lists rather than saying "the questions above": Character
// Questions render first, and their answers are the ones that never become a
// persona, so a positional phrase here would say the opposite of the truth.

const CHARACTER_DIALOGUE_HELP =
  "First Message opens a new chat. Alternate Greetings provide other opening options. Example Dialogue teaches voice and formatting; use <START> to separate examples and {{user}} / {{char}} as placeholders.";

const CHARACTER_ADVANCED_HELP =
  "Character-specific prompt controls. System Prompt is injected through the preset's character block, Post-History Instructions appear near generation time, and Depth Prompt inserts a reminder at a selected point in chat history.";

const CHARACTER_STATS_HELP =
  "HP is injected into the prompt so the AI knows the character's current health. Attributes are custom stats, like STR or DEX, that define the character's capabilities. The Character Tracker agent can adjust values based on combat, healing, and narrative events. Values set here serve as the initial/default state for new conversations.";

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

/**
 * The card editor (#10015 D4d-2b). AppShell mounts one per `${library}:${id}`, so a switch to another card is a
 * fresh screen: every in-flight guard below must also turn false on unmount.
 */
export function CardEditorScreen({ library, id }: { library: CardLibrary; id: string }) {
  const { t: localizeUi, i18n } = useUiTranslation();
  const characterId: string | null = library === "character" ? id : null;
  const characterInitialTab = useUIStore((s) => s.characterDetailInitialTab);
  const closeDetail = useUIStore((s) => s.closeCharacterDetail);
  const { data: rawCharacter, isLoading, refetch: refetchCharacter } = useCharacter(characterId);
  const updateCharacter = useUpdateCharacter();
  const updateSheet = useUpdateCharacter();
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

  // An old tab id or an unknown one is not a section: start on the first. Opening the same card again on another
  // section moves there, as in the persona editor.
  const [activeTab, setActiveTab] = useState<TabId>(
    () => TABS.find((tab) => tab.id === characterInitialTab)?.id ?? "metadata",
  );
  useEffect(() => {
    setActiveTab(TABS.find((tab) => tab.id === characterInitialTab)?.id ?? "metadata");
  }, [characterId, characterInitialTab]);
  // One draft against the loaded card (#10015 D4d-2a): dirty by value, refetches merged field by field, a save sends
  // only the changed fields.
  const session = useCardEditorSession({
    id: characterId,
    row: rawCharacter as ParsedCharacter | undefined,
    onConflict: (_conflicts, useServerValues) => {
      toast.warning(localizeUi("ui.characters.charactereditor.changedElsewhereKeptYourEdits"), {
        id: `character-rebase-${characterId}`,
        duration: 12_000,
        action: { label: localizeUi("ui.characters.charactereditor.useTheNewVersion"), onClick: useServerValues },
      });
    },
  });
  const {
    editVersion: cardEditVersion,
    setData: editCard,
    setComment: updateCharacterComment,
    adoptServerWrite,
    revert: revertSession,
    isDirty,
    saving,
    pendingSave,
  } = session;
  const formData = session.draft?.data ?? null;
  const formDataRef = session.dataRef;
  // One write at a time on this card (save, avatar, avatar removal, delete), as in the persona editor.
  const writeLock = useCardWriteLock(characterId);
  const { begin: beginWrite, finish: finishWrite } = writeLock;
  const avatarWriteTokenRef = useRef<string | null>(null);
  const saveRunRef = useRef<Promise<CardSaveOutcome> | null>(null);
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
    (characterInitialTab as TabId | null) ?? "metadata",
    activeTab,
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
  const characterComment = session.draft?.comment ?? "";
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const loadedAvatarPath =
    (rawCharacter as ParsedCharacter | undefined)?.id === characterId
      ? ((rawCharacter as ParsedCharacter).avatarPath ?? null)
      : null;
  useEffect(() => {
    setAvatarPreview(loadedAvatarPath);
  }, [characterId, loadedAvatarPath]);
  // A stats pool name commits on blur; while it is being typed it still counts as an unsaved edit.
  const [stagedInput, setStagedInput] = useState(false);
  // Counts staged input, so a save clears the flag only when nothing was typed into a staged input meanwhile.
  const stagedEpochRef = useRef(0);
  const markStagedInput = useCallback(() => {
    stagedEpochRef.current += 1;
    setStagedInput(true);
  }, []);
  // A switch starts clean; the pool name's blur commit (or Revert) clears the flag, never a refetch.
  const commitStagedInput = useCallback(() => setStagedInput(false), []);
  useEffect(() => {
    setStagedInput(false);
  }, [characterId]);
  const dirty = session.dirty || stagedInput;
  const activeCharacterIdRef = useRef<string | null>(characterId);
  const formatQuotes = useQuoteFormatter();
  // Bumped by Revert so tabs holding uncommitted input text start over from the restored form.
  const [revertEpoch, setRevertEpoch] = useState(0);
  const setEditorDirty = useUIStore((s) => s.setEditorDirty);
  const lorebookEmbedInFlightRef = useRef(false);
  const [lorebookEmbedding, setLorebookEmbedding] = useState(false);
  const setLorebookEmbedInFlight = useCallback((inFlight: boolean) => {
    lorebookEmbedInFlightRef.current = inFlight;
    setLorebookEmbedding(inFlight);
  }, []);
  const isLorebookEmbeddingInFlight = useCallback(() => lorebookEmbedInFlightRef.current, []);
  useEffect(() => {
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
    // Unmounted (a switch remounts the screen): an upload still reading or sending is no longer this editor's.
    return () => {
      activeCharacterIdRef.current = null;
    };
  }, [characterId]);

  const persistedCharacterName = useMemo(
    () => getPersistedCharacterName(rawCharacter as ParsedCharacter | undefined),
    [rawCharacter],
  );

  const updateField = useCallback(
    <K extends keyof CharacterData>(key: K, value: CharacterData[K]) => {
      const nextValue = formatCharacterFieldValue(key, value, formatQuotes);
      editCard((prev) => ({ ...prev, [key]: nextValue }));
    },
    [editCard, formatQuotes],
  );

  // Applies an edit to the latest form state, e.g. once greeting images finish downloading.
  const updateFormData = editCard;

  const setExtensionValue = useCallback(
    (key: string, value: unknown) => {
      editCard((prev) => ({ ...prev, extensions: { ...(prev.extensions ?? {}), [key]: value } }));
    },
    [editCard],
  );

  // The server already cleared the crop for a new avatar (or will put it back when the upload fails): the draft and
  // the loaded card move together, so it is no unsaved edit.
  const mirrorAvatarCrop = useCallback(
    (crop: unknown) => {
      adoptServerWrite((data) => {
        const extensions = { ...(data.extensions ?? {}) } as Record<string, unknown>;
        if (crop === undefined || crop === null) delete extensions.avatarCrop;
        else extensions.avatarCrop = crop;
        return { ...data, extensions: extensions as CharacterData["extensions"] };
      });
    },
    [adoptServerWrite],
  );

  // A failed avatar replacement (`cropAfterFailedUpload`): the stored crop is the loaded one again, and an unsaved
  // crop edit stays unsaved; `cropVersion` is the crop's edit count when the upload cleared it.
  const restoreAvatarCrops = useCallback(
    (stored: unknown, drafted: unknown, cropVersion: number) => {
      const { crop, unsaved } = cropAfterFailedUpload({
        stored,
        before: drafted,
        now: session.draftRef.current?.data.extensions?.avatarCrop,
        versionAtClear: cropVersion,
        versionNow: cardEditVersion(AVATAR_CROP_FIELD),
      });
      mirrorAvatarCrop(stored);
      if (unsaved) setExtensionValue("avatarCrop", crop);
    },
    [mirrorAvatarCrop, session.draftRef, cardEditVersion, setExtensionValue],
  );

  // Embedding a lorebook into the card mutates the character server-side
  // (data.character_book + the embeddedLorebook pointer). Mirror that mutation
  // in local formData immediately. Besides preserving dirty edits, this lets
  // the Embed action react before the query refetch.
  const handleLorebookEmbedded = useCallback(
    (lorebookId: string, characterBook: unknown) => {
      adoptServerWrite((prev) => {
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
    [adoptServerWrite],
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
    adoptServerWrite((prev) => {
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
  }, [adoptServerWrite, localizeUi]);

  const updateExtension = useCallback(
    (key: string, value: unknown) => {
      setExtensionValue(key, formatCharacterExtensionValue(key, value, formatQuotes));
    },
    [formatQuotes, setExtensionValue],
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
    touched: (fieldId) => formFieldValue(formData, fieldId) !== formFieldValue(session.base?.data ?? null, fieldId),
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
      // Wait for the whole save run (it releases the write lock), not only the PATCH. A draft typed back to the old
      // value during the save is clean only against the old card: what counts is the card after the save.
      const pending = saveRunRef.current ?? pendingSave.current;
      if (!pending && !isDirty()) return "clean";
      const previous = pending ? await pending : undefined;
      if (previous !== "failed" && (isDirty() ? await latestSave.current?.() : true)) {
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
    const server = cardDraftOfRow(fresh);
    if (!server) return;
    session.adoptServer(server);
    toast.dismiss(`character-rebase-${characterId}`);
    editCard((prev) =>
      Object.entries(mine).reduce((data, [fieldId, text]) => withFormFieldValue(data, fieldId, text), prev),
    );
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
    const saved = (await saveCard(DESCRIPTION_SPLIT_VERSION)) !== "failed";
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
    async (extensions: CardCharacterSheetUpdate) => {
      if (!characterId) return;
      await pendingSave.current;
      await updateSheet.mutateAsync({ id: characterId, data: { extensions } });
    },
    [characterId, pendingSave, updateSheet],
  );

  const handleGeneratedCharacterSheet = useCallback(
    async (dataUrl: string, metadata?: GalleryImageUploadMetadata) => {
      let file: File;
      try {
        file = dataImageUrlToFile(dataUrl, `${formData?.name || "character"}-sheet`);
      } catch {
        throw new Error(localizeUi("ui.characters.charactersheet.generatedSaveFailed"));
      }
      const uploaded = await uploadCharacterSheet.mutateAsync({ files: [file], ...metadata });
      const image = uploaded[0];
      if (!image) throw new Error(localizeUi("ui.characters.charactersheet.generatedSaveFailed"));
      await updateCharacterSheet({ characterSheetImageId: image.id });
      toast.success(localizeUi("ui.characters.charactersheet.created"));
    },
    [formData?.name, localizeUi, updateCharacterSheet, uploadCharacterSheet],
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
    const token = beginWrite("avatar");
    if (!token) return false;
    avatarWriteTokenRef.current = token;
    avatarUploadInFlightRef.current = true;
    setAvatarUploading(true);
    return true;
  }, [beginWrite]);

  const isCurrentAvatarUpload = useCallback((uploadToken: string, uploadCharacterId: string) => {
    const upload = latestAvatarUploadRef.current;
    return (
      upload?.token === uploadToken &&
      upload.characterId === uploadCharacterId &&
      activeCharacterIdRef.current === uploadCharacterId
    );
  }, []);

  const finishAvatarUpload = useCallback(
    (uploadToken: string, uploadCharacterId: string) => {
      const upload = latestAvatarUploadRef.current;
      if (upload?.token !== uploadToken || upload.characterId !== uploadCharacterId) return;
      latestAvatarUploadRef.current = null;
      avatarUploadInFlightRef.current = false;
      setAvatarUploading(false);
      if (avatarWriteTokenRef.current) finishWrite(avatarWriteTokenRef.current);
      avatarWriteTokenRef.current = null;
    },
    [finishWrite],
  );

  const handleSave = async () => (await saveCard()) === "saved";
  // A Keep or pre-send can outlast a render while it waits for the first PATCH.
  const latestSave = useRef<(() => Promise<boolean>) | null>(null);
  useLayoutEffect(() => {
    latestSave.current = handleSave;
    return () => {
      latestSave.current = null;
    };
  });
  // Saves the changed fields. `version` labels the version snapshot (the default is a manual save).
  const saveCard = async (version?: { source: string; reason: string }): Promise<CardSaveOutcome> => {
    if (!characterId || !formDataRef.current) return "failed";
    if (updateSheet.isPending) return "failed";
    // The server would reject the card; say why instead (the Onboarding
    // tab offers Start over). Also covers the leave-page save, which stays put.
    if (unreadableOnboarding) {
      toast.error(localizeUi("ui.characters.onboarding.unreadable"));
      return "failed";
    }
    if (avatarUploadInFlightRef.current) {
      toast.error(localizeUi("ui.characters.charactereditor.waitForTheCurrentAvatarUploadToFinishBefore"));
      return "failed";
    }
    if (lorebookEmbedInFlightRef.current) {
      toast.error(localizeUi("ui.characters.charactereditor.waitForTheEmbeddedLorebookUpdateToFinishBefore_5148080"));
      return "failed";
    }
    const writeToken = beginWrite("save");
    if (!writeToken) return "failed";
    const stagedAt = stagedEpochRef.current;
    // The run settles only after the lock is released, so a Keep or pre-send that waits on it can save again.
    const run = (async () => {
      try {
        return await session.save(
          (patch) =>
            updateCharacter.mutateAsync({
              id: characterId,
              data: patch.data,
              ...(patch.comment !== undefined && { comment: patch.comment }),
              ...(version && { versionSource: version.source, versionReason: version.reason }),
            }),
          (error) => {
            console.error("[CharacterEditor] Save failed:", error);
            toast.error(
              error instanceof Error
                ? error.message
                : localizeUi("ui.characters.charactereditor.failedToSaveCharacterCheckTheConsoleForDetails"),
            );
          },
        );
      } finally {
        finishWrite(writeToken);
      }
    })();
    saveRunRef.current = run;
    let outcome: CardSaveOutcome;
    try {
      outcome = await run;
    } finally {
      if (saveRunRef.current === run) saveRunRef.current = null;
    }
    if (outcome === "saved" && stagedEpochRef.current === stagedAt) setStagedInput(false);
    return outcome;
  };

  useEditorLeaveSave(
    `characterDetailId:${characterId}`,
    dirty,
    handleSave,
    saving || updateSheet.isPending || avatarUploading || lorebookEmbedding || writeLock.busy,
  );

  // A save that went through while the user typed on is neither saved nor "Not saved".
  const saveForState = async () => {
    const outcome = await saveCard();
    return outcome === "saved" ? true : outcome === "edited" ? undefined : false;
  };
  const revertForm = useCallback(() => {
    takenOverRef.current = null;
    revertSession();
    setStagedInput(false);
    setNewTag("");
    setRevertEpoch((epoch) => epoch + 1);
  }, [revertSession]);
  const saveState = useEditorSaveState({
    itemId: characterId,
    dirty,
    saving: saving || updateSheet.isPending || avatarUploading || lorebookEmbedding || writeLock.busy,
    save: saveForState,
    revert: revertForm,
  });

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
    const hasEdits = isDirty();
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
      cardUpdate.updateFromFile(file, isDirty());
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
    const storedAvatarCrop = session.baseRef.current?.data.extensions?.avatarCrop;
    const shouldClearAvatarCrop = fallbackAvatarCrop !== undefined || storedAvatarCrop !== undefined;

    const reader = new FileReader();
    reader.onload = async () => {
      if (!isCurrentAvatarUpload(uploadToken, uploadCharacterId)) return;
      const dataUrl = reader.result as string;
      setAvatarPreview(dataUrl);
      // Clear any saved avatarCrop — the new image almost certainly has different
      // framing, so the prior normalized crop coords are meaningless and would
      // produce a stale framing on the new file.
      if (shouldClearAvatarCrop) mirrorAvatarCrop(undefined);
      const cropVersion = cardEditVersion(AVATAR_CROP_FIELD);
      try {
        // Image only: an embedded card is applied through the card update instead (askAboutEmbeddedCard).
        await uploadAvatar.mutateAsync({ id: uploadCharacterId, avatar: dataUrl });
      } catch {
        if (!isCurrentAvatarUpload(uploadToken, uploadCharacterId)) return;
        setAvatarPreview(fallbackAvatarPreview);
        if (shouldClearAvatarCrop) restoreAvatarCrops(storedAvatarCrop, fallbackAvatarCrop, cropVersion);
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
      const storedAvatarCrop = session.baseRef.current?.data.extensions?.avatarCrop;
      const shouldClearAvatarCrop = fallbackAvatarCrop !== undefined || storedAvatarCrop !== undefined;

      setAvatarPreview(avatarDataUrl);
      if (shouldClearAvatarCrop) mirrorAvatarCrop(undefined);
      const cropVersion = cardEditVersion(AVATAR_CROP_FIELD);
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
          if (shouldClearAvatarCrop) restoreAvatarCrops(storedAvatarCrop, fallbackAvatarCrop, cropVersion);
        }
        throw error;
      } finally {
        finishAvatarUpload(uploadToken, uploadCharacterId);
      }
    },
    [
      avatarPreview,
      beginAvatarUpload,
      cardEditVersion,
      characterId,
      finishAvatarUpload,
      formData?.extensions.avatarCrop,
      isCurrentAvatarUpload,
      mirrorAvatarCrop,
      restoreAvatarCrops,
      saving,
      session.baseRef,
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
    // The dialog can outlive a switch to another card.
    if (!confirmed || useUIStore.getState().characterDetailId !== characterId) return;
    const writeToken = beginWrite("remove-avatar");
    if (!writeToken) return;

    try {
      await removeAvatar.mutateAsync(characterId);
      if (useUIStore.getState().characterDetailId !== characterId) return;
      // The server cleared the crop with the avatar.
      mirrorAvatarCrop(undefined);
      setAvatarPreview(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      toast.success(localizeUi("ui.characters.charactereditor.avatarRemoved"));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : localizeUi("ui.characters.charactereditor.failedToRemoveAvatar"),
      );
    } finally {
      finishWrite(writeToken);
    }
  }, [
    avatarPreview,
    beginWrite,
    characterId,
    finishWrite,
    formData?.name,
    mirrorAvatarCrop,
    removeAvatar,
    saving,
    localizeUi,
  ]);

  const handleDelete = async () => {
    if (!characterId) return;
    if (
      !(await showConfirmDialog({
        title: localizeUi("ui.characters.charactereditor.deleteCharacter_07d0983"),
        message: localizeUi("dialog.delete.namedPermanent", {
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
    // The dialog can outlive a switch to another card: never delete one and close the other.
    if (useUIStore.getState().characterDetailId !== characterId) return;
    const writeToken = beginWrite("delete");
    if (!writeToken) return;
    try {
      await deleteCharacter.mutateAsync(characterId);
      leaveWithoutSaving(closeDetail);
    } finally {
      finishWrite(writeToken);
    }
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
      : activeTab === "greetings"
        ? { field: "first_mes", value: formData.first_mes ?? "" }
        : null;

  const sectionHelp: Partial<Record<TabId, string>> = {
    metadata: localizeUi("editor.help.character.basics"),
    card: localizeUi("editor.help.character.story"),
    images: localizeUi("ui.cards.imagesTab.subtitle"),
    greetings: CHARACTER_DIALOGUE_HELP,
    onboarding: localizeUi("ui.characters.onboarding.tabHelp"),
    lorebook: CHARACTER_LOREBOOK_HELP,
    stats: CHARACTER_STATS_HELP,
    advanced: CHARACTER_ADVANCED_HELP,
  };
  const getSectionHead = (id: TabId) => ({
    help: sectionHelp[id],
    aside: (
      <>
        {characterId && mariChipField && (
          <MariContextChip
            entryPoint="character-editor"
            surface="character-editor"
            resource={{ kind: "character", id: characterId, label: formData.name }}
            field={mariChipField.field}
            value={mariChipField.value}
            subject={formData.name}
          />
        )}
        <span className="inline-flex items-center gap-1 tabular-nums">
          <Hash size="0.75rem" aria-hidden="true" />
          {formatEstimatedTokens(estimateCharacterCardTokens(formData), localizeUi)}
        </span>
      </>
    ),
  });
  const getSectionStatus = (id: TabId) => {
    const { extensions } = formData;
    const filled = (...values: unknown[]) => values.filter((value) => typeof value === "string" && value.trim()).length;
    const switched = (on: boolean) => localizeUi(on ? "editor.status.on" : "editor.status.off");
    switch (id) {
      case "metadata":
        return formData.name.trim()
          ? localizeUi("editor.status.done")
          : { text: localizeUi("editor.status.needsName"), tone: "bad" as const };
      case "card":
        return localizeUi("editor.status.ofTotal", {
          value: filled(
            formData.summary,
            formData.description,
            formData.personality,
            extensions.backstory,
            formData.scenario,
          ),
          total: 5,
        });
      case "appearance":
        return localizeUi(filled(extensions.appearance) ? "editor.status.written" : "editor.status.empty");
      case "greetings":
        return filled(formData.first_mes, ...formData.alternate_greetings) || localizeUi("editor.status.none");
      case "onboarding":
        return switched((storedOnboarding as CharacterOnboarding | undefined)?.enabled === true);
      case "convo":
        return localizeUi(
          filled(
            extensions.convoDisplayName,
            extensions.aboutMe,
            (extensions.convoBehavior as ConvoBehaviorConfig | undefined)?.instruction,
          )
            ? "editor.status.set"
            : "editor.status.notSet",
        );
      case "stats":
        return switched((extensions.rpgStats as RPGStatsConfig | undefined)?.enabled === true);
      case "advanced": {
        const count = filled(
          formData.system_prompt,
          formData.post_history_instructions,
          extensions.depth_prompt?.prompt,
        );
        return count ? localizeUi("editor.status.setCount", { value: count }) : localizeUi("editor.status.none");
      }
      case "details":
        return formData.character_version
          ? localizeUi("editor.status.version", { value: formData.character_version })
          : null;
      default:
        return null;
    }
  };

  const saveDisabled = !saveState.canSave || unreadableOnboarding;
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
  // The favourite star stays visible so its state shows at a glance; the rest sit behind "…".
  const headerActions = (
    <button
      type="button"
      onClick={() => updateExtension("fav", !formData.extensions.fav)}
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
      label: localizeUi("ui.characters.charactereditor.exportCharacter"),
      icon: <Upload size="0.75rem" />,
      onSelect: () => setExportDialogOpen(true),
    },
    ...cardUpdate.menuItems,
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
      label: localizeUi("ui.characters.charactereditor.duplicateCharacter"),
      icon: <Copy size="0.75rem" />,
      disabled: !characterId || duplicateCharacter.isPending,
      onSelect: () => {
        if (!characterId) return;
        duplicateCharacter.mutate(characterId, {
          onSuccess: () => {
            toast.success(localizeUi("ui.characters.charactereditor.characterDuplicated"));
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

  return (
    <MariFieldReviewProvider value={mariReview.value} entityId={characterId}>
      <div className="mari-editor-shell mari-editor-legacy-bridge flex flex-1 flex-col overflow-hidden">
        {cardUpdate.element}
        <ExportFormatDialog
          open={exportDialogOpen}
          title={localizeUi("ui.characters.charactereditor.exportCharacter_cdcda78")}
          description={localizeUi(
            "ui.characters.charactereditor.nativeKeepsMarinaraMetadataSpritesGalleryImagesAndAttached",
          )}
          compatibleDescription="Exports direct Chara Card V2 JSON without the Marinara wrapper."
          showPngOption
          onClose={() => setExportDialogOpen(false)}
          onSelect={(format: ExportFormatChoice) => {
            if (!characterId) return;
            setExportDialogOpen(false);
            if (format === "compatible-png") {
              void api.download(`/characters/${characterId}/export-png`, "character.png");
            } else {
              void api.download(`/characters/${characterId}/export?format=${format}`);
            }
          }}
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
              formData.scenario || formData.description || formData.personality,
              formData.name,
            ),
            onSave: handleGalleryCreation,
          }}
          defaultAvatarUrl={avatarPreview}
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
          tabs={TABS}
          activeTab={activeTab}
          onTabChange={scrollToSection}
          getSectionStatus={getSectionStatus}
          getSectionHead={getSectionHead}
          previewText={formData.first_mes}
          nameColor={formData.extensions.nameColor}
          dialogueColor={formData.extensions.dialogueColor}
          saveLabel={saveLabel}
          saveDisabled={saveDisabled}
          saveButtonClassName={saveButtonClass}
          onSave={() => void saveState.requestSave()}
          saveState={saveState}
          contentRef={contentRef}
          workingOffscreen={workingOffscreen}
          onRevealWorkingField={revealWorkingField}
          actionsSlot={headerActions}
          menuItems={headerMenuItems}
        >
          <section data-editor-section="metadata">
            <CardMetadataSection
              library="character"
              cardId={characterId}
              data={formData}
              comment={characterComment}
              onCommentChange={updateCharacterComment}
              updateField={updateField}
              updateExtension={updateExtension}
              newTag={newTag}
              setNewTag={setNewTag}
              avatar={{
                preview: avatarPreview,
                onUpload: () => fileInputRef.current?.click(),
                onEdit: avatarPreview && characterId ? () => void openAvatarEditor() : undefined,
                editing: prepareAvatarEdit.isPending,
                onOpenGallery: characterId ? () => scrollToSection("gallery") : undefined,
                onGenerate: () => setAvatarGeneratorOpen(true),
                generationAvailable: imageGenerationAvailable,
                uploading: avatarUploading,
                busy: writeLock.busy,
                onRemove: handleAvatarRemove,
                removing: removeAvatar.isPending,
              }}
            />
          </section>
          {/* Renders the "card", "appearance", "colors" and "greetings" sections: one Prof. Mari draft covers them all. */}
          <CardStorySection
            library="character"
            cardId={characterId}
            data={formData}
            updateField={updateField}
            updateExtension={updateExtension}
            editData={updateFormData}
            avatarUrl={avatarPreview}
            wardrobeJumps={wardrobeJumps.wardrobe}
            renderDialogue={({ card, actions, footer }) => (
              <DialogueTab
                formData={formData}
                updateField={updateField}
                updateFormData={updateFormData}
                card={card}
                exampleActions={actions}
                exampleFooter={footer}
              />
            )}
          />
          <section data-editor-section="onboarding">
            <OnboardingTab characterId={characterId} formData={formData} updateExtension={updateExtension} />
          </section>
          <section data-editor-section="convo">
            <CardConvoSection
              library="character"
              cardId={characterId}
              data={formData}
              onFieldChange={updateExtension}
            />
          </section>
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
          <section data-editor-section="images">
            {characterId && (
              <CardImagesTab
                entityKey={characterId}
                onJump={scrollToSection}
                onOpenAppearance={() => {
                  const appearance = document.getElementById("character-card-appearance");
                  if (appearance) scrollToElement(appearance);
                }}
                sheet={
                  <CardCharacterSheetSection
                    library="character"
                    cardId={characterId}
                    cardName={formData.name ?? ""}
                    characterSheetImageId={
                      typeof formData.extensions.characterSheetImageId === "string"
                        ? formData.extensions.characterSheetImageId
                        : null
                    }
                    useAsReference={formData.extensions.useCharacterSheetAsReference === true}
                    onChange={updateCharacterSheet}
                    saving={saving || updateSheet.isPending}
                    onCreateCharacterSheet={() => setCharacterSheetGeneratorOpen(true)}
                  />
                }
                instructions={
                  <SelfieInstructionsField
                    value={(formData.extensions.conversationImageInstructions as string) ?? ""}
                    onChange={(value) => updateExtension("conversationImageInstructions", value)}
                  />
                }
                sprites={
                  <CardSpritesTab
                    library="character"
                    cardId={characterId}
                    cardName={formData.name}
                    defaultAppearance={imageAppearanceGeneratorSeed(
                      formData.extensions,
                      (formData.extensions.appearance as string) ?? formData.description,
                    )}
                    defaultAvatarUrl={avatarPreview}
                    wardrobe={wardrobeJumps.sprites(normalizeWardrobeItems(formData.extensions.wardrobe))}
                  />
                }
                gallery={
                  <CardGalleryTab
                    library="character"
                    cardId={characterId}
                    cardName={formData.name}
                    onCreateCharacterSheet={() => setGalleryCreateOpen(true)}
                  />
                }
              />
            )}
          </section>
          <section data-editor-section="stats">
            <CardStatsSection
              key={revertEpoch}
              library="character"
              cardId={characterId}
              data={formData}
              updateExtension={updateExtension}
              onDraftChange={markStagedInput}
              onDraftCommit={commitStagedInput}
              avatarUrl={avatarPreview}
            />
          </section>
          <section data-editor-section="advanced">
            <AdvancedTab
              formData={formData}
              updateField={updateField}
              updateExtension={updateExtension}
              characterId={characterId}
            />
          </section>
          <section data-editor-section="details">
            <CardDetailsSection
              library="character"
              cardId={characterId}
              data={formData}
              updateField={updateField}
              updateExtension={updateExtension}
              onSplitDescription={() => handleSplitDescription()}
              history={
                <CardVersionHistoryPanel
                  library="character"
                  cardId={characterId}
                  cardName={formData.name}
                  currentData={formData}
                  currentVersionLabel={formData.character_version}
                  currentComment={characterComment}
                  currentAvatarPath={avatarPreview}
                  hasUnsavedChanges={dirty}
                  compareFields={VERSION_COMPARE_FIELDS}
                  formatField={getVersionFieldValue}
                />
              }
            />
          </section>
        </CardEditor>
      </div>
    </MariFieldReviewProvider>
  );
}

const VERSION_COMPARE_FIELDS: Array<{ key: string; label: string; labelKey?: string }> = [
  { key: "name", label: "Name" },
  { key: "summary", label: "Summary" },
  { key: "description", label: "Description" },
  { key: "personality", label: "Personality" },
  { key: "scenario", label: "Scenario" },
  { key: "first_mes", label: "First Message" },
  { key: "mes_example", label: "Example Dialogue" },
  { key: "extensions.backstory", label: "Backstory" },
  { key: "extensions.appearance", label: "Appearance" },
  { key: "extensions.publicFace", label: "Public Face", labelKey: "chat.settings.inlineEditor.fields.publicFace" },
  { key: "extensions.imageAppearance", label: "Image Appearance Override" },
  { key: "extensions.imageAppearanceEnabled", label: "Use Image Appearance Override" },
  {
    key: "extensions.imageNegativeTags",
    label: "Negative Image Tags",
    labelKey: "ui.cards.appearanceImageTags.negativeTags",
  },
  { key: "creator_notes", label: "Creator Notes" },
  { key: "system_prompt", label: "System Prompt" },
  { key: "post_history_instructions", label: "Post-History Instructions" },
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
