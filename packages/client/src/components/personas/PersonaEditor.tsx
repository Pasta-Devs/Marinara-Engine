import { CardImagesTab } from "../cards/CardImagesTab";
import { CardGalleryTab } from "../cards/CardGalleryTab";
import { CardSpritesTab } from "../cards/CardSpritesTab";
import { CardCharacterSheetSection } from "../cards/CardCharacterSheet";
import { CardVersionHistoryPanel } from "../cards/CardVersionHistoryPanel";
import { cardDraftOfRow, useCardEditorSession, type CardEditorRow } from "../../hooks/use-card-editor-session";
import { useCardWriteLock } from "../../hooks/use-card-write-lock";
import { AVATAR_CROP_FIELD, cropAfterFailedUpload, type CardDraft } from "../cards/card-editor-fields";
import {
  personaFieldCardPath,
  personaFieldText,
  personaFormFromPersona,
  personaOfCard,
  withPersonaField,
} from "./persona-card-view";
import {
  PERSONA_QUOTE_FIELD_KEYS,
  PERSONA_VERSION_COMPARE_FIELDS,
  buildCurrentPersonaSnapshot,
  characterDataFromPersona,
  formatPersonaVersionValue,
  personaImageAppearanceGeneratorSeed,
  personaSectionStatus,
} from "./persona-editor-helpers";
import { CardEditor } from "../cards/CardEditor";
import { useWardrobeSpriteJumps } from "../cards/use-wardrobe-sprite-jumps";
import { CardConvoSection } from "../cards/CardConvoSection";
import { CardDetailsSection } from "../cards/CardDetailsSection";
import { CardMetadataSection } from "../cards/CardMetadataSection";
import { CardStorySection } from "../cards/CardStorySection";
import { CardStatsSection } from "../cards/CardStatsSection";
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
  Upload,
  Copy,
  UserPlus,
  ArrowRightLeft,
  MessageCircle,
  MessageCircleQuestion,
  Hash,
} from "lucide-react";
import { estimatePersonaTokens } from "@marinara-engine/shared";
import { cn, generateClientId, getAvatarCropStyle } from "../../lib/utils";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { dataImageUrlToFile } from "../../lib/data-image-file";
import type { ContextMenuItem } from "../ui/ContextMenu";
import { api, formatFirstApiValidationIssue } from "../../lib/api-client";
import { EntityAvatarLightbox } from "../ui/EntityAvatarLightbox";
import { usePrepareAvatarEdit, type EntityEditableImage } from "../../hooks/use-entity-image-edit";
import type { GalleryImageUploadMetadata } from "../../hooks/use-characters";
import { useCharacterSprites } from "../../hooks/use-characters";
import { AvatarGenerationModal, type GalleryCreateResult } from "../ui/AvatarGenerationModal";
import { galleryCreateSeeds, saveGalleryCreation } from "../../lib/gallery-create-save";
import { EditorAvatarTileActions } from "../ui/EditorAvatarTileActions";
import { ExportFormatDialog, type ExportFormatChoice } from "../ui/ExportFormatDialog";
import { requestProfessorMariOpen } from "../../lib/professor-mari-open";
import { useMariCompanionEditor, useMariEditorFields } from "../../hooks/use-mari-editor-fields";
import { MariFieldReviewProvider, useMariFieldReview } from "../characters/MariFieldReview";
import { useEditorSections } from "../../hooks/use-editor-sections";
import { useEditorLeaveSave } from "../../hooks/use-editor-leave-save";
import { useEditorSaveState } from "../../hooks/use-editor-save-state";
import { useMoveCard } from "../../hooks/use-move-card";
import { LazyEditorSection } from "../ui/LazyEditorSection";
import { leaveWithoutSaving } from "../../lib/editor-leave";
import { type CharacterData, type PersonaCardSnapshot } from "@marinara-engine/shared";
import { useQuoteFormatter } from "../../hooks/use-quote-formatter";
import { LorebookAssignmentSection } from "../lorebooks/LorebookAssignmentSection";
import { formatEstimatedTokens } from "../../lib/character-token-count";
import { useTranslation as useUiTranslation } from "react-i18next";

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

const PERSONA_LOREBOOK_HELP =
  "Attach lorebook/world-info entries to this persona. Entries can be used as extra context when your persona needs private background, abilities, or relationships.";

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
  const session = useCardEditorSession({
    id: personaId,
    row: rawCard,
    // A refetch that changed a field the user also changed keeps the user's text, and says so, as for characters.
    onConflict: (_conflicts, useServerValues) => {
      toast.warning(localizeUi("ui.personas.personaeditor.changedElsewhereKeptYourEdits"), {
        id: `persona-rebase-${personaId}`,
        duration: 12_000,
        action: { label: localizeUi("ui.personas.personaeditor.useTheNewVersion"), onClick: useServerValues },
      });
    },
  });
  const formOf = useCallback(
    (draft: CardDraft | null) =>
      draft && personaId
        ? personaFormFromPersona(personaOfCard(draft.data, { id: personaId, comment: draft.comment, avatarPath: null }))
        : null,
    [personaId],
  );
  const personaForm = useMemo(() => formOf(session.draft), [formOf, session.draft]);
  const personaBaseForm = useMemo(() => formOf(session.base), [formOf, session.base]);
  const cardDraftRef = session.draftRef;
  const cardEditVersion = session.editVersion;
  /** The form as of now, for handlers that outlive a render. */
  const personaFormRef = useMemo(
    () => ({
      get current() {
        return formOf(cardDraftRef.current);
      },
    }),
    [formOf, cardDraftRef],
  );
  const {
    setData: editCard,
    setComment: editComment,
    adoptServerWrite,
    revert: revertSession,
    isDirty,
    saving,
  } = session;
  const saveCard = session.save;
  const { contentRef, scrollToSection, scrollToElement } = useEditorSections(
    personaId,
    !!personaForm,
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
    if (!personaId || prepareAvatarEdit.isPending || writeLock.busy) return;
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
  // One write at a time on this card (save, avatar, avatar removal, delete), as in the character editor.
  const writeLock = useCardWriteLock(personaId);
  const { begin: beginWrite, finish: finishWrite } = writeLock;
  const formatQuotes = useQuoteFormatter();
  const setEditorDirty = useUIStore((s) => s.setEditorDirty);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Dirty is a value comparison against the loaded card, so a field edited and then reverted stops being dirty and
  // stops being sent.
  const dirty = session.dirty;
  useEffect(() => {
    setEditorDirty(dirty);
  }, [dirty, setEditorDirty]);
  // Reloading or closing the window with unsaved edits asks first, as in the character editor. Leaving through the
  // editor saves as before.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const avatarUploading = writeLock.kind === "avatar" || writeLock.kind === "gallery-avatar";

  /** True while the completion still belongs to the mounted editor session.
   *  Anything else may touch caches but not local state. */
  const isCurrentEditorSession = useCallback((sessionToken: string) => editorSessionRef.current === sessionToken, []);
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

  // Writes to the card's own paths, as the character editor's setters do. Extensions keep the persona's write rules.
  const updateCardField = useCallback(
    <K extends keyof CharacterData>(key: K, value: CharacterData[K]) => {
      const next = PERSONA_QUOTE_FIELD_KEYS.has(String(key)) && typeof value === "string" ? formatQuotes(value) : value;
      editCard((data) => ({ ...data, [key]: next }));
    },
    [editCard, formatQuotes],
  );
  const updateCardExtension = useCallback(
    (key: string, value: unknown) => {
      const next = PERSONA_QUOTE_FIELD_KEYS.has(key) && typeof value === "string" ? formatQuotes(value) : value;
      editCard((data) => withPersonaField(data, key, next));
    },
    [editCard, formatQuotes],
  );
  /** A persona field by its flat id (Prof. Mari's ids, `creatorNotes`, `backstory`), written to its card path. */
  const editPersonaField = useCallback(
    (fieldId: string, text: string) => {
      const path = personaFieldCardPath(fieldId);
      if (path === "comment") editComment(text);
      else if (path?.startsWith("extensions.")) updateCardExtension(path.slice("extensions.".length), text);
      else if (path) updateCardField(path as keyof CharacterData, text as never);
    },
    [editComment, updateCardExtension, updateCardField],
  );

  const handleGeneratedCharacterSheet = useCallback(
    async (dataUrl: string, metadata?: GalleryImageUploadMetadata) => {
      let file: File;
      try {
        file = dataImageUrlToFile(dataUrl, `${personaForm?.name || "persona"}-sheet`);
      } catch {
        throw new Error(localizeUi("ui.characters.charactersheet.generatedSaveFailed"));
      }
      const uploaded = await uploadCharacterSheet.mutateAsync({ files: [file], ...metadata });
      const image = uploaded[0];
      if (!image) throw new Error(localizeUi("ui.characters.charactersheet.generatedSaveFailed"));
      updateCardExtension("characterSheetImageId", image.id);
      toast.success(localizeUi("ui.characters.charactersheet.created"));
    },
    [personaForm?.name, localizeUi, updateCardExtension, uploadCharacterSheet],
  );

  const handleGalleryCreation = useCallback(
    (result: GalleryCreateResult) =>
      saveGalleryCreation(result, {
        fileStem: personaForm?.name || "persona",
        upload: (files) => uploadCharacterSheet.mutateAsync(files),
        tag: (args) => tagGalleryCreation.mutateAsync(args),
        saveCharacterSheet: handleGeneratedCharacterSheet,
        localizeUi,
      }),
    [personaForm?.name, handleGeneratedCharacterSheet, localizeUi, tagGalleryCreation, uploadCharacterSheet],
  );

  /**
   * "saved": the save landed and no later draft change is unsaved. "edited": the request went through but the user
   * typed during it. "failed": the request was refused, invalid or rejected.
   */
  const saveRequest = useCallback(async (): Promise<"saved" | "edited" | "failed"> => {
    const draft = personaFormRef.current;
    if (!personaId || !draft) return "failed";
    // Rejected locally: an empty name never reaches the network and the draft is kept.
    if (!draft.name.trim()) {
      toast.error(localizeUi("ui.personas.personaeditor.nameIsRequired"));
      return "failed";
    }
    if (!isDirty()) return "saved";

    const saveToken = beginWrite("save");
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
      finishWrite(saveToken);
    }
  }, [
    personaFormRef,
    beginWrite,
    finishWrite,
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
      session: sessionToken,
      previousAvatarPreview,
    }: {
      avatar: string;
      filename: string;
      operationToken: string;
      uploadPersonaId: string;
      session: string;
      previousAvatarPreview: string | null;
    }) => {
      const stillCurrent = () => isCurrentEditorSession(sessionToken) && writeLock.tokenRef.current === operationToken;
      if (!stillCurrent()) return false;

      // The server drops the crop framed for the old picture; so does the editor, at once.
      const previousCrop = cardDraftRef.current?.data.extensions?.avatarCrop;
      const storedCrop = session.baseRef.current?.data.extensions?.avatarCrop;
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
          // The stored crop is the loaded one again; an unsaved crop edit stays unsaved (`cropAfterFailedUpload`).
          const { crop, unsaved } = cropAfterFailedUpload({
            stored: storedCrop,
            before: previousCrop,
            now: cardDraftRef.current?.data.extensions?.avatarCrop,
            versionAtClear: cropVersion,
            versionNow: cardEditVersion(AVATAR_CROP_FIELD),
          });
          mirrorAvatarCrop(storedCrop);
          if (unsaved) editCard((data) => withPersonaField(data, "avatarCrop", crop ?? null));
        }
        throw error;
      }
    },
    [
      session.baseRef,
      cardEditVersion,
      cardDraftRef,
      editCard,
      mirrorAvatarCrop,
      isCurrentEditorSession,
      writeLock.tokenRef,
      uploadAvatar,
    ],
  );

  const handleAvatarRemove = useCallback(async () => {
    if (!personaId || !avatarPreview) return;
    const token = beginWrite("remove-avatar");
    if (!token) return;
    const sessionToken = editorSessionRef.current;
    try {
      const confirmed = await showConfirmDialog({
        title: localizeUi("ui.ui.avatarcropwidget.removeAvatar"),
        message: localizeUi("persona.avatar.removeConfirm", { name: personaFormRef.current?.name ?? "" }),
        confirmLabel: localizeUi("settings.notifications.customSound.actions.remove"),
        tone: "destructive",
      });
      if (!confirmed || !isCurrentEditorSession(sessionToken)) return;
      await removeAvatar.mutateAsync(personaId);
      if (!isCurrentEditorSession(sessionToken)) return;
      mirrorAvatarCrop(undefined);
      // A just-uploaded avatar can still be the preview before the card read catches up.
      setAvatarPreview(null);
      toast.success(localizeUi("persona.avatar.removed"));
    } catch (error) {
      if (isCurrentEditorSession(sessionToken)) {
        toast.error(error instanceof Error ? error.message : localizeUi("persona.avatar.removeFailed"));
      }
    } finally {
      finishWrite(token);
    }
  }, [
    personaFormRef,
    mirrorAvatarCrop,
    avatarPreview,
    beginWrite,
    finishWrite,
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
    const mutationToken = beginWrite("avatar");
    if (!mutationToken) return;

    const uploadPersonaId = personaId;
    const sessionToken = editorSessionRef.current;
    const fallbackAvatarPreview = avatarPreview;

    const reader = new FileReader();
    reader.onload = () => {
      void replaceAvatar({
        avatar: reader.result as string,
        filename: `persona-${uploadPersonaId}-${Date.now()}.${file.name.split(".").pop()}`,
        operationToken: mutationToken,
        uploadPersonaId,
        session: sessionToken,
        previousAvatarPreview: fallbackAvatarPreview,
      })
        .catch((error: unknown) => {
          if (!isCurrentEditorSession(sessionToken)) return;
          toast.error(
            formatFirstApiValidationIssue(error, localizeUi("ui.personas.personaeditor.failedToSavePersona")),
          );
        })
        .finally(() => finishWrite(mutationToken));
    };
    reader.onerror = () => {
      if (isCurrentEditorSession(sessionToken)) {
        toast.error(localizeUi("ui.personas.personaeditor.failedToSavePersona"));
      }
      finishWrite(mutationToken);
    };
    reader.readAsDataURL(file);
  };

  const handleGeneratedAvatar = useCallback(
    async (avatarDataUrl: string, metadata?: GalleryImageUploadMetadata & { sourceImageId?: string }) => {
      if (!personaId) return;
      const mutationToken = beginWrite("avatar");
      // The generator modal can outlive the click that opened it, so a write that
      // started meanwhile is reported instead of silently dropping the picture.
      if (!mutationToken) throw new Error(localizeUi("ui.personas.personaeditor.failedToSavePersona"));
      const uploadPersonaId = personaId;
      const sessionToken = editorSessionRef.current;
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
        if (!isCurrentEditorSession(sessionToken) || writeLock.tokenRef.current !== mutationToken) return;
        if (sourceImageId) {
          await setGalleryImageAsAvatar.mutateAsync(sourceImageId);
          if (isCurrentEditorSession(sessionToken) && writeLock.tokenRef.current === mutationToken) {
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
          session: sessionToken,
          previousAvatarPreview: avatarPreview,
        });
        if (replaced) toast.success(localizeUi("ui.personas.personaeditor.personaAvatarGenerated"));
      } finally {
        finishWrite(mutationToken);
      }
    },
    [
      avatarPreview,
      writeLock.tokenRef,
      beginWrite,
      finishWrite,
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
      const mutationToken = beginWrite("gallery-avatar");
      if (!mutationToken) return;
      const sessionToken = editorSessionRef.current;

      void setGalleryImageAsAvatar
        .mutateAsync(image.id)
        .then(() => {
          if (!isCurrentEditorSession(sessionToken)) return;
          if (writeLock.tokenRef.current !== mutationToken) return;
          // The server dropped the old crop; a dirty one is dropped too, never reapplied to the new picture.
          mirrorAvatarCrop(undefined);
          toast.success(localizeUi("ui.personas.personagallerytab.personaAvatarUpdated"));
        })
        .catch((error: unknown) => {
          if (!isCurrentEditorSession(sessionToken)) return;
          toast.error(
            formatFirstApiValidationIssue(
              error,
              localizeUi("ui.personas.personagallerytab.failedToUpdatePersonaAvatar"),
            ),
          );
        })
        .finally(() => finishWrite(mutationToken));
    },
    [
      writeLock.tokenRef,
      beginWrite,
      finishWrite,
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
    const sessionToken = editorSessionRef.current;
    if (
      !(await showConfirmDialog({
        title: localizeUi("ui.personas.personaeditor.deletePersona_0b2415a"),
        message: localizeUi("dialog.delete.namedPermanent", {
          name: personaBaseForm?.name || localizeUi("ui.characters.cardlibrarydetailcard.persona"),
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
    if (!isCurrentEditorSession(sessionToken) || useUIStore.getState().personaDetailId !== deletedPersonaId) return;
    const deleteToken = beginWrite("delete");
    if (!deleteToken) return;
    try {
      await deletePersona.mutateAsync(deletedPersonaId);
      if (isCurrentEditorSession(sessionToken) && useUIStore.getState().personaDetailId === deletedPersonaId)
        leaveWithoutSaving(closeDetail);
    } catch (error) {
      if (!isCurrentEditorSession(sessionToken) || useUIStore.getState().personaDetailId !== deletedPersonaId) return;
      console.error("[PersonaEditor] Delete failed:", error);
      toast.error(formatFirstApiValidationIssue(error, localizeUi("ui.personas.personaeditor.failedToDeletePersona")));
    } finally {
      // A failure retains the editor and draft; success closes once above. An old
      // completion cannot clear a newer session's operation token.
      finishWrite(deleteToken);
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
    if (!personaForm) return;

    const characterName = personaForm.name.trim();
    if (!characterName) {
      toast.error(localizeUi("ui.personas.personaeditor.personaNeedsANameBeforeItCanBeAdded"));
      return;
    }

    try {
      const created = (await createCharacter.mutateAsync({
        comment: personaForm.comment ?? "",
        data: characterDataFromPersona(personaForm),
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
  }, [avatarPreview, createCharacter, personaForm, getAvatarDataUrl, uploadCharacterAvatar, localizeUi]);

  const handleClose = useCallback(() => {
    // Read immediate refs so a local Back click cannot race a write or draft update.
    if (writeLock.tokenRef.current) return;
    closeDetail();
  }, [closeDetail, writeLock.tokenRef]);

  useEditorLeaveSave(`personaDetailId:${personaId}`, dirty, handleSave, writeLock.busy);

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
    if (writeLock.kindRef.current) return;
    takenOverRef.current = null;
    revertSession();
    setNewTag("");
  }, [writeLock.kindRef, revertSession]);
  const saveState = useEditorSaveState({
    itemId: personaId,
    dirty,
    saving: writeLock.busy || saving,
    save: saveForState,
    revert: revertForm,
  });

  // Prof. Mari and the persona's fields, as in the Character editor: focused field, reveal and
  // working glow, the companion panel or sheet, and her change reviewed in the fields.
  const editorReady = !isLoading && !!personaForm;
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
    current: (fieldId) => personaFieldText(session.draft, fieldId),
    touched: (fieldId) => personaFieldText(session.draft, fieldId) !== personaFieldText(session.base, fieldId),
    edit: editPersonaField,
    beforeKeep: async (takenOver) => {
      if (takenOver)
        takenOverRef.current = personaId
          ? {
              personaId,
              values: Object.fromEntries(
                takenOver.map((fieldId) => [fieldId, personaFieldText(cardDraftRef.current, fieldId)]),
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
    const sessionToken = editorSessionRef.current;
    const fresh = (await refetchCard()).data as CardEditorRow | undefined;
    if (!fresh || fresh.id !== personaId || !isCurrentEditorSession(sessionToken)) return;
    const server = cardDraftOfRow(fresh);
    if (server) session.adoptServer(server);
    toast.dismiss(`persona-rebase-${personaId}`);
    for (const [fieldId, text] of Object.entries(mine)) editPersonaField(fieldId, text);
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

  if (isLoading || !personaForm || !session.draft) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="shimmer h-16 w-16 rounded-2xl" />
          <div className="shimmer h-3 w-32 rounded-full" />
        </div>
      </div>
    );
  }

  const getSectionStatus = (id: TabId) => personaSectionStatus(id, personaForm, localizeUi);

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
        {formatEstimatedTokens(estimatePersonaTokens(personaForm), localizeUi)}
      </span>
    ),
  });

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
            resource: { kind: "persona", id: personaId, label: personaForm.name },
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
      disabled: !personaId || writeLock.busy,
      onSelect: () => {
        if (personaId) void moveCard({ id: personaId, name: personaForm.name, from: "persona" });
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
      disabled: writeLock.busy,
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
        entityName={personaForm.name}
        defaultAppearance={personaImageAppearanceGeneratorSeed(
          personaForm,
          personaForm.appearance || personaForm.description || personaForm.personality,
        )}
        negativeTags={personaForm.imageAppearanceEnabled ? personaForm.imageNegativeTags.trim() : ""}
        defaultAvatarUrl={avatarPreview}
        onClose={() => setAvatarGeneratorOpen(false)}
        onUseAvatar={handleGeneratedAvatar}
      />
      <AvatarGenerationModal
        open={characterSheetGeneratorOpen}
        mode="character-sheet"
        title={localizeUi("ui.characters.charactersheet.createTitle")}
        entityName={personaForm.name || localizeUi("ui.characters.charactersheet.characterFallback")}
        defaultAppearance={personaImageAppearanceGeneratorSeed(
          personaForm,
          personaForm.appearance || personaForm.description || personaForm.personality,
        )}
        defaultAvatarUrl={avatarPreview}
        neutralFullBodyReferenceUrl={characterSheetSprites?.find((sprite) => sprite.expression === "full_neutral")?.url}
        onClose={() => setCharacterSheetGeneratorOpen(false)}
        onUseAvatar={handleGeneratedCharacterSheet}
      />
      <AvatarGenerationModal
        open={galleryCreateOpen}
        title={localizeUi("ui.characters.charactersheet.createWithAi")}
        entityName={personaForm.name || localizeUi("ui.characters.charactersheet.characterFallback")}
        galleryCreate={{
          seeds: galleryCreateSeeds(
            personaImageAppearanceGeneratorSeed(
              personaForm,
              personaForm.appearance || personaForm.description || personaForm.personality,
            ),
            personaForm.scenario || personaForm.description || personaForm.personality,
            personaForm.name,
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
        busy={writeLock.busy}
        name={personaForm.name}
        onNameChange={(value) => updateCardField("name", value)}
        comment={personaForm.comment}
        onCommentChange={editComment}
        creator={personaForm.creator}
        version={personaForm.personaVersion}
        avatarUrl={avatarPreview}
        avatarCropStyle={getAvatarCropStyle(personaForm.avatarCrop)}
        avatarActions={
          <EditorAvatarTileActions
            generationAvailable={imageGenerationAvailable}
            onGenerate={() => {
              if (!writeLock.busy) setAvatarGeneratorOpen(true);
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
        nameColor={personaForm.nameColor}
        dialogueColor={personaForm.dialogueColor}
        saveLabel={saveLabel}
        saveDisabled={saveDisabled}
        saveButtonClassName={saveButtonClass}
        onSave={() => void saveState.requestSave()}
        saveState={saveState}
        contentRef={contentRef}
        workingOffscreen={workingOffscreen}
        onRevealWorkingField={revealWorkingField}
        wrapContent={(content) => (
          <MariFieldReviewProvider value={mariReview.value} entityId={personaId}>
            {content}
          </MariFieldReviewProvider>
        )}
        menuItems={headerMenuItems}
      >
        <section data-editor-section="metadata">
          <CardMetadataSection
            library="persona"
            cardId={personaId}
            data={session.draft.data}
            comment={session.draft.comment}
            onCommentChange={editComment}
            updateField={updateCardField}
            updateExtension={updateCardExtension}
            newTag={newTag}
            setNewTag={setNewTag}
            avatar={{
              preview: avatarPreview,
              onUpload: () => {
                if (!writeLock.busy) fileInputRef.current?.click();
              },
              onRemove: () => void handleAvatarRemove(),
              onEdit: avatarPreview && personaId ? () => void openAvatarEditor() : undefined,
              editing: prepareAvatarEdit.isPending,
              onOpenGallery: personaId ? () => scrollToSection("gallery") : undefined,
              onGenerate: () => {
                if (!writeLock.busy) setAvatarGeneratorOpen(true);
              },
              generationAvailable: imageGenerationAvailable,
              uploading: avatarUploading,
              removing:
                writeLock.kind === "remove-avatar" && removeAvatar.isPending && removeAvatar.variables === personaId,
              busy: writeLock.busy,
            }}
          />
        </section>
        <CardStorySection
          library="persona"
          cardId={personaId}
          data={session.draft.data}
          updateField={updateCardField}
          updateExtension={updateCardExtension}
          editData={editCard}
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
                  cardName={personaForm.name ?? ""}
                  characterSheetImageId={personaForm.characterSheetImageId}
                  useAsReference={personaForm.useCharacterSheetAsReference}
                  onChange={(patch) => {
                    if (patch.characterSheetImageId !== undefined) {
                      updateCardExtension("characterSheetImageId", patch.characterSheetImageId);
                    }
                    if (patch.useCharacterSheetAsReference !== undefined) {
                      updateCardExtension("useCharacterSheetAsReference", patch.useCharacterSheetAsReference);
                    }
                  }}
                  onCreateCharacterSheet={() => setCharacterSheetGeneratorOpen(true)}
                />
              }
              sprites={
                <CardSpritesTab
                  library="persona"
                  cardId={personaId}
                  cardName={personaForm.name}
                  defaultAppearance={personaForm.appearance || personaForm.description}
                  defaultAvatarUrl={avatarPreview}
                  wardrobe={wardrobeJumps.sprites(personaForm.wardrobe.items)}
                />
              }
              gallery={
                <CardGalleryTab
                  library="persona"
                  cardId={personaId}
                  cardName={personaForm.name}
                  onCreateCharacterSheet={() => setGalleryCreateOpen(true)}
                  avatarControl={{
                    busy: writeLock.busy,
                    pending: writeLock.kind === "gallery-avatar",
                    onSetAvatar: handleSetGalleryAvatar,
                  }}
                />
              }
            />
          )}
        </section>
        <section data-editor-section="convo">
          <CardConvoSection
            library="persona"
            cardId={personaId}
            data={session.draft.data}
            onFieldChange={updateCardExtension}
          />
        </section>
        <LazyEditorSection key={`lorebook:${personaId}`} id="lorebook">
          {personaId && <PersonaLorebookTab personaId={personaId} personaName={personaForm.name} />}
        </LazyEditorSection>
        <section data-editor-section="stats">
          <CardStatsSection
            library="persona"
            cardId={personaId}
            data={session.draft.data}
            updateExtension={updateCardExtension}
            avatarUrl={avatarPreview}
          />
        </section>
        <section data-editor-section="details">
          <CardDetailsSection
            library="persona"
            cardId={personaId}
            data={session.draft.data}
            updateField={updateCardField}
            updateExtension={updateCardExtension}
            history={
              <CardVersionHistoryPanel
                library="persona"
                cardId={personaId}
                cardName={personaForm.name}
                currentData={buildCurrentPersonaSnapshot(personaForm)}
                currentVersionLabel={personaForm.personaVersion}
                currentComment={personaForm.comment}
                currentAvatarPath={avatarPreview}
                hasUnsavedChanges={dirty}
                compareFields={PERSONA_VERSION_COMPARE_FIELDS}
                formatField={(data, key) => formatPersonaVersionValue(data, key as keyof PersonaCardSnapshot)}
              />
            }
          />
        </section>
      </CardEditor>
    </div>
  );
}

// ──────────────────────────────────────────────
// Sub-components
// ──────────────────────────────────────────────

function PersonaLorebookTab({ personaId, personaName }: { personaId: string; personaName: string }) {
  return <LorebookAssignmentSection ownerType="persona" ownerId={personaId} ownerName={personaName} />;
}
