// ──────────────────────────────────────────────
// Chat: Generate a picture (the plus menu row and /photo; shared by ChatInput and ConversationInput)
//
// The command forms' shell (ComposerCommandForm: a Modal, a bottom sheet on phones), in two steps. Describe: what the
// picture shows, who is in it and its shape. Then the picture, with Edit (the full image viewer: Regenerate, and Edit image with a painted mask)
// and Attach, which puts it on your next message. Every picture you don't attach is deleted when the form closes, from
// the chat's gallery and from disk, so unused generations don't pile up. With "Write the prompt for me" on, the chat's
// Prompt Model writes the image prompt (and NovelAI captions). With "Expose media prompts before sending" on, Generate
// first shows the prompt for review.
// ──────────────────────────────────────────────
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { UserRound } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { toastError } from "../../../lib/error-text";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "../../../lib/api-client";
import { cn } from "../../../lib/utils";
import { galleryKeys, useGenerateChatPicture, type ChatImage } from "../../../hooks/use-gallery";
import { useChatStore } from "../../../stores/chat.store";
import { useUIStore } from "../../../stores/ui.store";
import { CharacterPickerList } from "../../characters/CharacterPickerList";
import {
  ImagePromptReviewModal,
  type ImagePromptReviewCharacterPrompt,
  type ImagePromptReviewItem,
} from "../../ui/ImagePromptReviewModal";
import { Modal } from "../../ui/Modal";
import { Spinner } from "../../ui/Spinner";
import { SHEET_BUTTON_PRIMARY, SHEET_BUTTON_QUIET } from "../../ui/neutral-surface-styles";
import { SettingsSwitch } from "../../panels/settings/SettingControls";
import { ChatImageLightbox } from "../ChatImageLightbox";
import type { GalleryLink, PictureUse } from "./composer-attachments";
import type { FormCharacter } from "./composer-command-forms";
import type { ComposerMenuMode } from "./composer-menu-commands";
import { NARROW_TOUCH_PHONE_QUERY } from "../../../hooks/use-match-media";

export type ComposerPictureShape = "wide" | "square" | "tall";
const SHAPES: readonly ComposerPictureShape[] = ["square", "wide", "tall"];
const PICTURE_USES: readonly PictureUse[] = ["sent", "reference"];

// ComposerCommandForm's field styles.
const LABEL = "mb-1.5 block text-xs font-medium text-[var(--foreground)]";
const FIELD = "mari-chrome-field min-h-10 w-full rounded-lg px-3 py-2 text-xs max-sm:text-base";
const HINT = "mt-1 text-[0.6875rem] leading-snug text-[var(--muted-foreground)] max-sm:text-[13px]";
const ERROR = "mt-1 text-[0.6875rem] leading-snug text-[var(--marinara-app-accent-static)] max-sm:text-[13px]";
const CHIP =
  "rounded-md px-2.5 py-1.5 text-[0.6875rem] font-semibold ring-1 ring-[var(--border)] transition-colors max-sm:min-h-11 max-sm:text-[13px]";
const CHIP_ON = "bg-[var(--primary)] text-[var(--primary-foreground)]";
const CHIP_OFF =
  "bg-[var(--background)] text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]";

const NO_CHARACTERS: readonly FormCharacter[] = [];

// As ChatArea's media prompt previews: a preview that takes this long falls back to generating without a review.
const PROMPT_PREVIEW_TIMEOUT_MS = 180_000;
const isPromptPreviewTimeout = (error: unknown) => error instanceof DOMException && error.name === "TimeoutError";

/** A radio group of chips: one tab stop (the picked one), arrow keys and Home/End move and pick, as native radios do. */
function ChipRadioGroup<T extends string>({
  labelledBy,
  choices,
  value,
  onChange,
  disabled,
  label,
}: {
  labelledBy: string;
  choices: readonly T[];
  value: T;
  onChange: (choice: T) => void;
  disabled: boolean;
  label: (choice: T) => string;
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = choices.length - 1;
    const next =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? index === last
          ? 0
          : index + 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? index === 0
            ? last
            : index - 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : null;
    if (next === null) return;
    event.preventDefault();
    onChange(choices[next]!);
    refs.current[next]?.focus();
  };
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="flex flex-wrap gap-1.5">
      {choices.map((choice, index) => (
        <button
          key={choice}
          ref={(node) => {
            refs.current[index] = node;
          }}
          type="button"
          role="radio"
          aria-checked={value === choice}
          tabIndex={value === choice ? 0 : -1}
          onClick={() => onChange(choice)}
          onKeyDown={(event) => onKeyDown(event, index)}
          disabled={disabled}
          className={cn(CHIP, value === choice ? CHIP_ON : CHIP_OFF)}
        >
          {label(choice)}
        </button>
      ))}
    </div>
  );
}

interface ComposerPictureFormProps {
  /** Whether the form is open; it opens with `description` (what `/photo …` typed, or empty from the menu). */
  open: boolean;
  description?: string;
  mode: ComposerMenuMode;
  chatId: string | null;
  characters?: readonly FormCharacter[];
  persona?: { name: string } | null;
  /**
   * Hands the picture to the composer as a file for the next message, with its place in the chat's gallery so the
   * sent picture can be regenerated; resolves to whether it was attached.
   */
  onAttach: (file: File, gallery: GalleryLink) => Promise<boolean>;
  onClose: () => void;
  restoreFocusRef?: RefObject<HTMLElement | null>;
}

export function ComposerPictureForm({ open, description = "", chatId, ...props }: ComposerPictureFormProps) {
  // Each opening starts fresh; the last one stays mounted while it fades out.
  const [opening, setOpening] = useState({ open, count: 0 });
  if (open !== opening.open) setOpening({ open, count: open ? opening.count + 1 : opening.count });
  if (!chatId) return null;
  return (
    <ComposerPictureDialog
      key={`${chatId}:${opening.count}`}
      open={open}
      chatId={chatId}
      initialDescription={description}
      {...props}
    />
  );
}

function ComposerPictureDialog({
  open,
  chatId,
  initialDescription,
  mode,
  characters = NO_CHARACTERS,
  persona = null,
  onAttach,
  onClose,
  restoreFocusRef,
}: Omit<ComposerPictureFormProps, "description" | "chatId"> & { chatId: string; initialDescription: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const generatePicture = useGenerateChatPicture(chatId);
  const writePrompt = useUIStore((state) => state.composerPictureWritesPrompt === true);
  const setWritePrompt = useUIStore((state) => state.setComposerPictureWritesPrompt);
  const formId = useId();
  const [description, setDescription] = useState(initialDescription);
  const [castIds, setCastIds] = useState<string[]>([]);
  const [includePersona, setIncludePersona] = useState(false);
  const [shape, setShape] = useState<ComposerPictureShape>("square");
  // Every opening starts at the mode's default: Conversation sends the picture, Roleplay uses it as a reference.
  const [pictureUse, setPictureUse] = useState<PictureUse>(mode === "roleplay" ? "reference" : "sent");
  const [showErrors, setShowErrors] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [image, setImage] = useState<ChatImage | null>(null);
  const [viewing, setViewing] = useState(false);
  const [review, setReview] = useState<ImagePromptReviewItem | null>(null);
  // The picture made with the avatars as reference pictures; a version picked or made in the viewer isn't it.
  const [referencesFor, setReferencesFor] = useState<string | null>(null);
  const [attaching, setAttaching] = useState(false);
  const [phone] = useState(() => window.matchMedia(NARROW_TOUCH_PHONE_QUERY).matches);
  // Every picture this opening made, so the ones not attached can be deleted; and whether the form is still open,
  // so a picture that arrives after closing is deleted too.
  const triesRef = useRef<string[]>([]);
  const keptRef = useRef<string | null>(null);
  const closedRef = useRef(false);

  const deleteUnattached = useCallback(() => {
    const doomed = triesRef.current.filter((id) => id !== keptRef.current);
    triesRef.current = [];
    if (doomed.length === 0) return;
    // keepalive: the deletes still go out when the page is closing.
    void Promise.allSettled(
      doomed.map((id) =>
        api.delete(`/gallery/${encodeURIComponent(id)}?chatId=${encodeURIComponent(chatId)}`, undefined, {
          keepalive: true,
        }),
      ),
    ).then(() => qc.invalidateQueries({ queryKey: galleryKeys.chat(chatId) }));
  }, [chatId, qc]);

  const close = useCallback(() => {
    closedRef.current = true;
    deleteUnattached();
    onClose();
  }, [deleteUnattached, onClose]);

  // Leaving the chat unmounts the form without onClose, and a reload or a closed tab skips the unmount: their tries
  // go too. The body marks it open again, because StrictMode runs the cleanup once at mount in dev, and a form left
  // marked closed throws its picture away.
  useEffect(() => {
    closedRef.current = false;
    window.addEventListener("pagehide", deleteUnattached);
    return () => {
      window.removeEventListener("pagehide", deleteUnattached);
      if (closedRef.current) return;
      closedRef.current = true;
      deleteUnattached();
    };
  }, [deleteUnattached]);

  // "Open setting" on a failure toast closes this form first, or its focus trap keeps the keyboard from Settings.
  const closeForSetting = () => {
    if (!closedRef.current) close();
  };

  const remember = (next: ChatImage) => {
    triesRef.current = [...triesRef.current, next.id];
    if (closedRef.current) deleteUnattached();
  };

  const missingDescription = description.trim().length === 0;
  const request = () => ({
    shape,
    prompt: description.trim(),
    characterIds: castIds,
    includePersona,
    writePrompt,
    queueImageGenerationRequests: useUIStore.getState().queueImageGenerationRequests,
    debugMode: useUIStore.getState().debugMode,
  });

  // Draws the picture; `overrides` is what the prompt review came back with.
  const draw = async (overrides?: {
    promptOverride: string;
    negativePromptOverride?: string;
    characterPromptsOverride?: ImagePromptReviewCharacterPrompt[];
  }) => {
    setGenerating(true);
    try {
      const next = await generatePicture.mutateAsync({ ...request(), ...overrides });
      remember(next);
      if (closedRef.current) return;
      setReferencesFor(next.usesReferences === true ? next.id : null);
      setImage(next);
    } catch (error) {
      if (!closedRef.current) {
        toastError(error, t("chat.input.picture.failed"), closeForSetting);
      }
    } finally {
      if (!closedRef.current) setGenerating(false);
    }
  };

  const generate = async (event?: FormEvent) => {
    event?.preventDefault();
    if (generating) return;
    if (missingDescription) {
      setShowErrors(true);
      return;
    }
    if (!useUIStore.getState().reviewImagePromptsBeforeSend) {
      await draw();
      return;
    }
    // "Expose media prompts before sending": the server writes the prompt without drawing, and the review shows it.
    setGenerating(true);
    try {
      const preview = await api.post<{ items: Array<ImagePromptReviewItem & { usesReferences?: boolean }> }>(
        `/gallery/${chatId}/generate-image`,
        { kind: "picture", ...request(), previewOnly: true },
        { signal: AbortSignal.timeout(PROMPT_PREVIEW_TIMEOUT_MS) },
      );
      const item = preview.items[0];
      if (closedRef.current) return;
      if (item) {
        setReview({ ...item, title: t("chat.input.picture.title"), details: `${item.width}×${item.height}` });
        setGenerating(false);
        return;
      }
    } catch (error) {
      if (closedRef.current) return;
      if (!isPromptPreviewTimeout(error)) {
        toastError(error, t("chat.input.picture.failed"), closeForSetting);
        setGenerating(false);
        return;
      }
      // A written prompt is never drawn unreviewed: the picture waits for another try.
      if (writePrompt) {
        toast.error(t("chat.input.picture.previewTimedOutWriter"));
        setGenerating(false);
        return;
      }
      toast.error(t("chat.input.picture.previewTimedOut"));
    }
    await draw();
  };

  const confirmReview = (overrides: Array<{ prompt: string; negativePrompt?: string }>) => {
    const reviewed = overrides[0];
    setReview(null);
    if (!reviewed?.prompt.trim()) return;
    void draw({
      promptOverride: reviewed.prompt,
      ...(reviewed.negativePrompt !== undefined ? { negativePromptOverride: reviewed.negativePrompt } : {}),
      // The captions aren't edited in the review; they go back with the prompt, so the picture is drawn from them.
      ...(review?.characterPrompts ? { characterPromptsOverride: review.characterPrompts } : {}),
    });
  };

  // The viewer regenerates and edits: every picture it makes is a try of this form (deleted unless attached), and the
  // form follows the viewer, so Attach takes the newest one.
  const followViewer = (active: ChatImage) => {
    if (!triesRef.current.includes(active.id)) remember(active);
    setImage((current) => (current?.id === active.id ? current : active));
  };

  // Attaching failed or was refused: the picture is a try again, and goes now if the form closed meanwhile.
  const release = (id: string) => {
    if (keptRef.current === id) keptRef.current = null;
    if (closedRef.current) {
      triesRef.current = [...triesRef.current, id];
      deleteUnattached();
      return;
    }
    setAttaching(false);
  };

  const attach = async () => {
    if (!image || attaching) return;
    setAttaching(true);
    try {
      // Through the API client, so the media read gets its auth; it adds the /api prefix image.url already has.
      const blob = await api.blob(image.url.replace(/^\/api(?=\/)/, ""));
      const extension = blob.type.split("/")[1]?.replace("jpeg", "jpg") || "png";
      // The form closed, or another chat opened, while the picture downloaded: it is not attached anywhere.
      // addFiles attaches to whichever chat is open, so the chat must still be this one.
      if (closedRef.current || useChatStore.getState().activeChatId !== chatId) {
        setAttaching(false);
        return;
      }
      // Kept from here on: closing while the composer prepares the file must not delete the picture it attaches.
      keptRef.current = image.id;
      const attached = await onAttach(new File([blob], `picture.${extension}`, { type: blob.type || "image/png" }), {
        galleryId: image.id,
        url: image.url,
        prompt: image.prompt,
        pictureUse,
        description: description.trim(),
      });
      // The composer already said why it refused the file; the picture stays here, still eligible for cleanup.
      if (!attached) {
        release(image.id);
        return;
      }
      close();
    } catch {
      toast.error(t("chat.input.picture.attachFailed"));
      release(image.id);
    }
  };

  const toggleCharacter = (id: string) =>
    setCastIds((current) => (current.includes(id) ? current.filter((other) => other !== id) : [...current, id]));

  const busy = generating || attaching;

  const describeStep = (
    <form id={formId} onSubmit={generate} noValidate className="flex flex-col gap-4" data-composer-picture="describe">
      <div>
        <label htmlFor={`${formId}-description`} className={LABEL}>
          {t("chat.input.picture.description")}
        </label>
        <textarea
          id={`${formId}-description`}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          rows={3}
          autoFocus={!phone}
          disabled={generating}
          aria-invalid={showErrors && missingDescription}
          aria-describedby={`${formId}-description-note`}
          placeholder={t("chat.input.picture.descriptionPlaceholder")}
          className={cn(FIELD, "resize-none")}
        />
        <p id={`${formId}-description-note`} className={showErrors && missingDescription ? ERROR : HINT}>
          {showErrors && missingDescription
            ? t("chat.input.picture.descriptionRequired")
            : writePrompt
              ? t("chat.input.picture.descriptionHintWriter")
              : t("chat.input.picture.descriptionHint")}
        </p>
      </div>
      {(characters.length > 0 || persona) && (
        <div>
          <p id={`${formId}-cast`} className={LABEL}>
            {t("chat.input.picture.cast")}
          </p>
          <div
            role="group"
            aria-labelledby={`${formId}-cast`}
            className={cn("flex min-h-0 flex-col", characters.length > 6 && "max-h-[min(16.25rem,36dvh)]")}
          >
            <CharacterPickerList
              kind="character"
              multiple
              only={characters.map((character) => character.id)}
              searchable={characters.length > 6}
              characterIds={castIds}
              onPickCharacter={toggleCharacter}
              defaultChoice={
                persona
                  ? {
                      label: t("chat.input.forms.me"),
                      subtitle: persona.name,
                      icon: <UserRound size="0.8rem" />,
                      picked: includePersona,
                      onPick: () => setIncludePersona((current) => !current),
                    }
                  : undefined
              }
            />
          </div>
          <p className={HINT}>{t("chat.input.picture.castHint")}</p>
        </div>
      )}
      <SettingsSwitch
        label={t("chat.input.picture.writePrompt")}
        description={t("chat.input.picture.writePromptHint")}
        checked={writePrompt}
        onChange={setWritePrompt}
        disabled={generating}
        labelPosition="start"
        className="justify-between gap-3 p-1.5 max-sm:min-h-11"
        labelClassName="text-xs font-medium"
      />
      <div>
        <p id={`${formId}-shape`} className={LABEL}>
          {t("chat.input.picture.shape")}
        </p>
        <ChipRadioGroup
          labelledBy={`${formId}-shape`}
          choices={SHAPES}
          value={shape}
          onChange={setShape}
          disabled={generating}
          label={(choice) => t(`chat.input.picture.shapes.${choice}`)}
        />
      </div>
      {generating && (
        <p role="status" className="flex items-center gap-2 text-xs font-medium text-[var(--foreground)]">
          <Spinner size="sm" aria-hidden="true" />
          {t("chat.input.picture.generating")}
        </p>
      )}
    </form>
  );

  const resultStep = image && (
    <div className="flex flex-col gap-3" data-composer-picture="result">
      <img
        src={image.url}
        alt={t("chat.input.picture.alt", { description: description.trim() })}
        className="mx-auto max-h-[min(24rem,45dvh)] w-auto max-w-full rounded-lg object-contain"
      />
      <div>
        <p id={`${formId}-use`} className={LABEL}>
          {t("chat.input.picture.useLabel")}
        </p>
        <ChipRadioGroup
          labelledBy={`${formId}-use`}
          choices={PICTURE_USES}
          value={pictureUse}
          onChange={setPictureUse}
          disabled={attaching}
          label={(choice) => t(`chat.input.picture.uses.${choice}`)}
        />
        <p className={HINT}>{t(`chat.input.picture.useHint.${pictureUse}`)}</p>
      </div>
      <p className={HINT}>{t("chat.input.picture.resultHint")}</p>
      {image.id === referencesFor && (
        <p className={HINT} data-composer-picture="references">
          {t("chat.input.picture.referencesHint")}
        </p>
      )}
    </div>
  );

  return (
    <>
      <Modal
        open={open}
        onClose={busy ? () => undefined : close}
        title={t("chat.input.picture.title")}
        width="max-w-md"
        chatFloatingPanel
        closeButtonClassName="max-sm:hidden"
        dataComponent="ComposerPictureForm"
        restoreFocusRef={phone ? undefined : restoreFocusRef}
        footer={
          image ? (
            <>
              <button type="button" onClick={() => void attach()} disabled={busy} className={SHEET_BUTTON_PRIMARY}>
                {t("chat.input.picture.attach")}
              </button>
              <button type="button" onClick={() => setViewing(true)} disabled={busy} className={SHEET_BUTTON_QUIET}>
                {t("chat.input.picture.edit")}
              </button>
              <button type="button" onClick={() => setImage(null)} disabled={busy} className={SHEET_BUTTON_QUIET}>
                {t("chat.input.picture.back")}
              </button>
            </>
          ) : (
            <>
              <button type="submit" form={formId} disabled={generating} className={SHEET_BUTTON_PRIMARY}>
                {t("chat.input.picture.generate")}
              </button>
              <button type="button" onClick={close} disabled={generating} className={SHEET_BUTTON_QUIET}>
                {t("chat.input.forms.cancel")}
              </button>
            </>
          )
        }
      >
        {image ? resultStep : describeStep}
      </Modal>
      <ImagePromptReviewModal
        open={review !== null}
        items={review ? [review] : []}
        onCancel={() => setReview(null)}
        onConfirm={confirmReview}
      />
      {viewing && image && (
        <ChatImageLightbox
          image={image}
          alt={t("chat.input.picture.alt", { description: description.trim() })}
          regenerate={{}}
          pinEnabled={false}
          onActiveImageChange={followViewer}
          // The picture is gone: back to the description, as Change description does.
          onAllVersionsDeleted={() => setImage(null)}
          onClose={() => setViewing(false)}
        />
      )}
    </>
  );
}
