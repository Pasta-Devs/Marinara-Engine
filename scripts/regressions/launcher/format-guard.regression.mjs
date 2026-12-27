// #4708 PR 2: the downgrade guard. A build must never be allowed to run
// against data written by a newer storage format — it would show empty chat
// history and could write a conflicting old-format file. These regressions
// drive the REAL scripts:
//   - storage-format.json stays equal to STORAGE_VERSION (a missed bump
//     silently disables the guard),
//   - checkTargetStorageFormat compares the on-disk manifest against the
//     target ref's tracked storage-format.json (absent -> format 2),
//   - the check-target CLI exits 2 with a [BLOCK] message on an incompatible
//     target and 0 on a compatible one,
//   - every launcher (start.sh, start.bat, start-termux.sh) and the in-app
//     updater carry the guard, so a refactor cannot silently drop it,
//   - unshard rebuilds the monolith layout (sorted, deduped), renames shard
//     dirs to .post-unshard-<ts>, rewrites the manifest as format 2, keeps a
//     crashed-migration monolith authoritative, and refuses the ambiguous
//     monolith+shards state without deleting anything.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  checkTargetStorageFormat,
  resolveLauncherStorageDir,
  unshardLauncherStorage,
} from "../../protect-launcher-data.mjs";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

// ── storage-format.json must match STORAGE_VERSION ──

const declaredFormat = JSON.parse(readFileSync(join(repositoryRoot, "storage-format.json"), "utf8")).storageFormat;
const storeSource = readFileSync(join(repositoryRoot, "packages/server/src/db/file-backed-store.ts"), "utf8");
const storeVersion = Number(/const STORAGE_VERSION = (\d+)/.exec(storeSource)?.[1]);
assert.equal(
  declaredFormat,
  storeVersion,
  "storage-format.json must equal STORAGE_VERSION in file-backed-store.ts — a missed bump silently disables the downgrade guard",
);

// ── Every entry point carries the guard (source-level pin) ──

for (const launcherPath of ["start.sh", "start-termux.sh", "start.bat"]) {
  const launcherSource = readFileSync(join(repositoryRoot, launcherPath), "utf8");
  assert.ok(
    launcherSource.includes("protect-launcher-data.mjs") && launcherSource.includes("check-target"),
    `${launcherPath} must run the check-target downgrade guard before applying an update`,
  );
  // A blocked target stays blocked on every launch; snapshotting first would
  // re-copy the whole data directory each time for an update that never runs.
  assert.ok(
    launcherSource.indexOf("check-target") < launcherSource.indexOf("protect-launcher-data.mjs snapshot"),
    `${launcherPath} must run check-target BEFORE the data snapshot`,
  );
  // Exit 2 = real format block, other non-zero = the check itself failed.
  // Both fail safe, but the launcher must distinguish the messages.
  assert.ok(
    /-eq 2|errorlevel 2/.test(launcherSource) && launcherSource.includes("could not verify"),
    `${launcherPath} must honor the check-target exit-code contract (2 = block, other = verification failure)`,
  );
  // The shell launchers run under set -e: a bare check-target invocation
  // would kill the whole launcher on a blocked target instead of skipping
  // the update. The || capture keeps the non-zero status handled.
  if (launcherPath.endsWith(".sh")) {
    assert.ok(
      launcherSource.includes('check-target "$TARGET_HEAD" || CHECK_TARGET_STATUS=$?'),
      `${launcherPath} must capture check-target's status errexit-safely (bare invocation dies under set -e)`,
    );
  }
}
const termuxLauncherSource = readFileSync(join(repositoryRoot, "start-termux.sh"), "utf8");
assert.ok(
  termuxLauncherSource.includes("termux-wake-lock") && termuxLauncherSource.includes("termux-wake-unlock"),
  "the Termux launcher must hold an Android wake lock while the server runs",
);
assert.match(
  termuxLauncherSource,
  /trap release_termux_wake_lock EXIT/u,
  "the Termux launcher must release its wake lock whenever the server exits",
);
// When the Termux launcher rebuilds: after an update changes the version or commit, when the shared or server build
// is missing, and when the client build is incomplete, where it retries once and checks again.
assert.match(termuxLauncherSource, /TERMUX_REBUILD_REQUIRED/u);
for (const buildEntry of ["packages/shared/dist/constants/defaults.js", "packages/server/dist/index.js"]) {
  assert.ok(
    termuxLauncherSource.includes(`if [ ! -f "${buildEntry}" ]; then`),
    `Termux must rebuild when ${buildEntry} is missing`,
  );
}
const termuxClientBuildBlock = termuxLauncherSource
  .split("if ! node scripts/check-client-build.mjs; then\n")[1]
  ?.split("\nfi")[0];
assert.ok(termuxClientBuildBlock, "Termux must handle an incomplete client build");
assert.equal(
  termuxClientBuildBlock.match(/build_termux_client/gu)?.length,
  2,
  "Initial build and retry must use the bounded build heap",
);
assert.match(
  termuxClientBuildBlock,
  /    node scripts\/check-client-build\.mjs$/u,
  "Termux must rebuild and recheck incomplete client assets, including a missing index",
);
assert.match(
  termuxLauncherSource.split("build_termux_client() (")[1]?.split("\n)")[0] ?? "",
  /MARINARA_LOW_MEMORY_BUILD=1 run_pnpm --filter @marinara-engine\/client build/u,
  "Termux must build the client as a low-memory build",
);
assert.doesNotMatch(
  termuxLauncherSource,
  /--max-old-space-size=2048/u,
  "the Termux launcher must not restore a flat 2 GB heap literal; RAM-justified computed grants come from resolve_default_node_heap_mb",
);
assert.match(
  termuxLauncherSource,
  /if ! has_explicit_node_heap_limit; then[\s\S]*resolve_default_node_heap_mb[\s\S]*NODE_OPTIONS="\$\{NODE_OPTIONS:\+\$\{NODE_OPTIONS\} \}--max-old-space-size=\$\{MARINARA_TERMUX_HEAP_MB\}"/u,
  "an explicit NODE_OPTIONS heap limit must override the adaptive mobile default",
);
const heapSetupStart = termuxLauncherSource.indexOf("has_explicit_node_heap_limit() {");
const heapSetupEnd = termuxLauncherSource.indexOf("\nload_launcher_setting()", heapSetupStart);
assert.ok(heapSetupStart >= 0 && heapSetupEnd >= 0, "the Termux heap helpers must be present");
const heapHelpersSource = termuxLauncherSource.slice(heapSetupStart, heapSetupEnd);
const probeHeapHelpers = (script, nodeOptions = "", chatLimit) => {
  const probe = spawnSync("bash", ["-c", `${heapHelpersSource}\n${script}`], {
    cwd: repositoryRoot,
    encoding: "utf8",
    env: { ...process.env, NODE_OPTIONS: nodeOptions, MARINARA_MAX_RESIDENT_CHATS: chatLimit },
  });
  assert.equal(probe.status, 0, probe.stderr);
  return probe.stdout;
};
probeHeapHelpers("has_explicit_node_heap_limit", "--max-old-space-size=512");
probeHeapHelpers("! has_explicit_node_heap_limit", "--trace-warnings");
assert.equal(probeHeapHelpers("resolve_default_node_heap_mb 0 8388608"), "1024");
assert.equal(probeHeapHelpers("resolve_default_node_heap_mb 524288 8388608"), "1536");
assert.equal(probeHeapHelpers("resolve_default_node_heap_mb 1153434 8388608"), "2048");
assert.equal(probeHeapHelpers("resolve_default_node_heap_mb 1153434 4194304"), "1024");
assert.equal(probeHeapHelpers("resolve_default_node_heap_mb 1153434 3145728"), "1024");
assert.equal(probeHeapHelpers("resolve_default_node_heap_mb 1153434 0"), "1536");
// The client build sets its own heap (termux-client-build.regression.mjs pins it).
// The launcher only marks a heap the user chose, which the build keeps, and the
// build helper never changes the server's limit. Execute the real setup block.
const heapSetupBlockStart = termuxLauncherSource.indexOf("if ! has_explicit_node_heap_limit; then");
const heapSetupBlockEnd = termuxLauncherSource.indexOf("\nAUTO_UPDATE_ENABLED_NORMALIZED=", heapSetupBlockStart);
assert.ok(heapSetupBlockStart >= 0 && heapSetupBlockEnd >= 0, "the Termux heap setup block must be present");
const probeHeapSetup = (nodeOptions, chatLimit) =>
  probeHeapHelpers(
    `
    DATA_DIR=/nonexistent-marinara-heap-probe
    ${termuxLauncherSource.slice(heapSetupBlockStart, heapSetupBlockEnd)}
    run_pnpm() { :; }
    build_termux_client
    printf '\\n%s|' "$NODE_OPTIONS"
    node -p '[process.env.MARINARA_EXPLICIT_NODE_HEAP ?? "", process.env.MARINARA_MAX_RESIDENT_CHATS ?? "unset"].join("|")'
  `,
    nodeOptions,
    chatLimit,
  )
    .trim()
    .split("\n")
    .at(-1);
assert.equal(
  probeHeapSetup("--trace-warnings"),
  "--trace-warnings --max-old-space-size=1024||unset",
  "leave the chat limit unset for idle release and keep the automatic server heap after the client build",
);
assert.equal(
  probeHeapSetup("--max-old-space-size=1280 --trace-warnings", "0"),
  "--max-old-space-size=1280 --trace-warnings|1|0",
  "preserve an explicit heap and a chat limit of zero",
);
const wakeLockTrapIndex = termuxLauncherSource.search(/^[ \t]*trap release_termux_wake_lock EXIT[ \t]*$/mu);
const wakeLockAcquireIndex = termuxLauncherSource.search(/^[ \t]*if[ \t]+termux-wake-lock\b[^\n]*;[ \t]*then[ \t]*$/mu);
const serverStartIndex = termuxLauncherSource.lastIndexOf("node ../../scripts/run-server.mjs dist/index.js");
const persistentLogIndex = termuxLauncherSource.indexOf('exec > >(tee -a "$MARINARA_TERMUX_LOG_FILE") 2>&1');
const dependencySetupIndex = termuxLauncherSource.indexOf("resolve_pnpm_runner || exit 1");
assert.ok(
  wakeLockTrapIndex >= 0 && wakeLockAcquireIndex >= 0 && wakeLockTrapIndex < wakeLockAcquireIndex,
  "the Termux launcher must register wake-lock cleanup before acquiring the lock",
);
assert.ok(
  wakeLockAcquireIndex >= 0 && serverStartIndex >= 0 && wakeLockAcquireIndex < serverStartIndex,
  "the Termux launcher must acquire its wake lock before starting the server",
);
assert.doesNotMatch(
  termuxLauncherSource,
  /exec node (?:\.\.\/\.\.\/scripts\/run-server\.mjs )?dist\/index\.js/u,
  "the Termux launcher must retain its shell so the EXIT cleanup trap can run",
);
assert.match(
  termuxLauncherSource,
  /MARINARA_TERMUX_LOG_DIR="\$HOME\/\.marinara-engine\/logs"[\s\S]{0,1600}exec > >\(tee -a "\$MARINARA_TERMUX_LOG_FILE"\) 2>&1/u,
  "the Termux launcher must preserve complete launcher and server output in a durable per-run log",
);
assert.match(
  termuxLauncherSource,
  /if chmod 700 "\$MARINARA_TERMUX_LOG_DIR"[\s\S]{0,900}chmod 600 "\$MARINARA_TERMUX_LOG_FILE"[\s\S]{0,500}Could not restrict permissions/u,
  "the Termux launcher must not persist logs unless their directory and file permissions are restricted",
);
assert.ok(
  persistentLogIndex >= 0 && dependencySetupIndex >= 0 && persistentLogIndex < dependencySetupIndex,
  "the Termux launcher must start persistent logging before dependency setup, updates, and builds",
);
assert.match(
  termuxLauncherSource,
  /node \.\.\/\.\.\/scripts\/run-server\.mjs dist\/index\.js "\$\{BROWSER_ARGS\[@\]\}"\s+MARINARA_SERVER_STATUS=\$\?[\s\S]{0,900}exit "\$MARINARA_SERVER_STATUS"/u,
  "the Termux launcher must preserve the server process exit status",
);
assert.match(
  termuxLauncherSource,
  /MARINARA_TERMUX_LOG_TEE_PID=\$![\s\S]{0,40000}exec 1>&3 2>&4 3>&- 4>&-[\s\S]{0,200}wait "\$MARINARA_TERMUX_LOG_TEE_PID"[\s\S]{0,300}Persistent Termux logging failed with status \$MARINARA_TERMUX_LOG_TEE_STATUS/u,
  "the Termux launcher must flush and report tee failures without replacing the server status",
);
assert.match(
  termuxLauncherSource,
  /if \[ "\$MARINARA_SERVER_STATUS" -ne 0 \]; then[\s\S]{0,160}server exited with status \$MARINARA_SERVER_STATUS/u,
  "the Termux launcher must record a nonzero server exit status",
);
const installerSource = readFileSync(join(repositoryRoot, "win/installer/install.bat"), "utf8");
assert.ok(
  installerSource.includes("check-target") && installerSource.includes("if errorlevel 2"),
  "install.bat must carry the downgrade guard on its update-over-existing-install path, blocking only on exit code 2 " +
    "(exit 1 can come from an older checkout whose script predates the subcommand, and must not break upgrades)",
);
assert.ok(
  installerSource.includes("Could not verify"),
  "install.bat must surface a distinguishable warning (not silence, not a block) when the format check itself fails",
);
// The .exe installer takes the same path when it updates an existing install (#10015): an older
// installer re-run over newer data must stop before its checkout, not after.
const nsisSource = readFileSync(join(repositoryRoot, "win/installer/installer.nsi"), "utf8");
const nsisGuard = nsisSource.indexOf("protect-launcher-data.mjs check-target $3");
assert.ok(nsisGuard >= 0, "installer.nsi must run the check-target downgrade guard on the release commit");
assert.ok(
  nsisGuard < nsisSource.indexOf("nsExec::ExecToLog 'git checkout $3'"),
  "installer.nsi must run check-target BEFORE it checks out the release",
);
assert.match(
  nsisSource.slice(nsisGuard, nsisSource.indexOf("nsExec::ExecToLog 'git checkout $3'")),
  /\$\{If\} \$0 == 2[\s\S]*Abort[\s\S]*\$\{ElseIf\} \$0 != 0[\s\S]*Could not verify/u,
  "installer.nsi must block only on exit code 2 and warn (not block) when the check itself fails",
);
for (const dockerfile of ["Dockerfile", "Dockerfile.lite"]) {
  const dockerfileSource = readFileSync(join(repositoryRoot, dockerfile), "utf8");
  assert.ok(
    dockerfileSource.includes("COPY scripts/protect-launcher-data.mjs"),
    `${dockerfile} must ship protect-launcher-data.mjs — docs/TROUBLESHOOTING.md tells Docker users to run unshard in a one-off container`,
  );
}
const updateCheckoutSource = readFileSync(
  join(repositoryRoot, "packages/server/src/platform/update-checkout.ts"),
  "utf8",
);
for (const pinnedFragment of ["checkTargetStorageFormat", ":storage-format.json", "targetFormat >= onDiskFormat"]) {
  assert.ok(
    updateCheckoutSource.includes(pinnedFragment),
    `platform/update-checkout.ts must keep its twin of the launcher guard (missing: ${pinnedFragment}) — the server cannot import scripts/protect-launcher-data.mjs`,
  );
}
const launcherGuardSource = readFileSync(join(repositoryRoot, "scripts/protect-launcher-data.mjs"), "utf8");
for (const pinnedFragment of [":storage-format.json", "targetFormat >= onDiskFormat"]) {
  assert.ok(
    launcherGuardSource.includes(pinnedFragment),
    `protect-launcher-data.mjs guard drifted from its platform/update-checkout.ts twin (missing: ${pinnedFragment})`,
  );
}
// The unshard command keeps private copies of the store's shard constants (it
// must run offline and cannot import server code). Pin them against the store
// source so a rename or a new sharded table cannot silently desynchronize them.
const parseTableList = (source, constantName, label) => {
  // Tolerant of whitespace, newlines, and trailing annotations (`as const`):
  // lazy-match through the array's own closing bracket only — table names
  // cannot contain `]`, so the first `]` always ends the literal.
  const raw = new RegExp(`const ${constantName}[\\s\\S]*?=\\s*\\[([\\s\\S]*?)\\]`).exec(source)?.[1];
  assert.ok(raw, `could not find ${constantName} in ${label}`);
  return raw
    .split(",")
    .map((entry) =>
      entry
        .replace(/\/\/[^\n]*/g, "")
        .trim()
        .replace(/^["']|["']$/g, ""),
    )
    .filter(Boolean);
};
const launcherShardedTables = parseTableList(launcherGuardSource, "SHARDED_TABLES", "protect-launcher-data.mjs");
assert.deepEqual(
  launcherShardedTables,
  // BUILT_IN_FILE_BACKED_TABLES, not the widened FILE_BACKED_TABLES the store
  // exports: capability packages register their own tables into that list at
  // runtime, and an offline downgrade script can never know them.
  parseTableList(
    readFileSync(join(repositoryRoot, "packages/server/src/db/file-table-rows.ts"), "utf8"),
    "BUILT_IN_FILE_BACKED_TABLES",
    "file-table-rows.ts",
  ),
  "unshard's SHARDED_TABLES copy must match the store's — a new sharded table the script does not fold back " +
    "into a monolith would silently vanish for the downgraded build",
);
const parseStringMap = (source, constantName) => {
  const raw = new RegExp(`const ${constantName}\\s*=\\s*\\{([^}]*)\\}`).exec(source)?.[1];
  assert.ok(raw, `could not find ${constantName}`);
  return Object.fromEntries(
    [...raw.matchAll(/([A-Za-z0-9_]+)\s*:\s*["']([^"']+)["']/gu)].map((match) => [match[1], match[2]]),
  );
};
const schemaPrimaryKeys = {};
const schemaDir = join(repositoryRoot, "packages/server/src/db/schema");
// The format-11 persona tables (#10015, retired in format 12) are defined beside the schema, not in it.
const schemaFiles = [
  ...readdirSync(schemaDir)
    .filter((name) => name.endsWith(".ts"))
    .map((name) => join(schemaDir, name)),
  join(repositoryRoot, "packages/server/src/db/legacy-persona-tables.ts"),
];
for (const schemaFile of schemaFiles) {
  const filename = schemaFile;
  const source = readFileSync(schemaFile, "utf8");
  const tables = [...source.matchAll(/fileTable\(\s*["']([^"']+)["']\s*,/gu)];
  for (const [index, tableMatch] of tables.entries()) {
    const block = source.slice(tableMatch.index, tables[index + 1]?.index ?? source.length);
    const primaryKey = /^\s*([A-Za-z0-9_]+)\s*:[^\n]*\.primaryKey\(\)/mu.exec(block)?.[1];
    assert.ok(primaryKey, `${tableMatch[1]} must declare a primary key in ${filename}`);
    schemaPrimaryKeys[tableMatch[1]] = primaryKey;
  }
}
const nonIdPrimaryKeys = Object.fromEntries(
  launcherShardedTables.flatMap((table) => {
    const primaryKey = schemaPrimaryKeys[table];
    assert.ok(primaryKey, `could not resolve ${table}'s primary key from the file-table schema`);
    return primaryKey === "id" ? [] : [[table, primaryKey]];
  }),
);
assert.deepEqual(
  parseStringMap(launcherGuardSource, "PRIMARY_KEY_COLUMNS"),
  nonIdPrimaryKeys,
  "unshard's PRIMARY_KEY_COLUMNS must list every sharded table whose schema primary key is not id",
);
assert.ok(
  readFileSync(join(repositoryRoot, "packages/server/src/platform/file-table-disk.ts"), "utf8").includes(
    'SHARD_MIGRATION_SENTINEL = ".migrating"',
  ) && launcherGuardSource.includes('".migrating"'),
  "unshard's migration-sentinel literal must match the store's SHARD_MIGRATION_SENTINEL",
);

// ── checkTargetStorageFormat against a real git fixture ──

function gitFixtureRepo() {
  const repo = mkdtempSync(join(tmpdir(), "marinara-format-guard-"));
  const git = (...args) =>
    execFileSync("git", args, { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  git("init", "--quiet");
  git("config", "user.email", "regression@example.invalid");
  git("config", "user.name", "Format Guard Regression");
  writeFileSync(join(repo, "README.md"), "fixture\n");
  git("add", "README.md");
  git("commit", "--quiet", "-m", "pre-sharding build (no storage-format.json)");
  const preShardingRef = git("rev-parse", "HEAD").trim();
  writeFileSync(join(repo, "storage-format.json"), `${JSON.stringify({ storageFormat: 3 })}\n`);
  git("add", "storage-format.json");
  git("commit", "--quiet", "-m", "sharded build (format 3)");
  const shardedRef = git("rev-parse", "HEAD").trim();
  const formats = [];
  for (const storageFormat of [7, 8]) {
    writeFileSync(join(repo, "storage-format.json"), `${JSON.stringify({ storageFormat })}\n`);
    git("add", "storage-format.json");
    git("commit", "--quiet", "-m", `storage format ${storageFormat}`);
    formats.push(git("rev-parse", "HEAD").trim());
  }
  return { repo, preShardingRef, shardedRef, formatSevenRef: formats[0], formatEightRef: formats[1] };
}

function storageFixture(manifestVersion) {
  const dir = mkdtempSync(join(tmpdir(), "marinara-format-storage-"));
  if (manifestVersion !== null) {
    writeFileSync(
      join(dir, "manifest.json"),
      JSON.stringify({
        version: manifestVersion,
        savedAt: "2026-08-08T00:00:00.000Z",
        backend: "file-native",
        tables: {},
      }),
    );
  }
  return dir;
}

{
  const { repo, preShardingRef, shardedRef, formatSevenRef, formatEightRef } = gitFixtureRepo();
  const formatThreeData = storageFixture(3);
  const formatTwoData = storageFixture(2);
  const freshData = storageFixture(null);
  const formatEightData = storageFixture(8);
  const formatNineData = storageFixture(9);
  const envFor = (dir) => ({ FILE_STORAGE_DIR: dir });
  try {
    assert.deepEqual(
      await checkTargetStorageFormat({ root: repo, env: envFor(formatNineData), targetRef: formatEightRef }),
      { compatible: false, verified: true, onDiskFormat: 9, targetFormat: 8 },
      "account-backed model data must refuse a format-8 build that would discard account links",
    );
    assert.deepEqual(
      await checkTargetStorageFormat({ root: repo, env: envFor(formatEightData), targetRef: formatSevenRef }),
      { compatible: false, verified: true, onDiskFormat: 8, targetFormat: 7 },
      "the actual target guard rejects new MMD data on a released format-7 build",
    );
    assert.equal(
      (await checkTargetStorageFormat({ root: repo, env: envFor(formatEightData), targetRef: formatEightRef }))
        .compatible,
      true,
      "format-8 data remains usable on the current format",
    );
    const blocked = await checkTargetStorageFormat({
      root: repo,
      env: envFor(formatThreeData),
      targetRef: preShardingRef,
    });
    assert.deepEqual(
      blocked,
      { compatible: false, verified: true, onDiskFormat: 3, targetFormat: 2 },
      "format-3 data must refuse a target ref that CONFIRMS storage-format.json absent (-> 2)",
    );
    const allowed = await checkTargetStorageFormat({ root: repo, env: envFor(formatThreeData), targetRef: shardedRef });
    assert.equal(allowed.compatible, true, "format-3 data accepts a format-3 target");
    const upgrade = await checkTargetStorageFormat({ root: repo, env: envFor(formatTwoData), targetRef: shardedRef });
    assert.equal(upgrade.compatible, true, "format-2 data accepts a NEWER target (upgrades are always allowed)");
    const sideways = await checkTargetStorageFormat({
      root: repo,
      env: envFor(formatTwoData),
      targetRef: preShardingRef,
    });
    assert.equal(sideways.compatible, true, "format-2 data accepts a format-2 target");
    const fresh = await checkTargetStorageFormat({ root: repo, env: envFor(freshData), targetRef: preShardingRef });
    assert.deepEqual(
      fresh,
      { compatible: true, verified: true, onDiskFormat: null, targetFormat: null },
      "no manifest means nothing to protect — never block a fresh install",
    );
    // A git failure (bad ref, lock, timeout) is NOT the same as a confirmed
    // absence: it must come back unverified, never as a fake format-2 that
    // would misreport a downgrade block.
    const unverified = await checkTargetStorageFormat({
      root: repo,
      env: envFor(formatThreeData),
      targetRef: "0000000000000000000000000000000000000000",
    });
    assert.deepEqual(
      unverified,
      { compatible: false, verified: false, onDiskFormat: 3, targetFormat: null },
      "an unreadable target ref is unverified, not misread as a pre-sharding build",
    );
    // A backup-only manifest still declares the on-disk format: guard state
    // must never fall open because a crash took the primary with it.
    const bakOnlyData = mkdtempSync(join(tmpdir(), "marinara-format-bakonly-"));
    try {
      writeFileSync(
        join(bakOnlyData, "manifest.json.bak"),
        JSON.stringify({ version: 3, savedAt: "2026-08-08T00:00:00.000Z", backend: "file-native", tables: {} }),
      );
      const bakOnly = await checkTargetStorageFormat({
        root: repo,
        env: envFor(bakOnlyData),
        targetRef: preShardingRef,
      });
      assert.deepEqual(
        bakOnly,
        { compatible: false, verified: true, onDiskFormat: 3, targetFormat: 2 },
        "a manifest surviving only as .bak still blocks the downgrade",
      );
    } finally {
      rmSync(bakOnlyData, { recursive: true, force: true });
    }
    // A ref that LISTS storage-format.json but cannot read it (missing blob
    // object) is a read failure, not an absence: unverified, never format 2.
    // Run last — it corrupts the fixture repo's blob on purpose.
    const blobSha = execFileSync("git", ["rev-parse", `${shardedRef}:storage-format.json`], {
      cwd: repo,
      encoding: "utf8",
    }).trim();
    rmSync(join(repo, ".git", "objects", blobSha.slice(0, 2), blobSha.slice(2)), { force: true });
    const unreadable = await checkTargetStorageFormat({
      root: repo,
      env: envFor(formatThreeData),
      targetRef: shardedRef,
    });
    assert.deepEqual(
      unreadable,
      { compatible: false, verified: false, onDiskFormat: 3, targetFormat: null },
      "a listed-but-unreadable storage-format.json is unverified, not misread as absent",
    );
  } finally {
    for (const dir of [repo, formatThreeData, formatTwoData, freshData, formatEightData, formatNineData])
      rmSync(dir, { recursive: true, force: true });
  }
}

// ── The check-target CLI: exit 2 + [BLOCK] on incompatible, exit 0 otherwise ──

{
  const guardScript = join(repositoryRoot, "scripts", "protect-launcher-data.mjs");
  const newerData = storageFixture(99);
  const currentData = storageFixture(2);
  try {
    const blocked = spawnSync(process.execPath, [guardScript, "check-target", "HEAD"], {
      encoding: "utf8",
      env: { ...process.env, FILE_STORAGE_DIR: newerData },
    });
    assert.equal(blocked.status, 2, "check-target must exit 2 when the target cannot read the data");
    assert.match(blocked.stderr, /\[BLOCK\]/, "the refusal must print a [BLOCK] line for the launcher log");
    const allowed = spawnSync(process.execPath, [guardScript, "check-target", "HEAD"], {
      encoding: "utf8",
      env: { ...process.env, FILE_STORAGE_DIR: currentData },
    });
    assert.equal(allowed.status, 0, "check-target must exit 0 for a compatible target");
    const broken = spawnSync(process.execPath, [guardScript, "check-target"], {
      encoding: "utf8",
      env: { ...process.env, FILE_STORAGE_DIR: currentData },
    });
    assert.equal(broken.status, 1, "a check that could not run exits 1, never 2 — consumers report it differently");
    const unverifiable = spawnSync(
      process.execPath,
      [guardScript, "check-target", "0000000000000000000000000000000000000000"],
      { encoding: "utf8", env: { ...process.env, FILE_STORAGE_DIR: newerData } },
    );
    assert.equal(unverifiable.status, 1, "an unverifiable target exits 1 (verification failure), never 2 (block)");
    assert.match(unverifiable.stderr, /NOT a downgrade block/, "the unverified message says it is not a downgrade");
  } finally {
    for (const dir of [newerData, currentData]) rmSync(dir, { recursive: true, force: true });
  }
}

// ── unshard: rebuild the monolith layout from shards ──

const row = (id, chatId, createdAt, content) => ({ id, chatId, role: "user", content, createdAt });

function shardedStorageFixture(version = 3) {
  const dir = mkdtempSync(join(tmpdir(), "marinara-unshard-"));
  mkdirSync(join(dir, "tables", "messages"), { recursive: true });
  mkdirSync(join(dir, "tables", "message_swipes"), { recursive: true });
  writeFileSync(
    join(dir, "manifest.json"),
    JSON.stringify({
      version,
      savedAt: "2026-08-08T00:00:00.000Z",
      backend: "file-native",
      tables: {},
      shards: { messages: 2, message_swipes: 1 },
    }),
  );
  return dir;
}

function storageSnapshot(dir, relative = "", files = {}) {
  for (const entry of readdirSync(join(dir, relative), { withFileTypes: true })) {
    const name = join(relative, entry.name);
    if (entry.isDirectory()) {
      files[name] = null;
      storageSnapshot(dir, name, files);
    } else files[name] = readFileSync(join(dir, name), "utf8");
  }
  return files;
}

// Losing both format markers must never turn retained MMD data into a permitted downgrade.
for (const state of ["missing", "malformed", "invalid-version"]) {
  const profile = mkdtempSync(join(tmpdir(), "marinara-unshard-unknown-"));
  const dir = join(profile, "storage");
  mkdirSync(join(dir, "tables", "messages"), { recursive: true });
  const shard = join(dir, "tables", "messages", "unknown.json");
  writeFileSync(shard, JSON.stringify([row("unknown", "chat8", "2026-10-30T00:00:00.000Z", "keep unknown")]));
  const avatars = join(profile, "avatar-models", "character", "pmx");
  mkdirSync(avatars, { recursive: true });
  writeFileSync(
    join(avatars, "avatar.json"),
    JSON.stringify({
      version: 1,
      owner: { ownerType: "character", ownerId: "pmx" },
      enabled: true,
      activeKind: "mmd",
      features: { lipSync: true, blink: true, idleMotion: true },
      kinds: { mmd: { file: "mmd/model.pmx", texturePaths: {}, expressionMap: {} } },
      updatedAt: "2026-10-30T00:00:00.000Z",
    }),
  );
  const manifest = join(dir, "manifest.json");
  if (state !== "missing") {
    const content = state === "malformed" ? "{broken" : JSON.stringify({ version: "8" });
    writeFileSync(manifest, content);
    writeFileSync(`${manifest}.bak`, content);
  }
  const before = storageSnapshot(profile);
  try {
    await assert.rejects(
      unshardLauncherStorage({ env: { FILE_STORAGE_DIR: dir, DATA_DIR: profile }, probeServer: false }),
      /cannot establish.*Nothing has been changed/iu,
      `${state} manifests must refuse conversion before any storage mutation`,
    );
    assert.deepEqual(storageSnapshot(profile), before, "unknown-format refusal preserves every path and file byte");
  } finally {
    rmSync(profile, { recursive: true, force: true });
  }
}

// An already-unsharded legacy folder needs no format conversion or new readability claim.
{
  const dir = mkdtempSync(join(tmpdir(), "marinara-unshard-legacy-noop-"));
  mkdirSync(join(dir, "tables"));
  writeFileSync(join(dir, "tables", "messages.json"), JSON.stringify([row("legacy", "chat2", "2026-08-08", "keep")]));
  const before = storageSnapshot(dir);
  try {
    const result = await unshardLauncherStorage({ env: { FILE_STORAGE_DIR: dir }, probeServer: false });
    assert.equal(result.unchanged, true);
    assert.equal(result.manifestRewritten, false, "a no-op must not claim to have established an older format");
    assert.deepEqual(storageSnapshot(dir), before, "the unknown legacy no-op writes no markers or metadata");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// The chat-only conversion must not bypass the new avatar-format downgrade guard.
for (const backupOnly of [false, true]) {
  const dir = shardedStorageFixture(8);
  const shard = join(dir, "tables", "messages", "untouched.json");
  const originalRows = JSON.stringify([row("untouched", "chat8", "2026-10-30T00:00:00.000Z", "keep format8")]);
  writeFileSync(shard, originalRows);
  const manifest = join(dir, "manifest.json");
  if (backupOnly) {
    writeFileSync(`${manifest}.bak`, readFileSync(manifest));
    rmSync(manifest);
  }
  const source = backupOnly ? `${manifest}.bak` : manifest;
  const before = readFileSync(source, "utf8");
  const paths = readdirSync(dir);
  try {
    await assert.rejects(
      unshardLauncherStorage({ env: { FILE_STORAGE_DIR: dir }, probeServer: false }),
      /pre-upgrade backup.*Nothing has been changed/u,
    );
    assert.equal(readFileSync(source, "utf8"), before, "a refused conversion keeps the format manifest byte-identical");
    assert.deepEqual(readdirSync(dir), paths, "a refused conversion creates no new files");
    assert.equal(readFileSync(shard, "utf8"), originalRows, "refusal leaves actual chat shards untouched");
    assert.deepEqual(readdirSync(join(dir, "tables", "messages")), ["untouched.json"]);
    assert(
      !existsSync(join(dir, "tables", ".unshard-in-progress")),
      "refusal happens before a conversion sentinel is written",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
{
  const dir = shardedStorageFixture(7);
  const shard = join(dir, "tables", "messages", "legacy7.json");
  writeFileSync(shard, JSON.stringify([row("legacy7", "chat7", "2026-10-30T00:00:00.000Z", "keep format7")]));
  try {
    await unshardLauncherStorage({ env: { FILE_STORAGE_DIR: dir }, probeServer: false });
    assert.equal(
      JSON.parse(readFileSync(join(dir, "tables", "messages.json"), "utf8"))[0].content,
      "keep format7",
      "the pre-existing format-7 conversion still preserves chat rows",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

{
  const dir = shardedStorageFixture();
  writeFileSync(
    join(dir, "tables", "messages", "chat-a.json"),
    JSON.stringify([
      row("m-2", "chat-a", "2026-08-08T10:00:02.000Z", "second"),
      row("m-1", "chat-a", "2026-08-08T10:00:01.000Z", "first"),
    ]),
  );
  writeFileSync(
    join(dir, "tables", "messages", "chat-b.json"),
    JSON.stringify([row("m-3", "chat-b", "2026-08-08T10:00:03.000Z", "third")]),
  );
  writeFileSync(
    join(dir, "tables", "message_swipes", "orphaned-rows.json"),
    JSON.stringify([
      { id: "s-1", messageId: "m-gone", index: 0, content: "orphan", createdAt: "2026-08-08T10:00:04.000Z" },
    ]),
  );
  try {
    const result = await unshardLauncherStorage({ env: { FILE_STORAGE_DIR: dir }, probeServer: false });
    const monolith = JSON.parse(readFileSync(join(dir, "tables", "messages.json"), "utf8"));
    assert.deepEqual(
      monolith.map((entry) => entry.id),
      ["m-1", "m-2", "m-3"],
      "the rebuilt monolith holds every shard's rows in (createdAt, id) order",
    );
    const swipes = JSON.parse(readFileSync(join(dir, "tables", "message_swipes.json"), "utf8"));
    assert.equal(swipes.length, 1, "orphaned-rows shards are folded into the monolith like any other");
    assert.equal(existsSync(join(dir, "tables", "messages")), false, "the shard directory is renamed away");
    assert.ok(
      readdirSync(join(dir, "tables")).some((name) => name.startsWith("messages.post-unshard-")),
      "the shard files are kept as .post-unshard-<timestamp>, never deleted",
    );
    const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
    assert.equal(
      manifest.version,
      2,
      "the manifest is rewritten as format 2 so the guard stops refusing the downgrade",
    );
    assert.equal("shards" in manifest, false, "the shards diagnostic is dropped from the format-2 manifest");
    assert.equal(result.warnings.length, 0, "a clean conversion reports no warnings");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// ── unshard: the direct-chatId table family converts too (PR 3, #4708) ──
// memory_chunks stands in for every table that shards by its own chatId; the
// SHARDED_TABLES pairing pin above guarantees the list itself matches the
// store, and this case proves the conversion handles a non-message table.

{
  const dir = shardedStorageFixture();
  mkdirSync(join(dir, "tables", "memory_chunks"), { recursive: true });
  writeFileSync(
    join(dir, "tables", "memory_chunks", "chat-a.json"),
    JSON.stringify([{ id: "chunk-1", chatId: "chat-a", content: "c", createdAt: "2026-08-08T10:00:00.000Z" }]),
  );
  try {
    await unshardLauncherStorage({ env: { FILE_STORAGE_DIR: dir }, probeServer: false });
    const monolith = JSON.parse(readFileSync(join(dir, "tables", "memory_chunks.json"), "utf8"));
    assert.deepEqual(
      monolith.map((row) => [row.id, row.content]),
      [["chunk-1", "c"]],
      "memory_chunks shards fold back into a monolith with rows intact",
    );
    assert.ok(
      readdirSync(join(dir, "tables")).some((name) => name.startsWith("memory_chunks.post-unshard-")),
      "the chunk shard files are kept as .post-unshard-<timestamp>",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// ── unshard: duplicates keep-first, bak-only shards recovered ──

{
  const dir = shardedStorageFixture();
  const dup = row("m-dup", "chat-a", "2026-08-08T10:00:01.000Z", "original");
  writeFileSync(join(dir, "tables", "messages", "chat-a.json"), JSON.stringify([dup]));
  writeFileSync(
    join(dir, "tables", "messages", "chat-b.json"),
    JSON.stringify([{ ...dup, chatId: "chat-b", createdAt: "2026-08-08T10:00:02.000Z", content: "stale copy" }]),
  );
  writeFileSync(
    join(dir, "tables", "messages", "chat-c.json.bak"),
    JSON.stringify([row("m-c", "chat-c", "2026-08-08T10:00:03.000Z", "bak only")]),
  );
  try {
    await unshardLauncherStorage({ env: { FILE_STORAGE_DIR: dir }, probeServer: false });
    const monolith = JSON.parse(readFileSync(join(dir, "tables", "messages.json"), "utf8"));
    assert.deepEqual(
      monolith.map((entry) => entry.content).sort(),
      ["bak only", "original"],
      "duplicate ids keep the first occurrence and bak-only shards are still recovered",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// ── unshard: crashed migration keeps the monolith authoritative ──

{
  const dir = shardedStorageFixture();
  writeFileSync(
    join(dir, "tables", "messages.json"),
    JSON.stringify([row("m-1", "chat-a", "2026-08-08T10:00:01.000Z", "authoritative")]),
  );
  writeFileSync(
    join(dir, "tables", "messages", "chat-a.json"),
    JSON.stringify([row("m-partial", "chat-a", "2026-08-08T10:00:01.000Z", "partial")]),
  );
  writeFileSync(join(dir, "tables", "messages", ".migrating"), "2026-08-08T00:00:00.000Z");
  try {
    await unshardLauncherStorage({ env: { FILE_STORAGE_DIR: dir }, probeServer: false });
    const monolith = JSON.parse(readFileSync(join(dir, "tables", "messages.json"), "utf8"));
    assert.equal(
      monolith[0].content,
      "authoritative",
      "a crashed migration's monolith is kept, never overwritten from partial shards",
    );
    assert.equal(existsSync(join(dir, "tables", "messages")), false, "the partial shard dir is still moved aside");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// ── unshard: the ambiguous forked state aborts without touching anything ──

{
  const dir = shardedStorageFixture();
  writeFileSync(
    join(dir, "tables", "messages.json"),
    JSON.stringify([row("m-old", "chat-a", "2026-08-08T10:00:01.000Z", "old-build rows")]),
  );
  writeFileSync(
    join(dir, "tables", "messages", "chat-a.json"),
    JSON.stringify([row("m-new", "chat-a", "2026-08-08T10:00:02.000Z", "sharded rows")]),
  );
  try {
    await assert.rejects(
      unshardLauncherStorage({ env: { FILE_STORAGE_DIR: dir }, probeServer: false }),
      /both a monolith and shard files/i,
      "monolith + shards with no in-progress marker is forked history — refuse to guess a merge",
    );
    assert.ok(existsSync(join(dir, "tables", "messages", "chat-a.json")), "the aborted run changed nothing");
    const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
    assert.equal(manifest.version, 3, "the aborted run left the manifest alone");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// ── unshard: an unreadable shard aborts before any write ──

{
  const dir = shardedStorageFixture();
  writeFileSync(
    join(dir, "tables", "messages", "chat-a.json"),
    JSON.stringify([row("m-1", "chat-a", "2026-08-08T10:00:01.000Z", "fine")]),
  );
  writeFileSync(join(dir, "tables", "messages", "chat-b.json"), "{not json");
  try {
    await assert.rejects(
      unshardLauncherStorage({ env: { FILE_STORAGE_DIR: dir }, probeServer: false }),
      /cannot parse shard file/i,
      "an unreadable shard with no .bak must abort the conversion",
    );
    assert.equal(existsSync(join(dir, "tables", "messages.json")), false, "no partial monolith is left behind");
    assert.ok(existsSync(join(dir, "tables", "messages", "chat-a.json")), "the readable shards are untouched");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// ── Storage-dir mirror: server alias + custom env-file are honored ──
// getFileStorageDir reads FILE_STORAGE_DIR ?? MARINARA_FILE_STORAGE_DIR, and
// the env file itself can live wherever MARINARA_ENV_FILE points. A mirror
// that misses either resolves the wrong manifest and the guard silently
// passes on real data.

{
  const dir = mkdtempSync(join(tmpdir(), "marinara-env-mirror-"));
  const storageDir = join(dir, "custom-storage");
  mkdirSync(storageDir, { recursive: true });
  try {
    assert.equal(
      await resolveLauncherStorageDir({ root: dir, env: { MARINARA_FILE_STORAGE_DIR: storageDir } }),
      resolve(storageDir),
      "the MARINARA_FILE_STORAGE_DIR alias must resolve exactly like the server's getFileStorageDir",
    );
    writeFileSync(join(dir, "custom.env"), `FILE_STORAGE_DIR=${storageDir.replaceAll("\\", "\\\\")}\n`);
    assert.equal(
      await resolveLauncherStorageDir({ root: dir, env: { MARINARA_ENV_FILE: join(dir, "custom.env") } }),
      resolve(storageDir),
      "an env file named by MARINARA_ENV_FILE must be read instead of <root>/.env",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// ── unshard: a resumed run keeps SHARDS authoritative, never a partial monolith ──
// A crashed run leaves the sentinel plus possibly a stale partial monolith; a
// live server may even have written newer shards since. Trusting the monolith
// would resurrect the stale snapshot and rename the newer shard data away —
// the exact opposite of the server's own downgrade-artifact rule.

{
  const dir = shardedStorageFixture();
  writeFileSync(
    join(dir, "tables", "messages", "chat-a.json"),
    JSON.stringify([row("m-new", "chat-a", "2026-08-08T10:00:02.000Z", "written after the crash")]),
  );
  writeFileSync(
    join(dir, "tables", "messages.json"),
    JSON.stringify([row("m-stale", "chat-a", "2026-08-08T10:00:01.000Z", "stale partial output")]),
  );
  writeFileSync(join(dir, "tables", ".unshard-in-progress"), "2026-08-08T00:00:00.000Z");
  try {
    await unshardLauncherStorage({ env: { FILE_STORAGE_DIR: dir }, probeServer: false });
    const monolith = JSON.parse(readFileSync(join(dir, "tables", "messages.json"), "utf8"));
    assert.deepEqual(
      monolith.map((entry) => entry.id),
      ["m-new"],
      "the resumed run rebuilds from the shards, not the stale partial monolith",
    );
    assert.ok(
      readdirSync(join(dir, "tables")).some((name) => name.startsWith("messages.json.pre-unshard-")),
      "the displaced monolith is set aside as .pre-unshard-<timestamp>, never deleted",
    );
    assert.equal(existsSync(join(dir, "tables", ".unshard-in-progress")), false, "the sentinel is cleared on success");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// ── unshard: a .bak-only monolith beside shards is still the forked-state abort ──

{
  const dir = shardedStorageFixture();
  writeFileSync(
    join(dir, "tables", "messages.json.bak"),
    JSON.stringify([row("m-old", "chat-a", "2026-08-08T10:00:01.000Z", "old-build rows, primary lost")]),
  );
  writeFileSync(
    join(dir, "tables", "messages", "chat-a.json"),
    JSON.stringify([row("m-new", "chat-a", "2026-08-08T10:00:02.000Z", "sharded rows")]),
  );
  try {
    await assert.rejects(
      unshardLauncherStorage({ env: { FILE_STORAGE_DIR: dir }, probeServer: false }),
      /both a monolith and shard files/i,
      "an old build's history surviving only in the .bak must still count as a fork — the format-2 loader reads .bak",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// ── unshard: refuses to run while something answers on the server port ──

{
  const dir = shardedStorageFixture();
  const server = createServer((_req, res) => res.end("ok"));
  await new Promise((resolveListen) => server.listen(0, "127.0.0.1", resolveListen));
  const port = server.address().port;
  try {
    await assert.rejects(
      unshardLauncherStorage({ env: { FILE_STORAGE_DIR: dir, PORT: String(port) } }),
      /answering on http/i,
      "a live server would re-shard on its next save; unshard must refuse instead of racing it",
    );
    assert.equal(existsSync(join(dir, "tables", "messages.json")), false, "the refused run changed nothing");
  } finally {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

console.info("Launcher format-guard regressions passed.");
