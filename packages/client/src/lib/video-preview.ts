import type { SyntheticEvent } from "react";
import { isIosWebKitBrowser } from "./generation-stream-policy";

/** Far enough into a video to load and go to its first frame. */
const FIRST_FRAME = "#t=0.001";
const FRAME_TIMEOUT_MS = 10_000;

/**
 * The props that give a video its address, for one that has no poster, so that a phone shows its first frame before it
 * is played. Android's web view draws a grey play button there until a start time makes it go to that frame. An iPhone
 * draws nothing, and one that went to a frame would fetch the whole video, so it gets the frame as a poster instead.
 * Every other browser gets the plain address. Going to a frame takes a poster away, so do not use this with one, nor
 * for a download, a copy or anything saved. `startSeconds` is where a trimmed clip starts.
 */
export function videoPreview(url: string | null | undefined, startSeconds = 0) {
  if (!url || url.includes("#")) return { src: url ?? undefined };
  const ios = isIosWebKitBrowser(navigator.userAgent, navigator.platform, navigator.maxTouchPoints);
  const androidWebView = /; wv\)/u.test(navigator.userAgent);
  if (!ios && !androidWebView) return { src: url };
  // An iPhone does not load a data: address with a start time, so go to the frame once the video is known.
  if (url.startsWith("data:")) return { src: url, onLoadedMetadata: goToStart };
  if (startSeconds > 0) return { src: `${url}#t=${startSeconds}` };
  // A blob: is already here, so an iPhone has nothing to fetch.
  if (androidWebView || url.startsWith("blob:")) return { src: url + FIRST_FRAME };
  return { src: url, onLoadStart: (event: SyntheticEvent<HTMLVideoElement>) => queuePoster(event.currentTarget, url) };
}

function goToStart(event: SyntheticEvent<HTMLVideoElement>) {
  event.currentTarget.currentTime = 0;
}

let lastPoster = Promise.resolve();

/** Once the video is on screen, and one at a time: each goes on downloading while it waits for its frame. */
function queuePoster(video: HTMLVideoElement, url: string) {
  video.removeAttribute("poster");
  if (video.autoplay) return;
  const observer = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    observer.disconnect();
    lastPoster = lastPoster.then(() => addPoster(video, url));
  });
  observer.observe(video);
}

async function addPoster(video: HTMLVideoElement, url: string) {
  const wanted = () => video.isConnected && video.getAttribute("src") === url;
  if (!wanted()) return;
  const source = document.createElement("video");
  source.muted = true;
  source.playsInline = true;
  source.preload = "metadata";
  // Off the page, WebKit takes half a second longer to have the frame, and downloads all the while.
  source.style.cssText = "position:fixed;width:1px;height:1px;opacity:0;pointer-events:none";
  document.body.append(source);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let poster = "";
  try {
    await new Promise<void>((done, fail) => {
      // Not loadeddata, which can come before there is a frame to draw.
      source.requestVideoFrameCallback(() => done());
      source.onerror = fail;
      timer = setTimeout(fail, FRAME_TIMEOUT_MS);
      source.src = url + FIRST_FRAME;
    });
    const canvas = document.createElement("canvas");
    canvas.width = source.videoWidth;
    canvas.height = source.videoHeight;
    canvas.getContext("2d")!.drawImage(source, 0, 0);
    poster = canvas.toDataURL("image/jpeg", 0.8);
  } catch {
    // It did not load, or the page may not read a frame from another origin.
  }
  clearTimeout(timer);
  // Stops the rest of the download.
  source.removeAttribute("src");
  source.load();
  source.remove();
  if (!wanted()) return;
  if (poster) video.poster = poster;
  // The video itself can still go to its first frame.
  else if (video.paused && video.currentTime === 0) video.src = url + FIRST_FRAME;
}
