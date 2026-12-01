import { Download, Paintbrush, Wand2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Spinner } from "./Spinner";

interface AvatarReplaceActionsProps {
  hasAvatar: boolean;
  uploading: boolean;
  generationAvailable: boolean;
  onUpload: () => void;
  onGenerate: () => void;
  onEdit?: () => void;
  editing?: boolean;
  onOpenGallery?: () => void;
  /** "cover" words the buttons for a lorebook picture instead of an avatar. */
  kind?: "avatar" | "cover";
  /** An extra line under the help text (the character editor's note about character-card PNGs). */
  hint?: string;
}

export function AvatarReplaceActions({
  hasAvatar,
  uploading,
  generationAvailable,
  onUpload,
  onGenerate,
  onEdit,
  editing = false,
  onOpenGallery,
  kind = "avatar",
  hint,
}: AvatarReplaceActionsProps) {
  const { t } = useTranslation();
  const isCover = kind === "cover";

  return (
    <section className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--secondary)]/70 p-3">
      <div>
        <h3 className="text-xs font-semibold text-[var(--foreground)]">
          {hasAvatar
            ? isCover
              ? t("editor.cover.replace.title")
              : t("editor.avatar.replace.title")
            : isCover
              ? t("editor.cover.add.title")
              : t("editor.avatar.add.title")}
        </h3>
        <p className="mt-0.5 text-[0.6875rem] leading-5 text-[var(--muted-foreground)]">
          {t("editor.avatar.actions.help")}
        </p>
        {hint && <p className="mt-1 text-[0.6875rem] leading-5 text-[var(--muted-foreground)]">{hint}</p>}
      </div>
      {onOpenGallery && (
        <p className="text-[0.6875rem] leading-5 text-[var(--muted-foreground)]">
          {t("editor.avatar.gallery.hint")}{" "}
          <button
            type="button"
            onClick={onOpenGallery}
            className="inline-flex min-h-11 items-center rounded font-medium text-[var(--foreground)] underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          >
            {t("editor.avatar.gallery.open")}
          </button>
        </p>
      )}
      <div className="grid grid-cols-2 gap-2 max-[360px]:grid-cols-1">
        <button
          type="button"
          onClick={onUpload}
          disabled={uploading}
          aria-busy={uploading}
          className="mari-chrome-control mari-chrome-control--small flex min-h-10 items-center justify-center gap-1.5 text-xs disabled:cursor-wait disabled:opacity-60"
        >
          {uploading ? <Spinner size="sm" /> : <Download size="0.875rem" />}
          <span>
            {uploading
              ? isCover
                ? t("editor.cover.uploading")
                : t("editor.avatar.uploading")
              : isCover
                ? t("editor.cover.upload")
                : t("editor.avatar.upload")}
          </span>
        </button>
        <button
          type="button"
          onClick={onGenerate}
          disabled={!generationAvailable || uploading}
          title={
            !generationAvailable
              ? isCover
                ? t("editor.cover.generate.unavailable")
                : t("editor.avatar.generate.unavailable")
              : undefined
          }
          className="mari-chrome-control mari-chrome-control--small flex min-h-10 items-center justify-center gap-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Wand2 size="0.875rem" />
          <span>{t("editor.avatar.generate")}</span>
        </button>
      </div>
      {hasAvatar && onEdit && (
        <button
          type="button"
          onClick={onEdit}
          disabled={uploading || editing}
          className="mari-chrome-control mari-chrome-control--small flex min-h-11 w-full items-center justify-center gap-1.5 text-xs disabled:opacity-60"
        >
          {editing ? <Spinner size="sm" /> : <Paintbrush size="0.875rem" />}
          {t("images.entity.editAvatar")}
        </button>
      )}
    </section>
  );
}
