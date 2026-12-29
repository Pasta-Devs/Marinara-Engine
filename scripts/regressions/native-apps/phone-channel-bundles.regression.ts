// The Android app's release channel bundles (mobile/README.md, "Release channels on the phones"): which branch gets
// which channel, the manifest that CI signs, the names the app unpacks, and the page marks that tell the interface which
// channel it was built for. The Java side (ChannelBundles) applies the same rules and only an Android build compiles it.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, createPublicKey, generateKeyPairSync, verify } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  APP_ID,
  bundleManifest,
  channelForBranch,
  isBundleEntry,
  MANIFEST_FORMAT,
} from "../../../mobile/build-channel-bundle.mjs";
import { markPhoneClient } from "../../../mobile/phone-client.mjs";
import { runNamedCases } from "../fixtures/named-cases.js";

const repository = new URL("../../../", import.meta.url);
const channelList = readFileSync(new URL("release-channels.json", repository), "utf8");
const COMMIT = "0123456789abcdef0123456789abcdef01234567";
const manifestOf = (over: object = {}) =>
  bundleManifest({
    channel: "overhaul",
    branch: "ui/kolacheee",
    commit: COMMIT,
    version: "2.5.4",
    storageFormat: 3,
    nativeShell: 1,
    zip: Buffer.from("zip bytes"),
    files: 2,
    unpacked: 9,
    builtAt: "2026-12-29T00:00:00.000Z",
    ...over,
  });

/** The client's build-flags module as it loads in a page that carries `metas`. */
async function flagsWith(metas: Record<string, string>, copy: number) {
  const page = {
    querySelector: (selector: string) => {
      const name = /name="([^"]+)"/u.exec(selector)?.[1] ?? "";
      return name in metas ? { getAttribute: () => metas[name] } : null;
    },
  };
  Object.assign(globalThis, { document: page });
  try {
    return await import(`../../../packages/client/src/lib/build-flags.js?copy=${copy}`);
  } finally {
    Reflect.deleteProperty(globalThis, "document");
  }
}

await runNamedCases([
  {
    name: "staging and the listed branches get bundles, and Latest Stable and unlisted branches none",
    run: () => {
      assert.deepEqual(channelForBranch(channelList, "staging"), {
        id: "staging",
        label: channelForBranch(channelList, "staging")?.label,
      });
      assert.deepEqual(channelForBranch(channelList, "ui/kolacheee"), { id: "overhaul", label: "ui/kolacheee" });
      assert.equal(channelForBranch(channelList, "main"), null);
      assert.equal(channelForBranch(channelList, "some-dev-branch"), null);
      // Staging is a channel even in a list that leaves it out, and a broken list names no other.
      assert.deepEqual(channelForBranch('{"channels":[]}', "staging"), { id: "staging", label: "Staging/UAT" });
      assert.equal(channelForBranch("not json", "ui/kolacheee"), null);
      const odd = JSON.stringify({
        channels: [
          { id: "Bad Id", branch: "x" },
          { id: "stable", branch: "y" },
        ],
      });
      assert.equal(channelForBranch(odd, "x"), null);
      assert.equal(channelForBranch(odd, "y"), null);
    },
  },
  {
    name: "the manifest names the bundle's commit, sizes, hash and the formats the app checks",
    run: () => {
      const manifest = manifestOf();
      assert.deepEqual(manifest, {
        format: MANIFEST_FORMAT,
        app: APP_ID,
        channel: "overhaul",
        branch: "ui/kolacheee",
        commit: COMMIT,
        version: "2.5.4",
        storageFormat: 3,
        nativeShell: 1,
        file: "bundle-0123456789ab.zip",
        size: 9,
        sha256: createHash("sha256").update("zip bytes").digest("hex"),
        files: 2,
        unpacked: 9,
        builtAt: "2026-12-29T00:00:00.000Z",
      });
      assert.throws(() => manifestOf({ channel: "stable" }), /no channel/u);
      assert.throws(() => manifestOf({ commit: "0123456" }), /no full commit/u);
      assert.throws(() => manifestOf({ storageFormat: 0 }), /storage format/u);
      assert.throws(() => manifestOf({ nativeShell: 1.5 }), /native shell/u);
    },
  },
  {
    name: "the native shell number is a whole number the app's build can read",
    run: () => {
      // app/build.gradle reads it into BuildConfig.NATIVE_SHELL, which ChannelBundles compares with the manifest's.
      const shell = JSON.parse(readFileSync(new URL("mobile/native-shell.json", repository), "utf8"));
      assert.deepEqual(Object.keys(shell), ["android"]);
      assert.ok(Number.isSafeInteger(shell.android) && shell.android >= 1);
    },
  },
  {
    name: "only plain names under the core, the interface and the headers file are unpacked",
    run: () => {
      for (const name of ["core/index.html", "core/engine/core.js", "client/index.html", "client-headers.json"])
        assert.equal(isBundleEntry(name), true, name);
      for (const name of [
        "",
        "core",
        "client/",
        "../core/x",
        "core/../../x",
        "core/./x",
        "core//x",
        "/core/x",
        "core\\x",
        "core/x\0",
        "res/raw/channel_bundle_key.txt",
        "classes.dex",
        "client-headers.json/x",
        `core/${"a".repeat(1100)}`,
      ])
        assert.equal(isBundleEntry(name), false, JSON.stringify(name));
    },
  },
  {
    name: "a manifest signed as CI signs it verifies with the key as the app stores it, and a changed one does not",
    run: () => {
      const folder = mkdtempSync(join(tmpdir(), "phone-bundle-sign-"));
      try {
        const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
        writeFileSync(join(folder, "key.pem"), privateKey.export({ type: "pkcs8", format: "pem" }));
        const manifest = Buffer.from(JSON.stringify(manifestOf()));
        writeFileSync(join(folder, "manifest.json"), manifest);
        execFileSync("openssl", ["dgst", "-sha256", "-sign", "key.pem", "-out", "manifest.sig", "manifest.json"], {
          cwd: folder,
        });
        const signature = readFileSync(join(folder, "manifest.sig"));
        // res/raw/channel_bundle_key.txt holds the public key as base64 DER (SubjectPublicKeyInfo).
        const stored = (publicKey.export({ type: "spki", format: "der" }) as Buffer).toString("base64");
        const key = createPublicKey({ key: Buffer.from(stored, "base64"), format: "der", type: "spki" });
        assert.ok(verify("sha256", manifest, key, signature));
        const changed = Buffer.from(manifest.toString().replace('"nativeShell":1', '"nativeShell":2'));
        assert.ok(!verify("sha256", changed, key, signature));
      } finally {
        rmSync(folder, { recursive: true, force: true });
      }
    },
  },
  {
    name: "the page names its app, channel and branch, and refuses a mark that could break out of its meta",
    run: async () => {
      const page = "<html><head><title>x</title></head></html>";
      const marked = markPhoneClient(page, { app: "android", channel: "overhaul", branch: "ui/kolacheee" });
      assert.match(marked, /<meta name="marinara-core" content="phone" \/>/u);
      assert.match(marked, /<meta name="marinara-phone-app" content="android" \/>/u);
      assert.match(marked, /<meta name="marinara-phone-channel" content="overhaul" \/>/u);
      assert.match(marked, /<meta name="marinara-phone-branch" content="ui\/kolacheee" \/>/u);
      // A branch without a channel says nothing: the APK's own interface follows no channel.
      assert.doesNotMatch(markPhoneClient(page, { app: "ios", branch: "staging" }), /marinara-phone-branch/u);
      assert.throws(() => markPhoneClient(page, { channel: 'x" onload="y' }), /no release channel/u);
      assert.throws(() => markPhoneClient(page, { channel: "ok", branch: 'a"b' }), /no branch name/u);

      const flags = await flagsWith(
        {
          "marinara-core": "phone",
          "marinara-phone-app": "android",
          "marinara-phone-channel": "overhaul",
          "marinara-phone-branch": "ui/kolacheee",
        },
        1,
      );
      assert.deepEqual(
        [flags.RUNS_ON_PHONE, flags.PHONE_APP, flags.PHONE_CHANNEL, flags.PHONE_BRANCH],
        [true, "android", "overhaul", "ui/kolacheee"],
      );
      // A computer's page has no phone mark, so the channel marks of a copied page count for nothing.
      const computer = await flagsWith({ "marinara-phone-channel": "overhaul" }, 2);
      assert.deepEqual([computer.RUNS_ON_PHONE, computer.PHONE_APP, computer.PHONE_CHANNEL], [false, null, null]);
    },
  },
  {
    name: "bundles are built on pushes to the channel branches, and only the signing job holds the key",
    run: () => {
      const workflow = readFileSync(new URL(".github/workflows/mobile-channel-bundles.yml", repository), "utf8")
        .replace(/\r\n/gu, "\n")
        .replace(/^\s*#.*\n/gmu, "");
      assert.match(workflow, /^ {2}push:\n {4}branches: \[staging, ui\/kolacheee\]$/mu);
      const jobs = workflow.split(/^ {2}(?=[a-z-]+:\n)/mu).filter((part) => /^\S+:\n {4}/u.test(part));
      const holding = jobs.filter((job) => job.includes("PHONE_BUNDLE_SIGNING_KEY")).map((job) => job.split(":")[0]);
      assert.deepEqual(holding, ["sign"]);
      assert.match(jobs.find((job) => job.startsWith("sign:")) ?? "", /^ {4}environment: phone-bundles$/mu);
    },
  },
]);
