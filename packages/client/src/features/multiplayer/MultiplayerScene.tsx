import { type ReactNode, useEffect, useRef, useState } from "react";
import { Images, X } from "lucide-react";
import type { MultiplayerAction, MultiplayerScene, MultiplayerSnapshot } from "@marinara-engine/shared";
import { generateClientId } from "../../lib/utils";
import type { MultiplayerGuestLabels } from "./multiplayer-guest-labels";

const button =
  "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] px-3 text-xs hover:bg-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:opacity-50";
const base64 = (bytes: Uint8Array) => {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
};

// Only decode a file explicitly selected on this device. The receiver draws bounded samples,
// never interpreting the other player's file, URL, metadata or decoder instructions.
async function prepareScene(file: File, host: boolean): Promise<MultiplayerScene> {
  if (file.size > 24 * 1024 * 1024) throw new Error();
  if (/^audio\/(mpeg|mp4|ogg|wav|x-wav|webm)$/u.test(file.type)) {
    const context = new OfflineAudioContext(1, 80000, 16000);
    const audio = await context.decodeAudioData(await file.arrayBuffer());
    const source = context.createBufferSource();
    source.buffer = audio;
    source.connect(context.destination);
    source.start();
    const samples = (await context.startRendering()).getChannelData(0);
    return {
      kind: "sound",
      data: base64(Uint8Array.from(samples, (n) => Math.min(255, Math.max(0, Math.round(128 + 127 * n))))),
    };
  }
  const clip = host && /^video\/(mp4|webm|quicktime)$/u.test(file.type);
  const canvas = document.createElement("canvas");
  const w = (canvas.width = clip ? 72 : 224);
  const h = (canvas.height = clip ? 40 : 126);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error();
  const bytes = new Uint8Array(w * h * 3 * (clip ? 9 : 1));
  function capture(source: CanvasImageSource, width: number, height: number, index: number) {
    const scale = Math.min(w / width, h / height);
    ctx!.clearRect(0, 0, w, h);
    ctx!.drawImage(source, (w - width * scale) / 2, (h - height * scale) / 2, width * scale, height * scale);
    const data = ctx!.getImageData(0, 0, w, h).data;
    let offset = index * w * h * 3;
    for (let i = 0; i < data.length; i += 4) {
      bytes[offset++] = data[i]!;
      bytes[offset++] = data[i + 1]!;
      bytes[offset++] = data[i + 2]!;
    }
  }
  if (clip) {
    // Only the local host page plays a source video. The sandbox has media-src 'none'.
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    const url = URL.createObjectURL(file);
    const wait = (event: "loadeddata" | "seeked", start: () => void) =>
      new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(() => finish(false), 5000);
        const finish = (ok: boolean) => {
          clearTimeout(timer);
          video.onloadeddata = video.onseeked = video.onerror = null;
          if (ok) resolve();
          else reject(new Error());
        };
        if (event === "loadeddata") video.onloadeddata = () => finish(true);
        else video.onseeked = () => finish(true);
        video.onerror = () => finish(false);
        start();
      });
    try {
      const source = new URL(url);
      if (source.protocol !== "blob:" || source.origin === "null" || source.origin !== location.origin)
        throw new Error();
      await wait("loadeddata", () => {
        video.src = source.href;
      });
      for (let i = 0; i < 9; i++) {
        if (i)
          await wait("seeked", () => {
            video.currentTime = (i * Math.min(3, video.duration)) / 9;
          });
        capture(video, video.videoWidth, video.videoHeight, i);
      }
    } finally {
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
    }
    return { kind: "clip", data: base64(bytes) };
  }
  if (!/^image\/(jpeg|png|webp|gif)$/u.test(file.type)) throw new Error();
  const image = await createImageBitmap(file);
  try {
    capture(image, image.width, image.height, 0);
  } finally {
    image.close();
  }
  return { kind: "image", data: base64(bytes) };
}

function drawFrame(ctx: CanvasRenderingContext2D, raw: string, w: number, h: number, frame: number) {
  const pixels = ctx.createImageData(w, h);
  let offset = frame * w * h * 3;
  for (let i = 0; i < pixels.data.length; i += 4) {
    pixels.data[i] = raw.charCodeAt(offset++);
    pixels.data[i + 1] = raw.charCodeAt(offset++);
    pixels.data[i + 2] = raw.charCodeAt(offset++);
    pixels.data[i + 3] = 255;
  }
  ctx.putImageData(pixels, 0, 0);
}

// This choice stays on this device for one picture. A peer can reuse an id, so compare the
// validated pixels too. A refresh of the same snapshot shouldn't hide an accepted picture.
export function useRoomBackground(snapshot: MultiplayerSnapshot | null, connected: boolean) {
  const [chosen, setChosen] = useState<{ room: string; self: string; sender: string; id: string; data: string } | null>(
    null,
  );
  const scene = snapshot?.scene?.current;
  const image =
    connected && snapshot && scene?.media.kind === "image"
      ? { room: snapshot.roomId, self: snapshot.selfId, sender: scene.sender, id: scene.id, data: scene.media.data }
      : null;
  const enabled = !!(
    chosen &&
    image &&
    chosen.room === image.room &&
    chosen.self === image.self &&
    chosen.id === image.id &&
    chosen.sender === image.sender &&
    chosen.data === image.data
  );
  if (chosen && !enabled) setChosen(null);
  return {
    data: enabled ? chosen.data : null,
    available: !!image,
    select: (checked: boolean) => setChosen(checked ? image : null),
  };
}

export function MultiplayerRoomSurface({
  mode,
  background,
  children,
}: {
  mode: MultiplayerSnapshot["mode"] | undefined;
  background: string | null;
  children: ReactNode;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (ctx && background) drawFrame(ctx, atob(background), 224, 126, 0);
  }, [background]);

  return (
    <main
      data-multiplayer-guest
      data-chat-mode={mode}
      className="relative isolate h-full min-h-0 overflow-hidden bg-[var(--marinara-editor-bg)] text-[var(--foreground)]"
    >
      {background && (
        <canvas
          data-multiplayer-backdrop
          aria-hidden="true"
          ref={canvas}
          width={224}
          height={126}
          className="pointer-events-none absolute inset-0 -z-10 h-full w-full object-cover opacity-25 blur-[2px] forced-colors:hidden"
        />
      )}
      <div
        className={`flex h-full min-h-0 flex-col overflow-y-auto ${background ? "[--muted-foreground:color-mix(in_srgb,var(--foreground)_88%,var(--marinara-editor-bg))]" : ""}`}
      >
        {children}
      </div>
    </main>
  );
}

function Player({ media, labels }: { media: MultiplayerScene; labels: MultiplayerGuestLabels }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const { kind, data } = media;
  const w = kind === "clip" ? 72 : 224;
  const h = kind === "clip" ? 40 : 126;
  useEffect(() => {
    if (kind === "sound") {
      // Only a playing render owns the context. Cleaning up an idle render would
      // close the context the click handler just opened.
      if (!playing) return;
      const active = audio.current;
      return () => {
        if (audio.current === active) audio.current = null;
        void active?.close();
      };
    }
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    const raw = atob(data);
    let frame = 0;
    const draw = () => {
      drawFrame(ctx, raw, w, h, frame);
      frame = (frame + 1) % 9;
    };
    draw();
    if (kind === "clip" && playing) {
      const timer = setInterval(draw, 333);
      return () => clearInterval(timer);
    }
  }, [kind, data, w, h, playing]);
  const toggle = async () => {
    if (kind !== "sound" || playing) {
      setPlaying(!playing);
      return;
    }
    setFailed(false);
    let ctx: AudioContext | undefined;
    try {
      ctx = new AudioContext();
      audio.current = ctx;
      setPlaying(true);
      await ctx.resume();
      if (audio.current !== ctx) return;
      const buffer = ctx.createBuffer(1, 80000, 16000);
      buffer.copyToChannel(
        Float32Array.from(atob(data), (c) => (c.charCodeAt(0) - 128) / 512),
        0,
      );
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.onended = () => {
        if (audio.current === ctx) setPlaying(false);
      };
      source.start();
    } catch {
      if (ctx && audio.current !== ctx) return;
      setFailed(true);
      setPlaying(false);
    }
  };
  return (
    <div className="space-y-2">
      {kind !== "sound" && (
        <canvas
          role="img"
          aria-label={labels.scene}
          ref={ref}
          width={w}
          height={h}
          className="mx-auto max-h-36 max-w-full rounded-lg"
        />
      )}
      {kind !== "image" && (
        <button type="button" className={button} onClick={() => void toggle()}>
          {playing ? labels.sceneStop : labels.scenePlay}
        </button>
      )}
      {failed && <p role="alert">{labels.sceneFailed}</p>}
    </div>
  );
}

export function MultiplayerScenePanel({
  background,
  hidden,
  snapshot,
  labels,
  disabled,
  dispatch,
}: {
  background: ReturnType<typeof useRoomBackground>;
  hidden?: boolean;
  snapshot: MultiplayerSnapshot;
  labels: MultiplayerGuestLabels;
  disabled: boolean;
  dispatch: (action: MultiplayerAction) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [failed, setFailed] = useState(false);
  const [draft, setDraft] = useState<{ media: MultiplayerScene; replaces: string | null } | null>(null);
  const scene = snapshot.scene;
  // Stop playback when another panel opens, but keep the unsent draft in this room.
  if (hidden || !scene) return null;
  const { current, guests } = scene;
  const host = snapshot.players.some((p) => p.id === snapshot.selfId && p.isHost);
  const sender = snapshot.players.find((p) => p.id === current?.sender);
  const operation = () => ({ operationId: generateClientId(), sequence: snapshot.nextSequence });
  const select = async (file: File) => {
    setPreparing(true);
    setFailed(false);
    setDraft(null);
    try {
      setDraft({ media: await prepareScene(file, host), replaces: current?.id ?? null });
    } catch {
      setFailed(true);
    } finally {
      setPreparing(false);
    }
  };
  if (!host && !current && !guests) return null;
  return (
    <section className="shrink-0 border-b border-[var(--border)] px-3 text-xs">
      <button
        type="button"
        className="flex min-h-10 w-full items-center gap-2 text-left font-medium focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Images size={15} />
        {labels.scene}
        {current && (
          <span className="min-w-0 flex-1 truncate text-[var(--muted-foreground)]">
            {sender?.personaName ?? sender?.displayName ?? labels.offline}
          </span>
        )}
        {open && <X className="ml-auto" size={14} />}
      </button>
      {open && (
        <div className="mx-auto max-h-[38dvh] max-w-prose space-y-3 overflow-y-auto overscroll-contain pb-3">
          {host && (
            <label className="flex min-h-9 items-center gap-2">
              <input
                type="checkbox"
                checked={guests}
                disabled={disabled}
                onChange={(e) => void dispatch({ ...operation(), type: "scene-access", guests: e.target.checked })}
              />
              {labels.sceneAllow}
            </label>
          )}
          {current && !draft && <Player key={current.id} media={current.media} labels={labels} />}
          {background.available && !draft && (
            <label className="flex min-h-10 items-center gap-2">
              <input
                type="checkbox"
                checked={!!background.data}
                onChange={(e) => background.select(e.target.checked)}
              />
              {labels.sceneBackground}
            </label>
          )}
          {current && !draft && (host || snapshot.selfId === current.sender) && (
            <button
              type="button"
              className={button}
              disabled={disabled}
              onClick={() => void dispatch({ ...operation(), type: "share-scene", replaces: current.id, media: null })}
            >
              {labels.sceneRemove}
            </button>
          )}
          {(host || guests) && (
            <>
              <p className="leading-relaxed text-[var(--muted-foreground)]">
                {labels.sceneHelp} {host && labels.sceneVideo}
              </p>
              <input
                type="file"
                aria-label={labels.sceneChoose}
                disabled={disabled || preparing}
                className="block min-h-10 w-full file:mr-2 file:rounded-md file:border file:border-[var(--border)] file:px-3 file:py-2"
                accept={
                  "image/png,image/jpeg,image/gif,image/webp,audio/mpeg,audio/ogg,audio/wav,audio/mp4,audio/webm" +
                  (host ? ",video/mp4,video/webm,video/quicktime" : "")
                }
                onChange={(event) => {
                  const file = event.currentTarget.files?.item(0);
                  event.currentTarget.value = "";
                  if (file) void select(file);
                }}
              />
              {failed && <p role="alert">{labels.sceneFailed}</p>}
              {draft && (
                <>
                  <Player media={draft.media} labels={labels} />
                  <div className="flex flex-wrap gap-2">
                    {draft.replaces !== (current?.id ?? null) ? (
                      <p role="alert">{labels.sceneChanged}</p>
                    ) : (
                      <button
                        className={button}
                        type="button"
                        disabled={disabled || snapshot.status !== "active"}
                        onClick={async () => {
                          if (await dispatch({ ...operation(), type: "share-scene", ...draft })) setDraft(null);
                        }}
                      >
                        {labels.sceneShare}
                      </button>
                    )}
                    <button type="button" className={button} onClick={() => setDraft(null)}>
                      {labels.sceneDiscard}
                    </button>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
