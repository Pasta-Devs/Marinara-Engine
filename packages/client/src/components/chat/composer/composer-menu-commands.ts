// ──────────────────────────────────────────────
// Chat: the slash commands the composer menu offers, per mode (shared by ChatInput and ConversationInput)
//
// Each mode lists its rows; a row shows only when the chat can run its command (the composer's slash availability:
// mode, installed capabilities). A `run` row executes the command as typed with no details; a `prefill` row puts
// `/command ` in front of the draft so you add the details, as you would typing it.
// ──────────────────────────────────────────────
import { createElement } from "react";
import type { TFunction } from "i18next";
import {
  BellRing,
  Camera,
  CircleDot,
  CircleHelp,
  Clapperboard,
  Compass,
  Dices,
  Gamepad2,
  ImagePlus,
  Shuffle,
  Video,
  type LucideIcon,
} from "lucide-react";
import type { MenuItem } from "../../ui/Popover";
import type { ComposerMenuSection } from "./ComposerMenu";

export type ComposerMenuMode = "roleplay" | "conversation";

export interface ComposerMenuCommandRow {
  command: string;
  section: "fun" | "chat";
  /** `run` executes `/command` as it is; `prefill` types `/command ` into the box for its details. */
  action: "run" | "prefill";
  icon: LucideIcon;
  labelKey: string;
  hintKey: string;
}

export const COMPOSER_MENU_ROWS: Record<ComposerMenuMode, readonly ComposerMenuCommandRow[]> = {
  conversation: [
    {
      command: "selfie",
      section: "fun",
      action: "prefill",
      icon: Camera,
      labelKey: "chat.input.menu.commands.selfie.label",
      hintKey: "chat.input.menu.commands.selfie.hint",
    },
    {
      command: "video",
      section: "fun",
      // A clip costs money and goes to one character: the box lets you name who sends it before it runs.
      action: "prefill",
      icon: Video,
      labelKey: "chat.input.menu.commands.videoMessage.label",
      hintKey: "chat.input.menu.commands.videoMessage.hint",
    },
    {
      command: "games",
      section: "fun",
      action: "run",
      icon: Gamepad2,
      labelKey: "chat.input.menu.commands.games.label",
      hintKey: "chat.input.menu.commands.games.hint",
    },
    {
      command: "roll",
      section: "fun",
      action: "run",
      icon: Dices,
      labelKey: "chat.input.menu.commands.roll.label",
      hintKey: "chat.input.menu.commands.roll.hint",
    },
    {
      command: "status",
      section: "chat",
      action: "prefill",
      icon: CircleDot,
      labelKey: "chat.input.menu.commands.status.label",
      hintKey: "chat.input.menu.commands.status.hint",
    },
    {
      command: "remind",
      section: "chat",
      action: "prefill",
      icon: BellRing,
      labelKey: "chat.input.menu.commands.remind.label",
      hintKey: "chat.input.menu.commands.remind.hint",
    },
    {
      command: "help",
      section: "chat",
      action: "run",
      icon: CircleHelp,
      labelKey: "chat.input.menu.commands.help.label",
      hintKey: "chat.input.menu.commands.help.hint",
    },
  ],
  roleplay: [
    {
      command: "illustrate",
      section: "fun",
      action: "run",
      icon: ImagePlus,
      labelKey: "chat.input.menu.commands.illustrate.label",
      hintKey: "chat.input.menu.commands.illustrate.hint",
    },
    {
      command: "video",
      section: "fun",
      action: "prefill",
      icon: Clapperboard,
      labelKey: "chat.input.menu.commands.videoClip.label",
      hintKey: "chat.input.menu.commands.videoClip.hint",
    },
    {
      command: "roll",
      section: "fun",
      action: "run",
      icon: Dices,
      labelKey: "chat.input.menu.commands.roll.label",
      hintKey: "chat.input.menu.commands.roll.hint",
    },
    {
      command: "random",
      section: "fun",
      action: "run",
      icon: Shuffle,
      labelKey: "chat.input.menu.commands.random.label",
      hintKey: "chat.input.menu.commands.random.hint",
    },
    {
      command: "guided",
      section: "chat",
      action: "prefill",
      icon: Compass,
      labelKey: "chat.input.menu.commands.guided.label",
      hintKey: "chat.input.menu.commands.guided.hint",
    },
    {
      command: "help",
      section: "chat",
      action: "run",
      icon: CircleHelp,
      labelKey: "chat.input.menu.commands.help.label",
      hintKey: "chat.input.menu.commands.help.hint",
    },
  ],
};

/** A mode's rows whose command the chat can run (`canRun`: the composer's slash availability). */
export function getComposerMenuRows(
  mode: ComposerMenuMode,
  canRun: (command: string) => boolean,
): ComposerMenuCommandRow[] {
  return COMPOSER_MENU_ROWS[mode].filter((row) => canRun(row.command));
}

/**
 * The menu's sections after Attach: Fun, then Reference (Conversation's "Link with @") if given, then Chat. A section
 * with no rows is left out by ComposerMenu.
 */
export function buildComposerMenuSections(input: {
  mode: ComposerMenuMode;
  canRun: (command: string) => boolean;
  /** A reply is still coming: rows that run a command wait for it, as a typed command does; rows that type one don't. */
  busy?: boolean;
  t: TFunction;
  run: (commandLine: string) => void;
  prefill: (command: string) => void;
  reference?: MenuItem[];
}): ComposerMenuSection[] {
  const { t } = input;
  const rows = getComposerMenuRows(input.mode, input.canRun);
  const toItem = (row: ComposerMenuCommandRow): MenuItem => {
    const waiting = input.busy === true && row.action === "run";
    return {
      label: t(row.labelKey),
      // A waiting row says why, rather than sitting there disabled.
      hint: t(waiting ? "chat.input.menu.waitForReply" : row.hintKey),
      icon: createElement(row.icon, { size: "1rem", "aria-hidden": true }),
      disabled: waiting,
      onSelect: () => (row.action === "run" ? input.run(`/${row.command}`) : input.prefill(row.command)),
    };
  };
  return [
    { id: "fun", title: t("chat.input.menu.sections.fun"), items: rows.filter((r) => r.section === "fun").map(toItem) },
    ...(input.reference?.length
      ? [{ id: "reference", title: t("chat.input.menu.sections.reference"), items: input.reference }]
      : []),
    {
      id: "chat",
      title: t("chat.input.menu.sections.chat"),
      items: rows.filter((r) => r.section === "chat").map(toItem),
    },
  ];
}

/**
 * How much of a draft a prefill replaces: a `/command` already at its start (after any blank space, which send trims
 * too), with the spaces after it, so picking another command swaps it rather than stacking two. `isCommand` says
 * whether that leading `/word` is a command or the start of one, as the `/` list decides; anything else (a path such as
 * `/home/x`, which send posts as text) stays. Whatever follows stays as the new command's details.
 */
export function leadingSlashCommandLength(draft: string, isCommand: (token: string) => boolean): number {
  const match = /^\s*(\/\S*)[^\S\n]*/u.exec(draft);
  return match?.[1] && isCommand(match[1]) ? match[0].length : 0;
}
