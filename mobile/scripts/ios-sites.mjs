// @ts-check
// Stand-in sites for the iPhone and iPad check (ios/App/AppUITests). No npm dependencies. CI starts it in the
// background before the UI tests (.github/workflows/mobile-app.yml); the simulator reaches this machine at 127.0.0.1.
//
//   node mobile/scripts/ios-sites.mjs <folder>
//
// It writes a certificate authority and two certificates into <folder> with openssl (the check adds <folder>/ca.pem
// to the simulator as a trusted root), then serves, on 127.0.0.1 and ::1, at the ports after the Engine's (QC_PORT,
// 7860 when that is not set):
//   7861  http   a site that stands in for an Engine; as localhost it is the other origin of the site's frames
//   7862  http   a stand-in for an Engine whose proxy wants a sign-in on another site (sign-in-sites.mjs)
//   7863  http   an address that redirects to no web page
//   7864  https  the stand-in, with a certificate nobody trusts
//   7865  https  the stand-in, with a certificate from <folder>/ca.pem
//   7866  http   another service on the same host, which asks for a login (HTTP Basic) on every address
//   7867  http   the login page of 7862, which goes by the name localhost
//   7868  http   the identity provider that this page can send on to, which goes by [::1]
// The stand-in has buttons that save files the ways the Engine's client does, one whose file redirects to another
// origin, a button that shares an image, a frame on its origin and one on another origin. Each frame reports to the
// page what it found (window.qcFrames): whether it has Capacitor, any script message handler or the page's way to the
// app's notifications, and what came of its microphone request. Its buttons offer a download, load a file of the page's
// origin into the page (target=_top) and open it in a new window, which the app must all refuse. The frames report their
// clicks to the page (window.qcClicks).
// GET /qc/insecure redirects to the login page. GET /qc/basic asks for a login (HTTP Basic), and GET /qc/state says how often /api/once was requested.
// GET /qc/app says whether the core on this phone has made its folder in the app's data on the iPhone simulator (IPHONE,
// or else the one that runs) ({"engineFolder": true}), which it does when it starts. GET /qc/provider names the port of a
// stand-in provider for the core on that phone (interface-cases.mjs), and how many calls it has had. GET /qc/machine
// says for how long this machine's processors have had nothing to do ("idle"), of all their time ("all"), in ms.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createServer as createSecureServer } from "node:https";
import { cpus } from "node:os";
import { join } from "node:path";
import { startProvider } from "./interface-cases.mjs";
import { sh } from "./ios-core-app.mjs";
import { signInSites } from "./sign-in-sites.mjs";

const folder = process.argv[2];
if (!folder) throw new Error("Usage: ios-sites.mjs <folder for the certificates>");
mkdirSync(folder, { recursive: true });
const enginePort = Number(process.env.QC_PORT || 7860);
const sitePort = enginePort + 1;

/** @param {string[]} args */
const openssl = (...args) => execFileSync("openssl", args, { cwd: folder, stdio: "pipe" });
writeFileSync(
  join(folder, "ca.ext"),
  "basicConstraints=critical,CA:TRUE\nkeyUsage=critical,keyCertSign,cRLSign\nsubjectKeyIdentifier=hash\n",
);
writeFileSync(
  join(folder, "server.ext"),
  "subjectAltName=IP:127.0.0.1,IP:::1,DNS:localhost\nextendedKeyUsage=serverAuth\nbasicConstraints=CA:FALSE\n" +
    "keyUsage=critical,digitalSignature,keyEncipherment\n",
);
/** @param {string} name @param {string} subject */
const request = (name, subject) =>
  openssl(
    "req",
    "-new",
    "-newkey",
    "rsa:2048",
    "-nodes",
    "-keyout",
    `${name}.key`,
    "-subj",
    subject,
    "-out",
    `${name}.csr`,
  );
request("ca", "/CN=Marinara Engine mobile check root");
openssl(
  "x509",
  "-req",
  "-in",
  "ca.csr",
  "-signkey",
  "ca.key",
  "-days",
  "30",
  "-sha256",
  "-extfile",
  "ca.ext",
  "-out",
  "ca.pem",
);
request("trusted", "/CN=127.0.0.1");
openssl(
  "x509",
  "-req",
  "-in",
  "trusted.csr",
  "-CA",
  "ca.pem",
  "-CAkey",
  "ca.key",
  "-CAcreateserial",
  "-days",
  "30",
  "-sha256",
  "-extfile",
  "server.ext",
  "-out",
  "trusted.pem",
);
request("untrusted", "/CN=127.0.0.1");
openssl(
  "x509",
  "-req",
  "-in",
  "untrusted.csr",
  "-signkey",
  "untrusted.key",
  "-days",
  "30",
  "-sha256",
  "-extfile",
  "server.ext",
  "-out",
  "untrusted.pem",
);
/** @param {string} name */
const tls = (name) => ({
  key: readFileSync(join(folder, `${name}.key`)),
  cert: readFileSync(join(folder, `${name}.pem`)),
});

const linkBytes = Buffer.from(Array.from({ length: 300_000 }, (_, index) => (index * 13 + 5) % 256));
let onceRequests = 0;
const provider = await startProvider();

// The page saves files the way the Engine's client does (lib/file-download.ts): a link with a download name that opens
// a new tab, a page load under /api/ (the backup link) and navigator.share for an image.
const page = `<!doctype html>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#121114">
<title>Stand-in Engine</title>
<style>
  body { background: #121114; color: #eee; font: 16px system-ui; margin: 0;
    padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left); }
  button { display: block; margin: 8px 16px; padding: 10px 16px; font-size: 17px; }
  iframe { width: 220px; height: 100px; border: 1px solid #555; margin: 4px 16px; }
</style>
<p style="margin: 8px 16px">A site that stands in for an Engine.</p>
<button id="blob">Save blob</button>
<button id="link">Save link</button>
<button id="backup">Save backup</button>
<button id="path">Save path</button>
<button id="elsewhere">Save redirect</button>
<button id="data">Save data</button>
<button id="share">Share image</button>
<p id="shared" style="margin: 8px 16px"></p>
<script>
  window.qcFrames = [];
  addEventListener("message", (event) => {
    if (event.data && event.data.qcFrame) window.qcFrames.push(Object.assign({ from: event.origin }, event.data.qcFrame));
    if (event.data && event.data.qcFrameClick) window.qcClicks = (window.qcClicks || 0) + 1;
  });
  const other = location.protocol + "//" + (location.hostname === "localhost" ? "127.0.0.1" : "localhost") + ":" + location.port;
  for (const source of ["/frame", other + "/frame"]) {
    const frame = document.createElement("iframe");
    frame.src = source + "?top=" + encodeURIComponent(location.origin);
    frame.allow = "microphone; camera";
    document.body.append(frame);
  }
  const save = (href, name) => {
    const link = document.createElement("a");
    link.href = href;
    link.download = name;
    link.target = "_blank";
    link.rel = "noopener";
    document.body.append(link);
    link.click();
    link.remove();
  };
  const blob = (contents) => URL.createObjectURL(new Blob([contents]));
  document.getElementById("blob").onclick = () =>
    save(blob(Uint8Array.from({ length: 2.5 * 2 ** 20 }, (_, index) => (index * 7 + 3) % 256)), "mobile-qc-blob.bin");
  document.getElementById("link").onclick = () => save("/files/link.bin", "mobile-qc-link.bin");
  document.getElementById("backup").onclick = () => location.assign("/api/once");
  document.getElementById("path").onclick = () => save(blob("path"), "../mobile-qc-path.txt");
  document.getElementById("elsewhere").onclick = () => save("/files/elsewhere.bin", "mobile-qc-elsewhere.bin");
  document.getElementById("data").onclick = () => save("data:text/plain;base64,ZGF0YQ==", "mobile-qc-data.txt");
  // navigator.share needs the tap's activation, so the image is ready before the tap.
  let image;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  canvas.getContext("2d").fillStyle = "#e07040";
  canvas.getContext("2d").fillRect(0, 0, 64, 64);
  canvas.toBlob((png) => (image = new File([png], "mobile-qc.png", { type: "image/png" })), "image/png");
  document.getElementById("share").onclick = () =>
    navigator.share({ files: [image] }).then(
      () => (document.getElementById("shared").textContent = "shared"),
      (error) => (document.getElementById("shared").textContent = error.name),
    );
</script>`;

// A frame tries the bridge and asks for the microphone, then tells the page what happened. Its buttons save a file
// the way the page's own buttons do, load a file of the page's origin into the page, and open it in a new window.
const frame = `<!doctype html>
<style>button { display: block; font-size: 13px; margin: 2px 0 }</style>
<button id="save">Save from frame</button>
<button id="top">Open file from frame</button>
<button id="window">New window from frame</button>
<script>
  const file = new URLSearchParams(location.search).get("top") + "/api/frame-file";
  document.addEventListener("click", () => parent.postMessage({ qcFrameClick: true }, "*"), true);
  const click = (href, target, name) => {
    const link = document.createElement("a");
    link.href = href;
    link.target = target;
    if (name) link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
  };
  document.getElementById("save").onclick = () =>
    click(URL.createObjectURL(new Blob(["frame"])), "_blank", "mobile-qc-frame.txt");
  document.getElementById("top").onclick = () => click(file, "_top");
  document.getElementById("window").onclick = () => window.open(file);
  (async () => {
    const report = {
      origin: location.origin,
      capacitor: typeof window.Capacitor,
      webkit: typeof window.webkit,
      notifications: typeof window.MarinaraAndroid,
    };
    try {
      window.webkit.messageHandlers.bridge.postMessage({ type: "message" });
      report.bridge = "sent";
    } catch (error) {
      report.bridge = error.name;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      report.microphone = "granted";
    } catch (error) {
      report.microphone = error.name;
    }
    parent.postMessage({ qcFrame: report }, "*");
  })();
</script>`;

/**
 * Answers with a whole body and its length. Node sends a body of unknown length in chunks, which the UI test's own
 * HTTP reader does not decode.
 * @param {import("node:http").ServerResponse} response
 * @param {number} status
 * @param {Record<string, string>} headers
 * @param {string | Buffer} body
 */
function send(response, status, headers, body = "") {
  const bytes = typeof body === "string" ? Buffer.from(body) : body;
  response.writeHead(status, { ...headers, "Content-Length": String(bytes.length) }).end(bytes);
}

/** @param {import("node:http").IncomingMessage} request @param {import("node:http").ServerResponse} response */
async function standIn(request, response) {
  const path = new URL(request.url ?? "/", "http://site").pathname;
  if (path === "/") return send(response, 200, { "Content-Type": "text/html" }, page);
  if (path === "/frame") return send(response, 200, { "Content-Type": "text/html" }, frame);
  if (path === "/api/health") return send(response, 200, { "Content-Type": "application/json" }, "{}");
  if (path === "/files/link.bin") return send(response, 200, { "Content-Type": "application/octet-stream" }, linkBytes);
  if (path === "/files/elsewhere.bin") {
    const other = request.headers.host?.startsWith("localhost") ? "127.0.0.1" : "localhost";
    return send(response, 302, { Location: `http://${other}:${sitePort}/files/link.bin` });
  }
  if (path === "/qc/basic") return askForLogin(response, "Stand-in");
  if (path === "/qc/insecure") return send(response, 302, { Location: `${signIn.signIn}/login` });
  if (path === "/api/frame-file") {
    const headers = {
      "Content-Type": "text/plain",
      "Content-Disposition": 'attachment; filename="mobile-qc-frame-file.txt"',
    };
    return send(response, 200, headers, "a file a frame loads into the page");
  }
  if (path === "/api/once") {
    onceRequests++;
    if (onceRequests > 1) return send(response, 404, {}, "used up");
    const headers = {
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="mobile-qc-once.zip"',
    };
    return send(response, 200, headers, "mobile-qc: a file this address gives once");
  }
  /** @param {object} value */
  const json = (value) => send(response, 200, { "Content-Type": "application/json" }, JSON.stringify(value));
  if (path === "/qc/state") return json({ onceRequests });
  if (path === "/qc/provider") return json({ port: provider.port, calls: provider.calls.length });
  if (path === "/qc/machine") {
    const each = cpus().map(({ times: { idle, user, nice, sys, irq } }) => ({
      idle,
      all: idle + user + nice + sys + irq,
    }));
    const sum = (/** @type {"idle" | "all"} */ what) => each.reduce((total, one) => total + one[what], 0);
    return json({ idle: sum("idle"), all: sum("all") });
  }
  if (path === "/qc/app") {
    const device = process.env.IPHONE || "booted";
    const data = await sh("xcrun", ["simctl", "get_app_container", device, "net.marinaraengine.app", "data"]).catch(
      () => "",
    );
    if (!data) return send(response, 500, {});
    return json({ engineFolder: existsSync(join(data, "Library/Application Support/engine")) });
  }
  send(response, 404, {});
}

/** @param {import("node:http").ServerResponse} response @param {string} realm */
function askForLogin(response, realm) {
  send(response, 401, { "Content-Type": "text/plain", "WWW-Authenticate": `Basic realm="${realm}"` }, "Log in first.");
}

/** @param {import("node:http").IncomingMessage} _request @param {import("node:http").ServerResponse} response */
const redirect = (_request, response) => send(response, 302, { Location: "mailto:mobile-qc@example.com" });

const signIn = {
  engine: `http://127.0.0.1:${enginePort + 2}`,
  signIn: `http://localhost:${enginePort + 7}`,
  provider: `http://[::1]:${enginePort + 8}`,
};
const signInListeners = signInSites(signIn, "mobile-qc");
// XCTest can take longer than the default idle timeout to tap Log in on a busy simulator.
const signInOptions = { keepAliveTimeout: 60_000 };

for (const host of ["127.0.0.1", "::1"]) {
  createServer(standIn).listen(sitePort, host);
  createServer(signInOptions, signInListeners.engine).listen(enginePort + 2, host);
  createServer(signInOptions, signInListeners.signIn).listen(enginePort + 7, host);
  createServer(signInOptions, signInListeners.provider).listen(enginePort + 8, host);
  createServer(redirect).listen(enginePort + 3, host);
  createSecureServer(tls("untrusted"), standIn).listen(enginePort + 4, host);
  createSecureServer(tls("trusted"), standIn).listen(enginePort + 5, host);
  createServer((_request, response) => askForLogin(response, "Another service")).listen(enginePort + 6, host);
}
console.log(`[ios-sites] serving on ${sitePort} to ${enginePort + 8}; the root to trust is ${join(folder, "ca.pem")}`);
