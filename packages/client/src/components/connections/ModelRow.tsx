// ──────────────────────────────────────────────
// ModelRow — the one model row of the Connections panel, the connection editor, the shared picker, the model
// picker, the Defaults box and the chat switcher. Name, kind, roles, status, cost and retirement all draw here;
// callers only choose the density and the end control (⋯, ›, ✓ and star). ModelTile is a saved Model's tile.
// ──────────────────────────────────────────────
import {
  useId,
  useRef,
  useState,
  type ComponentProps,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from "react";
import { AudioLines, Film, ImageIcon, Info, KeyRound, Power, Scale, UserCog, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { type ConnectionAccountListItem, ConnectionModelCost, ModelCatalogPricing } from "@marinara-engine/shared";
import { useUIStore } from "../../stores/ui.store";
import { cn } from "../../lib/utils";
import type { ConnectionModelRow } from "../../lib/connection-groups";
import { KIND_PROVIDER, jobLabelKey, rowJobs } from "../../lib/connection-jobs";
import { isConnectionFlagTrue } from "../../lib/connection-filters";
import type { ModelKind } from "../../lib/connection-identity";
import type { ConnectionRowData } from "./ConnectionRow";
import { CostBadge, RetiringHint, costBadgeShows } from "./CostBadge";
import { ProviderIcon } from "./ProviderIcon";
import { ErrorDetailsDialog } from "./ErrorDetailsDialog";

export const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)]";

export type MenuAt = { x: number; y: number; keyboard: boolean };
export const menuAt = (event: MouseEvent<HTMLElement>): MenuAt => {
  const rect = event.currentTarget.getBoundingClientRect();
  return { x: rect.right, y: rect.bottom, keyboard: event.detail === 0 };
};

/** A media Connection's service (ComfyUI, fal…), for its brand icon. */
export const mediaService = (
  row: Pick<
    ConnectionRowData,
    "imageService" | "imageGenerationSource" | "videoService" | "videoGenerationSource" | "audioSource"
  >,
) =>
  row.imageService ||
  row.imageGenerationSource ||
  row.videoService ||
  row.videoGenerationSource ||
  row.audioSource ||
  null;

export const MEDIA_KIND: Record<string, "image" | "video" | "audio"> = Object.fromEntries(
  (["image", "video", "audio"] as const).map((kind) => [KIND_PROVIDER[kind], kind]),
);
/**
 * A Model's role labels: the name of each job it does. Fallback slots are left out; the job row names its own. Voice
 * follows the row Text to speech really uses (`useVoiceRowId`), not the audio flag alone.
 */
export function modelRoleLabels(row: ConnectionModelRow, t: TFunction, voiceRowId: string | null): string[] {
  const jobs = rowJobs(row);
  const does = (job: (typeof jobs)[number]) =>
    job.key === "voice" ? row.id === voiceRowId : isConnectionFlagTrue(row[job.flag]);
  return jobs.filter(does).map((job) => t(jobLabelKey(job)));
}

const KIND_PILL: Record<Exclude<ModelKind, "chat">, { icon: LucideIcon; label: string }> = {
  image: { icon: ImageIcon, label: "connections.accounts.kind.image" },
  video: { icon: Film, label: "connections.accounts.kind.video" },
  voice: { icon: AudioLines, label: "connections.add.kind.voice" },
  decision: { icon: Scale, label: "connections.decision.label" },
};

type DataAttributes = { [key: `data-${string}`]: string | boolean | undefined };

/**
 * The one model row: line 1 tile, name, one role badge and "+N"; line 2 the kind pill (not for chat), the model id
 * and the custom-settings glyph; the cost badge sits next to the role badge. `trailing` sits inside the row button (› or ✓); `end` holds sibling controls
 * (⋯, star, fix), so no button nests in another. `onPictureClick` turns the tile into its own button.
 */
export function ModelRow({
  tile,
  title,
  label,
  titleNote,
  tooltip,
  wrapTitle = false,
  subtitle,
  routeId,
  kind,
  roles = [],
  roleSlots = 2,
  badgesBelow = false,
  badgesWithNote = false,
  badgesInLine2 = false,
  plainCost = false,
  status,
  customized = false,
  facts,
  showPaid = false,
  details,
  lead,
  current = false,
  dim = false,
  trailing,
  end,
  onPictureClick,
  pictureLabel,
  rowProps,
  className,
  ...button
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "title"> &
  DataAttributes & {
    tile: ReactNode;
    title: string;
    /** A small grey label above the name, such as the job a job row stands for. */
    label?: string;
    /** Grey text right after the name, on the same line, such as the provider in a job row. */
    titleNote?: string | null;
    /** The name's tooltip; the name by default. */
    tooltip?: string;
    /** Wraps a long name onto a second line instead of cutting it off (job names). */
    wrapTitle?: boolean;
    subtitle?: string | null;
    /** Full proxy route, below the connection details; wraps so variants stay readable on phones. */
    routeId?: string | null;
    /** Chat shows no pill. */
    kind?: ModelKind | null;
    /** Localized role labels; the first shows, the rest fold into "+N". */
    roles?: readonly string[];
    /** How many role names show before the rest fold into "+N". */
    roleSlots?: 1 | 2;
    /** The role and cost badges on a third line under the text instead of at the row end (folder view). */
    badgesBelow?: boolean;
    /** The title note (job rows: the model id) on its own line under the name, with the role and cost badges at
     * its end, so the name gets the row's full width and the badges sit with the model they describe. */
    badgesWithNote?: boolean;
    /** The role and cost badges after the model id on line 2, so a narrow row (the chat's model chooser on a
     * phone or in a docked pane) gives the name its whole width instead of a few letters beside the price; a name
     * that still does not fit takes two lines before it is cut. */
    badgesInLine2?: boolean;
    /** The cost as plain small text after the model id on line 2 instead of a chip, so a narrow row (the
     * Quick Switcher and the chat's model chooser) gives the name the width (mobile QC m3 M7, m2 M2). */
    plainCost?: boolean;
    /** Why it cannot run now (its Connection needs a key or is off…); replaces the role badge. With `detail`
     * (a failed try's whole reason), the pill is its own button that opens the reason in full, with Copy. */
    status?: { label: string; state?: string; detail?: string } | null;
    customized?: boolean;
    /** The model's catalog facts: its cost badge (CostBadge decides whether it shows; a known price replaces
     * "Paid") and, when the provider retires it, a quiet amber hint on line 2. */
    facts?: {
      cost?: ConnectionModelCost | null;
      pricing?: ModelCatalogPricing;
      deprecated?: boolean;
      retiresAt?: string;
    } | null;
    showPaid?: boolean;
    /** More facts after the model id on line 2 (context size…). */
    details?: ReactNode;
    /** Before the tile inside the row button, such as a Defaults role name. */
    lead?: ReactNode;
    current?: boolean;
    dim?: boolean;
    trailing?: ReactNode;
    end?: ReactNode;
    /** Opens the picture menu at the tile. */
    onPictureClick?: (at: MenuAt) => void;
    pictureLabel?: string;
    rowProps?: HTMLAttributes<HTMLDivElement> & DataAttributes;
  }) {
  const { t } = useTranslation();
  const copyId = useId();
  const pill = kind && kind !== "chat" ? KIND_PILL[kind] : null;
  const cost = facts?.cost ?? undefined;
  const pricing = facts?.pricing;
  const retiring = facts?.deprecated || facts?.retiresAt ? facts : null;
  // Two role names fit; only a third or more folds into "+N" (a tooltip alone would hide them on touch).
  const rest = roles.slice(roleSlots);
  const id = subtitle && subtitle.trim().toLowerCase() !== title.trim().toLowerCase() ? subtitle : null;
  // CostBadge's own rule, so the third line never shows empty.
  const costShown = useUIStore((s) => s.showCostBadges) && costBadgeShows(cost, showPaid, pricing);
  const [detailOpen, setDetailOpen] = useState(false);
  const detailRef = useRef<HTMLButtonElement>(null);
  const detail = status?.detail?.trim() || null;
  // A status with a full reason is a button of its own beside the row's button (one button cannot hold another).
  const detailPill = status && detail && (
    <>
      <button
        ref={detailRef}
        type="button"
        data-connection-error
        onClick={() => setDetailOpen(true)}
        aria-label={t("connections.error.show", { label: status.label })}
        title={detail}
        className={cn(
          "flex min-h-11 max-w-[45%] shrink-0 items-center rounded-lg px-1 md:min-h-9 [@media(pointer:coarse)]:min-h-11",
          FOCUS,
        )}
      >
        <span
          className={cn(
            "mari-connection-pill min-w-0 underline decoration-dotted underline-offset-2",
            status.state === "needs_key" && "mari-connection-pill--warn",
          )}
        >
          <Info size="0.5625rem" className="shrink-0" aria-hidden />
          <span className="truncate">{status.label}</span>
        </span>
      </button>
      <ErrorDetailsDialog
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={title}
        message={detail}
        restoreFocusRef={detailRef}
      />
    </>
  );
  // Role or status, as before: a status (Needs key, Off) replaces the role badge.
  const badge = detailPill ? null : status ? (
    <span
      data-connection-role
      className={cn("mari-connection-pill shrink-0", status.state === "needs_key" && "mari-connection-pill--warn")}
    >
      {status.state === "needs_key" ? (
        <KeyRound size="0.5625rem" />
      ) : status.state === "off" ? (
        <Power size="0.5625rem" />
      ) : null}
      {status.label}
    </span>
  ) : roles.length > 0 ? (
    <span data-connection-role className="flex shrink-0 items-center gap-1" title={roles.join(", ")}>
      <span className="mari-connection-pill mari-connection-pill--strong">{roles[0]}</span>
      {roleSlots > 1 && roles[1] && <span className="mari-connection-pill">{roles[1]}</span>}
      {rest.length > 0 && (
        <span className="mari-connection-pill">
          <span aria-hidden>+{rest.length}</span>
          <span className="sr-only">{t("connections.row.moreRoles", { roles: rest.join(", ") })}</span>
        </span>
      )}
    </span>
  ) : null;
  // The cost chip goes with the role badge unless it is plain text on line 2.
  const costChip = costShown && !plainCost;
  const plainCostShown = costShown && plainCost;
  const line2 = !!(
    pill ||
    id ||
    details ||
    retiring ||
    customized ||
    plainCostShown ||
    (badgesInLine2 && (badge || costChip))
  );
  return (
    <div
      {...rowProps}
      className={cn(
        "mari-connection-model group group/row relative flex min-w-0 items-center gap-1 pe-0.5 transition-colors hover:bg-foreground/[0.04]",
        current && "bg-foreground/[0.06]",
        rowProps?.className,
      )}
    >
      {onPictureClick && (
        <button
          type="button"
          onClick={(event) => onPictureClick(menuAt(event))}
          aria-label={pictureLabel}
          title={pictureLabel}
          className={cn("ms-2 flex min-h-11 shrink-0 items-center justify-center rounded-lg", FOCUS)}
        >
          {tile}
        </button>
      )}
      <button
        type="button"
        data-drag-surface=""
        {...button}
        aria-describedby={
          [button["aria-label"] ? copyId : null, button["aria-describedby"]].filter(Boolean).join(" ") || undefined
        }
        className={cn(
          // Text starts 3.625rem in: tile 0.5rem in and 2.375rem wide, then 0.75rem, with or without the picture
          "mari-connection-model-choice flex min-h-[3.75rem] min-w-0 flex-1 items-center gap-3 py-2 ps-2 max-md:gap-2 max-md:ps-1 text-left focus-visible:ring-inset disabled:cursor-not-allowed max-md:min-h-11 max-md:py-1",
          FOCUS,
          className,
        )}
      >
        {lead}
        {!onPictureClick && tile}
        <span id={copyId} data-connection-model-copy className="min-w-0 flex-1">
          {label && (
            <span className="block text-[0.6875rem] font-semibold leading-4 text-[var(--muted-foreground)]">
              {label}
            </span>
          )}
          <span
            data-model-title
            className={cn(
              "block min-w-0 text-[0.8125rem] font-medium leading-5",
              wrapTitle
                ? "break-words"
                : line2 && !badgesInLine2
                  ? "truncate"
                  : "line-clamp-2 [overflow-wrap:anywhere]",
              dim ? "text-[var(--muted-foreground)]" : "text-[var(--foreground)]",
            )}
            title={tooltip ?? title}
          >
            {title}
            {titleNote && !badgesWithNote && (
              <>
                {" "}
                {/* One line: it moves under the name whole when it does not fit beside it, then truncates. */}
                <span className="inline-block max-w-full truncate align-bottom text-[0.6875rem] font-normal text-[var(--muted-foreground)]">
                  {titleNote}
                </span>
              </>
            )}
          </span>
          {badgesWithNote && (titleNote || badge || costShown) && (
            // The note's own line, the badges pinned to its right end so they line up from row to row; the name
            // above keeps the row's full width.
            <span className="-mt-0.5 flex min-w-0 items-center gap-1.5">
              {titleNote && (
                <span className="min-w-0 truncate text-[0.6875rem] text-[var(--muted-foreground)]" title={titleNote}>
                  {titleNote}
                </span>
              )}
              <span data-connection-badges className="ms-auto flex shrink-0 items-center gap-1">
                {badge}
                <CostBadge cost={cost} showPaid={showPaid} pricing={pricing} />
              </span>
            </span>
          )}
          {line2 && (
            // A retiring hint that does not fit next to the id wraps to its own line, so a narrow row keeps the id readable.
            <span className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 text-xs leading-[1.125rem] text-[var(--muted-foreground)]">
              <span className="flex min-w-0 max-w-full grow items-center gap-1.5">
                {pill && (
                  <span data-connection-type className="mari-connection-pill">
                    <pill.icon size="0.6875rem" aria-hidden />
                    {t(pill.label)}
                  </span>
                )}
                {id && (
                  <span className="min-w-0 truncate tabular-nums" title={id}>
                    {id}
                  </span>
                )}
                {/* Custom settings: a quiet person-and-gear mark right after the model id it adjusts; hover names it. */}
                {customized && (
                  <span data-model-customized title={t("connections.row.customSettings")} className="flex shrink-0">
                    <UserCog size="0.6875rem" aria-hidden />
                    <span className="sr-only">{t("connections.row.customSettings")}</span>
                  </span>
                )}
                {details}
                {plainCostShown && (
                  <>
                    {(id || pill) && <span aria-hidden="true">·</span>}
                    <CostBadge cost={cost} showPaid={showPaid} pricing={pricing} plain />
                  </>
                )}
              </span>
              {/* After the id while both fit; a long account name keeps its words and the badges wrap under it. */}
              {badgesInLine2 && (badge || costChip) && (
                <span data-connection-badges className="flex shrink-0 items-center gap-1">
                  {badge}
                  {costChip && <CostBadge cost={cost} showPaid={showPaid} pricing={pricing} />}
                </span>
              )}
              {retiring && (
                <span className="flex shrink-0">
                  <RetiringHint deprecated={retiring.deprecated} retiresAt={retiring.retiresAt} />
                </span>
              )}
            </span>
          )}
          {routeId && (
            <span
              data-model-route
              className="mt-0.5 block text-xs leading-[1.125rem] text-muted-foreground [overflow-wrap:anywhere]"
            >
              {routeId}
            </span>
          )}
          {badgesBelow && (badge || costChip) && (
            <span data-connection-badges className="mt-1 flex flex-wrap items-center gap-1">
              {badge}
              {costChip && <CostBadge cost={cost} showPaid={showPaid} pricing={pricing} />}
            </span>
          )}
        </span>
        {/* Badges: one row at the row end, centred: what the model does (role or status), then its cost. */}
        {!badgesBelow && !badgesWithNote && !badgesInLine2 && (badge || (cost && !plainCost)) && (
          <span data-connection-badges className="flex shrink-0 items-center gap-1">
            {badge}
            {cost && !plainCost && (
              <span className="flex items-center">
                <CostBadge cost={cost} showPaid={showPaid} pricing={pricing} />
              </span>
            )}
          </span>
        )}
        {trailing}
      </button>
      {detailPill}
      {end}
    </div>
  );
}

/** A model's tile: its Connection's service logo (a media Connection's own service), or the saved Model's own
 * picture. `model` names a catalog model when it differs from the saved Model or there is none. */
export function ModelTile({
  row,
  account,
  model,
  dim,
  size = "model",
}: {
  row?: ConnectionModelRow & Parameters<typeof mediaService>[0] & { baseUrl?: string | null };
  account?: Pick<ConnectionAccountListItem, "provider" | "baseUrl" | "name"> | null;
  model?: string | null;
  dim?: boolean;
  size?: ComponentProps<typeof ProviderIcon>["size"];
}) {
  return (
    <ProviderIcon
      provider={row?.provider === "decision" ? row.provider : (account?.provider ?? row?.provider ?? "custom")}
      baseUrl={account?.baseUrl ?? row?.baseUrl}
      service={row && mediaService(row)}
      model={model ?? row?.model}
      name={account?.name ?? row?.name ?? undefined}
      icon={row?.icon}
      imagePath={row?.imagePath}
      size={size}
      dim={dim}
    />
  );
}
