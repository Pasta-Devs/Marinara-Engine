import { utf8ByteLength, base64ToBytes, escapeXmlAttribute } from "@marinara-engine/shared";
import { isAllowedImageBuffer } from "../../utils/image-sniffing.js";

export type PromptAttachment = {
  type?: string | null;
  url?: string | null;
  data?: string | null;
  filename?: string | null;
  name?: string | null;
  prompt?: string | null;
  galleryId?: string | null;
  /** Generate a picture: "sent" (the user sent it) or "reference" (not part of the story). Absent: no note. */
  pictureUse?: string | null;
  /** What the user typed in Generate a picture. */
  description?: string | null;
  /** The gallery picture `description` was typed for; another version shown later falls back to its prompt. */
  descriptionGalleryId?: string | null;
  /** Character who sent a Conversation selfie; older selfies lack it. */
  characterName?: string | null;
  /** The other people in a group selfie, by display name; `characterName` is who took it. */
  withNames?: string[] | null;
  /** What a selfie shows, in the sentence its prompt writer added; a vision caption still comes first. */
  selfieCaption?: string | null;
  /** The character Gallery picture a [gallery] command sent; `characterName` sent it and `description` says what it shows. */
  characterGalleryImageId?: string | null;
  imageCaption?: string | null;
  imageCaptionConnectionId?: string | null;
  imageCaptionModel?: string | null;
  imageCaptionProvider?: string | null;
  /** Short hash of the prompt the caption was made with; missing on captions made before prompts were editable. */
  imageCaptionPromptKey?: string | null;
  imageCaptionedAt?: string | null;
};

export const IMAGE_ATTACHMENT_PROVIDER_BYTE_LIMIT = 6 * 1024 * 1024;
const FILE_ATTACHMENT_PROVIDER_BYTE_LIMIT = 20 * 1024 * 1024;
const READABLE_ATTACHMENT_PROMPT_BYTE_LIMIT = 20 * 1024 * 1024;
const TEXT_ATTACHMENT_EXTENSIONS = new Set([
  "csv",
  "json",
  "jsonl",
  "log",
  "markdown",
  "md",
  "txt",
  "xml",
  "yaml",
  "yml",
]);

export { parseJsonRecord as parseExtra } from "../../utils/large-json.js";

/**
 * A Conversation selfie the character sent. Selfies are the only generated images saved as
 * `selfie_*` with type "image"; Illustrator images share that type but stay hidden from the model.
 */
export function isSentSelfieAttachment(attachment: PromptAttachment): boolean {
  // Stored extra is not schema-checked, so a field can hold any type.
  return (
    attachment.type === "image" && typeof attachment.filename === "string" && attachment.filename.startsWith("selfie_")
  );
}

/** Names as a sentence lists them: "A", "A and B", "A, B and C". */
export function joinNamesNaturally(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export function getAttachmentFilename(attachment: PromptAttachment): string {
  const rawName = attachment.filename ?? attachment.name;
  return typeof rawName === "string" && rawName.trim() ? rawName.trim() : "attachment";
}

export function extractImageAttachmentDataUrls(attachments: PromptAttachment[] | undefined): string[] {
  return (attachments ?? [])
    .filter((attachment) => typeof attachment.type === "string" && attachment.type.startsWith("image/"))
    .map((attachment) => attachment.data)
    .filter((data): data is string => typeof data === "string" && data.length > 0)
    .filter((data) => estimateDataUrlBytes(data) <= IMAGE_ATTACHMENT_PROVIDER_BYTE_LIMIT)
    .map(withActualImageType);
}

/**
 * The browser names an image's type after its file extension, and a picture saved from the web as .jpg is often WebP.
 * Anthropic refuses a type that does not match the picture, so the picture's own first bytes decide.
 */
function withActualImageType(dataUrl: string): string {
  const start = dataUrl.indexOf(",") + 1;
  // Whole groups of four, so the cut piece is valid base64. The formats name themselves well within it.
  const actual = isAllowedImageBuffer(base64ToBytes(dataUrl.slice(start, start + 256)));
  return (actual && normalizeDataUrlMimeType(dataUrl, actual.mimeType)) ?? dataUrl;
}

export function extractFileAttachmentInputs(
  attachments: PromptAttachment[] | undefined,
): Array<{ type: string; data: string; filename: string }> {
  return (attachments ?? []).flatMap((attachment) => {
    const type = normalizeProviderFileAttachmentType(attachment);
    if (!type || typeof attachment.data !== "string") return [];
    if (estimateDataUrlBytes(attachment.data) > READABLE_ATTACHMENT_PROMPT_BYTE_LIMIT) return [];
    const data = normalizeDataUrlMimeType(attachment.data, type);
    if (!data) return [];
    return [{ type, data, filename: getAttachmentFilename(attachment) }];
  });
}

function normalizeProviderFileAttachmentType(attachment: PromptAttachment): string | null {
  const type = typeof attachment.type === "string" ? attachment.type.toLowerCase().trim() : "";
  const filename = getAttachmentFilename(attachment).toLowerCase();
  if (type === "application/pdf" || filename.endsWith(".pdf")) return "application/pdf";
  return null;
}

function normalizeDataUrlMimeType(dataUrl: string, mimeType: string): string | null {
  const commaIndex = dataUrl.indexOf(",");
  if (!dataUrl.startsWith("data:") || commaIndex < 0) return null;
  const meta = dataUrl.slice(5, commaIndex).toLowerCase();
  if (!meta.includes(";base64")) return null;
  return `data:${mimeType};base64,${dataUrl.slice(commaIndex + 1)}`;
}

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIndex = dataUrl.indexOf(",");
  if (!dataUrl.startsWith("data:") || commaIndex < 0) return utf8ByteLength(dataUrl);

  const meta = dataUrl.slice(0, commaIndex).toLowerCase();
  const payload = dataUrl.slice(commaIndex + 1);
  if (!meta.includes(";base64")) {
    let bytes = 0;
    let segmentStart = 0;
    for (const match of payload.matchAll(/%[0-9a-f]{2}/gi)) {
      bytes += utf8ByteLength(payload.slice(segmentStart, match.index)) + 1;
      segmentStart = match.index + match[0].length;
    }
    return bytes + utf8ByteLength(payload.slice(segmentStart));
  }

  const padding = payload.endsWith("==") ? 2 : payload.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((payload.length * 3) / 4) - padding);
}

function isReadableTextAttachment(attachment: PromptAttachment): boolean {
  const type = typeof attachment.type === "string" ? attachment.type.toLowerCase() : "";
  if (type.startsWith("text/")) return true;
  if (
    type === "application/json" ||
    type === "application/ld+json" ||
    type === "application/xml" ||
    type === "application/x-yaml" ||
    type === "application/yaml"
  ) {
    return true;
  }

  const name = getAttachmentFilename(attachment).toLowerCase();
  const extension = name.includes(".") ? name.split(".").pop() : "";
  return !!extension && TEXT_ATTACHMENT_EXTENSIONS.has(extension);
}

function decodeDataUrlText(dataUrl: string): string | null {
  const commaIndex = dataUrl.indexOf(",");
  if (!dataUrl.startsWith("data:") || commaIndex < 0) return null;

  const meta = dataUrl.slice(0, commaIndex).toLowerCase();
  const payload = dataUrl.slice(commaIndex + 1);
  try {
    if (meta.includes(";base64")) {
      // ignoreBOM keeps a leading byte-order mark in the text, as Buffer's decoding did.
      return new TextDecoder("utf-8", { ignoreBOM: true }).decode(base64ToBytes(payload));
    }
    return decodeURIComponent(payload);
  } catch {
    return null;
  }
}

/** Read the same bounded source text for prompt formatting and derived memories. */
export function readableAttachmentText(
  attachment: PromptAttachment,
): { filename: string; type: string; text: string } | null {
  if (!isReadableTextAttachment(attachment) || typeof attachment.data !== "string") return null;
  if (estimateDataUrlBytes(attachment.data) > FILE_ATTACHMENT_PROVIDER_BYTE_LIMIT) return null;
  const text = decodeDataUrlText(attachment.data);
  if (!text?.trim()) return null;
  return {
    filename: getAttachmentFilename(attachment),
    type: typeof attachment.type === "string" && attachment.type.trim() ? attachment.type.trim() : "text/plain",
    text,
  };
}

export function buildReadableAttachmentBlocks(attachments: PromptAttachment[] | undefined): string[] {
  return (attachments ?? []).flatMap((attachment) => {
    const readable = readableAttachmentText(attachment);
    if (!readable) return [];
    const { filename, type, text } = readable;

    return [
      [
        `<attached_file name="${escapeXmlAttribute(filename)}" type="${escapeXmlAttribute(type)}">`,
        text,
        `</attached_file>`,
      ].join("\n"),
    ];
  });
}

export function appendReadableAttachmentsToContent(
  content: string,
  attachments: PromptAttachment[] | undefined,
): string {
  const blocks = buildReadableAttachmentBlocks(attachments);
  if (blocks.length === 0) return content;
  return `${content}${content.trim() ? "\n\n" : ""}${blocks.join("\n\n")}`;
}
