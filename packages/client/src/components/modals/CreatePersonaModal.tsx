// ──────────────────────────────────────────────
// Modal: Create Persona (avatar + name, like Create Character)
// ──────────────────────────────────────────────
import { useId, useRef, useState } from "react";
import { Modal } from "../ui/Modal";
import { SHEET_BUTTON_PRIMARY, SHEET_BUTTON_QUIET } from "../ui/neutral-surface-styles";
import { useUpdateChat } from "../../hooks/use-chats";
import { toast } from "sonner";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { useCreatePersona, useUploadPersonaAvatar } from "../../hooks/use-characters";
import { useUIStore } from "../../stores/ui.store";
import { Camera, User } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { Spinner } from "../ui/Spinner";

interface Props {
  open: boolean;
  onClose: () => void;
  defaultName?: string;
  /**
   * Made from a chat's persona picker: the new persona becomes that chat's persona and you stay in the chat, with
   * "Edit details" on the toast to fill it in later (QC panel 3 #11). Without it, its editor opens as before.
   */
  forChatId?: string | null;
}

export function CreatePersonaModal({ open, onClose, defaultName = "", forChatId = null }: Props) {
  const { t: localizeUi } = useUiTranslation();
  const nameId = useId();
  const createPersona = useCreatePersona();
  const updateChat = useUpdateChat();
  const uploadAvatar = useUploadPersonaAvatar();
  const openPersonaDetail = useUIStore((s) => s.openPersonaDetail);
  const [name, setName] = useState(defaultName);
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setName(defaultName);
      setAvatarDataUrl(null);
    }
  }

  const reset = () => {
    setName("");
    setAvatarDataUrl(null);
  };

  // Pull, backdrop, Esc and Cancel all ask before throwing away a typed name or a picked picture.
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
    reader.onload = () => setAvatarDataUrl(reader.result as string);
    reader.readAsDataURL(file);
  };

  const handleCreate = async () => {
    if (!name.trim()) return;
    try {
      const result = await createPersona.mutateAsync({
        name: name.trim(),
        description: "",
      });
      const personaId = (result as { id: string })?.id;
      const personaName = name.trim();
      if (personaId && avatarDataUrl) {
        try {
          await uploadAvatar.mutateAsync({ id: personaId, avatar: avatarDataUrl });
        } catch {
          // Not fatal: the persona is made, and the picture can be added in its editor.
        }
      }
      onClose();
      reset();
      if (!personaId) return;
      if (!forChatId) {
        openPersonaDetail(personaId);
        return;
      }
      // The modal is closed (unmounted) by now, and per-call mutate() callbacks are dropped on unmount, so wait on
      // the promise instead.
      void updateChat
        .mutateAsync({ id: forChatId, personaId, personaCharacterId: null })
        .then(() =>
          toast.success(localizeUi("ui.modals.createpersonamodal.selectedForChat", { name: personaName }), {
            action: {
              label: localizeUi("ui.modals.createpersonamodal.editDetails"),
              onClick: () => openPersonaDetail(personaId),
            },
          }),
        )
        .catch(() => {});
    } catch {
      // stay in modal on failure
    }
  };

  return (
    <Modal
      open={open}
      onClose={guardedClose}
      title={localizeUi("ui.modals.createpersonamodal.createPersona")}
      width="max-w-sm"
      closeButtonClassName="max-sm:hidden"
      footer={
        <>
          <button
            onClick={handleCreate}
            disabled={!name.trim() || createPersona.isPending || uploadAvatar.isPending}
            className={SHEET_BUTTON_PRIMARY}
          >
            {createPersona.isPending || uploadAvatar.isPending ? <Spinner size="sm" /> : <User size="0.75rem" />}
            {localizeUi("ui.modals.createpersonamodal.createPersona")}
          </button>
          <button onClick={guardedClose} className={SHEET_BUTTON_QUIET}>
            {localizeUi("chat.delete.dialog.cancel")}
          </button>
        </>
      }
    >
      <div className="flex flex-col items-center gap-4">
        {/* Avatar picker, as in Create Character (QC panel 3, p3-18) */}
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          aria-label={localizeUi("ui.modals.createcharactermodal.chooseAvatar")}
          className="mari-chrome-accent-tile mari-accent-animated group relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-full transition-transform hover:scale-105"
        >
          {avatarDataUrl ? (
            <img src={avatarDataUrl} alt={localizeUi("editor.avatar.label")} className="h-full w-full object-cover" />
          ) : (
            <User size="2.25rem" className="text-current" />
          )}
          <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
            <Camera size="1.25rem" className="text-white" />
          </div>
        </button>
        <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarPick} />
        <p className="w-full text-xs text-[var(--muted-foreground)]">
          {localizeUi("ui.modals.createpersonamodal.personasDefineYourIdentityAndDescriptionThatGetInjected")}
        </p>

        <div className="w-full">
          <label htmlFor={nameId} className="mb-1 block text-xs font-medium text-[var(--muted-foreground)]">
            {localizeUi("ui.modals.createcharactermodal.name")}
          </label>
          <input
            id={nameId}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
            placeholder={localizeUi("ui.modals.createpersonamodal.myPersona")}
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
