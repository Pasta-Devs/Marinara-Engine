// CharacterSelect — picks characters or personas. One component for every screen, like
// ConnectionSelect: a field (`picker`), a Settings label/value row (`menu`), or no trigger at
// all (`controlled`, the caller's button opens it). The window is the shared PickerWindow
// (popover on desktop, bottom sheet on a phone). Multiple picks apply on each tap.
// ──────────────────────────────────────────────
import { useEffect, useId, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { avatarInitial } from "../../lib/avatar-initial";
import { ChevronDown, ChevronRight, FileUp, Globe, MessageCircleQuestion, Plus } from "lucide-react";
import { useEngineTranslation as useUiTranslation } from "../../localization/use-engine-translation";
import type { Persona } from "@marinara-engine/shared";
import { useCharacters, usePersonas } from "../../hooks/use-characters";
import { cn, getAvatarCropStyle } from "../../lib/utils";
import { parseCharacterDisplayData } from "../../lib/character-display";
import type { CharacterIdentityChoice } from "../../lib/character-identity-groups";
import { PickerWindow } from "../ui/PickerWindow";
import { CharacterPickerList, type CharacterPickerListProps, type PickerDefaultChoice } from "./CharacterPickerList";
import { useUIStore } from "../../stores/ui.store";
import { awaitNewCharacter, takeNewCharacter } from "../../lib/pending-character-pick";
import { requestProfessorMariOpen } from "../../lib/professor-mari-open";
import { FINE_POINTER_QUERY } from "../../hooks/use-match-media";

/** A persona pick: a persona, a character played as the persona, or `null` for None. */
export type PersonaChoice = { persona: string } | { character: string } | null;

type CommonProps = Pick<
  CharacterPickerListProps,
  "exclude" | "nonePicked" | "unavailable" | "badge" | "onCreate" | "withCharacters" | "busy" | "onPickGroup" | "pinned"
> & {
  /** `picker` (default): a field. `menu`: a Settings label/value row. `controlled`: no trigger. */
  variant?: "picker" | "menu" | "controlled";
  /** Left side of the `menu` row. */
  label?: ReactNode;
  /** The window's title. */
  title?: string;
  /** Field text when nothing is picked. */
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  /** Extra classes for the desktop window, such as the chat surface it opens over. */
  windowClassName?: string;
  id?: string;
  "aria-label"?: string;
  /** Single pick: a row above None for a choice the caller defines; picking it closes the window. */
  defaultChoice?: PickerDefaultChoice;
  /** Extra rows above the list, such as onboarding templates. */
  header?: ReactNode;
  /**
   * Character kind, for a new chat's setup: an empty library offers New character, Import a card file, Browse
   * online and Ask Professor Mari, and the character added through them is picked here, also after the setup page
   * is left and opened again. The value names this picker (such as the chat id and the field).
   */
  getCharactersFor?: string;
  /** `controlled`: open state, and the element the popover sits next to. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  anchorRef?: RefObject<HTMLElement | null>;
};

export type CharacterSelectProps = CommonProps &
  (
    | {
        kind: "character";
        multiple?: false;
        value: string | null;
        onChange: (id: string | null) => void;
        allowNone?: boolean;
      }
    | {
        kind: "character";
        multiple: true;
        value: readonly string[];
        onChange: (ids: string[]) => void;
        allowNone?: never;
      }
    | {
        kind: "persona";
        multiple?: false;
        value: PersonaChoice;
        onChange: (value: PersonaChoice) => void;
        allowNone?: boolean;
      }
    | {
        kind: "persona";
        multiple: true;
        value: readonly string[];
        onChange: (ids: string[]) => void;
        allowNone?: never;
      }
  );

/** The one id a multiple pick added or removed. */
export const changedId = (prev: readonly string[], next: readonly string[]) =>
  next.find((id) => !prev.includes(id)) ?? prev.find((id) => !next.includes(id));

const toggleId = (ids: readonly string[], id: string) =>
  ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];

function TriggerAvatars({
  items,
}: {
  items: Array<{ id: string; name: string; src?: string | null; crop?: unknown }>;
}) {
  if (items.length === 0) return null;
  return (
    <span className="flex shrink-0">
      {items.slice(0, 3).map((item, index) =>
        item.src ? (
          // A crop positions the image absolutely and wider than the circle, so the span clips it.
          <span
            key={item.id}
            className={cn(
              "relative h-6 w-6 overflow-hidden rounded-full ring-2 ring-[var(--background)]",
              index > 0 && "-ml-2",
            )}
          >
            <img
              src={item.src}
              alt=""
              className="h-full w-full object-cover"
              style={getAvatarCropStyle(item.crop as Parameters<typeof getAvatarCropStyle>[0])}
            />
          </span>
        ) : (
          <span
            key={item.id}
            className={cn(
              "flex h-6 w-6 items-center justify-center rounded-full bg-foreground/15 text-[0.625rem] max-sm:text-[13px] font-semibold ring-2 ring-[var(--background)]",
              index > 0 && "-ml-2",
            )}
          >
            {avatarInitial(item.name)}
          </span>
        ),
      )}
    </span>
  );
}

export function CharacterSelect(props: CharacterSelectProps) {
  const {
    kind,
    variant = "picker",
    label,
    title,
    placeholder,
    disabled,
    className,
    open: controlledOpen,
    onOpenChange,
    anchorRef,
  } = props;
  const { t } = useUiTranslation();
  const [openState, setOpenState] = useState(false);
  const open = controlledOpen ?? openState;
  const setOpen = (next: boolean) => (onOpenChange ? onOpenChange(next) : setOpenState(next));
  const triggerRef = useRef<HTMLButtonElement>(null);
  const valueId = useId();
  const isPersona = kind === "persona";

  // Picked ids, split by what they are.
  const personaIds: string[] = props.multiple
    ? props.kind === "persona"
      ? [...props.value]
      : []
    : props.kind === "persona" && props.value && "persona" in props.value
      ? [props.value.persona]
      : [];
  const characterIds: string[] = props.multiple
    ? props.kind === "character"
      ? [...props.value]
      : []
    : props.kind === "character"
      ? props.value
        ? [props.value]
        : []
      : props.value && "character" in props.value
        ? [props.value.character]
        : [];

  const { data: rawPersonas } = usePersonas(isPersona && variant !== "controlled");
  const { data: rawCharacters } = useCharacters(variant !== "controlled");
  const items = useMemo(() => {
    const personas = (rawPersonas ?? []) as Persona[];
    const characters = (rawCharacters ?? []) as CharacterIdentityChoice[];
    return [
      ...personaIds
        .map((id) => personas.find((p) => p.id === id))
        .filter((p): p is Persona => Boolean(p))
        .map((p) => ({ id: p.id, name: p.name, src: p.avatarPath, crop: p.avatarCrop })),
      ...characterIds
        .map((id) => characters.find((c) => c.id === id))
        .filter((c): c is CharacterIdentityChoice => Boolean(c))
        .map((c) => {
          const data = parseCharacterDisplayData(c);
          return { id: c.id, name: data.name, src: c.avatarPath, crop: data.avatarCrop };
        }),
    ];
    // personaIds/characterIds are rebuilt each render; their joined text is the real dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawPersonas, rawCharacters, personaIds.join(","), characterIds.join(",")]);
  const names = items.map((item) => item.name).join(", ");

  // A character made, imported or downloaded from this picker's empty state is picked here once it is in the list.
  const getCharactersFor = kind === "character" ? props.getCharactersFor : undefined;
  useEffect(() => {
    if (!getCharactersFor || !rawCharacters) return;
    const added = takeNewCharacter(getCharactersFor, rawCharacters as Array<{ id: string; createdAt?: string | null }>);
    if (!added || props.kind !== "character") return;
    if (props.multiple) {
      if (!props.value.includes(added)) props.onChange([...props.value, added]);
    } else props.onChange(added);
    // Runs when the list changes; the props it reads are the current render's.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [getCharactersFor, rawCharacters]);
  const getCharacter = (run: () => void) => () => {
    if (!getCharactersFor) return;
    awaitNewCharacter(
      getCharactersFor,
      ((rawCharacters ?? []) as Array<{ id: string }>).map((character) => character.id),
    );
    setOpen(false);
    run();
  };
  const emptyActions = getCharactersFor
    ? [
        {
          key: "new",
          icon: <Plus size="0.875rem" />,
          label: t("ui.characterselect.newCharacter"),
          run: () => useUIStore.getState().openModal("create-character"),
        },
        {
          key: "import",
          icon: <FileUp size="0.875rem" />,
          label: t("ui.characterselect.importCardFile"),
          run: () => useUIStore.getState().openModal("import-character"),
        },
        {
          key: "browse",
          icon: <Globe size="0.875rem" />,
          label: t("ui.characterselect.browseOnline"),
          run: () => useUIStore.getState().openBotBrowser(),
        },
        {
          key: "mari",
          icon: <MessageCircleQuestion size="0.875rem" />,
          label: t("ui.characterselect.askMari"),
          run: () => requestProfessorMariOpen(t("ui.characterselect.askMariDraft")),
        },
      ].map((action) => ({ ...action, run: getCharacter(action.run) }))
    : undefined;
  const emptyText =
    placeholder ??
    (props.allowNone || isPersona ? t("ui.game.gamesurfacecomponent.none") : t("ui.characterselect.choose"));
  const baseTitle =
    title ??
    (typeof label === "string" ? label : t(isPersona ? "navigation.topbar.personas" : "ui.characterselect.characters"));

  // A multiple pick shows how many are picked in the title, since there is no footer to say it. It counts the picked
  // ids as the list's pills do (a deleted card still counts), not `items`: the controlled variant loads no list to
  // name them from, so a stale or missing cache read "· 3" with nine picked.
  const pickedCount = [...personaIds, ...characterIds].filter((id) => !props.exclude?.includes(id)).length;
  const windowTitle = props.multiple && pickedCount > 0 ? `${baseTitle} · ${pickedCount}` : baseTitle;

  const close = () => {
    setOpen(false);
    (anchorRef?.current ?? triggerRef.current)?.focus({ preventScroll: true });
  };
  const pickPersona = (id: string | null) => {
    if (props.kind !== "persona") return;
    if (props.multiple) {
      if (id) props.onChange(toggleId(props.value, id));
      return;
    }
    props.onChange(id ? { persona: id } : null);
    close();
  };
  const pickCharacter = (id: string) => {
    if (props.multiple) {
      props.onChange(toggleId(props.value, id));
      return;
    }
    if (props.kind === "persona") props.onChange({ character: id });
    else props.onChange(id);
    close();
  };
  const pickNone =
    props.allowNone && !props.multiple
      ? () => {
          if (props.kind === "persona") props.onChange(null);
          else props.onChange(null);
          close();
        }
      : undefined;

  const list = (
    <CharacterPickerList
      kind={kind}
      multiple={props.multiple}
      personaIds={personaIds}
      characterIds={characterIds}
      onPickPersona={pickPersona}
      onPickCharacter={pickCharacter}
      onPickNone={pickNone}
      onPickGroup={props.onPickGroup}
      withCharacters={props.withCharacters}
      busy={props.busy}
      exclude={props.exclude}
      pinned={props.pinned}
      nonePicked={props.nonePicked}
      defaultChoice={
        props.defaultChoice && !props.multiple
          ? {
              ...props.defaultChoice,
              onPick: () => {
                props.defaultChoice?.onPick();
                close();
              },
            }
          : undefined
      }
      unavailable={props.unavailable}
      badge={props.badge}
      onCreate={
        props.onCreate
          ? () => {
              setOpen(false);
              props.onCreate?.();
            }
          : getCharactersFor
            ? // A new chat's character picker: the new card is picked here once it is made (QC panel 6, p11-11).
              (name?: string) =>
                getCharacter(() =>
                  useUIStore.getState().openModal("create-character", name ? { defaultName: name } : undefined),
                )()
            : undefined
      }
      emptyActions={emptyActions}
      autoFocusSearch={typeof window !== "undefined" && !!window.matchMedia?.(FINE_POINTER_QUERY).matches}
    />
  );
  const trigger = {
    ref: triggerRef,
    type: "button" as const,
    disabled,
    id: props.id,
    "aria-label": props["aria-label"],
    "aria-describedby": props["aria-label"] ? valueId : undefined,
    "aria-haspopup": "dialog" as const,
    "aria-expanded": open,
    onClick: () => (open ? close() : setOpen(true)),
  };

  return (
    <>
      {variant === "menu" ? (
        <button
          {...trigger}
          className={cn(
            "flex min-h-11 w-full min-w-0 items-center gap-2 rounded-lg px-1.5 py-1 text-left text-xs transition-colors hover:bg-[var(--sidebar-accent)]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)] md:min-h-9",
            className,
          )}
        >
          {label && <span className="flex shrink-0 items-center gap-2 text-[var(--foreground)]">{label}</span>}
          <span className="flex min-w-0 flex-1 items-center justify-end gap-2">
            <TriggerAvatars items={items} />
            <span id={valueId} className={cn("truncate", items.length === 0 && "text-foreground/45")}>
              {items.length > 3 ? items.length : names || emptyText}
            </span>
          </span>
          <ChevronRight size="0.75rem" className="shrink-0 text-[var(--muted-foreground)]" />
        </button>
      ) : variant === "picker" ? (
        <button
          {...trigger}
          className={cn(
            "mari-chrome-field flex min-h-9 w-full min-w-0 items-center gap-2 px-2 py-1 text-left text-xs max-md:min-h-11",
            className,
          )}
        >
          <TriggerAvatars items={items} />
          <span
            id={valueId}
            title={names || undefined}
            className={cn("min-w-0 flex-1 truncate", items.length === 0 && "text-foreground/45")}
          >
            {names || emptyText}
          </span>
          {items.length > 3 && (
            <span className="shrink-0 rounded-full bg-foreground/10 px-1.5 text-[0.625rem] max-sm:text-[13px] tabular-nums text-foreground/60">
              +{items.length - 3}
            </span>
          )}
          <ChevronDown
            size="0.75rem"
            className={cn("shrink-0 opacity-60 transition-transform", open && "rotate-180")}
            aria-hidden="true"
          />
        </button>
      ) : null}
      {open && (
        <PickerWindow
          title={windowTitle}
          anchorRef={anchorRef ?? triggerRef}
          onClose={close}
          className={props.windowClassName}
        >
          {props.header}
          {list}
          {props.multiple ? (
            // Several picks have no single click that ends them: a Done row closes the list (QC panel 2, D4; on a
            // phone there is no outside to tap).
            <div className="ov-picker-done">
              <button type="button" className="ov-btn ov-btn--primary" onClick={close}>
                {t("ui.characterselect.done")}
              </button>
            </div>
          ) : null}
        </PickerWindow>
      )}
    </>
  );
}
