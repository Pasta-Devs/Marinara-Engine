// Files the Engine prepares before they are fetched: a full backup and a profile export. The page starts the work, asks
// now and then how far it is, and passes on the finished file's link, which works once. It never holds the file, which
// can be larger than what a tab or a phone's web view may use (#11684).
import { api, ApiError, requestTimeoutSignal } from "./api-client";

export type PreparedDownload = {
  /** "handed-over": another page that waited for the same file fetched it first, and its link works once. */
  status: "preparing" | "ready" | "failed" | "handed-over";
  filename: string;
  /** Of a ready file. */
  downloadUrl?: string;
  /** Of a failed one: the server's message, and the code of a failure the page answers itself. */
  error?: string;
  code?: string;
  fallbackFormat?: string;
};

const GIVE_UP_AFTER_MS = 60 * 60 * 1_000;
/** Neither request waits for the file itself, so one without an answer by then is lost. */
const answerSoon = () => ({ signal: requestTimeoutSignal(60_000) });

/** Starts a file at `startPath` and waits until it is ready, failed or gone. Null when that takes more than an hour. */
export async function prepareDownload(startPath: string): Promise<PreparedDownload | null> {
  const started = await api.post<{ jobId: string }>(startPath, undefined, {
    ...answerSoon(),
    // Nothing another window shows has changed.
    sync: false,
  });
  const deadline = Date.now() + GIVE_UP_AFTER_MS;
  let missed = 0;
  // A small file is ready at once. Every 4 seconds later on leaves room under the server's 60 backup requests a minute
  // for a backup and an export at the same time.
  for (let wait = 500; Date.now() < deadline; wait = Math.min(wait * 2, 4_000)) {
    await new Promise((resolve) => window.setTimeout(resolve, wait));
    try {
      const file = await api.get<PreparedDownload>(
        `/backup/download/status/${encodeURIComponent(started.jobId)}`,
        answerSoon(),
      );
      if (file.status !== "preparing") return file;
      missed = 0;
    } catch (error) {
      // A phone that slept, or a full minute (429), can lose one answer. The Engine goes on preparing the file.
      if ((error instanceof ApiError && error.status !== 429) || ++missed > 5) throw error;
    }
  }
  return null;
}
