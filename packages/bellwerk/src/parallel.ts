import { Worker } from 'node:worker_threads';
import type { School } from './model.js';
import { compareScore, type Progress, type Solution, type SolveOptions } from './solver.js';

/**
 * Runs several searches with different seeds at once and returns the best plan.
 * For Node.js only, so it is not part of the library that browsers load.
 */
export function solveParallel(school: School, options: SolveOptions & { onProgress?: (p: Progress) => void }, threads: number): Promise<Solution> {
  const { onProgress, ...plain } = options;
  return new Promise((resolve, reject) => {
    const workers: Worker[] = [];
    const latest: (Progress | undefined)[] = [];
    const solutions: Solution[] = [];
    const end = (): void => workers.forEach((w) => void w.terminate());
    for (let i = 0; i < threads; i++) {
      const w = new Worker(new URL('./solve-worker.js', import.meta.url), { workerData: { school, options: { ...plain, seed: (options.seed ?? 1) + i } } });
      workers.push(w);
      w.on('error', (e) => {
        end();
        reject(e);
      });
      w.on('message', (message: { progress?: Progress; solution?: Solution }) => {
        if (message.progress) {
          latest[i] = message.progress;
          onProgress?.(latest.filter((p) => p !== undefined).sort(compareScore)[0]!);
        }
        const { solution } = message;
        if (!solution) return;
        solutions[i] = solution;
        const done = solutions.filter(Boolean);
        // With a fixed number of moves the result has to be the same every time, so wait for all.
        const perfect = options.maxMoves === undefined && !solution.unplaced && !solution.required && !solution.wishes;
        if (!perfect && done.length < threads) return;
        end();
        resolve(done.sort(compareScore)[0]!);
      });
    }
  });
}
