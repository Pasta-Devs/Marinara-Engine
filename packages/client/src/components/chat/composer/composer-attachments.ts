/** Where a picture from the chat's gallery lives, so the sent message can regenerate it and show its prompt. */
export interface GalleryLink {
  galleryId: string;
  url: string;
  prompt: string;
  /** Generate a picture: how the model reads it. Older pictures and plain uploads have none, so no note. */
  pictureUse?: PictureUse;
  /** What the user typed in Generate a picture; the text of the model's note. */
  description?: string;
  /** The picture version `description` was typed for, so a later version swap can tell it apart. */
  descriptionGalleryId?: string;
}

export type PictureUse = "sent" | "reference";

export interface Attachment extends Partial<GalleryLink> {
  type: string; // MIME type
  data: string; // base64 data URL
  name: string;
}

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
export const PDF_ATTACHMENT_MIME_TYPE = "application/pdf";

function getFileExtension(fileName: string): string {
  const match = fileName.toLowerCase().match(/\.([a-z0-9]+)$/);
  return match?.[1] ?? "";
}

export function inferAttachmentType(file: File): string {
  const extension = getFileExtension(file.name);
  if (extension === "pdf") return PDF_ATTACHMENT_MIME_TYPE;
  if (file.type) return file.type;
  if (extension === "json" || extension === "jsonl") return "application/json";
  if (extension === "csv") return "text/csv";
  if (extension === "md" || extension === "markdown") return "text/markdown";
  if (extension === "xml") return "application/xml";
  if (extension === "yaml" || extension === "yml") return "application/yaml";
  if (extension === "txt" || extension === "log") return "text/plain";
  return "application/octet-stream";
}

export function isSupportedChatAttachment(file: File): boolean {
  if (file.type.startsWith("image/")) return true;
  if (file.type.startsWith("text/")) return true;
  const type = inferAttachmentType(file);
  if (type === PDF_ATTACHMENT_MIME_TYPE) return true;
  if (
    type === "application/json" ||
    type === "application/xml" ||
    type === "application/yaml" ||
    type === "application/x-yaml"
  ) {
    return true;
  }
  return TEXT_ATTACHMENT_EXTENSIONS.has(getFileExtension(file.name));
}
