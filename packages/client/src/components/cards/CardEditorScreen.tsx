// Card Editor — Full-page detail view
// Replaces the chat area when editing a character or a persona. This file is the spine both libraries share: the one
// card read, the draft session, the write lock, dirty state, the leave save, the save state and Prof. Mari's review.
// What a library does (save rules, avatar, delete, menu, sections) lives in useCharacterCardActions and
// usePersonaCardActions (#10015).
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useTranslation as useUiTranslation } from "react-i18next";
import type { CardLibrary } from "@marinara-engine/shared";
import { CardEditor } from "./CardEditor";
import { cardFieldKeys } from "./card-editor-fields";
import type { CardActions, CardActionsInput } from "./card-editor-actions";
import { useWardrobeSpriteJumps } from "./use-wardrobe-sprite-jumps";
import { cardDraftOfRow, useCardEditorSession, type CardEditorRow } from "../../hooks/use-card-editor-session";
import { useCardWriteLock } from "../../hooks/use-card-write-lock";
import { WandCardContext } from "../../hooks/use-wand-result";
import { useCharacter } from "../../hooks/use-characters";
import { useConnections } from "../../hooks/use-connections";
import { useEditorSections } from "../../hooks/use-editor-sections";
import { useEditorLeaveSave } from "../../hooks/use-editor-leave-save";
import { useEditorSaveState } from "../../hooks/use-editor-save-state";
import { useMariCompanionEditor, useMariEditorFields } from "../../hooks/use-mari-editor-fields";
import { useUIStore } from "../../stores/ui.store";
import { isOpeningDownload } from "../../lib/file-download";
import { cn } from "../../lib/utils";
import { MariFieldReviewProvider, useMariFieldReview } from "../characters/MariFieldReview";
import { CHARACTER_TABS, useCharacterCardActions } from "../characters/use-character-card-actions";
import { PERSONA_TABS, usePersonaCardActions } from "../personas/use-persona-card-actions";

/** What differs per library at the spine: its tabs, its store keys and its conflict copy. */
const LIBRARIES = {
  character: {
    tabs: CHARACTER_TABS,
    leaveSaveKey: "characterDetailId",
    keptYourEdits: "ui.characters.charactereditor.changedElsewhereKeptYourEdits",
    useTheNewVersion: "ui.characters.charactereditor.useTheNewVersion",
    // A character may be reverted while a write runs; a persona may not.
    revertWhileWriting: true,
  },
  persona: {
    tabs: PERSONA_TABS,
    leaveSaveKey: "personaDetailId",
    keptYourEdits: "ui.personas.personaeditor.changedElsewhereKeptYourEdits",
    useTheNewVersion: "ui.personas.personaeditor.useTheNewVersion",
    revertWhileWriting: false,
  },
} as const;

type CardRow = CardEditorRow & { avatarPath?: string | null };

/**
 * The card editor (#10015). AppShell mounts one per `${library}:${id}`, so a switch to another card is a
 * fresh screen: every in-flight guard must also turn false on unmount.
 */
export function CardEditorScreen({ library, id }: { library: CardLibrary; id: string }) {
  const { t: localizeUi } = useUiTranslation();
  const config = LIBRARIES[library];
  const initialTab = useUIStore((s) =>
    library === "character" ? s.characterDetailInitialTab : s.personaDetailInitialTab,
  );
  const closeDetail = useUIStore((s) => (library === "character" ? s.closeCharacterDetail : s.closePersonaDetail));
  const setEditorDirty = useUIStore((s) => s.setEditorDirty);
  // The card read: one door, one query for both libraries (#10015).
  const { data: cardRead, isLoading, refetch: refetchCard } = useCharacter(id);
  const rawCard = cardRead as CardRow | undefined;
  const { data: connectionsList } = useConnections();
  const imageGenerationAvailable =
    Array.isArray(connectionsList) &&
    (connectionsList as Array<{ provider?: string }>).some((connection) => connection.provider === "image_generation");

  // An old tab id (`sprites`) or an unknown one is not a section: start on the first, and let the section hook open
  // the subsection the id names. Opening the same card again on another section moves there.
  const tabs: readonly { id: string }[] = config.tabs;
  const [activeTab, setActiveTab] = useState<string>(() => tabs.find((tab) => tab.id === initialTab)?.id ?? "metadata");
  useEffect(() => {
    setActiveTab(tabs.find((tab) => tab.id === initialTab)?.id ?? "metadata");
  }, [id, initialTab, tabs]);

  // One draft against the loaded card: dirty by value, refetches merged field by field, a save sends only the changed
  // fields. A refetch that changed a field the user also changed keeps the user's text, and says so.
  const session = useCardEditorSession({
    id,
    row: rawCard,
    onConflict: (_conflicts, useServerValues) => {
      toast.warning(localizeUi(config.keptYourEdits), {
        id: `${library}-rebase-${id}`,
        duration: 12_000,
        action: { label: localizeUi(config.useTheNewVersion), onClick: useServerValues },
      });
    },
  });
  const { revert: revertSession, saving, dataRef, setData } = session;
  const wandCard = useMemo(() => ({ dataRef, setData }), [dataRef, setData]);
  // One write at a time on this card (save, avatar, avatar removal, delete).
  const writeLock = useCardWriteLock(id);

  // A stats pool name commits on blur; while it is being typed it still counts as an unsaved edit. The epoch counts
  // staged input, so a save clears the flag only when nothing was typed into a staged input meanwhile.
  const [stagedInputOn, setStagedInputOn] = useState(false);
  const stagedEpochRef = useRef(0);
  const stagedInput = useMemo(
    () => ({
      mark: () => {
        stagedEpochRef.current += 1;
        setStagedInputOn(true);
      },
      commit: () => setStagedInputOn(false),
      epoch: () => stagedEpochRef.current,
      clearIfAt: (epoch: number) => {
        if (stagedEpochRef.current === epoch) setStagedInputOn(false);
      },
    }),
    [],
  );
  const dirty = session.dirty || stagedInputOn;
  useEffect(() => {
    setEditorDirty(dirty);
  }, [dirty, setEditorDirty]);
  // Reloading or closing the window with unsaved edits asks first, rather than dropping them without a word
  // (warn on leave). Leaving through the editor saves them.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      if (isOpeningDownload()) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const { contentRef, scrollToSection, scrollToElement } = useEditorSections(
    id,
    !!session.draft,
    initialTab ?? "metadata",
    activeTab,
    setActiveTab,
  );
  const wardrobeJumps = useWardrobeSpriteJumps(scrollToSection, scrollToElement, id);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  // The preview follows the card's avatar; an upload shows its picture until the new path arrives.
  const loadedAvatarPath = rawCard?.id === id ? (rawCard?.avatarPath ?? null) : null;
  useEffect(() => {
    setAvatarPreview(loadedAvatarPath);
  }, [id, loadedAvatarPath]);
  // The Tags box draft lives here, not in the metadata section, so Revert can clear it.
  const [newTag, setNewTag] = useState("");
  // Bumped by Revert so sections holding uncommitted input text start over from the restored draft.
  const [revertEpoch, setRevertEpoch] = useState(0);

  // Both libraries' hooks run on every render (hooks can't be picked by library); the one not open gets `id: null`
  // and stays idle.
  const input: Omit<CardActionsInput<CardRow>, "id"> = {
    rawCard,
    refetchCard,
    session,
    writeLock,
    dirty,
    avatarPreview,
    setAvatarPreview,
    loadedAvatarPath,
    scrollToSection,
    scrollToElement,
    activeTab,
    stagedInput,
    revertEpoch,
    wardrobeJumps,
    closeDetail,
    imageGenerationAvailable,
    newTag,
    setNewTag,
  };
  const characterActions = useCharacterCardActions({
    ...input,
    id: library === "character" ? id : null,
    // The idle hook gets no row: it has nothing to read while a persona is open.
    rawCard:
      library === "character" ? (rawCard as Parameters<typeof useCharacterCardActions>[0]["rawCard"]) : undefined,
  });
  const personaActions = usePersonaCardActions({ ...input, id: library === "persona" ? id : null });
  const actions = (library === "character" ? characterActions : personaActions) as unknown as CardActions<string>;
  const { save, mari: mariFields } = actions;
  const busy = saving || writeLock.busy || !!actions.extraBusy;

  /** Resolves true when the save landed and no later draft change is still unsaved. */
  const handleSave = useCallback(async () => (await save()) === "saved", [save]);
  useEditorLeaveSave(`${config.leaveSaveKey}:${id}`, dirty, handleSave, busy);
  // Why the last Save or Try again failed, shown in the failed-save banner instead of a toast, which on a phone covers
  // the banner's Try again (#10408). Saves on leaving and Mari's Keep show no banner, so they keep the toast.
  const [saveError, setSaveError] = useState<string | null>(null);
  // A save that went through while the user typed on is neither "Saved" nor "Not saved".
  const saveForState = async () => {
    setSaveError(null);
    const outcome = await save(setSaveError);
    return outcome === "edited" ? undefined : outcome === "saved";
  };
  // The text of the fields the user took over with Edit, and the user's edit versions when Keep captured it.
  const takenOverRef = useRef<{
    id: string;
    values: Record<string, string>;
    versions: Map<string, number>;
  } | null>(null);
  // Counts Reverts, so a taken-over restore still waiting on its refetch never brings back text the user reverted.
  const revertCountRef = useRef(0);
  const revertWhileWriting = config.revertWhileWriting;
  const revertForm = useCallback(() => {
    if (!revertWhileWriting && writeLock.kindRef.current) return;
    revertCountRef.current += 1;
    takenOverRef.current = null;
    revertSession();
    setStagedInputOn(false);
    setNewTag("");
    setRevertEpoch((epoch) => epoch + 1);
  }, [revertWhileWriting, writeLock.kindRef, revertSession]);
  const saveState = useEditorSaveState({
    itemId: id,
    dirty,
    saving: busy,
    save: saveForState,
    revert: revertForm,
  });

  // Prof. Mari and the card's fields: focused field (so "make this warmer" knows the target), reveal and working
  // glow, the companion panel or sheet, and her change reviewed in the fields. The content (and its scroll root) only
  // renders when the editor is ready; see the loading return below.
  const editorReady = !isLoading && !!session.draft;
  const { workingOffscreen, revealWorkingField } = useMariEditorFields(contentRef, id, editorReady, scrollToElement);
  useMariCompanionEditor(contentRef, editorReady);
  // The open card, cleared on unmount (in the commit, like the lock and session teardown): a refetch that outlives the
  // screen must not write here.
  const openIdRef = useRef<string | null>(id);
  useLayoutEffect(() => {
    openIdRef.current = id;
    takenOverRef.current = null;
    return () => {
      openIdRef.current = null;
    };
  }, [id]);
  // Keep in a field first saves the user's unsaved text, so her change lands on a saved card and Undo restores that
  // saved text. Fields the user took over with Edit get the user's text back after her change lands, unsaved, for the
  // user's own Save.
  const mariReview = useMariFieldReview({
    entityId: id,
    current: (fieldId) => mariFields.read(session.draft, fieldId),
    touched: (fieldId) => mariFields.read(session.draft, fieldId) !== mariFields.read(session.base, fieldId),
    edit: mariFields.edit,
    beforeKeep: async (takenOver) => {
      if (takenOver)
        takenOverRef.current = {
          id,
          values: Object.fromEntries(
            takenOver.map((fieldId) => [fieldId, mariFields.read(session.draftRef.current, fieldId)]),
          ),
          versions: new Map(cardFieldKeys(session.draftRef.current).map((key) => [key, session.editVersion(key)])),
        };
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
    if (!taken || taken.id !== id || Object.keys(taken.values).length === 0) return;
    const revertsBefore = revertCountRef.current;
    const fresh = (await refetchCard()).data as CardEditorRow | undefined;
    if (!fresh || fresh.id !== id || openIdRef.current !== id || revertCountRef.current !== revertsBefore) return;
    // The user typed since Keep: their newer text stays, and Undo still brings back the text saved before her change.
    const keys = new Set([...taken.versions.keys(), ...cardFieldKeys(session.draftRef.current)]);
    for (const key of keys) if (session.editVersion(key) !== (taken.versions.get(key) ?? 0)) return;
    const server = cardDraftOfRow(fresh);
    if (!server) return;
    session.adoptServer(server);
    toast.dismiss(`${library}-rebase-${id}`);
    for (const [fieldId, text] of Object.entries(taken.values)) mariFields.edit(fieldId, text);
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
    if (review.fields.some((field) => field.entityId === id)) void restoreTakenOver();
  }, [mariReview.review, id]);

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

  const saveDisabled = !saveState.canSave || !!actions.saveBlocked;
  return (
    <MariFieldReviewProvider value={mariReview.value} entityId={id}>
      <div
        data-card-editor={id}
        className="mari-editor-shell mari-editor-legacy-bridge flex flex-1 flex-col overflow-hidden"
      >
        {view.modals}
        <CardEditor
          {...view.editor}
          busy={writeLock.busy}
          tabs={actions.tabs}
          activeTab={activeTab}
          onTabChange={scrollToSection}
          saveLabel={actions.saveLabel ?? localizeUi(saving ? "editor.save.saving" : "editor.save.action")}
          saveDisabled={saveDisabled}
          saveButtonClassName={cn(
            "mari-editor-action mari-editor-action--primary mari-editor-action--save inline-flex",
            saveDisabled && "cursor-not-allowed opacity-50",
          )}
          onSave={() => void saveState.requestSave()}
          saveState={saveState}
          saveError={saveError}
          contentRef={contentRef}
          workingOffscreen={workingOffscreen}
          onRevealWorkingField={revealWorkingField}
        >
          <WandCardContext.Provider value={wandCard}>{view.sections}</WandCardContext.Provider>
        </CardEditor>
      </div>
    </MariFieldReviewProvider>
  );
}
