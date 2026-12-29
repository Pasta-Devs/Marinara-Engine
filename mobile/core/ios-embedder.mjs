// @ts-check
// The iPhone app's embedder for the core's page (#11270): the build (mobile/build-ios-core.mjs) puts it in the app as the
// page's embedder.mjs. It takes the app's keys off the page before anything else runs (ios-app.mjs) and starts the page
// with the app's relay as its port, and the app's files and HTTP. The settings it hands over are those both apps share
// (APP_SETTINGS in core-page.mjs) and one of its own; the others stay at the core's defaults, with its data folder in
// the app's own storage (DeviceFilesPlugin.swift) and its log at warn. No ENCRYPTION_KEY: the core has no key at all. The
// app encrypts the saved API keys for it, with one from the keychain (ios-secrets.mjs, SecretsPlugin.swift).
//
// OFFICIAL_PACKAGES_KEY is the iPhone's rule that package code comes only from the official catalog (#11634,
// platform-web/env.ts). With it the core reads no other catalog, and it runs a package's code only when this iPhone
// downloaded it: each download is marked with this secret, which the app keeps in the keychain, outside the data
// folder, and which never moves to another device. Handing it over is what turns the rule on, even when it is empty.
import { takeApp, takePackageKey, takeSecretsKey } from "./ios-app.mjs";
import { APP_SETTINGS, startCorePage } from "./core-page.mjs";
import { openAppFiles } from "./ios-files.mjs";
import { openAppHttp } from "./ios-http.mjs";
import { openRelay } from "./ios-relay.mjs";

const callApp = takeApp();
startCorePage(openRelay(callApp), {
  settings: { ...APP_SETTINGS, OFFICIAL_PACKAGES_KEY: takePackageKey() },
  http: openAppHttp(callApp),
  files: openAppFiles(callApp),
  secretsKey: takeSecretsKey(),
});
