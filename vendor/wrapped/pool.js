import { availableParallelism } from 'node:os';
import { Worker } from 'node:worker_threads';
import { largestFirst } from './io.js';
export async function scanCodexFiles(paths, options = {}) {
    const { paths: queue, skipped: statSkipped } = await largestFirst(paths);
    if (!queue.length)
        return { sessions: [], skipped: statSkipped };
    const workerCount = Math.min(queue.length, options.workers ?? Math.min(availableParallelism(), 8));
    if (!Number.isInteger(workerCount) || workerCount < 1)
        throw new Error('Invalid worker count');
    const sessions = [];
    let cursor = 0;
    let complete = 0;
    let skipped = statSkipped;
    const workers = [];
    try {
        await Promise.all(Array.from({ length: workerCount }, () => new Promise((resolve, reject) => {
            const worker = new Worker(new URL('./codex-worker.js', import.meta.url), {
                // Test runners and embedding hosts can supply process-only flags that
                // Worker rejects. The metadata worker needs no inherited CLI flags.
                execArgv: [],
            });
            workers.push(worker);
            const next = () => {
                if (cursor === queue.length) {
                    resolve();
                    return;
                }
                const index = cursor++;
                worker.postMessage({ index, path: queue[index] });
            };
            worker.once('error', () => reject(new Error('Codex worker failed')));
            worker.on('message', message => {
                if (message.session)
                    sessions.push(message.session);
                else
                    skipped++;
                complete++;
                options.progress?.(complete, queue.length);
                next();
            });
            next();
        })));
    }
    finally {
        await Promise.all(workers.map(worker => worker.terminate()));
    }
    return { sessions, skipped };
}
