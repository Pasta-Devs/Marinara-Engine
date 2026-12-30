// @ts-check
// The App Store Connect API for the iPhone TestFlight workflow (.github/workflows/mobile-testflight.yml), with Node's
// own modules only. It finds the app's record, waits while Apple processes an uploaded build, and gives a release
// channel's build to that channel's TestFlight group (mobile/README.md, "Release channels on the phones"). The key is
// the team key that the workflow writes to $API_PRIVATE_KEYS_DIR/AuthKey_<key id>.p8, where xcodebuild and altool find
// it too.
//
//   node app-store-connect.mjs app <bundle id>                         checks the settings, prints the app's id
//   node app-store-connect.mjs wait <app id> <version> <build number>  waits until the build is ready to test
//   node app-store-connect.mjs group-kind <app id> <group name>        checks the channel's group, prints whether it is
//                                                                      an external one
//   node app-store-connect.mjs group <app id> <version> <build number> <group name>
//                                                                      adds the build to the group, and sends it to
//                                                                      Beta App Review for an external group
import { createPrivateKey, sign } from "node:crypto";
import { appendFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const API = "https://api.appstoreconnect.apple.com";
const ENVIRONMENT_SECRET =
  "a secret of the app-store environment (Settings > Environments > app-store > Environment secrets)";
const KEYS_PAGE = "App Store Connect > Users and Access > Integrations > App Store Connect API";

/** What each setting is and where it goes, for the message when one is missing. */
export const SETTINGS = {
  APP_STORE_CONNECT_ISSUER_ID: `${ENVIRONMENT_SECRET}: the Issuer ID shown above the keys in ${KEYS_PAGE}`,
  APP_STORE_CONNECT_KEY_ID: `${ENVIRONMENT_SECRET}: the Key ID in the key's row in ${KEYS_PAGE}`,
  APP_STORE_CONNECT_PRIVATE_KEY:
    `${ENVIRONMENT_SECRET}: the whole text of the key's file AuthKey_<Key ID>.p8, ` +
    "from -----BEGIN PRIVATE KEY----- to -----END PRIVATE KEY-----",
  APPLE_TEAM_ID:
    "a repository variable (Settings > Secrets and variables > Actions > Variables): the Team ID under " +
    "Membership details at developer.apple.com/account",
};

/**
 * @typedef {{ keyId: string, issuerId: string, privateKey: import("node:crypto").KeyObject }} Key
 * @typedef {{ id: string, type: string, attributes?: Record<string, any>, relationships?: Record<string, any> }} Resource
 */

/**
 * Reads the key's ids from the environment and the key from its file. Throws one error that names every setting that
 * is missing or wrong, and where it goes, APPLE_TEAM_ID included when the caller needs it.
 * @param {Record<string, string | undefined>} env
 * @param {{ teamId?: boolean }} [options]
 * @returns {Key}
 */
export function readKey(env, { teamId = false } = {}) {
  const problems = [];
  const keyId = env.APP_STORE_CONNECT_KEY_ID?.trim() ?? "";
  const issuerId = env.APP_STORE_CONNECT_ISSUER_ID?.trim() ?? "";
  /** @type {[keyof SETTINGS, string][]} */
  const named = [
    ["APP_STORE_CONNECT_ISSUER_ID", issuerId],
    ["APP_STORE_CONNECT_KEY_ID", keyId],
  ];
  if (teamId) named.push(["APPLE_TEAM_ID", env.APPLE_TEAM_ID?.trim() ?? ""]);
  for (const [name, value] of named) {
    if (!value) problems.push(`${name} is missing. It is ${SETTINGS[name]}.`);
  }

  let text = "";
  try {
    text = readFileSync(join(env.API_PRIVATE_KEYS_DIR ?? "", `AuthKey_${keyId}.p8`), "utf8").trim();
  } catch {}
  /** @type {import("node:crypto").KeyObject | undefined} */
  let privateKey;
  if (!text) {
    problems.push(`APP_STORE_CONNECT_PRIVATE_KEY is missing. It is ${SETTINGS.APP_STORE_CONNECT_PRIVATE_KEY}.`);
  } else {
    try {
      privateKey = createPrivateKey(text);
    } catch {}
    if (privateKey?.asymmetricKeyType !== "ec") {
      problems.push(
        "APP_STORE_CONNECT_PRIVATE_KEY is not the text of an App Store Connect key. It is " +
          `${SETTINGS.APP_STORE_CONNECT_PRIVATE_KEY}.`,
      );
    }
  }

  if (problems.length > 0 || !privateKey) throw new Error(problems.join(" "));
  return { keyId, issuerId, privateKey };
}

/**
 * A token for the App Store Connect API: a JSON Web Token signed with ES256 that lasts 15 minutes (Apple's limit is
 * 20).
 * @param {Key} key
 * @param {number} [now]
 */
export function appStoreToken({ keyId, issuerId, privateKey }, now = Date.now()) {
  const iat = Math.floor(now / 1000);
  /** @param {object} value */
  const part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const header = part({ alg: "ES256", kid: keyId, typ: "JWT" });
  const claims = part({ iss: issuerId, iat, exp: iat + 15 * 60, aud: "appstoreconnect-v1" });
  const signature = sign("sha256", Buffer.from(`${header}.${claims}`), { key: privateKey, dsaEncoding: "ieee-p1363" });
  return `${header}.${claims}.${signature.toString("base64url")}`;
}

const HINTS = {
  401:
    " Check that the Key ID, the Issuer ID and the .p8 text belong to the same key, and that the key is still " +
    `active in ${KEYS_PAGE}.`,
  403: " The key's role does not allow this, or an agreement waits for the account holder in App Store Connect > Business.",
};

/**
 * A request that failed in a way that can pass: no whole answer, too many requests (429) or an error on Apple's side
 * (5xx). `short` says so without any of Apple's text.
 */
class PassingError extends Error {
  /**
   * @param {string} short
   * @param {string} [rest]
   */
  constructor(short, rest = "") {
    super(short + rest);
    this.short = short;
  }
}

/**
 * One GET request. Throws with Apple's reasons when the answer is not a success.
 * @param {Key} key
 * @param {string} path
 * @param {{ api?: string, timeout?: number }} [options] `timeout`: the seconds the whole answer may take
 */
async function get(key, path, options = {}) {
  return send(key, "GET", path, undefined, options);
}

/**
 * One request, with a JSON body for a POST. A 204 answers {}. Throws with Apple's reasons when the answer is not a
 * success, and the error carries the status.
 * @param {Key} key
 * @param {"GET" | "POST"} method
 * @param {string} path
 * @param {object | undefined} body
 * @param {{ api?: string, timeout?: number }} [options]
 */
async function send(key, method, path, body, { api = API, timeout } = {}) {
  /** @type {Record<string, string>} */
  const headers = { Authorization: `Bearer ${appStoreToken(key)}` };
  if (body) headers["Content-Type"] = "application/json";
  const noAnswer = (/** @type {any} */ error) =>
    new PassingError(
      `App Store Connect gave no whole answer (${error.cause?.code ?? error.name})`,
      ` to ${method} ${path}.`,
    );
  const signal = timeout ? AbortSignal.timeout(timeout * 1000) : undefined;
  const response = await fetch(api + path, { method, headers, signal, body: body && JSON.stringify(body) }).catch(
    (error) => {
      throw noAnswer(error);
    },
  );
  if (response.status === 204) return {};
  const answer = await response.json().catch((error) => {
    if (response.ok) throw noAnswer(error);
    return {};
  });
  if (!response.ok) {
    /** @type {{ code?: string, title?: string, detail?: string }[]} */
    const errors = answer.errors ?? [];
    const reasons = errors.map((error) => `${error.code}: ${error.detail ?? error.title}`).join("; ");
    const hint = HINTS[/** @type {keyof HINTS} */ (response.status)] ?? "";
    const short = `App Store Connect answered ${response.status}`;
    const rest = ` to ${method} ${path}: ${reasons || response.statusText}.${hint}`;
    const error =
      response.status === 429 || response.status >= 500 ? new PassingError(short, rest) : new Error(short + rest);
    throw Object.assign(error, { status: response.status });
  }
  return answer;
}

/**
 * The app's record for a bundle id, which only a person can create in App Store Connect.
 * @param {Key} key
 * @param {string} bundleId
 * @returns {Promise<Resource>}
 */
async function findApp(key, bundleId) {
  const { data } = await get(
    key,
    `/v1/apps?filter[bundleId]=${encodeURIComponent(bundleId)}&fields[apps]=name,bundleId`,
  );
  /** @type {Resource | undefined} */
  const app = data.find((/** @type {Resource} */ app) => app.attributes?.bundleId === bundleId);
  if (!app) {
    throw new Error(
      `App Store Connect has no app with the bundle ID ${bundleId}. The account holder creates its record by hand: ` +
        "App Store Connect > Apps > + > New App (mobile/README.md, Put it on your iPhone, says what to type).",
    );
  }
  return app;
}

/**
 * What a build's state means for the run: wait, ready to test, or refused with Apple's reasons.
 * @param {{ upload?: Resource, build?: Resource, beta?: Resource }} state
 * @returns {{ outcome: "wait" | "ready" | "refused", reason?: string }}
 */
export function buildOutcome({ upload, build, beta }) {
  /** @type {{ code?: string, description?: string }[]} */
  const errors = upload?.attributes?.state?.errors ?? [];
  const reasons = errors.map((error) => `${error.code}: ${error.description}`).join("; ");
  if (upload?.attributes?.state?.state === "FAILED") {
    return { outcome: "refused", reason: reasons || "Apple refused the upload and gave no reason" };
  }
  const processing = build?.attributes?.processingState;
  if (processing === "FAILED" || processing === "INVALID") {
    return {
      outcome: "refused",
      reason: reasons || `Apple marked the build ${processing}; its email to the account holder says why`,
    };
  }
  if (processing !== "VALID") return { outcome: "wait" };
  const internal = beta?.attributes?.internalBuildState;
  if (internal === "READY_FOR_BETA_TESTING" || internal === "IN_BETA_TESTING") return { outcome: "ready" };
  if (internal === "MISSING_EXPORT_COMPLIANCE") {
    return {
      outcome: "refused",
      reason:
        "App Store Connect asks for the build's export compliance answer, which ITSAppUsesNonExemptEncryption in " +
        "Info.plist should have given",
    };
  }
  if (internal === "PROCESSING_EXCEPTION" || internal === "EXPIRED") {
    return { outcome: "refused", reason: `TestFlight marked the build ${internal}` };
  }
  return { outcome: "wait" };
}

const UPLOADED =
  "The upload went through: TestFlight shows the build once Apple is done, and a new run uploads another build.";
const sleep = (/** @type {number} */ seconds) => new Promise((done) => setTimeout(done, seconds * 1000));

/** How many times in a row the wait for Apple asks again after a request that failed in a way that can pass. */
export const RETRIES = 5;

/**
 * Asks for the build and its upload until Apple has processed it, then writes the job summary.
 * @param {Key} key
 * @param {string} appId
 * @param {string} version
 * @param {string} buildNumber
 * @param {{ api?: string, minutes?: number, pause?: number, timeout?: number }} [options] `minutes`: how long to wait
 *   for Apple; `pause`: the seconds between two rounds of questions; `timeout`: the seconds one answer may take
 */
export async function waitForBuild(
  key,
  appId,
  version,
  buildNumber,
  { api = API, minutes = 60, pause = 30, timeout = 30 } = {},
) {
  const started = Date.now();
  const query = (/** @type {Record<string, string>} */ params) => new URLSearchParams(params).toString();
  const buildsPath =
    "/v1/builds?" +
    query({
      "filter[app]": appId,
      "filter[version]": buildNumber,
      "filter[preReleaseVersion.version]": version,
      include: "buildBetaDetail",
      "fields[builds]": "version,processingState,buildAudienceType,uploadedDate,expirationDate,buildBetaDetail",
      "fields[buildBetaDetails]": "internalBuildState",
    });
  const uploadsPath =
    `/v1/apps/${appId}/buildUploads?` +
    query({
      "filter[cfBundleVersion]": buildNumber,
      "filter[cfBundleShortVersionString]": version,
      "filter[platform]": "IOS",
    });

  let last = "";
  /** @type {{ upload?: Resource, build?: Resource, beta?: Resource }} */
  let state = {};
  let result = buildOutcome(state);
  let failures = 0;
  while (Date.now() - started < minutes * 60_000) {
    let builds;
    try {
      builds = await get(key, buildsPath, { api, timeout });
      failures = 0;
    } catch (error) {
      if (!(error instanceof PassingError)) throw error;
      failures += 1;
      if (failures > RETRIES) {
        throw new Error(`${error.message} That is ${failures} failed requests in a row. ${UPLOADED}`);
      }
      console.log(`${error.short}. Asking again in ${pause} s (${failures} of ${RETRIES}).`);
      await sleep(pause);
      continue;
    }
    // The upload's own record holds Apple's reasons when it refuses a build. Not every account may read it.
    const uploads = await get(key, uploadsPath, { api, timeout }).catch((error) => {
      console.log(`Could not read the upload's record (${error.message})`);
      return { data: [] };
    });
    state = {
      upload: uploads.data[0],
      build: builds.data[0],
      beta: (builds.included ?? []).find((/** @type {Resource} */ item) => item.type === "buildBetaDetails"),
    };
    result = buildOutcome(state);
    const now = [
      `upload ${state.upload?.attributes?.state?.state ?? "not listed yet"}`,
      `processing ${state.build?.attributes?.processingState ?? "not listed yet"}`,
      `internal testing ${state.beta?.attributes?.internalBuildState ?? "not listed yet"}`,
    ].join(", ");
    if (now !== last) console.log(`${Math.round((Date.now() - started) / 1000)} s: ${now}`);
    last = now;
    if (result.outcome !== "wait") break;
    await sleep(pause);
  }

  const waited = Math.round((Date.now() - started) / 60_000);
  const lines = [
    "## TestFlight",
    "",
    "| | |",
    "| --- | --- |",
    `| Version | ${version} |`,
    `| Build | ${buildNumber} |`,
    `| Processing state | ${state.build?.attributes?.processingState ?? "not listed"} |`,
    `| Internal testing | ${state.beta?.attributes?.internalBuildState ?? "not listed"} |`,
    `| Audience | ${state.build?.attributes?.buildAudienceType ?? "not listed"} |`,
    `| Ready to test | ${result.outcome === "ready" ? "yes" : "no"} |`,
    `| Waited for Apple | ${waited} min |`,
    "",
    `[The app's TestFlight page](https://appstoreconnect.apple.com/apps/${appId}/testflight/ios)`,
  ];
  if (result.reason) lines.push("", `Apple's answer: ${result.reason}`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join("\n")}\n`);
  console.log(lines.join("\n"));

  if (result.outcome === "refused")
    throw new Error(`Apple refused build ${version} (${buildNumber}): ${result.reason}`);
  if (result.outcome === "wait") {
    throw new Error(`Apple had not finished build ${version} (${buildNumber}) after ${minutes} minutes. ${UPLOADED}`);
  }
}

/** The external states of a build that Beta App Review has, or has passed. */
const REVIEWED = new Set([
  "WAITING_FOR_BETA_REVIEW",
  "IN_BETA_REVIEW",
  "BETA_APPROVED",
  "READY_FOR_BETA_TESTING",
  "IN_BETA_TESTING",
]);

const GROUPS_PAGE = "App Store Connect > Apps > Marinara Engine > TestFlight";

/**
 * What is wrong with a channel's TestFlight group, or null when nothing is. An internal group that gets every build would
 * get every channel's builds: its testers could not keep to one channel.
 * @param {Resource | undefined} group
 * @param {string} name
 */
export function groupProblem(group, name) {
  if (!group) {
    return (
      `App Store Connect has no TestFlight group named "${name}" for the app. Make it in ${GROUPS_PAGE}: + beside ` +
      `Internal Testing or External Testing, with exactly that name (the channel's label in release-channels.json).`
    );
  }
  if (group.attributes?.isInternalGroup && group.attributes?.hasAccessToAllBuilds) {
    return (
      `The internal TestFlight group "${name}" gets every build, so its testers would get every channel's. Turn off ` +
      `Automatic Distribution for it in ${GROUPS_PAGE}.`
    );
  }
  return null;
}

/**
 * The app's TestFlight group of this name.
 * @param {Key} key @param {string} appId @param {string} name @param {{ api?: string }} [options]
 * @returns {Promise<Resource>}
 */
export async function findGroup(key, appId, name, options = {}) {
  const query = new URLSearchParams({
    "filter[app]": appId,
    "filter[name]": name,
    "fields[betaGroups]": "name,isInternalGroup,hasAccessToAllBuilds,publicLinkEnabled,publicLink",
    limit: "200",
  });
  const { data } = await get(key, `/v1/betaGroups?${query}`, options);
  const group = data.find((/** @type {Resource} */ one) => one.attributes?.name === name);
  const problem = groupProblem(group, name);
  if (problem || !group) throw new Error(problem ?? name);
  return group;
}

/**
 * The number of another build of this version that Beta App Review has now, or undefined.
 * @param {Key} key @param {string} appId @param {string} version @param {string} buildId @param {{ api?: string }} options
 * @returns {Promise<string | undefined>}
 */
async function buildInReview(key, appId, version, buildId, options) {
  const query = new URLSearchParams({
    "filter[app]": appId,
    "filter[preReleaseVersion.version]": version,
    "filter[betaAppReviewSubmission.betaReviewState]": "WAITING_FOR_REVIEW,IN_REVIEW",
    "filter[expired]": "false",
    "fields[builds]": "version",
  });
  const { data } = await get(key, `/v1/builds?${query}`, options);
  return data.find((/** @type {Resource} */ one) => one.id !== buildId)?.attributes?.version;
}

/**
 * Gives an uploaded build to a channel's group. An external group's testers get it only once Apple's Beta App Review
 * has passed the version, so the build goes to review too; that it is there already is no error, nor that Apple still
 * reviews another build of the version, since it takes one at a time.
 * @param {Key} key @param {string} appId @param {string} version @param {string} buildNumber @param {string} name
 * @param {{ api?: string }} [options]
 */
export async function addToGroup(key, appId, version, buildNumber, name, { api = API } = {}) {
  const group = await findGroup(key, appId, name, { api });
  const query = new URLSearchParams({
    "filter[app]": appId,
    "filter[version]": buildNumber,
    "filter[preReleaseVersion.version]": version,
    "fields[builds]": "version",
  });
  const { data } = await get(key, `/v1/builds?${query}`, { api });
  const build = data[0];
  if (!build) throw new Error(`App Store Connect lists no build ${version} (${buildNumber}) of the app`);
  await send(
    key,
    "POST",
    `/v1/betaGroups/${group.id}/relationships/builds`,
    { data: [{ type: "builds", id: build.id }] },
    { api },
  );
  const lines = [`Build ${version} (${buildNumber}) is in the TestFlight group "${name}".`];
  const reviewing = group.attributes?.isInternalGroup
    ? undefined
    : await buildInReview(key, appId, version, build.id, { api });
  if (reviewing) {
    // ponytail: nothing submits this build later by itself. The next upload after the review goes there, or a person
    // presses Submit Review. A run that waits for the review's end would hold it back for a day or more.
    lines.push(
      `It did not go to Beta App Review: Apple still reviews build ${reviewing}, and takes one build of a version at a ` +
        "time. The next upload after that review goes there, or submit this one by hand in App Store Connect.",
    );
  } else if (!group.attributes?.isInternalGroup) {
    const review = {
      data: { type: "betaAppReviewSubmissions", relationships: { build: { data: { type: "builds", id: build.id } } } },
    };
    try {
      await send(key, "POST", "/v1/betaAppReviewSubmissions", review, { api });
      lines.push("It went to Beta App Review; its testers get it once Apple passes it.");
    } catch (error) {
      // Apple answers 409 both when the build is in review or passed already and when the submission is refused, such
      // as for a missing test description: only a build whose external state says so counts.
      if (/** @type {any} */ (error).status !== 409) throw error;
      const { data: beta } = await get(key, `/v1/builds/${build.id}/buildBetaDetail`, { api }).catch(() => ({
        data: null,
      }));
      if (!REVIEWED.has(beta?.attributes?.externalBuildState)) throw error;
      lines.push("Beta App Review has it already.");
    }
  }
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join(" ")}\n`);
  console.log(lines.join(" "));
}

/** @param {string[]} args */
async function main([command, ...args]) {
  const key = readKey(process.env, { teamId: command === "app" });
  if (command === "app" && args.length === 1) {
    const app = await findApp(key, args[0]);
    console.log(`App Store Connect has "${app.attributes?.name}" (${args[0]}), app ${app.id}`);
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `app=${app.id}\n`);
  } else if (command === "wait" && args.length === 3) {
    const [appId, version, buildNumber] = args;
    await waitForBuild(key, appId, version, buildNumber);
  } else if (command === "group-kind" && args.length === 2) {
    const [appId, name] = args;
    const external = !(await findGroup(key, appId, name)).attributes?.isInternalGroup;
    console.log(`The TestFlight group "${name}" is ${external ? "an external" : "an internal"} one`);
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `external=${external}\n`);
  } else if (command === "group" && args.length === 4) {
    const [appId, version, buildNumber, name] = args;
    await addToGroup(key, appId, version, buildNumber, name);
  } else {
    throw new Error(
      "Usage: app-store-connect.mjs app <bundle id> | wait <app id> <version> <build number> | " +
        "group-kind <app id> <group name> | group <app id> <version> <build number> <group name>",
    );
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.log(`::error::${error.message}`);
    process.exit(1);
  });
}
