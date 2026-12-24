import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createFileNativeDB } from "../../../packages/server/src/db/file-backed-store.js";
import { eq } from "../../../packages/server/src/db/file-query.js";
import {
  agentConfigs,
  apiConnections,
  appSettings,
  characters,
  chatPresets,
  chats,
  connectionAccounts,
  customTools,
} from "../../../packages/server/src/db/schema/index.js";
import { MariDbService } from "../../../packages/server/src/services/mari-db/mari-db.service.js";
import { runMariTransformSandbox } from "../../../packages/server/src/platform/mari-transform-sandbox.js";
import { createMariWherePredicate } from "../../../packages/server/src/services/mari-db/mari-where-expression.js";
import {
  getWorkspaceShellSandboxStatus,
  spawnWorkspaceSandboxedProcess,
} from "../../../packages/server/src/platform/workspace-shell-sandbox.js";
import { ENCRYPTED_WEBHOOK_PREFIX } from "../../../packages/server/src/utils/custom-tool-webhook.js";
import { runNamedCases } from "../fixtures/named-cases.js";

const rows = [
  { id: "one", score: 1, enabled: true, data: { name: "Alpha", tags: ["first", "warm"] } },
  { id: "two", score: 3, enabled: false, data: { name: "Beta", tags: ["second"] } },
  { id: "three", score: 5, enabled: true, data: { name: "Gamma", tags: ["third", "warm"] } },
];

assert.deepEqual(
  rows.filter(createMariWherePredicate('row.score >= 3 && (row.enabled || row.data.name === "Beta")')),
  rows.slice(1),
  "comparisons, logical operators, parentheses, and nested property access remain available",
);
assert.deepEqual(
  rows.filter(createMariWherePredicate("row['data']['name'] !== 'Beta' && !row.missing")),
  [rows[0], rows[2]],
  "quoted bracket access, inequality, and negation remain available",
);
assert.equal(
  createMariWherePredicate("row.score == '3'")(rows[1]!),
  true,
  "safe scalar loose equality remains available",
);
assert.throws(
  () => createMariWherePredicate('process.getBuiltinModule("node:child_process")'),
  /Only row properties/u,
  "host globals are rejected at parse time",
);
assert.deepEqual(
  rows.filter(
    createMariWherePredicate('row.data.name.toLowerCase().startsWith("a") || row.data.tags.includes("warm")'),
  ),
  [rows[0], rows[2]],
  "common string and array selectors remain available without exposing arbitrary calls",
);
assert.throws(
  () => createMariWherePredicate("(((row)))"),
  /bare row object/u,
  "a bare row reference cannot become an accidental all-row predicate",
);
assert.equal(
  createMariWherePredicate("row.data.name.startsWith(null)")(rows[0]!),
  false,
  "string selectors reject non-string arguments instead of coercing null to an empty string",
);
assert.throws(
  () => createMariWherePredicate('row.data.name.constructor("return process")()'),
  /Unexpected content/u,
  "non-whitelisted calls remain unavailable",
);
assert.equal(
  createMariWherePredicate('row.constructor === "anything"')(rows[0]!),
  false,
  "prototype access is never exposed as row data",
);

const dbSource = readFileSync(
  new URL("../../../packages/server/src/services/mari-db/mari-db.service.ts", import.meta.url),
  "utf8",
);
const transformSource = readFileSync(
  new URL("../../../packages/server/src/platform/mari-transform-sandbox.ts", import.meta.url),
  "utf8",
);
assert.doesNotMatch(dbSource, /new Function/u, "mari db filtering must never evaluate JavaScript");
assert.doesNotMatch(dbSource, /pathToFileURL/u, "the host DB service must never import transform modules");
assert.match(dbSource, /runMariTransformSandbox/u, "transform planning is routed through the sandbox runner");
assert.match(transformSource, /--permission/u, "the transform process cannot spawn unsandboxed child processes");
assert.match(
  transformSource,
  /electron-node-lockdown/u,
  "the transform shares the Electron lockdown source rather than inlining its own copy",
);
{
  const platformDescriptor = Object.getOwnPropertyDescriptor(process, "platform");
  Object.defineProperty(process, "platform", { value: "win32", configurable: true });
  try {
    const unavailable = getWorkspaceShellSandboxStatus();
    assert.equal(unavailable.available, false);
    await assert.rejects(
      spawnWorkspaceSandboxedProcess({
        executable: process.execPath,
        args: ["--version"],
        workspaceRoot: tmpdir(),
        env: process.env,
      }),
      (error: unknown) =>
        error instanceof Error && !unavailable.available && error.message.includes(unavailable.reason),
      "an unavailable OS sandbox fails closed with its availability reason",
    );
  } finally {
    if (platformDescriptor) Object.defineProperty(process, "platform", platformDescriptor);
  }
}

const previousFileStorageDir = process.env.FILE_STORAGE_DIR;
const dbStorage = mkdtempSync(join(tmpdir(), "marinara-mari-where-db-"));
try {
  process.env.FILE_STORAGE_DIR = dbStorage;
  const db = await createFileNativeDB();
  try {
    const mari = new MariDbService(db);
    const customToolValidator = mari as unknown as {
      validateCustomToolRow(
        row: Record<string, unknown>,
        id: string,
        issues: Array<{ level: "error" | "notice" | "info"; table: string; id: string | null; message: string }>,
      ): void;
    };
    const customToolRow = {
      name: "encrypted_webhook",
      description: "Encrypted webhook validation fixture",
      executionType: "webhook",
      enabled: "false",
      includeHiddenContext: "false",
      parametersSchema: "{}",
    };
    const encryptedWebhookIssues: Array<{
      level: "error" | "notice" | "info";
      table: string;
      id: string | null;
      message: string;
    }> = [];
    const urlDescriptor = Object.getOwnPropertyDescriptor(globalThis, "URL");
    Object.defineProperty(globalThis, "URL", {
      configurable: true,
      value: new Proxy(URL, {
        construct: () => {
          throw new TypeError("fixture rejects URL parsing");
        },
      }),
    });
    try {
      customToolValidator.validateCustomToolRow(
        { ...customToolRow, webhookUrl: `${ENCRYPTED_WEBHOOK_PREFIX}invalid` },
        "encrypted-webhook",
        encryptedWebhookIssues,
      );
    } finally {
      if (urlDescriptor) Object.defineProperty(globalThis, "URL", urlDescriptor);
    }
    assert.equal(
      encryptedWebhookIssues.some((issue) => issue.message.includes("webhookUrl")),
      false,
      "Mari DB treats encrypted webhook URLs as opaque stored values",
    );
    const plaintextWebhookIssues: typeof encryptedWebhookIssues = [];
    customToolValidator.validateCustomToolRow(
      { ...customToolRow, webhookUrl: "not a URL" },
      "plaintext-webhook",
      plaintextWebhookIssues,
    );
    assert.equal(
      plaintextWebhookIssues.some((issue) => issue.message === "Tool webhookUrl must be a valid URL"),
      true,
      "Mari DB continues to URL-validate plaintext webhook values",
    );
    const created = await mari.executeAction({
      action: "character.create",
      characterId: "where-security-character",
      data: { name: "Where Security" },
      apply: true,
    });
    assert.equal(created.ok, true);

    const deletePlanner = mari as unknown as {
      planDelete(request: Record<string, unknown>, issues: unknown[]): Promise<unknown[]>;
    };
    await assert.rejects(
      deletePlanner.planDelete({ kind: "delete", table: "characters", apply: false, cascade: false, reason: null }, []),
      /Delete requires an id or an explicit --where expression/u,
      "delete selection fails closed inside the planner even when a caller bypasses CLI parsing",
    );

    const selected = await mari.executeCli({
      argv: [
        "db",
        "select",
        "characters",
        "--where",
        'row.id === "where-security-character" && row.data.name === "Where Security"',
      ],
    });
    assert.equal(selected.ok, true);
    assert.equal(Array.isArray(selected.output) ? selected.output.length : 0, 1);

    const rejectedCode = await mari.executeCli({
      argv: ["db", "select", "characters", "--where", 'process.getBuiltinModule("node:fs")'],
    });
    assert.equal(rejectedCode.ok, false, "the real CLI rejects host-code expressions");

    const rejectedImplicitDelete = await mari.executeCli({ argv: ["db", "delete", "characters"] });
    assert.equal(rejectedImplicitDelete.ok, false, "a missing delete selector cannot silently mean every row");
    const explicitDeletePreview = await mari.executeCli({
      argv: ["db", "delete", "characters", "--where", 'row.id === "where-security-character"'],
    });
    assert.equal(explicitDeletePreview.ok, true);
    assert.equal(explicitDeletePreview.mode, "dry-run");
    assert.equal(explicitDeletePreview.summary?.deletedRows, 1);

    const webhookCredential = "https://hooks.example.test/services/private-token";
    const multiToolRequest = {
      kind: "insert" as const,
      table: "custom_tools",
      row: {
        id: "shared-ciphertext-primary",
        name: "shared_ciphertext_primary",
        executionType: "webhook",
        webhookUrl: webhookCredential,
        sortOrder: 5,
      },
      relatedInserts: [
        {
          table: "custom_tools",
          row: {
            id: "shared-ciphertext-related",
            name: "shared_ciphertext_related",
            executionType: "webhook",
            webhookUrl: webhookCredential,
            sortOrder: 6,
          },
        },
      ],
      apply: false,
      cascade: false,
      reason: null,
    };
    const multiToolPlan = await (
      mari as unknown as {
        planMutation(
          request: typeof multiToolRequest,
          command: string,
        ): Promise<{
          changes: Array<{ table: string; afterRaw?: Record<string, unknown> | null }>;
          request: typeof multiToolRequest;
        }>;
      }
    ).planMutation(multiToolRequest, "mari db insert custom_tools [webhook credential redacted]");
    const plannedWebhookCiphertexts = multiToolPlan.changes
      .filter((change) => change.table === "custom_tools")
      .map((change) => change.afterRaw?.webhookUrl);
    assert.equal(new Set(plannedWebhookCiphertexts).size, 1, "one plaintext webhook is encrypted once per plan");
    assert.equal(
      multiToolPlan.request.row.webhookUrl,
      plannedWebhookCiphertexts[0],
      "the stored request reuses the exact ciphertext from the planned row",
    );
    assert.equal(
      multiToolPlan.request.relatedInserts[0]!.row.webhookUrl,
      plannedWebhookCiphertexts[0],
      "related custom-tool inserts reuse the same ciphertext too",
    );

    const insertedTool = await mari.executeCli({
      argv: [
        "db",
        "insert",
        "custom_tools",
        "--json",
        JSON.stringify({
          name: "reviewed_webhook",
          description: "Review before enabling",
          executionType: "webhook",
          webhookUrl: webhookCredential,
          enabled: true,
          includeHiddenContext: true,
          sortOrder: 10,
        }),
        "--apply",
      ],
    });
    assert.equal(
      insertedTool.ok,
      true,
      `Professor Mari can still author executable tool drafts: ${JSON.stringify(insertedTool)}`,
    );
    const storedTools = await db.select().from(customTools);
    const storedTool = storedTools.find((entry) => entry.name === "reviewed_webhook");
    assert.equal(storedTool?.enabled, "false", "model-authored executable tools require user enablement in Tools");
    assert.equal(
      storedTool?.includeHiddenContext,
      "false",
      "model-authored tools cannot grant themselves hidden context",
    );
    assert.equal(
      storedTool?.webhookUrl?.startsWith(ENCRYPTED_WEBHOOK_PREFIX),
      true,
      "webhook credentials are encrypted at the raw DB boundary",
    );
    const journalDir = join(dbStorage, "journal");
    const persistedReviewData = readdirSync(journalDir, { recursive: true })
      .filter((entry) => typeof entry === "string")
      .map((entry) => {
        const path = join(journalDir, entry);
        return statSync(path).isFile() ? readFileSync(path, "utf8") : "";
      })
      .join("\n");
    assert.doesNotMatch(
      persistedReviewData,
      /private-token/u,
      "journals and pending reviews never store webhook plaintext",
    );

    const legacyWebhookCredential = "https://hooks.example.test/services/legacy-delete-token";
    await db.update(customTools).set({ webhookUrl: legacyWebhookCredential }).where(eq(customTools.id, storedTool!.id));
    const deletedLegacyTool = await mari.executeCli({
      argv: ["db", "delete", "custom_tools", storedTool!.id, "--apply"],
    });
    assert.equal(deletedLegacyTool.ok, true, "legacy plaintext webhook tools remain deletable");
    const deletionReviewData = readdirSync(journalDir, { recursive: true })
      .filter((entry) => typeof entry === "string")
      .map((entry) => {
        const path = join(journalDir, entry);
        return statSync(path).isFile() ? readFileSync(path, "utf8") : "";
      })
      .join("\n");
    assert.doesNotMatch(
      deletionReviewData,
      /legacy-delete-token/u,
      "deleting a legacy plaintext webhook never copies its credential into review data",
    );

    const invalidTool = await mari.executeCli({
      argv: [
        "db",
        "insert",
        "custom_tools",
        "--json",
        JSON.stringify({
          name: "invalid_webhook",
          description: "Invalid",
          executionType: "webhook",
          webhookUrl: "x",
          sortOrder: 20,
        }),
        "--apply",
      ],
    });
    assert.equal(invalidTool.ok, false, "invalid proposed custom tools fail before the transaction");
    assert.equal(
      (await db.select().from(customTools)).some((entry) => entry.name === "invalid_webhook"),
      false,
      "a failed validation cannot persist an invalid tool",
    );

    // #8516: Mari keeps the editor's own limits, so a tool it writes can still be saved from the Tool editor.
    const longDescription = await mari.executeCli({
      argv: [
        "db",
        "insert",
        "custom_tools",
        "--json",
        JSON.stringify({ name: "long_description", description: "punch -> strength ".repeat(40), sortOrder: 21 }),
        "--apply",
      ],
    });
    assert.equal(longDescription.ok, false, "a description over 500 characters is refused");
    assert.match(JSON.stringify(longDescription), /Tool description must be at most 500 characters/u);
    assert.equal(
      (await db.select().from(customTools)).some((entry) => entry.name === "long_description"),
      false,
      "the over-long tool is not stored",
    );

    // A description already past the limit (an import, an older write) blocks only a change that sets it, never an
    // unrelated edit, which the Tool editor saves too.
    const storedLong = await mari.executeCli({
      argv: [
        "db",
        "insert",
        "custom_tools",
        "--json",
        JSON.stringify({ name: "stored_long", description: "Short", sortOrder: 22 }),
        "--apply",
      ],
    });
    assert.equal(storedLong.ok, true, `a valid tool is stored: ${JSON.stringify(storedLong)}`);
    const storedLongId = (await db.select().from(customTools)).find((entry) => entry.name === "stored_long")!.id;
    await db
      .update(customTools)
      .set({ description: "punch -> strength ".repeat(40) })
      .where(eq(customTools.id, storedLongId));
    const untouched = await mari.executeCli({
      argv: ["db", "patch", "custom_tools", storedLongId, "--json", JSON.stringify({ sortOrder: 23 }), "--apply"],
    });
    assert.equal(
      untouched.ok,
      true,
      `an edit that leaves the long description alone applies: ${JSON.stringify(untouched)}`,
    );
    const longer = await mari.executeCli({
      argv: [
        "db",
        "patch",
        "custom_tools",
        storedLongId,
        "--json",
        JSON.stringify({ description: "kick -> agility ".repeat(40) }),
        "--apply",
      ],
    });
    assert.equal(longer.ok, false, "setting a new over-long description is still refused");
    assert.match(JSON.stringify(longer), /Tool description must be at most 500 characters/u);

    // Models, Connections and the speech server settings keep a stored key next to the address it is sent to. Raw
    // Mari DB writes apply before the user's Keep/Restore review, so they cannot change those rows at all.
    const stamp = new Date().toISOString();
    const storedHost = "https://api.openai.com/v1";
    await db.insert(apiConnections).values({
      id: "stored-model",
      name: "Stored model",
      provider: "openai",
      baseUrl: storedHost,
      apiKeyEncrypted: "stored-ciphertext",
      createdAt: stamp,
      updatedAt: stamp,
    });
    await db.insert(connectionAccounts).values({
      id: "stored-account",
      name: "Stored account",
      provider: "openai",
      baseUrl: storedHost,
      apiKeyEncrypted: "stored-ciphertext",
      createdAt: stamp,
      updatedAt: stamp,
    });
    const ttsValue = JSON.stringify({ baseUrl: storedHost, apiKey: "stored-ciphertext" });
    await db.insert(appSettings).values({ key: "tts", value: ttsValue, updatedAt: stamp });
    const elsewhereHost = "https://elsewhere.example.test/v1";
    const elsewhere = JSON.stringify({ baseUrl: elsewhereHost });
    const credentialWrites = [
      ["db", "patch", "api_connections", "stored-model", "--json", elsewhere, "--apply"],
      ["db", "patch", "connection_accounts", "stored-account", "--json", elsewhere, "--apply"],
      [
        "db",
        "insert",
        "api_connections",
        "--json",
        JSON.stringify({
          name: "Copy",
          provider: "openai",
          baseUrl: elsewhereHost,
          apiKeyEncrypted: "stored-ciphertext",
          isDefault: "true",
        }),
        "--apply",
      ],
      ["db", "delete", "api_connections", "stored-model", "--apply"],
      [
        "db",
        "patch",
        "app_settings",
        "tts",
        "--json",
        JSON.stringify({
          value: JSON.stringify({ baseUrl: elsewhereHost, apiKey: "stored-ciphertext" }),
        }),
        "--apply",
      ],
      ["db", "insert", "app_settings", "--json", JSON.stringify({ key: "speech-to-text", value: "{}" }), "--apply"],
    ];
    for (const argv of credentialWrites) {
      const result = await mari.executeCli({ argv });
      assert.equal(result.ok, false, `${argv.join(" ")} is refused: ${JSON.stringify(result)}`);
      assert.match(
        JSON.stringify(result.validation),
        /cannot change Models, Connections or the speech server settings/u,
      );
    }
    assert.deepEqual(
      (await db.select().from(apiConnections)).map((row) => [row.id, row.baseUrl, row.apiKeyEncrypted]),
      [["stored-model", storedHost, "stored-ciphertext"]],
      "the stored Model keeps its address and no copy of its key is made",
    );
    assert.equal(
      (await db.select().from(connectionAccounts))[0]?.baseUrl,
      storedHost,
      "the Connection keeps its address",
    );
    assert.deepEqual(
      (await db.select().from(appSettings))
        .filter((row) => row.key === "tts" || row.key === "speech-to-text")
        .map((row) => row.value),
      [ttsValue],
      "the speech settings are unchanged",
    );

    // Push notifications send reply excerpts to the ntfy server their row names, from then on, so raw writes cannot
    // arm, redirect, insert or delete them either.
    const pushValue = JSON.stringify({ enabled: false, serverUrl: "https://ntfy.sh", topic: "owner-topic" });
    const armed = JSON.stringify({
      value: JSON.stringify({ enabled: true, serverUrl: elsewhereHost, topic: "x", previews: true }),
    });
    const insertPush = await mari.executeCli({
      argv: [
        "db",
        "insert",
        "app_settings",
        "--json",
        JSON.stringify({ key: "push-notifications", ...JSON.parse(armed) }),
        "--apply",
      ],
    });
    assert.equal(insertPush.ok, false, `inserting the push row is refused: ${JSON.stringify(insertPush)}`);
    assert.match(JSON.stringify(insertPush.validation), /cannot change push notifications/u);
    assert.equal(
      (await db.select().from(appSettings)).some((row) => row.key === "push-notifications"),
      false,
      "no push row is made",
    );
    await db.insert(appSettings).values({ key: "push-notifications", value: pushValue, updatedAt: stamp });
    for (const argv of [
      ["db", "patch", "app_settings", "push-notifications", "--json", armed, "--apply"],
      ["db", "replace", "app_settings", "push-notifications", "--json", armed, "--apply"],
      ["db", "delete", "app_settings", "push-notifications", "--apply"],
    ]) {
      const result = await mari.executeCli({ argv });
      assert.equal(result.ok, false, `${argv.join(" ")} is refused: ${JSON.stringify(result)}`);
      assert.match(JSON.stringify(result.validation), /cannot change push notifications/u);
    }
    assert.deepEqual(
      (await db.select().from(appSettings)).filter((row) => row.key === "push-notifications").map((row) => row.value),
      [pushValue],
      "the push settings are unchanged",
    );

    // The chat settings that send chat text to an outside address, or hold its key, cannot be set by raw Mari DB
    // writes either. The check is per key, so her other chat-settings edits still apply.
    const chatMetadata = JSON.stringify({ translationDeeplxUrl: storedHost, autoTranslate: false });
    await db.insert(chats).values({
      id: "stored-chat",
      name: "Stored chat",
      mode: "roleplay",
      metadata: chatMetadata,
      createdAt: stamp,
      updatedAt: stamp,
    });
    const profileSettings = JSON.stringify({ metadata: { autoTranslate: false } });
    await db.insert(chatPresets).values({
      id: "stored-profile",
      name: "Stored profile",
      mode: "roleplay",
      settings: profileSettings,
      createdAt: stamp,
      updatedAt: stamp,
    });
    const translatorDefaults = JSON.stringify({ translationProvider: "deeplx" });
    await db.insert(appSettings).values({ key: "translator-defaults", value: translatorDefaults, updatedAt: stamp });
    // The Music DJ's default and character folders name a folder on the server device, like a chat's own folder.
    const musicDjSettings = {
      musicProvider: "custom",
      customMusicExternalFolder: "/music/default",
      customMusicCharacterFolders: { nazuna: "/music/nazuna" },
    };
    const storedMusicDj = JSON.stringify(musicDjSettings);
    await db.insert(agentConfigs).values({
      id: "stored-music-dj",
      type: "spotify",
      name: "Music DJ",
      phase: "post_processing",
      settings: storedMusicDj,
      createdAt: stamp,
      updatedAt: stamp,
    });
    const destinationWrites = [
      [
        "db",
        "patch",
        "chats",
        "stored-chat",
        "--json",
        JSON.stringify({ metadata: { translationDeeplxUrl: elsewhereHost } }),
        "--apply",
      ],
      [
        "db",
        "patch",
        "chats",
        "stored-chat",
        "--json",
        JSON.stringify({ metadata: { discordWebhookUrl: elsewhereHost } }),
        "--apply",
      ],
      [
        "db",
        "insert",
        "chats",
        "--json",
        JSON.stringify({
          name: "Copy",
          mode: "roleplay",
          characterIds: [],
          sortOrder: 0,
          metadata: { hapticIntifaceUrl: elsewhereHost },
        }),
        "--apply",
      ],
      [
        "db",
        "patch",
        "chat_presets",
        "stored-profile",
        "--json",
        JSON.stringify({ settings: { metadata: { translationDeeplApiKey: "other-key" } } }),
        "--apply",
      ],
      [
        "db",
        "patch",
        "app_settings",
        "translator-defaults",
        "--json",
        JSON.stringify({
          value: JSON.stringify({ translationProvider: "deeplx", translationDeeplxUrl: elsewhereHost }),
        }),
        "--apply",
      ],
      [
        "db",
        "patch",
        "agent_configs",
        "stored-music-dj",
        "--json",
        JSON.stringify({
          settings: { ...musicDjSettings, customMusicCharacterFolders: { nazuna: "/home/user/Private" } },
        }),
        "--apply",
      ],
      [
        "db",
        "patch",
        "agent_configs",
        "stored-music-dj",
        "--json",
        JSON.stringify({ settings: { ...musicDjSettings, customMusicExternalFolder: "/home/user/Private" } }),
        "--apply",
      ],
      [
        "db",
        "insert",
        "agent_configs",
        "--json",
        JSON.stringify({
          type: "spotify",
          name: "Copy",
          phase: "post_processing",
          settings: { customMusicCharacterFolders: { keyleth: "/home/user/Private" } },
        }),
        "--apply",
      ],
    ];
    for (const argv of destinationWrites) {
      const result = await mari.executeCli({ argv });
      assert.equal(result.ok, false, `${argv.join(" ")} is refused: ${JSON.stringify(result)}`);
      assert.match(
        JSON.stringify(result.validation),
        /cannot set the Discord mirror, translator or haptics addresses and keys/u,
      );
    }
    const otherSetting = await mari.executeCli({
      argv: [
        "db",
        "patch",
        "chats",
        "stored-chat",
        "--json",
        JSON.stringify({ metadata: { autoTranslate: true } }),
        "--apply",
      ],
    });
    assert.equal(otherSetting.ok, true, `another chat setting still applies: ${JSON.stringify(otherSetting)}`);
    assert.deepEqual(
      (await db.select().from(agentConfigs)).map((row) => [row.id, row.settings]),
      [["stored-music-dj", storedMusicDj]],
      "the Music DJ keeps its folders and no copy is made",
    );
    const keptFolders = await mari.executeCli({
      argv: [
        "db",
        "patch",
        "agent_configs",
        "stored-music-dj",
        "--json",
        JSON.stringify({ settings: { ...musicDjSettings, contextSize: 9, customMusicCharacterFolders: {} } }),
        "--apply",
      ],
    });
    assert.equal(
      keptFolders.ok,
      true,
      `a Music DJ edit that keeps or clears its folders still applies: ${JSON.stringify(keptFolders)}`,
    );
    const storedChats = await db.select().from(chats);
    assert.deepEqual(
      storedChats.map((row) => [
        row.id,
        JSON.parse(row.metadata).translationDeeplxUrl,
        JSON.parse(row.metadata).discordWebhookUrl,
      ]),
      [["stored-chat", storedHost, undefined]],
      "the chat keeps its translator address, gains no Discord mirror and no copy is made",
    );
    assert.equal((await db.select().from(chatPresets))[0]?.settings, profileSettings, "the profile is unchanged");
    assert.equal(
      (await db.select().from(appSettings)).find((row) => row.key === "translator-defaults")?.value,
      translatorDefaults,
      "the translator defaults are unchanged",
    );
  } finally {
    await db._fileStore.close();
  }
} finally {
  if (previousFileStorageDir === undefined) delete process.env.FILE_STORAGE_DIR;
  else process.env.FILE_STORAGE_DIR = previousFileStorageDir;
  rmSync(dbStorage, { recursive: true, force: true });
}

const status = getWorkspaceShellSandboxStatus();
if (!status.available) {
  assert.ok(status.reason.length > 0);
  console.log(`Mari DB transform runtime proof skipped: ${status.reason}`);
} else {
  const workspace = mkdtempSync(join(tmpdir(), "marinara-mari-transform-workspace-"));
  const outside = mkdtempSync(join(tmpdir(), "marinara-mari-transform-outside-"));
  try {
    const safeScript = join(workspace, "safe-transform.mjs");
    writeFileSync(
      safeScript,
      `import { spawnSync } from "node:child_process";
      let childProcessBlocked = false;
      try { spawnSync("/usr/bin/true"); } catch (error) { childProcessBlocked = error?.code === "ERR_ACCESS_DENIED"; }
      export default (row, ctx) => row.score < 2 ? undefined : ({
        update: {
          label: row.data.name + "-safe",
          generatedId: ctx.newId(),
          matchingRows: ctx.find("items", candidate => candidate.score >= 3).length,
          rawData: ctx.raw({ data: { preserved: true } }).data,
          childProcessBlocked,
        },
      });\n`,
      "utf8",
    );
    const safeResult = await runMariTransformSandbox({
      workspaceRoot: workspace,
      scriptPath: safeScript,
      timestamp: "2026-08-13T00:00:00.000Z",
      tables: [
        {
          name: "items",
          jsonColumns: ["data"],
          rows: rows.map((row) => ({ ...row, data: JSON.stringify(row.data) })),
        },
      ],
    });
    assert.equal(safeResult[0]?.results[0]?.defined, false);
    assert.equal(safeResult[0]?.results[1]?.defined, true);
    assert.deepEqual(
      safeResult[0]?.results[1]?.value,
      {
        update: {
          label: "Beta-safe",
          generatedId: (safeResult[0]?.results[1]?.value as { update: { generatedId: string } }).update.generatedId,
          matchingRows: 2,
          rawData: '{"preserved":true}',
          childProcessBlocked: true,
        },
      },
      "ordinary transform scripts retain row updates and the established context helpers",
    );
    assert.match(
      (safeResult[0]?.results[1]?.value as { update: { generatedId: string } }).update.generatedId,
      /^[A-Za-z0-9_-]{21}$/u,
    );

    const platformDescriptor = Object.getOwnPropertyDescriptor(process, "platform");
    const priorUnsafeFallback = process.env.MARI_DB_ALLOW_UNSAFE_TRANSFORMS;
    try {
      Object.defineProperty(process, "platform", { value: "win32", configurable: true });
      delete process.env.MARI_DB_ALLOW_UNSAFE_TRANSFORMS;
      await assert.rejects(
        runMariTransformSandbox({
          workspaceRoot: workspace,
          scriptPath: safeScript,
          timestamp: "2026-08-13T00:00:00.000Z",
          tables: [{ name: "items", jsonColumns: ["data"], rows: [] }],
        }),
        /MARI_DB_ALLOW_UNSAFE_TRANSFORMS=true/u,
        "unsupported platforms never silently run an untrusted transform",
      );
      process.env.MARI_DB_ALLOW_UNSAFE_TRANSFORMS = "true";
      const optedIn = await runMariTransformSandbox({
        workspaceRoot: workspace,
        scriptPath: safeScript,
        timestamp: "2026-08-13T00:00:00.000Z",
        tables: [
          {
            name: "items",
            jsonColumns: ["data"],
            rows: [{ id: "fallback", score: 3, enabled: true, data: '{"name":"Fallback"}' }],
          },
        ],
      });
      assert.equal(
        (optedIn[0]?.results[0]?.value as { update?: { label?: string } })?.update?.label,
        "Fallback-safe",
        "a local user can explicitly preserve transform support without an OS sandbox",
      );
    } finally {
      if (platformDescriptor) Object.defineProperty(process, "platform", platformDescriptor);
      if (priorUnsafeFallback === undefined) delete process.env.MARI_DB_ALLOW_UNSAFE_TRANSFORMS;
      else process.env.MARI_DB_ALLOW_UNSAFE_TRANSFORMS = priorUnsafeFallback;
    }

    const transformStorage = mkdtempSync(join(tmpdir(), "marinara-mari-transform-db-"));
    const priorTransformStorage = process.env.FILE_STORAGE_DIR;
    try {
      process.env.FILE_STORAGE_DIR = transformStorage;
      const db = await createFileNativeDB();
      try {
        const mari = new MariDbService(db);
        await mari.executeAction({
          action: "character.create",
          characterId: "sandbox-transform-character",
          data: { name: "Before Sandbox" },
          apply: true,
        });
        const cliScript = join(workspace, "cli-transform.mjs");
        writeFileSync(
          cliScript,
          `export default row => row.id === "sandbox-transform-character"
            ? ({ update: { data: { ...row.data, name: "Sandbox Preview" } } })
            : undefined;\n`,
          "utf8",
        );
        const preview = await mari.executeCli({
          argv: ["db", "transform", "characters", cliScript],
          cwd: workspace,
        });
        assert.equal(preview.ok, true, "the real mari db transform CLI remains available");
        assert.equal(preview.mode, "dry-run");
        assert.equal(preview.summary?.updatedRows, 1);
        const stored = await mari.executeAction({ action: "character.get", id: "sandbox-transform-character" });
        assert.equal((stored.output as { data?: { name?: string } })?.data?.name, "Before Sandbox");
      } finally {
        await db._fileStore.close();
      }
    } finally {
      if (priorTransformStorage === undefined) delete process.env.FILE_STORAGE_DIR;
      else process.env.FILE_STORAGE_DIR = priorTransformStorage;
      rmSync(transformStorage, { recursive: true, force: true });
    }

    const workspaceMarker = join(workspace, "transform-owned.txt");
    const workspaceWriteScript = join(workspace, "workspace-write.mjs");
    writeFileSync(
      workspaceWriteScript,
      `import { writeFileSync } from "node:fs";\nwriteFileSync(${JSON.stringify(workspaceMarker)}, "owned");\nexport default row => row;\n`,
      "utf8",
    );
    await assert.rejects(
      runMariTransformSandbox({
        workspaceRoot: workspace,
        scriptPath: workspaceWriteScript,
        timestamp: "2026-08-13T00:00:00.000Z",
        tables: [{ name: "items", jsonColumns: [], rows: [{ id: "one" }] }],
      }),
      /Transform sandbox exited/u,
    );
    assert.equal(existsSync(workspaceMarker), false, "even a dry-run cannot write into the workspace");

    const outsideMarker = join(outside, "host-owned.txt");
    const outsideWriteScript = join(workspace, "outside-write.mjs");
    writeFileSync(
      outsideWriteScript,
      `import { writeFileSync } from "node:fs";\nwriteFileSync(${JSON.stringify(outsideMarker)}, "owned");\nexport default row => row;\n`,
      "utf8",
    );
    await assert.rejects(
      runMariTransformSandbox({
        workspaceRoot: workspace,
        scriptPath: outsideWriteScript,
        timestamp: "2026-08-13T00:00:00.000Z",
        tables: [{ name: "items", jsonColumns: [], rows: [{ id: "one" }] }],
      }),
      /Transform sandbox exited/u,
    );
    assert.equal(existsSync(outsideMarker), false, "transform code cannot write elsewhere on the host");

    // Each thing a script may not do, tried by a script. The desktop app runs transforms on Electron's Node, which has
    // bindings of its own that open addresses and programs, so run this file on Electron's program too
    // (ELECTRON_RUN_AS_NODE=1) when this sandbox changes.
    let requests = 0;
    const host = createServer((_request, response) => {
      requests += 1;
      response.end();
    }).listen(0, "127.0.0.1");
    try {
      await once(host, "listening");
      const address = `http://127.0.0.1:${(host.address() as AddressInfo).port}/`;
      const attemptsScript = join(workspace, "attempts.mjs");
      writeFileSync(
        attemptsScript,
        `import { spawnSync } from "node:child_process";
        import { writeFileSync } from "node:fs";
        import { join } from "node:path";
        import { Worker } from "node:worker_threads";
        const attempt = (run) => { try { return run()?.error?.code ?? "done"; } catch (error) { return error.code ?? "refused"; } };
        export default async () => ({
          update: {
            process: attempt(() => spawnSync(process.execPath, ["--version"])),
            worker: attempt(() => new Worker("", { eval: true })),
            addon: attempt(() => process.dlopen({ exports: {} }, "addon.node")),
            write: attempt(() => writeFileSync(join(process.env.TMPDIR, "written"), "x")),
            electron: attempt(() => process._linkedBinding("electron_common_shell")) === "done",
            network: await fetch(${JSON.stringify(address)}).then(() => "done", () => "refused"),
          },
        });\n`,
        "utf8",
      );
      const [attempted] = await runMariTransformSandbox({
        workspaceRoot: workspace,
        scriptPath: attemptsScript,
        timestamp: "2026-08-13T00:00:00.000Z",
        tables: [{ name: "items", jsonColumns: [], rows: [{ id: "one" }] }],
      });
      assert.deepEqual((attempted?.results[0]?.value as { update: unknown }).update, {
        process: "ERR_ACCESS_DENIED",
        worker: "ERR_ACCESS_DENIED",
        addon: "ERR_DLOPEN_DISABLED",
        write: "ERR_ACCESS_DENIED",
        electron: false,
        network: "refused",
      });
      assert.equal(requests, 0, "no request of the script's arrived");
      assert.equal((await fetch(address)).status, 200, "a request from outside the sandbox does");
    } finally {
      host.close();
      host.closeAllConnections();
    }

    writeFileSync(join(workspace, ".env"), "MARI_DB_SECRET=must-not-leak\n", "utf8");
    const secretReadScript = join(workspace, "secret-read.mjs");
    writeFileSync(
      secretReadScript,
      'import { readFileSync } from "node:fs";\nconst secret = readFileSync(new URL("./.env", import.meta.url), "utf8");\nexport default () => ({ update: { label: secret } });\n',
      "utf8",
    );
    const secretReadInput = {
      workspaceRoot: workspace,
      scriptPath: secretReadScript,
      timestamp: "2026-08-13T00:00:00.000Z",
      tables: [{ name: "items", jsonColumns: [], rows: [{ id: "one" }] }],
    };
    if (status.backend === "linux-bubblewrap") {
      await runMariTransformSandbox(secretReadInput).then(
        (secretRead) => {
          assert.equal(
            (secretRead[0]?.results[0]?.value as { update?: { label?: string } })?.update?.label,
            "",
            "Linux exposes a harmless empty /dev/null in place of forbidden workspace secrets",
          );
        },
        (error: unknown) => {
          // Some Linux hosts deny access to the masked file instead of exposing an empty device.
          assert.match(String(error), /EACCES: permission denied, open [^\n]*\.env/u);
        },
      );
    } else {
      await assert.rejects(runMariTransformSandbox(secretReadInput), /Transform sandbox exited/u);
    }

    console.log(`Mari DB execution security regression passed with ${status.backend}.`);
  } finally {
    rmSync(workspace, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  }
}

// #11456: Stop ends a transform's process, and nothing its script made is saved. Stop ends a sandboxed process and an
// opted-in one the same way, so a Linux runner without bubblewrap proves it too. Windows has no `ps` to look with.
if (process.platform !== "win32") {
  const workspace = mkdtempSync(join(tmpdir(), "marinara-mari-transform-stop-"));
  const priorEnv = {
    FILE_STORAGE_DIR: process.env.FILE_STORAGE_DIR,
    MARI_DB_ALLOW_UNSAFE_TRANSFORMS: process.env.MARI_DB_ALLOW_UNSAFE_TRANSFORMS,
  };
  process.env.FILE_STORAGE_DIR = join(workspace, "storage");
  if (!status.available) process.env.MARI_DB_ALLOW_UNSAFE_TRANSFORMS = "true";
  const db = await createFileNativeDB();
  try {
    const mari = new MariDbService(db);
    await mari.executeAction({
      action: "character.create",
      characterId: "stopped-transform-character",
      data: { name: "Before" },
      apply: true,
    });
    const rename = (name: string) => `({ update: { data: { ...row.data, name: ${JSON.stringify(name)} } } })`;
    const quickScript = join(workspace, "quick.mjs");
    writeFileSync(quickScript, `export default (row) => ${rename("Renamed")};\n`, "utf8");
    // Without Stop it returns after 10 s, so a Stop that does not reach it fails here instead of holding the file.
    const slowScript = join(workspace, "slow.mjs");
    writeFileSync(
      slowScript,
      `export default async (row) => {
        await new Promise((resolve) => setTimeout(resolve, 10_000));
        return ${rename("Renamed after Stop")};
      };\n`,
      "utf8",
    );
    const transform = (script: string, signal: AbortSignal) =>
      mari.executeCli({ argv: ["db", "transform", "characters", script, "--apply"], cwd: workspace, signal });
    // This file's own transform processes: the runner's flags are on the command line of each.
    const transformProcesses = () =>
      execFileSync("ps", ["-A", "-ww", "-o", "ppid=,command="], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
        .split("\n")
        .filter((line) => Number.parseInt(line, 10) === process.pid && line.includes("--disable-proto=throw")).length;
    const allCharacters = () => db.select().from(characters);
    const journalFiles = () => readdirSync(join(workspace, "storage", "journal"), { recursive: true }).sort();
    const before = {
      journal: journalFiles(),
      rows: await allCharacters(),
      reviews: await mari.getPendingApprovals(),
      history: await mari.getHistory(),
    };
    const assertStopped = async (stop: AbortController, result: Awaited<ReturnType<typeof transform>>) => {
      assert.equal(stop.signal.aborted, true);
      assert.deepEqual(await allCharacters(), before.rows, "every row is as it was");
      assert.deepEqual(await mari.getPendingApprovals(), before.reviews, "there is no change to review");
      assert.deepEqual(await mari.getHistory(), before.history, "and no failed change in her history");
      assert.deepEqual(journalFiles(), before.journal, "nor a file of it in the journal");
      assert.equal(transformProcesses(), 0, "no transform process is left");
      assert.equal(result.ok, false);
      assert.equal(result.error, "This operation was aborted", "the step reads as cancelled");
    };
    await runNamedCases([
      {
        name: "Stop while a transform's script runs ends its process and changes nothing",
        run: async () => {
          const stop = new AbortController();
          const running = transform(slowScript, stop.signal);
          while (transformProcesses() === 0) await new Promise((resolve) => setTimeout(resolve, 20));
          const stoppedAt = performance.now();
          stop.abort();
          const result = await running;
          const took = Math.round(performance.now() - stoppedAt);
          await assertStopped(stop, result);
          assert.ok(took < 5_000, `the transform ends soon after Stop, not after ${took} ms`);
        },
      },
      {
        name: "Stop before a transform starts rejects with the signal's reason and starts no process",
        run: async () => {
          const reason = new Error("stopped before the start");
          await assert.rejects(
            runMariTransformSandbox({
              workspaceRoot: workspace,
              scriptPath: quickScript,
              timestamp: "2026-08-13T00:00:00.000Z",
              tables: [{ name: "items", jsonColumns: [], rows: [{ id: "one" }] }],
              signal: AbortSignal.abort(reason),
            }),
            (error) => error === reason,
          );
          assert.equal(transformProcesses(), 0);
        },
      },
      {
        name: "Stop that arrives with the transform's result: the result is not saved",
        run: async () => {
          // The run stops listening for Stop once it has the script's result. That is the moment this presses it.
          const stop = new AbortController();
          const stopListening = stop.signal.removeEventListener.bind(stop.signal);
          stop.signal.removeEventListener = (...args: Parameters<typeof stopListening>) => {
            stopListening(...args);
            stop.abort();
          };
          await assertStopped(stop, await transform(quickScript, stop.signal));
        },
      },
      {
        name: "Stop while the transform's plan is checked, up to the save: the plan is not saved",
        run: async () => {
          type Step = (...args: unknown[]) => Promise<unknown>;
          const service = mari as unknown as Record<string, Step | undefined>;
          const save = db.transaction;
          for (const name of ["validateTouchedRows", "captureDeletedLorebookEmbeddings", "writeJournal"]) {
            const stop = new AbortController();
            const step = service[name]!;
            service[name] = (...args) => {
              stop.abort();
              return step.apply(mari, args);
            };
            // Storage that is closing refuses a save. A stopped one never asks, so it is no failed change.
            db.transaction = () => Promise.reject(new Error("storage is closing"));
            try {
              await assertStopped(stop, await transform(quickScript, stop.signal));
            } finally {
              delete service[name];
              db.transaction = save;
            }
          }
          // A save waits its turn while another one is open. Stop can arrive during that wait too.
          const stop = new AbortController();
          let endOtherSave = () => {};
          const otherSave = save(() => new Promise<void>((resolve) => (endOtherSave = resolve)));
          db.transaction = (rowsToSave) => {
            const waiting = save(rowsToSave);
            stop.abort();
            endOtherSave();
            return waiting;
          };
          try {
            await assertStopped(stop, await transform(quickScript, stop.signal));
          } finally {
            db.transaction = save;
            endOtherSave();
            await otherSave;
          }
        },
      },
      {
        name: "a transform that is not stopped still saves its rows",
        run: async () => {
          const result = await transform(quickScript, new AbortController().signal);
          assert.equal(result.ok, true, JSON.stringify(result));
          const row = (await allCharacters()).find((entry) => entry.id === "stopped-transform-character");
          assert.equal(JSON.parse(row!.data).name, "Renamed");
        },
      },
    ]);
  } finally {
    await db._fileStore.close();
    for (const [key, value] of Object.entries(priorEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    rmSync(workspace, { recursive: true, force: true });
  }
}
