// @ts-check
// The Android app's embedder for the core's page (#11270): the build (mobile/build-core.mjs) puts it in the app's
// assets as the page's embedder.mjs. The app's core web view (CoreView.java) gives this page three objects, each a web
// message listener that answers this origin's main frame alone: marinaraCoreRelay (the relay, CoreRelay.java),
// marinaraDeviceFiles (the files, DeviceFilesPlugin.java) and marinaraHostHttp (the HTTP, HostHttpPlugin.java).
//
// connect/host-http.mjs, which the build serves at /connect/ here too, keeps its object as it loads, which the import
// below does first. This module takes the other two, removes all three from window, so nothing that runs later on the
// page finds them, and starts the page with the relay's object as its port. The settings it hands over are none: the
// core's defaults, with its data folder at /packages/server/data, which is files/engine/data in the app's own storage,
// and its log at warn. No ENCRYPTION_KEY, so the core keeps its key in the data folder (.encryption-key), as a
// computer keeps it in its own.
import { startCorePage } from "./core-page.mjs";
import { openAppFiles } from "./device-files.mjs";
import { createHostHttp } from "../connect/host-http.mjs";

const page = /** @type {Record<string, any>} */ (globalThis);
const relay = page.marinaraCoreRelay;
const files = page.marinaraDeviceFiles;
for (const name of ["marinaraCoreRelay", "marinaraDeviceFiles", "marinaraHostHttp"]) delete page[name];

startCorePage(
  relay,
  (async () => ({ settings: {}, http: createHostHttp(), files: await openAppFiles({ channel: files }) }))(),
);
