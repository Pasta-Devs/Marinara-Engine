// Shared time: the characters this schedule is linked with (#10508). Schedule AI
// plans the week around them; their schedules don't change. Links stored on this
// card are edited here and saved by Save schedule; a link stored on the other
// character's card shows read-only, since only that character's save writes it.
import { useRef, useState } from "react";
import { ChevronRight, Link2, X } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import {
  MAX_SCHEDULE_LINK_NOTE_LENGTH,
  PROFESSOR_MARI_ID,
  type ConversationScheduleLink,
  type ConversationScheduleLinkKind,
} from "@marinara-engine/shared";
import { CharacterSelect } from "../characters/CharacterSelect";
import { Select } from "../ui/Select";
import { cn, getAvatarCropStyle } from "../../lib/utils";
import { resolveRosterScheduleLinks, type ScheduleLinkRosterEntry } from "../../lib/character-schedule-links";

type Props = {
  characterId: string;
  characterName: string;
  links: ConversationScheduleLink[];
  onChange: (links: ConversationScheduleLink[]) => void;
  roster: ReadonlyMap<string, ScheduleLinkRosterEntry>;
  disabled?: boolean;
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

export function ScheduleSharedTimeSection({ characterId, characterName, links, onChange, roster, disabled }: Props) {
  const { t: localizeUi } = useUiTranslation();
  const [open, setOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const addButtonRef = useRef<HTMLButtonElement | null>(null);
  const resolved = resolveRosterScheduleLinks(roster, characterId, links);
  const nameOf = (id: string) => roster.get(id)?.name ?? id;
  const incoming = resolved.filter((link) => !link.setOn.includes(characterId));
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
                    <RosterAvatar entry={roster.get(link.characterId)} />
                    <span className="min-w-0 flex-1 truncate font-medium">{otherName}</span>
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
        {incoming.length > 0 && (
          <ul className="space-y-2">
            {incoming.map((link) => {
              const otherName = nameOf(link.characterId);
              return (
                <li
                  key={link.characterId}
                  className="flex items-start gap-2 rounded-md bg-[var(--background)] p-2.5 ring-1 ring-[var(--border)]"
                >
                  <RosterAvatar entry={roster.get(link.characterId)} />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate font-medium">{otherName}</span>
                      <span className={CHIP_CLASS}>{localizeUi(KIND_LABEL_KEYS[link.relation])}</span>
                    </div>
                    <p className="text-[var(--muted-foreground)]">
                      {link.circular ? localizeUi("schedule.links.circular") : kindHint(link.relation, otherName)}
                    </p>
                    {link.notes.length > 0 && <p className="text-[var(--muted-foreground)]">{link.notes.join("; ")}</p>}
                    <p className="text-[var(--muted-foreground)] italic">
                      {localizeUi("schedule.links.setOn", { name: otherName })}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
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
          open={pickerOpen}
          onOpenChange={setPickerOpen}
          anchorRef={addButtonRef}
        />
      </fieldset>
    </details>
  );
}
