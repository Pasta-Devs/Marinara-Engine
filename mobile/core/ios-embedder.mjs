// @ts-check
// The iPhone app's embedder for the core's page (#11270): the build (mobile/build-ios-core.mjs) puts it in the app as the
// page's embedder.mjs. It takes the app's key off the page before anything else runs (ios-app.mjs) and starts the page
// with the app's relay as its port, and the app's files and HTTP. All settings but one stay at the core's defaults, with
// its data folder in the app's own storage (DeviceFilesPlugin.swift) and its log at warn. No ENCRYPTION_KEY, so the core
// keeps its key in the data folder (.encryption-key), as a computer keeps it in its own.
import { takeApp } from "./ios-app.mjs";
import { startCorePage } from "./core-page.mjs";
import { openAppFiles } from "./ios-files.mjs";
import { openAppHttp } from "./ios-http.mjs";
import { openRelay } from "./ios-relay.mjs";

/**
 * A profile whose JSON would be larger goes out as a ZIP, which the client offers then. The core writes a ZIP a piece at a
 * time and holds a JSON whole, several times over: a fresh install's 39 MiB took 1.6 GiB, more than a phone gives a page.
 */
const settings = { PROFILE_EXPORT_JSON_LIMIT_BYTES: String(8 * 1024 * 1024) };

const callApp = takeApp();
startCorePage(openRelay(callApp), { settings, http: openAppHttp(callApp), files: openAppFiles(callApp) });
