// ──────────────────────────────────────────────
// Persona Editor — Full-page detail view
// Replaces the chat area when editing a persona. What a persona does (save, avatar, delete, menu, sections) lives in
// usePersonaCardActions; this file is the card editor spine it shares with characters (#10015 D4d-2b).
// ──────────────────────────────────────────────
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { toast } from "sonner";
import { useTranslation as useUiTranslation } from "react-i18next";
import { CardEditor } from "../cards/CardEditor";
import { useWardrobeSpriteJumps } from "../cards/use-wardrobe-sprite-jumps";
import { cardDraftOfRow, useCardEditorSession, type CardEditorRow } from "../../hooks/use-card-editor-session";
import { useCardWriteLock } from "../../hooks/use-card-write-lock";
import { useCharacter } from "../../hooks/use-characters";
import { useConnections } from "../../hooks/use-connections";
import { useUIStore } from "../../stores/ui.store";
import { cn } from "../../lib/utils";
import { useMariCompanionEditor, useMariEditorFields } from "../../hooks/use-mari-editor-fields";
import { MariFieldReviewProvider, useMariFieldReview } from "../characters/MariFieldReview";
import { useEditorSections } from "../../hooks/use-editor-sections";
import { useEditorLeaveSave } from "../../hooks/use-editor-leave-save";
import { useEditorSaveState } from "../../hooks/use-editor-save-state";
import { PERSONA_TABS, usePersonaCardActions, type PersonaTabId } from "./use-persona-card-actions";

export function PersonaEditor() {
  const { t: localizeUi } = useUiTranslation();
  const personaId = useUIStore((s) => s.personaDetailId);
  const personaInitialTab = useUIStore((s) => s.personaDetailInitialTab);
  const closeDetail = useUIStore((s) => s.closePersonaDetail);
  const setEditorDirty = useUIStore((s) => s.setEditorDirty);
  // The card read: the same door, query and session as the character editor (#10015 D4d-2a).
  const { data: cardRead, isLoading, refetch: refetchCard } = useCharacter(personaId);
  const rawCard = cardRead as (CardEditorRow & { avatarPath?: string | null }) | undefined;
  const { data: connectionsList } = useConnections();
  const imageGenerationAvailable =
    Array.isArray(connectionsList) &&
    (connectionsList as Array<{ provider?: string }>).some((connection) => connection.provider === "image_generation");

  // An old tab id (`sprites`) or an unknown one is not a section: start on the first, and let the editor's section
  // hook open the subsection the id names. Opening the same card again on another section moves there.
  const [activeTab, setActiveTab] = useState<PersonaTabId>(
    () => PERSONA_TABS.find((tab) => tab.id === personaInitialTab)?.id ?? "metadata",
  );
  useEffect(() => {
    setActiveTab(PERSONA_TABS.find((tab) => tab.id === personaInitialTab)?.id ?? "metadata");
  }, [personaId, personaInitialTab]);

  // One card draft against the loaded card. Dirty compares values, a save sends only the changed fields. A refetch
  // that changed a field the user also changed keeps the user's text, and says so.
  const session = useCardEditorSession({
    id: personaId,
    row: rawCard,
    onConflict: (_conflicts, useServerValues) => {
      toast.warning(localizeUi("ui.personas.personaeditor.changedElsewhereKeptYourEdits"), {
        id: `persona-rebase-${personaId}`,
        duration: 12_000,
        action: { label: localizeUi("ui.personas.personaeditor.useTheNewVersion"), onClick: useServerValues },
      });
    },
  });
  const { revert: revertSession, saving } = session;
  // One write at a time on this card (save, avatar, avatar removal, delete).
  const writeLock = useCardWriteLock(personaId);

  const dirty = session.dirty;
  useEffect(() => {
    setEditorDirty(dirty);
  }, [dirty, setEditorDirty]);
  // Reloading or closing the window with unsaved edits asks first. Leaving through the editor saves as before.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const { contentRef, scrollToSection, scrollToElement } = useEditorSections(
    personaId,
    !!session.draft,
    (personaInitialTab as PersonaTabId | null) ?? "metadata",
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
  // The Tags box draft lives here, not in the metadata section, so Revert can clear it.
  const [newTag, setNewTag] = useState("");

  const actions = usePersonaCardActions({
    id: personaId,
    rawCard,
    refetchCard,
    session,
    writeLock,
    dirty,
    avatarPreview,
    setAvatarPreview,
    loadedAvatarPath,
    scrollToSection,
    wardrobeJumps,
    closeDetail,
    imageGenerationAvailable,
    newTag,
    setNewTag,
  });
  const { save, mari: mariFields } = actions;

  /** Resolves true when the save landed and no later draft change is still unsaved. */
  const handleSave = useCallback(async () => (await save()) === "saved", [save]);
  useEditorLeaveSave(`personaDetailId:${personaId}`, dirty, handleSave, writeLock.busy);
  // A save that went through while the user typed is neither "Saved" nor "Not saved".
  const saveForState = async () => {
    const outcome = await save();
    return outcome === "edited" ? undefined : outcome === "saved";
  };
  const takenOverRef = useRef<{ id: string; values: Record<string, string> } | null>(null);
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

  // Prof. Mari and the card's fields: focused field, reveal and working glow, the companion panel or sheet, and her
  // change reviewed in the fields.
  const editorReady = !isLoading && !!session.draft;
  const { workingOffscreen, revealWorkingField } = useMariEditorFields(
    contentRef,
    personaId,
    editorReady,
    scrollToElement,
  );
  useMariCompanionEditor(contentRef, editorReady);
  // The open card, cleared on a switch and on unmount: a refetch that outlives either must not write here.
  const openIdRef = useRef<string | null>(personaId);
  useEffect(() => {
    openIdRef.current = personaId;
    takenOverRef.current = null;
    return () => {
      openIdRef.current = null;
    };
  }, [personaId]);
  // Her change lands on a saved card and Undo restores that saved text. Fields the user took over with Edit get the
  // user's text back after her change lands, unsaved, for the user's own Save.
  const mariReview = useMariFieldReview({
    entityId: personaId,
    current: (fieldId) => mariFields.read(session.draft, fieldId),
    touched: (fieldId) => mariFields.read(session.draft, fieldId) !== mariFields.read(session.base, fieldId),
    edit: mariFields.edit,
    beforeKeep: async (takenOver) => {
      if (takenOver)
        takenOverRef.current = personaId
          ? {
              id: personaId,
              values: Object.fromEntries(
                takenOver.map((fieldId) => [fieldId, mariFields.read(session.draftRef.current, fieldId)]),
              ),
            }
          : null;
      const outcome = await mariFields.saveForKeep();
      if (outcome === "failed" && takenOver) takenOverRef.current = null;
      return outcome;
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
    const mine = taken?.id === personaId ? taken.values : {};
    if (!personaId || Object.keys(mine).length === 0) return;
    const restoringId = personaId;
    const fresh = (await refetchCard()).data as CardEditorRow | undefined;
    if (!fresh || fresh.id !== restoringId || openIdRef.current !== restoringId) return;
    const server = cardDraftOfRow(fresh);
    if (!server) return;
    session.adoptServer(server);
    toast.dismiss(`persona-rebase-${restoringId}`);
    for (const [fieldId, text] of Object.entries(mine)) mariFields.edit(fieldId, text);
  });
  useEffect(() => {
    const review = mariReview.review;
    const wasBusy = reviewModeRef.current === "busy";
    reviewModeRef.current = review?.mode;
    // Her apply failed and the change waits again: the text captured for that Keep is stale.
    const taken = takenOverRef.current;
    if (wasBusy && review?.mode === "waiting" && review.fields.some((field) => field.entityId === taken?.id))
      takenOverRef.current = null;
    if (review?.mode !== "kept" || handledKeptRef.current === review.key) return;
    handledKeptRef.current = review.key;
    if (review.fields.some((field) => field.entityId === personaId)) void restoreTakenOver();
  }, [mariReview.review, personaId]);

  const view = actions.view;
  if (isLoading || !view) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="shimmer h-16 w-16 rounded-2xl" />
          <div className="shimmer h-3 w-32 rounded-full" />
        </div>
      </div>
    );
  }

  const saveDisabled = !saveState.canSave;
  return (
    <div className="mari-editor-shell mari-editor-legacy-bridge flex flex-1 flex-col overflow-hidden">
      {view.modals}
      <CardEditor
        {...view.editor}
        busy={writeLock.busy}
        tabs={actions.tabs}
        activeTab={activeTab}
        onTabChange={scrollToSection}
        saveLabel={localizeUi(saving ? "editor.save.saving" : "editor.save.action")}
        saveDisabled={saveDisabled}
        saveButtonClassName={cn(
          "mari-editor-action mari-editor-action--primary mari-editor-action--save inline-flex",
          saveDisabled && "cursor-not-allowed opacity-50",
        )}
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
      >
        {view.sections}
      </CardEditor>
    </div>
  );
}
