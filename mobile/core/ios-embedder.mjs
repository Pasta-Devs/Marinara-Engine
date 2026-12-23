// @ts-check
// The iPhone app's embedder for the core's page (#11270): the build (mobile/build-ios-core.mjs) puts it in the app as the
// page's embedder.mjs. It takes the app's key off the page before anything else runs (ios-app.mjs) and starts the page
// with the app's relay as its port, and the app's files and HTTP. The settings it hands over are none: the core's
// defaults, with its data folder in the app's own storage (DeviceFilesPlugin.swift) and its log at warn. No
// ENCRYPTION_KEY, so the core keeps its key in the data folder (.encryption-key), as a computer keeps it in its own.
import { takeApp } from "./ios-app.mjs";
import { startCorePage } from "./core-page.mjs";
import { openAppFiles } from "./ios-files.mjs";
import { openRelay } from "./ios-relay.mjs";

const callApp = takeApp();
/** @type {import("./core-hop.mjs").HostHttp} */
const http = {
  resolve: () => Promise.reject(new Error("The app has no HTTP yet")),
  request: () => Promise.reject(new Error("The app has no HTTP yet")),
};
startCorePage(openRelay(callApp), { settings: {}, http, files: openAppFiles(callApp) });
