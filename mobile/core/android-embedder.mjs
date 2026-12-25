// @ts-check
// The Android app's embedder for the core's page (#11270): the build (mobile/build-core.mjs) puts it in the app's
// assets as the page's embedder.mjs. The app's core web view (CoreView.java) gives this page three objects, each a web
// message listener that answers this origin's main frame alone: marinaraCoreRelay (the relay, CoreRelay.java),
// marinaraDeviceFiles (the files, DeviceFilesPlugin.java) and marinaraHostHttp (the HTTP, HostHttpPlugin.java). The
// files' object also tells this page how the core's worker opens a socket for each of the three (android-sockets.mjs); the
// objects then carry nothing but a channel whose socket did not open or has closed.
//
// connect/host-http.mjs, which the build serves at /connect/ here too, keeps its object as it loads, which the import
// below does first. This module takes the other two, removes all three from window, so nothing that runs later on the
// page finds them, and starts the page with the relay's object as its port. The settings it hands over are those both apps
// share (APP_SETTINGS in core-page.mjs); the others stay at the core's defaults, with its data folder at
// /packages/server/data, which is files/engine/data in the app's own storage, and its log at warn. No ENCRYPTION_KEY, so
// the core keeps its key in the data folder (.encryption-key), as a computer keeps it in its own.
import { APP_SETTINGS, startCorePage } from "./core-page.mjs";
import { askForSockets } from "./android-sockets.mjs";
import { openAppFiles } from "./device-files.mjs";
import { createHostHttp } from "../connect/host-http.mjs";

const page = /** @type {Record<string, any>} */ (globalThis);
const relay = page.marinaraCoreRelay;
const files = page.marinaraDeviceFiles;
for (const name of ["marinaraCoreRelay", "marinaraDeviceFiles", "marinaraHostHttp"]) delete page[name];

startCorePage(
  relay,
  (async () => ({ settings: APP_SETTINGS, http: createHostHttp(), files: await openAppFiles({ channel: files }) }))(),
  { sockets: askForSockets(files) },
);
