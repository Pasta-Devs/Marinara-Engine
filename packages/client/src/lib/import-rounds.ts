// ──────────────────────────────────────────────
// An import window's rounds: files added while a question is open (or files import) wait their turn
//
// The Import Character window can stop on a question (an embedded lorebook, "Already in your library").
// A file dropped meanwhile used to start a fresh import that replaced the waiting card, which then never
// imported and was never reported (QC panel 3, p2-01). Now such files queue and import right after the
// round ends, and every round's results add up so the summary counts them all.
// ──────────────────────────────────────────────

export class ImportRounds<File, Result> {
  private busy = false;
  private queued: File[] = [];
  private carried: Result[] = [];

  /**
   * Files from the drop zone or Browse. "start": nothing is waiting, so they begin a new batch (earlier
   * results are cleared). "queued": a round is open, so they wait for it.
   */
  offer(files: readonly File[]): "start" | "queued" {
    if (this.busy) {
      this.queued.push(...files);
      return "queued";
    }
    this.carried = [];
    return "start";
  }

  /** A round starts: until it finishes, new files queue. A question it stops on keeps it open. */
  begin() {
    this.busy = true;
  }

  /** Results of the rounds finished so far in this batch. */
  get results(): readonly Result[] {
    return this.carried;
  }

  get queuedCount() {
    return this.queued.length;
  }

  /**
   * Ends the round with its results; returns everything so far. With files waiting the batch stays open, so
   * files added before they start queue behind them too instead of starting a batch of their own.
   */
  finish(rows: readonly Result[]): Result[] {
    this.carried = [...this.carried, ...rows];
    this.busy = this.queued.length > 0;
    return this.carried;
  }

  /** The waiting files, taken off the queue for the next round. */
  takeQueued(): File[] {
    const files = this.queued;
    this.queued = [];
    return files;
  }

  reset() {
    this.busy = false;
    this.queued = [];
    this.carried = [];
  }
}
