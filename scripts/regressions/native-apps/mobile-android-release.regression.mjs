import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runNamedCases } from "../fixtures/named-cases.ts";

// The workflow that signs the Android app's APK with the project's key and attaches it to a release
// (.github/workflows/mobile-android-release.yml, #11548): who gets the key, which build it signs, whose signature
// passes, and what may be replaced on a release. The steps run here as they are in the workflow, with stand-ins for
// apksigner and gh.
const root = fileURLToPath(new URL("../../../", import.meta.url));
const read = (file) => readFileSync(join(root, file), "utf8").replace(/\r\n/gu, "\n");
const workflow = read(".github/workflows/mobile-android-release.yml");

const jobs = new Map(
  workflow
    .slice(workflow.indexOf("\njobs:\n"))
    .split(/\n(?= {2}[a-z]+:\n)/u)
    .slice(1)
    .map((job) => [job.trim().split(":")[0], job]),
);

const cases = [
  {
    name: "only the signing job gets a secret, and it runs no action but GitHub's own for artifacts",
    run: () => {
      assert.deepEqual([...jobs.keys()], ["build", "check", "sign", "verify", "attach"]);
      for (const [name, job] of jobs) assert.equal(job.includes("secrets."), name === "sign", name);
      assert.match(jobs.get("sign"), /\n {4}if: github\.event_name != 'pull_request'\n/u);
      const used = [...jobs.get("sign").matchAll(/uses: ([^@\n]+)/gu)].map(([, action]) => action);
      assert.deepEqual(new Set(used), new Set(["actions/download-artifact", "actions/upload-artifact"]));
    },
  },
  {
    name: "the signing job waits for the checks of the app's content",
    run: () => {
      assert.match(jobs.get("sign"), /\n {4}needs: check\n/u);
      // Each reads the unsigned APK, in the job before the key's and in no other.
      for (const [check, given] of [
        ['aapt2" dump badging', '"$UNSIGNED"'],
        ["node mobile/scripts/check-android-release.mjs", 'debug/app-debug.apk "$UNSIGNED"'],
        ["node mobile/scripts/check-backup-rules.mjs", '"$UNSIGNED"'],
      ]) {
        const where = [...jobs].filter(([, job]) => job.includes(check)).map(([name]) => name);
        assert.deepEqual(where, ["check"], check);
        assert.ok(jobs.get("check").includes(`${check} ${given}`), check);
      }
    },
  },
];

// The steps run on Ubuntu; native Windows does not require their Bash tools.
if (process.platform === "win32") {
  console.log("Skipping the release workflow's Bash steps on Windows; run them on Ubuntu or macOS.");
  await runNamedCases(cases);
  process.exit(0);
}

/** The Bash of one of the workflow's steps. */
function step(name) {
  const lines = workflow.split(`      - name: ${name}\n`)[1]?.split("        run: |\n")[1]?.split("\n");
  assert.ok(lines, `the workflow must have the step "${name}"`);
  const end = lines.findIndex((line) => line.trim() && !line.startsWith("          "));
  const script = lines.slice(0, end === -1 ? undefined : end).map((line) => line.slice(10));
  assert.ok(!script.join("\n").includes("${{"), `${name}: an expression in the script`);
  return script.join("\n");
}
const bash = (script, env, cwd = root) => {
  const result = spawnSync("bash", ["--noprofile", "--norc", "-eo", "pipefail", "-c", script], {
    cwd,
    encoding: "utf8",
    timeout: 30_000,
    env: { ...process.env, ...env },
  });
  return { status: result.status, output: result.stdout + result.stderr };
};

const temp = mkdtempSync(join(tmpdir(), "marinara-android-release-"));
try {
  const tools = join(temp, "sdk/tools");
  mkdirSync(tools, { recursive: true });
  writeFileSync(join(tools, "apksigner"), '#!/bin/sh\nprintf "%s\\n" "$PRINTED"\nexit "${VERIFIES:-0}"\n', {
    mode: 0o755,
  });
  const ours = read("mobile/android/signing-certificate.sha256").trim();
  assert.match(ours, /^[0-9a-f]{64}$/u);
  const signer = (digest, number = 1) =>
    `Signer #${number} certificate DN: CN=Someone\nSigner #${number} certificate SHA-256 digest: ${digest}\n` +
    `Signer #${number} certificate SHA-1 digest: ${"1".repeat(40)}`;
  const checkSigner = (PRINTED, VERIFIES = "0") =>
    bash(step("Check that the project's key signed it"), {
      ANDROID_HOME: join(temp, "sdk"),
      BUILD_TOOLS: "tools",
      SIGNED: "app.apk",
      PRINTED,
      VERIFIES,
    });
  cases.push({
    name: "only an APK with the project's certificate and no other signer passes",
    run: () => {
      assert.equal(checkSigner(signer(ours)).status, 0);
      const other = checkSigner(signer("ab".repeat(32)));
      assert.equal(other.status, 1);
      assert.match(other.output, /::error::Another key signed the APK/u);
      assert.equal(checkSigner(`${signer(ours)}\n${signer("ab".repeat(32), 2)}`).status, 1, "two signers");
      assert.equal(checkSigner("").status, 1, "no certificate");
      assert.equal(checkSigner(signer(ours), "1").status, 1, "a signature that does not verify");
    },
  });

  // Two APKs, as the signing job gets one and gives one back. Signature scheme v2 puts a block between an APK's files
  // and their list, and moves the list's place, which the end of the file names.
  const AdmZip = createRequire(join(root, "packages/server/package.json"))("adm-zip");
  const unsigned = new AdmZip();
  unsigned.addFile("AndroidManifest.xml", Buffer.from("the manifest"));
  unsigned.addFile("classes.dex", Buffer.from("the code"));
  const built = unsigned.toBuffer();
  const signed = (apk) => {
    const list = apk.readUInt32LE(apk.length - 6);
    const block = Buffer.from("APK Sig Block 42".repeat(8));
    const result = Buffer.concat([apk.subarray(0, list), block, apk.subarray(list)]);
    result.writeUInt32LE(list + block.length, result.length - 6);
    return result;
  };
  const changed = (change) => {
    const apk = new AdmZip(built);
    change(apk);
    return apk.toBuffer();
  };
  const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
  const apks = join(temp, "unsigned");
  mkdirSync(apks);
  const UNSIGNED = join(apks, "app-release-unsigned.apk");
  const SIGNED = join(temp, "app-release.apk");
  const onApks = (name, CHECKED, bytes = built) => {
    writeFileSync(SIGNED, bytes);
    return bash(step(name), { RUNNER_TEMP: temp, UNSIGNED, SIGNED, CHECKED });
  };
  cases.push(
    {
      name: "the key signs only the file that the check read",
      run: () => {
        writeFileSync(UNSIGNED, built);
        const GITHUB_OUTPUT = join(temp, "output");
        assert.equal(bash(step("Say which file passed"), { UNSIGNED, GITHUB_OUTPUT }).status, 0);
        assert.equal(readFileSync(GITHUB_OUTPUT, "utf8"), `sha256=${sha256(built)}\n`);
        assert.equal(onApks("Check that this is the checked build", sha256(built)).status, 0);
        assert.notEqual(
          onApks("Check that this is the checked build", sha256(signed(built))).status,
          0,
          "another file",
        );
        assert.notEqual(onApks("Check that this is the checked build", "").status, 0, "no check");
      },
    },
    {
      name: "a signed APK passes only with the checked build's own files",
      run: () => {
        writeFileSync(UNSIGNED, built);
        const compare = (bytes, checked = built) =>
          onApks("Check that signing changed no file", sha256(checked), bytes);
        const same = compare(signed(built));
        assert.equal(same.status, 0, same.output);
        for (const [what, apk] of Object.entries({
          "other code of the same length": changed((one) => one.updateFile("classes.dex", Buffer.from("not code"))),
          "one file more": changed((one) => one.addFile("assets/more.js", Buffer.from("more"))),
          "one file less": changed((one) => one.deleteFile("classes.dex")),
        })) {
          const { status, output } = compare(signed(apk));
          assert.equal(status, 1, what);
          assert.match(output, /::error::The signed APK does not hold the same files/u, what);
        }
        assert.notEqual(compare(Buffer.from("no APK")).status, 0, "a file that is no APK");
        assert.notEqual(compare(signed(built), signed(built)).status, 0, "a build that was not checked");
      },
    },
  );

  // gh: a release that shows up after a few looks and holds the files in $HELD. It records every upload.
  const bin = join(temp, "bin");
  mkdirSync(bin);
  writeFileSync(
    join(bin, "gh"),
    `#!/bin/sh
if [ "$1 $2" = "release view" ]; then
  echo look >> "$CALLS.looks"
  [ "$(wc -l < "$CALLS.looks")" -gt 2 ] || exit 1
  [ "$4" != --json ] || printf '%s' "$HELD"
else
  echo "$*" >> "$CALLS"
fi
`,
    { mode: 0o755 },
  );
  writeFileSync(join(bin, "sleep"), "#!/bin/sh\n", { mode: 0o755 });
  let run = 0;
  const attach = (held, REPLACE) => {
    const RUNNER_TEMP = join(temp, `attach-${(run += 1)}`);
    mkdirSync(join(RUNNER_TEMP, "apk"), { recursive: true });
    writeFileSync(join(RUNNER_TEMP, "apk/marinara-engine-2.6.0-android-app.apk"), "the signed APK");
    const CALLS = join(RUNNER_TEMP, "calls");
    writeFileSync(CALLS, "");
    const result = bash(step("Attach the APK to the release"), {
      PATH: `${bin}:${process.env.PATH}`,
      RUNNER_TEMP,
      CALLS,
      HELD: held.map((name) => `${name}\n`).join(""),
      TAG: "v2.6.0",
      VERSION: "2.6.0",
      REPLACE,
    });
    assert.equal(readFileSync(join(RUNNER_TEMP, "apk/marinara-engine-android-app.apk"), "utf8"), "the signed APK");
    return { ...result, uploads: readFileSync(CALLS, "utf8").trim() };
  };
  // What a release holds beside this app, the Termux APK's two files included.
  const others = [
    "marinara-engine-android.apk",
    "marinara-engine-2.6.0-android-termux-bootstrap.apk",
    "Marinara-Engine-2.6.0.zip",
  ];
  const names = ["marinara-engine-2.6.0-android-app.apk", "marinara-engine-android-app.apk"];
  const upload = `release upload v2.6.0 ${names.join(" ")}`;
  cases.push({
    name: "the APK goes to the release under both names, and an APK that is there stays unless the run replaces it",
    run: () => {
      for (const REPLACE of ["", "false"]) {
        assert.deepEqual(attach(others, REPLACE), { status: 0, output: "", uploads: upload });
        for (const name of names) {
          const { status, output, uploads } = attach([...others, name], REPLACE);
          assert.equal(status, 1);
          assert.ok(
            output.includes(`::error::The release v2.6.0 already has ${name}, so nothing was attached.`),
            output,
          );
          assert.equal(uploads, "");
        }
      }
      assert.deepEqual(attach([...others, ...names], "true"), {
        status: 0,
        output: "",
        uploads: `${upload} --clobber`,
      });
    },
  });
  await runNamedCases(cases);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
