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

/** Copies the picture as a PNG, the one format every browser accepts. Fails for a picture from another website. */
export async function copyPicture(image: HTMLImageElement): Promise<void> {
  // The promise goes into the item as it is, because Safari refuses a write that starts after the click.
  const png = new Promise<Blob>((resolve, reject) => {
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    canvas.getContext("2d")?.drawImage(image, 0, 0);
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The picture is empty"))), "image/png");
  });
  await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
}
