// Reads a picked, dropped or downloaded file in the browser. With the reads in one place, a native shell that picks
// files its own way has one function to replace.

/** The blob as a `data:` URL. Rejects with the reader's error when the read fails. */
export function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error("Failed to read image"));
    reader.readAsDataURL(blob);
  });
}

/** The picture at an app address as a `data:` URL, for a request the server can't read the address from. */
export async function imageUrlToDataUrl(src: string, errorMessage: string): Promise<string> {
  if (src.startsWith("data:")) return src;
  const response = await fetch(src);
  if (!response.ok) throw new Error(errorMessage);
  const blob = await response.blob();
  return await readBlobAsDataUrl(blob).catch(() => {
    throw new Error(errorMessage);
  });
}
