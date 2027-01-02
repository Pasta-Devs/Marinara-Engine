import { toast } from "sonner";
import { getAndroidBridgeToken } from "./android-bridge";
import { RUNS_ON_PHONE } from "./build-flags";
import { dataImageUrlToFile } from "./data-image-file";
import { isIosWebKitBrowser } from "./generation-stream-policy";
import { translate } from "../localization/i18n";

type MarinaraAndroidFileBridge = {
  saveFile?: {
    (token: string, base64Data: string, mimeType: string, filename: string): void;
    (base64Data: string, mimeType: string, filename: string): void;
  };
};

/** Read the optional Android shell file bridge from the current browser window. */
function getAndroidFileBridge(): MarinaraAndroidFileBridge | null {
  if (typeof window === "undefined") return null;
  return (window as Window & { MarinaraAndroid?: MarinaraAndroidFileBridge }).MarinaraAndroid ?? null;
}

/** Encode binary file data for the Android JavaScript bridge without overflowing the call stack. */
function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return window.btoa(binary);
}

function clickDownloadLink(url: string, filename: string) {
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  // WebKit can display downloads instead of saving them, especially without the share API.
  anchor.target = "_blank";
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

/** Trigger the standard browser download path and retain the object URL long enough for mobile browsers. */
function triggerBrowserDownload(blob: Blob, filename: string) {
  const objectUrl = URL.createObjectURL(blob);
  clickDownloadLink(objectUrl, filename);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
}

export function isIosDevice(): boolean {
  return (
    typeof navigator !== "undefined" &&
    isIosWebKitBrowser(navigator.userAgent, navigator.platform, navigator.maxTouchPoints)
  );
}

/**
 * The iPhone and iPad app on its own core saves every export with the system's save dialog, from a file it writes as the
 * answer comes. Its page never holds the export, which a share sheet would need, and nothing waits for a second tap.
 * Pictures keep the share sheet, the way into Photos.
 */
function appSavesExports(): boolean {
  return RUNS_ON_PHONE && isIosDevice();
}

/** On a request, asks the app to save the answer under this name if it has none; on an answer, says that the app does. */
const SAVE_HEADER = "X-Marinara-Save";

/** The headers of a request whose answer is an export to save, by the name for an answer without one. */
export function exportRequestHeaders(fallbackFilename: string): Record<string, string> {
  return appSavesExports() ? { [SAVE_HEADER]: encodeURIComponent(fallbackFilename) } : {};
}

/** Whether the app saves this answer, whose body stays empty until the app has all of it. The app itself says a failure. */
export async function savedByApp(response: Response): Promise<boolean> {
  if (!response.headers.has(SAVE_HEADER)) return false;
  await response.arrayBuffer().catch(() => undefined);
  return true;
}

export interface PreparedImageSave {
  blob: Blob;
  file: File;
  filename: string;
  url: string;
}

/** Whether image saves should use the native iOS share sheet instead of WebKit's PWA download preview. */
export function shouldUseIosImageShare(): boolean {
  return isIosDevice() && typeof navigator.share === "function";
}

/** Read a URL's bytes. A data: image (a picture sent in chat) decodes here, since the CSP's connect-src refuses
 *  fetch() of data: URLs (#10855). */
async function readUrlBlob(url: string): Promise<Blob> {
  if (url.startsWith("data:")) return dataImageUrlToFile(url, "image");
  const response = await fetch(url);
  if (!response.ok) throw new Error(translate("files.downloadFailedStatus", { status: response.status }));
  return await response.blob();
}

/** Fetch and construct the image file before a later user gesture opens the iOS share sheet. */
export async function prepareImageSave(url: string, filename: string): Promise<PreparedImageSave> {
  const blob = await readUrlBlob(url);
  return {
    blob,
    file: new File([blob], filename, { type: blob.type || "image/png" }),
    filename,
    url,
  };
}

/** Share from the tap; a failed iOS share must never fall back to a PWA-trapping download preview. */
export function savePreparedImageToDevice(prepared: PreparedImageSave): Promise<void> {
  if (!shouldUseIosImageShare()) return saveBlobToDevice(prepared.blob, prepared.filename);
  return sharePreparedImage(prepared);
}

/** Open the system's share sheet with the picture, or its link without a file. Closing the sheet is not a failure. */
export function sharePreparedImage(prepared: { file?: File; url: string }): Promise<void> {
  const shareData =
    prepared.file && navigator.canShare?.({ files: [prepared.file] })
      ? { files: [prepared.file] }
      : { url: prepared.url };
  return navigator.share(shareData).catch((error: unknown) => {
    if (error instanceof DOMException && error.name === "AbortError") return;
    throw error;
  });
}

/** Save a fetched file through the Android shell when available, or through the browser otherwise. */
export async function saveBlobToDevice(blob: Blob, filename: string): Promise<void> {
  const bridge = getAndroidFileBridge();
  if (typeof bridge?.saveFile === "function") {
    const base64Data = arrayBufferToBase64(await blob.arrayBuffer());
    const token = getAndroidBridgeToken();
    if (token) bridge.saveFile(token, base64Data, blob.type || "application/octet-stream", filename);
    else bridge.saveFile(base64Data, blob.type || "application/octet-stream", filename);
    return;
  }

  triggerBrowserDownload(blob, filename);
}

/** Fetch a same-origin media URL and save it through the active browser or Android shell. */
export async function downloadUrlToDevice(url: string, filename: string): Promise<void> {
  await saveBlobToDevice(await readUrlBlob(url), filename);
}

let openingDownload = false;

/**
 * Whether a page load that is only a download has just begun. The page stays then, so an editor must not ask about its
 * unsaved edits: a browser would show that question before the download, and the desktop app would drop the download
 * without a word.
 */
export const isOpeningDownload = () => openingDownload;

/**
 * Give a file the Engine prepared to the browser's or the app's own download, by its link that works once, so the page
 * never holds it. The Termux app's web view has no download of its own: there the bridge takes the file from the page.
 */
export async function savePreparedFile(url: string, filename: string): Promise<void> {
  if (typeof getAndroidFileBridge()?.saveFile === "function") return downloadUrlToDevice(url, filename);
  openingDownload = true;
  window.setTimeout(() => (openingDownload = false), 1_000);
  window.location.assign(url);
}

type SaveFilePickerWindow = Window &
  typeof globalThis & {
    showSaveFilePicker?: (options?: {
      suggestedName?: string;
      types?: Array<{ description?: string; accept: Record<string, string[]> }>;
    }) => Promise<{
      createWritable: () => Promise<{ write: (data: Blob) => Promise<void>; close: () => Promise<void> }>;
    }>;
  };

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

/**
 * Use the desktop save dialog when the browser has one. "unavailable" means the plain download should run
 * instead; once the user has chosen a file, a write failure throws rather than starting a second download.
 */
async function saveWithFilePicker(blob: Blob, filename: string): Promise<ExportSaveStatus | "unavailable"> {
  const pickerWindow = window as SaveFilePickerWindow;
  if (!window.isSecureContext || typeof pickerWindow.showSaveFilePicker !== "function") return "unavailable";
  const extension = filename.includes(".") ? filename.slice(filename.lastIndexOf(".")).toLowerCase() : "";
  let handle: Awaited<ReturnType<NonNullable<SaveFilePickerWindow["showSaveFilePicker"]>>>;
  try {
    handle = await pickerWindow.showSaveFilePicker({
      suggestedName: filename,
      types: extension
        ? [
            {
              description: `${extension.slice(1).toUpperCase()} file`,
              accept: { [blob.type || "application/octet-stream"]: [extension] },
            },
          ]
        : undefined,
    });
  } catch (error) {
    // Cancelled, or the dialog could not open (for example without a recent tap): download instead.
    return isAbortError(error) ? "cancelled" : "unavailable";
  }
  const writable = await handle.createWritable();
  await writable.write(blob);
  await writable.close();
  return "saved";
}

/**
 * WebKit reads a shared file whole, and gives a large one up with the AbortError of a cancelled sheet: 64 MiB passed on
 * iOS 27.3 and 128 MiB did not. A larger export is downloaded instead.
 */
const MAX_SHARED_FILE_BYTES = 64 * 1024 * 1024;

function canShareFile(file: File): boolean {
  return (
    file.size <= MAX_SHARED_FILE_BYTES &&
    typeof navigator.share === "function" &&
    navigator.canShare?.({ files: [file] }) === true
  );
}

/** What decides the page on screen: the chat, an editor, a Library page, the Docs, Mari's page or another app page. */
export function fileSavePlaceKey(place: {
  activeChatId: string | null;
  ui: Record<string, unknown>;
  overhaul: Record<string, unknown>;
}): string {
  const { ui, overhaul } = place;
  return JSON.stringify([
    place.activeChatId,
    ui.characterDetailId,
    ui.personaDetailId,
    ui.lorebookDetailId,
    ui.presetDetailId,
    ui.connectionDetailId,
    ui.agentDetailId,
    ui.agentCatalogOpen,
    ui.regexDetailId,
    ui.toolDetailId,
    ui.profileDetailId,
    ui.characterLibraryOpen,
    overhaul.libraryPage,
    overhaul.activeDocsTab,
    overhaul.activeMari,
    overhaul.activeSchedules,
    overhaul.activePromptViewer,
    overhaul.activeApp,
  ]);
}

/** Close the toast `id` once the page on screen changes (or after `ms`): it belongs to the page that made it. */
async function dismissOnPlaceChange(id: string, ms: number): Promise<void> {
  const [{ useChatStore }, { useUIStore }, { useOverhaulStore }] = await Promise.all([
    import("../stores/chat.store"),
    import("../stores/ui.store"),
    import("../stores/overhaul.store"),
  ]);
  const key = () =>
    fileSavePlaceKey({
      activeChatId: useChatStore.getState().activeChatId,
      ui: useUIStore.getState() as unknown as Record<string, unknown>,
      overhaul: useOverhaulStore.getState() as unknown as Record<string, unknown>,
    });
  const start = key();
  const check = () => {
    if (key() === start) return;
    toast.dismiss(id);
    stop();
  };
  const unsubscribers = [useChatStore.subscribe(check), useUIStore.subscribe(check), useOverhaulStore.subscribe(check)];
  const timer = window.setTimeout(() => stop(), ms + 1000);
  function stop() {
    window.clearTimeout(timer);
    unsubscribers.forEach((unsubscribe) => unsubscribe());
  }
}

/** Offer a fresh tap: iOS only opens the share sheet or a download from a recent user gesture. */
async function offerIosFileSave(file: File): Promise<void> {
  const { translate } = await import("../localization/i18n");
  const id = `file-save:${file.name}`;
  // It stays while you are on the page that made the export, and goes on the first page change: it covered the chat
  // you went to next (QC panel 4 #40). Bound to the page, it can wait longer for the tap.
  const duration = 60_000;
  void dismissOnPlaceChange(id, duration);
  toast(translate("ui.app.fileSave.ready"), {
    id,
    description: file.name,
    duration,
    action: {
      label: translate("ui.app.fileSave.save"),
      onClick: () => {
        if (!canShareFile(file)) {
          triggerBrowserDownload(file, file.name);
          return;
        }
        navigator.share({ files: [file] }).catch((error: unknown) => {
          if (!isAbortError(error)) toast.error(translate("ui.app.fileSave.failed"));
        });
      },
    },
  });
}

/** Shared by every export error toast, so a caller's own wording replaces this one instead of stacking. */
export const EXPORT_FAILED_TOAST_ID = "file-export-failed";

/** Show one plain error for a failed export; cancelling is not a failure. */
export async function showExportError(error: unknown): Promise<void> {
  if (isAbortError(error)) return;
  const { translate } = await import("../localization/i18n");
  toast.error(translate("ui.app.fileSave.exportFailed"), {
    id: EXPORT_FAILED_TOAST_ID,
    description: error instanceof Error && error.message ? error.message : undefined,
  });
}

/**
 * How an export save ended: "saved" (written, shared, or a download started), "prompted" (the person finishes it: iOS
 * shows a Save file toast, or the iPhone app its save dialog), "cancelled" by the user, or "failed" (an error toast is
 * shown).
 */
export type ExportSaveStatus = "saved" | "prompted" | "cancelled" | "failed";

/**
 * Save an exported file: the Android shell bridge, the iPhone app's save dialog on its own core, the iOS share sheet
 * (or a Save file toast when the export's fetch used up the tap), the desktop save dialog when requested, or a plain
 * browser download.
 * Never rejects; a failure shows an error and resolves "failed".
 */
export async function saveExportFile(
  blob: Blob,
  filename: string,
  options: { savePicker?: boolean } = {},
): Promise<ExportSaveStatus> {
  try {
    if (typeof getAndroidFileBridge()?.saveFile === "function") {
      await saveBlobToDevice(blob, filename);
      return "saved";
    }
    if (appSavesExports()) {
      triggerBrowserDownload(blob, filename);
      return "prompted";
    }
    if (isIosDevice()) {
      const file = new File([blob], filename, { type: blob.type || "application/octet-stream" });
      if (canShareFile(file)) {
        try {
          await navigator.share({ files: [file] });
          return "saved";
        } catch (error) {
          if (isAbortError(error)) return "cancelled";
          // Usually NotAllowedError: the tap's activation ran out while the export was fetched.
        }
      }
      await offerIosFileSave(file);
      return "prompted";
    }
    if (options.savePicker) {
      const status = await saveWithFilePicker(blob, filename);
      if (status !== "unavailable") return status;
    }
    triggerBrowserDownload(blob, filename);
    return "saved";
  } catch (error) {
    if (isAbortError(error)) return "cancelled";
    await showExportError(error);
    return "failed";
  }
}

/** Fetch a same-origin file and save it like an export. Call it straight from the tap; it never rejects. */
export async function saveExportUrl(url: string, filename: string): Promise<ExportSaveStatus> {
  if (appSavesExports()) {
    clickDownloadLink(url, filename);
    return "prompted";
  }
  let blob: Blob;
  try {
    blob = await readUrlBlob(url);
  } catch (error) {
    await showExportError(error);
    return "failed";
  }
  return saveExportFile(blob, filename);
}
