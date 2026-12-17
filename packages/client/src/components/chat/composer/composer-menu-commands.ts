// Chat: the slash commands the composer menu offers, per mode (shared by ChatInput and ConversationInput)
//
// Each mode lists its rows; a row shows only when the chat can run its command (the composer's slash availability:
// mode, installed capabilities). A `run` row executes the command as typed with no details; a `form` row opens the
// command's form (composer-command-forms.ts), which builds the line with its details and runs it the same way.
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
  Drama,
  Eye,
  EyeOff,
  Film,
  Gamepad2,
  ImagePlus,
  MessageSquareQuote,
  MessagesSquare,
  Navigation,
  PanelsTopLeft,
  Pencil,
  PenLine,
  ScanSearch,
  Send,
  Shuffle,
  Smartphone,
  Video,
  type LucideIcon,
} from "lucide-react";
import type { ComposerMenuMode } from "../../../lib/composer-menu-pins";
import type { ComposerMenuItem, ComposerMenuSection } from "./ComposerMenu";

export type { ComposerMenuMode };

export interface ComposerMenuCommandRow {
  /** What the saved pins name: the command, so a renamed row resets its pin. Unique within a mode. */
  id: string;
  command: string;
  section: "fun" | "chat";
  /** `run` executes `/command` as it is; `form` opens the command's form for its details. */
  action: "run" | "form";
  icon: LucideIcon;
  labelKey: string;
  hintKey: string;
  /** A row with children opens them in place instead of running; its own `action` is then unused. */
  children?: readonly ComposerMenuCommandRow[];
}

/** Messages › (both modes): hide, unhide or jump to messages by their number. */
/** `/scene` branches a new roleplay scene from either kind of chat. */
const SCENE_ROW: ComposerMenuCommandRow = {
  id: "scene",
  command: "scene",
  section: "chat",
  action: "form",
  icon: Film,
  labelKey: "chat.input.menu.commands.scene.label",
  hintKey: "chat.input.menu.commands.scene.hint",
};

const MESSAGES_ROW: ComposerMenuCommandRow = {
  id: "messages",
  command: "hide",
  section: "chat",
  action: "form",
  icon: MessagesSquare,
  labelKey: "chat.input.menu.commands.messages.label",
  hintKey: "chat.input.menu.commands.messages.hint",
  children: [
    {
      id: "hide",
      command: "hide",
      section: "chat",
      action: "form",
      icon: EyeOff,
      labelKey: "chat.input.menu.commands.hide.label",
      hintKey: "chat.input.menu.commands.hide.hint",
    },
    {
      id: "unhide",
      command: "unhide",
      section: "chat",
      action: "form",
      icon: Eye,
      labelKey: "chat.input.menu.commands.unhide.label",
      hintKey: "chat.input.menu.commands.unhide.hint",
    },
    {
      id: "goto",
      command: "goto",
      section: "chat",
      action: "form",
      icon: Navigation,
      labelKey: "chat.input.menu.commands.goto.label",
      hintKey: "chat.input.menu.commands.goto.hint",
    },
  ],
};

/** Peek prompt (both modes): opens the prompt preview, as `{{prompt}}` does. */
const PROMPT_ROW: ComposerMenuCommandRow = {
  id: "prompt",
  command: "prompt",
  section: "chat",
  action: "run",
  icon: ScanSearch,
  labelKey: "chat.input.menu.commands.prompt.label",
  hintKey: "chat.input.menu.commands.prompt.hint",
};

export const COMPOSER_MENU_ROWS: Record<ComposerMenuMode, readonly ComposerMenuCommandRow[]> = {
  conversation: [
    {
      id: "selfie",
      command: "selfie",
      section: "fun",
      action: "form",
      icon: Camera,
      labelKey: "chat.input.menu.commands.selfie.label",
      hintKey: "chat.input.menu.commands.selfie.hint",
    },
    {
      id: "video",
      command: "video",
      section: "fun",
      // A clip costs money and goes to one character: the form names who sends it before it runs.
      action: "form",
      icon: Video,
      labelKey: "chat.input.menu.commands.videoMessage.label",
      hintKey: "chat.input.menu.commands.videoMessage.hint",
    },
    {
      id: "games",
      command: "games",
      section: "fun",
      action: "run",
      icon: Gamepad2,
      labelKey: "chat.input.menu.commands.games.label",
      hintKey: "chat.input.menu.commands.games.hint",
    },
    {
      id: "roll",
      command: "roll",
      section: "fun",
      action: "form",
      icon: Dices,
      labelKey: "chat.input.menu.commands.roll.label",
      hintKey: "chat.input.menu.commands.roll.hint",
    },
    {
      id: "status",
      command: "status",
      section: "chat",
      action: "form",
      icon: CircleDot,
      labelKey: "chat.input.menu.commands.status.label",
      hintKey: "chat.input.menu.commands.status.hint",
    },
    {
      id: "remind",
      command: "remind",
      section: "chat",
      action: "form",
      icon: BellRing,
      labelKey: "chat.input.menu.commands.remind.label",
      hintKey: "chat.input.menu.commands.remind.hint",
    },
    SCENE_ROW,
    MESSAGES_ROW,
    PROMPT_ROW,
    {
      id: "help",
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
      id: "illustrate",
      command: "illustrate",
      section: "fun",
      action: "form",
      icon: ImagePlus,
      labelKey: "chat.input.menu.commands.illustrate.label",
      hintKey: "chat.input.menu.commands.illustrate.hint",
    },
    {
      id: "video",
      command: "video",
      section: "fun",
      action: "form",
      icon: Clapperboard,
      labelKey: "chat.input.menu.commands.videoClip.label",
      hintKey: "chat.input.menu.commands.videoClip.hint",
    },
    {
      id: "roll",
      command: "roll",
      section: "fun",
      action: "form",
      icon: Dices,
      labelKey: "chat.input.menu.commands.roll.label",
      hintKey: "chat.input.menu.commands.roll.hint",
    },
    {
      id: "random",
      command: "random",
      section: "fun",
      action: "run",
      icon: Shuffle,
      labelKey: "chat.input.menu.commands.random.label",
      hintKey: "chat.input.menu.commands.random.hint",
    },
    {
      id: "html",
      command: "html",
      section: "fun",
      action: "form",
      icon: PanelsTopLeft,
      labelKey: "chat.input.menu.commands.html.label",
      hintKey: "chat.input.menu.commands.html.hint",
    },
    {
      id: "guided",
      command: "guided",
      section: "chat",
      action: "form",
      icon: Compass,
      labelKey: "chat.input.menu.commands.guided.label",
      hintKey: "chat.input.menu.commands.guided.hint",
    },
    {
      id: "impersonate",
      command: "impersonate",
      section: "chat",
      action: "form",
      icon: Drama,
      labelKey: "chat.input.menu.commands.impersonate.label",
      hintKey: "chat.input.menu.commands.impersonate.hint",
      children: [
        {
          id: "impersonate_draft",
          command: "impersonate_draft",
          section: "chat",
          action: "form",
          icon: PenLine,
          labelKey: "chat.input.menu.commands.impersonateDraft.label",
          hintKey: "chat.input.menu.commands.impersonateDraft.hint",
        },
        {
          id: "impersonate_post",
          command: "impersonate_post",
          section: "chat",
          action: "form",
          icon: Send,
          labelKey: "chat.input.menu.commands.impersonatePost.label",
          hintKey: "chat.input.menu.commands.impersonatePost.hint",
        },
        {
          id: "impersonate_prompt",
          command: "impersonate_prompt",
          section: "chat",
          action: "form",
          icon: Pencil,
          labelKey: "chat.input.menu.commands.impersonatePrompt.label",
          hintKey: "chat.input.menu.commands.impersonatePrompt.hint",
        },
      ],
    },
    {
      id: "as",
      command: "as",
      section: "chat",
      action: "form",
      icon: MessageSquareQuote,
      labelKey: "chat.input.menu.commands.as.label",
      hintKey: "chat.input.menu.commands.as.hint",
    },
    {
      id: "dm",
      command: "dm",
      section: "chat",
      action: "form",
      icon: Smartphone,
      labelKey: "chat.input.menu.commands.dm.label",
      hintKey: "chat.input.menu.commands.dm.hint",
    },
    SCENE_ROW,
    MESSAGES_ROW,
    PROMPT_ROW,
    {
      id: "help",
      command: "help",
      section: "chat",
      action: "run",
      icon: CircleHelp,
      labelKey: "chat.input.menu.commands.help.label",
      hintKey: "chat.input.menu.commands.help.hint",
    },
  ],
};

/**
 * A mode's rows whose command the chat can run (`canRun`: the composer's slash availability). A submenu keeps the
 * children the chat can run and drops out when it has none; its own `command` is not run.
 */
export function getComposerMenuRows(
  mode: ComposerMenuMode,
  canRun: (command: string) => boolean,
): ComposerMenuCommandRow[] {
  return COMPOSER_MENU_ROWS[mode].flatMap((row) => {
    if (!row.children) return canRun(row.command) ? [row] : [];
    const children = row.children.filter((child) => canRun(child.command));
    return children.length > 0 ? [{ ...row, children }] : [];
  });
}

/**
 * The menu's sections after Attach: Fun, then Reference (Conversation's "Link with @") if given, then Chat. A section
 * with no rows is left out by ComposerMenu.
 */
export function buildComposerMenuSections(input: {
  mode: ComposerMenuMode;
  canRun: (command: string) => boolean;
  /** A reply is still coming: rows that run a command wait for it, as a typed command does; a form says so itself. */
  busy?: boolean;
  t: TFunction;
  run: (commandLine: string) => void;
  openForm: (command: string) => void;
  reference?: ComposerMenuItem[];
}): ComposerMenuSection[] {
  const { t } = input;
  const rows = getComposerMenuRows(input.mode, input.canRun);
  const toItem = (row: ComposerMenuCommandRow): ComposerMenuItem => {
    const waiting = input.busy === true && row.action === "run" && !row.children;
    return {
      id: row.id,
      label: t(row.labelKey),
      // A waiting row says why, rather than sitting there disabled.
      hint: t(waiting ? "chat.input.menu.waitForReply" : row.hintKey),
      icon: createElement(row.icon, { size: "1rem", "aria-hidden": true }),
      disabled: waiting,
      opensDialog: row.action === "form" && !row.children,
      children: row.children?.map(toItem),
      // A submenu only opens its children (the menu does that); its own command is never run.
      onSelect: () => {
        if (row.children) return;
        if (row.action === "run") input.run(`/${row.command}`);
        else input.openForm(row.command);
      },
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
