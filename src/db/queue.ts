/**
 * Runs tasks strictly one after another. The app has one SQLite connection, so two overlapping transactions
 * (a sync in the background and "Zrobione") would make the second one fail.
 */
export function taskQueue() {
  let tail: Promise<unknown> = Promise.resolve();
  return <T>(task: () => Promise<T>): Promise<T> => {
    const run = tail.then(task);
    tail = run.catch(() => {});
    return run;
  };
}
