// What "Report a problem" says about the system, the browser and the way Marinara is installed, outside the phone apps.
// e2e/report-a-problem.e2e.ts covers the form itself and what the phone apps say.
import assert from "node:assert/strict";
import {
  REPORT_LIMITS,
  reportedSystem,
  type ReportedInstall,
} from "../../../packages/client/src/lib/problem-report.js";
import { runNamedCases } from "../fixtures/named-cases";

const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64)";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const CHROMIUM = "AppleWebKit/537.36 (KHTML, like Gecko)";
const CHROME = `${CHROMIUM} Chrome/143.0.0.0 Safari/537.36`;
const SAFARI = "AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Safari/605.1.15";

const cases: { agent: string; touchPoints?: number; install?: ReportedInstall; says: string }[] = [
  { agent: `${WINDOWS} ${CHROME}`, says: "Windows, Chrome 143" },
  { agent: `${WINDOWS} ${CHROME}`, install: "docker", says: "Windows, Chrome 143, Docker" },
  // A computer with a touch screen is no iPad.
  { agent: `${WINDOWS} ${CHROME} Edg/143.0.0.0`, touchPoints: 10, says: "Windows, Edge 143" },
  { agent: `${WINDOWS} ${CHROME} OPR/125.0.0.0`, says: "Windows, Opera 125" },
  { agent: "Mozilla/5.0 (Windows NT 10.0; rv:146.0) Gecko/20100101 Firefox/146.0", says: "Windows, Firefox 146" },
  { agent: `${MAC} ${SAFARI}`, install: "desktop-app", says: "macOS, Safari 27, desktop app" },
  // The desktop app's own window, as Electron 45 names itself there.
  {
    agent: `${MAC} ${CHROMIUM} MarinaraEngine/2.5.4 Chrome/156.0.8078.159 Electron/45.8.2 Safari/537.36`,
    install: "desktop-app",
    says: "macOS, desktop app",
  },
  { agent: `Mozilla/5.0 (X11; Linux x86_64) ${CHROME}`, says: "Linux, Chrome 143" },
  { agent: `Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) ${CHROME}`, says: "ChromeOS, Chrome 143" },
  // An iPad's Safari says it is a Mac.
  { agent: `${MAC} ${SAFARI}`, touchPoints: 5, says: "iOS, Safari 27" },
  { agent: `${IPHONE} Version/27.0 Mobile/15E148 Safari/604.1`, touchPoints: 5, says: "iOS, Safari 27" },
  { agent: `${IPHONE} CriOS/143.0.7499.92 Mobile/15E148 Safari/604.1`, touchPoints: 5, says: "iOS, Chrome 143" },
  { agent: `${IPHONE} FxiOS/146.0 Mobile/15E148 Safari/605.1.15`, touchPoints: 5, says: "iOS, Firefox 146" },
  {
    agent: `${IPHONE} Version/27.0 EdgiOS/143.0.0.0 Mobile/15E148 Safari/604.1`,
    touchPoints: 5,
    says: "iOS, Edge 143",
  },
  // Marinara on an iPhone's Home Screen: its page names no browser.
  { agent: `${IPHONE} Mobile/15E148`, touchPoints: 5, install: "docker", says: "iOS, Docker" },
  { agent: "Mozilla/5.0 (Android 17; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0", says: "Android 17, Firefox 146" },
  // Chrome on Android always says "Android 10; K", whatever the phone has.
  {
    agent: `Mozilla/5.0 (Linux; Android 10; K) ${CHROMIUM} Chrome/143.0.0.0 Mobile Safari/537.36`,
    says: "Android, Chrome 143",
  },
  {
    agent: `Mozilla/5.0 (Linux; Android 10; K) ${CHROMIUM} SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36`,
    says: "Android, Samsung Internet 29",
  },
  {
    agent: `Mozilla/5.0 (Linux; Android 17; Pixel 9; wv) ${CHROMIUM} Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36`,
    says: "Android 17, Chrome 143",
  },
  { agent: "Something new", says: "" },
  { agent: "Something new", install: "docker", says: "Docker" },
];

await runNamedCases([
  ...cases.map(({ agent, touchPoints = 0, install, says }) => ({
    name: `"${says}": ${agent}`,
    run: () => {
      assert.equal(reportedSystem(agent, touchPoints, install), says);
      assert.ok(says.length <= REPORT_LIMITS.system);
    },
  })),
  {
    name: "an answer from the server that this page does not know is left out",
    run: () => assert.equal(reportedSystem(WINDOWS, 0, "standalone" as ReportedInstall), "Windows"),
  },
]);

console.log("What a problem report says about the system and the browser is right.");
