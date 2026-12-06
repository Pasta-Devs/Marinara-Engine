// ──────────────────────────────────────────────
// Modal: Create Character (avatar + name only)
// ──────────────────────────────────────────────
import { useId, useState, useRef } from "react";
import { Modal } from "../ui/Modal";
import { SHEET_BUTTON_PRIMARY, SHEET_BUTTON_QUIET } from "../ui/neutral-surface-styles";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { useCreateCharacter, useUploadAvatar } from "../../hooks/use-characters";
import { useUIStore } from "../../stores/ui.store";
import { Sparkles, User, Camera } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { Spinner } from "../ui/Spinner";
import type { SourceRectAvatarCrop } from "@marinara-engine/shared";
import { defaultAvatarCropFor } from "../../lib/avatar-default-crop";
import { getAvatarCropStyle } from "../../lib/utils";

interface Props {
  open: boolean;
  onClose: () => void;
  defaultName?: string;
}

export function CreateCharacterModal({ open, onClose, defaultName = "" }: Props) {
  const { t: localizeUi } = useUiTranslation();
  const nameId = useId();
  const createCharacter = useCreateCharacter();
  const uploadAvatar = useUploadAvatar();
  const openCharacterDetail = useUIStore((s) => s.openCharacterDetail);

  const [name, setName] = useState(defaultName);
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | null>(null);
  // A tall picture starts framed near its top, so the head is not cut at the middle (QC panel 5, p3-14).
  const [avatarCrop, setAvatarCrop] = useState<SourceRectAvatarCrop | null>(null);
  const pickedRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setName("");
    setAvatarDataUrl(null);
    setAvatarCrop(null);
    pickedRef.current = null;
  };

  // Pull, backdrop, Esc and Cancel all ask before throwing away typed input.
  const guardedClose = async () => {
    const dirty = name.trim() !== defaultName.trim() || avatarDataUrl !== null;
    if (
      dirty &&
      !(await showConfirmDialog({
        title: localizeUi("ui.stateEditor.discard.title"),
        message: localizeUi("ui.stateEditor.discard.message"),
        confirmLabel: localizeUi("ui.stateEditor.discard.confirm"),
        cancelLabel: localizeUi("ui.stateEditor.discard.cancel"),
        tone: "destructive",
      }))
    )
      return;
    onClose();
    reset();
  };

  const handleAvatarPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      setAvatarDataUrl(dataUrl);
      setAvatarCrop(null);
      pickedRef.current = dataUrl;
      void defaultAvatarCropFor(dataUrl).then((crop) => {
        if (pickedRef.current === dataUrl) setAvatarCrop(crop);
      });
    };
    reader.readAsDataURL(file);
  };

  const handleCreate = async () => {
    if (!name.trim()) return;

    try {
      const result = await createCharacter.mutateAsync({
        name,
        data: {
          name,
          description: "",
          personality: "",
          first_mes: "",
          scenario: "",
          system_prompt: "",
          mes_example: "",
          creator_notes: "",
          tags: [],
          creator: "",
          character_version: "1.0",
          extensions: {},
          alternate_greetings: [],
          character_book: undefined,
          post_history_instructions: "",
        },
        format: "chara_card_v2" as const,
      });

      const charId = (result as { id: string })?.id;

      // Upload avatar if one was selected
      if (charId && avatarDataUrl) {
        try {
          await uploadAvatar.mutateAsync({
            id: charId,
            avatar: avatarDataUrl,
            ...(avatarCrop ? { data: { extensions: { avatarCrop } } } : {}),
          });
        } catch {
          // non-fatal — character still created
        }
      }

      onClose();
      reset();

      // Open the full editor so the user can fill in the rest
      if (charId) {
        openCharacterDetail(charId);
      }
    } catch {
      // creation failed — stay in modal
    }
  };

  return (
    <Modal
      open={open}
      onClose={guardedClose}
      title={localizeUi("ui.modals.createcharactermodal.createCharacter")}
      width="max-w-sm"
      closeButtonClassName="max-sm:hidden"
      footer={
        <>
          <button
            onClick={handleCreate}
            disabled={!name.trim() || createCharacter.isPending}
            className={SHEET_BUTTON_PRIMARY}
          >
            {createCharacter.isPending ? <Spinner size="sm" /> : <Sparkles size="0.75rem" />}
            {localizeUi("ui.modals.createcharactermodal.createCharacter")}
          </button>
          <button onClick={guardedClose} className={SHEET_BUTTON_QUIET}>
            {localizeUi("chat.delete.dialog.cancel")}
          </button>
        </>
      }
    >
      <div className="flex flex-col items-center gap-4">
        {/* Avatar picker */}
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          aria-label={localizeUi("ui.modals.createcharactermodal.chooseAvatar")}
          className="mari-chrome-accent-tile mari-accent-animated group relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-full transition-transform hover:scale-105"
        >
          {avatarDataUrl ? (
            <img
              src={avatarDataUrl}
              alt={localizeUi("editor.avatar.label")}
              className="h-full w-full object-cover"
              style={getAvatarCropStyle(avatarCrop)}
            />
          ) : (
            <User size="2.25rem" className="text-current" />
          )}
          <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
            <Camera size="1.25rem" className="text-white" />
          </div>
        </button>
        <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarPick} />

        {/* Name */}
        <div className="w-full">
          <label htmlFor={nameId} className="mb-1 block text-xs font-medium text-[var(--muted-foreground)]">
            {localizeUi("ui.modals.createcharactermodal.name")}
          </label>
          <input
            id={nameId}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={localizeUi("ui.modals.createcharactermodal.characterName")}
            autoFocus
            onKeyDown={(e) => {
              if (e.key === "Enter") handleCreate();
            }}
            className="w-full rounded-lg bg-[var(--secondary)] px-3 py-2 text-sm outline-none ring-1 ring-transparent transition-shadow focus:ring-[var(--primary)] max-sm:text-base"
          />
        </div>
      </div>
    </Modal>
  );
}
