// The saved API keys in the iPhone app (#11270), where iOS encrypts them and their key is in the iPhone's keychain
// (mobile/README.md, "The key to saved API keys"). The whole core runs as the app gets it, with the app's side played
// here by Node's own cipher, which reads and writes what CryptoKit does:
// - the bundle holds no cipher, a saved key is written as the app encrypts it, and the data folder gets no key file;
// - a full backup says that the key to its API keys is not in it;
// - the same data on an iPhone without the key: the Connection says that its key is needed again and what was saved stays,
//   until the person enters the key;
// - while the keychain does not answer, a start changes nothing, no key counts as lost and none is saved.
// SecretKeysTests.swift checks the app's own half.
import assert from "node:assert/strict";
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildWebCore, SHIPPED_FOLDER, writeShippedFiles } from "../../build-web-core.mjs";
import type { HostSecrets } from "../../../packages/server/src/core-entry.ts";
import { MemoryBackend } from "../fixtures/device-files-backend.ts";
import { runNamedCases } from "../fixtures/named-cases.ts";
import { loadPhoneBundle } from "../fixtures/phone-bundle.ts";

type Any = any;
type Entry = typeof import("../../../packages/server/src/core-entry.ts");
type Core = Awaited<ReturnType<Entry["startCore"]>>;

const root = fileURLToPath(new URL("../../../", import.meta.url));
const AdmZip = createRequire(join(root, "packages/server/package.json"))("adm-zip") as new (data: Buffer) => {
  readAsText(name: string): string;
  getEntries(): Array<{ entryName: string }>;
};
const scratch = mkdtempSync(join(tmpdir(), "iphone-saved-keys-"));
process.on("exit", () => rmSync(scratch, { recursive: true, force: true }));

const { text, modules } = await buildWebCore({ root, minify: false, iphone: true });
const manifest = await writeShippedFiles({ root, out: scratch, iphone: true });
const shipped = {
  manifest,
  read: async (path: string) => new Uint8Array(readFileSync(join(scratch, SHIPPED_FOLDER, ...path.split("/")))),
};

/** An iPhone without a network. */
const offline = {
  resolve: (hostname: string) =>
    Promise.reject(Object.assign(new Error(`getaddrinfo EAI_AGAIN ${hostname}`), { code: "EAI_AGAIN" })),
  request: () => Promise.reject(new Error("offline")),
};

/** An iPhone's keychain with one key, and its app's encryption. */
function iPhone() {
  const key = randomBytes(32);
  const phone = {
    /** iOS gives no key before the first unlock after a restart. */
    locked: false,
    /** How often the core asked for a key that this one does not open. */
    refused: 0,
    open(sealed: string): string | null {
      if (phone.locked) throw new Error("the keychain does not answer");
      const [nonce, encrypted, tag] = sealed.split(":").map((part) => Buffer.from(part, "hex"));
      try {
        const cipher = createDecipheriv("aes-256-gcm", key, nonce!).setAuthTag(tag!);
        return Buffer.concat([cipher.update(encrypted!), cipher.final()]).toString("utf8");
      } catch {
        phone.refused += 1;
        return null;
      }
    },
    seal(plaintext: string) {
      if (phone.locked) throw new Error("the keychain does not answer");
      const nonce = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, nonce);
      const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
      return [nonce, encrypted, cipher.getAuthTag()].map((part) => part.toString("hex")).join(":");
    },
    derive(purpose: string) {
      if (phone.locked) throw new Error("the keychain does not answer");
      return new Uint8Array(createHmac("sha256", key).update(purpose).digest());
    },
  };
  return phone satisfies HostSecrets;
}

/** Runs `use` with the core started on `files` and `phone`'s encryption, and closes it. */
async function withCore(files: MemoryBackend, phone: HostSecrets, use: (core: Core) => Promise<void>) {
  const entry = await loadPhoneBundle<Entry>(text);
  entry.provideHostSettings({ LOG_LEVEL: "silent" });
  entry.provideHostHttp(offline as Any);
  entry.provideHostSecrets(phone);
  entry.provideShippedFiles(shipped);
  await entry.openDeviceFiles(files, "/packages/server/data");
  const core = await entry.startCore();
  try {
    await use(core);
  } finally {
    await core.close();
  }
}

async function ask(core: Core, method: string, path: string, body?: unknown) {
  const response = await core.handle(
    new Request(`http://localhost${path}`, {
      method,
      headers: body === undefined ? {} : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
  const bytes = Buffer.from(await response.arrayBuffer());
  const json = response.headers.get("content-type")?.includes("json") ? (JSON.parse(bytes.toString()) as Any) : null;
  return { status: response.status, bytes, json };
}

const API_KEY = "sk-saved-on-this-iphone-1234";
/** The Connection's state in the client's list, its key's last characters, and whether its key is needed again. */
async function connection(core: Core) {
  const { status, json } = await ask(core, "GET", "/api/connection-accounts");
  assert.equal(status, 200, JSON.stringify(json));
  assert.equal(json.length, 1, "one Connection");
  return { id: json[0].id as string, seen: [json[0].state, json[0].apiKeyLast4, json[0].keyLost] };
}
/** Every API key as it lies in the data folder: a Connection's and its Models'. */
const savedKeys = (files: MemoryBackend) =>
  [...files.files]
    .filter(([path]) => /connection.*\.json$/u.test(path))
    .flatMap(([, bytes]) => [
      ...Buffer.from(bytes)
        .toString("utf8")
        .matchAll(/"apiKeyEncrypted":\s*"([^"]+)"/gu),
    ])
    .map((match) => match[1]!);

const mine = iPhone();
const files = new MemoryBackend();

await runNamedCases([
  {
    name: "the iPhone's bundle holds no cipher",
    run: () => {
      assert.deepEqual(
        modules.filter((path: string) => path.includes("@noble/ciphers")),
        [],
      );
    },
  },
  {
    name: "a saved key is written as the app encrypts it, and no key file appears",
    run: async () => {
      await withCore(files, mine, async (core) => {
        const made = await ask(core, "POST", "/api/connections", {
          name: "Saved here",
          provider: "openai",
          apiKey: API_KEY,
          model: "gpt-test",
        });
        assert.equal(made.status, 200, JSON.stringify(made.json));
        assert.deepEqual((await connection(core)).seen, ["ok", "1234", undefined]);
      });
      const saved = savedKeys(files);
      assert.ok(saved.length > 0, "the key is in the data folder");
      assert.deepEqual([...new Set(saved.map((key) => mine.open(key)))], [API_KEY], "and the app's key opens it");
      assert.deepEqual(
        [...files.files.keys()].filter((path) => path.endsWith(".encryption-key")),
        [],
        "the key to it is not",
      );
    },
  },
  {
    name: "a full backup says that the key to its API keys is not in it",
    run: () =>
      withCore(files, mine, async (core) => {
        const backup = await ask(core, "POST", "/api/backup/download", {});
        assert.equal(backup.status, 200, backup.bytes.toString("utf8", 0, 300));
        const zip = new AdmZip(backup.bytes);
        const names = zip.getEntries().map((entry) => entry.entryName);
        assert.ok(!names.some((name) => name.endsWith(".encryption-key")), "no key file");
        const notes = zip.readAsText(names.find((name) => name.endsWith("RESTORE.txt"))!);
        assert.match(notes, /keychain\. On another device, enter the API keys again/u);
        assert.doesNotMatch(notes, /Restore \.encryption-key/u);
      }),
  },
  {
    name: "on an iPhone without the key the Connection asks for it, and what was saved stays until it is entered",
    run: async () => {
      const other = iPhone();
      const moved = new MemoryBackend();
      for (const [path, bytes] of files.files) moved.files.set(path, bytes.slice());
      for (const folder of files.folders) moved.folders.add(folder);
      const before = savedKeys(moved);
      await withCore(moved, other, async (core) => {
        other.refused = 0;
        const { id, seen } = await connection(core);
        assert.deepEqual(seen, ["needs_key", "", true]);
        assert.equal(other.refused, 1, "the list asks for the lost key once, so the log says it once");
        assert.deepEqual(savedKeys(moved), before, "what this iPhone cannot read is left as it is");
        const entered = await ask(core, "PATCH", `/api/connection-accounts/${id}`, { apiKey: API_KEY });
        assert.equal(entered.status, 200, JSON.stringify(entered.json));
        assert.deepEqual((await connection(core)).seen, ["ok", "1234", undefined]);
      });
      assert.deepEqual([...new Set(savedKeys(moved).map((key) => other.open(key)))], [API_KEY]);
    },
  },
  {
    name: "while the keychain does not answer nothing is lost, and nothing is saved",
    run: async () => {
      const before = savedKeys(files);
      mine.locked = true;
      await withCore(files, mine, async (core) => {
        assert.equal((await ask(core, "GET", "/api/connection-accounts")).status, 500, "not a list with lost keys");
        const [model] = (await ask(core, "GET", "/api/connections")).json;
        const another = { apiKey: "sk-another-key" };
        const refused = await ask(core, "PATCH", `/api/connection-accounts/${model.accountId}`, another);
        assert.equal(refused.status, 500, "a key that cannot be encrypted is not taken");
        assert.deepEqual(savedKeys(files), before);
        mine.locked = false;
        assert.deepEqual((await connection(core)).seen, ["ok", "1234", undefined], "it opens again after the unlock");
      });
      assert.deepEqual(savedKeys(files), before);
    },
  },
]);
