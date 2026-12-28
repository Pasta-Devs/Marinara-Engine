// YouTube's player in the iPhone app, with the Engine on the phone itself (#11270). YouTube plays only for a page that
// says where it is, and WebKit tells no other site the address the app gives this page. So the app shows YouTube's player
// itself, over the place the page keeps free for it (mobile/ios/App/EngineCore/Sources/EngineCore/YouTubePlayer.swift).
// This gives the music player the functions of YouTube's own player object for that one.
import { useEffect, type RefObject } from "react";

/** What the music player calls on YouTube's player object, which has no bundled types. */
export type YTPlayer = {
  loadVideoById: (id: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  setVolume: (v: number) => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  destroy: () => void;
};

/** What the app says, one at a time: YouTube's own numbers, but for the error 0, after which there is no player. */
type Said = { ready?: number; state?: number; error?: number; covered?: number };
type AppYouTube = { ask: (asked: object) => Promise<{ ok: boolean }>; heard: ((said: Said) => void) | null };

/** The app's half (mobile/core/ios-interface.js). It is there in the iPhone app alone, with the Engine on this phone. */
const app: AppYouTube | undefined =
  typeof window === "undefined" ? undefined : (window as { marinaraYouTube?: AppYouTube }).marinaraYouTube;
export const APP_SHOWS_YOUTUBE = !!app;

let last: Promise<unknown> = Promise.resolve();
/**
 * One after another, so that the app hears them in their order. A player or a video that it refuses, as with a place from
 * before a turn, counts as no player: Play asks again.
 */
function ask(what: string, more?: object): void {
  last = last
    .then(() => app?.ask({ what, ...more }))
    .then((answer) => {
      if (answer?.ok === false && (what === "open" || what === "load")) app?.heard?.({ error: 0 });
    })
    .catch(() => {});
}

/** Made as YouTube's own player is, with its events and two of the app's. */
export class AppYouTubePlayer implements YTPlayer {
  constructor(
    _frame: null,
    {
      events,
    }: {
      events: {
        onReady: () => void;
        onStateChange: (event: { data: number }) => void;
        /** Something of the app's lies over the player, or no longer does: a file picker, a save dialog. */
        onCovered: (covered: boolean) => void;
        /** YouTube's script did not load, or iOS ended the player. YouTube's other errors show in the player. */
        onGone: () => void;
      };
    },
  ) {
    app!.heard = ({ ready, state, error, covered }) => {
      if (ready !== undefined) events.onReady();
      if (state !== undefined) events.onStateChange({ data: state });
      if (covered !== undefined) events.onCovered(covered === 1);
      if (error === 0) events.onGone();
    };
    ask("open");
  }
  loadVideoById = (video: string) => ask("load", { video });
  playVideo = () => ask("play");
  pauseVideo = () => ask("pause");
  stopVideo = () => ask("close");
  // iOS lets no page set the volume.
  setVolume = () => {};
  seekTo = (to: number) => ask("seek", { to });
  destroy = () => ask("close");
}

/** Tells the app where the player belongs while `shown`, in points of the page's web view. Without a place it is gone. */
export function useAppYouTubePlace(ref: RefObject<Element | null>, shown: boolean): void {
  useEffect(() => {
    const element = ref.current;
    const viewport = window.visualViewport;
    if (!APP_SHOWS_YOUTUBE || !shown || !element || !viewport) return;
    let told = "";
    const tell = () => {
      const { left, top, width, height } = element.getBoundingClientRect();
      const { scale } = viewport;
      const place = {
        left: (left - viewport.offsetLeft) * scale,
        top: (top - viewport.offsetTop) * scale,
        width: width * scale,
        height: height * scale,
        of: viewport.width * scale,
      };
      if (told === (told = JSON.stringify(place))) return;
      ask("place", { place });
    };
    tell();
    const sized = new ResizeObserver(tell);
    sized.observe(element);
    window.addEventListener("resize", tell);
    viewport.addEventListener("resize", tell);
    viewport.addEventListener("scroll", tell);
    // For what moves it and says nothing, as another height of the top bar.
    const timer = setInterval(tell, 500);
    return () => {
      sized.disconnect();
      window.removeEventListener("resize", tell);
      viewport.removeEventListener("resize", tell);
      viewport.removeEventListener("scroll", tell);
      clearInterval(timer);
      ask("place");
    };
  }, [ref, shown]);
}
