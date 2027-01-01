import { describe, expect, it } from 'vitest';
import { checkPlan, demoSchool, Solver, solve, type School, type Solution } from '../src/index.js';
import { at, tiny } from './helpers.js';

const plan = (school: School, maxMoves = 40_000, seed = 1): Solution => {
  const solver = new Solver(school, { maxMoves, seed });
  while (!solver.run(1000));
  return solver.solution();
};

describe('planner', () => {
  it('plans the example school without clashes and with every required rule kept', () => {
    const school = demoSchool();
    const solution = plan(school, 50_000);
    const check = checkPlan({ ...school, plan: solution.plan });
    expect(check.unplaced).toEqual([]);
    expect(check.clashes).toEqual([]);
    expect(check.blocked).toEqual([]);
    expect(check.score.required).toBe(0);
  });

  it('gives the same plan for the same seed and number of moves', () => {
    const a = plan(demoSchool(), 5000, 7);
    const b = plan(demoSchool(), 5000, 7);
    expect(a.plan).toEqual(b.plan);
    expect(plan(demoSchool(), 5000, 8).plan).not.toEqual(a.plan);
  });

  it('reports the same score as the independent check', () => {
    const school = demoSchool();
    const solution = plan(school, 3000);
    const { score } = checkPlan({ ...school, plan: solution.plan });
    expect(score.unplaced).toBe(solution.unplaced);
    expect(score.required).toBeCloseTo(solution.required, 2);
    expect(score.wishes).toBeCloseTo(solution.wishes, 2);
  });

  it('fills a completely full week', () => {
    const lessons = ['t1', 't2', 't3'].flatMap((t, i) => [
      { subjectId: 'ma', teacherIds: [t], audience: [{ classId: 'a' }], blocks: Array<number>(i ? 4 : 8).fill(1) },
      { subjectId: 'de', teacherIds: [t], audience: [{ classId: 'b' }], blocks: Array<number>(i ? 4 : 8).fill(1) },
    ]);
    const solution = plan(tiny(lessons, [], 4, 4));
    expect(solution.unplaced).toBe(0);
  });

  it('never moves locked blocks', () => {
    const school = tiny([{ blocks: [1, 1, 1] }, { teacherIds: ['t2'], blocks: [1, 1] }]);
    school.plan = [{ ...at('l1', 2, 3, 1), locked: true }];
    const solution = plan(school, 2000);
    expect(solution.plan).toContainEqual({ ...at('l1', 2, 3, 1), locked: true });
    expect(solution.unplaced).toBe(0);
  });

  it('keeps an existing plan when asked to improve it', () => {
    const school = tiny([{ blocks: [1] }]);
    school.plan = [at('l1', 3, 4)];
    const solver = new Solver(school, { maxMoves: 100, keepPlan: true });
    while (!solver.run());
    expect(solver.solution().plan).toEqual(school.plan);
  });

  it('puts different groups of a division side by side, but not groups of different divisions', () => {
    const one = (g1: string, g2: string): Solution =>
      plan(tiny([{ audience: [{ classId: 'a', groupId: g1 }] }, { teacherIds: ['t2'], audience: [{ classId: 'a', groupId: g2 }] }], [], 1, 1), 500);
    expect(one('fr', 'la').unplaced).toBe(0);
    expect(one('fr', 'boys').unplaced).toBe(1);
  });

  it('lets A and B weeks share a slot, but not with a weekly lesson', () => {
    expect(plan(tiny([{ week: 'A' }, { week: 'B' }], [], 1, 1), 500).unplaced).toBe(0);
    expect(plan(tiny([{ week: 'A' }, {}], [], 1, 1), 500).unplaced).toBe(1);
  });

  it('gives each lesson its own room and respects blocked rooms', () => {
    const school = tiny([{ roomIds: ['r1', 'r2'] }, { teacherIds: ['t2'], audience: [{ classId: 'b' }], roomIds: ['r1', 'r2'] }], [], 1, 1);
    const rooms = plan(school, 500).plan.map((p) => p.roomId);
    expect(new Set(rooms)).toEqual(new Set(['r1', 'r2']));
    school.rooms[0]!.blocked = [[0, 0]];
    expect(plan(school, 500).unplaced).toBe(1);
  });

  it('uses the rooms of a single block where they differ', () => {
    const school = tiny([{ blocks: [2, 1], roomIds: ['r1'], blockRoomIds: { 0: ['r2'] } }]);
    const solution = plan(school, 500);
    expect(solution.plan.find((p) => p.block === 0)!.roomId).toBe('r2');
    expect(solution.plan.find((p) => p.block === 1)!.roomId).toBe('r1');
  });

  it('does not run a double lesson across a long break', () => {
    const school = tiny([{ blocks: [2] }], [], 1, 3);
    school.periods[0]!.breakAfter = true;
    expect(plan(school, 200).plan[0]!.period).toBe(1);
  });

  it('runs parallel lessons at the same time and gives them different rooms', () => {
    const school = tiny(
      [
        { audience: [{ classId: 'a', groupId: 'fr' }], blocks: [1, 1], roomIds: ['r1', 'r2'] },
        { teacherIds: ['t2'], audience: [{ classId: 'a', groupId: 'la' }], blocks: [1, 1], roomIds: ['r1', 'r2'] },
      ],
      [{ id: 'p', type: 'lessons.sameTime', required: true, on: { lessonIds: ['l1', 'l2'] } }],
    );
    const { plan: p } = plan(school, 500);
    for (const block of [0, 1]) {
      const [x, y] = p.filter((e) => e.block === block);
      expect([x!.day, x!.period]).toEqual([y!.day, y!.period]);
      expect(x!.roomId).not.toBe(y!.roomId);
    }
  });

  it('prefers a broken rule to a missing lesson', () => {
    // Two of the three days are blocked, so the third block can't have its own day.
    const school = tiny([{ blocks: [1, 1, 1] }], [{ id: 's', type: 'lesson.spread', required: true, params: { days: 1 } }], 3, 4);
    school.teachers[0]!.blocked = [0, 1, 2, 3].map((p) => [0, p]);
    const solution = plan(school, 3000);
    expect(solution.unplaced).toBe(0);
    expect(solution.required).toBeGreaterThan(0);
  });

  it('names the lessons that compete for a slot when something does not fit', () => {
    const solution = plan(tiny([{}, { audience: [{ classId: 'b' }] }], [], 1, 1), 500);
    expect(solution.unplacedBlocks).toHaveLength(1);
    const left = solution.unplacedBlocks[0]!;
    expect(left.rivals).toEqual([left.lessonId === 'l1' ? 'l2' : 'l1']);
  });

  it('can be stopped', async () => {
    const stop = new AbortController();
    const solution = await solve(demoSchool(), { timeMs: 60_000, signal: stop.signal, onProgress: () => stop.abort() });
    expect(solution.plan.length).toBeGreaterThan(0);
  });

  it('copes with an empty school', () => {
    expect(plan(tiny(), 100)).toMatchObject({ plan: [], unplaced: 0 });
  });
});

describe('tight schools', () => {
  /** Classes with all 25 periods filled, where every teacher also needs a day off and few gaps. Single moves nearly always break something. */
  function full(classes: number, teachers: number, doubles: number): School {
    const s = tiny([], [
      { id: 'spread', type: 'lesson.spread', required: true, params: { days: 1 } },
      { id: 'days', type: 'teacher.maxDays', required: true, params: { max: 4 } },
      { id: 'gaps', type: 'teacher.maxGaps', required: true, params: { max: 2 } },
      { id: 'full', type: 'class.noGaps', required: true, params: { max: 0 } },
    ], 5, 5);
    s.classes = Array.from({ length: classes }, (_, i) => ({ id: `c${i}`, name: `c${i}` }));
    s.teachers = Array.from({ length: teachers }, (_, i) => ({ id: `t${i}`, name: `t${i}` }));
    s.lessons = s.classes.flatMap((c, i) => Array.from({ length: 7 }, (_, k) => ({ id: `${c.id}-${k}`, subjectId: 'ma', teacherIds: [`t${(i * 2 + k) % teachers}`], audience: [{ classId: c.id }], blocks: k < doubles ? [2, 2] : k < 4 ? [1, 1, 1, 1] : [1, 1, 1] })));
    return s;
  }
  it.each([1, 2, 3])('fills a week with no room to spare, seed %i', (seed) => {
    expect(plan(full(5, 9, 0), 60_000, seed)).toMatchObject({ unplaced: 0, required: 0 });
  });
  it.each([3, 4])('fills a full week with double lessons, seed %i', (seed) => {
    expect(plan(full(8, 15, 2), 60_000, seed)).toMatchObject({ unplaced: 0, required: 0 });
  });
  it('keeps afternoons free for every teacher', () => {
    const s = full(6, 14, 0);
    s.periods = Array.from({ length: 8 }, (_, i) => ({ name: String(i + 1) }));
    for (const l of s.lessons) l.blocks = [1, 1, 1, 1, 1];
    s.rules = [
      { id: 'afternoons', type: 'teacher.maxAfternoons', required: true, params: { from: 5, max: 2 } },
      { id: 'full', type: 'class.noGaps', required: true, params: { max: 0 } },
    ];
    const solution = plan(s, 20_000, 1);
    expect(solution).toMatchObject({ unplaced: 0, required: 0 });
    for (const t of s.teachers) {
      const days = solution.plan.filter((p) => p.period >= 5 && s.lessons.find((l) => l.id === p.lessonId)!.teacherIds.includes(t.id)).map((p) => p.day);
      expect(new Set(days).size).toBeLessThanOrEqual(2);
    }
  });
});
