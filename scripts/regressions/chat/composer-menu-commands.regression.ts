import assert from "node:assert/strict";
import { matchSlashCommand } from "../../../packages/client/src/lib/slash-commands.js";
import type { TFunction } from "i18next";
import {
  buildComposerMenuSections,
  COMPOSER_MENU_ROWS,
  getComposerMenuRows,
} from "../../../packages/client/src/components/chat/composer/composer-menu-commands.js";

// Every row names a command its mode can run, so a renamed or mode-moved command can't leave a dead row.
for (const mode of ["roleplay", "conversation"] as const) {
  for (const row of COMPOSER_MENU_ROWS[mode]) {
    assert.ok(matchSlashCommand(`/${row.command}`, { mode }), `${mode}: /${row.command} runs in ${mode} chats`);
  }
}

// The locked rows, in order, when the chat can run everything. Rows that need details open a form that builds the
// command (#10544), Roll dice included, so its dice can be picked; the rest run their command at once.
assert.deepEqual(
  getComposerMenuRows("conversation", () => true).map((row) => `${row.section}:${row.command}:${row.action}`),
  [
    "fun:selfie:form",
    "fun:video:form",
    "fun:games:run",
    "fun:roll:form",
    "chat:status:form",
    "chat:remind:form",
    "chat:help:run",
  ],
);
assert.deepEqual(
  getComposerMenuRows("roleplay", () => true).map((row) => `${row.section}:${row.command}:${row.action}`),
  ["fun:illustrate:form", "fun:video:form", "fun:roll:form", "fun:random:run", "chat:guided:form", "chat:help:run"],
);

// A command the chat can't run (a missing capability, a hidden command) drops out; the rest keep their order.
assert.deepEqual(
  getComposerMenuRows("conversation", (command) => command !== "games" && command !== "video").map(
    (row) => row.command,
  ),
  ["selfie", "roll", "status", "remind", "help"],
);

// While a reply is coming, rows that run a command wait (and say so); rows that open a form stay usable, and the
// form waits for the reply before it runs.
const keyAsText = ((key: string) => key) as unknown as TFunction;
const busySections = buildComposerMenuSections({
  mode: "conversation",
  canRun: () => true,
  busy: true,
  t: keyAsText,
  run: () => {},
  openForm: () => {},
});
const busyRows = busySections.flatMap((section) => section.items);
assert.deepEqual(
  busyRows.filter((item) => item.disabled).map((item) => item.label),
  ["chat.input.menu.commands.games.label", "chat.input.menu.commands.help.label"],
);
for (const item of busyRows.filter((entry) => entry.disabled)) assert.equal(item.hint, "chat.input.menu.waitForReply");
assert.ok(
  buildComposerMenuSections({ mode: "roleplay", canRun: () => true, t: keyAsText, run: () => {}, openForm: () => {} })
    .flatMap((section) => section.items)
    .every((item) => !item.disabled),
  "rows only wait while a reply is coming",
);

// A form row says it opens a dialog (the chevron) and hands its command to the form; a run row runs its line.
const opened: string[] = [];
const ran: string[] = [];
const rows = buildComposerMenuSections({
  mode: "conversation",
  canRun: () => true,
  t: keyAsText,
  run: (line) => ran.push(line),
  openForm: (command) => opened.push(command),
}).flatMap((section) => section.items);
assert.deepEqual(
  rows.map((item) => Boolean(item.opensDialog)),
  [true, true, false, true, true, true, false],
);
for (const item of rows) item.onSelect();
assert.deepEqual(opened, ["selfie", "video", "roll", "status", "remind"]);
assert.deepEqual(ran, ["/games", "/help"]);

console.log("composer-menu-commands regression passed");
