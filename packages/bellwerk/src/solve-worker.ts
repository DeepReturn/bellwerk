import { parentPort, workerData } from 'node:worker_threads';
import type { School } from './model.js';
import { Solver, type SolveOptions } from './solver.js';

const { school, options } = workerData as { school: School; options: SolveOptions };
const solver = new Solver(school, options);
while (!solver.run(200)) parentPort!.postMessage({ progress: solver.progress() });
parentPort!.postMessage({ solution: solver.solution() });
