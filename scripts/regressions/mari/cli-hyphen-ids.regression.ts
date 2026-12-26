// #11723: about 1 record id in 4,096 starts with "--", and `mari personas delete <id> --apply` took such an id for a
// flag and answered its usage line. Every `mari` command that takes a record id runs here with each kind of id, as a
// word and as a flag's value. The last cases pin what ordinary command lines mean, which must not move with it.
// `mari db` has its own file (db-hyphen-ids), and `mari images` its own cases (professor-mari/mari-images-cli).
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createFileNativeDB } from "../../../packages/server/src/db/file-backed-store.js";
import { chats, messages } from "../../../packages/server/src/db/schema/chats.js";
import { eq } from "../../../packages/server/src/db/file-query.js";
import type { AnyFileTable } from "../../../packages/server/src/db/file-schema.js";
import {
  lorebookCharacterLinks,
  lorebookEntries,
  lorebookFolders,
  lorebooks,
} from "../../../packages/server/src/db/schema/lorebooks.js";
import {
  choiceBlocks,
  promptGroups,
  promptPresets,
  promptSections,
} from "../../../packages/server/src/db/schema/prompts.js";
import { isMariCodeHelpArgs, MariDbService } from "../../../packages/server/src/services/mari-db/mari-db.service.js";
import { isMariFlagWord } from "../../../packages/server/src/services/professor-mari/mari-argv.js";
import { runNamedCases, type RegressionCase } from "../fixtures/named-cases.js";

const previousDirectory = process.env.FILE_STORAGE_DIR;
const directory = mkdtempSync(join(tmpdir(), "marinara-mari-hyphen-ids-"));
process.env.FILE_STORAGE_DIR = directory;

// Made up, and as long as the ids newId() makes.
const IDS = [
  "a4fyavX3Sg0WziKwPBRD0",
  "-4fyavX3Sg0WziKwPBRD0",
  "_4fyavX3Sg0WziKwPBRD0",
  "--4fyavX3Sg0WziKwPBR0",
  "--fyavXeSgoWziKwPBRDa",
  "--_-__-X3Sg0WziKwPBR0",
  "---___-X3Sg0WziKwPBR0",
];
for (const id of IDS) assert.equal(id.length, 21, id);
/** The record that the ordinary command lines name. */
const ORDINARY = "b4fyavX3Sg0WziKwPBRD0";
/** Another id of the same kind: a persona is a `characters` row too, and a create needs an id that is free. */
const alike = (id: string, end: string) => `${id.slice(0, -1)}${end}`;
const persona = (id: string) => alike(id, "p");

type Outcome = { ok: boolean; mode?: string; output?: unknown; error?: string };

const db = await createFileNativeDB();
try {
  const mari = new MariDbService(db);
  const run = (...argv: string[]) => mari.executeCli({ argv }) as Promise<Outcome>;
  const row = async (table: string, id: string) =>
    (await run("db", "get", "--parsed", "--", table, id)).output as Record<string, unknown> | null;
  const card = async (id: string) => (await row("characters", id))?.data as Record<string, unknown> | undefined;
  /** Whether the table holds a record with these fields. */
  const has = async (table: AnyFileTable, fields: Record<string, unknown>) =>
    ((await db.select().from(table)) as Record<string, unknown>[]).some((found) =>
      Object.entries(fields).every(([key, value]) => found[key] === value),
    );
  const listed = (outcome: Outcome) => {
    const page = outcome.output as { id: string }[] | { items: { id: string }[] };
    return (Array.isArray(page) ? page : page.items).map((item) => item.id);
  };

  const at = "2026-01-01T00:00:00.000Z";
  const saved = async (...argv: string[]) => {
    const outcome = await run(...argv, "--apply");
    assert.equal(outcome.ok, true, `${argv.join(" ")}: ${JSON.stringify(outcome)}`);
  };
  /** One record of each kind with this id. `--id=<id>` read every id before #11723 too. */
  const seed = async (id: string) => {
    await saved("characters", "create", "--name", `Card ${id}`, `--id=${id}`);
    await saved("personas", "create", "--name", `Persona ${id}`, `--id=${persona(id)}`);
    await saved("lorebooks", "create", "--name", `Book ${id}`, `--id=${id}`);
    await db.update(lorebooks).set({ characterId: id }).where(eq(lorebooks.id, id));
    await db.insert(lorebookFolders).values({ id, lorebookId: id, name: "Folder", createdAt: at, updatedAt: at });
    await db
      .insert(lorebookEntries)
      .values({ id, lorebookId: id, name: "Entry", keys: "[]", createdAt: at, updatedAt: at } as never);
    await db.insert(promptPresets).values({ id, name: `Preset ${id}`, createdAt: at, updatedAt: at } as never);
    await db.insert(promptGroups).values({ id, presetId: id, name: "Group", createdAt: at });
    await db.insert(promptSections).values({ id, presetId: id, identifier: "s", name: "Section" });
    await db.insert(choiceBlocks).values({ id, presetId: id, variableName: "POV", question: "Whose?", createdAt: at });
    await db
      .insert(chats)
      .values({ id, name: "Chat", mode: "roleplay", characterIds: JSON.stringify([id]), createdAt: at, updatedAt: at });
    for (const number of [1, 2]) {
      await db.insert(messages).values({
        id: alike(id, String(number)),
        chatId: id,
        role: "user",
        content: `Post ${number}`,
        createdAt: `2026-01-0${number}T00:00:00.000Z`,
      } as never);
    }
    await saved("themes", "create", "--name", `Theme ${id}`, "--css", "body { color: teal; }", `--id=${id}`);
  };
  for (const id of [...IDS, ORDINARY]) await seed(id);

  /** Runs one command with every kind of id, and names each id it does not answer as it answers an ordinary one. */
  const withEveryId = (
    name: string,
    argv: (id: string) => string[],
    addressed: (id: string, outcome: Outcome) => boolean | Promise<boolean>,
  ): RegressionCase => ({
    name: `mari ${name}`,
    run: async () => {
      const missed: string[] = [];
      for (const id of IDS) {
        const outcome = await run(...argv(id));
        if (outcome.ok && (await addressed(id, outcome))) continue;
        missed.push(`${id}: ${String(outcome.error ?? JSON.stringify(outcome.output ?? null)).slice(0, 160)}`);
      }
      assert.deepEqual(missed, [], `mari ${name}`);
    },
  });
  const isRow = (id: string, outcome: Outcome) => (outcome.output as { id?: string } | null)?.id === id;

  const id = ORDINARY;
  const update = (...words: string[]) => run("characters", "update", ...words, "--apply");
  const description = async () => (await card(id))?.description;

  await runNamedCases([
    // Reads.
    withEveryId("characters get <id>", (id) => ["characters", "get", id], isRow),
    withEveryId(
      "characters search <id>",
      (id) => ["characters", "search", id],
      (id, o) => listed(o).includes(id),
    ),
    withEveryId(
      "characters list --search <id>",
      (id) => ["characters", "list", "--search", id],
      (id, o) => listed(o).every((found) => found === id || found === persona(id)) && listed(o).includes(id),
    ),
    withEveryId(
      "personas get <id>",
      (id) => ["personas", "get", persona(id)],
      (id, o) => isRow(persona(id), o),
    ),
    withEveryId(
      "personas search <id>",
      (id) => ["personas", "search", persona(id)],
      (id, o) => listed(o).includes(persona(id)),
    ),
    withEveryId("lorebooks get <id>", (id) => ["lorebooks", "get", id], isRow),
    withEveryId(
      "lorebooks list --character <id>",
      (id) => ["lorebooks", "list", "--character", id],
      (id, o) => listed(o).join() === id,
    ),
    withEveryId(
      "lorebooks search <id>",
      (id) => ["lorebooks", "search", id],
      (id, o) => listed(o).includes(id),
    ),
    withEveryId(
      "lorebooks entries <id>",
      (id) => ["lorebooks", "entries", id],
      (id, o) => JSON.stringify(o.output).includes(id),
    ),
    withEveryId(
      "lorebooks entries <id> --entry-id <id>",
      (id) => ["lorebooks", "entries", id, "--entry-id", id],
      (id, o) => JSON.stringify(o.output).includes(id),
    ),
    withEveryId("lorebooks get-entry <id>", (id) => ["lorebooks", "get-entry", id], isRow),
    withEveryId("lorebooks get-entry --entry-id <id>", (id) => ["lorebooks", "get-entry", "--entry-id", id], isRow),
    withEveryId("lorebooks get-entry --entryId <id>", (id) => ["lorebooks", "get-entry", "--entryId", id], isRow),
    withEveryId("presets get <id>", (id) => ["presets", "get", id], isRow),
    withEveryId(
      "presets list --search <id>",
      (id) => ["presets", "list", "--search", id],
      (id, o) => listed(o).join() === id,
    ),
    withEveryId(
      "presets sections <id>",
      (id) => ["presets", "sections", id],
      (id, o) => JSON.stringify(o.output).includes(id),
    ),
    withEveryId(
      "presets sections <id> --section-id <id>",
      (id) => ["presets", "sections", id, "--section-id", id],
      (id, o) => JSON.stringify(o.output).includes(id),
    ),
    withEveryId("presets get-section <id>", (id) => ["presets", "get-section", id], isRow),
    withEveryId(
      "presets groups <id>",
      (id) => ["presets", "groups", id],
      (id, o) => JSON.stringify(o.output).includes(id),
    ),
    withEveryId("presets get-group <id>", (id) => ["presets", "get-group", id], isRow),
    withEveryId(
      "presets choice-blocks <id>",
      (id) => ["presets", "choice-blocks", id],
      (id, o) => JSON.stringify(o.output).includes(id),
    ),
    withEveryId("presets get-choice-block <id>", (id) => ["presets", "get-choice-block", id], isRow),
    withEveryId("chats get <id>", (id) => ["chats", "get", id], isRow),
    withEveryId(
      "chats search <id>",
      (id) => ["chats", "search", id],
      (id, o) => listed(o).includes(id),
    ),
    withEveryId(
      "chats list --character <id>",
      (id) => ["chats", "list", "--character", id],
      (id, o) => listed(o).join() === id,
    ),
    withEveryId(
      "chats messages <id> --last 1",
      (id) => ["chats", "messages", id, "--last", "1"],
      (id, o) => listed(o).join() === alike(id, "2"),
    ),
    withEveryId("themes get <id>", (id) => ["themes", "get", id], isRow),

    // Creates and updates.
    withEveryId(
      "characters create --id <id> --apply",
      (id) => ["characters", "create", "--id", alike(id, "c"), "--name", "Made", "--apply"],
      async (id) => (await card(alike(id, "c")))?.name === "Made",
    ),
    withEveryId(
      "characters update <id> --apply",
      (id) => ["characters", "update", id, "--description", `About ${id}`, "--apply"],
      async (id) => (await card(id))?.description === `About ${id}`,
    ),
    withEveryId(
      "personas create --id <id> --apply",
      (id) => ["personas", "create", "--id", alike(id, "q"), "--name", "Made", "--apply"],
      async (id) => (await card(alike(id, "q")))?.name === "Made",
    ),
    withEveryId(
      "personas update <id> --apply",
      (id) => ["personas", "update", persona(id), "--description", `About ${id}`, "--apply"],
      async (id) => (await card(persona(id)))?.description === `About ${id}`,
    ),
    withEveryId(
      "lorebooks create --id <id> --apply",
      (id) => ["lorebooks", "create", "--id", alike(id, "c"), "--name", "Made", "--apply"],
      async (id) => (await row("lorebooks", alike(id, "c")))?.name === "Made",
    ),
    withEveryId(
      "lorebooks update <id> --apply",
      (id) => ["lorebooks", "update", id, "--description", `About ${id}`, "--apply"],
      async (id) => (await row("lorebooks", id))?.description === `About ${id}`,
    ),
    withEveryId(
      "lorebooks add-entry <id> --folder-id <id> --id <id> --apply",
      (id) => ["lorebooks", "add-entry", id, "--folder-id", id, "--id", alike(id, "e"), "--name", "Made", "--apply"],
      async (id) => {
        const entry = await row("lorebook_entries", alike(id, "e"));
        return entry?.lorebookId === id && entry.folderId === id && entry.name === "Made";
      },
    ),
    withEveryId(
      "lorebooks update-entry <id> --folder-id <id> --apply",
      (id) => ["lorebooks", "update-entry", id, "--folder-id", id, "--apply"],
      async (id) => (await row("lorebook_entries", id))?.folderId === id,
    ),
    withEveryId(
      "lorebooks link-character <id> --character <id> --apply",
      (id) => ["lorebooks", "link-character", id, "--character", id, "--apply"],
      (id) => has(lorebookCharacterLinks, { lorebookId: id, characterId: id }),
    ),
    withEveryId(
      "presets update <id> --apply",
      (id) => ["presets", "update", id, "--json", JSON.stringify({ description: `About ${id}` }), "--apply"],
      async (id) => (await row("prompt_presets", id))?.description === `About ${id}`,
    ),
    withEveryId(
      "presets add-section <id> --group-id <id> --apply",
      (id) => ["presets", "add-section", id, "--group-id", id, "--name", `Made ${id}`, "--apply"],
      (id) => has(promptSections, { presetId: id, groupId: id, name: `Made ${id}` }),
    ),
    withEveryId(
      "presets update-section <id> --group-id <id> --apply",
      (id) => ["presets", "update-section", id, "--group-id", id, "--apply"],
      async (id) => (await row("prompt_sections", id))?.groupId === id,
    ),
    withEveryId(
      "presets add-group <id> --parent-group-id <id> --apply",
      (id) => ["presets", "add-group", id, "--parent-group-id", id, "--name", `Made ${id}`, "--apply"],
      (id) => has(promptGroups, { presetId: id, parentGroupId: id, name: `Made ${id}` }),
    ),
    withEveryId(
      "presets update-group <id> --apply",
      (id) => ["presets", "update-group", id, "--name", `Group ${id}`, "--apply"],
      async (id) => (await row("prompt_groups", id))?.name === `Group ${id}`,
    ),
    withEveryId(
      "presets add-choice-block <id> --apply",
      (id) =>
        `presets add-choice-block ${id} --variable-name MADE --question Which? --options one,two --apply`.split(" "),
      (id) => has(choiceBlocks, { presetId: id, variableName: "MADE" }),
    ),
    withEveryId(
      "presets update-choice-block <id> --apply",
      (id) => ["presets", "update-choice-block", id, "--question", `Who is ${id}?`, "--apply"],
      async (id) => (await row("choice_blocks", id))?.question === `Who is ${id}?`,
    ),
    withEveryId(
      "themes create --id <id> --apply",
      (id) => ["themes", "create", "--id", alike(id, "c"), "--name", "Made", "--css", "body {}", "--apply"],
      async (id) => (await row("custom_themes", alike(id, "c")))?.name === "Made",
    ),
    withEveryId(
      "themes update <id> --apply",
      (id) => ["themes", "update", id, "--name", `New ${id}`, "--apply"],
      async (id) => (await row("custom_themes", id))?.name === `New ${id}`,
    ),
    withEveryId(
      "themes set-active <id> --apply",
      (id) => ["themes", "set-active", id, "--apply"],
      async (id) => (await row("custom_themes", id))?.isActive === "true",
    ),

    // Deletes: without --apply the record stays, whatever the id starts with.
    ...(
      [
        ["lorebooks", "unlink-character", null],
        ["lorebooks", "delete-entry", "lorebook_entries"],
        ["lorebooks", "delete", "lorebooks"],
        ["presets", "delete-section", "prompt_sections"],
        ["presets", "delete-choice-block", "choice_blocks"],
        ["presets", "delete-group", "prompt_groups"],
        ["personas", "delete", "characters"],
        ["characters", "delete", "characters"],
      ] as const
    ).flatMap(([group, command, table]) => {
      const target = (id: string) => (group === "personas" ? persona(id) : id);
      const stays = async (id: string) =>
        table
          ? (await row(table, target(id))) !== null
          : has(lorebookCharacterLinks, { lorebookId: id, characterId: id });
      const argv = (id: string) => [
        group,
        command,
        target(id),
        ...(table ? [] : ["--character", id]),
        ...(command === "delete" && group === "lorebooks" ? ["--cascade"] : []),
      ];
      const name = `${group} ${command} <id>${table ? "" : " --character <id>"}`;
      return [
        withEveryId(name, argv, async (id, outcome) => outcome.mode === "dry-run" && (await stays(id))),
        withEveryId(
          `${name} --apply`,
          (id) => [...argv(id), "--apply"],
          async (id) => !(await stays(id)),
        ),
      ];
    }),

    // What an ordinary command line means. All but the last case read the same before #11723.
    {
      name: "a flag whose value is left out takes no flag for its value",
      run: async () => {
        await update(id, "--name", "--description", "No name");
        assert.deepEqual([(await card(id))?.name, await description()], [`Card ${id}`, "No name"]);
        assert.equal(
          (await run("characters", "update", id, "--description", "D", "--reason", "--apply")).mode,
          "apply",
        );
        await update(id, "--description", "--loud");
        assert.equal(await description(), "D", "a value that looks like a flag needs --description=--loud");
        await update(id, "--description=--loud");
        assert.equal(await description(), "--loud");
      },
    },
    {
      name: "an unknown flag is left out with the word after it, wherever it stands",
      run: async () => {
        for (const flag of ["--system-prompt", "--alternate-greetings", "--alternate_greetings", "--creatorNotes"]) {
          await update(flag, "Hello", id, "--description", `Beside ${flag}`);
          assert.equal(await description(), `Beside ${flag}`);
          assert.match((await update(flag, id, "--description", "D")).error ?? "", /^Usage: mari characters update/u);
        }
        assert.ok(isRow(id, await run("lorebooks", "get-entry", "--short", "--entry-id", id)));
        for (const words of [["--force"], ["--force", persona(id)]]) {
          const refused = await run("personas", "delete", ...words, "--apply");
          assert.equal(refused.error, "Usage: mari personas delete <id> [--apply]");
        }
        assert.ok(await card(persona(id)));
      },
    },
    {
      name: "--help, --dry-run and -- keep a record from being deleted, and so does leaving --apply out",
      run: async () => {
        for (const words of [[id], ["--dry-run", id], ["--", id, "--apply"]]) {
          assert.equal((await run("characters", "delete", ...words)).mode, "dry-run", words.join(" "));
        }
        for (const words of [["--help"], ["--apply", "--help"], ["--reason", "--help", "--apply"]]) {
          for (const record of [id, IDS[3]!]) {
            const help = await run("characters", "delete", record, ...words);
            assert.match(String(help.output), /^Usage: mari characters <command>/u, words.join(" "));
          }
        }
        assert.ok(await card(id));
      },
    },
    {
      name: "a switch reads as before: bare, with true or false, and beside other flags",
      run: async () => {
        const block = async (...words: string[]) => {
          await run("presets", "update-choice-block", id, ...words, "--apply");
          return (await row("choice_blocks", id))?.multiSelect;
        };
        assert.deepEqual(
          [
            await block("--multi-select"),
            await block("--multi-select", "false"),
            await block("--multi-select", "true"),
          ],
          ["true", "false", "true"],
        );
        await run("lorebooks", "update", "--global", id, "--apply");
        assert.equal((await row("lorebooks", id))?.isGlobal, "true");
        assert.equal(listed(await run("chats", "messages", id, "--tail", "--limit", "1")).join(), alike(id, "2"));
      },
    },
    {
      name: "mari code check: only a --help flag asks for the help text",
      run: () => {
        const asks = [["--help"], ["--reason", "--help"], [IDS[3]!, "--help"], ["--changed", "--help"]];
        const runs = [[], ["--changed"], ["--", "--help"], [IDS[3]!], ["--reason", IDS[3]!]];
        for (const words of asks) assert.equal(isMariCodeHelpArgs(["check", ...words]), true, words.join(" "));
        for (const words of runs) assert.equal(isMariCodeHelpArgs(["check", ...words]), false, words.join(" "));
      },
    },
    {
      name: "no flag in any help text is as long as a record id",
      run: async () => {
        const groups = "characters personas lorebooks presets chats themes images db code".split(" ");
        const help = (await Promise.all(groups.map((group) => run(group, "help")))).map(({ output }) => output).join();
        const flags = new Set(help.match(/--[A-Za-z][\w-]*/gu));
        assert.ok(flags.size > 80, `${flags.size} flags`);
        assert.deepEqual(
          [...flags].filter((flag) => flag.length === id.length || !isMariFlagWord(flag)),
          [],
        );
      },
    },
    {
      name: "text after a flag may start with dashes",
      run: async () => {
        for (const text of ["--- a scene break ---", "---", "-- she left", "--accent: red;"]) {
          await update(id, "--description", text);
          assert.equal(await description(), text);
        }
      },
    },
  ]);
} finally {
  await db._fileStore.close();
  if (previousDirectory === undefined) delete process.env.FILE_STORAGE_DIR;
  else process.env.FILE_STORAGE_DIR = previousDirectory;
  rmSync(directory, { recursive: true, force: true });
}

console.log("Mari hyphen-prefixed id regressions passed for every command.");
