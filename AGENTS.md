# AGENTS.md

This is the repository guide for coding agents. Codex, Claude Code and people read it. `CONTRIBUTING.md` is canonical for workflow, validation and releases: keep it authoritative, and add a note here only when it is operationally useful to an agent, cannot be seen from the code, and is not already covered there.

Shared skills live in `.agents/skills`, where Codex discovers them. Use the instructions and capabilities supported by the current agent host.

## Agent Hosts and Models

- Use the instructions and tools actually supplied by the current host. Codex discovers `AGENTS.md`/`AGENTS.override.md` and repository skills through `.agents/skills`; a Claude command, agent definition or hook is not automatically a Codex capability.
- Read the selected skill's `SKILL.md` before using it.
- Preserve the user's configured model and reasoning effort unless a model change is requested or an applicable workflow authorizes a selection.
- Verify model IDs and supported effort levels against the current host, because API availability does not guarantee availability in the host.
- Do not change the user's global configuration to carry out a repository task.
- When selecting an OpenAI model for an authorized task, use this repository's task-based guidance, not a supposed one-to-one translation of Claude model tiers:

| Work                                                                                   | OpenAI model, when available |
| -------------------------------------------------------------------------------------- | ---------------------------- |
| Difficult architecture, cross-system debugging, final integration and demanding review | `gpt-6-astra`                |
| Substantial implementation or detailed review                                          | `gpt-5.6-sol`                |
| Bounded implementation where balanced cost and capability matter                       | `gpt-5.6-terra`              |
| Narrow searches, mechanical edits or focused checks                                    | `gpt-5.6-luna`               |

- When selecting a Claude model for an authorized task:

| Work                                               | Claude model and effort, when available                    |
| -------------------------------------------------- | ---------------------------------------------------------- |
| Features, bug fixes and other everyday coding work | Opus 5.6 (`claude-opus-5-6`) at medium effort, its default |
| Small changes that a person reads right away       | Opus 5.6 at low effort                                     |
| Leading many agents, or long unattended work       | Fable 5.2 (`claude-fable-5-2`)                             |

- Both tables are project guidance: the OpenAI one checked against the available host models on 2026-09-17, the Claude one set on 2026-12-22, when the maintainer decided that this project's coding agents run on Opus 5.6.
- Honor an explicitly requested supported model, including `gpt-5.5`, rather than silently substituting another.
- Use only reasoning levels exposed by that host and model. Larger effort is not mandatory for routine work.
- Try an effort level again when you carry it over from an older model, because the levels do not map across models.
- When delegation is authorized, use the host's subagent tools for independent, bounded work with clear ownership, and keep integration and verification with the primary agent. If delegation is unavailable, continue locally.
- Do not create user-visible tasks as a substitute for subagents unless the user asks for a new task.
- Treat the runtime's sandbox, network permissions and approval tools as authoritative.
- Existing user authorization should not cause another conversational confirmation, but it does not bypass a tool-enforced boundary.
- Explain an actual denial or timeout accurately and use the permitted retry or recovery path.

References: [OpenAI agent instructions](https://learn.chatgpt.com/docs/agent-configuration/agents-md), [skills](https://learn.chatgpt.com/docs/build-skills), and [model catalog](https://developers.openai.com/api/docs/models); for Claude, [Getting the most out of Opus 5.6](https://claude.dev/blog/getting-the-most-out-of-opus-5-6/).

## Expected Completion and Authorization

- Carry the requested work through implementation, appropriate validation, review fixes and the authorized publication steps. Do not stop at a plan, a clean local review, or a local commit when the user has asked for a PR.
- Do what was asked, with what the change itself needs: its docs, localization keys, regression proof and translation PR. List other work worth doing in your closing report, or file an issue when filing is authorized, and leave it alone, because the repository would rather review a tight PR that works on the first try than a large one (`CONTRIBUTING.md § Before You Open a Pull Request`).
- CodeRabbit's review on the pull request is the repository's review; Dottore reviews in its place while CodeRabbit is rate limited. Either sets the required **Dottore Review** status (see [CodeRabbit and Dottore](.github/dottore-review/README.md#coderabbit-and-dottore)).
- Treat a finding from CodeRabbit, Dottore, code scanning or another agent as a claim to check against the code, because an automated finding can be wrong, stale or overstated. Fix what is real, reply with the reason to what is not, and do not stop the work because a bot or another agent objects. A maintainer's instruction is not such a finding.
- A request to publish or update a PR covers the necessary feature-branch commit/push, PR creation/update and transition to ready for review. Reuse that authorization across turns.
- Do not infer authorization to merge, promote to `main`, deploy or release.
- Ask only for missing decisions that materially block the task or for actions outside its authorized scope. A previously agreed phase does not need another phase-approval question.
- Current maintainer instructions override default workflow or skill guidance within the platform's instruction hierarchy.
- For long work, say in a sentence or two what you plan to do, then give a short update when you start a major part, change the plan or launch something slow, so a person waiting can tell what is happening.
- In the closing report, say what was completed and verified, link the PR, and name the real remaining blockers, what is still weak and what you could not check. Do not imply that queued, skipped or pending checks passed.

## Agent Workflow Overlay

- Follow `.github/agents/chai-workflow.md` as the repo's additive AI-agent workflow overlay for proof discipline, bugfix lanes, feature sizing, issue filing, PR gates, and risky-work claim boundaries.
- The overlay does not replace this file, `CONTRIBUTING.md`, package instructions, or maintainer requests. Repo rules and the user's latest request still win.

## Ponytail Implementation Discipline

- Prefer simple code solutions, do not over-engineer things, and reuse code whenever possible.
- Apply [Ponytail](https://github.com/DietrichGebert/ponytail) as an additive minimalism overlay after understanding the task and tracing the affected flow. It never overrides repository rules, validation requirements, or the maintainer's latest request.
- Before adding code, stop at the first option that works: skip unnecessary work, reuse an existing helper or pattern, use the standard library, use a native platform capability, use an already-installed dependency, choose a clear inline solution, then write the minimum new code.
- Prefer shared root-cause fixes after checking every caller, deletion over addition, boring over clever, and the fewest files. Avoid speculative abstractions, dependencies, and boilerplate.
- Never trade away trust-boundary validation, data-loss prevention, security, accessibility, real-hardware calibration, or explicitly requested behavior.
- Non-trivial logic must leave behind the smallest runnable regression proof, one that fails without the change, because a test that passes either way guards nothing (see Temporary Tests below). Trivial one-line and instruction-only changes do not need a dedicated test.
- Mark a deliberate shortcut with a `ponytail:` comment that names its known ceiling and the upgrade path.

## Validation and How Much to Check

Before pushing, follow the local validation and reporting requirements in `CONTRIBUTING.md § Validation`. In short, with how much checking is enough:

- Start with `pnpm install`.
- Run `pnpm check` as the baseline validation command before you push, with the regressions that cover the behavior you changed. The required `pnpm-validate` check runs it on the pull request, and `MARINARA_CHECK_JOBS=1` runs its lanes one at a time on a low-memory machine.
- Use `pnpm regression:prompt` for prompt, lorebook and macro changes, and `pnpm smoke:ui` plus the relevant spec files or named cases for browser-affecting work.
- Run the checks that cover your change once per revision. Rerun the affected ones after a later edit, because results from an earlier revision do not validate changed code, but do not rerun a check that passed on the same revision unless asked.
- Leave the complete Node lane (`pnpm regression`) and the full browser matrix (`pnpm regression:ui`) to CI unless the change calls for broader coverage, as shared shell, styling, storage or routing changes do. The required `complete-node-regressions` check runs the complete lane on every pull request, and the matrix runs nightly on `staging` and on pull requests into `main`.
- Do not benchmark or compare old against new unless asked. That does not remove a comparison the repository asks for: reproducing a bug before you fix it when practical, the proof that a new regression fails without your change, before-and-after screenshots for a UI change, the before-and-after tap timings of a phone or tablet check, and the measurement that shows a change meant to make something faster or lighter did so.
- Check a bug that is hard to reproduce, or a risky change, as much as it needs. Risky means the storage format, data loss, security boundaries, the launcher and the updater; `.github/agents/chai-workflow.md` lists more under Risky Work Lane.
- Record the commands, results and tested revision in the PR, and explain any skipped coverage.

## Temporary Tests

- The regressions under `scripts/regressions/` are the repository's test suite. Do not keep `.test.ts` files in the repo; if you create one for local proof, remove it after the test is done.
- Before adding a Node regression, look for an existing file in its area folder under `scripts/regressions/` and add your case there, because each file starts its own process. Start a new file only when none covers the feature, and never directly in `scripts/regressions/`. See [CONTRIBUTING.md § Where a Node regression goes](CONTRIBUTING.md#where-a-node-regression-goes).
- Test behavior, not source text, because a check that matches patterns in source breaks on harmless refactors and still passes when the behavior is broken.
- `pnpm check` runs `pnpm regression:layout-check`, which fails a new regression that breaks the folder rule or the source-text rule.
- Write Node regressions to run on Windows as well as Linux and macOS. CI runs the full set on Linux only, so follow [CONTRIBUTING.md § Writing a Node regression](CONTRIBUTING.md#writing-a-node-regression).

## Repo-Specific Cautions

- Keep edits non-destructive. Do not revert unrelated work in the tree.
- Prefer focused patches that keep code, docs, and release metadata aligned in the same change.
- Before proposing a provider integration, follow [CONTRIBUTING.md § AI provider integrations](CONTRIBUTING.md#ai-provider-integrations).

### Branches, review and merging

- Make Marinara Engine changes against `staging` first; do not target `main` directly unless the user or maintainer explicitly asks for a mainline change. The required **Branch policy check** passes a pull request into `main` only when `SpicyMarinara` opened it from this repository's `staging` branch or one of its `hotfix/*` branches, and fails every other one. See `CONTRIBUTING.md § Branches`.
- Required checks and the Dottore Review status must pass before any `staging` merge, with every review thread resolved. Developers cannot bypass these gates.
- PRs from active Pasta-Devs organization members and owners do not require another human approval. Outside and first-time contributors require an approving review from `SpicyMarinara`, which the required **Owner approval for outside contributors** status enforces.
- Organization members with repository merge permission may merge internal PRs after those gates pass.
- Only `SpicyMarinara` may promote the repository's `staging` branch into `main` or merge a same-repository `hotfix/*` branch.
- Pull requests into `main` get no review. Put `@coderabbitai ignore` in the description when you open a promotion or hotfix PR, because CodeRabbit starts on it within seconds.

### Engine or Marinara-Agents

- Route changes to downloadable agents such as Illustrator, Music DJ, and Lorebook Keeper to [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents), where their sources live. Agent definitions, default prompts, package-owned runtime code, metadata, artwork/assets, manifests, artifacts, and catalog entries must be fixed and submitted there against its `staging` branch, not in Marinara Engine.
- Keep host integration changes in Marinara Engine. Package loading, capability APIs and shared contracts, Engine UI/settings, storage, provider/model routing, orchestration, and compatibility handling remain Engine-owned even when the affected feature is an agent.
- Determine which side of this boundary owns a fix before opening an issue, branch, or PR; split cross-repository changes when both sides are affected.

### Coordination on issues and pull requests

These rules are for agents. See `CONTRIBUTING.md` for the general contributor workflow.

- Before starting issue work, check for an existing issue-linked branch, open PR, draft PR, or project board item so multiple agents do not duplicate effort.
- When starting work on an issue, tag or identify the GitHub user or agent owning that issue/PR on the single issue so ownership is visible before implementation proceeds.
- Assign every issue and PR you open to yourself. If your account cannot assign, mention `@SpicyMarinara` in the description instead.
- Start every issue title with its prefix (`[Issue]:`, `[Feature]:`, `[Tracking]:` or `[docs-i18n]`) and pass the matching type label to `gh issue create` (`--label bug`, `--label enhancement`, `--label tracking` or `--label docs`), because `gh issue create` skips the issue forms.
- Do not title an issue with a pull request prefix such as `fix:` or `feat:`, because an issue titled that way gets no type label. See `CONTRIBUTING.md § Labels`.
- Start every pull request title with a conventional prefix (`fix`, `feat`, `docs`, `test`, `chore`, `perf`, `refactor` or `ci`, optionally with a scope, as in `fix(client):`), because the pull request workflow sets the type label from it. See `CONTRIBUTING.md § Labels`.

### Docs and prose

- Check `README.md`, `android/README.md`, `CONTRIBUTING.md`, `docs/CONFIGURATION.md`, `docs/TROUBLESHOOTING.md`, and `docs/FAQ.md` together when install, update, or release behavior changes.
- When writing or editing user guides under `docs/`, follow `.agents/skills/docs-writing/SKILL.md`.
- Keep the docs-writing skill's plain wording and word list inside `docs/` guides. UI copy keeps the terms `en.json` already uses. Code, comments, commits, pull requests, issues and replies use the real technical names (provider, LLM, endpoint).
- When a change adds, renames, or edits user-facing docs under `docs/`, open the translation pull request against `docs-i18n` right away, in the same workflow as the docs PR and before you report the work done. It updates every language pack, has each pack's manifest rebuilt and validated, and links the docs PR. See `CONTRIBUTING.md § Translated documentation` for the commands.
- Update the translation PR when the English changes during review, and merge it once the docs PR merges.
- Mirror renames and deletions on `docs-i18n`, or the translation is silently orphaned.
- Open a `[docs-i18n] <paths>` follow-up issue instead only when you cannot translate, and say why in the issue.
- Before you post prose you wrote for people to read (PR and issue bodies, commit messages, review replies, docs, README text), give it the plain-prose pass in `.agents/skills/declauding/SKILL.md` (from oaustegard/claude-skills `declauding-v0.13.0`, MIT), which has the procedure and says which steps Marinara's copy skips. Check the draft against `references/register.md` and `references/exceptions.md`, run `python3 .agents/skills/declauding/scripts/declaude_lint.py <file>`, and run `python3 .agents/skills/declauding/scripts/declaude_diff.py <source> <rewrite>` when you rewrite an existing text.
- Repository rules win where they and the pass disagree. Keep template headings such as "What changed", checkbox text, `Closes #` lines, trailers and the attribution line, keep a "You can no longer …" line at the top of "What changed", and never drop a required section. Under `docs/`, the docs-writing skill wins (its word list, bold UI labels and exact headings).
- Never give the pass to model-facing text (prompt constants and templates, `packages/server/src/assets/mari-skills/`, image prompts), story or user-authored content, quoted text, UI copy and locale files, `CHANGELOG.md`, `docs-i18n` packs, or text someone else wrote.

## AI-Generated Pull Request

The aim: work status is visible from the start, and a PR is ready for review as soon as its implementation and required local validation are complete.

- Open a draft PR early, while implementation is in progress, so issue ownership and work status are visible.
- When implementation effort starts for an issue, open that draft PR immediately, so the project Kanban board shows the work in progress.
- Once implementation and required local validation are complete, push and mark the PR ready for review in the same workflow without asking again, except when `.github/agents/chai-workflow.md` requires a maintainer decision first or the user asks to keep it draft. If the first PR is only being created at that point, create it ready rather than draft.
- Keep a PR draft only for unfinished implementation, blocked required local validation, a required maintainer decision, or an explicit maintainer instruction. Unchecked human checklist items and documented optional follow-ups are not automatic draft blockers.
- Pending GitHub CI and the Dottore Review status are merge gates, not reasons to leave completed local work in draft. If no review sets that status, follow [CodeRabbit and Dottore](.github/dottore-review/README.md#coderabbit-and-dottore).
- Inspect CI/review feedback when preparing a PR for review or shipping it, and address valid failures within scope.
- Never merge until all repository merge gates pass and merging is authorized.
- Use an existing PR rather than creating another for follow-up fixes.
- Never auto-check validation or test-plan checkboxes in a PR, because those boxes are a to-do list for the human contributor, not evidence that work is done. If you generate a test plan, leave every box unchecked.
- Keep the template's Licence sentence in the description as written. It is a statement of the account that opens the pull request, not a box to tick.
- List what needs manual verification clearly and explicitly in the PR description. Write entries like "Manually verify X in browser" rather than "Works correctly."
- Make the why explicit in the description so reviewers can see the user problem or rationale, not just the file changes.
- If there is no linked issue or feature request, note that one should be opened before the PR is submitted. See `CONTRIBUTING.md § Before You Open a Pull Request`.
- Never add or edit `CHANGELOG.md` outside a release PR (one that bumps the root `package.json` version), because per-PR entries made every open PR conflict on that file at each merge. Release notes are compiled from merged PRs' "What changed" before each release. See `CONTRIBUTING.md § Pull Request Expectations`.

## Version Truth

- The root `package.json` version is canonical, release tags are `vX.Y.Z`, and `CHANGELOG.md` is the release-notes source.
- The other version-bearing files are derived and must stay in sync. `pnpm version:check` fails when one drifts, and the required `pnpm-validate` check runs it on every pull request. It checks the files in `DERIVED_VERSION_FILES` (`scripts/versioning.mjs`); `CONTRIBUTING.md § Versioning and Releases` says what each is for. Run it when you touch release metadata, version-bearing files, or README release references, and before tagging or publishing.
- When changing version numbers, bump root `package.json` first, then run `pnpm version:sync -- --android-version-code <next-code>`. `<next-code>` is the one build number of the three apps (the Termux APK's `versionCode`, the first part of the Android app's `versionCode`, `CURRENT_PROJECT_VERSION` in the iPhone app), and it must rise with every shipped APK or iPhone build because each store requires that.
- `CONTRIBUTING.md § Versioning and Releases` says under "Android and iPhone policy" how the phone apps' version names are cut from the app version. `version:sync` and `version:check` fail when the result is not a form Apple accepts.
- When changing version numbers or preparing a release, run `pnpm credits:check`; if it fails, run `pnpm credits:sync` and include the Credits modal update.
- The storage format is separate from the app version and never touched by `version:sync`. Root `storage-format.json` must equal `STORAGE_VERSION` in `packages/server/src/db/file-backed-store.ts`. It changes only when the on-disk storage layout changes; the launcher/updater downgrade guard reads it via `git show` on the update target, so a missed bump silently disables that protection. The regression `scripts/regressions/launcher/format-guard.regression.mjs` pins the pairing.

## Logging

- Server code logs through the shared Pino logger exported from `packages/server/src/lib/logger.ts` and never through `console.log/warn/error`, so that `LOG_LEVEL` actually controls what gets printed.
- Use the correct level: `logger.error` for failures, `logger.warn` for non-fatal issues, `logger.info` for operational milestones, `logger.debug` for verbose traces (prompts, timing, state patches).
- When adding a new agent, model generation route, image generation route, or prompt-building helper, wire prompt logging before shipping it. Accept/pass UI `debugMode` where relevant, honor `DEBUG_AGENTS`, and use `logDebugOverride(...)` or an equivalent `debugLog` callback so the final prompt sent to the provider is visible in debug mode even when the default log level is not `debug`.
- Use Pino format specifiers for multi-arg calls, because Pino silently ignores extra positional arguments: `logger.info("Resolved %d agents", count)`, not `logger.info("Resolved agents:", count)`.
- Log errors with the error object first, so Pino serialises the error with its stack trace: `logger.error(err, "Import failed")`.
- Client code (`packages/client/`) should keep using `console.*`, because the browser has no Pino and production builds strip `console.log` automatically.
- See `CONTRIBUTING.md § Logging` for full guidelines and `docs/CONFIGURATION.md § Logging levels` for the user-facing reference.

## Frontend Changes

- Read `packages/client/.instructions.md` before editing any client code. It is the authoritative reference for architecture, patterns, conventions, and common-mistake avoidance.
- Treat localization as part of every client UI change. New or changed user-facing labels, messages, tooltips, placeholders, toasts, confirmations, accessibility text, tutorials, and similar copy must use semantic localization keys and update the canonical English catalog in the same change. Run `pnpm localization:check` before shipping; `pnpm check` runs it too.
- Write UI copy (labels, buttons, hints, tooltips, errors, log lines, fight notes) in plain, everyday English that a person would say out loud. Clipped, cryptic or poetic wording is a bug, even when it is shorter:
  - Use the standard software or game term (delete, respawn, default, optional, react, vision range) instead of a homely substitute. Write "Defeated enemies don't respawn.", not "Beaten ones stay gone."
  - Write hints as whole sentences with a named subject. No dangling "it", "they", "one" or "ones" that the reader has to resolve.
  - Address the reader directly: "Leave blank to use the area's level.", not "Left empty, it is the level of the land around."
  - No inverted word order, proverb-like lines, or fragments joined by commas or colons.
  - Labels are short nouns ("Vision range"). A switch label names the feature, so that on means you get it ("Message timestamps"): never start it with "Disable", "Hide", "Don't" or "Enable".
  - Buttons are a verb and a noun without "the" ("Delete map", not "Remove the map"), never a bare "OK", "Confirm" or "Yes" for an action.
  - Say what happens and when. Errors say what is wrong, then how to fix it, and a failure starts with "Couldn't": "Couldn't save the chat. Check your connection and try again." If a hint only repeats its label, drop it.
  - Write "…", not three dots.
  - Use sentence case in every interface text, names of features included: "Reset to default", "Tracker panel", "Game mode". Names of people, products, agents and packages keep their capitals, and so do the modes Conversation, Roleplay and Game. Buttons quoted from other apps stay as they are there.
  - `pnpm localization:check` fails on a new text with such a switch label, a bare "OK", "Confirm" or "Yes", "Failed to" at the start, or three dots. Where `.agents/skills/impeccable/reference/ux-writing.md` says something else, these rules win.
- Some English is matched back to its `en.json` template: the fight notes in `packages/shared/src/features/ruleset-combat/notes.ts` (the server writes the English, the client parses it back) and the refusal fallbacks in `ruleset-combat-director.service.ts`. Change those together with the locale file. Leave prompt text the Game Master reads alone unless the task is about the prompt.
- Community locale files are intentionally partial: update only translations the contributor can responsibly supply, and let missing keys fall back to English. Never touch every locale merely to copy English or satisfy key parity.
- Do not translate model prompts or user-authored content, which are not UI copy.
- Before shipping any UI change, run `pnpm ui:check` (or `pnpm ui:check:quick` while iterating): it compares your branch with the branch it grew from and checks only the screens, sizes and starter themes the change could affect, in Chromium, real Vivaldi (110% and 100% zoom) and real WebKit with Show tap timings on, and fails on cut-off pages, popups outside the window, giant pictures, stretched rows and covered buttons. It prints what it chose and why (also at the top of the report), and checks everything by itself when shared files change (global styles, the app shell's entry, dependencies, the check itself). `pnpm ui:check:full` checks everything and refreshes `scripts/ui-check/screen-map.json`; commit that file when it changes. Attach `.tmp/ui-check/report.html` findings (and its tap timings) to the QC report. See `scripts/ui-check/README.md`.
- Check phone and tablet speed or layout in real WebKit (Safari's engine), not Chrome, which does not show the same slow spots. Run `scripts/perf/setup-webkit.sh http://localhost:7860`, then drive pages with `scripts/perf/webkit-qc.mjs`, and include the tap timings readings in the QC report.
- For Android, check the Termux install and launch with `scripts/perf/setup-termux.sh` whenever a change touches dependencies, native modules, the build, `start-termux.sh` or the Android APK's start-up. It needs Docker only, no KVM, and is slow through CPU emulation on x86.
- Also run it with `--from latest` when the change touches the launcher, dependencies, the build or the storage format: it updates the latest release to the branch the way users update, which is where most Termux reports come from.
- Pull requests that change `start-termux.sh`, the dependency files, the build configuration, the scripts the launcher runs or the storage format run both Termux checks in the **Android QC** workflow on their own. A change to the Android APK's start-up alone does not start them.
- Check Android Chrome (the engine the APK's WebView uses) with `scripts/perf/setup-android.sh http://localhost:7860` where `/dev/kvm` exists, or run the manual **Android QC** GitHub workflow on the branch when it does not. Use WebKit for speed findings, because the emulator runs on a PC processor.
- `scripts/perf/README.md` has the full procedure for these three checks.
