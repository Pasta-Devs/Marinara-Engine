// @ts-check
// The mark that tells the Engine's client it runs on a phone's own core (#11270). The app packs the client build a
// computer serves, with this one line added to its index.html (build-client.mjs), and the client then leaves out what
// a phone's core cannot do (RUNS_ON_PHONE in packages/client/src/lib/build-flags.ts). A computer never serves the mark,
// so a browser and an Engine the app reaches on another machine show everything. The test bed marks the client it
// serves with the same function (e2e/web-core-bed/bed.ts).

/** @param {string} indexHtml the client build's index.html @returns {string} the same page, marked */
export function markPhoneClient(indexHtml) {
  // A <meta>, since the page's policy allows no inline script.
  const marked = indexHtml.replace(/<head>/u, '<head>\n    <meta name="marinara-core" content="phone" />');
  if (marked === indexHtml) throw new Error("The client's index.html has no <head> to put the phone's mark in");
  return marked;
}
