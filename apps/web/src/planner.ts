import { compareScore, type Progress, type School, type Solution } from 'bellwerk';
import { useEffect, useRef, useState } from 'react';
import { currentSchool, update } from './store';
import PlannerWorker from './worker?worker&inline';
import type { FromWorker, ToWorker } from './worker';

/** Big schools get more time, up to two minutes. The user can stop at any point and keep the best plan. */
const planTime = (school: School): number => Math.min(120_000, 15_000 + 60 * school.lessons.reduce((n, l) => n + l.blocks.length, 0));
/** Several searches with different luck, one for each processor core but one. The best plan wins. */
const workerCount = (): number => Math.min(6, Math.max(1, (navigator.hardwareConcurrency || 2) - 1));

export interface Planner {
  progress: Progress | undefined;
  start: (school: School, keepPlan: boolean) => void;
  stop: () => void;
}

/** Runs the planner in workers, so the page stays responsive. */
export function usePlanner(current: School | undefined): Planner {
  const workers = useRef<Worker[]>([]);
  const planned = useRef<School>(undefined);
  const [progress, setProgress] = useState<Progress>();
  const end = (): void => {
    workers.current.forEach((w) => w.terminate());
    workers.current = [];
    planned.current = undefined;
  };
  const send = (message: ToWorker): void => workers.current.forEach((w) => w.postMessage(message));
  useEffect(() => end, []);
  // After an undo the plan would belong to another school.
  useEffect(() => {
    if (!planned.current || planned.current === current) return;
    end();
    setProgress(undefined);
  }, [current]);

  return {
    progress,
    start(school, keepPlan) {
      end();
      planned.current = school;
      setProgress({ phase: 'fill', moves: 0, progress: 0, unplaced: 0, required: 0, wishes: 0 });
      const latest: (Progress | undefined)[] = [];
      const solutions: Solution[] = [];
      let running = workerCount();
      const finish = (): void => {
        end();
        setProgress(undefined);
        const [best] = solutions.sort(compareScore);
        if (best && currentSchool() === school) update((s) => ({ ...s, plan: best.plan }));
      };
      const seed = Math.floor(Math.random() * 1e9);
      workers.current = Array.from({ length: running }, (_, i) => {
        const w = new PlannerWorker();
        w.onmessage = (e: MessageEvent<FromWorker>) => {
          if (e.data.type === 'progress') {
            latest[i] = e.data.progress;
            const known = latest.filter((p) => p !== undefined);
            setProgress({ ...[...known].sort(compareScore)[0]!, progress: Math.max(...known.map((p) => p.progress)) });
            return;
          }
          const { solution } = e.data;
          solutions.push(solution);
          running--;
          const perfect = !solution.unplaced && !solution.required && !solution.wishes;
          if (perfect || !running) finish();
        };
        w.onerror = () => {
          running--;
          if (!running) finish();
        };
        return w;
      });
      workers.current.forEach((w, i) => w.postMessage({ type: 'start', school, keepPlan, timeMs: planTime(school), seed: seed + i } satisfies ToWorker));
    },
    stop: () => send({ type: 'stop' }),
  };
}
