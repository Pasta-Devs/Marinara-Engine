import type { ReactNode, Ref } from "react";
import { PictureInPicture2, Sparkles } from "lucide-react";
import type { OrganizerEntry } from "./organizer/organizer-model";
import { cn } from "../../lib/utils";
import { AgentArtwork } from "./AgentArtwork";
import { StoreBanner } from "./organizer/OrganizerParts";
import { SurfaceBackButton } from "../ui/SurfaceBackButton";
import { SurfaceCloseButton } from "../ui/SurfaceCloseButton";
import { useEditorFloatControls } from "../ui/editor-float-context";

/**
 * The one header of every agent settings page: Back, store banner and logo, name, an optional
 * "author · version" line and actions. Downloaded agents show their store banner as the header,
 * with Back and actions on top and logo and name below; `compact` shrinks it to one row and fades the banner out, so the
 * scrolled-down row reads as the plain editor header. The banner stays mounted, so scrolling back up neither jumps nor reloads it. In the editors' float host
 * (#10454) it floats like EditorHeader: Float on the full page, a pull tears it off, and the window's bar holds Close.
 */
export function AgentDetailHeader({
  storeEntry,
  compact = false,
  headerRef,
  onBack,
  backLabel,
  title,
  meta,
  actions,
}: {
  storeEntry?: OrganizerEntry;
  compact?: boolean;
  headerRef?: Ref<HTMLDivElement>;
  onBack: () => void;
  /** Names where Back lands when the stack cannot (the feature host opens the Agents panel). */
  backLabel?: string;
  /** The name: a heading, or the editor's name field. */
  title: ReactNode;
  /** A short line under the name, such as "Pasta Devs · v1.5.15". */
  meta?: ReactNode;
  actions?: ReactNode;
}) {
  const hasBanner = Boolean(storeEntry?.store?.bannerSmallUrl ?? storeEntry?.store?.bannerUrl);
  const iconUrl = storeEntry?.store?.iconUrl;
  const tall = hasBanner && !compact;
  const float = useEditorFloatControls();
  return (
    <div
      ref={headerRef}
      data-float-pull={float?.canFloat || undefined}
      onPointerDown={float?.canFloat ? float.onHeaderPointerDown : undefined}
      className={cn(
        "mari-editor-header",
        hasBanner &&
          "relative isolate aspect-[16/7] w-full h-auto! max-h-[260px] content-between! border-b-0! p-4! transition-[max-height] duration-300 motion-reduce:transition-none @min-[40rem]:aspect-[16/5]",
        tall && "bg-transparent!",
        compact && hasBanner && "max-h-[4.5rem] flex-nowrap! bg-[var(--marinara-editor-bg,var(--background))]! py-3!",
      )}
    >
      {hasBanner && storeEntry && (
        <>
          <div
            aria-hidden={compact || undefined}
            className={cn(
              "@container absolute inset-0 -z-10 transition-opacity duration-300 motion-reduce:transition-none",
              compact && "opacity-0",
            )}
          >
            {/* The tall header's max-h-[260px] at aspect 16/5 (16/7 in a window under 40rem) caps it at 832px (594px) wide; past that, centre the
                artwork at that width and fade its sides, the fade growing from 0 with the spare width (100cqw - 100%) up to 15%. */}
            <StoreBanner
              entry={storeEntry}
              sizes="100vw"
              className={cn(
                "mx-auto h-full w-full rounded-none! shadow-none! [--fade:clamp(0px,100cqw_-_100%,15%)] [mask-image:linear-gradient(to_right,transparent,black_var(--fade),black_calc(100%_-_var(--fade)),transparent)] transition-[max-width] duration-300 motion-reduce:transition-none",
                tall ? "max-w-[832px] @max-[40rem]:max-w-[594px]" : "max-w-full",
              )}
            />
          </div>
          <div
            className={cn(
              "pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-2/3 bg-gradient-to-t from-[var(--marinara-editor-bg,var(--background))] to-transparent transition-opacity duration-300 motion-reduce:transition-none",
              compact && "opacity-0",
            )}
          />
        </>
      )}
      <SurfaceBackButton
        onClick={onBack}
        label={backLabel}
        className={cn("mari-editor-action inline-flex", tall && "order-1")}
      />
      <div
        className={cn(
          "mari-editor-icon-tile",
          iconUrl && (compact && hasBanner ? "h-9! w-9! rounded-xl!" : "h-14! w-14! rounded-2xl!"),
          tall && "order-3",
          hasBanner && "bg-[var(--marinara-editor-bg,var(--background))]!",
        )}
      >
        {iconUrl ? (
          <span className="flex h-[70%] w-[70%]">
            <AgentArtwork imageUrl={iconUrl} alt="" iconSize="1.125rem" />
          </span>
        ) : (
          <Sparkles size="1.125rem" className="@max-3xl:h-[0.875rem]! @max-3xl:w-[0.875rem]!" />
        )}
      </div>
      <div className={cn("min-w-0 flex-1", tall && "order-3", tall && "[text-shadow:0_1px_6px_rgb(0_0_0/0.6)]")}>
        {title}
        {meta && <p className="mari-editor-meta truncate">{meta}</p>}
      </div>
      {actions && (
        <div
          className={cn(
            "mari-editor-actions flex @max-3xl:w-full @max-3xl:justify-end @max-3xl:border-t border-[var(--marinara-editor-divider)] @max-3xl:pt-2",
            tall ? "order-2" : !hasBanner && "@max-3xl:order-2",
            hasBanner && "ml-auto @max-3xl:w-auto! @max-3xl:border-t-0! @max-3xl:pt-0!",
          )}
        >
          {actions}
        </div>
      )}
      {float?.canFloat && (
        <button
          type="button"
          onClick={float.float}
          aria-pressed="false"
          aria-label={float.floatLabel}
          title={float.floatLabel}
          className={cn("mari-editor-action inline-flex", tall && "order-2")}
        >
          <PictureInPicture2 size="1.125rem" />
        </button>
      )}
      {!float?.floating && (
        <SurfaceCloseButton
          className={tall ? "order-2" : undefined}
          dividerClassName={tall ? undefined : "@max-3xl:hidden"}
        />
      )}
      {/* Breaks the banner header into a top row (Back, actions) and a bottom row (logo, name). */}
      {tall && <span className="order-2 basis-full" />}
    </div>
  );
}
