# Dottore

Dottore reviews pull requests from GitHub Actions. On request he builds a bundle of the change, has a small model read
the code around it, a large model claim defects and check each claim against the code, and posts a walkthrough, a
review thread per confirmed defect and the **Dottore Review** commit status. When asked, he repairs his own findings,
and he approves a head he found viable once its checks pass. Everything a maintainer sets lives in repository
settings (**Settings → Secrets and variables → Actions**) and in `rules.json`; outside its price table, the code
names no model and no provider.

CodeRabbit reviews pull requests into staging first. Dottore reviews in its place while CodeRabbit is rate limited, and
on request (see [CodeRabbit and Dottore](#coderabbit-and-dottore)).

## Files

| File                                      | What it is                                                                                                                                                                                                                                |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dottore_review.py`                       | The reviewer: bundle building, the three roles, rendering, posting, thread resolution, the repair request, approval and the commit status. One file, no package.                                                                          |
| `reviewer-prompt.md`                      | The prompts: one `## ` section per role, plus the voice, output and verdict shapes they share. It names no model.                                                                                                                         |
| `rules.json`                              | This repository's review policy, read from the pull request's **base** branch, never its head (see Rules).                                                                                                                                |
| `requirements.txt`                        | The two SDKs the reviewer imports, `openai` and `anthropic`.                                                                                                                                                                              |
| `chibi/`                                  | Dottore's chibis, a few poses per verdict and three for the command status window, served raw from the tooling checkout the workflow pinned.                                                                                              |
| `../workflows/dottore-review.yml`         | The trusted review workflow: `workflow_dispatch` here, `workflow_call` for another repository. Jobs: examination, repair check (resolves repaired threads), discharge (approval), repair and repair push.                                 |
| `../workflows/dottore-review-command.yml` | Dispatcher for `/dottore` comments and the autofix tick box (`issue_comment`).                                                                                                                                                            |
| `../workflows/dottore-review-auto.yml`    | Dispatcher for pull request events (`pull_request_target`): Dottore's own repair pushes, and every event when `DOTTORE_AUTO_REVIEW` is `true`.                                                                                            |
| `../workflows/dottore-review-approve.yml` | Dispatcher that re-tries the approval when a listed check workflow finishes on a discharged head.                                                                                                                                         |
| `../workflows/coderabbit-review-gate.yml` | Sets the Dottore Review status from CodeRabbit's review, asks Dottore to review while CodeRabbit is rate limited, and keeps CodeRabbit off pull requests into the default branch (see [CodeRabbit and Dottore](#coderabbit-and-dottore)). |

The dispatchers read the event and call `gh workflow run` on the trusted workflow at the pull request's base ref; they
check out and run no pull request code. The review job checks out the reviewer from the commit of the workflow file
itself (`job.workflow_sha`), reads `rules.json` from the base branch, and fetches the head without executing it.

## Asking for a review

Only open pull requests marked **Ready for review** are reviewable. Automatic, manual and direct workflow requests
all read live readiness before model work and publication. Closed, merged, draft or unverifiable PRs are withheld
without publishing a review checkpoint. With `DOTTORE_AUTO_REVIEW` on, marking a draft Ready starts a review; the last
published checkpoint still selects an incremental review when the PR has one.

Examination does **not** wait for CI. Only approval waits for the required checks, a completed viable review and
resolved threads. An ordinary review request does not post an approval-waiting notice; `/dottore approve` explicitly
asks for that approval check.

Each model attempt, including a retry, checks readiness. SDK retries are disabled so the existing outer retry loop
owns every request. During a response, the existing stream watchdog shares a readiness check at most once per
15 seconds **when events arrive**, and closes the stream when it observes a draft, closed PR or unavailable evidence.
This is not an independent cancellation poll: an already-started silent request can wait for its existing network
read timeout (180/360 seconds, or the role/remaining-deadline allowance for submit-only calls). Thinking timeouts are
unchanged, and a request already sent cannot be undone. Publication and each GitHub mutation check readiness again.
Repairs also check before exposing the model key and before publishing a patch; an already-running Claude Code
repair may make further turns and finish locally, but its patch is not pushed while the PR is draft.

The shared runtime takes effect for a base branch when that branch uses the updated reviewer; Marinara-Agents must
also update its immutable Engine workflow pin. Default-branch dispatchers and reviews into `main` take their code
from `main`, so staging changes do not activate those copies before a normal release.

Reviews start on request, or from the CodeRabbit gate (see [CodeRabbit and Dottore](#coderabbit-and-dottore)). A
repository owner, organisation member or collaborator comments on the pull request:

| Comment            | What happens                                                                                             |
| ------------------ | -------------------------------------------------------------------------------------------------------- |
| `/dottore`         | Reviews what changed since Dottore's last review of the pull request, or everything when there was none. |
| `/dottore full`    | Reviews the whole pull request again.                                                                    |
| `/dottore autofix` | Repairs the open findings once (see Autofix).                                                            |
| `/dottore approve` | Checks whether the head can be approved and replies with what is still missing (see Approval).           |

The command gets a progress window on the pull request, which the review turns into "Concluded" when it posts. A
review can also be started from **Actions → Dottore Review → Run workflow** with the pull request number and a mode.
With `DOTTORE_AUTO_REVIEW` set to `true`, a pull request is also reviewed when it opens, is marked ready for review or
gets a push; a draft waits until it is ready. Only pull requests into the branches `DOTTORE_BASE_REFS` names are
reviewed; a request on another gets a reply saying so. To keep Dottore to requests and the gate, disable the
**Dottore Review Auto Dispatch** workflow under Actions: a repair Dottore pushes then also waits for the next `/dottore`.

A review posts:

- **The walkthrough**, one comment per pull request, updated in place: the verdict in its title, Dottore beside it, the
  counts, the change summary, the defects table, the optional notes, any failed or blocking checks, the autofix box,
  then, folded, his review notes (the other control checks, open questions, observations and lab notes) and a repair
  prompt for an agent of your own, which opens by telling the agent to verify each finding before changing code. The last
  reviewed head and the open repair contracts ride in HTML comments inside it, so the next review knows where it left off.
  An incremental review sees only the commits since that head, so it keeps the summary it finds and adds a
  `Since <head>:` line of its own beneath it, the last three kept; a full review writes the summary afresh.
- **A review thread per confirmed defect**, at its line: the severity and title, one plain sentence on what breaks, the
  suggested fix, one quote in his voice, and, folded under Details, the full explanation, the other acceptable fixes
  and the proof expected (only that fold is trimmed when a finding runs long). A footer names the two ways it gets
  resolved: a push Dottore re-examines, or the autofix box. A new defect within 20 lines of, or in the same function
  as, a thread that round found repaired is posted as a reply in that thread instead of a new one, and the thread stays
  open on it.
- **The `Dottore Review` commit status**: success once the review is posted, whatever it found, with the verdict and
  the counts in its text; failure only when the review did not run or did not finish, for any reason but a model
  quota or rate limit.

Only the final commit status is published. Follow the Actions run while examination is in progress. If readiness
cannot be confirmed before publication, that run adds no status, so it cannot strand a pending state. Statuses
already published by earlier runs are unchanged.

The verdicts: **Viable** (nothing found) and **Viable, With Notes** (nitpicks or warnings only) discharge the head;
**Repair Required** (defects or a blocking proof gap open) and **Specimen Unstable** (a high or blocking defect, or a
failed control) hold it; **Specimen Unexamined** means the review did not finish, so nothing is reported as found.
**Examination Incomplete** means the checker judged some candidates but not all, usually for lack of time: the head is
recorded with the unjudged ones, the status fails, and the next review is incremental and judges them, with or without
new changes, beside its own candidates by severity. An unjudged removed line, or unjudged candidates too long for the
walkthrough comment even without their repair contracts, are not carried, so the head stays unrecorded and the next
review is full; a carried candidate whose file is gone is dropped. A head with no new diff
since the last examination (a base merge that left nothing new, a repeated `/dottore`) keeps that examination's
walkthrough and verdict, recorded for the new head; `/dottore full` examines it afresh.

## How a review runs

A full review reads the pull request's whole diff. An incremental one reads the diff from the last reviewed head. When the
pull request has merged its base branch since then, code merges the same base into that head and diffs from the result, so
the review does not read what the base branch brought. If that merge conflicts, code takes the base branch's side of each
conflict (`git merge-tree -X ours`, with the base branch as the first commit). Inside a conflict, the review then reads the
head's lines that the base branch does not have, and the base branch's lines that the resolution dropped. Outside the
conflicts it reads what the pull request changed since the last reviewed head. The review is full when git fails, or when a
conflict is not between lines of text: a file changed on one side and deleted on the other, a file renamed to two names, a
binary file, a submodule, or a file against a folder.

Code then builds a bundle for each packet of the pull request: the PR description, the changed code at the head with
its changes marked and the code around it, the definitions it reads, the same-file functions it calls two hops deep,
where changed names are used elsewhere, the diff of changed files that are not code, the path rules and a guidance
index. It lists by name, without contents, the tracked tests named after a changed file, and, when the pull request
changes a file under `.github/`, the repository's Actions variables (never its secrets). Then three roles run on two
models (see Models): the small model reads, the large one judges.

Changed test files are listed by name and not shown while the packet has changed production code to quote, which keeps a
normal review's cost down. A packet without any, such as that of a pull request that changes only tests, shows its changed
tests in the same way and within the same size limits: test code with its changes marked, and other test files, such as
fixtures, as a diff. A production file that is deleted or only renamed has nothing to quote. The packet still says how
many of its tests are not shown, such as a deleted one or one whose name the reading tools refuse.

A packet that shows none of its changed code, such as one that only deletes files, is still reviewed. The walkthrough
then says beneath its verdict that the changed code was not read, and names the files. The verdict and the
**Dottore Review** status are set as for any other review.

The finder and checker, but not the scouts, also see the first two issues the description closes (`Closes #N`,
`Fixes #N`, `Resolves #N`). GitHub links closing issues only on pull requests into the default branch, so the keywords
are read from the description, and an issue linked only by a plain mention or from the sidebar is not shown. Of each
issue they see the title and the sections that say what the change must do or leave alone (Expected behavior,
Requested behavior or change, Proposed solution, Proposed package or change, Scope and Not in scope, and their common
variants), up to 1,000 characters. An issue with none of those sections shows the first 500 characters of its body.

- **`scout`** reads outward from the bundle with the read-only tools and keeps places as it reads: the callers in other
  files, imported definitions and what the changed values flow into. Each packet's changed functions are split into
  shares, one scout per share, and the scouts run at once, so the reading takes one scout's time. Code quotes the places
  into the bundle. A scout names no defect. A scout whose call fails after it has kept places ends with them; one
  that fails before is noted and its share keeps the code-built bundle.
- **`finder`** makes one call with no tools on the bundle and claims defects at changed lines. A packet with more than
  150 changed lines of code is reviewed in parts instead: one call per part, each with the whole bundle in view and told
  which changed functions are its own. A smaller packet whose reply thinks to its output cap is sent again whole and in
  two parts at once (see Role limits). The reports of a packet's parts are merged like those of finder copies: a finding
  outside a part's own changes is kept, and findings within 3 lines of each other become one, the most severe.
- **`verify`** (the checker) judges the finder's claims, one call per file, with the bundle and the code around each
  candidate in view and a few reads for what is still out of reach. Only confirmed findings are published; a confirmed
  claim whose defect differs from its wording carries the finding text the checker wrote. A confirmation whose quoted
  evidence does not match the head is withheld and counted under Verification Coverage.

What gets published depends on kind, not severity. Every finding is a defect, low included: each gets a review thread,
as a CodeRabbit finding does, and any of them makes the verdict Repair Required (Specimen Unstable from high up), so a
low finding is carried across reviews, repaired by autofix and resolved before merge like any other. Severity grades the
size of the repair. Nitpicks are notes: they are listed under Optional notes, at most two, get no thread, and leave
the verdict Viable, With Notes, a green box that says nothing is required. Facts are written plainly; his voice is kept
to the quotes. The walkthrough states the verdict once in its title, with a remark in his voice and
one of his chibis beside the verdict box and the counts (`chibi/`, a few poses per verdict, both chosen by the head SHA
and served raw from the pinned tooling checkout; the command status window has poses of its own, so the two comments
never show the same one); the commit status carries the same verdict with the counts. A walkthrough posted after the pull request got a new push
says the head has moved past the commit it examined. The repair
contracts of the defects are repeated at the end of the walkthrough as a prompt for an agent of your own, for a pull
request Dottore cannot push to.

On a later review, the checker also re-judges Dottore's open threads on the files that review changed, in parallel
with the finder: one call per packet, with each thread's finding and repair contract. A thread it finds repaired, with
evidence quoted from the head, gets a reply in voice and is resolved; one a person has replied to, or one whose finding
that review raised again, stays open. Threads on files the review left alone are not checked.

The repair contracts of earlier findings are carried in the walkthrough and shown to the finder on each later review.
A contract whose thread is resolved, by Dottore or by a person, is dropped. One whose thread a repository owner, member
or collaborator replied to is shown as disposed, with the reply, and the finder is told not to raise it again unless new code changes the input the
reply names. A reply that only says a fix is coming also marks the contract disposed; the thread still holds the
approval until someone resolves it.
GitHub refuses to resolve a thread without `contents: write`, so a separate `resolve` job does it with that
permission; it checks out no code and holds no model key, and runs only when a review found a repair. A repository that
calls the shared workflow, such as Marinara-Agents, must grant `contents: write` in its caller too.

The finder and checker send the bundle about once each, so a review's cost is the bundle's size times the models'
prices. A packet reviewed in parts sends it once per part, and the parts after the first read it from the provider's
cache. A role given reads resends its whole conversation on every turn, so reads belong to the cheapest role that can
use them: the scout. Each `Dottore telemetry:` line reports per role the dollars spent and `prompt_x_bundle`, the prompt
tokens sent per bundle token. A one-call role sits near 1 and a finder near its number of parts. A number far above that
means a role is reading.

Each role has one prompt section in `reviewer-prompt.md`, which names no model, so either model can come from any
provider. A new setting applies from the next review. In Marinara-Agents, set them in the Agents repository: its
wrapper workflow passes its own secrets and variables to the shared review.

## Autofix

Dottore repairs its open findings only on a pull request where someone asked: by ticking **Let Dottore fix the open
findings on this PR** in the walkthrough, or by commenting `/dottore autofix` once. Both count only from someone with
write access; a read or triage collaborator's request is ignored. While the box is ticked, each review that leaves findings open is followed by a repair; after
three Dottore repairs in a row with no push from a person, it stops and says so (`MAX_AUTOFIX_ROUNDS` in
`dottore_review.py`). The repair is reviewed again by the auto dispatcher; with that workflow disabled, the next
review waits for a `/dottore` comment, so each repair is one `/dottore` away. Repairs go to the pull request's own
branch, in this repository or in the fork it comes from. A fork's branch takes them only when its author left **Allow
edits and access to secrets by maintainers** (**Allow edits from maintainers** on a fork without workflows) ticked; a
fork owned by an organisation has no such option. Otherwise Dottore says so, and the repair prompt at the end of the
walkthrough is the way to repair it. The pushed commit names the findings it repairs, carries the
runner's own account of the change, and ends with a `Dottore-Autofix` trailer that counts the rounds.

A repair runs in two jobs after the review job:

- **`fix`** checks out the head, gives the open threads to Claude Code (`claude -p`) with only file tools that reach
  nothing outside the checkout (read, edit, write, search; no shell), none of the head's own Claude Code settings, hooks
  or MCP servers, on the small model (see Models), and no GitHub write token. A patch containing the small model's key
  in plain text is discarded. The job runs no code from the head, not even its checks: every secret a job names is in
  that job's runner for all of its steps, and a run dispatched on the base branch saves caches in that branch's scope.
  The pull request's own CI checks the repair after the push.
- **`push`** commits the patch with a `Dottore-Autofix:` trailer and pushes it with the Dottore GitHub App's token,
  because a push made with `GITHUB_TOKEN` starts no CI and no review. That push starts the pull request's CI and the
  next review, whose repair check resolves the threads the code confirms. A repair that changed nothing, met a branch
  that moved meanwhile, or was rejected by the push (one editing a workflow file, which the App's token cannot push,
  so the repair is told not to) is reported in a comment instead, and so is any other failure of the push job.

The App needs **Contents: Read and write** on the repository, installed there, with its ID and private key in the
`DOTTORE_APP_ID` and `DOTTORE_APP_PRIVATE_KEY` secrets. A calling workflow passes both.

## Approval

Dottore approves a pull request's head, as a signal only, when all of these hold:

- its examination of that head ended **Viable** or **Viable, With Notes**;
- none of its threads are unresolved, including ones a person answered;
- every check the base branch's rulesets require has passed, or, where they require none, every check on the head.

The approval is tried when a review ends, when a workflow named in `dottore-review-approve.yml` finishes (here the five
that report staging's required checks), and when someone comments `/dottore approve`; that comment gets a reply naming
what is still missing. When a new head arrives, the next review or approval check dismisses Dottore's approval of the
earlier one. No ruleset counts the approval: they require none, and the owner-approval check counts only the owner's.

GitHub accepts it only when the repository allows it, under **Settings → Actions → General → Workflow permissions →
Allow GitHub Actions to create and approve pull requests**. Without that, the approval step logs a warning and the review
is unaffected. A repository that calls the shared workflow keeps its own copy of `dottore-review-approve.yml`, listing
the workflows that report its required checks.

## CodeRabbit and Dottore

CodeRabbit reviews every ready pull request into staging, then each push to it, reading only the commits since its
last review (`.coderabbit.yaml`). The **Dottore Review** status is the required review for either reviewer.
`coderabbit-review-gate.yml` sets it from CodeRabbit's `CodeRabbit` check run on the pull request's current head:

| CodeRabbit on the head   | What the gate does                                                                                                                                                                                                                                                                                     |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Finished its review      | Sets **Dottore Review** to success, linked to that review.                                                                                                                                                                                                                                             |
| Rate limited, or skipped | Asks Dottore to review the head, from the last head either reviewer passed, and his review sets the status. A head that only merged staging in has nothing new, so he passes it without a model call, unless the merge conflicted and its resolution differs from staging there: then he reviews that. |
| Failed                   | Nothing.                                                                                                                                                                                                                                                                                               |

Dottore is not asked for a draft, a head that already passed, or a pull request he is already reviewing (unless that
review failed). CodeRabbit skips a pull request whose description says `@coderabbitai ignore` anywhere, even in prose
about the keyword, so Dottore reviews such a pull request into staging in its place. A skip also covers a branch cut before
automatic reviews were turned on: CodeRabbit reads a member's `.coderabbit.yaml` from the pull request's head, so that
branch still has them off until it merges staging. When Dottore cannot finish a review, he leaves a head CodeRabbit
already passed as it is.

A review's findings are review threads, which the ruleset requires resolved before the merge, whoever posted them.
With `DOTTORE_AUTO_REVIEW` off, Dottore reviews only for the gate and on request.

If no review sets the status, comment `@coderabbitai review`; it also passes a head with nothing new to review. An
owner, member or collaborator can comment `/dottore` instead. If Dottore cannot finish the review he was
asked for, ask CodeRabbit again once its rate limit resets: the comment says when.

CodeRabbit reviews every pull request into the default branch, whatever its settings say, so the gate adds
`@coderabbitai ignore` to the description of the ones main accepts: SpicyMarinara's staging promotion or `hotfix/*`
branch from this repository. It runs when the pull request opens, so put the line in the description when you open a
promotion or hotfix: CodeRabbit starts within seconds, before the gate can add it. A contributor's pull request opened
into main by mistake gets no line, so it keeps its review once it is retargeted to staging. A pull request moved
from main to staging gets a full Dottore review against staging and loses the line the gate added. A `@coderabbitai
ignore` line you wrote yourself stays, so Dottore keeps reviewing its pushes; delete the line to have CodeRabbit review
them again.

GitHub runs `check_run` and `pull_request_target` workflows from the default branch, so the gate runs from main's copy.

## Models

Dottore runs on two models. The **small** model runs the scouts, which read, and the repairs. The **large** model runs
the finder and the checker, which judge: each makes about one call per bundle, so its price is paid about once, while
the scouts read turn after turn, which suits a small, fast model at a high effort.

Each model has the same five settings. The key is a secret; the rest are variables, and the run log shows them.

| Setting                                            | Kind     | What it sets                                                                                                                                     | Default                     |
| -------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------- |
| `DOTTORE_SMALL_MODEL`, `DOTTORE_LARGE_MODEL`       | Variable | The model's name at its provider                                                                                                                 | Required                    |
| `DOTTORE_SMALL_API_KEY`, `DOTTORE_LARGE_API_KEY`   | Secret   | The provider's API key                                                                                                                           | Required                    |
| `DOTTORE_SMALL_BASE_URL`, `DOTTORE_LARGE_BASE_URL` | Variable | The provider's endpoint                                                                                                                          | OpenAI's or Anthropic's own |
| `DOTTORE_SMALL_API`, `DOTTORE_LARGE_API`           | Variable | `openai` for an OpenAI-compatible Chat Completions endpoint, `anthropic` for Claude's Messages format, `responses` for OpenAI's Responses format | `openai`                    |
| `DOTTORE_SMALL_EFFORT`, `DOTTORE_LARGE_EFFORT`     | Variable | Reasoning effort, such as `medium`, `high` or `xhigh`                                                                                            | The model's default         |

The values the fork trial ran, Claude Haiku 5.5 reading and GPT Astra judging, both through LinkAPI:

| Setting    | `DOTTORE_SMALL_*`                       | `DOTTORE_LARGE_*`                    |
| ---------- | --------------------------------------- | ------------------------------------ |
| `MODEL`    | `claude-haiku-5-5`                      | `gpt-6-astra`                        |
| `API`      | `anthropic`                             | `openai`                             |
| `BASE_URL` | `https://linkapi.ai`                    | `https://linkapi.ai/v1`              |
| `API_KEY`  | a LinkAPI key whose group serves Claude | a LinkAPI key whose group serves GPT |
| `EFFORT`   | `high`                                  | `xhigh`                              |

Two models from one provider in the same API format share a key and a base URL; through a gateway, as above, the
Claude model takes the bare host and each key serves its own model group. A review missing a model's name or key is
posted as Review Skipped, naming the missing setting. The `Dottore roles:` line at the start of each run
log shows the model, API and effort each role resolved to.

### Switching a model

Most providers and gateways offer an OpenAI-compatible endpoint, so switching a model takes its name, its base URL (the
one the provider's docs give for the OpenAI SDK) and its key, with `API` left at `openai`. For example, DeepSeek as the
small model and GLM as the large one, both through LinkAPI:

| Setting    | `DOTTORE_SMALL_*`                 | `DOTTORE_LARGE_*`            |
| ---------- | --------------------------------- | ---------------------------- |
| `MODEL`    | `deepseek-v4-flash`               | `glm-5.3`                    |
| `API`      | `openai`                          | `openai`                     |
| `BASE_URL` | `https://linkapi.ai/v1`           | `https://linkapi.ai/v1`      |
| `API_KEY`  | a key whose group serves DeepSeek | a key whose group serves GLM |
| `EFFORT`   | empty                             | empty                        |

Use `anthropic` for Claude models, even through a gateway that also offers Chat Completions: Claude's tool calls only
work reliably in its own format, and prompt caching and effort work only there. For `anthropic`, give a gateway's base
URL without `/v1`, such as `https://linkapi.ai`.

Use `responses` when the provider serves the model only on `/v1/responses`, or takes tool calls with reasoning only
there. It takes the same base URL as `openai`, ending in `/v1`, and the same key. Calls stay stateless: nothing is stored
at the provider, and each turn's encrypted reasoning goes back with the next.

Effort passes through unchanged, as `reasoning_effort` in the OpenAI format, `reasoning.effort` in the Responses format
and Claude's `effort`, so use a value the model accepts, or leave it empty for a model that takes none. Starting
values, to be measured on a few known pull requests before relying on them:

| Model                    | As the large model                                          | As the small model |
| ------------------------ | ----------------------------------------------------------- | ------------------ |
| GPT (Astra, Sol)         | `xhigh`                                                     | `medium`           |
| Claude Opus or Sonnet    | `high`                                                      | `medium`           |
| Claude Haiku or GPT Luna | not recommended: small models browse without forming claims | `high`             |

Effort weighs most on a large pull request. It is split into packets (`MAX_CHUNK_PATCH_CHARS`, `MAX_REVIEW_CHUNKS`),
and every packet's scouts run first, sharing `DOTTORE_CONCURRENCY`; then the finders' calls start together, 16 at
most, each with its full `minutes`, and the checker takes the last 8 minutes. A higher small-model effort therefore delays every finder,
and a large-model effort above the table lengthens every packet's thinking. Prefer the table's values, or a Haiku-class
small model, before changing `minutes`.

The cost limit counts tokens at the price table in `dottore_review.py` (`MODEL_PRICES_USD`). A model it does not list
counts at the dearest listed rates, so a review on it reports more than it spent and reaches `DOTTORE_COST_LIMIT_USD`
early: add the model's prices to the table, or raise the limit. Before relying on a different model, run a few reviews
on pull requests whose problems you already know and compare what Dottore finds.

Repairs run Claude Code on the small model's settings, its effort included, so they need `DOTTORE_SMALL_API` set to
`anthropic`: Claude itself, or a provider's Anthropic-compatible endpoint. With any other value, ticking the autofix box
gets a reply saying so.

## Variables

These are all of Dottore's repository variables, beside the model settings above. Unset, each takes its default.

| Variable                 | What it sets                                                                                                                                                                                           | Default                                                    | Read by                                                  |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------- | -------------------------------------------------------- |
| `DOTTORE_AUTO_REVIEW`    | `true` reviews a pull request when it opens, is marked ready for review or gets a push (drafts wait until ready). Otherwise a review starts only on request or from the CodeRabbit gate; a repair Dottore pushes is still reviewed | off                                                        | the auto dispatcher                                      |
| `DOTTORE_BASE_REFS`      | Comma-separated base branches whose pull requests get reviewed                                                                                                                                         | `refactor,main,staging`; `staging` for the CodeRabbit gate | every dispatcher, the review job and the CodeRabbit gate |
| `DOTTORE_COST_LIMIT_USD` | Stop a review's model calls once it has spent this many dollars at the price table in `dottore_review.py`; `0` removes the limit                                                                       | `1.00`                                                     | the review job                                           |
| `DOTTORE_CONCURRENCY`    | Scout and checker calls run at once, up to 16; the finders' calls always run all at once, up to 16                                                                                                     | `4`                                                        | the review job                                           |
| `DOTTORE_FINDERS`        | Finder copies per packet, `1` or `2`; a second one starts a few seconds later and reuses the cache                                                                                                     | `1`                                                        | the review job                                           |

The review job also passes every repository and organization variable to the reviewer. It shows only the `DOTTORE_*`
ones in the bundle, and only for a pull request that changes a file under `.github/`; other variables never reach the
model. Do not keep a value in a `DOTTORE_*` variable that a model provider must not see.

Everything else the reviewer reads from its environment, the workflow sets itself: the pull request number, head and
base, the mode, the paths of the prompt and rules it copied out of the pinned checkout, and that checkout's repository
and commit, from which the chibis are served.

## Secrets

| Secret                                           | Used for                                                 |
| ------------------------------------------------ | -------------------------------------------------------- |
| `DOTTORE_SMALL_API_KEY`, `DOTTORE_LARGE_API_KEY` | The two models' keys (see Models)                        |
| `DOTTORE_APP_ID`, `DOTTORE_APP_PRIVATE_KEY`      | The Dottore GitHub App that pushes repairs (see Autofix) |

## Rules

`rules.json` is the repository's own review policy. The review job reads it from the pull request's base branch, so a
pull request cannot change the rules that examine it, and a repository that calls the shared workflow keeps its own.

| Key                 | What it does                                                                                                                                                                                                                                                                   |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `exclude_paths`     | Glob patterns (`fnmatch`) of changed paths the review leaves out: they are listed as excluded in the bundle, and the tools neither read nor search them.                                                                                                                       |
| `review_focus`      | The areas the finder and checker are told to weigh, sent with the path rules.                                                                                                                                                                                                  |
| `severity_policy`   | What each grade means, `blocking` to `nitpick`, sent to the models with the path rules. The prompt sets the same scale; keep the two in step. A missing test is a Proof Gap under pre-merge checks, not a graded finding.                                                      |
| `repo_concerns`     | Repository-wide rules that count as defects wherever a change touches them.                                                                                                                                                                                                    |
| `path_instructions` | A list of rules, each with a `name`, the path `prefixes` it applies to, the `guidance` documents whose headings go into the bundle's guidance index when a changed file matches, and the `checks` the models judge matching files against. `AGENTS.md` is always in the index. |

## Role limits

Each role's limits are kept in code, in `ROLE_DEFAULTS` in `dottore_review.py`:

| Limit        | Meaning                                                                                                                          | `scout`           | `finder` | `verify`                               |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------- | ----------------- | -------- | -------------------------------------- |
| `reads`      | Read-tool calls; `0` offers none                                                                                                 | `10` per scout    | `0`      | `5`, plus 1 per extra candidate        |
| `chars`      | Characters of tool output                                                                                                        | `40000` per scout | `0`      | `40000`, plus 4000 per extra candidate |
| `minutes`    | Time box, from the role's first call                                                                                             | `5`               | `10`     | the review's last 8 minutes            |
| `max_tokens` | Output cap per call, Claude models only                                                                                          | `16000`           | `64000`  | `64000`                                |
| `places`     | Places each scout keeps; `0` turns the scouts off                                                                                | `6`               | –        | –                                      |
| `scouts`     | Scouts per packet, each with a share of its changes; a PR split into packets runs more scouts than `DOTTORE_CONCURRENCY` in turn | `4`               | –        | –                                      |

A role's `minutes` controls when it must submit and how long each call offered only its submit tool may wait without
progress, however late in the review it starts. A reply that keeps producing thinking, text or tool-input characters can finish past that time box;
pings, empty deltas and block boundaries do not refresh the watchdog. Claude requests summarized thinking so that
its progress is visible even on models that omit thinking text by default. A role offered no
read tools whose reply runs into `max_tokens` is sent again at the next lower effort (`max` → `xhigh` → `high` →
`medium` → `low`), and if that reply runs into it too, once more at `low`. A finder's deadline comes too soon for that: a
reply takes about as long to think to the cap at any effort, 7 to 11 minutes for Sonnet 5.5, and a finder has about 19
before the checker's reserve. So a finder's packet is cut in parts, a large one from the start and a smaller one when its
reply runs into the cap.

**A packet with more than 150 changed lines of code** (`MAX_FINDER_LINES`) goes in parts from the start. The lines are
counted as for the scouts' shares, so files that are not code add none, and tests count only in a packet that shows them.
In the logs of 216 reviews from 21 to 23 December 2026, 60 of the 62 packets over that size reached the cap when sent
whole at `high`. None of the 90 parts of up to 150 lines did at `low`, and the smallest part that did had 204 lines. The
size was measured on Sonnet 5.5 and 5.6; a model whose calls set no output cap (any but Claude) gets every packet whole.

- The parts are runs of changed functions of about equal size, as many as leave each at most 150 lines. Code outside a
  function, which is a file's top-level code or a class's own, is cut by lines. A function is never cut, so one with more
  changed lines is a part over the size. A test the packet only lists, or a file that is not code, goes whole to one part.
- Every part has the same bundle in view. A note after it names the part's files and, for a file that other parts share,
  its functions with their lines.
- Parts run at `low` (or with no effort, when the role has none): at `high`, a call reached the cap on 17 of 29 packets of
  25 to 49 lines, so parts small enough for `high` would be dozens. The first part starts 8 seconds ahead
  (`CACHE_STAGGER_SECONDS`), so that the rest read the prompt it cached.

**A smaller packet** goes whole at the role's effort. When its reply runs into the cap, two sides are sent at once. One is
the whole packet at the next lower effort. The other is the packet in two parts, cut and run as above. If the resend
answers, its findings are used. The parts' findings are used when it caps or fails, or when they are in and it is still
thinking at the finder's deadline. If neither side has findings by the deadline, the first to have them is taken. The
other side is then dropped, and the review goes on without waiting for it: its replies are closed at their next stream
event, nothing more is sent for it, and its failures do not count toward `MAX_ROLE_FAILURES`. A closed reply returns no
token count, so the review's cost counts it with the prompt and at the pace of the packet's last capped reply. The whole
packet is not sent again at `low`, because a finder's thinking grew with the changed code one call had to cover more than
it fell with effort (#10876). A packet whose changed code is one function has no parts and keeps the resends in turn,
`low` included.

**A part that runs into the cap** is cut in two by changed function again. Its halves run one effort lower, or at `low`
again. That goes on while a part holds more than one function and the finder's deadline has not passed.

At most 16 finder calls (`MAX_CONCURRENCY`) run at once, whatever the number of packets, parts and finder copies. A call
past that waits for one to end. So that none waits until the deadline, a review that would need more than 32 parts gets
about 32 larger ones, and the resend of a whole packet is skipped when the finders' calls could pass 16, counting three for
a whole packet and one for each part of the others. Each resend or part gets a time box of its own and starts only before
the role's deadline, even when the capped reply ran past its own box.

A reply capped at `low`, with no effort set, or once the deadline has passed fails the review unless it can be cut again
or the packet's other side has findings. So the limit left is one function whose own change is too large for a call at
`low`. The error names the effort of that reply and, for a finder part, the part, with its file and function when it
holds only one. The log has a line for each packet's size and parts and one for each cut.

A reply that stops at the cap with no output tokens did not spend it: the gateway cut it off, so it is resent at the
same effort after the transient-error waits (15 and 45 s), like an overloaded or dropped call, and then, because these come in bursts,
after 90 and 120 s while the resent reply still has the role's whole `minutes` box before the role's deadline and the
review is under its cost limit (`EMPTY_REPLY_DELAYS`); its prompt tokens still count toward the cost limit. Each wait
is up to a third longer, by an amount fixed by the request, so calls that failed together do not resend together.
The time a call loses to failed attempts and these waits does not count against the role's box.
A Claude reply stream that ends before `message_start`, such as a gateway's empty 200 stream, is resent at once like a
dropped connection (`MODEL_MAX_RETRIES`); its error names the reply's content type and request ID and the events that
came instead, with any error message they carry. When a review still fails, the run log keeps the error's
traceback, and the summary names an error that has no message by the file, line and function that raised it.
On Claude, thinking counts inside `max_tokens`; the judging roles use 64000 so Opus 5.5 at extra-high effort has room
for both thinking and its submission, following [Anthropic's migration guidance](https://platform.claude.com/docs/en/models/opus-5-5/migration-guide).
Effort is the only control on thinking, and it guides the model without limiting it: Claude 4.7 and later reject a
thinking budget (`budget_tokens`), and the OpenAI formats take only an effort. A Sonnet 5.5 finder's submission has
taken at most about 8,200 output tokens, so a capped reply has spent nearly all of its 64000 on thinking.

Other limits in `dottore_review.py`: a 30-minute review (`REVIEW_DEADLINE_SECONDS`), the last 8 minutes of it
reserved for the checker, at most 20 candidates checked per review (`MAX_VERIFIED_CANDIDATES`), 3 submit attempts,
a role aborting after 3 failed calls in a row (`MAX_ROLE_FAILURES`), 180 s for a call's first byte and 360 s between
bytes (`FIRST_CALL_TIMEOUT`, `MODEL_REQUEST_TIMEOUT`), 900 s without meaningful stream progress for a role with
read tools (`MODEL_STREAM_LIMIT`; a finder or scout offered only its submit tool gets its whole `minutes` box, and a
checker with `reads` at `0` what is left of the review, at least 180 s; a reply stopped for silence is not resent),
at most 2 notes and 2 open questions per review
(`MAX_NITPICKS`, `MAX_OPEN_QUESTIONS`), and the packet split for large PRs (`MAX_CHUNK_PATCH_CHARS`,
`MAX_REVIEW_CHUNKS`).

The review deadline stops new work and asks agents to submit; it does not interrupt an active reply or shorten its
silence allowance. Only the side of a finder's packet that is no longer needed is closed early (see above). The workflow's
40-minute review-step limit and 45-minute job limit still bound the entire run, including a reply that keeps progressing.

## Reading the run log

Each review logs a `Dottore roles:` line with the model, API and effort each role resolved to; a `Dottore review base:`
line when an incremental review merged the base branch into its diff base, with how many conflicted paths took the base
branch's side, or when it could not and the review is full; a `Dottore call:` line per model call with
its tokens, the reply's stop reason, cache use, time and the dollars spent so far; a `Dottore carried:` line when an
incremental review finds candidates the last one left unjudged, with how many it took up and dropped; a `Dottore scout:` line per scout and per packet with the
places they added; a `Dottore finder:` line per packet with its changed lines of code and the parts it goes in, and one
each time a finder's reply reaches its cap; and a `Dottore telemetry:` line with totals by role. The repair job logs an `Autofix:` line with
Claude Code's turns, time and list price. Use them to compare cost, caching and time between setups.

## Using Dottore from another repository

Marinara-Agents runs the same reviewer through a wrapper workflow that calls this repository's
`dottore-review.yml` pinned by commit SHA (`uses: Pasta-Devs/Marinara-Engine/.github/workflows/dottore-review.yml@<sha>`),
passes the same inputs, and passes its own four secrets. Moving to a newer reviewer is a one-line bump of that SHA.
The calling repository also keeps:

- byte copies of the three dispatcher workflows, with its own workflow list in `dottore-review-approve.yml`, and of
  `coderabbit-review-gate.yml`, on both staging and main;
- the same `run-name` as `dottore-review.yml` in its wrapper, which the gate reads to see a review already running;
- its own `.coderabbit.yaml` on staging, with `reviews.auto_review.enabled: true`, `auto_incremental_review: true` and
  `base_branches: ["^staging$"]`;
- its own `.github/dottore-review/rules.json`, read from its base branch;
- its own model variables and secrets, the Dottore App installed there, and `contents: write` granted in the wrapper
  for the repair check.
