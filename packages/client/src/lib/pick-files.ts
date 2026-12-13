// Opens the browser's file picker for callers that have no input of their own. With the picking in one place, a
// native shell that picks files its own way has one function to replace.

interface PickFilesOptions {
  accept?: string;
  multiple?: boolean;
  /** Let the picker choose a whole folder (Chromium only). */
  webkitdirectory?: boolean;
  onSelect: (files: FileList) => void;
}

/** Opens a hidden native file input and hands the picked files to `onSelect`. A canceled pick calls nothing. */
export function pickFiles({ accept, multiple, webkitdirectory, onSelect }: PickFilesOptions) {
  // A picker left behind by an abandoned earlier pick must not pile up.
  document.querySelectorAll(".marinara-file-picker").forEach((element) => element.remove());

  const input = document.createElement("input");
  input.type = "file";
  input.className = "marinara-file-picker";
  input.style.position = "fixed";
  input.style.top = "10px";
  input.style.left = "10px";
  input.style.opacity = "0";
  input.style.pointerEvents = "none";
  if (accept) input.accept = accept;
  if (multiple) input.multiple = true;
  if (webkitdirectory) input.setAttribute("webkitdirectory", "");

  input.addEventListener(
    "change",
    () => {
      const files = input.files;
      if (files?.length) {
        try {
          onSelect(files);
        } catch (err) {
          console.error("[pickFiles] onSelect failed", err);
        }
      }
      input.remove();
    },
    { once: true },
  );
  input.addEventListener("cancel", () => input.remove(), { once: true });

  document.body.appendChild(input);
  input.click();
}
