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

export function pictureSizeToSlider(size: ChatPictureSize, phone: boolean): number {
  const full = pictureSliderMax(phone);
  if (size === "full") return full;
  const percent = typeof size === "number" ? size : { s: phone ? 80 : 50, m: phone ? 100 : 70, l: 100 }[size];
  return Math.min(percent, full - PICTURE_SLIDER_STEP);
}

export const sliderToPictureSize = (value: number, phone: boolean): ChatPictureSize =>
  value >= pictureSliderMax(phone) ? "full" : value;

/** Names one picture of a message by its address, which stays the same on every device. */
export const pictureKey = (src: string) => hashTTSCacheKey(src);

export type PictureSizes = Record<string, ChatPictureSize>;

/** The sizes set on single pictures, by message. */
export function messagePictureSizes(messages: readonly { id: string; extra?: unknown }[] | undefined) {
  const byMessage = new Map<string, PictureSizes>();
  for (const message of messages ?? []) {
    const saved = parseMessageExtraRecord(message.extra).pictureSizes;
    if (!saved || typeof saved !== "object") continue;
    const sizes: PictureSizes = {};
    for (const [key, value] of Object.entries(saved)) {
      const size = parsePictureSize(value);
      if (size !== null) sizes[key] = size;
    }
    byMessage.set(message.id, sizes);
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
