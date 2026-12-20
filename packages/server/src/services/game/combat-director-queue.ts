/** A chat's fight start, combat commands and room actions that require no live fight
 * take the director lock before entering any metadata or storage transaction. */
const queues = new Map<string, Promise<unknown>>();
export async function withCombatDirectorLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const previous = queues.get(key) ?? Promise.resolve();
  const run = previous.catch(() => {}).then(fn);
  queues.set(key, run);
  try {
    return await run;
  } finally {
    if (queues.get(key) === run) queues.delete(key);
  }
}
