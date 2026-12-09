import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseEnv } from "node:util";

const repoRoot = resolve(import.meta.dirname, "..");

export const PLAYWRIGHT_PORT_DEFAULTS = {
  PLAYWRIGHT_CLIENT_PORT: 5178,
  PLAYWRIGHT_SERVER_PORT: 7971,
  PLAYWRIGHT_MOBILE_CLIENT_PORT: 5179,
  PLAYWRIGHT_MOBILE_SERVER_PORT: 7972,
};

/** @param {string | undefined} raw @param {number} fallback */
function parsePort(raw, fallback) {
  const value = raw?.trim();
  if (!value || !/^\d+$/u.test(value)) return fallback;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 65535 ? parsed : fallback;
}

/**
 * The e2e servers' four ports. Each comes from the environment when exported, else from the `.env` that
 * `MARINARA_ENV_FILE` names (relative to the repo root) or the root `.env`, the way `pnpm dev` and Vite read
 * `PORT` and `VITE_PORT`, else the default. Checkouts side by side keep their own ports in `.env`, so two
 * of them can run specs at the same time.
 *
 * @param {NodeJS.ProcessEnv} [env]
 * @param {string} [envFile]
 */
export function resolvePlaywrightPorts(
  env = process.env,
  envFile = resolve(repoRoot, env.MARINARA_ENV_FILE?.trim() || ".env"),
) {
  /** @type {Record<string, string | undefined>} */
  let fromFile = {};
  try {
    fromFile = parseEnv(readFileSync(envFile, "utf8"));
  } catch {
    // No readable .env: the exported values and the defaults decide.
  }
  /** @param {keyof typeof PLAYWRIGHT_PORT_DEFAULTS} key */
  const port = (key) => parsePort(env[key] ?? fromFile[key], PLAYWRIGHT_PORT_DEFAULTS[key]);
  return {
    clientPort: port("PLAYWRIGHT_CLIENT_PORT"),
    serverPort: port("PLAYWRIGHT_SERVER_PORT"),
    mobileClientPort: port("PLAYWRIGHT_MOBILE_CLIENT_PORT"),
    mobileServerPort: port("PLAYWRIGHT_MOBILE_SERVER_PORT"),
  };
}
