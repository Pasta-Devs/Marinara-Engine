// @ts-check
// The connect box's scanner: reads the QR code in which an Engine shows its address (Settings > Advanced > Access,
// PhoneAddress.tsx in packages/client) from the phone's camera. The app gives the camera to this page alone
// (HostPlugin.java, and EngineViewController.swift on iOS) and asks the person for it here, after the tap. The camera
// stops with the scanner, whatever closes that. The picture stays in this page.
//
// The decoder is qr-decoder.js, which the app's build puts beside this file (scripts/build-qr-decoder.mjs). It loads with
// the first scan, as a plain script: the oldest web views this page has to run in know no import().
import { scannedAddress } from "./address.mjs";
import { strings } from "./strings.mjs";

/**
 * How a scan ended: with an address, with the reason there was no picture (one of strings.scan.errors), or with neither
 * when the person left it.
 * @typedef {{ address?: string, error?: "refused" | "missing" | "failed" }} ScanResult
 */
/** @typedef {(picture: ImageData) => string} Decode throws when the picture holds no code */

const READ_EVERY_MS = 100;
/** The longer side of the picture that is read, in pixels. Enough for the Engine's code across a desk. */
const READ_SIZE = 1280;
/** A camera that another app holds may start without ever giving a picture. */
const FIRST_PICTURE_MS = 10000;

/** @template {HTMLElement} [T=HTMLElement] @param {string} selector */
const find = (selector) => /** @type {T} */ (document.querySelector(selector));
const screen = find("main");
const scanner = find("#scanner");
/** @type {HTMLVideoElement} */
const video = find("#scanner video");
const hint = find("#scan-hint");
const message = find("#scan-error");
const cancel = find("#scan-cancel");
hint.textContent = strings.scan.hint;
cancel.textContent = strings.scan.cancel;

/** Closes the scanner that is open. @type {((result: ScanResult) => void) | undefined} */
let close;

/** @type {Promise<Decode> | undefined} */
let decoder;
function loadDecoder() {
  if (!decoder) {
    decoder = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "qr-decoder.js";
      script.onload = () => resolve(/** @type {any} */ (window).decodeQR);
      script.onerror = () => {
        // The next scan loads it anew.
        decoder = undefined;
        reject(new Error("The decoder did not load"));
      };
      document.head.appendChild(script);
    });
  }
  return decoder;
}

/** Asks for the camera on the phone's back, or whichever there is. The phone's question comes with the first call. */
async function openCamera() {
  if (!navigator.mediaDevices) throw new DOMException("No camera for this page", "NotFoundError");
  const size = { width: { ideal: 1280 }, height: { ideal: 720 } };
  return navigator.mediaDevices.getUserMedia({ video: Object.assign({ facingMode: "environment" }, size) });
}

const stop = (/** @type {MediaStream} */ stream) => stream.getTracks().forEach((track) => track.stop());

/** @param {any} error what getUserMedia() was refused with @returns {ScanResult} */
function reason({ name }) {
  if (name === "NotAllowedError" || name === "SecurityError") return { error: "refused" };
  return { error: name === "NotFoundError" || name === "OverconstrainedError" ? "missing" : "failed" };
}

/**
 * Shows the camera's picture in the screen's place until it holds a code with an address, or the person leaves.
 * @returns {Promise<ScanResult>}
 */
export function scan() {
  return new Promise((resolve) => {
    /** @type {MediaStream | undefined} */
    let stream;
    const end = (/** @type {ScanResult} */ result) => {
      if (close !== end) return;
      close = undefined;
      if (stream) stop(stream);
      video.srcObject = null;
      scanner.hidden = true;
      screen.hidden = false;
      if (history.state === "scan") history.back();
      resolve(result);
    };
    close = end;
    message.textContent = "";
    screen.hidden = true;
    scanner.hidden = false;
    // The keyboard goes, and a screen reader says where to find the code.
    hint.focus();
    // An entry of its own in the page's history, for Android's Back.
    history.pushState("scan", "");

    const camera = openCamera().then((opened) => {
      // The person may have left while the phone asked.
      if (close !== end) {
        stop(opened);
      } else {
        stream = opened;
        video.srcObject = opened;
        video.play().catch(() => {});
      }
      return opened;
    });
    Promise.all([camera, loadDecoder()]).then(
      ([opened, decode]) => {
        if (close !== end) return;
        watch(opened.getVideoTracks()[0], decode, () => close === end, end);
      },
      (error) => end(reason(error)),
    );
  });
}

/**
 * Reads the picture again and again while `open()` says that the scanner is open.
 * @param {MediaStreamTrack} track @param {Decode} decode @param {() => boolean} open
 * @param {(result: ScanResult) => void} end
 */
function watch(track, decode, open, end) {
  const canvas = document.createElement("canvas");
  const context = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
  const started = Date.now();
  const look = () => {
    if (!open()) return;
    // The phone took the camera away.
    if (track.readyState === "ended") return end({ error: "failed" });
    if (video.videoWidth && video.readyState >= video.HAVE_CURRENT_DATA) {
      const scale = Math.min(1, READ_SIZE / Math.max(video.videoWidth, video.videoHeight));
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      let text = "";
      try {
        text = decode(context.getImageData(0, 0, canvas.width, canvas.height));
      } catch (_error) {
        // No code in this picture.
      }
      const address = scannedAddress(text);
      if (address) return end({ address });
      // Once, or a screen reader would say it with every picture.
      if (text && !message.textContent) message.textContent = strings.scan.other;
    } else if (Date.now() - started > FIRST_PICTURE_MS) {
      return end({ error: "failed" });
    }
    setTimeout(look, READ_EVERY_MS);
  };
  look();
}

cancel.addEventListener("click", () => close && close({}));
// Android's Back.
addEventListener("popstate", () => close && history.state !== "scan" && close({}));
// The app has left the foreground. Android's app says so sooner than the page is hidden (HostPlugin.java), and also when
// the system's question for the camera comes up: the scanner stays under that, with no picture yet.
document.addEventListener("visibilitychange", () => close && document.hidden && close({}));
document.addEventListener("pause", () => close && video.srcObject && close({}));
