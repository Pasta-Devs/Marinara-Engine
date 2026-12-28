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

/**
 * What the app says of the player with that `id`, one at a time: YouTube's own numbers, but for the error 0, after which
 * there is no player.
 */
type Said = { id: number; ready?: number; state?: number; error?: number; covered?: number };
type AppYouTube = { ask: (asked: object) => Promise<{ ok: boolean }>; heard: ((said: Said) => void) | null };

/** The app's half (mobile/core/ios-interface.js). It is there in the iPhone app alone, with the Engine on this phone. */
const app: AppYouTube | undefined =
  typeof window === "undefined" ? undefined : (window as { marinaraYouTube?: AppYouTube }).marinaraYouTube;
export const APP_SHOWS_YOUTUBE = !!app;

let last: Promise<unknown> = Promise.resolve();
/** One after another, so that the app hears them in their order. `refused` runs when the app does not do it. */
function ask(asked: object, refused?: () => void): void {
  last = last
    .then(() => app?.ask(asked))
    .then((answer) => {
      if (answer?.ok === false) refused?.();
    })
    .catch(() => {});
}

let players = 0;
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
        /** The app keeps the player from sight, or no longer does: under a file picker, or right after a turn. */
        onCovered: (covered: boolean) => void;
        /** The app has no player: YouTube's script did not load, say. YouTube's other errors show in the player. */
        onGone: () => void;
      };
    },
  ) {
    app!.heard = ({ id, ready, state, error, covered }) => {
      // The player before this one can still have had something to say.
      if (id !== this.id || this.over) return;
      if (ready !== undefined) events.onReady();
      if (state !== undefined) events.onStateChange({ data: state });
      if (covered !== undefined) events.onCovered(covered === 1);
      if (error === 0) events.onGone();
    };
    this.ask("open");
  }
  private readonly id = ++players;
  private over = false;
  private ask(what: string, more?: object) {
    ask({ what, id: this.id, ...more }, () => {
      if (what === "open" || what === "load") app!.heard?.({ id: this.id, error: 0 });
    });
  }
  loadVideoById = (video: string) => this.ask("load", { video });
  playVideo = () => this.ask("play");
  pauseVideo = () => this.ask("pause");
  stopVideo = () => this.ask("close");
  // iOS lets no page set the volume.
  setVolume = () => {};
  seekTo = (to: number) => this.ask("seek", { to });
  /** At once, ready or not. */
  destroy = () => {
    if (!this.over) this.ask("close");
    this.over = true;
  };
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
      ask({ what: "place", place });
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
      ask({ what: "place" });
    };
  }, [ref, shown]);
}
