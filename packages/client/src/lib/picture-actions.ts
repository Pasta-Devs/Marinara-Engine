/** A file name for a picture shown in a chat, from its address. */
export function pictureFileName(src: string): string {
  const inline = /^data:image\/([a-z0-9]+)/i.exec(src);
  if (inline) return `picture.${inline[1]!.toLowerCase().replace("jpeg", "jpg")}`;
  const name = src.split(/[?#]/)[0]!.split("/").pop() ?? "";
  try {
    return decodeURIComponent(name) || "picture.png";
  } catch {
    return name;
  }
}

/** Browsers only let a secure page (HTTPS or localhost) write pictures to the clipboard. */
export const canCopyPicture = () =>
  window.isSecureContext && typeof ClipboardItem === "function" && typeof navigator.clipboard?.write === "function";

async function toPng(src: string): Promise<Blob> {
  // Loaded anew, because a narrow window shows a small preview of a gallery picture.
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = src;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  canvas.getContext("2d")?.drawImage(image, 0, 0);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The picture is empty"))), "image/png"),
  );
}

/** Copies the picture as a PNG, the one format every browser accepts. Fails if its website does not let pages read it. */
export async function copyPicture(src: string): Promise<void> {
  // The promise goes into the item as it is, because Safari refuses a write that starts after the click.
  await navigator.clipboard.write([new ClipboardItem({ "image/png": toPng(src) })]);
}
