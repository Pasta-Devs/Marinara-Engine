// @ts-check
// The macOS steps of a Desktop Installers run that signs the app (CONTRIBUTING.md § Signing the macOS app), around the
// two package.mjs calls that sign the app and make its installers. Each command runs in a workflow step of its own, so
// a secret reaches only the step that needs it.
//
// Usage: node macos-signing.mjs <command>
// - keychain [--trial]: makes a temporary keychain with a random password and the certificate from
//   MACOS_CERTIFICATE_P12 (base64) and MACOS_CERTIFICATE_PASSWORD, which must be a Developer ID Application certificate
//   of the team APPLE_TEAM_ID. With --trial, a self-signed certificate made here. The step's outputs are the
//   certificate's hash (identity) and the keychain's path (keychain).
// - sign-dmg <dmg>: signs the disk image with the certificate SIGNING_IDENTITY names, in the keychain CSC_KEYCHAIN.
// - notarize <app or dmg>: sends it to Apple with the App Store Connect key, waits for the answer, prints Apple's log
//   when it refuses, and staples the ticket.
// - check <app> <installers' folder> [--trial]: checks the signature of the app the run built, that the dmg and the
//   zip hold that app, and what stapler and Gatekeeper say. The trial leaves stapler and Gatekeeper out.
// - remove-keychain: deletes the temporary keychain.
//
// The certificate's name holds the account holder's legal name. The keychain command masks it in the log before any
// tool can print it, and nothing here prints it: only the certificate's kind and its team.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import {
  appendFileSync,
  closeSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  readSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, relative } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const BUNDLE_ID = "net.marinaraengine.desktop";
const APP = "Marinara Engine.app";
const DEVELOPER_ID = "Developer ID Application: ";
// Shaped like a real certificate's name, so the log of a trial shows whether the person's name stays out of it.
const TRIAL_TEAM = "TRIAL00000";
const TRIAL_NAME = `${DEVELOPER_ID}Trial Person (${TRIAL_TEAM})`;
const desktop = import.meta.dirname;
const [command, ...rest] = process.argv.slice(2);
const trial = rest.includes("--trial");
const [target = "", folder = ""] = rest.filter((argument) => !argument.startsWith("--"));
const keychain = join(process.env.RUNNER_TEMP ?? tmpdir(), "marinara-signing.keychain-db");
// The certificate, the API key and a mounted dmg, for one command. Only this user can open the folder.
const scratch = mkdtempSync(join(tmpdir(), "marinara-signing-"));

/** @param {string} name */
function env(name) {
  const value = process.env[name];
  assert.ok(value, `${name} is not set`);
  return value;
}

/** @param {string} line */
const say = (line) => console.log(`[signing] ${line}`);

/** @param {string} value */
const mask = (value) => console.log(`::add-mask::${value}`);

/** @param {string} text */
const withoutName = (text) => text.replaceAll(/Developer ID Application: [^"\n]*/gu, "(the certificate)").trim();

/**
 * @param {string} tool
 * @param {string[]} args
 * @param {string} [input]
 */
function run(tool, args, input) {
  const { status, stdout, stderr } = spawnSync(tool, args, { encoding: "utf8", input, maxBuffer: 64 * 1024 * 1024 });
  return { ok: status === 0, stdout: stdout ?? "", stderr: stderr ?? "" };
}

/**
 * Runs a tool that has to succeed. The error leaves the arguments out, because some hold a password.
 * @param {string} problem
 * @param {string} tool
 * @param {string[]} args
 * @param {string} [input]
 */
function must(problem, tool, args, input) {
  const result = run(tool, args, input);
  assert.ok(result.ok, `${problem}. ${withoutName(result.stderr)}`);
  return result;
}

/**
 * Makes a self-signed code signing certificate and has this Mac trust it, because electron-builder signs only with a
 * certificate the system calls valid.
 * @param {string} p12
 * @param {string} password
 */
function makeTrialCertificate(p12, password) {
  assert.ok(process.env.GITHUB_ACTIONS === "true", "--trial changes the Mac's trust settings, so it runs only in CI");
  const [config, key, certificate] = ["trial.cnf", "trial.key", "trial.pem"].map((name) => join(scratch, name));
  writeFileSync(
    config,
    `[req]\ndistinguished_name = name\nx509_extensions = usage\nprompt = no\n[name]\nCN = ${TRIAL_NAME}\n` +
      "[usage]\nbasicConstraints = critical,CA:false\nkeyUsage = critical,digitalSignature\n" +
      "extendedKeyUsage = critical,codeSigning\n",
  );
  // macOS's own openssl writes the .p12 format that security import reads.
  const openssl = "/usr/bin/openssl";
  const request = ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "90", "-config", config];
  must("openssl made no certificate", openssl, [...request, "-keyout", key, "-out", certificate]);
  const pkcs12 = ["pkcs12", "-export", "-inkey", key, "-in", certificate, "-out", p12];
  must("openssl made no .p12 file", openssl, [...pkcs12, "-passout", `pass:${password}`]);
  const trust = ["security", "add-trusted-cert", "-d", "-r", "trustRoot", "-p", "codeSign"];
  const system = "/Library/Keychains/System.keychain";
  must("macOS did not trust the trial's certificate", "sudo", [...trust, "-k", system, certificate]);
}

function makeKeychain() {
  /** @param {string} problem @param {string[]} args */
  const security = (problem, ...args) => must(problem, "security", args).stdout;
  const p12 = join(scratch, "certificate.p12");
  const p12Password = trial ? randomBytes(24).toString("hex") : env("MACOS_CERTIFICATE_PASSWORD");
  if (trial) makeTrialCertificate(p12, p12Password);
  else writeFileSync(p12, Buffer.from(env("MACOS_CERTIFICATE_P12"), "base64"), { mode: 0o600 });

  // Nothing prints it, so the log needs no mask for it either.
  const password = randomBytes(24).toString("hex");
  security("The temporary keychain was not made", "create-keychain", "-p", password, keychain);
  // Without options: the keychain never locks itself, which would stop codesign in the middle of the app.
  security("The keychain's settings were not saved", "set-keychain-settings", keychain);
  security("The temporary keychain did not open", "unlock-keychain", "-p", password, keychain);
  // -x: nothing can export the private key again. -T and the partition list let codesign use it without a question.
  const key = ["-x", "-T", "/usr/bin/codesign"];
  const wrong = "The certificate was not imported (is the password the one of this .p12 file?)";
  security(wrong, "import", p12, "-k", keychain, "-f", "pkcs12", "-P", p12Password, ...key);
  const partitions = ["set-key-partition-list", "-S", "apple-tool:,apple:", "-s", "-k", password, keychain];
  security("codesign got no access to the private key", ...partitions);
  // codesign looks only in the keychains on the user's list. Deleting the keychain takes it off the list again.
  const listed = security("The list of keychains was not read", "list-keychains", "-d", "user");
  const others = [...listed.matchAll(/"([^"\n]+)"/gu)].map(([, path]) => path);
  security("The keychain was not listed", "list-keychains", "-d", "user", "-s", keychain, ...others);

  const all = security("The certificate was not read", "find-identity", "-p", "codesigning", keychain);
  for (const [, name] of all.matchAll(/"([^"\n]+)"/gu)) {
    mask(name);
    // The legal name alone, without the certificate's kind in front of it and the team in brackets behind it.
    mask(name.replace(/^[^:]*: /u, "").replace(/ \([^()]*\)$/u, ""));
  }
  const valid = security("The certificate was not read", "find-identity", "-v", "-p", "codesigning", keychain);
  const identities = [...valid.matchAll(/^\s*\d+\) ([0-9A-F]{40}) "([^"\n]+)"$/gmu)];
  assert.equal(
    identities.length,
    1,
    `The .p12 file must hold one valid code signing certificate with its private key; macOS finds ${identities.length}. ` +
      "None: it expired or was revoked, or it was exported without its key.",
  );
  const [[, identity, name]] = identities;
  const team = trial ? TRIAL_TEAM : env("APPLE_TEAM_ID");
  assert.ok(name.startsWith(DEVELOPER_ID), "The certificate is not a Developer ID Application certificate.");
  assert.ok(name.endsWith(` (${team})`), `The certificate is not one of the team ${team} (APPLE_TEAM_ID).`);
  const pem = security("The certificate was not read", "find-certificate", "-c", name, "-p", keychain);
  const x509 = ["x509", "-noout", "-enddate"];
  const end = must("The certificate was not read", "/usr/bin/openssl", x509, pem).stdout.replace("notAfter=", "");
  const day = new Date(end).toISOString().slice(0, 10);
  if (trial) say("Signing with a self-signed certificate made for this run, which only this runner trusts.");
  else say(`Signing with a Developer ID Application certificate of team ${team}, valid until ${day}.`);
  if (Date.parse(end) - Date.now() < 60 * 86_400_000) {
    console.log(
      `::warning::The Developer ID Application certificate expires on ${day}. How to renew it: CONTRIBUTING.md § Signing the macOS app.`,
    );
  }
  appendFileSync(env("GITHUB_OUTPUT"), `identity=${identity}\nkeychain=${keychain}\n`);
}

function removeKeychain() {
  if (existsSync(keychain)) must("The temporary keychain was not deleted", "security", ["delete-keychain", keychain]);
  assert.ok(!existsSync(keychain), `${keychain} is still there`);
  say("The temporary keychain is gone.");
}

function signDmg() {
  const signer = ["--sign", env("SIGNING_IDENTITY"), "--keychain", env("CSC_KEYCHAIN")];
  const name = basename(target);
  must(`${name} was not signed`, "codesign", [...signer, "--timestamp", "--identifier", `${BUNDLE_ID}.dmg`, target]);
  say(`Signed ${name}.`);
}

async function notarize() {
  const name = basename(target);
  const key = join(scratch, "AuthKey.p8");
  writeFileSync(key, `${env("APP_STORE_CONNECT_PRIVATE_KEY")}\n`, { mode: 0o600 });
  const id = ["--key-id", env("APP_STORE_CONNECT_KEY_ID"), "--issuer", env("APP_STORE_CONNECT_ISSUER_ID")];
  /** @param {string[]} args */
  const notarytool = (...args) => run("xcrun", ["notarytool", ...args, "--key", key, ...id]);
  let upload = target;
  if (name.endsWith(".app")) {
    // Apple takes no folder. This zip is only for the upload.
    upload = join(scratch, `${name}.zip`);
    must(`${name} was not zipped`, "ditto", ["-c", "-k", "--keepParent", target, upload]);
  }
  say(`Sending ${name} to Apple and waiting for the answer.`);
  const answer = notarytool("submit", upload, "--wait", "--timeout", "45m", "--output-format", "json");
  /** @type {{ id?: string, status?: string }} */
  let submission = {};
  try {
    submission = JSON.parse(answer.stdout);
  } catch {
    // Not JSON when it could not sign in or upload. Its words are in the error below.
  }
  assert.ok(submission.id, `Apple took no submission of ${name}. ${withoutName(answer.stderr || answer.stdout)}`);
  say(`Submission ${submission.id} of ${name}: ${submission.status ?? "no answer yet"}.`);
  const log = notarytool("log", submission.id);
  if (submission.status !== "Accepted") {
    if (!log.ok) {
      throw new Error(
        `Apple has not decided on ${name} after 45 minutes. The first submissions of an account can take hours. ` +
          "Start the workflow again later.",
      );
    }
    console.log(withoutName(log.stdout));
    throw new Error(`Apple refused to notarize ${name}. Apple's log is above.`);
  }
  // Apple can accept an app and still warn about it.
  const { issues } = JSON.parse(log.ok ? log.stdout : "{}");
  for (const { path, message } of issues ?? []) console.log(`::warning::Apple about ${path}: ${withoutName(message)}`);
  // The ticket can take a moment to reach the server stapler asks.
  for (let attempt = 1; !run("xcrun", ["stapler", "staple", target]).ok; attempt += 1) {
    assert.ok(attempt < 6, `Apple's ticket was not stapled to ${name}.`);
    await sleep(attempt * 10_000);
  }
  say(`Stapled Apple's ticket to ${name}.`);
}

/**
 * What a signature says. Without the certificate's name, which codesign prints after Authority=.
 * @param {string} path
 */
function signature(path) {
  const { stderr } = must(`${basename(path)} is not signed`, "codesign", ["--display", "--verbose=4", path]);
  /** @param {RegExp} pattern */
  const read = (pattern) => pattern.exec(stderr)?.[1] ?? "";
  return {
    hash: read(/^CDHash=(\w+)$/mu),
    team: read(/^TeamIdentifier=(\w+)$/mu),
    flags: read(/^CodeDirectory .*flags=\w+\(([^)]*)\)/mu).split(","),
    developerId: read(/^(Authority=Developer ID Application: )/mu) !== "",
    timestamp: read(/^Timestamp=(.+)$/mu) !== "",
  };
}

/**
 * The programs and libraries in a bundle: every file that starts as a Mach-O file does.
 * @param {string} at
 * @returns {Generator<string>}
 */
function* machO(at) {
  for (const entry of readdirSync(at, { withFileTypes: true })) {
    const path = join(at, entry.name);
    if (entry.isDirectory()) yield* machO(path);
    if (!entry.isFile()) continue;
    const start = Buffer.alloc(4);
    const file = openSync(path, "r");
    readSync(file, start, 0, 4, 0);
    closeSync(file);
    if (["cffaedfe", "cefaedfe", "cafebabe", "cafebabf"].includes(start.toString("hex"))) yield path;
  }
}

function check() {
  const { version } = JSON.parse(readFileSync(join(desktop, "../package.json"), "utf8"));
  // codesign takes a team only from a certificate Apple issued, so a trial's signature has none.
  const team = trial ? "" : env("APPLE_TEAM_ID");
  /** @param {string} path */
  const verify = (path) =>
    must(`${path}'s signature is broken`, "codesign", ["--verify", "--deep", "--strict", "--all-architectures", path]);
  /** @param {string} path */
  const signedByUs = (path) => {
    const found = signature(path);
    assert.equal(found.team, team, `${path}: the signature's team`);
    assert.ok(found.developerId, `${path}: signed with a Developer ID Application certificate`);
    assert.ok(found.timestamp, `${path}: the signature has Apple's timestamp`);
    const leaf = join(scratch, "leaf");
    must(`${path}: no certificate`, "codesign", ["--display", `--extract-certificates=${leaf}`, path]);
    const used = createHash("sha1")
      .update(readFileSync(`${leaf}0`))
      .digest("hex")
      .toUpperCase();
    assert.equal(used, env("SIGNING_IDENTITY"), `${path}: signed with this run's certificate`);
    return found;
  };
  /** Gatekeeper's answer, and the ticket an offline Mac reads. @param {string} path @param {string[]} kind */
  const acceptedByApple = (path, ...kind) => {
    if (trial) return;
    must(`${basename(path)} has no valid ticket`, "xcrun", ["stapler", "validate", path]);
    const { stderr } = must(`Gatekeeper refuses ${path}`, "spctl", ["--assess", "--verbose", ...kind, path]);
    assert.match(stderr, /^source=Notarized Developer ID$/mu, `Gatekeeper takes ${path} as notarized`);
  };

  /** @param {string} key */
  const plist = (key) => must(`No ${key}`, "plutil", ["-extract", key, "raw", join(target, "Contents/Info.plist")]);
  assert.equal(plist("CFBundleIdentifier").stdout.trim(), BUNDLE_ID, "the app's bundle ID");
  assert.equal(plist("CFBundleShortVersionString").stdout.trim(), version, "the app's version");
  verify(target);
  const built = signedByUs(target);
  const files = [...machO(target)];
  for (const path of files) {
    assert.ok(signedByUs(path).flags.includes("runtime"), `${path}: signed with the hardened runtime`);
  }
  /** @param {string} xml */
  const entitlements = (xml) => must("No plist", "plutil", ["-convert", "json", "-o", "-", "-"], xml).stdout;
  /** @param {string} path */
  const grantedTo = (path) =>
    must("The entitlements were not read", "codesign", ["--display", "--entitlements", "-", "--xml", path]).stdout;
  /** @param {string} file */
  const inFile = (file) => entitlements(readFileSync(join(desktop, file), "utf8"));
  const granted = entitlements(grantedTo(target));
  assert.equal(granted, inFile("entitlements.mac.plist"), "the entitlements");
  // Only the helper that source mode runs may load libraries that others signed.
  const isPluginHelper = (/** @type {string} */ path) => path.includes(" Helper (Plugin).app/");
  assert.equal(files.filter(isPluginHelper).length, 1, "the app has one helper for plug-ins");
  for (const path of files) {
    if (isPluginHelper(path)) {
      assert.equal(entitlements(grantedTo(path)), inFile("entitlements.mac.plugin.plist"), `${path}: the entitlements`);
    } else assert.ok(!grantedTo(path).includes("disable-library-validation"), `${path}: loads only our libraries`);
  }
  acceptedByApple(target, "--type", "execute");
  const signer = trial ? "the trial's certificate" : `a Developer ID Application certificate of team ${team}`;
  say(`The app and the ${files.length} programs and libraries in it are signed with ${signer}, with a timestamp.`);
  say(`Flags: ${built.flags.join(", ")}. Entitlements: ${granted}`);

  // The app's hash covers every file in it through the signature's seal, so the same hash on a sound signature is the
  // same app.
  /** @param {string} path @param {string} container */
  const sameApp = (path, container) => {
    verify(path);
    assert.equal(signature(path).hash, built.hash, `the ${container} holds the app this run built`);
    acceptedByApple(path, "--type", "execute");
  };
  const installer = join(folder, `Marinara-Engine-${version}-macos-${process.arch}`);
  verify(`${installer}.dmg`);
  signedByUs(`${installer}.dmg`);
  acceptedByApple(`${installer}.dmg`, "--type", "open", "--context", "context:primary-signature");
  const volume = join(scratch, "volume");
  mkdirSync(volume);
  const attach = ["attach", "-nobrowse", "-readonly", "-noautoopen", "-mountpoint", volume, `${installer}.dmg`];
  must("The dmg did not open", "hdiutil", attach);
  try {
    sameApp(join(volume, APP), "dmg");
  } finally {
    must("The dmg did not close", "hdiutil", ["detach", "-force", volume]);
  }
  must("The zip did not open", "ditto", ["-x", "-k", `${installer}.zip`, join(scratch, "zip")]);
  sameApp(join(scratch, "zip", APP), "zip");
  say(`The dmg and the zip hold the app this run built (${relative(folder, target)}, CDHash ${built.hash}).`);
  if (!trial) {
    say("Apple's tickets are stapled to the app and the dmg, and Gatekeeper accepts both as notarized.");
    return;
  }
  // The smoke tests prove the entitlements only on a Mac that refuses what the app has none for (package.mjs, signing).
  // A copy gets the same signature twice, with the entitlements and without, so nothing else can explain a difference.
  const copy = join(scratch, APP);
  must("The app was not copied", "cp", ["-Rc", target, copy]);
  /** @param {string[]} withEntitlements */
  const starts = (...withEntitlements) => {
    const adHoc = ["--force", "--sign", "-", "--options", built.flags.join(","), ...withEntitlements, copy];
    must("The copy was not signed", "codesign", adHoc);
    const program = join(copy, "Contents/MacOS/Marinara Engine");
    return spawnSync(program, ["-e", "0"], { env: { ELECTRON_RUN_AS_NODE: "1" } }).status === 0;
  };
  assert.ok(starts("--entitlements", join(desktop, "entitlements.mac.plist")), "The app's copy does not start.");
  assert.ok(!starts(), "This runner starts the app without its entitlements too, so a trial proves nothing here.");
  say("Without its entitlements the app does not start on this runner, so the smoke tests cover them.");
  say("Not checked in a trial: Apple's notarization, the stapled tickets and Gatekeeper.");
}

const commands = { keychain: makeKeychain, "sign-dmg": signDmg, notarize, check, "remove-keychain": removeKeychain };
try {
  assert.ok(command && Object.hasOwn(commands, command), `Unknown command ${command}`);
  await commands[/** @type {keyof typeof commands} */ (command)]();
} catch (error) {
  // An annotation is one line; %0A is a line break in it.
  const message = withoutName(error instanceof Error ? error.message : String(error));
  console.log(`::error::${message.replaceAll("%", "%25").replaceAll("\n", "%0A")}`);
  process.exitCode = 1;
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
