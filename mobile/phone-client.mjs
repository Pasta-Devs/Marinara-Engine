// @ts-check
// The mark that tells the Engine's client it runs on a phone's own core (#11270). The app packs the client build a
// computer serves, with this one line added to its index.html (build-client.mjs), and the client then leaves out what
// a phone's core cannot do (RUNS_ON_PHONE in packages/client/src/lib/build-flags.ts). A computer never serves the mark,
// so a browser and an Engine the app reaches on another machine show everything. The test bed marks the client it
// serves with the same function and leaves out the same pictures (e2e/web-core-bed/bed.ts).

/** A release channel's id, as release-channels.json writes one. */
const CHANNEL_ID = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/u;

/**
 * @param {string} indexHtml the client build's index.html
 * @param {{ app?: "android" | "ios", channel?: string, branch?: string }} [build] which app the page goes into, and the
 *   release channel and branch its build follows (MARINARA_PHONE_CHANNEL and MARINARA_PHONE_BRANCH in build-client.mjs),
 *   which the client's Release channel section names (PHONE_APP, PHONE_CHANNEL and PHONE_BRANCH in
 *   packages/client/src/lib/build-flags.ts)
 * @returns {string} the same page, marked
 */
export function markPhoneClient(indexHtml, { app, channel, branch } = {}) {
  if (channel !== undefined && !CHANNEL_ID.test(channel)) throw new Error(`${channel} is no release channel's id`);
  if (branch !== undefined && !/^[A-Za-z0-9._/-]{1,100}$/u.test(branch)) throw new Error(`${branch} is no branch name`);
  // A <meta>, since the page's policy allows no inline script.
  const marks = [
    '<meta name="marinara-core" content="phone" />',
    ...(app ? [`<meta name="marinara-phone-app" content="${app}" />`] : []),
    ...(channel ? [`<meta name="marinara-phone-channel" content="${channel}" />`] : []),
    ...(channel && branch ? [`<meta name="marinara-phone-branch" content="${branch}" />`] : []),
  ];
  const marked = indexHtml.replace(/<head>/u, `<head>\n    ${marks.join("\n    ")}`);
  if (marked === indexHtml) throw new Error("The client's index.html has no <head> to put the phone's mark in");
  return marked;
}

/**
 * The client's files that show Dottore, by their path in the client build: the phone apps come without his pictures, and
 * the marked client never asks for them. The pictures of release 2.5.4 are of him and his friends.
 */
const LEFT_OUT_PICTURES =
  /^(?:sprites\/dottore|sprites\/mari\/dottore|releases\/2\.5\.4|images\/chat-widgets\/dottore-crest\.svg)(?:\/|$)/u;

/** @param {string} path a file or folder of the client build, with "/" @returns {boolean} whether the apps leave it out */
export function isLeftOutPicture(path) {
  return LEFT_OUT_PICTURES.test(path);
}
