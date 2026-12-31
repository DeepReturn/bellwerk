import type { Progress, School } from 'bellwerk';
import { useEffect, useRef, useState } from 'react';
import { update } from './store';
import PlannerWorker from './worker?worker&inline';
import type { FromWorker, ToWorker } from './worker';

/** Big schools get more time, up to two minutes. The user can stop at any point and keep the best plan. */
const planTime = (school: School): number => Math.min(120_000, 15_000 + 60 * school.lessons.reduce((n, l) => n + l.blocks.length, 0));

export interface Planner {
  progress: Progress | undefined;
  start: (school: School, keepPlan: boolean) => void;
  stop: () => void;
}

/** Runs the planner in a worker, so the page stays responsive. */
export function usePlanner(): Planner {
  const worker = useRef<Worker | undefined>(undefined);
  const [progress, setProgress] = useState<Progress>();
  const end = (): void => {
    worker.current?.terminate();
    worker.current = undefined;
    setProgress(undefined);
  };
  useEffect(() => () => worker.current?.terminate(), []);

  return {
    progress,
    start(school, keepPlan) {
      worker.current?.terminate();
      const w = new PlannerWorker();
      worker.current = w;
      setProgress({ phase: 'fill', moves: 0, progress: 0, unplaced: 0, required: 0, wishes: 0 });
      w.onmessage = (e: MessageEvent<FromWorker>) => {
        if (e.data.type === 'progress') setProgress(e.data.progress);
        else {
          const { plan } = e.data.solution;
          update((s) => ({ ...s, plan }));
          end();
        }
      };
      w.onerror = end;
      const message: ToWorker = { type: 'start', school, keepPlan, timeMs: planTime(school), seed: Math.floor(Math.random() * 1e9) };
      w.postMessage(message);
    },
    stop() {
      const message: ToWorker = { type: 'stop' };
      worker.current?.postMessage(message);
    },
  };
}
