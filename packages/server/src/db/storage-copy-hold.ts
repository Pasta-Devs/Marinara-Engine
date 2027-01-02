// A backup copies the storage folder file by file. Moving a table's rows to new files and deleting the old ones
// meanwhile could leave both out of it (#12231), so those two steps and a copy take turns.
let copies = 0;
let moves = 0;
let moved: Array<() => void> = [];

/** Runs a copy of the storage folder, after any step that is moving rows. */
export async function whileCopyingStorage<T>(copy: () => Promise<T>): Promise<T> {
  while (moves > 0) await new Promise<void>((resolve) => moved.push(resolve));
  copies += 1;
  try {
    return await copy();
  } finally {
    copies -= 1;
  }
}

export const storageCopyRunning = () => copies > 0;

/** Runs `move` while no copy runs, holding new copies until it ends. Answers false, without running it, otherwise. */
export async function unlessCopyingStorage(move: () => Promise<void>): Promise<boolean> {
  if (copies > 0) return false;
  moves += 1;
  try {
    await move();
    return true;
  } finally {
    moves -= 1;
    if (moves === 0) for (const resolve of moved.splice(0)) resolve();
  }
}
