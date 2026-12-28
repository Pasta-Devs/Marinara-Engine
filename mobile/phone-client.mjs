// @ts-check
// The mark that tells the Engine's client it runs on a phone's own core (#11270). The app packs the client build a
// computer serves, with this one line added to its index.html (build-client.mjs), and the client then leaves out what
// a phone's core cannot do (RUNS_ON_PHONE in packages/client/src/lib/build-flags.ts). A computer never serves the mark,
// so a browser and an Engine the app reaches on another machine show everything. The test bed marks the client it
// serves with the same function and leaves out the same pictures (e2e/web-core-bed/bed.ts).

/** @param {string} indexHtml the client build's index.html @returns {string} the same page, marked */
export function markPhoneClient(indexHtml) {
  // A <meta>, since the page's policy allows no inline script.
  const marked = indexHtml.replace(/<head>/u, '<head>\n    <meta name="marinara-core" content="phone" />');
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
