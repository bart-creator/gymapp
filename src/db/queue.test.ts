import { taskQueue } from './queue';

test('tasks never overlap, keep their order, and one failure does not stop the next', async () => {
  const enqueue = taskQueue();
  const log: string[] = [];
  const task = (name: string, fail = false) => async () => {
    log.push(`${name} begin`);
    await new Promise((r) => setTimeout(r, 1));
    log.push(`${name} end`);
    if (fail) throw new Error(name);
  };
  const a = enqueue(task('sync', true));
  const b = enqueue(task('set'));
  await expect(a).rejects.toThrow('sync');
  await b;
  expect(log).toEqual(['sync begin', 'sync end', 'set begin', 'set end']);
});
