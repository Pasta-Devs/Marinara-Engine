/**
 * What kind of failure a model download's raw error is, so the page can say it in plain words: "fetch failed" or
 * "ECONNRESET" mean the download server could not be reached, "ENOSPC" means the disk is full.
 */
export type DownloadFailureKind = "network" | "space" | "other";

const NETWORK =
  /fetch failed|network|socket|ENOTFOUND|EAI_AGAIN|ECONNRESET|ECONNREFUSED|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH|getaddrinfo|timed? ?out|UND_ERR|terminated|aborted/i;
const SPACE = /ENOSPC|no space|disk (is )?full|not enough (free )?(disk )?space/i;

export function downloadFailureKind(error: string | null | undefined): DownloadFailureKind {
  const text = error ?? "";
  if (SPACE.test(text)) return "space";
  if (NETWORK.test(text)) return "network";
  return "other";
}
