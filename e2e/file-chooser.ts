import type { FileChooser, Locator } from "@playwright/test";

// Most buttons that pick files make their file input when pressed (pickFiles), so there is no input to fill in
// beforehand: a test presses the button and picks the files in the chooser it opens.

/** Presses `trigger` and picks `files` in the file chooser it opens. */
export async function chooseFiles(trigger: Locator, files: Parameters<FileChooser["setFiles"]>[0]) {
  const opened = trigger.page().waitForEvent("filechooser");
  await trigger.click();
  await (await opened).setFiles(files);
}
