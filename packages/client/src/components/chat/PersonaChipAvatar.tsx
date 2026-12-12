// ──────────────────────────────────────────────
// The small picture of who you are in a chat (a persona, or a character you play), for the composer's switchers.
// The picture with its crop; the initial on the persona's colour only when there is no picture. A persona keeps its
// colour as a thin ring around the picture ("one colour per persona").
// ──────────────────────────────────────────────
import { avatarInitial } from "../../lib/avatar-initial";
import { avatarPreviewSrc } from "../../lib/avatar-preview";
import { personaPaint } from "../../lib/persona-paint";
import { cn, getAvatarCropStyle } from "../../lib/utils";

type AvatarCrop = Parameters<typeof getAvatarCropStyle>[0];

export function PersonaChipAvatar({
  name,
  avatarPath,
  avatarCrop,
  persona,
  className,
}: {
  name: string;
  avatarPath?: string | null;
  avatarCrop?: AvatarCrop;
  /** The persona (for its colour); none when you play a character. */
  persona?: Parameters<typeof personaPaint>[0] | null;
  className?: string;
}) {
  const paint = persona ? personaPaint(persona) : undefined;
  if (avatarPath) {
    return (
      // The ring is the persona's paint behind a 2px gap (it may be a gradient, which a CSS ring can't draw).
      <span
        className={cn("flex h-6 w-6 rounded-full", paint && "p-[2px]", className)}
        style={paint ? { background: paint } : undefined}
        data-persona-chip-avatar="image"
      >
        {/* A saved crop places the whole picture absolutely, sized to this frame: the frame must be the positioned,
            clipping box, or the full picture spills out and stretches the composer (Dec 12). */}
        <span className="relative block h-full w-full overflow-hidden rounded-full">
          <img
            src={avatarPreviewSrc(avatarPath, "row")}
            alt=""
            aria-hidden="true"
            draggable={false}
            className="h-full w-full object-cover"
            style={getAvatarCropStyle(avatarCrop)}
          />
        </span>
      </span>
    );
  }
  return (
    <span
      className={cn(
        "flex h-6 w-6 items-center justify-center rounded-full text-[0.6875rem] font-semibold",
        paint ? "text-white" : "bg-foreground/10 text-foreground/60",
        className,
      )}
      style={paint ? { background: paint } : undefined}
      data-persona-chip-avatar="initial"
      aria-hidden="true"
    >
      {avatarInitial(name)}
    </span>
  );
}
