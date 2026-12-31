// The iPhone TestFlight workflow's App Store Connect script (mobile/scripts/app-store-connect.mjs): the API token it
// signs with the team key, the message that names each missing setting and where it goes, what each state of an uploaded
// build means for the run, and the wait for Apple, against a stand-in server. Then the uploads that start by themselves
// after merges into staging (scripts/testflight-after-merges.mjs, run by .github/workflows/mobile-testflight-auto.yml):
// which merge starts one, that a GitHub call that fails is no decision, and that uploads wait for each other instead of
// cancelling one another.
import assert from "node:assert/strict";
import { generateKeyPairSync, verify } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  addToGroup,
  appStoreToken,
  buildOutcome,
  findGroup,
  groupProblem,
  readKey,
  RETRIES,
  waitForBuild,
} from "../../../mobile/scripts/app-store-connect.mjs";
import { BRANCHES, DAILY_LIMIT, decideUpload, uploadAfterMerge } from "../../testflight-after-merges.mjs";
import { startFakeProvider } from "../fixtures/fake-provider.js";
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

type Answer = { status?: number; body?: unknown; end?: "cut" | "drop" | "never" };
/** What App Store Connect lists for the build, whose processing went as far as `processingState`. */
const listed = (processingState: string): Answer => ({
  body: {
    data: [{ id: "b", type: "builds", attributes: { processingState } }],
    included: [{ id: "d", type: "buildBetaDetails", attributes: { internalBuildState: "READY_FOR_BETA_TESTING" } }],
  },
});
/** An error with a text of Apple's, which the line about asking again leaves out. */
const failing = (status: number): Answer => ({
  status,
  body: { errors: [{ code: "UNEXPECTED_ERROR", detail: "Try again later" }] },
});

/**
 * Waits for build 53.12.1 against a stand-in for App Store Connect that gives `answers` in turn when it is asked for
 * the build, the last one from then on. Gives back how the wait ended, how often it asked and what it logged.
 */
async function waitWith(answers: Answer[], options: { minutes?: number; pause?: number; timeout?: number } = {}) {
  let asked = 0;
  const secrets = new Set([KEY_ID, ISSUER_ID]);
  const apple = await startFakeProvider((request, response) => {
    const token = request.headers.authorization ?? "";
    assert.match(token, /^Bearer /u);
    secrets.add(token.slice("Bearer ".length));
    // The upload's record, which only adds Apple's reasons.
    if (!request.url?.startsWith("/v1/builds?")) return response.end(JSON.stringify({ data: [] }));
    const { status = 200, body, end } = answers[Math.min(asked, answers.length - 1)]!;
    asked += 1;
    if (end === "never") return;
    if (end === "drop") return request.socket.destroy();
    response.writeHead(status, { "content-type": "application/json" });
    if (end === "cut") return response.write('{"data":[', () => request.socket.destroy());
    response.end(typeof body === "string" ? body : JSON.stringify(body));
  });
  const { log } = console;
  const summary = process.env.GITHUB_STEP_SUMMARY;
  const lines: string[] = [];
  let error = "";
  try {
    // In CI this file's own run has a summary, which is not the place for these.
    delete process.env.GITHUB_STEP_SUMMARY;
    console.log = (line: string) => void lines.push(line);
    const key = readKey({ ...settings(), API_PRIVATE_KEYS_DIR: folder });
    await waitForBuild(key, "6700000000", "2.5.4", "53.12.1", { api: apple.origin, pause: 0.01, ...options });
  } catch (thrown) {
    error = (thrown as Error).message;
  } finally {
    console.log = log;
    if (summary !== undefined) process.env.GITHUB_STEP_SUMMARY = summary;
    await apple.close();
  }
  for (const secret of secrets) assert.ok(![...lines, error].join("\n").includes(secret), "a secret was logged");
  return { asked, error, retries: lines.filter((line) => line.includes("Asking again")) };
}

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
/** The upload workflow's runs on one branch: the listing around a start, which the wait after it asks again. */
const uploadsOfBranch = (call: string) => call.includes("mobile-testflight.yml/runs?") && call.includes("&branch=");

function github({
  fail = (_call: string, _count: number) => false,
  uploads = [] as object[],
  sent = ["success"],
  branch = "staging",
  lists = true,
} = {}) {
  const calls: string[] = [];
  const pauses: number[] = [];
  const api = async (path: string, body?: { ref: string }) => {
    const call = body ? `POST ${path} ${JSON.stringify(body)}` : path;
    calls.push(call);
    if (path.endsWith("/dispatches") && lists)
      uploads.push(upload({ id: 9000 + uploads.length, head_sha: COMMIT, status: "queued", conclusion: null }));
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
      branch,
      clock: () => NOW,
      pause: async (seconds) => void pauses.push(seconds),
    });
  return { run, pauses, calls, dispatches: () => calls.filter((call) => call.startsWith("POST ")) };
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
    name: "one failed answer does not end the wait for Apple, whatever failed",
    run: async () => {
      const failed: [Answer, RegExp][] = [
        [failing(500), /answered 500\./u],
        [{ status: 503, body: "<html>Service Unavailable</html>" }, /answered 503\./u],
        [failing(429), /answered 429\./u],
        [{ end: "drop" }, /no whole answer/u],
        [{ end: "cut" }, /no whole answer/u],
      ];
      for (const [answer, line] of failed) {
        const { asked, error, retries } = await waitWith([answer, listed("PROCESSING"), listed("VALID")]);
        assert.equal(error, "", String(line));
        assert.equal(asked, 3, String(line));
        assert.equal(retries.length, 1, String(line));
        assert.match(retries[0]!, line);
        assert.doesNotMatch(retries[0]!, /Try again later|UNEXPECTED_ERROR|html|\n/u);
      }
      // Not `asked`: on a slow machine a good answer may take longer than this too, and is asked for again.
      const silent = await waitWith([{ end: "never" }, listed("VALID")], { timeout: 0.5 });
      assert.equal(silent.error, "");
      assert.match(silent.retries[0]!, /no whole answer \(TimeoutError\)/u);
    },
  },
  {
    name: "the wait gives up after too many failed answers in a row, and an answer in between starts the count again",
    run: async () => {
      const inARow = Array.from({ length: RETRIES }, () => failing(502));
      const down = await waitWith([...inARow, failing(502), listed("VALID")]);
      assert.equal(down.asked, RETRIES + 1);
      assert.match(down.error, /answered 502 .*Try again later.* The upload went through/u);
      const twice = await waitWith([...inARow, listed("PROCESSING"), ...inARow, listed("VALID")]);
      assert.equal(twice.error, "");
      assert.equal(twice.asked, 2 * RETRIES + 2);
    },
  },
  {
    name: "a refused build and a key Apple does not take end the wait at once",
    run: async () => {
      // Each after one failed answer, so that a wait which asks again still knows when not to.
      const refused = await waitWith([failing(503), listed("INVALID"), listed("VALID")]);
      assert.match(refused.error, /^Apple refused build 2\.5\.4 \(53\.12\.1\)/u);
      assert.equal(refused.asked, 2);
      for (const status of [401, 403]) {
        const { asked, error } = await waitWith([failing(503), failing(status), listed("VALID")]);
        assert.match(error, new RegExp(`^App Store Connect answered ${status} `, "u"));
        assert.equal(asked, 2, String(status));
      }
    },
  },
  {
    name: "the wait's time limit holds while Apple still works on the build and while requests fail",
    run: async () => {
      // One pause is longer than the whole wait.
      for (const answer of [listed("PROCESSING"), failing(503)]) {
        const { asked, error } = await waitWith([answer, listed("VALID")], { minutes: 0.001, pause: 0.1 });
        assert.match(error, /^Apple had not finished build 2\.5\.4 \(53\.12\.1\)/u);
        assert.equal(asked, 1);
      }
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
    name: "uploads wait for each other and none is cancelled, and a pull request's newer build replaces its older one",
    run: () => {
      const block = /^concurrency:\n((?: {2}.*\n)+)/mu.exec(workflowText("mobile-testflight.yml"))?.[1] ?? "";
      const settingsFor = (event_name: string) =>
        Object.fromEntries(
          [...block.matchAll(/^ {2}([\w-]+): (.*)\$\{\{ (.*) \}\}$/gmu)].map(([, name, text, expression]) => {
            // These expressions mean the same in JavaScript.
            const value = new Function("github", `return ${expression}`)({ event_name, ref: "refs/pull/1/merge" });
            return [name, text ? text + value : value];
          }),
        );
      assert.deepEqual(settingsFor("workflow_dispatch"), {
        group: "mobile-testflight-upload",
        queue: "max",
        "cancel-in-progress": false,
      });
      // GitHub fails a run whose group has `max` and cancels what is in progress, before its first job.
      assert.deepEqual(settingsFor("pull_request"), {
        group: "mobile-testflight-refs/pull/1/merge",
        queue: "single",
        "cancel-in-progress": true,
      });
    },
  },
  {
    name: "a start goes to the upload workflow on staging, once, even when GitHub takes it and answers with an error",
    run: async () => {
      const start = 'POST /actions/workflows/mobile-testflight.yml/dispatches {"ref":"staging"}';
      const good = github();
      assert.equal((await good.run()).start, true);
      assert.deepEqual(good.dispatches(), [start]);
      // GitHub listed the new upload at once, so the next decision counts it and nothing waited.
      assert.deepEqual(good.pauses, []);
      // An upload GitHub does not list holds the decision six minutes, and is said with a warning, never sent twice.
      const unlisted = github({ lists: false });
      const said = await unlisted.run();
      assert.equal(said.start, true);
      assert.equal(said.warn, true);
      assert.match(said.reason, /did not list it after 6 minutes/u);
      assert.equal(unlisted.pauses.length, 72);
      assert.deepEqual(unlisted.dispatches(), [start]);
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
        // The branch's own listing around the start has a case of its own below.
        const once = github({
          fail: (call, count) => call.includes(part) && !uploadsOfBranch(call) && count === 1,
        });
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
    name: "a failed listing of the started upload is asked again, and the upload is started once",
    run: async () => {
      const after = uploadsOfBranch;
      // The first call is the baseline before the start, the second the first look after it.
      const flaky = github({ fail: (call, count) => after(call) && count === 2 });
      const said = await flaky.run();
      assert.equal(said.start, true);
      assert.equal(said.warn, undefined);
      assert.deepEqual(flaky.pauses, [5]);
      assert.equal(flaky.dispatches().length, 1);
    },
  },
  {
    name: "the workflow runs on pushes to the two channel branches alone, waits in its environment and holds no secret",
    run: () => {
      const workflow = workflowText("mobile-testflight-auto.yml");
      const on = /^on:\n((?: .*\n)+)/mu.exec(workflow)?.[1] ?? "";
      assert.deepEqual(on.match(/^ {2}\S.*$/gmu), ["  push:"]);
      assert.deepEqual(on.match(/^ {4}\S.*$/gmu), [`    branches: [${BRANCHES.join(", ")}]`, "    paths:"]);
      assert.deepEqual(BRANCHES, ["staging", "ui/kolacheee"]);
      assert.deepEqual(workflow.match(/^ +environment:.*$/gmu), ["    environment: testflight-auto"]);
      // The decision comes after the wait, one at a time for both branches, so two never count the same uploads.
      const decide = /^ {2}start-upload:\n((?: {4}.*\n|\n)+)/mu.exec(workflow)?.[1] ?? "";
      assert.match(decide, /^ {4}needs: wait$/mu);
      assert.match(decide, /^ {6}group: testflight-after-merges-decide$/mu);
      assert.match(decide, /^ {6}queue: max$/mu);
      assert.doesNotMatch(decide, /environment:/u);
      assert.doesNotMatch(workflow, /\bsecrets\b/u);
      assert.match(workflow, /^ +run: node scripts\/testflight-after-merges\.mjs$/mu);
    },
  },
  {
    name: "a merge into ui/kolacheee uploads ui/kolacheee, and only that branch's merges and uploads decide for it",
    run: async () => {
      const gh = github({ branch: "ui/kolacheee" });
      assert.equal((await gh.run()).start, true);
      assert.deepEqual(gh.dispatches(), [
        `POST /actions/workflows/mobile-testflight.yml/dispatches ${JSON.stringify({ ref: "ui/kolacheee" })}`,
      ]);
      assert.ok(gh.calls.includes("/git/ref/heads/ui/kolacheee"));
      assert.ok(
        gh.calls.some(
          (call) => call.includes("mobile-testflight-auto.yml/runs?") && call.endsWith("&branch=ui%2Fkolacheee"),
        ),
      );
      // Staging's upload of the same commit is the other channel's build.
      const other = upload({ head_sha: COMMIT, head_branch: "staging" });
      assert.equal(starts({ branch: "ui/kolacheee", uploads: [other] }), true);
      assert.equal(starts({ branch: "staging", uploads: [other] }), false);
      // Apple's limit is for the app, so the other branch's uploads count.
      const busy = Array.from({ length: DAILY_LIMIT }, () => upload({ head_branch: "staging" }));
      const full = decide({ branch: "ui/kolacheee", uploads: busy });
      assert.equal(full.start, false);
      assert.match(full.reason, /Run workflow, from ui\/kolacheee$/u);
    },
  },
  {
    name: "a branch with no TestFlight builds starts nothing",
    run: async () => {
      const gh = github({ branch: "main" });
      await assert.rejects(gh.run(), /main has no TestFlight builds/u);
      assert.deepEqual(gh.calls, []);
    },
  },
  {
    name: "a channel's group must exist and, when internal, get only the builds it is given",
    run: () => {
      const group = (attributes: object) => ({ id: "g", type: "betaGroups", attributes });
      assert.match(groupProblem(undefined, "Staging/UAT") ?? "", /no TestFlight group named "Staging\/UAT"/u);
      assert.match(
        groupProblem(group({ isInternalGroup: true, hasAccessToAllBuilds: true }), "ui/kolacheee") ?? "",
        /Turn off Automatic Distribution/u,
      );
      assert.equal(groupProblem(group({ isInternalGroup: true, hasAccessToAllBuilds: false }), "ui/kolacheee"), null);
      assert.equal(groupProblem(group({ isInternalGroup: false }), "ui/kolacheee"), null);
    },
  },
  {
    name: "a build goes to its channel's group, and an external group's build to Beta App Review once",
    run: async () => {
      for (const [internal, review] of [
        [true, 0],
        [false, 201],
        [false, 409],
        [false, 4090],
        [false, "busy"],
      ] as const) {
        const calls: string[] = [];
        const apple = await startFakeProvider((request, response, body) => {
          const url = new URL(request.url ?? "/", "http://x");
          calls.push(`${request.method} ${url.pathname}${body ? ` ${body}` : ""}`);
          const json = (status: number, answer: unknown) => {
            response.writeHead(status, { "content-type": "application/json" });
            response.end(JSON.stringify(answer));
          };
          if (url.pathname === "/v1/betaGroups") {
            assert.equal(url.searchParams.get("filter[name]"), "ui/kolacheee");
            // Apple's name filter is not exact: a group whose name only starts the same is listed too.
            return json(200, {
              data: [
                { id: "other", type: "betaGroups", attributes: { name: "ui/kolacheee old" } },
                { id: "g7", type: "betaGroups", attributes: { name: "ui/kolacheee", isInternalGroup: internal } },
              ],
            });
          }
          if (url.pathname === "/v1/builds") {
            const b9 = { id: "b9", type: "builds", attributes: { version: "53.12.1" } };
            const b8 = { id: "b8", type: "builds", attributes: { version: "53.11.1" } };
            const inReview = url.searchParams.get("filter[betaAppReviewSubmission.betaReviewState]");
            if (!inReview) return json(200, { data: [b9] });
            assert.equal(inReview, "WAITING_FOR_REVIEW,IN_REVIEW");
            assert.equal(url.searchParams.get("filter[preReleaseVersion.version]"), "2.5.4");
            // A build that is in review itself, as after a re-run, does not stand in its own way.
            return json(200, { data: review === "busy" ? [b9, b8] : review === 409 ? [b9] : [] });
          }
          if (url.pathname === "/v1/betaGroups/g7/relationships/builds") {
            response.writeHead(204);
            return response.end();
          }
          if (url.pathname === "/v1/betaAppReviewSubmissions") {
            return review === 201
              ? json(201, { data: { id: "r", type: "betaAppReviewSubmissions" } })
              : json(409, { errors: [{ code: "STATE_ERROR", detail: "already submitted" }] });
          }
          if (url.pathname === "/v1/builds/b9/buildBetaDetail") {
            const externalBuildState = review === 409 ? "WAITING_FOR_BETA_REVIEW" : "MISSING_EXPORT_COMPLIANCE";
            return json(200, { data: { id: "d", type: "buildBetaDetails", attributes: { externalBuildState } } });
          }
          json(404, { errors: [{ code: "NOT_FOUND", detail: url.pathname }] });
        });
        const { log } = console;
        const summary = process.env.GITHUB_STEP_SUMMARY;
        const lines: string[] = [];
        try {
          delete process.env.GITHUB_STEP_SUMMARY;
          console.log = (line: string) => void lines.push(line);
          const key = readKey({ ...settings(), API_PRIVATE_KEYS_DIR: folder });
          const adding = addToGroup(key, "6700000000", "2.5.4", "53.12.1", "ui/kolacheee", { api: apple.origin });
          // 4090: a 409 for a submission Apple refused, which the build's state shows.
          if (review === 4090) await assert.rejects(adding, /answered 409/u);
          else await adding;
        } finally {
          console.log = log;
          if (summary !== undefined) process.env.GITHUB_STEP_SUMMARY = summary;
          await apple.close();
        }
        const added = `POST /v1/betaGroups/g7/relationships/builds ${JSON.stringify({ data: [{ type: "builds", id: "b9" }] })}`;
        assert.ok(calls.includes(added), String(internal));
        const reviews = calls.filter((call) => call.startsWith("POST /v1/betaAppReviewSubmissions"));
        const submitted = !internal && review !== "busy";
        assert.equal(reviews.length, submitted ? 1 : 0, String(review));
        if (submitted) assert.match(reviews[0]!, /"id":"b9"/u);
        if (review === 4090) continue;
        assert.match(lines.join("\n"), /is in the TestFlight group "ui\/kolacheee"/u);
        if (review === 409) assert.match(lines.join("\n"), /Beta App Review has it already/u);
        if (review === "busy") assert.match(lines.join("\n"), /Apple still reviews build 53\.11\.1/u);
      }
    },
  },
  {
    name: "a missing group stops the build from going anywhere",
    run: async () => {
      const calls: string[] = [];
      const apple = await startFakeProvider((request, response) => {
        calls.push(`${request.method} ${request.url}`);
        response.writeHead(200, { "content-type": "application/json" });
        response.end(JSON.stringify({ data: [] }));
      });
      try {
        const key = readKey({ ...settings(), API_PRIVATE_KEYS_DIR: folder });
        await assert.rejects(
          findGroup(key, "6700000000", "Staging/UAT", { api: apple.origin }),
          /no TestFlight group/u,
        );
        await assert.rejects(
          addToGroup(key, "6700000000", "2.5.4", "53.12.1", "Staging/UAT", { api: apple.origin }),
          /no TestFlight group/u,
        );
      } finally {
        await apple.close();
      }
      assert.ok(calls.every((call) => call.startsWith("GET /v1/betaGroups?")));
    },
  },
]);

rmSync(folder, { recursive: true, force: true });

function settings(): Record<string, string> {
  return { APP_STORE_CONNECT_KEY_ID: KEY_ID, APP_STORE_CONNECT_ISSUER_ID: ISSUER_ID };
}
