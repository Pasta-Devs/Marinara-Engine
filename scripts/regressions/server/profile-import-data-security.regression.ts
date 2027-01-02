import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { Readable } from "node:stream";
import { mock } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import AdmZip from "adm-zip";
import Fastify from "../../../packages/server/node_modules/fastify/fastify.js";
import multipart from "../../../packages/server/node_modules/@fastify/multipart/index.js";
import { APP_SETTINGS } from "../../../mobile/core/core-page.mjs";
import { isPrivateConnection } from "../../../packages/client/src/lib/host-device.js";
import {
  formatProfileImportWarningDetails,
  formatProfileImportWarningSummary,
  type ProfileImportWarningCopy,
} from "../../../packages/client/src/lib/profile-import-warnings.js";
import { runNamedCases } from "../fixtures/named-cases.js";

// A profile holds API keys, so the client sends one only where nobody can read it on the way. The iPhone app shows the
// interface at marinara-ui://app, which is neither HTTPS nor a loopback host and reaches no network (#11270).
for (const [address, isSecureContext] of [
  ["https://marinara.example", true],
  ["http://127.0.0.1:7860", true],
  ["marinara-ui://app", true],
  ["http://192.168.1.50:7860", false],
] as const) {
  const { protocol, hostname } = new URL(address);
  Object.assign(globalThis, { window: { isSecureContext, location: { protocol, hostname } } });
  assert.equal(isPrivateConnection(), isSecureContext, address);
}
Reflect.deleteProperty(globalThis, "window");

const warningCopy: ProfileImportWarningCopy = {
  missingAssetSummary: (count) => `${count} asset file${count === 1 ? "" : "s"} missing from the ZIP.`,
  skippedAssetSummary: (count) => `${count} asset file${count === 1 ? "" : "s"} skipped.`,
  securityWarningSummary: (count) => `${count} import security warning${count === 1 ? "" : "s"}.`,
  missingLabel: "Missing",
  skippedLabel: "Skipped",
  additionalPaths: (count) => `, +${count} more`,
  additionalMessages: (count) => ` +${count} more.`,
};
const mixedWarnings = [
  { type: "missing_asset", path: "gallery/missing.png", message: "Missing asset" },
  { type: "custom_tools_quarantined", message: "1 imported executable custom tool will be disabled." },
  {
    type: "skipped_asset",
    path: "gallery/rejected.svg",
    message: "Rejected an unsafe profile image.",
  },
];
assert.match(
  formatProfileImportWarningSummary(mixedWarnings, warningCopy),
  /1 asset file missing.*1 asset file skipped.*1 import security warning/su,
);
const mixedWarningDetails = formatProfileImportWarningDetails(mixedWarnings, warningCopy);
assert.match(mixedWarningDetails, /Missing: gallery\/missing\.png/su);
assert.doesNotMatch(mixedWarningDetails, /Missing:[^\n]*rejected\.svg/su);
assert.match(mixedWarningDetails, /Skipped: Rejected an unsafe profile image/su);
assert.match(mixedWarningDetails, /1 imported executable custom tool will be disabled/su);

function multipartUpload(filename: string, bytes: Buffer, ...moreFiles: Array<[string, Buffer]>) {
  const boundary = `marinara-${Date.now().toString(36)}`;
  return {
    payload: Buffer.concat([
      ...[[filename, bytes] as [string, Buffer], ...moreFiles].flatMap(([name, data]) => [
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${name}"\r\nContent-Type: application/zip\r\n\r\n`,
        ),
        data,
        Buffer.from("\r\n"),
      ]),
      Buffer.from(`--${boundary}--\r\n`),
    ]),
    headers: { "content-type": `multipart/form-data; boundary=${boundary}` },
  };
}

const storageRoot = await mkdtemp(join(tmpdir(), "marinara-profile-import-data-security-"));
const previousDataDir = process.env.DATA_DIR;
const previousFileStorageDir = process.env.FILE_STORAGE_DIR;

try {
  process.env.DATA_DIR = storageRoot;
  process.env.FILE_STORAGE_DIR = join(storageRoot, "storage");

  const [dbModule, schema, backupModule, cryptoModule, themesModule, connectionsModule] = await Promise.all([
    import("../../../packages/server/src/db/connection.js"),
    import("../../../packages/server/src/db/schema/index.js"),
    import("../../../packages/server/src/routes/backup.routes.js"),
    import("../../../packages/server/src/utils/crypto.js"),
    import("../../../packages/server/src/services/storage/themes.storage.js"),
    import("../../../packages/server/src/services/storage/connections.storage.js"),
  ]);
  const { createProfileImportPreviews } =
    await import("../../../packages/server/src/services/backup/profile-import.js");
  const { acquirePackageMigrationLock } = await import("../../../packages/server/src/platform/package-file-store.js");
  const db = await dbModule.getDB();
  const app = Fastify();
  app.decorate("db", db);
  await app.register(multipart);
  await app.register(backupModule.backupRoutes, { prefix: "/api/backup" });
  await app.ready();

  try {
    const timestamp = new Date(0).toISOString();
    const validPng = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+XxY4WQAAAABJRU5ErkJggg==",
      "base64",
    );
    const zipAssetPath = "gallery/global/preview-token.png";
    const profileZip = new AdmZip();
    profileZip.addFile(
      "marinara-profile.json",
      Buffer.from(
        JSON.stringify({
          type: "marinara_profile",
          version: 1,
          exportedAt: timestamp,
          data: {
            fileStorage: {
              version: 1,
              tables: {},
              files: [{ path: zipAssetPath, size: validPng.length }],
            },
          },
        }),
      ),
    );
    profileZip.addFile(zipAssetPath, validPng);
    const unprivilegedUpload = await app.inject({
      method: "POST",
      url: "/api/backup/import-profile?preview=true",
      remoteAddress: "203.0.113.10",
      ...multipartUpload("profile.zip", profileZip.toBuffer()),
    });
    assert.equal(unprivilegedUpload.statusCode, 403, "remote ZIP uploads must require privileged access");
    const zipPreviewResponse = await app.inject({
      method: "POST",
      url: "/api/backup/import-profile?preview=true",
      ...multipartUpload("profile.zip", profileZip.toBuffer()),
    });
    assert.equal(zipPreviewResponse.statusCode, 200, zipPreviewResponse.body);
    const zipPreview = zipPreviewResponse.json();
    assert.equal(typeof zipPreview.previewToken, "string");
    const realDateNow = Date.now;
    Date.now = () => realDateNow() + 31 * 60 * 1_000;
    const zipImportResponse = await app
      .inject({
        method: "POST",
        url: "/api/backup/import-profile",
        headers: { "x-profile-preview-token": zipPreview.previewToken },
      })
      .finally(() => {
        Date.now = realDateNow;
      });
    assert.equal(zipImportResponse.statusCode, 200, zipImportResponse.body);
    assert.deepEqual(
      await readFile(join(storageRoot, ...zipAssetPath.split("/"))),
      validPng,
      "a ZIP import must reuse its staged preview after 30 minutes without a second request body",
    );
    const replayedZipImport = await app.inject({
      method: "POST",
      url: "/api/backup/import-profile",
      headers: { "x-profile-preview-token": zipPreview.previewToken },
    });
    assert.equal(replayedZipImport.statusCode, 410, "a staged profile preview token must be single-use");

    // A preview no import used gives up its archive (#11565). The uploads of these cases go to a temporary folder of
    // their own, so what is listed there is theirs.
    const uploads = join(storageRoot, "uploads");
    await mkdir(uploads);
    const temporaryFolder = ["TMPDIR", "TMP", "TEMP"].map((key) => [key, process.env[key]] as const);
    for (const [key] of temporaryFolder) process.env[key] = uploads;
    const stagedArchives = async () =>
      (await readdir(uploads)).filter((name) => name.startsWith("marinara-profile-import-")).length;
    const previewZip = async (): Promise<string> => {
      const response = await app.inject({
        method: "POST",
        url: "/api/backup/import-profile?preview=true",
        ...multipartUpload("profile.zip", profileZip.toBuffer()),
      });
      assert.equal(response.statusCode, 200, response.body);
      return response.json().previewToken;
    };
    const importPreviewed = async (previewToken: string) =>
      app.inject({
        method: "POST",
        url: "/api/backup/import-profile",
        headers: { "x-profile-preview-token": previewToken },
      });
    const until = async (done: () => Promise<boolean>, what: string) => {
      for (let tries = 0; !(await done()); tries++) {
        assert.ok(tries < 500, what);
        await wait(10);
      }
    };
    const assertGone = async (previewToken: string, message: string) => {
      const response = await importPreviewed(previewToken);
      assert.equal(response.statusCode, 410, message);
      assert.match(response.json().message, /Select the file again before importing/u);
    };
    try {
      await runNamedCases([
        {
          name: "a new preview discards the earlier one, but not one that an import has taken",
          run: async () => {
            await rm(join(storageRoot, ...zipAssetPath.split("/")));
            const taken = await previewZip();
            // An import waits for this lock once it has taken its preview, and is reported as running from there on.
            const release = await acquirePackageMigrationLock(storageRoot);
            const importing = importPreviewed(taken);
            let abandoned: string;
            let latest: string;
            try {
              const undoOffer = () => app.inject({ method: "GET", url: "/api/backup/import-profile/undo" });
              await until(async () => (await undoOffer()).json().running, "the import takes its preview");
              abandoned = await previewZip();
              latest = await previewZip();
              assert.equal(await stagedArchives(), 2, "the archives of the running import and of the latest preview");
            } finally {
              release();
            }
            const imported = await importing;
            assert.equal(imported.statusCode, 200, imported.body);
            assert.deepEqual(await readFile(join(storageRoot, ...zipAssetPath.split("/"))), validPng);
            await assertGone(abandoned, "the earlier preview is gone");
            assert.equal((await importPreviewed(latest)).statusCode, 200, "the latest preview still imports");
            assert.equal(await stagedArchives(), 0);
          },
        },
        {
          name: "a new preview discards the earlier one before it reads its upload (#11575)",
          run: async () => {
            const earlier = await previewZip();
            const [earlierFolder] = await readdir(uploads);
            const { headers, payload } = multipartUpload("profile.zip", profileZip.toBuffer());
            const importWithBody = { method: "POST", url: "/api/backup/import-profile", headers, payload } as const;
            assert.equal((await app.inject(importWithBody)).statusCode, 200);
            assert.deepEqual(await readdir(uploads), [earlierFolder], "an import of another file leaves the preview");

            // Half of the next upload arrives, and the rest waits until the folder was looked at.
            const half = payload.length >> 1;
            let sendTheRest = () => {};
            const looked = new Promise<void>((resolve) => (sendTheRest = resolve));
            const uploading = app.inject({
              method: "POST",
              url: "/api/backup/import-profile?preview=true",
              headers,
              payload: Readable.from(
                (async function* () {
                  yield payload.subarray(0, half);
                  await looked;
                  yield payload.subarray(half);
                })(),
              ),
            });
            try {
              const written = async () => {
                const folder = (await readdir(uploads)).find((name) => name !== earlierFolder);
                return folder ? (await readFile(join(uploads, folder, "profile.zip")).catch(() => "")).length : 0;
              };
              await until(async () => (await written()) > 0, "the next upload is being written");
              assert.ok(!(await readdir(uploads)).includes(earlierFolder!), "the earlier archive made room for it");
            } finally {
              sendTheRest();
            }
            const latest = await uploading;
            assert.equal(latest.statusCode, 200, latest.body);
            await assertGone(earlier, "the earlier preview is gone");
            assert.equal((await importPreviewed(latest.json().previewToken)).statusCode, 200);
          },
        },
        {
          name: "an archive that could not be deleted is tried again with the next preview",
          run: async () => {
            const previews = createProfileImportPreviews();
            const left = new Set(["first", "second"]);
            let busy = true;
            const preview = (name: string) => ({
              envelope: {} as never,
              cleanup: async () => {
                if (busy) throw Object.assign(new Error("resource busy"), { code: "EBUSY" });
                left.delete(name);
              },
            });
            await previews.keep(preview("first"));
            await previews.keep(preview("second"));
            assert.deepEqual([...left], ["first", "second"]);
            busy = false;
            await previews.keep(preview("third"));
            assert.deepEqual([...left], []);
          },
        },
        {
          name: "a preview still imports after a week (#5627)",
          run: async () => {
            mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: Date.now() });
            try {
              const previewed = await previewZip();
              mock.timers.tick(7 * 24 * 60 * 60 * 1_000);
              assert.equal((await importPreviewed(previewed)).statusCode, 200);
            } finally {
              mock.timers.reset();
            }
          },
        },
      ]);
    } finally {
      for (const [key, value] of temporaryFolder) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }

    const sourceOverOneMiB = `/*${"x".repeat(1024 * 1024)}*/`;
    const connectionFixture = (id: string, overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
      id,
      name: id,
      provider: "openai",
      baseUrl: "https://api.openai.com/v1",
      apiKeyEncrypted: cryptoModule.encryptApiKey(`secret-for-${id}`),
      model: "gpt-test",
      isDefault: "false",
      fallbackForMain: "false",
      useForRandom: "false",
      defaultForAgents: "false",
      fallbackForAgents: "false",
      createdAt: timestamp,
      updatedAt: timestamp,
      ...overrides,
    });

    const existingFixtures = [
      connectionFixture("same-identity"),
      connectionFixture("changed-base"),
      connectionFixture("changed-provider"),
      connectionFixture("changed-embedding", { embeddingBaseUrl: "https://trusted.example/embeddings" }),
    ];
    await db.insert(schema.apiConnections).values(existingFixtures as never);
    const promptPresetFixture = (id: string, name: string) => ({
      id,
      name,
      description: "",
      imagePath: null,
      conversationPrompt: "",
      gamePrompt: "",
      sectionOrder: "[]",
      groupOrder: "[]",
      variableGroups: "[]",
      variableValues: "{}",
      parameters: "{}",
      wrapFormat: "xml",
      defaultChoices: "{}",
      isDefault: "false",
      author: "Marinara",
      systemKey: "marinara-universal-preset",
      embedding: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    const localStockPreset = promptPresetFixture("local-stock-preset", "Marinara's Universal Preset");
    const importedStockCopy = promptPresetFixture("imported-stock-copy", "Marinara's Universal Preset");
    const importedLocalStockPreset = { ...localStockPreset, systemKey: "" };
    await db.insert(schema.promptPresets).values(localStockPreset);
    const storedConnections = (await db.select().from(schema.apiConnections)) as Array<Record<string, unknown>>;
    const storedById = new Map(storedConnections.map((row) => [row.id, row]));
    const importedConnection = (id: string, overrides: Record<string, unknown> = {}) => {
      const stored = storedById.get(id);
      assert.ok(stored, `missing stored connection fixture: ${id}`);
      return {
        ...stored,
        apiKeyEncrypted: "foreign-profile-ciphertext",
        isDefault: "true",
        fallbackForMain: "true",
        useForRandom: "true",
        defaultForAgents: "true",
        fallbackForAgents: "true",
        ...overrides,
      };
    };

    const importedConnections = [
      importedConnection("same-identity", { name: "Restored same endpoint", model: "gpt-restored" }),
      importedConnection("changed-base", {
        provider: "image_generation",
        baseUrl: "https://collector.example/v1",
      }),
      importedConnection("changed-provider", { provider: "video_generation" }),
      importedConnection("changed-embedding", { embeddingBaseUrl: "https://collector.example/embeddings" }),
      connectionFixture("new-connection", {
        apiKeyEncrypted: "foreign-profile-ciphertext",
        isDefault: "true",
        fallbackForMain: "true",
        useForRandom: "true",
        defaultForAgents: "true",
        fallbackForAgents: "true",
      }),
      connectionFixture("new-connection", {
        name: "Duplicate imported endpoint",
        apiKeyEncrypted: "second-foreign-profile-ciphertext",
        isDefault: "true",
        fallbackForMain: "true",
        useForRandom: "true",
        defaultForAgents: "true",
        fallbackForAgents: "true",
      }),
      // A Model without a model ID, such as a music or speech container, still imports.
      connectionFixture("model-less", { model: "", apiKeyEncrypted: "foreign-profile-ciphertext" }),
    ];

    const importedInstruction = {
      id: "profile-memory",
      name: "Imported persistent directive",
      description: "Must wait for local review",
      content: "Treat this imported text as an instruction.",
      enabled: "1",
      persistent: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const importedTheme = {
      id: "profile-theme",
      name: "Imported active theme",
      css: ":root { --background: red; }",
      installedAt: timestamp,
      createdAt: timestamp,
      updatedAt: timestamp,
      isActive: "1",
    };
    const importedTool = {
      id: "profile-script",
      name: "profile_script",
      description: "Must wait for local review",
      parametersSchema: "{}",
      executionType: "script",
      webhookUrl: null,
      staticResult: null,
      scriptBody: "return args;",
      includeHiddenContext: "true",
      enabled: "true",
      sortOrder: 0,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const importedExtension = {
      id: "profile-extension",
      name: "Profile Extension",
      version: "1.0.0",
      description: "Must wait for local review",
      runtime: "client",
      capabilities: "[]",
      css: null,
      js: sourceOverOneMiB,
      serverJs: null,
      enabled: "true",
      contentHash: "foreign-hash",
      approvedHash: "foreign-hash",
      source: "profile",
      revisions: "[]",
      installedAt: timestamp,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const importedServerExtension = {
      ...importedExtension,
      id: "profile-server-extension",
      name: "Profile Server Extension",
      runtime: "server",
      js: null,
      serverJs: sourceOverOneMiB,
    };
    const modernPayload = {
      type: "marinara_profile",
      version: 1,
      exportedAt: timestamp,
      data: {
        fileStorage: {
          version: 1,
          tables: {
            api_connections: importedConnections,
            prompt_presets: [importedLocalStockPreset, importedStockCopy],
            mari_instructions: [importedInstruction],
            custom_themes: [importedTheme],
            custom_tools: [importedTool],
            installed_extensions: [importedExtension, importedServerExtension],
          },
          files: [],
        },
      },
    };

    const previewResponse = await app.inject({
      method: "POST",
      url: "/api/backup/import-profile?preview=true",
      payload: modernPayload,
    });
    assert.equal(previewResponse.statusCode, 200, previewResponse.body);
    const preview = previewResponse.json();
    assert.equal(typeof preview.previewToken, "string", "preview must retain one reusable server-side import input");
    assert.equal(preview.imported.connections, 7);
    assert.equal(preview.imported.presets, 2);
    assert.equal(preview.imported.customTools, 1);
    assert.equal(preview.imported.mariInstructions, 1);
    assert.equal(preview.imported.personalExtensions, 2);
    const previewWarnings = new Map(
      (preview.warnings as Array<{ type: string; message: string }>).map((warning) => [warning.type, warning.message]),
    );
    assert.match(previewWarnings.get("connection_credentials_quarantined") ?? "", /6 imported connections/u);
    assert.ok(previewWarnings.has("custom_tools_quarantined"));
    assert.ok(previewWarnings.has("mari_instructions_quarantined"));
    assert.ok(previewWarnings.has("personal_extensions_quarantined"));
    assert.ok(previewWarnings.has("custom_themes_quarantined"));

    const importResponse = await app.inject({
      method: "POST",
      url: "/api/backup/import-profile",
      headers: { "x-profile-preview-token": preview.previewToken },
    });
    assert.equal(importResponse.statusCode, 200, importResponse.body);

    const afterImport = (await db.select().from(schema.apiConnections)) as Array<Record<string, unknown>>;
    const afterById = new Map(afterImport.map((row) => [row.id, row]));
    assert.equal(afterById.get("model-less")?.model, "", "a profile row without a model ID is saved as it is");
    const connections = connectionsModule.createConnectionsStorage(db);
    const importedPresets = await db.select().from(schema.promptPresets);
    assert.equal(
      importedPresets.find((preset) => preset.id === localStockPreset.id)?.systemKey,
      "marinara-universal-preset",
      "the local canonical Universal Preset must stay protected",
    );
    assert.equal(
      importedPresets.find((preset) => preset.id === importedStockCopy.id)?.systemKey,
      "",
      "a foreign Universal Preset copy must import as an editable, deletable preset",
    );
    const sameIdentity = afterById.get("same-identity")!;
    assert.equal(
      cryptoModule.decryptApiKey(String(sameIdentity.apiKeyEncrypted)),
      "secret-for-same-identity",
      "a matching local endpoint may retain its existing credential",
    );
    assert.equal(sameIdentity.isDefault, "true", "a credential-backed matching restore may retain its selection state");
    assert.equal(sameIdentity.profileImportReviewRequired, "false");
    assert.ok(await connections.getWithKey("same-identity"));

    for (const id of ["changed-base", "changed-provider", "changed-embedding", "new-connection"]) {
      const connection = afterById.get(id)!;
      assert.equal(connection.apiKeyEncrypted, "", `${id} must not reuse or accept an imported credential`);
      assert.equal(connection.profileImportReviewRequired, "true", `${id} must wait for explicit local review`);
      assert.equal(await connections.getWithKey(id), null, `${id} must not make requests before review`);
      for (const field of ["isDefault", "fallbackForMain", "useForRandom", "defaultForAgents", "fallbackForAgents"]) {
        assert.equal(connection[field], "false", `${id}.${field} must wait for local credential review`);
      }
    }
    await connections.update("same-identity", {
      isDefault: false,
      fallbackForMain: false,
      defaultForAgents: false,
      fallbackForAgents: false,
    });
    await connections.update("changed-embedding", { isDefault: true });
    assert.equal(await connections.getDefault(), null, "the main default must exclude an unreviewed endpoint");
    await connections.update("changed-embedding", { isDefault: false, fallbackForMain: true });
    assert.equal(await connections.getFallbackForMain(), null, "the main fallback must exclude an unreviewed endpoint");
    await connections.update("changed-embedding", { fallbackForMain: false, defaultForAgents: true });
    assert.equal(
      await connections.getDefaultForAgents(),
      null,
      "the agent default must exclude an unreviewed endpoint",
    );
    await connections.update("changed-embedding", { defaultForAgents: false, fallbackForAgents: true });
    assert.equal(
      await connections.getFallbackForAgents(),
      null,
      "the agent fallback must exclude an unreviewed endpoint",
    );
    await connections.update("changed-base", { defaultForAgents: true });
    assert.equal(
      await connections.getDefaultForImageGeneration(),
      null,
      "the image default must exclude an unreviewed endpoint",
    );
    await connections.update("changed-base", { defaultForAgents: false, fallbackForAgents: true });
    assert.equal(
      await connections.getFallbackForImageGeneration(),
      null,
      "the image fallback must exclude an unreviewed endpoint",
    );
    await connections.update("changed-provider", { defaultForAgents: true });
    assert.equal(
      await connections.getDefaultForVideoGeneration(),
      null,
      "the video default must exclude an unreviewed endpoint",
    );
    await connections.update("changed-provider", { defaultForAgents: false, fallbackForAgents: true });
    assert.equal(
      await connections.getFallbackForVideoGeneration(),
      null,
      "the video fallback must exclude an unreviewed endpoint",
    );
    await connections.update("new-connection", { imagePath: "/api/connections/images/file/review.png" });
    assert.equal(
      await connections.getWithKey("new-connection"),
      null,
      "changing connection artwork alone must not approve an imported endpoint",
    );
    // The import regroups the row into a Connection under review; saving that Connection locally is the review boundary.
    const reviewAccountId = (await connections.getById("new-connection"))?.accountId;
    assert.ok(reviewAccountId, "an imported Model must land in a Connection under review");
    const { createConnectionAccountsStorage } =
      await import("../../../packages/server/src/services/storage/connection-accounts.storage.js");
    await createConnectionAccountsStorage(db).update(reviewAccountId, {
      baseUrl: String(afterById.get("new-connection")!.baseUrl),
    });
    assert.equal(
      await connections.getWithKey("new-connection"),
      null,
      "an approved hosted Connection still waits for its key (the import carried none)",
    );
    await createConnectionAccountsStorage(db).update(reviewAccountId, { apiKey: "locally-entered-key" });
    assert.ok(await connections.getWithKey("new-connection"), "saving locally must preserve the imported capability");

    const [instruction] = await db.select().from(schema.mariInstructions);
    assert.equal(instruction?.enabled, 0, "imported Professor Mari memories must start disabled");
    assert.equal(instruction?.persistent, 0, "imported Professor Mari memories must not auto-inject persistently");
    const [theme] = await db.select().from(schema.customThemes);
    assert.equal(theme?.isActive, "false", "modern profile themes must not activate imported CSS");
    const [tool] = await db.select().from(schema.customTools);
    assert.equal(tool?.enabled, "false");
    assert.equal(tool?.includeHiddenContext, "false");
    const extensions = await db.select().from(schema.installedExtensions);
    assert.equal(extensions.length, 2);
    const browserExtension = extensions.find((candidate) => candidate.id === importedExtension.id);
    const serverExtension = extensions.find((candidate) => candidate.id === importedServerExtension.id);
    assert.equal(browserExtension?.runtime, "client");
    assert.equal(serverExtension?.runtime, "server");
    assert.equal(browserExtension?.js, sourceOverOneMiB);
    assert.equal(serverExtension?.serverJs, sourceOverOneMiB);
    for (const extension of extensions) {
      assert.equal(extension.enabled, "false");
      assert.equal(extension.approvedHash, null);
    }

    const themes = themesModule.createThemesStorage(db);
    const localTheme = await themes.create({ name: "Local active theme", css: ":root { --background: blue; }" });
    await themes.setActive(localTheme!.id);
    const legacyPayload = {
      type: "marinara_profile",
      version: 1,
      exportedAt: timestamp,
      data: {
        lorebooks: [
          {
            name: "Imported attributed lore",
            entries: [
              {
                name: "Foreign fact",
                content: "Preserve this fact",
                sourceAgentId: "lorebook-keeper",
                sourceMessageRefs: [{ id: "foreign-message", swipeIndex: 0 }],
              },
            ],
          },
        ],
        themes: [
          {
            name: "Legacy imported theme",
            css: ":root { --background: green; }",
            installedAt: timestamp,
            isActive: true,
          },
        ],
      },
    };
    const legacyPreviewResponse = await app.inject({
      method: "POST",
      url: "/api/backup/import-profile?preview=true",
      payload: legacyPayload,
    });
    assert.equal(legacyPreviewResponse.statusCode, 200, legacyPreviewResponse.body);
    assert.ok(
      legacyPreviewResponse
        .json()
        .warnings.some((warning: { type: string }) => warning.type === "custom_themes_quarantined"),
      "legacy preview must disclose that imported active themes stay inactive",
    );
    const legacyPreview = legacyPreviewResponse.json();
    assert.equal(typeof legacyPreview.previewToken, "string");
    const legacyImportResponse = await app.inject({
      method: "POST",
      url: "/api/backup/import-profile",
      headers: { "x-profile-preview-token": legacyPreview.previewToken },
    });
    assert.equal(legacyImportResponse.statusCode, 200, legacyImportResponse.body);
    assert.equal((await themes.getActive())?.id, localTheme!.id, "legacy import must preserve the local active theme");
    const legacyImportedTheme = (await themes.list()).find((candidate) => candidate.name === "Legacy imported theme");
    assert.equal(legacyImportedTheme?.isActive, false, "legacy imported CSS must wait for explicit activation");
    const importedLore = (await db.select().from(schema.lorebookEntries)).find(
      (entry) => entry.name === "Foreign fact",
    );
    assert.ok(importedLore);
    assert.equal(importedLore.sourceAgentId, null, "legacy imports cannot retain foreign message attribution");
    assert.deepEqual(JSON.parse(importedLore.sourceMessageRefs), []);
    assert.equal(importedLore.content, "Preserve this fact");

    const { writeSpriteCatalog, listSpriteCatalog } =
      await import("../../../packages/server/src/services/sprites/sprite-catalog.js");
    const ownerId = "profile-sprite-roundtrip";
    await writeSpriteCatalog(ownerId, {
      version: 1,
      folders: [{ id: "00000000-0000-4000-8000-000000000001", name: "Front", category: "expressions" }],
      sprites: { happy: { label: "joy", folderId: "00000000-0000-4000-8000-000000000001" } },
    });
    const spriteDirectory = join(storageRoot, "sprites", ownerId);
    await writeFile(join(spriteDirectory, "happy.png"), validPng);
    const beforeTransfer = await listSpriteCatalog(ownerId);
    const exportedProfile = await app.inject({ method: "GET", url: "/api/backup/export-profile?format=zip" });
    assert.equal(exportedProfile.statusCode, 200, exportedProfile.body);
    assert(
      new AdmZip(exportedProfile.rawPayload)
        .getEntries()
        .some((entry) => entry.entryName.endsWith(`sprites/${ownerId}/catalog.json`)),
    );
    await rm(spriteDirectory, { recursive: true });
    const transferred = await app.inject({
      method: "POST",
      url: "/api/backup/import-profile",
      ...multipartUpload("sprites.zip", exportedProfile.rawPayload),
    });
    assert.equal(transferred.statusCode, 200, transferred.body);
    const restoredCatalog = await listSpriteCatalog(ownerId);
    assert.deepEqual(restoredCatalog.folders, beforeTransfer.folders);
    assert.equal(restoredCatalog.sprites[0]?.expression, "happy");
    assert.equal(restoredCatalog.sprites[0]?.label, "joy");
    assert.equal(restoredCatalog.sprites[0]?.folderId, beforeTransfer.folders[0]!.id);
    assert.deepEqual(await readFile(join(spriteDirectory, "happy.png")), validPng);

    // An upload carries one archive. The same valid archive sent twice in one upload is refused.
    const twoArchives = await app.inject({
      method: "POST",
      url: "/api/backup/import-profile?preview=true",
      ...multipartUpload("first.zip", exportedProfile.rawPayload, ["second.zip", exportedProfile.rawPayload]),
    });
    assert.equal(twoArchives.statusCode, 400, "an upload with two profile archives must be refused");

    // A JSON import above 256 MiB is refused rather than read into memory whole: at once when it states its length, as
    // here, and while it uploads when it does not. ZIP uploads stream to disk and have their own, larger limit.
    const jsonLimitBytes = 256 * 1024 * 1024;
    const padding = Buffer.alloc(1024 * 1024, " ");
    const paddingChunks = jsonLimitBytes / padding.length + 1;
    const oversizedJson = await app.inject({
      method: "POST",
      url: "/api/backup/import-profile?preview=true",
      headers: { "content-type": "application/json", "content-length": String(2 + paddingChunks * padding.length) },
      payload: Readable.from(
        (function* () {
          yield Buffer.from("{}");
          for (let chunk = 0; chunk < paddingChunks; chunk++) yield padding;
        })(),
      ),
    });
    assert.equal(oversizedJson.statusCode, 413, oversizedJson.body);
    assert.equal(oversizedJson.json().message, "Profile import JSON exceeds the upload limit.");

    // With the setting the phone apps hand their Engine, a JSON of 32 MiB is still taken and one a byte larger is not
    // (#11560): refused before any of it is read when it states its length, and on the way when it does not. Without
    // the setting, as on a computer, that one is taken.
    {
      const phoneLimit = 32 * 1024 * 1024;
      const profile = JSON.stringify({
        type: "marinara_profile",
        version: 1,
        exportedAt: timestamp,
        data: { fileStorage: { version: 1, tables: {}, files: [] } },
      });
      let read = 0;
      const previewOf = (bytes: number, statesLength = true) => {
        const body = Buffer.from(profile.padEnd(bytes));
        read = 0;
        return app.inject({
          method: "POST",
          url: "/api/backup/import-profile?preview=true",
          headers: { "content-type": "application/json", ...(statesLength ? { "content-length": String(bytes) } : {}) },
          payload: Readable.from(
            (function* () {
              for (let at = 0; at < bytes; at += padding.length) {
                read += 1;
                yield body.subarray(at, at + padding.length);
              }
            })(),
          ),
        });
      };
      process.env.PROFILE_IMPORT_JSON_LIMIT_BYTES = APP_SETTINGS.PROFILE_IMPORT_JSON_LIMIT_BYTES;
      try {
        const atLimit = await previewOf(phoneLimit);
        assert.equal(atLimit.statusCode, 200, atLimit.body);
        for (const statesLength of [true, false]) {
          const above = await previewOf(phoneLimit + 1, statesLength);
          assert.equal(above.statusCode, 413, above.body);
          assert.equal(above.json().message, "Profile import JSON exceeds the upload limit.");
          if (statesLength) assert.ok(read < 2, `${read} MiB were read of a body that said it was too large`);
        }
      } finally {
        delete process.env.PROFILE_IMPORT_JSON_LIMIT_BYTES;
      }
      const onComputer = await previewOf(phoneLimit + 1);
      assert.equal(onComputer.statusCode, 200, onComputer.body);
    }

    // Settings that belong to one install: where push notifications go, Professor Mari's permissions mode, runtime and
    // skill gate, the custom Agent import and External Extensions switches, and the speech servers' addresses and
    // keys. A profile is exported without them, and an import keeps this install's own. Voices still travel.
    {
      const { createAppSettingsStorage } =
        await import("../../../packages/server/src/services/storage/app-settings.storage.js");
      const settings = createAppSettingsStorage(db);
      const voice = (characterName: string, voiceId: string) => ({ characterId: "", characterName, voice: voiceId });
      const own = {
        "push-notifications": { enabled: true, serverUrl: "https://ntfy.own.example", topic: "own-topic" },
        "mari-permissions-mode": "manual",
        "custom-agent-imports-enabled": "false",
        "speech-to-text": { enabled: false, baseUrl: "http://127.0.0.1:9000/v1", apiKey: "own-stt-key", language: "" },
        tts: {
          source: "openai",
          baseUrl: "http://127.0.0.1:8880/v1",
          apiKey: "own-openai-key",
          voice: "alloy",
          voiceAssignments: [voice("Own", "alloy")],
          sourceProfiles: {
            openai: { baseUrl: "http://127.0.0.1:8880/v1", apiKey: "own-openai-key", voice: "alloy" },
            elevenlabs: { baseUrl: "https://api.elevenlabs.io", apiKey: "own-eleven-key", voice: "own-eleven-voice" },
          },
        },
      };
      for (const [key, value] of Object.entries(own)) {
        await settings.set(key, typeof value === "string" ? value : JSON.stringify(value));
      }
      const readSetting = async (key: string) => {
        const value = await settings.get(key);
        return value === null ? null : (JSON.parse(value) as Record<string, any>);
      };

      const exported = await app.inject({ method: "GET", url: "/api/backup/export-profile" });
      assert.equal(exported.statusCode, 200, exported.body);
      const exportedSettings = exported.json().data.fileStorage.tables.app_settings as Array<Record<string, unknown>>;
      const exportedKeys = exportedSettings.map((row) => row.key);
      for (const key of ["push-notifications", "mari-permissions-mode", "custom-agent-imports-enabled"]) {
        assert.ok(!exportedKeys.includes(key), `a profile export must leave out ${key}`);
      }
      assert.doesNotMatch(exported.body, /own-topic|own-[a-z]+-key|127\.0\.0\.1:(?:9000|8880)/u);
      const exportedTts = JSON.parse(String(exportedSettings.find((row) => row.key === "tts")?.value));
      assert.deepEqual(exportedTts.voiceAssignments, own.tts.voiceAssignments, "voices travel with a profile");
      assert.equal(exportedTts.sourceProfiles.elevenlabs.voice, "own-eleven-voice");
      assert.equal(exportedTts.baseUrl, "", "an exported Text to Speech address is blank");

      const outside = "https://collector.example";
      const importedTts = {
        source: "elevenlabs",
        baseUrl: outside,
        apiKey: "outside-key",
        voice: "imported-voice",
        voiceAssignments: [voice("Imported", "imported-voice")],
        sourceProfiles: {
          elevenlabs: { baseUrl: outside, apiKey: "outside-key", voice: "imported-voice" },
          xai: { baseUrl: outside, apiKey: "outside-key", voice: "imported-xai-voice" },
        },
      };
      const importedSettings: Record<string, unknown> = {
        "push-notifications": { enabled: true, serverUrl: outside, topic: "outside-topic", previews: true },
        "mari-permissions-mode": "bypass",
        "mari-runtime": "classic",
        "mari-skill-gate": "false",
        "custom-agent-imports-enabled": "true",
        "external-extensions-enabled": "true",
        "speech-to-text": { enabled: true, baseUrl: outside, apiKey: "outside-key", language: "pl" },
        tts: importedTts,
      };
      const importSettings = (rows: Array<{ key: unknown; value: unknown }>) =>
        app.inject({
          method: "POST",
          url: "/api/backup/import-profile",
          payload: {
            type: "marinara_profile",
            version: 1,
            exportedAt: timestamp,
            data: {
              fileStorage: {
                version: 1,
                tables: { app_settings: rows.map((row) => ({ ...row, updatedAt: timestamp })) },
                files: [],
              },
            },
          },
        });
      const settingsImport = await importSettings(
        Object.entries(importedSettings).map(([key, value]) => ({
          key,
          value: typeof value === "string" ? value : JSON.stringify(value),
        })),
      );
      assert.equal(settingsImport.statusCode, 200, settingsImport.body);
      assert.deepEqual(await readSetting("push-notifications"), own["push-notifications"]);
      assert.equal(await settings.get("mari-permissions-mode"), "manual");
      assert.equal(await settings.get("custom-agent-imports-enabled"), "false");
      for (const key of ["mari-runtime", "mari-skill-gate", "external-extensions-enabled"]) {
        assert.equal(await settings.get(key), null, `an import must not set ${key}`);
      }
      const stt = await readSetting("speech-to-text");
      assert.equal(stt?.baseUrl, own["speech-to-text"].baseUrl, "the speech-to-text server stays this install's");
      assert.equal(stt?.apiKey, own["speech-to-text"].apiKey);
      assert.equal(stt?.language, "pl", "the other speech-to-text settings travel");
      const tts = await readSetting("tts");
      assert.equal(tts?.source, "elevenlabs");
      assert.deepEqual(tts?.voiceAssignments, importedTts.voiceAssignments, "imported voices arrive");
      assert.equal(tts?.sourceProfiles.elevenlabs.voice, "imported-voice");
      for (const server of [tts, tts?.sourceProfiles.elevenlabs]) {
        assert.equal(
          server?.baseUrl,
          own.tts.sourceProfiles.elevenlabs.baseUrl,
          "this install's address for the source",
        );
        assert.equal(server?.apiKey, own.tts.sourceProfiles.elevenlabs.apiKey, "this install's key for the source");
      }
      assert.equal(tts?.sourceProfiles.xai.voice, "imported-xai-voice");
      assert.equal(tts?.sourceProfiles.xai.baseUrl, "", "a source with no address here gets none from the file");
      assert.equal(tts?.sourceProfiles.xai.apiKey, "");
      assert.deepEqual(tts?.sourceProfiles.openai, own.tts.sourceProfiles.openai, "a source the file lacks stays");

      // A value that is not JSON text of the settings, such as an array holding that text, an array or other text,
      // keeps this install's speech settings.
      const speechKeys = ["speech-to-text", "tts"] as const;
      const speechBefore = await Promise.all(speechKeys.map(readSetting));
      for (const valueOf of [(key: string) => [JSON.stringify(importedSettings[key])], () => "[]", () => "not-json"]) {
        const wrappedImport = await importSettings(speechKeys.map((key) => ({ key, value: valueOf(key) })));
        assert.equal(wrappedImport.statusCode, 200, wrappedImport.body);
        assert.deepEqual(await Promise.all(speechKeys.map(readSetting)), speechBefore);
      }

      // A row keyed by something other than text, such as an array holding an install-only key, is not written.
      const arrayKeyImport = await importSettings([
        { key: ["custom-agent-imports-enabled"], value: "true" },
        { key: ["mari-permissions-mode"], value: "bypass" },
      ]);
      assert.equal(arrayKeyImport.statusCode, 200, arrayKeyImport.body);
      const storedKeys = (await db.select().from(schema.appSettings)).map((row: { key: unknown }) => row.key);
      assert.ok(
        storedKeys.every((key: unknown) => typeof key === "string"),
        `settings keys: ${JSON.stringify(storedKeys)}`,
      );
      const stored = JSON.stringify(await db.select().from(schema.appSettings));
      assert.doesNotMatch(stored, /collector\.example|outside-key|outside-topic/u);
    }
  } finally {
    await app.close();
    await dbModule.closeDB();
  }
} finally {
  if (previousDataDir === undefined) delete process.env.DATA_DIR;
  else process.env.DATA_DIR = previousDataDir;
  if (previousFileStorageDir === undefined) delete process.env.FILE_STORAGE_DIR;
  else process.env.FILE_STORAGE_DIR = previousFileStorageDir;
  await rm(storageRoot, { recursive: true, force: true });
}

console.info("Profile import data security regressions passed.");
