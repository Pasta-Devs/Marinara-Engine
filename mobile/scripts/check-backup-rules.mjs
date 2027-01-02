// @ts-check
// What a built APK lets Android copy off the phone (#11270). No npm dependencies. CI runs it on the debug and the
// release APK (.github/workflows/mobile-app.yml).
//
//   node mobile/scripts/check-backup-rules.mjs <apk>... [--aapt2 <path>]
//
// It reads the manifest and the compiled rules out of the APK with aapt2 (from ANDROID_HOME) and compares every rule
// with the list below, so a rule that is taken out, widened, added or limited to some Android versions fails. The rules
// and the reasons are in mobile/android/app/src/main/res/xml/ (data_extraction_rules.xml, backup_rules.xml) and
// res/xml-v28/. What Android does with them is checked on an emulator (emulator-backup.mjs).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { parseArgs } from "node:util";

/** Every place a backup can read, each excluded whole. */
const NOTHING = [
  "root",
  "file",
  "database",
  "sharedpref",
  "external",
  "device_root",
  "device_file",
  "device_database",
  "device_sharedpref",
].map((domain) => `exclude domain=${domain} path=.`);

/** The manifest's attributes about backups. One more, such as a backup agent of the app's own, fails too. */
const ATTRIBUTES = ["allowBackup", "dataExtractionRules", "fullBackupContent"];

/** The rules by attribute and by the Android version they start at ("" is every version without rules of its own). */
const RULES = {
  // Android 12 and later: the data folder in a transfer to another phone, and nothing in a cloud backup or to an iPhone.
  dataExtractionRules: {
    "": [
      "data-extraction-rules",
      ...["cloud-backup", ...NOTHING.map((rule) => `  ${rule}`)],
      ...["device-transfer", "  include domain=file path=engine/data"],
      ...["cross-platform-transfer platform=ios", ...NOTHING.map((rule) => `  ${rule}`)],
    ],
  },
  fullBackupContent: {
    // Android 8.0 and 8.1, which cannot tell a transfer from a cloud backup: nothing.
    "": ["full-backup-content", ...NOTHING],
    // Android 9 to 11: the data folder, only when the phone says it is a transfer.
    v28: ["full-backup-content", "include domain=file path=engine/data requireFlags=deviceToDeviceTransfer"],
  },
};

const { values, positionals: apks } = parseArgs({ allowPositionals: true, options: { aapt2: { type: "string" } } });
if (!apks.length) throw new Error("Usage: check-backup-rules.mjs <apk>... [--aapt2 <path>]");
const aapt2 = values.aapt2 ?? join(process.env.ANDROID_HOME ?? "", "build-tools/36.0.0/aapt2");
/** @param {string[]} args */
const dump = (...args) => execFileSync(aapt2, ["dump", ...args], { encoding: "utf8", maxBuffer: 256e6 });

/** A compiled rules file as lines, one per element, indented by its depth below the rules. @param {string} tree */
function rulesIn(tree) {
  /** @type {string[]} */
  const lines = [];
  for (const line of tree.split("\n")) {
    const element = /^( *)E: (\S+) /.exec(line);
    const attribute = /^ *A: ([^=(]+)(?:\(\w+\))?=(?:"([^"]*)"|(\S+))/.exec(line);
    // aapt2 indents each level by four spaces. The first level under the root gets none here.
    if (element) lines.push("  ".repeat(Math.max(0, element[1].length / 4 - 1)) + element[2]);
    else if (attribute) lines[lines.length - 1] += ` ${attribute[1]}=${attribute[2] ?? attribute[3]}`;
  }
  return lines;
}

for (const apk of apks) {
  const manifest = dump("xmltree", "--file", "AndroidManifest.xml", apk).split("\n");
  const start = manifest.findIndex((line) => /^ *E: application /.test(line));
  /** The application's own attributes, up to its first element. @type {Record<string, string>} */
  const attributes = {};
  for (const line of manifest.slice(start + 1)) {
    const [, name, value] = /^ *A: \S*[:/](\w+)\(\w+\)=(\S+)/.exec(line) ?? [];
    if (!name) break;
    attributes[name] = value;
  }
  assert.deepEqual(
    Object.keys(attributes)
      .filter((name) => /backup|extraction|restore/i.test(name))
      .sort(),
    ATTRIBUTES,
    `${apk}: the manifest's attributes about backups`,
  );
  assert.equal(attributes.allowBackup, "true", `${apk}: android:allowBackup`);

  const resources = dump("resources", apk);
  for (const [attribute, expected] of Object.entries(RULES)) {
    const id = attributes[attribute].replace("@", "");
    // The resource's block: a line per version, "(v28) (file) res/xo.xml type=XML", with the name the build gave it.
    const block = resources.split(new RegExp(`^ *resource ${id} .*\n`, "m"))[1]?.split(/^ *resource /m)[0] ?? "";
    /** @type {Record<string, string[]>} */
    const found = {};
    for (const [, version, file] of block.matchAll(/^ *\((.*?)\) \(file\) (\S+)/gm)) {
      found[version] = rulesIn(dump("xmltree", "--file", file, apk));
    }
    assert.deepEqual(found, expected, `${apk}: the rules of android:${attribute}`);
  }
  console.log(`[backup-rules] ${apk}: only files/engine/data, only in a transfer to another phone, from Android 9`);
}
