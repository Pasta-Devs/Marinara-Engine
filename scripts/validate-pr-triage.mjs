import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export function extractNamedStep(workflow, stepName) {
  const marker = `      - name: ${stepName}\n`;
  const start = workflow.indexOf(marker);
  assert.notEqual(start, -1, `Missing workflow step: ${stepName}`);

  const contentStart = start + marker.length;
  const nextStep = workflow.indexOf("\n      - ", contentStart);
  const nextJobMatch = workflow.slice(contentStart).match(/\n  [A-Za-z_][A-Za-z0-9_-]*:\s*\n/u);
  const nextJob = nextJobMatch?.index === undefined ? -1 : contentStart + nextJobMatch.index;
  const boundaries = [nextStep, nextJob].filter((boundary) => boundary !== -1);
  const end = boundaries.length > 0 ? Math.min(...boundaries) : undefined;

  return workflow.slice(start, end).trimEnd();
}

export function extractJob(workflow, jobId) {
  const marker = `  ${jobId}:\n`;
  const start = workflow.indexOf(marker);
  assert.notEqual(start, -1, `Missing workflow job: ${jobId}`);

  const contentStart = start + marker.length;
  const nextJobMatch = workflow.slice(contentStart).match(/\n  [A-Za-z_][A-Za-z0-9_-]*:\s*\n/u);
  const end = nextJobMatch?.index === undefined ? undefined : contentStart + nextJobMatch.index;
  return workflow.slice(start, end).trimEnd();
}

export function validatePullRequestTriage() {
  const triageWorkflow = readFileSync(
    new URL("../.github/workflows/pull-request-triage.yml", import.meta.url),
    "utf8",
  ).replace(/\r\n/gu, "\n");
  const reviewSignal = readFileSync(
    new URL("../.github/workflows/owner-approval-review-signal.yml", import.meta.url),
    "utf8",
  ).replace(/\r\n/gu, "\n");
  const reviewEvaluator = readFileSync(
    new URL("../.github/workflows/owner-approval-review.yml", import.meta.url),
    "utf8",
  ).replace(/\r\n/gu, "\n");
  const approvalEvaluator = readFileSync(new URL("./evaluate-owner-approval.mjs", import.meta.url), "utf8");
  const codeOwners = readFileSync(new URL("../.github/CODEOWNERS", import.meta.url), "utf8");
  const codeqlWorkflow = readFileSync(new URL("../.github/workflows/codeql.yml", import.meta.url), "utf8");
  const triggersSectionStart = triageWorkflow.indexOf("\non:\n");
  const triggersSectionEnd = triageWorkflow.indexOf("\nconcurrency:\n", triggersSectionStart);
  const jobsSectionStart = triageWorkflow.indexOf("\njobs:\n");

  assert.notEqual(triggersSectionStart, -1, "Missing workflow trigger section");
  assert.notEqual(triggersSectionEnd, -1, "Missing end of workflow trigger section");
  assert.notEqual(jobsSectionStart, -1, "Missing workflow jobs section");
  const triggersSection = triageWorkflow.slice(triggersSectionStart + 1, triggersSectionEnd);
  assert.match(
    triggersSection,
    /on:\s*\n\s*pull_request_target:\s*\n\s*types:\s*\[opened,\s*reopened,\s*edited,\s*synchronize,\s*ready_for_review\]\s*\n\s*branches:\s*\[staging,\s*main\]/u,
  );

  const jobIds = [
    ...triageWorkflow.slice(jobsSectionStart + "\njobs:\n".length).matchAll(/^  ([A-Za-z_][A-Za-z0-9_-]*):\s*$/gmu),
  ].map((match) => match[1]);
  assert.ok(jobIds.includes("branch-policy"));
  assert.ok(jobIds.includes("owner-approval"));
  assert.ok(jobIds.includes("template-check"));
  assert.doesNotMatch(triageWorkflow, /pull_request_review|github\.event\.review/u);

  const ownerApprovalJob = extractJob(triageWorkflow, "owner-approval");
  assert.match(ownerApprovalJob, /if: github\.event\.pull_request\.base\.ref == 'staging'/u);
  assert.match(ownerApprovalJob, /statuses: write/u);
  assert.match(ownerApprovalJob, /ref: \$\{\{ github\.event\.pull_request\.base\.sha \}\}/u);
  assert.match(ownerApprovalJob, /PASTA_DEVS_MEMBERS_TOKEN/u);
  assert.match(ownerApprovalJob, /run: node scripts\/evaluate-owner-approval\.mjs/u);
  assert.doesNotMatch(ownerApprovalJob, /github\.event\.pull_request\.head/u);

  assert.match(reviewSignal, /on:\n  pull_request_review:\n    types: \[submitted, edited, dismissed\]/u);
  assert.match(reviewSignal, /permissions: \{\}/u);
  assert.doesNotMatch(reviewSignal, /secrets\.|github\.token|actions\/checkout|PASTA_DEVS_MEMBERS_TOKEN/u);

  assert.match(
    reviewEvaluator,
    /on:\n  workflow_run:\n    workflows: \[Owner Approval Review Signal\]\n    types: \[completed\]/u,
  );
  // GitHub runs the evaluator on main, where a cancelled run is a failed check; a superseded run ends in the script.
  assert.doesNotMatch(reviewEvaluator, /^\s*concurrency:/mu);
  assert.match(reviewEvaluator, /SIGNAL_RUN_ID: \$\{\{ github\.event\.workflow_run\.id \}\}/u);
  assert.match(reviewEvaluator, /statuses: write/u);
  assert.match(reviewEvaluator, /ref: \$\{\{ github\.event\.repository\.default_branch \}\}/u);
  assert.match(reviewEvaluator, /GET \/repos\/\{owner\}\/\{repo\}\/commits\/\{commit_sha\}\/pulls/u);
  assert.match(reviewEvaluator, /commit_sha: context\.payload\.workflow_run\.head_sha/u);
  // Fork PRs: their commits are not listed for this repository, so open PR heads are matched instead.
  assert.match(reviewEvaluator, /pullRequest\.head\.sha === context\.payload\.workflow_run\.head_sha/u);
  assert.match(reviewEvaluator, /PASTA_DEVS_MEMBERS_TOKEN/u);
  assert.match(reviewEvaluator, /run: node scripts\/evaluate-owner-approval\.mjs/u);
  assert.doesNotMatch(reviewEvaluator, /ref:.*workflow_run|head_repository/u);

  assert.match(approvalEvaluator, /\/orgs\/\$\{encodeURIComponent\(organization\)\}\/memberships\//u);
  assert.match(approvalEvaluator, /membership\.state === "active"/u);
  assert.match(approvalEvaluator, /membership\.role === "admin" \|\| membership\.role === "member"/u);
  assert.match(approvalEvaluator, /latestOwnerReview\?\.state === "APPROVED"/u);
  assert.match(approvalEvaluator, /latestOwnerReview\.commit_id === headSha/u);
  assert.match(approvalEvaluator, /\/statuses\/\$\{encodeURIComponent\(headSha\)\}/u);
  assert.match(approvalEvaluator, /Owner approval for outside contributors/u);

  const exemptionStep = extractNamedStep(triageWorkflow, "Exempt trusted contributor");
  assert.equal(
    exemptionStep,
    [
      "      - name: Exempt trusted contributor",
      '        if: contains(fromJSON(\'["MEMBER","OWNER","COLLABORATOR"]\'), github.event.pull_request.author_association)',
      '        run: echo "Trusted contributor; pull request template validation is not required."',
    ].join("\n"),
  );

  const templateStep = extractNamedStep(triageWorkflow, "Check Pull Request body against template");
  assert.match(
    templateStep,
    /if: >-\n\s*!contains\(fromJSON\('\["MEMBER","OWNER","COLLABORATOR"\]'\), github\.event\.pull_request\.author_association\)/u,
  );

  assert.match(codeOwners, /^\* @SpicyMarinara$/mu);
  assert.match(codeqlWorkflow, /pull_request:\s*\n\s*branches:\s*\[main, staging\]/u);

  // A nightly scheduler may dispatch staging tests, but must never execute
  // candidate code with its write token or inside the default branch cache.
  const browserWorkflow = readFileSync(new URL("../.github/workflows/playwright.yml", import.meta.url), "utf8");
  const nightly = extractJob(browserWorkflow, "nightly");
  assert.match(nightly, /if: github\.event_name == 'schedule'/u);
  assert.match(nightly, /actions: write/u);
  assert.doesNotMatch(nightly, /uses:/u);
  assert.deepEqual(
    [...nightly.matchAll(/^\s+run: (.+)$/gmu)].map((match) => match[1]),
    ['gh api --method POST "repos/$GH_REPO/actions/workflows/playwright.yml/dispatches" -f ref=staging'],
  );
  // The full-run report runs repository code with a read-only token; the job that files it has the only write token
  // and runs no repository code or action, on staging alone. It reads the workflow's runs to skip an out-of-date report.
  const nightlyReport = extractJob(browserWorkflow, "nightly-report");
  assert.match(nightlyReport, /github\.event_name == 'workflow_dispatch'/u);
  assert.doesNotMatch(nightlyReport, /^\s+[\w-]+: write\s*$/mu);
  const nightlyIssue = extractJob(browserWorkflow, "nightly-issue");
  assert.match(nightlyIssue, /needs: nightly-report\n/u);
  assert.match(nightlyIssue, /needs\.nightly-report\.result == 'success' && github\.ref == 'refs\/heads\/staging'/u);
  assert.deepEqual(
    [...nightlyIssue.matchAll(/^\s+([\w-]+): (read|write)\s*$/gmu)].map((match) => `${match[1]}: ${match[2]}`),
    ["actions: read", "issues: write"],
  );
  assert.doesNotMatch(nightlyIssue, /uses:|\b(?:node|pnpm|npx|bash \.|\.\/)/u);
  const browserRevision = extractJob(browserWorkflow, "revision");
  assert.match(browserRevision, /if: github\.event_name != 'schedule'/u);
  // It reads only package.json, for the Playwright image version.
  assert.match(browserRevision, /permissions:\n\s+contents: read\n\s+outputs:/u);
  assert.match(
    browserRevision,
    /full: \$\{\{ github\.event_name == 'workflow_dispatch' \|\| github\.base_ref == 'main' \}\}/u,
  );
  const browserCheckouts = [...browserWorkflow.matchAll(/^\s+ref: (.+)$/gmu)];
  assert.ok(browserCheckouts.length > 0);
  for (const checkout of browserCheckouts) assert.equal(checkout[1], "${{ github.sha }}");
  for (const jobId of [
    "node",
    "node-shards",
    "smoke",
    "desktop-chromium-shards",
    "mobile-chromium-shards",
    "mobile-webkit-shards",
  ]) {
    const job = extractJob(browserWorkflow, jobId);
    // The verdict needs the revision and the shards it judges; every other job needs the revision alone.
    const needs = job.match(/^\s+needs: (.+)$/mu);
    assert.ok(needs, `${jobId} must declare needs`);
    assert.equal(needs[1], jobId === "node" ? "[revision, node-shards]" : "revision");
    assert.doesNotMatch(job, /^\s+[\w-]+: write\s*$/mu);
    if (jobId === "smoke") {
      assert.ok(job.includes("if: github.event_name == 'push' && needs.revision.outputs.full != 'true'"));
    } else if (!jobId.startsWith("node")) assert.ok(job.includes("if: needs.revision.outputs.full == 'true'"));
  }
  // The shard count is written in three places; a shrunk matrix must not pass a verdict over unrun files.
  const nodeShards = extractJob(browserWorkflow, "node-shards");
  const shardMatrix = nodeShards.match(/^\s+shard: \[([0-9, ]+)\]$/mu);
  assert.ok(shardMatrix, "node-shards must list its shards");
  const shardTotal = shardMatrix[1].split(",").length;
  assert.deepEqual(
    shardMatrix[1].split(",").map((value) => Number(value.trim())),
    Array.from({ length: shardTotal }, (_, index) => index + 1),
  );
  assert.match(
    nodeShards,
    new RegExp(`^\\s+name: node-regressions \\$\\{\\{ matrix\\.shard \\}\\}/${shardTotal}$`, "mu"),
  );
  assert.match(
    nodeShards,
    new RegExp(`^\\s+run: pnpm regression --shard \\$\\{\\{ matrix\\.shard \\}\\}/${shardTotal}$`, "mu"),
  );
  // The verdict only reports, so its name is all that ties it to the required check.
  const verdict = extractJob(browserWorkflow, "node");
  assert.match(verdict, /^\s+name: complete-node-regressions$/mu);
  assert.match(verdict, /SHARDS_RESULT: \$\{\{ needs\.node-shards\.result \}\}/u);
  // It is a required check on staging (#10605), and a skipped required check counts as passed, so it must run after a
  // failed or cancelled shard and fail unless every shard succeeded.
  assert.match(
    verdict,
    /^ {4}if: always\(\) && github\.event_name != 'schedule'$/mu,
    "complete-node-regressions must run after a failed or cancelled shard",
  );
  assert.equal(verdict.match(/\bexit 0\b/gu)?.length, 1, "complete-node-regressions must pass in one place only");
  assert.match(
    verdict,
    /if \[\[ "\$SHARDS_RESULT" == "success" \]\]; then\s+exit 0\s+fi\s+echo "Shard result: \$SHARDS_RESULT"\s+exit 1$/u,
    "complete-node-regressions must fail unless every shard succeeded",
  );

  const prChecks = readFileSync(new URL("../.github/workflows/pull-request-checks.yml", import.meta.url), "utf8");
  const requiredSmoke = extractNamedStep(extractJob(prChecks, "validate-smoke"), "Run required Chromium smoke suite");
  assert.match(requiredSmoke, /if: github\.base_ref == 'staging'/u);
  assert.match(requiredSmoke, /run: pnpm smoke:ui/u);
  assert.match(requiredSmoke, /PLAYWRIGHT_ONLY_PROJECT: desktop/u);
  // pnpm-validate is the required check, so it must judge every worker, even after one fails or is skipped.
  const workers = ["validate-check", "validate-guards", "validate-smoke"];
  const prVerdict = extractJob(prChecks, "pnpm-validate");
  assert.match(prVerdict, /^ {4}if: always\(\)$/mu, "pnpm-validate must run after a failed worker");
  assert.match(
    prVerdict,
    /RESULTS: \$\{\{ join\(needs\.\*\.result, ' '\) \}\}/u,
    "pnpm-validate must read every result",
  );
  assert.match(prVerdict, /if \[\[ "\$result" != "success" \]\]; then\s+exit 1/u, "pnpm-validate must fail a worker");
  const verdictNeeds = prVerdict.match(/^\s+needs: \[([^\]]*)\]$/mu);
  assert.ok(verdictNeeds, "pnpm-validate must declare needs");
  const neededJobs = verdictNeeds[1].split(",").map((jobId) => jobId.trim());
  for (const jobId of workers) assert.ok(neededJobs.includes(jobId), `pnpm-validate must need ${jobId}`);
  for (const jobId of ["pnpm-validate", ...workers]) {
    assert.doesNotMatch(extractJob(prChecks, jobId), /continue-on-error/u, `${jobId} must not continue on error`);
  }
}

// Run the same script GitHub executes, with only the calls the freeze is allowed to make.
async function testPullRequestFreeze() {
  const workflow = readFileSync(
    new URL("../.github/workflows/issue-status-from-prs.yml", import.meta.url),
    "utf8",
  ).replace(/\r\n/gu, "\n");
  const source = extractNamedStep(workflow, "Explain the freeze before closing").split("script: |\n")[1];
  assert.ok(source);
  const AsyncFunction = (async () => {}).constructor;
  const run = new AsyncFunction("github", "context", source);
  const repo = { owner: "Pasta-Devs", repo: "example" };
  const context = { repo, payload: { pull_request: { number: 42 }, sender: { login: "someone-else" } } };
  const calls = [];
  let permission = "read";
  let state = "open";
  const comments = [];
  const events = [];
  const github = {
    rest: {
      repos: {
        getCollaboratorPermissionLevel: async (target) => {
          assert.deepEqual(target, { ...repo, username: "author" });
          return { data: { permission } };
        },
      },
      pulls: {
        get: async () => ({ data: { state, user: { login: "author" }, draft: true } }),
        update: async (target) => {
          assert.deepEqual(target, { ...repo, pull_number: 42, state: "closed" });
          calls.push("close");
        },
      },
      issues: {
        listComments: async () => ({ data: comments }),
        listEvents: async () => ({ data: events }),
        createComment: async ({ body, ...target }) => {
          assert.deepEqual(target, { ...repo, issue_number: 42 });
          assert.match(body, /Il Dottore/u);
          assert.match(body, /temporary code freeze/iu);
          comments.push({ user: { login: "github-actions[bot]" }, body });
          calls.push("notice");
        },
      },
    },
    paginate: async (method) => (await method()).data,
  };
  for (permission of ["write", "admin"]) await run(github, context);
  state = "closed";
  permission = "read";
  await run(github, context);
  state = "open";
  events.push({ event: "reopened" });
  await run(github, context);
  events.pop();
  permission = undefined;
  await assert.rejects(run(github, context), /permission/iu);
  permission = "read";
  const post = github.rest.issues.createComment;
  github.rest.issues.createComment = async () => {
    throw new Error("Cannot post");
  };
  await assert.rejects(run(github, context), /Cannot post/u);
  assert.deepEqual(calls, []);
  // If a maintainer reopens the PR during the notice, the pending job must leave it alone.
  github.rest.issues.createComment = async (target) => {
    await post(target);
    events.push({ event: "reopened" });
  };
  await run(github, context);
  assert.deepEqual(calls, ["notice"]);
  comments.length = 0;
  calls.length = 0;
  events.length = 0;
  github.rest.issues.createComment = post;
  const close = github.rest.pulls.update;
  github.rest.pulls.update = async () => {
    throw new Error("Cannot close");
  };
  await assert.rejects(run(github, context), /Cannot close/u);
  assert.deepEqual(calls, ["notice"]);
  // A retry reuses the bot's notice, never a contributor's imitation.
  github.rest.pulls.update = close;
  permission = "none";
  await run(github, context);
  assert.deepEqual(calls, ["notice", "close"]);
  comments[0].user.login = "author";
  await run(github, context);
  assert.deepEqual(calls.slice(-2), ["notice", "close"]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await testPullRequestFreeze();
  validatePullRequestTriage();
  console.info("Pull request workflow gates are stable and use a trusted token-backed staging approval status.");
}
