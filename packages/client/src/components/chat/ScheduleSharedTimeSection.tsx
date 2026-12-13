// Shared time: the characters this schedule is linked with (#10508). Schedule AI
// plans the week around them; their schedules don't change. Every pair shows once,
// seen from this character, whichever card stores it; Save schedule writes each
// edit to the card that stores the link (planScheduleLinkWrites).
import { useRef, useState } from "react";
import { ChevronRight, Link2, X } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import {
  CONVERSATION_SCHEDULE_DAYS,
  MAX_SCHEDULE_LINK_NOTE_LENGTH,
  PROFESSOR_MARI_ID,
  type ConversationScheduleLink,
  type ConversationScheduleLinkKind,
  type WeekSchedule,
} from "@marinara-engine/shared";
import { CharacterSelect } from "../characters/CharacterSelect";
import { Select } from "../ui/Select";
import { cn, getAvatarCropStyle } from "../../lib/utils";
import { Spinner } from "../ui/Spinner";
import {
  getOutOfDateLinkPartners,
  resolveRosterScheduleLinks,
  type ScheduleLinkRosterEntry,
} from "../../lib/character-schedule-links";

type Props = {
  characterId: string;
  characterName: string;
  links: ConversationScheduleLink[];
  onChange: (links: ConversationScheduleLink[]) => void;
  roster: ReadonlyMap<string, ScheduleLinkRosterEntry>;
  /** The edited schedule: its link stamps and group plans. */
  schedule?: Pick<WeekSchedule, "linkStamps" | "sharedPlans">;
  disabled?: boolean;
  /** The chat's characters, listed first in the link picker. */
  chatCharacterIds?: readonly string[];
  /** Redrafts a partner whose schedule was planned around an older one of this character. */
  onRedraftPartner?: (partnerId: string) => void;
  /** The partner a redraft is running for. */
  redraftingId?: string | null;
  /** Redrafts this character's own week (as a draft for review) when it was planned around an older partner schedule. */
  onRedraftSelf?: () => void;
  redraftSelfDisabled?: boolean;
  /** Partners just redrafted from here; each shows "Redrafted". */
  redraftedIds?: readonly string[];
  /** Opens a partner's schedule editor; without it a partner's name is plain text and Open is hidden. */
  onOpenCharacter?: (id: string) => void;
  canOpenCharacter?: (id: string) => boolean;
};

const KIND_LABEL_KEYS: Record<ConversationScheduleLinkKind, string> = {
  together: "schedule.links.kind.together",
  follows: "schedule.links.kind.follows",
  leads: "schedule.links.kind.leads",
};

const KIND_DESCRIPTION_KEYS: Record<ConversationScheduleLinkKind, string> = {
  together: "schedule.links.kindDescription.together",
  follows: "schedule.links.kindDescription.follows",
  leads: "schedule.links.kindDescription.leads",
};

const KIND_HINT_KEYS: Record<ConversationScheduleLinkKind, string> = {
  together: "schedule.links.hint.together",
  follows: "schedule.links.hint.follows",
  leads: "schedule.links.hint.leads",
};

const CHIP_CLASS =
  "rounded-full bg-[var(--background)] px-2 py-1 text-[0.625rem] max-sm:text-[13px] font-normal text-[var(--muted-foreground)] ring-1 ring-[var(--border)]";

/** Mon-Fri for three or more days in a row, otherwise a comma list; day names follow the UI language. */
function formatPlanDays(days: readonly string[], language: string): string {
  const indexes = CONVERSATION_SCHEDULE_DAYS.map((day, index) => (days.includes(day) ? index : -1)).filter(
    (index) => index >= 0,
  );
  // 2024-01-01 is a Monday.
  const short = (index: number) => new Date(2024, 0, 1 + index).toLocaleDateString(language, { weekday: "short" });
  const parts: string[] = [];
  for (let start = 0; start < indexes.length;) {
    let end = start;
    while (end + 1 < indexes.length && indexes[end + 1] === indexes[end]! + 1) end += 1;
    if (end - start >= 2) parts.push(`${short(indexes[start]!)}\u2013${short(indexes[end]!)}`);
    else for (let i = start; i <= end; i += 1) parts.push(short(indexes[i]!));
    start = end + 1;
  }
  return parts.join(", ");
}

function RosterAvatar({ entry }: { entry: ScheduleLinkRosterEntry | undefined }) {
  if (entry?.avatarPath) {
    return (
      <span className="relative block h-8 w-8 shrink-0 overflow-hidden rounded-full">
        <img
          src={entry.avatarPath}
          alt=""
          className="h-full w-full object-cover"
          style={getAvatarCropStyle(entry.avatarCrop)}
        />
      </span>
    );
  }
  return (
    <span className="mari-avatar-placeholder mari-avatar-placeholder--character flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold">
      {(entry?.name ?? "?").slice(0, 1).toUpperCase()}
    </span>
  );
}

export function ScheduleSharedTimeSection({
  characterId,
  characterName,
  links,
  onChange,
  roster,
  chatCharacterIds,
  schedule,
  disabled,
  onRedraftPartner,
  redraftingId,
  onRedraftSelf,
  redraftSelfDisabled,
  redraftedIds,
  onOpenCharacter,
  canOpenCharacter,
}: Props) {
  const { t: localizeUi, i18n } = useUiTranslation();
  const [open, setOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const addButtonRef = useRef<HTMLButtonElement | null>(null);
  const resolved = resolveRosterScheduleLinks(roster, characterId, links);
  const nameOf = (id: string) => roster.get(id)?.name ?? id;
  const outOfDate = new Map(
    getOutOfDateLinkPartners(roster, characterId, schedule, links).map((partner) => [partner.id, partner.name]),
  );
  // Partners whose own schedule was planned around an older one of this character: this side can redraft them.
  const staleFollowers = new Set(
    links
      .filter((link) =>
        getOutOfDateLinkPartners(roster, link.characterId).some((partner) => partner.id === characterId),
      )
      .map((link) => link.characterId),
  );
  const sharedPlans = schedule?.sharedPlans ?? [];
  const circularIds = new Set(resolved.filter((link) => link.circular).map((link) => link.characterId));
  const kindOptions = (["together", "follows", "leads"] as const).map((kind) => ({
    value: kind,
    label: localizeUi(KIND_LABEL_KEYS[kind]),
    description: localizeUi(KIND_DESCRIPTION_KEYS[kind]),
  }));
  const kindHint = (kind: ConversationScheduleLinkKind, otherName: string) =>
    localizeUi(KIND_HINT_KEYS[kind], { name: characterName, other: otherName });
  const updateLink = (id: string, patch: Partial<ConversationScheduleLink>) =>
    onChange(links.map((link) => (link.characterId === id ? { ...link, ...patch } : link)));

  return (
    <details
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="rounded-lg bg-[var(--secondary)] p-3 ring-1 ring-[var(--border)]"
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold marker:hidden">
        <span className="inline-flex items-center gap-2">
          <ChevronRight
            size="0.875rem"
            className={cn("shrink-0 text-[var(--muted-foreground)] transition-transform", open && "rotate-90")}
          />
          {localizeUi("schedule.links.title")}
        </span>
        {!open && resolved.length > 0 && (
          <span className="flex flex-wrap justify-end gap-1.5">
            {resolved.map((link) => (
              <span key={link.characterId} className={CHIP_CLASS}>
                {nameOf(link.characterId)}
              </span>
            ))}
          </span>
        )}
      </summary>
      <fieldset disabled={disabled} className="mt-3 min-w-0 space-y-2 text-xs max-sm:text-[13px]">
        <p className="text-[var(--muted-foreground)]">
          {resolved.length > 0 ? localizeUi("schedule.links.help") : localizeUi("schedule.links.empty")}
        </p>
        {links.length > 0 && (
          <ul className="space-y-2">
            {links.map((link) => {
              const otherName = nameOf(link.characterId);
              return (
                <li
                  key={link.characterId}
                  className="space-y-2 rounded-md bg-[var(--background)] p-2.5 ring-1 ring-[var(--border)]"
                >
                  {/* On a phone the link type drops to its own row, so the name keeps the width. */}
                  <div className="flex flex-wrap items-center gap-2">
                    {onOpenCharacter && (canOpenCharacter?.(link.characterId) ?? true) ? (
                      <button
                        type="button"
                        onClick={() => onOpenCharacter(link.characterId)}
                        aria-label={localizeUi("schedule.links.openSchedule", { name: otherName })}
                        className="flex min-w-0 flex-1 items-center gap-2 rounded-md text-left transition-colors hover:text-[var(--primary)] max-sm:min-h-11"
                      >
                        <RosterAvatar entry={roster.get(link.characterId)} />
                        <span className="min-w-0 flex-1 truncate font-medium">{otherName}</span>
                      </button>
                    ) : (
                      <>
                        <RosterAvatar entry={roster.get(link.characterId)} />
                        <span className="min-w-0 flex-1 truncate font-medium">{otherName}</span>
                      </>
                    )}
                    <Select
                      label={localizeUi("schedule.links.kindLabel")}
                      value={link.kind}
                      options={kindOptions}
                      onChange={(kind) => updateLink(link.characterId, { kind: kind as ConversationScheduleLinkKind })}
                      className="w-32 rounded-md bg-[var(--secondary)] px-2.5 py-1.5 max-sm:order-last max-sm:w-full outline-none ring-1 ring-[var(--border)] focus:ring-[var(--primary)]"
                    />
                    <button
                      type="button"
                      onClick={() => onChange(links.filter((other) => other.characterId !== link.characterId))}
                      aria-label={localizeUi("schedule.links.remove", { name: otherName })}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] max-sm:h-11 max-sm:w-11"
                    >
                      <X size="0.875rem" />
                    </button>
                  </div>
                  <p className="text-[var(--muted-foreground)]">
                    {circularIds.has(link.characterId)
                      ? localizeUi("schedule.links.circular")
                      : kindHint(link.kind, otherName)}
                  </p>
                  {outOfDate.has(link.characterId) && (
                    <p className="flex flex-wrap items-center gap-2 text-[var(--muted-foreground)]">
                      <span className="min-w-0 flex-1">
                        {localizeUi("schedule.links.outOfDateTitle", { names: otherName })}
                      </span>
                      {onRedraftSelf && (
                        <button
                          type="button"
                          onClick={onRedraftSelf}
                          disabled={redraftSelfDisabled}
                          className="rounded-md bg-[var(--secondary)] px-3 py-1.5 font-semibold text-[var(--foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] max-sm:min-h-11"
                        >
                          {localizeUi("schedule.links.redraftSelf")}
                        </button>
                      )}
                    </p>
                  )}
                  {staleFollowers.has(link.characterId) && (
                    <p className="flex flex-wrap items-center gap-2 text-[var(--muted-foreground)]">
                      <span className="min-w-0 flex-1">
                        {localizeUi("schedule.links.redraftLine", { partner: otherName, name: characterName })}
                      </span>
                      {redraftingId === link.characterId ? (
                        <Spinner size="sm" />
                      ) : (
                        onRedraftPartner && (
                          <button
                            type="button"
                            onClick={() => onRedraftPartner(link.characterId)}
                            className="rounded-md bg-[var(--secondary)] px-3 py-1.5 font-semibold text-[var(--foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] max-sm:min-h-11"
                          >
                            {localizeUi("schedule.links.redraft")}
                          </button>
                        )
                      )}
                    </p>
                  )}
                  {redraftedIds?.includes(link.characterId) && redraftingId !== link.characterId && (
                    <p className="flex flex-wrap items-center gap-2 text-[var(--muted-foreground)]">
                      <span className="min-w-0 flex-1">{localizeUi("schedule.links.redrafted")}</span>
                      {onOpenCharacter && (canOpenCharacter?.(link.characterId) ?? true) && (
                        <button
                          type="button"
                          onClick={() => onOpenCharacter(link.characterId)}
                          className="rounded-md bg-[var(--secondary)] px-3 py-1.5 font-semibold text-[var(--foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] max-sm:min-h-11"
                        >
                          {localizeUi("schedule.links.open")}
                        </button>
                      )}
                    </p>
                  )}
                  <label className="block">
                    <span className="mb-1 block font-medium">{localizeUi("schedule.links.note")}</span>
                    <input
                      value={link.note ?? ""}
                      maxLength={MAX_SCHEDULE_LINK_NOTE_LENGTH}
                      onChange={(event) => updateLink(link.characterId, { note: event.target.value })}
                      placeholder={localizeUi("schedule.links.notePlaceholder")}
                      className="w-full rounded-md bg-[var(--secondary)] px-3 py-2 outline-none ring-1 ring-[var(--border)] focus:ring-[var(--primary)]/50"
                    />
                  </label>
                </li>
              );
            })}
          </ul>
        )}
        {sharedPlans.length > 0 && (
          <div className="space-y-1">
            <span className="block font-medium">{localizeUi("schedule.links.groupPlans")}</span>
            <ul className="space-y-1 text-[var(--muted-foreground)]">
              {sharedPlans.map((plan, index) => (
                <li key={`${plan.days.join()}-${plan.time}-${index}`}>
                  {localizeUi("schedule.links.groupPlanLine", {
                    days: formatPlanDays(plan.days, i18n.language),
                    time: plan.time,
                    activity: plan.activity,
                    names: plan.memberIds
                      .filter((id) => id !== characterId)
                      .map(nameOf)
                      .join(", "),
                  })}
                </li>
              ))}
            </ul>
          </div>
        )}
        <button
          ref={addButtonRef}
          type="button"
          onClick={() => setPickerOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-md bg-[var(--background)] px-3 py-2 font-semibold ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Link2 size="0.75rem" />
          {localizeUi("schedule.links.add")}
        </button>
        <CharacterSelect
          variant="controlled"
          kind="character"
          multiple
          title={localizeUi("schedule.links.add")}
          value={links.map((link) => link.characterId)}
          onChange={(ids) =>
            onChange(
              ids.map((id) => links.find((link) => link.characterId === id) ?? { characterId: id, kind: "together" }),
            )
          }
          exclude={[characterId, PROFESSOR_MARI_ID]}
          pinned={
            chatCharacterIds?.length
              ? { label: localizeUi("schedule.links.inThisChat"), ids: chatCharacterIds }
              : undefined
          }
          open={pickerOpen}
          onOpenChange={setPickerOpen}
          anchorRef={addButtonRef}
        />
      </fieldset>
    </details>
  );
}
