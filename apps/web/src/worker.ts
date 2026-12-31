import { Solver, type Progress, type School, type Solution } from 'bellwerk';

export type ToWorker = { type: 'start'; school: School; timeMs: number; keepPlan: boolean; seed: number } | { type: 'stop' };
export type FromWorker = { type: 'progress'; progress: Progress } | { type: 'done'; solution: Solution };

let stopped = false;
const send = (message: FromWorker): void => postMessage(message);

addEventListener('message', (e: MessageEvent<ToWorker>) => {
  const message = e.data;
  if (message.type === 'stop') {
    stopped = true;
    return;
  }
  stopped = false;
  const solver = new Solver(message.school, message);
  const loop = (): void => {
    const finished = solver.run(100);
    send({ type: 'progress', progress: solver.progress() });
    if (finished || stopped) send({ type: 'done', solution: solver.solution() });
    else setTimeout(loop, 0);
  };
  loop();
});
