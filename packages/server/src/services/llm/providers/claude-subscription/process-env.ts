// The environment of a Claude Code process that Marinara starts (#11629): the server's own, with Claude Code's usage
// statistics, error reports and update checks turned off. No Node here: platform/claude-code-cli.ts uses it too.

/** Claude Code's one switch for all of its background traffic. It also stops the plan limits. */
const ALL_BACKGROUND_TRAFFIC = "CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC";
/** The narrower switches, which leave the plan limits working. */
const STATISTICS_REPORTS_UPDATES = ["DISABLE_TELEMETRY", "DISABLE_ERROR_REPORTING", "DISABLE_AUTOUPDATER"];
/**
 * Which program started Claude Code. A server started from the Claude desktop app inherits `claude-desktop`, and Claude
 * Code then sends the end of every reply to the model once more, to decide whether to notify the person. Without it, the
 * SDK sets its own value.
 */
const STARTED_BY = "CLAUDE_CODE_ENTRYPOINT";

/**
 * The server's environment for a Claude Code process, for the plan usage read or for any other start. The person's own
 * settings win: with the one switch set, even to an empty value (which turns the traffic back on), nothing is added,
 * and a narrower switch keeps its value. The name of the program that started the server is always left out.
 */
export function claudeCodeEnv(use: "plan-usage" | "other", env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const result = { ...env };
  delete result[STARTED_BY];
  if (env[ALL_BACKGROUND_TRAFFIC] !== undefined) return result;
  // Looked up in `env`, not in the copy: on Windows only process.env ignores the case of a name.
  for (const name of use === "plan-usage" ? STATISTICS_REPORTS_UPDATES : [ALL_BACKGROUND_TRAFFIC]) {
    if (env[name] === undefined) result[name] = "1";
  }
  return result;
}

/** Whether the person turned Claude Code's background traffic off themselves. Any value counts, `0` too. */
export function isClaudeCodeTrafficOff(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env[ALL_BACKGROUND_TRAFFIC]);
}
