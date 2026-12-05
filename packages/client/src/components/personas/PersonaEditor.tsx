import { CardProseSectionHeader as SectionHeader } from "../cards/CardProse";
import { CardImagesTab } from "../cards/CardImagesTab";
import { CardGalleryTab } from "../cards/CardGalleryTab";
import { CardSpritesTab } from "../cards/CardSpritesTab";
import { CardCharacterSheetSection } from "../cards/CardCharacterSheet";
import { CardVersionHistoryPanel } from "../cards/CardVersionHistoryPanel";
import { appendNewTags, CardTagsField } from "../cards/CardTagsField";
import { ClassicCardSection } from "../overhaul/ClassicCardSection";
import { cardDraftOfRow, useCardEditorSession, type CardEditorRow } from "../../hooks/use-card-editor-session";
import { useCardWriteLock } from "../../hooks/use-card-write-lock";
import { AVATAR_CROP_FIELD, cardFieldValuesEqual, type CardDraft } from "../cards/card-editor-fields";
import { personaFormFromPersona, personaOfCard, withPersonaField, type PersonaFormData } from "./persona-card-view";
import { CardEditor } from "../cards/CardEditor";
import { CardFieldsTab, type CardFieldsTabField } from "../cards/CardFieldsTab";
import { useWardrobeSpriteJumps, type CardWardrobeJumps } from "../cards/use-wardrobe-sprite-jumps";
import { CardRpgFields, DEFAULT_RPG_STATS } from "../cards/CardRpgFields";
import { CardColors } from "../cards/CardColors";
import { CardIdentityFields } from "../cards/CardIdentityFields";
import { CardPictureBand } from "../cards/CardPictureBand";
import { NameAliasesSection } from "../ui/NameAliasesSection";
// ──────────────────────────────────────────────
// Persona Editor — Full-page detail view
// Replaces the chat area when editing a persona.
// Sections: Basics, Personality & story, Appearance, Colors, Images, Dialogue, Conversation,
// Lorebook, Game stats, Card details
// ──────────────────────────────────────────────
import { useState, useEffect, useLayoutEffect, useRef, useCallback, useEffectEvent, useMemo } from "react";
import { toast } from "sonner";
import {
  useCreateCharacter,
  useCharacter,
  useUpdateCharacter,
  useUploadAvatar,
  useUploadPersonaAvatar,
  useRemovePersonaAvatar,
  useDeletePersona,
  useDuplicatePersona,
  useUploadPersonaGalleryImage,
  useSetPersonaGalleryImageAsAvatar,
  useTagPersonaGalleryImage,
  type CardGalleryImage,
} from "../../hooks/use-characters";
import { useConnections } from "../../hooks/use-connections";
import { useUIStore } from "../../stores/ui.store";
import {
  IdCard,
  FileText,
  Shirt,
  Palette,
  Smile,
  MessagesSquare,
  BookOpen,
  Swords,
  Info,
  Trash2,
  Plus,
  X,
  Upload,
  Copy,
  UserPlus,
  ArrowRightLeft,
  MessageCircle,
  MessageCircleQuestion,
  Hash,
} from "lucide-react";
import { estimatePersonaTokens } from "@marinara-engine/shared";
import { cardFromPersona, defaultPersonaBars, independentCardFields } from "@marinara-engine/shared";
import { cn, copyToClipboard, generateClientId, getAvatarCropStyle } from "../../lib/utils";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { dataImageUrlToFile } from "../../lib/data-image-file";
import { HelpTooltip } from "../ui/HelpTooltip";
import type { ContextMenuItem } from "../ui/ContextMenu";
import { RulesetSheetsSection } from "../rulesets/RulesetSheetsSection";
import { PersonaCombatIconSection } from "../characters/GameModeIconSection";
import { StatIconPicker } from "../ui/StatIconPicker";
import { MacroTextarea } from "../ui/MacroTextarea";
import { api, formatFirstApiValidationIssue } from "../../lib/api-client";
import { EntityAvatarLightbox } from "../ui/EntityAvatarLightbox";
import { usePrepareAvatarEdit, type EntityEditableImage } from "../../hooks/use-entity-image-edit";
import type { GalleryImageUploadMetadata } from "../../hooks/use-characters";
import { serializeTrackerCardColorConfig } from "../../lib/tracker-card-colors";
import {
  getStatNameOccurrence,
  remapStatIconAssignments,
  resolveStatIconAssignment,
  setStatIconAssignment,
} from "../../lib/stat-icon-assignments";
import { useCharacterSprites } from "../../hooks/use-characters";
import { AvatarGenerationModal, type GalleryCreateResult } from "../ui/AvatarGenerationModal";
import { galleryCreateSeeds, saveGalleryCreation } from "../../lib/gallery-create-save";
import { EditorAvatarTileActions } from "../ui/EditorAvatarTileActions";
import { ExportFormatDialog, type ExportFormatChoice } from "../ui/ExportFormatDialog";
import { requestProfessorMariOpen } from "../../lib/professor-mari-open";
import { formFieldValue } from "../../lib/mari-editor-fields";
import { useMariCompanionEditor, useMariEditorFields } from "../../hooks/use-mari-editor-fields";
import { MariFieldReview, MariFieldReviewProvider, useMariFieldReview } from "../characters/MariFieldReview";
import { useEditorSections } from "../../hooks/use-editor-sections";
import { useEditorLeaveSave } from "../../hooks/use-editor-leave-save";
import { useEditorSaveState } from "../../hooks/use-editor-save-state";
import { useMoveCard } from "../../hooks/use-move-card";
import { LazyEditorSection } from "../ui/LazyEditorSection";
import { leaveWithoutSaving } from "../../lib/editor-leave";
import { SettingsSwitch } from "../panels/settings/SettingControls";
import {
  normalizeRpgStatPools,
  type CharacterData,
  type PersonaCardSnapshot,
  type PersonaStatBar,
  type PersonaStatsConfig,
  type RPGStatsConfig,
  type TrackerCardColorConfig,
} from "@marinara-engine/shared";
import { useQuoteFormatter } from "../../hooks/use-quote-formatter";
import { LorebookAssignmentSection } from "../lorebooks/LorebookAssignmentSection";
import { formatEstimatedTokens } from "../../lib/character-token-count";
import { ConvoProfileFields } from "../characters/ConvoProfileFields";
import { useTranslation, useTranslation as useUiTranslation } from "react-i18next";
import { ColorField } from "../ui/ColorPicker";

// ── Tabs ──
// One section at a time, grouped like the Character editor. Old ids such as `sprites` and `gallery` are
// subsections now and still resolve, so a saved link or a Prof. Mari jump keeps working.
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
    label: "Dialogue",
    icon: MessagesSquare,
    group: "How they talk",
    keywordsKey: "editor.keywords.cardGreetings",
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
    id: "lorebook",
    label: "Lorebook",
    icon: BookOpen,
    group: "Their world",
    keywordsKey: "editor.keywords.cardLorebook",
  },
  { id: "stats", label: "Game stats", icon: Swords, group: "Their world", keywordsKey: "editor.keywords.cardStats" },
  {
    id: "details",
    label: "Card details",
    icon: Info,
    group: "Behind the scenes",
    keywordsKey: "editor.keywords.cardDetails",
  },
] as const;

type TabId = (typeof TABS)[number]["id"];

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

const PERSONA_COLORS_HELP =
  "Name color is applied to your persona's display name in chat. Gradients use CSS linear-gradient. Dialogue color applies to text inside dialogue quotation marks and can optionally be bolded from Settings. Box color sets the background color of your persona's message bubble. An empty dialogue color uses the default from Settings > Appearance; other empty fields use theme colors.";

const PERSONA_STATS_HELP =
  "Status bars represent your persona's physical and mental state, such as hunger, energy, or mood. The Persona Stats agent adjusts values realistically based on what happens in the narrative. Bars are displayed in the HUD widget during chat with color-coded gradients. Values set here serve as the initial defaults for new conversations.";

const PERSONA_RPG_ATTRIBUTES_HELP =
  "HP is injected into the prompt so the AI knows your persona's current health. Attributes are custom stats, like STR or DEX, that define your persona's capabilities. The Character Tracker agent can adjust values based on combat, healing, and narrative events. Values set here serve as the initial/default state for new conversations.";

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
  const personaInitialTab = useUIStore((s) => s.personaDetailInitialTab);
  const closeDetail = useUIStore((s) => s.closePersonaDetail);
  // The card read: the same door, query and session as the character editor (#10015 D4d-2a).
  const { data: cardRead, isLoading, refetch: refetchCard } = useCharacter(personaId);
  const rawCard = cardRead as (CardEditorRow & { avatarPath?: string | null }) | undefined;
  const createCharacter = useCreateCharacter();
  const updateCharacter = useUpdateCharacter();
  const uploadCharacterAvatar = useUploadAvatar();
  const uploadAvatar = useUploadPersonaAvatar();
  const removeAvatar = useRemovePersonaAvatar();
  const setGalleryImageAsAvatar = useSetPersonaGalleryImageAsAvatar(personaId ?? "");
  const deletePersona = useDeletePersona();
  const duplicatePersona = useDuplicatePersona();
  const moveCard = useMoveCard();
  const uploadCharacterSheet = useUploadPersonaGalleryImage(personaId ?? "");
  const { data: connectionsList } = useConnections();

  // An old tab id (`sprites`) or an unknown one is not a section: start on the first, and let the
  // editor's section hook open the subsection the id names.
  const [activeTab, setActiveTab] = useState<TabId>(
    () => TABS.find((tab) => tab.id === personaInitialTab)?.id ?? "metadata",
  );
  useEffect(() => {
    setActiveTab(TABS.find((tab) => tab.id === personaInitialTab)?.id ?? "metadata");
  }, [personaId, personaInitialTab]);
  // ── Editor state machine ──
  // The draft and the authoritative baseline are each held in a ref *and* in
  // state, always written together through the commit helpers below. The refs are
  // what asynchronous save/upload continuations read, so reconciliation never
  // depends on a render having happened; the state is what re-renders the UI.
  // One card draft against the loaded card; the sections read the persona's flat form derived from it and write one
  // field at a time back to its card path. Dirty compares values, a save sends only the changed fields.
  const card = useCardEditorSession({ id: personaId, row: rawCard });
  const formOf = useCallback(
    (draft: CardDraft | null) =>
      draft && personaId
        ? personaFormFromPersona(personaOfCard(draft.data, { id: personaId, comment: draft.comment, avatarPath: null }))
        : null,
    [personaId],
  );
  const formData = useMemo(() => formOf(card.draft), [formOf, card.draft]);
  const baselineForm = useMemo(() => formOf(card.base), [formOf, card.base]);
  const cardDraftRef = card.draftRef;
  const cardEditVersion = card.editVersion;
  /** The form as of now, for handlers that outlive a render. */
  const formDataRef = useMemo(
    () => ({
      get current() {
        return formOf(cardDraftRef.current);
      },
    }),
    [formOf, cardDraftRef],
  );
  const { setData: editCard, setComment: editComment, adoptServerWrite, revert: revertCard, isDirty, saving } = card;
  const saveCard = card.save;
  const { contentRef, scrollToSection, scrollToElement } = useEditorSections(
    personaId,
    !!formData,
    (personaInitialTab as TabId | null) ?? "metadata",
    activeTab,
    setActiveTab,
  );
  const wardrobeJumps = useWardrobeSpriteJumps(scrollToSection, scrollToElement, personaId);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  // The preview follows the card's avatar; an upload shows its picture until the new path arrives.
  const loadedAvatarPath = rawCard?.id === personaId ? (rawCard?.avatarPath ?? null) : null;
  useEffect(() => {
    setAvatarPreview(loadedAvatarPath);
  }, [personaId, loadedAvatarPath]);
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

  const [characterSheetGeneratorOpen, setCharacterSheetGeneratorOpen] = useState(false);
  const [galleryCreateOpen, setGalleryCreateOpen] = useState(false);
  const tagGalleryCreation = useTagPersonaGalleryImage(personaId ?? "");
  const { data: characterSheetSprites } = useCharacterSprites(
    characterSheetGeneratorOpen || galleryCreateOpen ? personaId : null,
  );
  /** Identity token invalidated on Persona switch and unmount, so a stale
   *  completion can still update shared caches but never local editor state. */
  const editorSessionRef = useRef<string>(generateClientId());
  /** The single write lock, shared with the character editor (use-card-write-lock). */
  const {
    tokenRef: mutationTokenRef,
    kindRef: mutationKindRef,
    kind: mutationKind,
    begin: beginMutation,
    finish: finishMutation,
  } = useCardWriteLock(personaId);
  const formatQuotes = useQuoteFormatter();
  const setEditorDirty = useUIStore((s) => s.setEditorDirty);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Dirty is a value comparison against the loaded card, so a field edited and then reverted stops being dirty and
  // stops being sent.
  const dirty = card.dirty;
  useEffect(() => {
    setEditorDirty(dirty);
  }, [dirty, setEditorDirty]);

  const mutationBusy = mutationKind !== null;
  const avatarUploading = mutationKind === "avatar" || mutationKind === "gallery-avatar";

  /** True while the completion still belongs to the mounted editor session.
   *  Anything else may touch caches but not local state. */
  const isCurrentEditorSession = useCallback((session: string) => editorSessionRef.current === session, []);
  const imageGenerationAvailable =
    Array.isArray(connectionsList) &&
    (connectionsList as Array<{ provider?: string }>).some((connection) => connection.provider === "image_generation");

  /** A new or removed avatar: the server already dropped the crop framed for the old picture (or kept it, when the
   *  upload failed). Draft and loaded card move together, so it is no unsaved edit. */
  const mirrorAvatarCrop = useCallback(
    (crop: unknown) => {
      adoptServerWrite((data) => withPersonaField(data, "avatarCrop", crop ?? null));
    },
    [adoptServerWrite],
  );

  // A new picture from anywhere (another tab, Prof. Mari, a gallery): a crop framed for the old one doesn't fit it, so
  // the stored crop comes in with the new path, unsaved crop edit or not. The same picture keeps an unsaved crop.
  const seenAvatarRef = useRef<{ id: string; path: string | null } | null>(null);
  const storedAvatarCrop = rawCard?.id === personaId ? cardDraftOfRow(rawCard)?.data.extensions?.avatarCrop : undefined;
  const followAvatarPath = useEffectEvent((path: string | null) => {
    if (!personaId || rawCard?.id !== personaId) return;
    const seen = seenAvatarRef.current;
    seenAvatarRef.current = { id: personaId, path };
    if (seen?.id === personaId && seen.path !== path) mirrorAvatarCrop(storedAvatarCrop);
  });
  useEffect(() => {
    followAvatarPath(loadedAvatarPath);
  }, [personaId, loadedAvatarPath]);

  // Forced teardown (unmount, or a Persona switch that never re-hydrates) drops the
  // local identity so an in-flight completion can still update shared caches through
  // the hooks but can no longer write this editor's state.
  useLayoutEffect(() => {
    setAvatarEditImage(null);
    // The write lock releases itself on the same switch.
    return () => {
      editorSessionRef.current = generateClientId();
    };
  }, [personaId]);

  const updateField = useCallback(
    <K extends keyof PersonaFormData>(key: K, value: PersonaFormData[K]) => {
      const nextValue = formatPersonaFieldValue(key, value, formatQuotes);
      // The row's comment rides beside the card; every other field has a card path.
      if (key === "comment") editComment(nextValue as string);
      else editCard((data) => withPersonaField(data, key, nextValue));
    },
    [editCard, editComment, formatQuotes],
  );

  const handleGeneratedCharacterSheet = useCallback(
    async (dataUrl: string, metadata?: GalleryImageUploadMetadata) => {
      let file: File;
      try {
        file = dataImageUrlToFile(dataUrl, `${formData?.name || "persona"}-sheet`);
      } catch {
        throw new Error(localizeUi("ui.characters.charactersheet.generatedSaveFailed"));
      }
      const uploaded = await uploadCharacterSheet.mutateAsync({ files: [file], ...metadata });
      const image = uploaded[0];
      if (!image) throw new Error(localizeUi("ui.characters.charactersheet.generatedSaveFailed"));
      updateField("characterSheetImageId", image.id);
      toast.success(localizeUi("ui.characters.charactersheet.created"));
    },
    [formData?.name, localizeUi, updateField, uploadCharacterSheet],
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

  /**
   * "saved": the save landed and no later draft change is unsaved. "edited": the request went through but the user
   * typed during it. "failed": the request was refused, invalid or rejected.
   */
  const saveRequest = useCallback(async (): Promise<"saved" | "edited" | "failed"> => {
    const draft = formDataRef.current;
    if (!personaId || !draft) return "failed";
    // Rejected locally: an empty name never reaches the network and the draft is kept.
    if (!draft.name.trim()) {
      toast.error(localizeUi("ui.personas.personaeditor.nameIsRequired"));
      return "failed";
    }
    if (!isDirty()) return "saved";

    const saveToken = beginMutation("save");
    if (!saveToken) return "failed";
    const editorSession = editorSessionRef.current;
    const savedPersonaId = personaId;
    try {
      // The card route answers with the card row, which the session merges as this save's answer.
      return await saveCard(
        (patch) =>
          updateCharacter.mutateAsync({
            id: savedPersonaId,
            data: patch.data,
            ...(patch.comment !== undefined && { comment: patch.comment }),
          }),
        (error) => {
          if (!isCurrentEditorSession(editorSession)) return;
          console.error("[PersonaEditor] Save failed:", error);
          toast.error(
            formatFirstApiValidationIssue(error, localizeUi("ui.personas.personaeditor.failedToSavePersona")),
          );
        },
      );
    } finally {
      finishMutation(saveToken);
    }
  }, [
    formDataRef,
    beginMutation,
    finishMutation,
    isCurrentEditorSession,
    isDirty,
    localizeUi,
    personaId,
    saveCard,
    updateCharacter,
  ]);

  /** Resolves true when the save landed and no later draft change is still unsaved. */
  const handleSave = useCallback(async () => (await saveRequest()) === "saved", [saveRequest]);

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
    }: {
      avatar: string;
      filename: string;
      operationToken: string;
      uploadPersonaId: string;
      session: string;
      previousAvatarPreview: string | null;
    }) => {
      const stillCurrent = () => isCurrentEditorSession(session) && mutationTokenRef.current === operationToken;
      if (!stillCurrent()) return false;

      // The server drops the crop framed for the old picture; so does the editor, at once.
      const previousCrop = cardDraftRef.current?.data.extensions?.avatarCrop;
      const storedCrop = card.baseRef.current?.data.extensions?.avatarCrop;
      setAvatarPreview(avatar);
      mirrorAvatarCrop(undefined);
      const cropVersion = cardEditVersion(AVATAR_CROP_FIELD);

      try {
        // The new path arrives with the card refetch the upload's cache sync starts.
        await uploadAvatar.mutateAsync({ id: uploadPersonaId, avatar, filename });
        return stillCurrent();
      } catch (error) {
        if (stillCurrent()) {
          setAvatarPreview(previousAvatarPreview);
          // The stored crop is the loaded one again; an unsaved crop edit stays unsaved, and one framed during the
          // upload (after it cleared the crop) wins over the one from before. Only an edit counts; a refetch that
          // brought the stored crop back is none.
          const editedDuring = cardEditVersion(AVATAR_CROP_FIELD) !== cropVersion;
          const keep = editedDuring ? cardDraftRef.current?.data.extensions?.avatarCrop : previousCrop;
          mirrorAvatarCrop(storedCrop);
          if (!cardFieldValuesEqual(storedCrop, keep)) {
            editCard((data) => withPersonaField(data, "avatarCrop", keep ?? null));
          }
        }
        throw error;
      }
    },
    [
      card.baseRef,
      cardEditVersion,
      cardDraftRef,
      editCard,
      mirrorAvatarCrop,
      isCurrentEditorSession,
      mutationTokenRef,
      uploadAvatar,
    ],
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
      await removeAvatar.mutateAsync(personaId);
      if (!isCurrentEditorSession(session)) return;
      mirrorAvatarCrop(undefined);
      // A just-uploaded avatar can still be the preview before the card read catches up.
      setAvatarPreview(null);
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
    mirrorAvatarCrop,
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

    const reader = new FileReader();
    reader.onload = () => {
      void replaceAvatar({
        avatar: reader.result as string,
        filename: `persona-${uploadPersonaId}-${Date.now()}.${file.name.split(".").pop()}`,
        operationToken: mutationToken,
        uploadPersonaId,
        session,
        previousAvatarPreview: fallbackAvatarPreview,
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
          await setGalleryImageAsAvatar.mutateAsync(sourceImageId);
          if (isCurrentEditorSession(session) && mutationTokenRef.current === mutationToken) {
            mirrorAvatarCrop(undefined);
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
        });
        if (replaced) toast.success(localizeUi("ui.personas.personaeditor.personaAvatarGenerated"));
      } finally {
        finishMutation(mutationToken);
      }
    },
    [
      avatarPreview,
      mutationTokenRef,
      beginMutation,
      finishMutation,
      localizeUi,
      personaId,
      replaceAvatar,
      uploadCharacterSheet,
      setGalleryImageAsAvatar,
      isCurrentEditorSession,
      mirrorAvatarCrop,
    ],
  );

  /** Assigning a gallery image replaces the avatar, so it shares the editor mutex
   *  and reconciles the same way an upload does. */
  const handleSetGalleryAvatar = useCallback(
    (image: CardGalleryImage) => {
      if (!personaId) return;
      const mutationToken = beginMutation("gallery-avatar");
      if (!mutationToken) return;
      const session = editorSessionRef.current;

      void setGalleryImageAsAvatar
        .mutateAsync(image.id)
        .then(() => {
          if (!isCurrentEditorSession(session)) return;
          if (mutationTokenRef.current !== mutationToken) return;
          // The server dropped the old crop; a dirty one is dropped too, never reapplied to the new picture.
          mirrorAvatarCrop(undefined);
          toast.success(localizeUi("ui.personas.personagallerytab.personaAvatarUpdated"));
        })
        .catch((error: unknown) => {
          if (!isCurrentEditorSession(session)) return;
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
      mutationTokenRef,
      beginMutation,
      finishMutation,
      isCurrentEditorSession,
      localizeUi,
      mirrorAvatarCrop,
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
    if (
      !(await showConfirmDialog({
        title: localizeUi("ui.personas.personaeditor.deletePersona_0b2415a"),
        message: localizeUi("dialog.delete.namedPermanent", {
          name: baselineForm?.name || localizeUi("ui.characters.cardlibrarydetailcard.persona"),
        }),
        confirmLabel: localizeUi("lorebook.editor.batch.delete"),
        tone: "destructive",
      }))
    ) {
      return;
    }

    // A programmatic navigation can replace the editor while confirmation waits.
    // Stale confirmations silently do nothing; only the original owner may acquire
    // Delete's immediate mutex and issue the destructive request.
    if (!isCurrentEditorSession(session) || useUIStore.getState().personaDetailId !== deletedPersonaId) return;
    const deleteToken = beginMutation("delete");
    if (!deleteToken) return;
    try {
      await deletePersona.mutateAsync(deletedPersonaId);
      if (isCurrentEditorSession(session) && useUIStore.getState().personaDetailId === deletedPersonaId)
        leaveWithoutSaving(closeDetail);
    } catch (error) {
      if (!isCurrentEditorSession(session) || useUIStore.getState().personaDetailId !== deletedPersonaId) return;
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
  }, [closeDetail, mutationTokenRef]);

  useEditorLeaveSave(`personaDetailId:${personaId}`, dirty, handleSave, mutationBusy);

  // handleSave also resolves false when the save went through but the user typed during it; only a refusal or a
  // failed request is a "Not saved", whatever the baseline became meanwhile.
  const saveForState = async () => {
    const outcome = await saveRequest();
    return outcome === "edited" ? undefined : outcome === "saved";
  };
  const takenOverRef = useRef<{ personaId: string; values: Record<string, string> } | null>(null);
  // The Tags box draft lives here, not in the metadata tab, so Revert can clear it like the Character editor.
  const [newTag, setNewTag] = useState("");
  const revertForm = useCallback(() => {
    if (mutationKindRef.current) return;
    takenOverRef.current = null;
    revertCard();
    setNewTag("");
  }, [mutationKindRef, revertCard]);
  const saveState = useEditorSaveState({
    itemId: personaId,
    dirty,
    saving: mutationBusy || saving,
    save: saveForState,
    revert: revertForm,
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
  useEffect(() => {
    takenOverRef.current = null;
  }, [personaId]);
  const mariReview = useMariFieldReview({
    entityId: personaId,
    current: (fieldId) => formFieldValue(formData, fieldId),
    touched: (fieldId) => formFieldValue(formData, fieldId) !== formFieldValue(baselineForm, fieldId),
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
      if (!isDirty()) return "clean";
      if (await handleSave()) return "saved";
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
    const fresh = (await refetchCard()).data as CardEditorRow | undefined;
    if (!fresh || fresh.id !== personaId || !isCurrentEditorSession(session)) return;
    const server = cardDraftOfRow(fresh);
    if (server) card.adoptServer(server);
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

  const sectionHelp: Partial<Record<TabId, string>> = {
    metadata: localizeUi("ui.cardFields.personaBasicsHelp"),
    card: localizeUi("ui.cardFields.personaCardHelp"),
    images: localizeUi("ui.cards.imagesTab.subtitlePersona"),
    lorebook: PERSONA_LOREBOOK_HELP,
  };
  const getSectionHead = (id: TabId) => ({
    help: sectionHelp[id],
    aside: (
      <span className="inline-flex items-center gap-1 tabular-nums">
        <Hash size="0.75rem" aria-hidden="true" />
        {formatEstimatedTokens(estimatePersonaTokens(formData), localizeUi)}
      </span>
    ),
  });
  const getSectionStatus = (id: TabId) => {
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
            formData.backstory,
            formData.scenario,
          ),
          total: 5,
        });
      case "appearance":
        return localizeUi(filled(formData.appearance) ? "editor.status.written" : "editor.status.empty");
      case "greetings":
        return localizeUi(filled(formData.mes_example) ? "editor.status.written" : "editor.status.empty");
      case "convo":
        return localizeUi(
          filled(formData.convoDisplayName, formData.aboutMe, formData.convoBehavior?.instruction)
            ? "editor.status.set"
            : "editor.status.notSet",
        );
      case "stats":
        return switched(formData.personaStats?.enabled === true || formData.personaStats?.rpgStats?.enabled === true);
      case "details":
        return formData.personaVersion ? localizeUi("editor.status.version", { value: formData.personaVersion }) : null;
      default:
        return null;
    }
  };

  const saveDisabled = !saveState.canSave;
  const saveLabel = localizeUi(saving ? "editor.save.saving" : "editor.save.action");
  const saveButtonClass = cn(
    "mari-editor-action mari-editor-action--primary mari-editor-action--save inline-flex",
    saveDisabled && "cursor-not-allowed opacity-50",
  );
  // Every persona action sits behind "…" so the section pills keep their room.
  const headerMenuItems: ContextMenuItem[] = [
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
      label: localizeUi("ui.personas.personaeditor.exportPersona"),
      icon: <Upload size="0.75rem" />,
      onSelect: () => setExportDialogOpen(true),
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
      label: localizeUi("ui.personas.personaeditor.duplicatePersona"),
      icon: <Copy size="0.75rem" />,
      disabled: !personaId || duplicatePersona.isPending,
      onSelect: () => {
        if (!personaId) return;
        duplicatePersona.mutate(personaId, {
          onSuccess: () => {
            toast.success(localizeUi("ui.personas.personaeditor.personaDuplicated"));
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

  return (
    <div className="mari-editor-shell mari-editor-legacy-bridge flex flex-1 flex-col overflow-hidden">
      <ExportFormatDialog
        open={exportDialogOpen}
        title={localizeUi("ui.personas.personaeditor.exportPersona_ae29ab5")}
        description={localizeUi(
          "ui.personas.personaeditor.nativeKeepsMarinaraPersonaMetadataSpritesAndAttachedLorebooks",
        )}
        compatibleDescription="Exports persona fields directly without the Marinara wrapper."
        onClose={() => setExportDialogOpen(false)}
        onSelect={(format: ExportFormatChoice) => {
          if (!personaId) return;
          setExportDialogOpen(false);
          void api.download(`/characters/personas/${personaId}/export?format=${format}`);
        }}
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
            formData.scenario || formData.description || formData.personality,
            formData.name,
          ),
          onSave: handleGalleryCreation,
        }}
        defaultAvatarUrl={avatarPreview}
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
        tabs={TABS}
        activeTab={activeTab}
        onTabChange={scrollToSection}
        getSectionStatus={getSectionStatus}
        getSectionHead={getSectionHead}
        previewText={`${localizeUi("ui.personas.personacolorstab.iTurnAroundAndRaiseMyHand")} ${localizeUi("ui.personas.personacolorstab.ldquoGeneralKenobiRdquo")}`}
        nameColor={formData.nameColor}
        dialogueColor={formData.dialogueColor}
        saveLabel={saveLabel}
        saveDisabled={saveDisabled}
        saveButtonClassName={saveButtonClass}
        onSave={() => void saveState.requestSave()}
        saveState={saveState}
        contentRef={contentRef}
        workingOffscreen={workingOffscreen}
        onRevealWorkingField={revealWorkingField}
        wrapContent={(content) => <MariFieldReviewProvider value={mariReview.value}>{content}</MariFieldReviewProvider>}
        menuItems={headerMenuItems}
      >
        <section data-editor-section="metadata">
          <PersonaMetadataTab
            formData={formData}
            newTag={newTag}
            setNewTag={setNewTag}
            updateField={updateField}
            avatarPreview={avatarPreview}
            onSelectAvatar={() => {
              if (!mutationBusy) fileInputRef.current?.click();
            }}
            onRemoveAvatar={() => void handleAvatarRemove()}
            onEditAvatar={avatarPreview && personaId ? () => void openAvatarEditor() : undefined}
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
            avatarMutationBusy={mutationBusy}
          />
        </section>
        <PersonaCardTab
          formData={formData}
          updateField={updateField}
          avatarUrl={avatarPreview}
          wardrobeJumps={wardrobeJumps.wardrobe}
        />
        <section data-editor-section="images">
          {personaId && (
            <CardImagesTab
              entityKey={personaId}
              onJump={scrollToSection}
              onOpenAppearance={() => scrollToSection("appearance")}
              sheet={
                <CardCharacterSheetSection
                  library="persona"
                  cardId={personaId}
                  cardName={formData.name ?? ""}
                  characterSheetImageId={formData.characterSheetImageId}
                  useAsReference={formData.useCharacterSheetAsReference}
                  onChange={(patch) => {
                    if (patch.characterSheetImageId !== undefined) {
                      updateField("characterSheetImageId", patch.characterSheetImageId);
                    }
                    if (patch.useCharacterSheetAsReference !== undefined) {
                      updateField("useCharacterSheetAsReference", patch.useCharacterSheetAsReference);
                    }
                  }}
                  onCreateCharacterSheet={() => setCharacterSheetGeneratorOpen(true)}
                />
              }
              sprites={
                <CardSpritesTab
                  library="persona"
                  cardId={personaId}
                  cardName={formData.name}
                  defaultAppearance={formData.appearance || formData.description}
                  defaultAvatarUrl={avatarPreview}
                  wardrobe={wardrobeJumps.sprites(formData.wardrobe.items)}
                />
              }
              gallery={
                <CardGalleryTab
                  library="persona"
                  cardId={personaId}
                  cardName={formData.name}
                  onCreateCharacterSheet={() => setGalleryCreateOpen(true)}
                  avatarControl={{
                    busy: mutationBusy,
                    pending: mutationKind === "gallery-avatar",
                    onSetAvatar: handleSetGalleryAvatar,
                  }}
                />
              }
            />
          )}
        </section>
        <section data-editor-section="convo">
          <PersonaConvoTab
            key={personaId ?? "new-persona"}
            personaId={personaId}
            formData={formData}
            updateField={updateField}
          />
        </section>
        <LazyEditorSection key={`lorebook:${personaId}`} id="lorebook">
          {personaId && <PersonaLorebookTab personaId={personaId} personaName={formData.name} />}
        </LazyEditorSection>
        <section data-editor-section="stats">
          <PersonaStatsTab
            formData={formData}
            updateField={updateField}
            personaId={personaId}
            avatarUrl={avatarPreview}
          />
        </section>
        <section data-editor-section="details">
          <PersonaDetailsTab
            personaId={personaId}
            formData={formData}
            updateField={updateField}
            avatarPreview={avatarPreview}
            hasUnsavedChanges={dirty}
          />
        </section>
      </CardEditor>
    </div>
  );
}

// ── Persona Colors Tab ──

function PersonaColorsTab({
  formData,
  updateField,
  avatarUrl,
}: {
  formData: PersonaFormData;
  updateField: <K extends keyof PersonaFormData>(key: K, value: PersonaFormData[K]) => void;
  avatarUrl: string | null;
}) {
  return (
    <CardColors
      variant="persona"
      help={PERSONA_COLORS_HELP}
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

// The tab's view of a persona without stats (the RPG stats show their own defaults, unsaved).
const DEFAULT_PERSONA_STATS: PersonaStatsConfig = {
  enabled: false,
  bars: defaultPersonaBars(),
};

function PersonaStatsTab({
  formData,
  updateField,
  personaId,
  avatarUrl,
}: {
  formData: PersonaFormData;
  updateField: <K extends keyof PersonaFormData>(key: K, value: PersonaFormData[K]) => void;
  personaId: string | null;
  avatarUrl: string | null;
}) {
  const { t: localizeUi } = useUiTranslation();
  // Form state keeps personaStats decoded (hydrated from the projected Persona);
  // serialization happens only at the save/snapshot boundaries.
  const parsed = formData.personaStats ?? DEFAULT_PERSONA_STATS;

  const save = (next: PersonaStatsConfig) => {
    updateField("personaStats", next);
  };

  const updateStatIcons = (statIcons: NonNullable<TrackerCardColorConfig["statIcons"]>) => {
    updateField("trackerCardColors", { ...formData.trackerCardColors, statIcons });
  };

  const updateBar = <K extends keyof PersonaStatBar>(index: number, field: K, value: PersonaStatBar[K]) => {
    const next = [...parsed.bars];
    next[index] = { ...next[index], [field]: value };
    if (field === "name" && value !== parsed.bars[index]?.name) {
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
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">{localizeUi("ui.personas.personastatstab.statusBars")}</h3>
              <button
                type="button"
                onClick={addBar}
                className="mari-chrome-accent-surface mari-accent-animated flex items-center gap-1 rounded-lg px-2.5 py-1 text-[0.6875rem] font-medium transition-colors"
              >
                <Plus size="0.75rem" />
                {localizeUi("ui.personas.personastatstab.add")}
              </button>
            </div>

            <div className="space-y-2">
              {parsed.bars.map((bar, i) => (
                <div key={i} className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <ColorField value={bar.color} onChange={(color) => updateBar(i, "color", color)} label={bar.name} />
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
                      onChange={(e) => updateBar(i, "name", e.target.value)}
                      className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--input)] px-2 py-1 text-xs font-medium"
                      placeholder={localizeUi("ui.personas.personastatstab.statName")}
                    />
                    <span className="text-[0.625rem] text-[var(--muted-foreground)]">
                      {localizeUi("ui.personas.personastatstab.max")}
                    </span>
                    <input
                      type="number"
                      value={bar.max}
                      onChange={(e) => updateBar(i, "max", parseInt(e.target.value) || 1)}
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
                </div>
              ))}
            </div>
          </div>
        </>
      )}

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
  formData,
  newTag,
  setNewTag,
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
  // The editor's live save/avatar/gallery mutex. Replacing or reframing the avatar
  // while one of those is running would race the image the server is about to
  // return, so both entry points and the cropper follow the same busy state.
  avatarMutationBusy,
}: {
  formData: PersonaFormData;
  newTag: string;
  setNewTag: (value: string) => void;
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
  avatarMutationBusy: boolean;
}) {
  const { t: localizeUi } = useUiTranslation();
  const { t } = useTranslation();

  const addTag = (value = newTag) => {
    const nextTags = appendNewTags(formData.tags, value);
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

  return (
    <div className="mari-editor-stack">
      <fieldset
        disabled={avatarMutationBusy}
        className="min-w-0 border-0 p-0 disabled:pointer-events-none disabled:opacity-60"
      >
        <CardPictureBand
          help={t("editor.avatar.persona.help")}
          name={formData.name}
          avatarUrl={avatarPreview}
          crop={formData.avatarCrop}
          onCropChange={(next) => {
            if (avatarMutationBusy) return;
            updateField("avatarCrop", next);
          }}
          uploading={avatarUploading}
          generationAvailable={imageGenerationAvailable}
          onUpload={onSelectAvatar}
          onGenerate={onGenerateAvatar}
          onEdit={onEditAvatar}
          editing={avatarEditPreparing}
          onOpenGallery={onOpenGallery}
          onRemove={onRemoveAvatar}
          removing={avatarRemoving}
          previewText={`${localizeUi("ui.personas.personacolorstab.iTurnAroundAndRaiseMyHand")} ${localizeUi("ui.personas.personacolorstab.ldquoGeneralKenobiRdquo")}`}
          nameColor={formData.nameColor}
          dialogueColor={formData.dialogueColor}
        />
      </fieldset>

      <div className="mari-editor-grid mari-editor-grid--fields">
        <CardIdentityFields kind="persona" fields={formData} onChange={updateField} />
      </div>

      <div className="mari-editor-grid">
        <NameAliasesSection
          kind="persona"
          aliases={formData.nameAliases}
          onChange={(next) => updateField("nameAliases", next)}
          nameColor={formData.nameColor || undefined}
        />
        <CardTagsField
          library="persona"
          tags={formData.tags}
          newTag={newTag}
          setNewTag={setNewTag}
          addTag={addTag}
          removeTag={removeTag}
          removeAllTags={removeAllTags}
        />
      </div>
    </div>
  );
}

function PersonaDetailsTab({
  personaId,
  formData,
  updateField,
  avatarPreview,
  hasUnsavedChanges,
}: {
  personaId: string | null;
  formData: PersonaFormData;
  updateField: <K extends keyof PersonaFormData>(key: K, value: PersonaFormData[K]) => void;
  avatarPreview: string | null;
  hasUnsavedChanges: boolean;
}) {
  const { t: localizeUi } = useUiTranslation();

  return (
    <div className="mari-editor-grid">
      <div className="mari-editor-stack">
        <div className="mari-editor-card">
          {personaId && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[0.625rem] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                {localizeUi("ui.personas.personametadatatab.personaId")}
              </span>
              <code className="min-w-0 flex-1 break-all rounded-lg bg-[var(--background)] px-2 py-1 text-[0.6875rem] text-[var(--foreground)]">
                {personaId}
              </code>
              <button
                type="button"
                onClick={async () => {
                  const copied = await copyToClipboard(personaId);
                  if (copied) toast.success(localizeUi("ui.personas.personametadatatab.personaIdCopied"));
                  else toast.error(localizeUi("ui.personas.personametadatatab.couldNotCopyThePersonaId"));
                }}
                className="mari-editor-action inline-flex h-8 px-2 text-[0.6875rem]"
                title={localizeUi("ui.personas.personametadatatab.copyPersonaId")}
              >
                <Copy size="0.75rem" />
                {localizeUi("lorebook.editor.batch.copy")}
              </button>
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <span className="mari-editor-label inline-flex items-center gap-1">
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
                title={localizeUi("ui.cardversionhistory.automaticVersioningDescription")}
                className="min-h-11 gap-2 rounded-md px-1 py-0"
                labelClassName="text-xs font-medium text-[var(--muted-foreground)]"
              />
            </div>
            <input
              aria-label={localizeUi("ui.personas.personametadatatab.version")}
              value={formData.personaVersion}
              onChange={(e) => updateField("personaVersion", e.target.value)}
              disabled={!formData.versioningEnabled}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--secondary)] px-3 py-2 text-sm outline-none focus:border-[var(--primary)]/40 focus:ring-1 focus:ring-[var(--primary)]/20 disabled:cursor-not-allowed disabled:opacity-50"
              placeholder="1.0"
            />
          </div>
        </div>
        <div className="mari-editor-card" data-mari-field="creatorNotes">
          <span className="mari-editor-label inline-flex items-center gap-1">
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
      <CardVersionHistoryPanel
        library="persona"
        cardId={personaId}
        cardName={formData.name}
        currentData={buildCurrentPersonaSnapshot(formData)}
        currentVersionLabel={formData.personaVersion}
        currentComment={formData.comment}
        currentAvatarPath={avatarPreview}
        hasUnsavedChanges={hasUnsavedChanges}
        compareFields={PERSONA_VERSION_COMPARE_FIELDS}
        formatField={(data, key) => formatPersonaVersionValue(data, key as keyof PersonaCardSnapshot)}
      />
    </div>
  );
}

const PERSONA_VERSION_COMPARE_FIELDS: Array<{ key: keyof PersonaCardSnapshot; label: string; labelKey?: string }> = [
  { key: "name", label: "Name" },
  { key: "creator", label: "Creator" },
  { key: "creatorNotes", label: "Creator Notes" },
  { key: "summary", label: "Summary", labelKey: "ui.characters.summary.label" },
  { key: "mes_example", label: "Example Dialogue", labelKey: "chat.settings.inlineEditor.fields.exampleDialogue" },
  { key: "description", label: "Description" },
  { key: "personality", label: "Personality" },
  { key: "scenario", label: "Scenario" },
  { key: "backstory", label: "Backstory" },
  { key: "appearance", label: "Appearance" },
  { key: "publicFace", label: "Public Face", labelKey: "chat.settings.inlineEditor.fields.publicFace" },
  { key: "imageAppearance", label: "Image Appearance Override" },
  { key: "imageAppearanceEnabled", label: "Use Image Appearance Override" },
  { key: "imageNegativeTags", label: "Negative Image Tags", labelKey: "ui.cards.appearanceImageTags.negativeTags" },
  { key: "wardrobe", label: "Wardrobe", labelKey: "ui.cards.wardrobe.title" },
  { key: "characterSheetImageId", label: "Character Sheet" },
  { key: "useCharacterSheetAsReference", label: "Use Character Sheet as Reference" },
  { key: "avatarCrop", label: "Avatar Crop" },
  { key: "nameColor", label: "Name Color" },
  { key: "dialogueColor", label: "Dialogue Color" },
  { key: "boxColor", label: "Box Color" },
  { key: "personaStats", label: "Persona Stats" },
  { key: "tags", label: "Tags" },
  { key: "nameAliases", label: "Other names", labelKey: "ui.cards.otherNames.label" },
  { key: "savedStatusOptions", label: "Saved Status Options" },
  { key: "convoDisplayName", label: "Convo Display Name" },
  { key: "aboutMe", label: "About Me" },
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
  avatarUrl,
  wardrobeJumps,
}: {
  formData: PersonaFormData;
  updateField: <K extends keyof PersonaFormData>(key: K, value: PersonaFormData[K]) => void;
  avatarUrl: string | null;
  wardrobeJumps: CardWardrobeJumps;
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
  return (
    <CardFieldsTab
      variant="persona"
      entityId={personaId}
      name={formData.name}
      values={formData}
      onFieldChange={(key, value) => updateField(key, value)}
      fields={fields}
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
      onAlternativesChange={(next) => updateField("cardFieldAlternatives", next)}
    >
      {(renderFields) => (
        <>
          <section data-editor-section="card">
            <div className="mari-editor-stack">
              {renderFields("summary")}
              <div className="mari-editor-grid">
                {renderFields("description", "personality", "backstory", "scenario")}
              </div>
              {renderFields("publicFace")}
            </div>
          </section>
          <section data-editor-section="appearance">{renderFields("appearance")}</section>
          <section data-editor-section="colors">
            <PersonaColorsTab formData={formData} updateField={updateField} avatarUrl={avatarUrl} />
          </section>
          <section data-editor-section="greetings">{renderFields("mes_example")}</section>
        </>
      )}
    </CardFieldsTab>
  );
}

function PersonaLorebookTab({ personaId, personaName }: { personaId: string; personaName: string }) {
  return <LorebookAssignmentSection ownerType="persona" ownerId={personaId} ownerName={personaName} />;
}
