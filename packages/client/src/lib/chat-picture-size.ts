import { parseMessageExtraRecord } from "./chat-message-extra";
import { hashTTSCacheKey } from "./tts-dialogue";

export const CHAT_PICTURE_SIZES = ["s", "m", "l", "full"] as const;
export type NamedPictureSize = (typeof CHAT_PICTURE_SIZES)[number];
/** A named size, or a percentage of Large. */
export type ChatPictureSize = NamedPictureSize | number;

export const CHAT_PICTURE_SIZE_LABEL_KEYS = {
  s: "chat.pictureSize.small",
  m: "chat.pictureSize.medium",
  l: "chat.pictureSize.large",
  full: "chat.pictureSize.full",
} as const;

export const PICTURE_SLIDER_MIN = 25;
export const PICTURE_SLIDER_STEP = 5;
const MAX_PERCENT = 200;

function parsePictureSize(value: unknown): ChatPictureSize | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.min(MAX_PERCENT, Math.max(PICTURE_SLIDER_MIN, Math.round(value)));
  }
  return CHAT_PICTURE_SIZES.find((size) => size === value) ?? null;
}

/** The chat's own size wins over the default from Settings; anything unknown is ignored. */
export function resolveChatPictureSize(chatValue: unknown, fallback: unknown): ChatPictureSize {
  return parsePictureSize(chatValue) ?? parsePictureSize(fallback) ?? "l";
}

/** The attribute and CSS scale that draw a size (globals.css, `[data-picture-size]`). */
export function pictureSizeStyle(size: ChatPictureSize): { name: NamedPictureSize | "custom"; scale: number } {
  if (size === 100) return { name: "l", scale: 1 };
  return typeof size === "number" ? { name: "custom", scale: size / 100 } : { name: size, scale: 1 };
}

/** The slider's last stop is Full. Large already fills a phone's message, so the slider ends sooner there. */
export const pictureSliderMax = (phone: boolean) => (phone ? 100 : MAX_PERCENT) + PICTURE_SLIDER_STEP;

/** The width and height limits of Small and Medium in rem, as in globals.css. */
const NAMED_LIMITS = { s: [14, 14], m: [20, 22] } as const;

/** Small and Medium start where the slider draws this picture (width / height) as large, so a step down never enlarges it. */
export function pictureSizeToSlider(
  size: ChatPictureSize,
  phone: boolean,
  ratio: number,
  [largeWidth, largeHeight]: readonly [number, number],
): number {
  const full = pictureSliderMax(phone);
  if (size === "full") return full;
  const largest = full - PICTURE_SLIDER_STEP;
  if (typeof size === "number") return Math.min(size, largest);
  if (size === "l") return 100;
  const [maxWidth, maxHeight] = NAMED_LIMITS[size];
  const width = Math.min(maxWidth, maxHeight * ratio, largeWidth);
  const percent = 100 * Math.max(width / largeWidth, width / ratio / largeHeight);
  return Math.min(
    largest,
    Math.max(PICTURE_SLIDER_MIN, Math.round(percent / PICTURE_SLIDER_STEP) * PICTURE_SLIDER_STEP),
  );
}

export const sliderToPictureSize = (value: number, phone: boolean): ChatPictureSize =>
  value >= pictureSliderMax(phone) ? "full" : value;

/** Names one picture of a message by its address, which stays the same on every device. */
export const pictureKey = (src: string) => hashTTSCacheKey(src);

export type PictureSizes = Record<string, ChatPictureSize>;

/** Each picture has its own field in the message's extra, so a save leaves the other pictures' sizes alone. */
const EXTRA_PREFIX = "pictureSize:";
export const pictureSizeExtra = (key: string, size: ChatPictureSize | null) => ({ [EXTRA_PREFIX + key]: size });

/** The sizes set on single pictures, by message. */
export function messagePictureSizes(messages: readonly { id: string; extra?: unknown }[] | undefined) {
  const byMessage = new Map<string, PictureSizes>();
  for (const message of messages ?? []) {
    const sizes: PictureSizes = {};
    for (const [field, value] of Object.entries(parseMessageExtraRecord(message.extra))) {
      const size = field.startsWith(EXTRA_PREFIX) ? parsePictureSize(value) : null;
      if (size !== null) sizes[field.slice(EXTRA_PREFIX.length)] = size;
    }
    if (Object.keys(sizes).length) byMessage.set(message.id, sizes);
  }
  return byMessage;
}

/** Marks the <img> tags a chat may size. One the author styled or classed is left alone. */
export function markChatPictures(html: string): string {
  return html.replace(/<img\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi, (tag) =>
    /[\s/](?:style|class)\s*=/i.test(tag.replace(/"[^"]*"|'[^']*'/g, '""'))
      ? tag
      : `<img data-chat-picture${tag.slice(4)}`,
  );
}
