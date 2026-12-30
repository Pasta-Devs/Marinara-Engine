export const CHAT_PICTURE_SIZES = ["s", "m", "l", "full"] as const;
export type ChatPictureSize = (typeof CHAT_PICTURE_SIZES)[number];

export const CHAT_PICTURE_SIZE_LABEL_KEYS = {
  s: "chat.pictureSize.small",
  m: "chat.pictureSize.medium",
  l: "chat.pictureSize.large",
  full: "chat.pictureSize.full",
} as const;

/** The chat's own size wins over the default from Settings; anything unknown is ignored. */
export function resolveChatPictureSize(chatValue: unknown, fallback: unknown): ChatPictureSize {
  const known = (value: unknown): value is ChatPictureSize => CHAT_PICTURE_SIZES.includes(value as ChatPictureSize);
  return known(chatValue) ? chatValue : known(fallback) ? fallback : "l";
}

/** Marks the <img> tags a chat may size. One the author styled or classed is left alone. */
export function markChatPictures(html: string): string {
  return html.replace(/<img\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi, (tag) =>
    /[\s/](?:style|class)\s*=/i.test(tag.replace(/"[^"]*"|'[^']*'/g, '""'))
      ? tag
      : `<img data-chat-picture${tag.slice(4)}`,
  );
}
