// The iPhone TestFlight workflow's App Store Connect script (mobile/scripts/app-store-connect.mjs): the API token it
// signs with the team key, the message that names each missing setting and where it goes, and what each state of an
// uploaded build means for the run. Then the uploads that start by themselves after merges into staging
// (scripts/testflight-after-merges.mjs, run by .github/workflows/mobile-testflight-auto.yml): which merge starts one,
// and that a GitHub call that fails is no decision.
import assert from "node:assert/strict";
import { generateKeyPairSync, verify } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { appStoreToken, buildOutcome, readKey } from "../../../mobile/scripts/app-store-connect.mjs";
import { DAILY_LIMIT, decideUpload, uploadAfterMerge } from "../../testflight-after-merges.mjs";
import { runNamedCases } from "../fixtures/named-cases.js";

const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
const KEY_ID = "2X9R4HXF34";
const ISSUER_ID = "57246542-96fe-1a63-e053-0824d011072a";

/** A folder like the one the workflow writes, holding `text` as the key's file. */
function keysFolder(text: string) {
  const folder = mkdtempSync(join(tmpdir(), "testflight-key-"));
  writeFileSync(join(folder, `AuthKey_${KEY_ID}.p8`), text, "utf8");
  return folder;
}

function messageOf(run: () => unknown) {
  try {
    run();
  } catch (error) {
    return (error as Error).message;
  }
  assert.fail("expected an error");
}

const decode = (part: string) => JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
// The workflow writes the secret's text with printf '%s\n', so the file ends with a newline.
const folder = keysFolder(`${pem}\n`);

const NOW = Date.UTC(2026, 11, 26, 18);
const HOUR = 60 * 60_000;
const COMMIT = "a".repeat(40);
const HEAD = "b".repeat(40);
/** A run of the upload workflow as GitHub lists it: started by hand and succeeded for another commit, an hour ago. */
const upload = ({ hoursAgo = 1, ...over }: { hoursAgo?: number; [field: string]: unknown } = {}) => ({
  event: "workflow_dispatch",
  head_sha: "c".repeat(40),
  status: "completed",
  conclusion: "success",
  created_at: new Date(NOW - hoursAgo * HOUR).toISOString(),
  run_started_at: new Date(NOW - hoursAgo * HOUR).toISOString(),
  run_attempt: 1,
  triggering_actor: { login: "someone" },
  ...over,
});
/** The decision of run 7, whose commit is staging's head unless a case says otherwise. */
const decide = (over: object = {}) =>
  decideUpload({
    commit: COMMIT,
    runNumber: 7,
    mergeRuns: [{ run_number: 7 }, { run_number: 6 }],
    head: COMMIT,
    uploads: [],
    now: NOW,
    ...over,
  });
const starts = (over: object = {}) => decide(over).start;
/** A workflow's text without its comments. */
const workflowText = (name: string) =>
  readFileSync(new URL(`../../../.github/workflows/${name}`, import.meta.url), "utf8")
    .replace(/\r\n/gu, "\n")
    .replace(/^\s*#.*\n/gmu, "");
/** The upload workflow's job that sends the app to Apple, by the name GitHub lists it under. */
const sendingJob = /^ {2}upload:\n {4}name: (.+)$/mu.exec(workflowText("mobile-testflight.yml"))?.[1];

/**
 * GitHub for the script: staging's head, the uploads, how the job that sends the app ended in each attempt and the calls
 * made. `fail` makes a call end in an error.
 */
function github({
  fail = (_call: string, _count: number) => false,
  uploads = [] as object[],
  sent = ["success"],
} = {}) {
  const calls: string[] = [];
  const pauses: number[] = [];
  const api = async (path: string, body?: { ref: string }) => {
    const call = body ? `POST ${path} ${JSON.stringify(body)}` : path;
    calls.push(call);
    if (path.endsWith("/dispatches")) uploads.push(upload({ head_sha: COMMIT, status: "queued", conclusion: null }));
    if (fail(call, calls.filter((made) => made === call).length)) throw new Error("GitHub answered 502");
    if (path.startsWith("/git/ref/heads/")) return { object: { sha: COMMIT } };
    if (path.startsWith("/actions/workflows/mobile-testflight.yml/runs?")) return { workflow_runs: uploads };
    if (path.startsWith("/actions/workflows/mobile-testflight-auto.yml/runs?"))
      return { workflow_runs: [{ run_number: 7 }] };
    // GitHub lists the latest attempt's jobs unless it is asked for all.
    if (path.startsWith("/actions/runs/51/jobs"))
      return {
        jobs: (path.includes("filter=all") ? sent : sent.slice(-1)).flatMap((conclusion) => [
          { name: "release-archive", conclusion: "success" },
          { name: sendingJob, conclusion },
          { name: "testflight", conclusion: "failure" },
        ]),
      };
    return undefined;
  };
  const run = () =>
    uploadAfterMerge({
      api,
      commit: COMMIT,
      runNumber: 7,
      clock: () => NOW,
      pause: async (seconds) => void pauses.push(seconds),
    });
  return { run, pauses, dispatches: () => calls.filter((call) => call.startsWith("POST ")) };
}

await runNamedCases([
  {
    name: "the token is an ES256 JSON Web Token that the key's public half verifies",
    run: () => {
      const now = Date.UTC(2026, 11, 22, 12);
      const key = readKey({ ...settings(), API_PRIVATE_KEYS_DIR: folder });
      const [header, claims, signature] = appStoreToken(key, now).split(".");
      assert.deepEqual(decode(header), { alg: "ES256", kid: KEY_ID, typ: "JWT" });
      const iat = now / 1000;
      assert.deepEqual(decode(claims), { iss: ISSUER_ID, iat, exp: iat + 900, aud: "appstoreconnect-v1" });
      const signed = Buffer.from(`${header}.${claims}`);
      const raw = Buffer.from(signature, "base64url");
      assert.equal(raw.length, 64, "ES256 signatures are r and s, 32 bytes each");
      assert.ok(verify("sha256", signed, { key: publicKey, dsaEncoding: "ieee-p1363" }, raw));
      assert.ok(!verify("sha256", Buffer.from(`${header}.x`), { key: publicKey, dsaEncoding: "ieee-p1363" }, raw));
    },
  },
  {
    name: "every missing setting is named with where it goes",
    run: () => {
      const empty = mkdtempSync(join(tmpdir(), "testflight-key-"));
      try {
        const message = messageOf(() => readKey({ API_PRIVATE_KEYS_DIR: empty }, { teamId: true }));
        for (const name of [
          "APP_STORE_CONNECT_ISSUER_ID",
          "APP_STORE_CONNECT_KEY_ID",
          "APP_STORE_CONNECT_PRIVATE_KEY",
          "APPLE_TEAM_ID",
        ]) {
          assert.match(message, new RegExp(`${name} is missing`));
        }
        assert.match(message, /app-store environment/);
        assert.match(message, /repository variable/);
        // The wait for Apple needs no team id.
        const withoutTeam = messageOf(() =>
          readKey({ ...settings(), APP_STORE_CONNECT_ISSUER_ID: "", API_PRIVATE_KEYS_DIR: folder }),
        );
        assert.match(withoutTeam, /APP_STORE_CONNECT_ISSUER_ID is missing/);
        assert.doesNotMatch(withoutTeam, /APPLE_TEAM_ID|PRIVATE_KEY/);
      } finally {
        rmSync(empty, { recursive: true, force: true });
      }
    },
  },
  {
    name: "a key file that is not a .p8 key is refused, and the workflow's file with its last newline is read",
    run: () => {
      const wrong = keysFolder(`${KEY_ID}\n`);
      try {
        assert.match(
          messageOf(() => readKey({ ...settings(), API_PRIVATE_KEYS_DIR: wrong })),
          /APP_STORE_CONNECT_PRIVATE_KEY is not the text of an App Store Connect key/,
        );
      } finally {
        rmSync(wrong, { recursive: true, force: true });
      }
      const key = readKey(
        { ...settings(), APPLE_TEAM_ID: "ABCDE12345", API_PRIVATE_KEYS_DIR: folder },
        { teamId: true },
      );
      assert.equal(key.keyId, KEY_ID);
      assert.equal(key.issuerId, ISSUER_ID);
    },
  },
  {
    name: "each state of an uploaded build means wait, ready or refused with Apple's reasons",
    run: () => {
      const upload = (state: string, errors: object[] = []) => ({
        id: "u",
        type: "buildUploads",
        attributes: { state: { state, errors } },
      });
      const build = (processingState: string) => ({ id: "b", type: "builds", attributes: { processingState } });
      const beta = (internalBuildState: string) => ({
        id: "d",
        type: "buildBetaDetails",
        attributes: { internalBuildState },
      });

      assert.deepEqual(buildOutcome({}), { outcome: "wait" });
      assert.deepEqual(buildOutcome({ upload: upload("PROCESSING") }), { outcome: "wait" });
      assert.deepEqual(buildOutcome({ build: build("PROCESSING"), beta: beta("PROCESSING") }), { outcome: "wait" });
      assert.deepEqual(buildOutcome({ build: build("VALID"), beta: beta("PROCESSING") }), { outcome: "wait" });
      assert.deepEqual(buildOutcome({ build: build("VALID"), beta: beta("READY_FOR_BETA_TESTING") }), {
        outcome: "ready",
      });
      assert.deepEqual(buildOutcome({ build: build("VALID"), beta: beta("IN_BETA_TESTING") }), { outcome: "ready" });

      const missing = { code: "ITMS-91053", description: "Missing API declaration" };
      assert.deepEqual(buildOutcome({ upload: upload("FAILED", [missing]) }), {
        outcome: "refused",
        reason: "ITMS-91053: Missing API declaration",
      });
      assert.deepEqual(buildOutcome({ upload: upload("COMPLETE", [missing]), build: build("INVALID") }), {
        outcome: "refused",
        reason: "ITMS-91053: Missing API declaration",
      });
      assert.match(buildOutcome({ build: build("FAILED") }).reason ?? "", /marked the build FAILED/);
      assert.match(
        buildOutcome({ build: build("VALID"), beta: beta("MISSING_EXPORT_COMPLIANCE") }).reason ?? "",
        /export compliance/,
      );
      assert.equal(buildOutcome({ build: build("VALID"), beta: beta("EXPIRED") }).outcome, "refused");
    },
  },
  {
    name: "a merge starts an upload unless a newer merge that changes the app has its own run",
    run: () => {
      assert.equal(starts(), true);
      assert.equal(starts({ head: HEAD, mergeRuns: [{ run_number: 8 }, { run_number: 7 }] }), false);
      // A merge of a guide moves staging's head and gets no run: this run is the only one that can start the upload.
      assert.equal(starts({ head: HEAD }), true);
    },
  },
  {
    name: "one upload for a commit: a queued, running or finished one is enough, a failed or cancelled one is not",
    run: () => {
      const going = ["queued", "in_progress", "waiting", "pending"].map((status) => ({ status, conclusion: null }));
      for (const state of [...going, { status: "completed", conclusion: "success" }]) {
        assert.equal(starts({ uploads: [upload({ head_sha: COMMIT, ...state })] }), false, JSON.stringify(state));
        // Head and commit hold the same app when no newer merge has a run.
        for (const head_sha of [COMMIT, HEAD])
          assert.equal(starts({ head: HEAD, uploads: [upload({ head_sha, ...state })] }), false, JSON.stringify(state));
      }
      for (const conclusion of ["failure", "cancelled", "timed_out"])
        assert.equal(starts({ uploads: [upload({ head_sha: COMMIT, conclusion })] }), true, conclusion);
      assert.equal(starts({ uploads: [upload(), upload({ status: "in_progress", conclusion: null })] }), true);
      // On a pull request the workflow only builds the app.
      assert.equal(starts({ uploads: [upload({ head_sha: COMMIT, event: "pull_request" })] }), true);
    },
  },
  {
    name: "the limit counts the uploads of the last 24 hours, by hand or not, failed or not, re-runs included",
    run: () => {
      assert.equal(DAILY_LIMIT, 8);
      const seven = [
        ...Array.from({ length: 5 }, () => upload()),
        upload({ conclusion: "failure" }),
        upload({ hoursAgo: 23.9 }),
      ];
      assert.equal(starts({ uploads: seven }), true);
      const old = upload({ hoursAgo: 24 });
      const notCounted = Array.from({ length: 9 }, () => [upload({ event: "pull_request" }), old]).flat();
      assert.equal(starts({ uploads: [...seven, ...notCounted] }), true);
      const eighth = decide({ uploads: [...seven, upload({ triggering_actor: { login: "github-actions[bot]" } })] });
      assert.equal(eighth.start, false);
      assert.equal(eighth.warn, true);
      assert.match(eighth.reason, /Actions > iPhone TestFlight > Run workflow/u);
      // A re-run keeps its run's created_at and uploads once more.
      const again = { run_attempt: 2, run_started_at: new Date(NOW - HOUR).toISOString() };
      assert.equal(starts({ uploads: [...seven, upload({ hoursAgo: 30, ...again })] }), false);
      // Twice in that time: GitHub's list gives only the latest attempt's start.
      assert.equal(starts({ uploads: [...seven.slice(1), upload({ hoursAgo: 30, ...again, run_attempt: 3 })] }), false);
      assert.equal(starts({ uploads: [...seven.slice(1), upload(again)] }), false);
    },
  },
  {
    name: "an upload of another commit that waits for its turn, by hand or not, does not hold back a merge's upload",
    run: () => {
      const waiting = { status: "pending", conclusion: null };
      assert.equal(starts({ uploads: [upload(waiting)] }), true);
      const own = upload({ ...waiting, triggering_actor: { login: "github-actions[bot]" } });
      assert.equal(starts({ uploads: [own] }), true);
    },
  },
  {
    name: "a start goes to the upload workflow on staging, once, even when GitHub takes it and answers with an error",
    run: async () => {
      const start = 'POST /actions/workflows/mobile-testflight.yml/dispatches {"ref":"staging"}';
      const good = github();
      assert.equal((await good.run()).start, true);
      assert.deepEqual(good.dispatches(), [start]);
      const lost = github({ fail: (call) => call === start });
      await lost.run();
      assert.deepEqual(lost.dispatches(), [start]);
    },
  },
  {
    name: "a failed run whose app reached Apple is an upload of that commit, and one that failed before is not",
    run: async () => {
      const failed = (conclusion: string) => [upload({ id: 51, head_sha: COMMIT, conclusion })];
      for (const conclusion of ["failure", "cancelled"]) {
        const reached = github({ uploads: failed(conclusion) });
        assert.equal((await reached.run()).start, false, conclusion);
        assert.deepEqual(reached.dispatches(), [], conclusion);
        for (const sent of ["failure", "skipped"])
          assert.equal((await github({ uploads: failed(conclusion), sent: [sent] }).run()).start, true, sent);
      }
      // Sent by the first attempt, and the re-run failed, as in run 4 of the upload workflow.
      const again = github({ uploads: failed("failure"), sent: ["success", "failure"] });
      assert.equal((await again.run()).start, false);
      const down = github({ uploads: failed("failure"), fail: (call) => call.includes("/jobs") });
      await assert.rejects(down.run(), /502/u);
      assert.deepEqual(down.dispatches(), []);
    },
  },
  {
    name: "a failed call is tried again, and one that goes on failing is an error and never a decision",
    run: async () => {
      for (const part of ["/git/ref/", "/mobile-testflight.yml/runs", "/mobile-testflight-auto.yml/runs"]) {
        const once = github({ fail: (call, count) => call.includes(part) && count === 1 });
        assert.equal((await once.run()).start, true, part);
        assert.equal(once.pauses.length, 1, part);
        const down = github({ fail: (call) => call.includes(part) });
        await assert.rejects(down.run(), /502/u, part);
        assert.equal(down.pauses.length, 3, part);
        assert.deepEqual(down.dispatches(), [], part);
      }
    },
  },
  {
    name: "the workflow runs on pushes to staging alone, waits in its environment and holds no secret",
    run: () => {
      const workflow = workflowText("mobile-testflight-auto.yml");
      const on = /^on:\n((?: .*\n)+)/mu.exec(workflow)?.[1] ?? "";
      assert.deepEqual(on.match(/^ {2}\S.*$/gmu), ["  push:"]);
      assert.deepEqual(on.match(/^ {4}\S.*$/gmu), ["    branches: [staging]", "    paths:"]);
      assert.deepEqual(workflow.match(/^ +environment:.*$/gmu), ["    environment: testflight-auto"]);
      assert.doesNotMatch(workflow, /\bsecrets\b/u);
      assert.match(workflow, /^ +run: node scripts\/testflight-after-merges\.mjs$/mu);
    },
  },
]);

rmSync(folder, { recursive: true, force: true });

function settings(): Record<string, string> {
  return { APP_STORE_CONNECT_KEY_ID: KEY_ID, APP_STORE_CONNECT_ISSUER_ID: ISSUER_ID };
}
