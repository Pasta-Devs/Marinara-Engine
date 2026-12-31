#!/usr/bin/env node
// Decides, 30 minutes after a merge into staging or ui/kolacheee that changes the iPhone app, whether to upload that
// branch's app to TestFlight, and starts the iPhone TestFlight workflow on it when it should (#11697). Each of the two
// branches is a release channel, whose builds go to its own TestFlight group (mobile-testflight.yml).
// .github/workflows/mobile-testflight-auto.yml runs it once its wait is over and says why it waits. Every decision ends the run green. A GitHub call that goes on failing
// fails it, so a lost answer never passes for "no upload needed".
import { appendFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

/** The branches whose merges upload: the release channels with TestFlight builds. */
export const BRANCHES = ["staging", "ui/kolacheee"];
const UPLOAD_WORKFLOW = "mobile-testflight.yml";
const MERGE_WORKFLOW = "mobile-testflight-auto.yml";
/** The upload workflow's job that sends the app to Apple. */
const UPLOAD_JOB = "sign-and-upload";
/** Uploads in 24 hours, those started by hand and re-runs included, after which this starts no more. */
export const DAILY_LIMIT = 8;
const DAY = 24 * 60 * 60_000;
/** The waits before each new try, in seconds. With 20 s a call they stay inside the job's ten minutes. */
const RETRY_AFTER = [20, 40, 80];

/**
 * Whether a merge's run starts an upload, and why. Runs are as GitHub's REST API lists them.
 * @param {object} known
 * @param {string} known.commit this run's commit
 * @param {number} known.runNumber this run's number
 * @param {{ run_number: number }[]} known.mergeRuns the runs of this workflow
 * @param {string} known.head staging's newest commit, which an upload would build
 * @param {any[]} known.uploads the runs of the iPhone TestFlight workflow, with `sent` on a failed one that reached Apple
 * @param {number} known.now
 * @param {number} [known.limit]
 * @param {string} [known.branch] the branch that was merged into
 * @returns {{ start: boolean, warn?: boolean, reason: string }}
 */
export function decideUpload({
  commit,
  runNumber,
  mergeRuns,
  head,
  uploads,
  now,
  limit = DAILY_LIMIT,
  branch = "staging",
}) {
  // Not "this commit is no longer staging's head": a merge that leaves the app alone moves the head and has no run here,
  // so the upload would be lost.
  if (mergeRuns.some((run) => run.run_number > runNumber)) {
    return { start: false, reason: "a newer merge that changes the app has its own run, which decides for both" };
  }
  // The workflow's runs on pull requests only build the app.
  const sent = uploads.filter((run) => run.event === "workflow_dispatch");
  // With no newer run, the app is the same at this commit and at the head.
  // ponytail: an upload by hand of a commit between the two is not recognised, which costs one more upload of the same
  // app. Compare the commits' files if that ever happens often.
  // An upload from the other branch is the other channel's build, even of the same commit: it goes to another group.
  const same = sent.find(
    (run) =>
      (run.head_branch ?? branch) === branch &&
      (run.head_sha === head || run.head_sha === commit) &&
      (run.status !== "completed" || run.conclusion === "success" || run.sent),
  );
  if (same) {
    const state = same.status === "completed" ? "has been uploaded" : "is being uploaded";
    return { start: false, reason: `this version of the app ${state} already (commit ${same.head_sha.slice(0, 10)})` };
  }
  // The limit is Apple's, for the app: both branches' uploads count. A re-run uploads again and keeps its run's created_at, so every attempt counts. Of an older run re-run in this time,
  // every attempt but the first does.
  // ponytail: the list gives only the latest attempt's start, so that run's re-runs on earlier days count too, and the
  // limit may be reached early. The attempts endpoint gives each one's start, for one more call each.
  const recent = (time) => now - Date.parse(time) < DAY;
  const attempts = (run) =>
    recent(run.created_at) ? run.run_attempt : recent(run.run_started_at) ? run.run_attempt - 1 : 0;
  const today = sent.reduce((count, run) => count + attempts(run), 0);
  const byHand = `Actions > iPhone TestFlight > Run workflow, from ${branch}`;
  if (today >= limit) {
    return {
      start: false,
      warn: true,
      reason: `${today} uploads were started in the last 24 hours, and the limit is ${limit}. To start one by hand: ${byHand}`,
    };
  }
  // An upload that waits for its turn, by hand or not, is no reason to stand back: the upload workflow's concurrency
  // group keeps every waiting run (`queue: max`), and one of another commit lacks this merge.
  return { start: true, reason: `${today} of the ${limit} uploads allowed in 24 hours were used before it` };
}

/**
 * Asks GitHub, decides and starts the upload. After a failed call it asks everything again, so a start that GitHub took
 * but answered with an error is seen as a running upload and not repeated.
 * @param {object} run
 * @param {(path: string, body?: object) => Promise<any>} run.api a call under the repository's address, POST with a body
 * @param {string} run.commit
 * @param {number} run.runNumber
 * @param {string} [run.branch] the branch that was merged into, one of BRANCHES
 * @param {() => number} [run.clock]
 * @param {(seconds: number) => Promise<unknown>} [run.pause]
 */
export async function uploadAfterMerge({
  api,
  commit,
  runNumber,
  branch = "staging",
  clock = Date.now,
  pause = sleep,
}) {
  if (!BRANCHES.includes(branch))
    throw new Error(`${branch} has no TestFlight builds: only ${BRANCHES.join(" and ")} do`);
  const runs = async (workflow, event, only = "") =>
    (await api(`/actions/workflows/${workflow}/runs?event=${event}&per_page=100${only}`)).workflow_runs;
  for (let failures = 0; ; failures += 1) {
    try {
      // A newer merge decides for this one only on the same branch: the other branch's app is another build.
      const mergeRuns = await runs(MERGE_WORKFLOW, "push", `&branch=${encodeURIComponent(branch)}`);
      const head = (await api(`/git/ref/heads/${branch}`)).object.sha;
      const uploads = await runs(UPLOAD_WORKFLOW, "workflow_dispatch");
      // A run also fails when its wait for Apple does, after the app was sent. Without `filter=all` GitHub lists only the
      // latest attempt's jobs, and an earlier one may have sent it.
      for (const run of uploads) {
        if (run.status !== "completed" || run.conclusion === "success") continue;
        if (run.head_sha !== head && run.head_sha !== commit) continue;
        const { jobs } = await api(`/actions/runs/${run.id}/jobs?filter=all&per_page=100`);
        run.sent = jobs.some((job) => job.name === UPLOAD_JOB && job.conclusion === "success");
      }
      const decision = decideUpload({ commit, runNumber, mergeRuns, head, uploads, now: clock(), branch });
      if (decision.start) {
        // Only this branch's runs: the other branch's upload is not the one this decision started. Its ids before the
        // start are the baseline (the shared list holds only the newest 100 of both branches).
        const mine = () => runs(UPLOAD_WORKFLOW, "workflow_dispatch", `&branch=${encodeURIComponent(branch)}`);
        const before = new Set((await mine()).map((run) => run.id));
        await api(`/actions/workflows/${UPLOAD_WORKFLOW}/dispatches`, { ref: branch });
        // The other branch's run decides right after this one (the workflow lets one decide at a time): it counts this
        // upload against the eight only once GitHub lists it.
        // The wait holds the lock, so the next decision cannot start before the upload counts.
        if (!(await listed(mine, before, pause, clock))) {
          return {
            ...decision,
            head,
            warn: true,
            reason: `${decision.reason}; GitHub still did not list it after ${LIST_WAIT / 60} minutes, so the next decision may not count it`,
          };
        }
      }
      return { ...decision, head };
    } catch (error) {
      if (failures === RETRY_AFTER.length) throw error;
      console.log(`${error.message}. Trying again in ${RETRY_AFTER[failures]} s.`);
      await pause(RETRY_AFTER[failures]);
    }
  }
}

/** How long, in seconds, a decision that started an upload waits for GitHub to list it. */
const LIST_WAIT = 360;

/**
 * Waits until GitHub lists an upload run whose id `before` did not have. A call that fails is tried again. The wait ends
 * after LIST_WAIT seconds by the clock, or by the pauses alone when the clock stands still (a test's).
 */
async function listed(list, before, pause, clock) {
  const start = clock();
  for (let paused = 0; paused < LIST_WAIT && clock() - start < LIST_WAIT * 1000; paused += 5) {
    try {
      if ((await list()).some((run) => !before.has(run.id))) return true;
    } catch (error) {
      console.log(`${error.message}. Asking again.`);
    }
    await pause(5);
  }
  return false;
}

const sleep = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000));

async function main() {
  const {
    GH_TOKEN,
    GITHUB_API_URL,
    GITHUB_REPOSITORY,
    GITHUB_SERVER_URL,
    GITHUB_SHA,
    GITHUB_RUN_NUMBER,
    GITHUB_REF_NAME,
  } = process.env;
  const runNumber = Number(GITHUB_RUN_NUMBER);
  if (!GH_TOKEN || !GITHUB_REPOSITORY || !GITHUB_SHA || !(runNumber > 0)) {
    throw new Error("This runs in GitHub Actions, with the run's token in GH_TOKEN");
  }
  const api = async (path, body) => {
    const response = await fetch(`${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}${path}`, {
      method: body ? "POST" : "GET",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${GH_TOKEN}`,
        "X-GitHub-Api-Version": "2022-11-28",
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    const text = await response.text();
    if (!response.ok)
      throw new Error(`GitHub answered ${response.status} to ${path}: ${text.replace(/\s+/gu, " ").slice(0, 300)}`);
    return text ? JSON.parse(text) : undefined;
  };
  const branch = GITHUB_REF_NAME ?? "staging";
  const { start, warn, reason, head } = await uploadAfterMerge({ api, commit: GITHUB_SHA, runNumber, branch });
  const uploads = `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/workflows/${UPLOAD_WORKFLOW}`;
  const said = start
    ? `Started an upload of ${branch} at ${head.slice(0, 10)} (${reason}). [The uploads](${uploads})`
    : `Started no upload: ${reason}.`;
  if (warn) console.log(`::warning::${said}`);
  else console.log(said);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${said}\n`);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch((error) => {
    console.log(`::error::${error.message}`);
    process.exitCode = 1;
  });
}
