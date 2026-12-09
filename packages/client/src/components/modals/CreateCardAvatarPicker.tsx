// ──────────────────────────────────────────────
// The picture at the top of the New character and New persona windows
//
// The round picture opens the file chooser, and a visible "Choose avatar" / "Change avatar" button under it does the
// same: the camera that only showed on hover could not be reached by touch (panel 7 p10-16). Both windows use this,
// so they read the same.
// ──────────────────────────────────────────────
import type { CSSProperties } from "react";
import { Camera, User } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";

export function CreateCardAvatarPicker({
  avatarDataUrl,
  imageStyle,
  onChoose,
}: {
  avatarDataUrl: string | null;
  imageStyle?: CSSProperties;
  onChoose: () => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const label = localizeUi(
    avatarDataUrl ? "ui.modals.createcharactermodal.changeAvatar" : "ui.modals.createcharactermodal.chooseAvatar",
  );
  return (
    <div className="flex flex-col items-center gap-1.5" data-create-card-avatar="">
      {/* The picture is a second, larger target for a pointer; the button below is the one a keyboard reaches. */}
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        onClick={onChoose}
        className="mari-chrome-accent-tile mari-accent-animated group relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-full transition-transform hover:scale-105"
      >
        {avatarDataUrl ? (
          <img src={avatarDataUrl} alt="" className="h-full w-full object-cover" style={imageStyle} />
        ) : (
          <User size="2.25rem" className="text-current" />
        )}
      </button>
      <button
        type="button"
        onClick={onChoose}
        className="inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[var(--primary)] transition-colors hover:bg-[var(--primary)]/10 max-md:min-h-11"
      >
        <Camera size="0.875rem" aria-hidden="true" />
        {label}
      </button>
    </div>
  );
}
