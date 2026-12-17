// The folders an import starts from: the computer's own folder picker, the home folder, a path with its links
// followed, and the folders inside one for Browse. routes/import.routes.ts decides which folders an import may read.
import { execFile } from "node:child_process";
import { platform, homedir } from "node:os";
import { realpathSync } from "node:fs";
import { readdir, stat } from "node:fs/promises";

const PICK_FOLDER_TIMEOUT_MS = 60_000; // 60s — prevents infinite hang on headless servers

export function homeFolder(): string {
  return homedir();
}

/** `pathValue` with its links followed, or as given when it can't be resolved. */
export function realPathOrSelf(pathValue: string): string {
  try {
    return realpathSync(pathValue);
  } catch {
    return pathValue;
  }
}

/** Whether `path` is a folder. Throws when it can't be read. */
export async function isFolder(path: string): Promise<boolean> {
  return (await stat(path)).isDirectory();
}

/** The names of the folders directly inside `path`. Throws when it can't be read. */
export async function subfolderNames(path: string): Promise<string[]> {
  const entries = await readdir(path, { withFileTypes: true });
  return entries.filter((e) => e.isDirectory()).map((e) => e.name);
}

/**
 * Opens a native OS folder picker and returns the selected path.
 * macOS  → osascript
 * Linux  → zenity / kdialog
 * Windows → PowerShell
 * Times out after 60s to prevent hanging on headless/remote machines.
 */
export function pickFolder(): Promise<string | null> {
  return new Promise((resolve) => {
    let resolved = false;
    const done = (val: string | null) => {
      if (resolved) return;
      resolved = true;
      resolve(val);
    };

    const timer = setTimeout(() => done(null), PICK_FOLDER_TIMEOUT_MS);
    const cleanup = () => clearTimeout(timer);

    const os = platform();

    if (os === "darwin") {
      execFile(
        "osascript",
        ["-e", 'POSIX path of (choose folder with prompt "Select your SillyTavern folder")'],
        (err, stdout) => {
          cleanup();
          if (err) return done(null);
          const p = stdout.trim().replace(/\/$/, "");
          done(p || null);
        },
      );
    } else if (os === "win32") {
      // -STA is required for WinForms dialogs. A hidden topmost form is created
      // as the owner window so the dialog appears in the foreground instead of
      // flashing and closing immediately (common Node.js-spawned-PowerShell bug).
      const ps = [
        "-STA",
        "-NoProfile",
        "-Command",
        `Add-Type -AssemblyName System.Windows.Forms;` +
          `$f = New-Object System.Windows.Forms.Form;` +
          `$f.TopMost = $true;` +
          `$f.WindowState = 'Minimized';` +
          `$f.ShowInTaskbar = $false;` +
          `$f.Show();` +
          `$f.Hide();` +
          `$d = New-Object System.Windows.Forms.FolderBrowserDialog;` +
          `$d.Description = 'Select your SillyTavern folder';` +
          `if ($d.ShowDialog($f) -eq 'OK') { $d.SelectedPath } else { '' };` +
          `$f.Dispose()`,
      ];
      execFile("powershell.exe", ps, (err, stdout) => {
        cleanup();
        if (err) return done(null);
        const p = stdout.trim();
        done(p || null);
      });
    } else {
      // Linux — try zenity first, then kdialog
      execFile(
        "zenity",
        ["--file-selection", "--directory", "--title=Select your SillyTavern folder"],
        (err, stdout) => {
          if (!err && stdout.trim()) {
            cleanup();
            return done(stdout.trim());
          }
          execFile(
            "kdialog",
            ["--getexistingdirectory", ".", "--title", "Select your SillyTavern folder"],
            (err2, stdout2) => {
              cleanup();
              if (err2) return done(null);
              const p = stdout2.trim();
              done(p || null);
            },
          );
        },
      );
    }
  });
}
