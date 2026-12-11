import assert from "node:assert/strict";
import { matchSlashCommand } from "../../../packages/client/src/lib/slash-commands.js";
import type { TFunction } from "i18next";
import {
  buildComposerMenuSections,
  COMPOSER_MENU_ROWS,
  getComposerMenuRows,
  leadingSlashCommandLength,
} from "../../../packages/client/src/components/chat/composer/composer-menu-commands.js";

// Every row names a command its mode can run, so a renamed or mode-moved command can't leave a dead row.
for (const mode of ["roleplay", "conversation"] as const) {
  for (const row of COMPOSER_MENU_ROWS[mode]) {
    assert.ok(matchSlashCommand(`/${row.command}`, { mode }), `${mode}: /${row.command} runs in ${mode} chats`);
  }
}

// The locked rows, in order, when the chat can run everything.
assert.deepEqual(
  getComposerMenuRows("conversation", () => true).map((row) => `${row.section}:${row.command}:${row.action}`),
  [
    "fun:selfie:prefill",
    "fun:video:prefill",
    "fun:games:run",
    "fun:roll:run",
    "chat:status:prefill",
    "chat:remind:prefill",
    "chat:help:run",
  ],
);
assert.deepEqual(
  getComposerMenuRows("roleplay", () => true).map((row) => `${row.section}:${row.command}:${row.action}`),
  ["fun:illustrate:run", "fun:video:prefill", "fun:roll:run", "fun:random:run", "chat:guided:prefill", "chat:help:run"],
);

// A command the chat can't run (a missing capability, a hidden command) drops out; the rest keep their order.
assert.deepEqual(
  getComposerMenuRows("conversation", (command) => command !== "games" && command !== "video").map(
    (row) => row.command,
  ),
  ["selfie", "roll", "status", "remind", "help"],
);

// While a reply is coming, rows that run a command wait (and say so); rows that type one stay usable.
const keyAsText = ((key: string) => key) as unknown as TFunction;
const busySections = buildComposerMenuSections({
  mode: "conversation",
  canRun: () => true,
  busy: true,
  t: keyAsText,
  run: () => {},
  prefill: () => {},
});
const busyRows = busySections.flatMap((section) => section.items);
assert.deepEqual(
  busyRows.filter((item) => item.disabled).map((item) => item.label),
  [
    "chat.input.menu.commands.games.label",
    "chat.input.menu.commands.roll.label",
    "chat.input.menu.commands.help.label",
  ],
);
for (const item of busyRows.filter((entry) => entry.disabled)) assert.equal(item.hint, "chat.input.menu.waitForReply");
assert.ok(
  buildComposerMenuSections({ mode: "roleplay", canRun: () => true, t: keyAsText, run: () => {}, prefill: () => {} })
    .flatMap((section) => section.items)
    .every((item) => !item.disabled),
  "rows only wait while a reply is coming",
);

// A prefill replaces a command already at the start of the draft, with its spaces, and keeps the rest.
assert.equal(leadingSlashCommandLength(""), 0);
assert.equal(leadingSlashCommandLength("call mom"), 0);
assert.equal(leadingSlashCommandLength("/roll"), 5);
assert.equal(leadingSlashCommandLength("/roll 2d6"), 6);
assert.equal(leadingSlashCommandLength("/remind  call mom"), 9);
// A line break is the draft's own text, not the command's spacing.
assert.equal(leadingSlashCommandLength("/selfie\nat the beach"), 7);
// A slash later in the draft is not a command.
assert.equal(leadingSlashCommandLength("and/or"), 0);
// Blank space before a command is part of what's replaced, as send trims it and still runs the command.
assert.equal(leadingSlashCommandLength("  /guided look"), 10);
assert.equal(leadingSlashCommandLength("\n/roll"), 6);
// Ordinary text keeps its own leading spaces.
assert.equal(leadingSlashCommandLength("  call mom"), 0);
assert.equal(leadingSlashCommandLength("  and/or"), 0);

console.log("composer-menu-commands regression passed");
