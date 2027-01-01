import { describe, expect, it } from 'vitest';
import { applyMove, checkPlan, demoSchool, describeFinding, diagnose, importUntis, locales, moveOptions, parseSchool, SchoolFormatError, schoolProblems, solve, stringifySchool } from '../src/index.js';
import { at, tiny } from './helpers.js';

describe('checkPlan', () => {
  it('finds clashes of teachers, classes and rooms', () => {
    const school = tiny([{ roomIds: ['r1'] }, { audience: [{ classId: 'b' }], roomIds: ['r1'] }]);
    school.plan = [at('l1', 0, 0, 0, 'r1'), at('l2', 0, 0, 0, 'r1')];
    expect(checkPlan(school).clashes.map((c) => [c.kind, c.id])).toEqual([['teacher', 't1'], ['room', 'r1']]);
    school.lessons[1] = { ...school.lessons[1]!, teacherIds: ['t2'], audience: [{ classId: 'a', groupId: 'fr' }] };
    school.plan[1]!.roomId = 'r2';
    expect(checkPlan(school).clashes.map((c) => [c.kind, c.id])).toEqual([['class', 'a']]);
  });

  it('finds lessons at blocked times and lessons without a place', () => {
    const school = tiny([{ blocks: [1, 1] }]);
    school.teachers[0]!.blocked = [[0, 0]];
    school.plan = [at('l1', 0, 0)];
    const check = checkPlan(school);
    expect(check.blocked).toEqual([{ kind: 'teacher', id: 't1', day: 0, period: 0, lessonId: 'l1' }]);
    expect(check.unplaced).toEqual([{ lessonId: 'l1', block: 1 }]);
  });
});

describe('weeks, breaks and dates', () => {
  const rule = (type: string) => ({ id: type, type, required: true, on: { lessonIds: ['l1', 'l2'] } });
  it('lets lessons of A and B weeks never meet', () => {
    for (const type of ['lessons.notAtSameTime', 'lessons.notOnSameDay', 'lessons.maxAtOnce']) {
      const school = tiny([{ week: 'A' }, { week: 'B' }], [rule(type)], 1, 1);
      school.plan = [at('l1', 0, 0), at('l2', 0, 0)];
      expect(checkPlan(school).broken).toEqual([]);
      school.lessons.forEach((l) => { l.week = 'B'; });
      expect(checkPlan(school).broken).toHaveLength(1);
    }
  });
  it('finds a lesson that runs over a break', () => {
    const school = tiny([{ blocks: [2] }]);
    school.periods[1]!.breakAfter = true;
    school.plan = [at('l1', 0, 1)];
    expect(checkPlan(school).acrossBreak).toEqual([{ lessonId: 'l1', day: 0, period: 1 }]);
    school.plan = [at('l1', 0, 0)];
    expect(checkPlan(school).acrossBreak).toEqual([]);
  });
  it('never calls a plan perfect when parallel lessons share people', async () => {
    const school = tiny([{}, { teacherIds: ['t2'] }], [rule('lessons.sameTime')]);
    expect(diagnose(school)).toContainEqual({ code: 'parallelClash', lessonIds: ['l1', 'l2'], id: 'a' });
    expect((await solve(school, { maxMoves: 300 })).required).toBeGreaterThan(0);
  });
  it('refuses days that don’t exist and blocked times of groups outside the week', () => {
    const school = tiny([{}]);
    school.termStart = '2027-02-31';
    school.classes[0]!.groups![0]!.blocked = [[5, 0]];
    expect(schoolProblems(school)).toEqual(['"termStart" is not a date', 'group "fr" of class "a" has a blocked time outside the week']);
  });
});

describe('files with odd contents', () => {
  const on = { lessonIds: ['l1', 'l2', 'l3', 'l4'] };
  it('gets through limits that are negative or not whole', () => {
    for (const [type, max] of [['teacher.maxInARow', -5], ['teacher.maxAfternoons', -1], ['teacher.maxAfternoons', 0.5], ['teacher.maxDays', 2.5], ['teacher.maxGaps', -3], ['class.maxPerDay', -2]] as const)
      expect(() => diagnose(tiny([{ blocks: [1, 1] }], [{ id: 'r', type, required: true, params: { max } }]))).not.toThrow();
  });
  it('is quick for a very long week', () => {
    for (const [days, periods] of [[50, 200], [50, 20]] as const) {
      const school = tiny(Array.from({ length: 16 }, () => ({})), ['lessons.sameDay', 'lessons.adjacent', 'lessons.backToBack'].map((type) => ({ id: type, type, required: true, on })), 5, periods);
      school.days = Array.from({ length: days }, (_, i) => ({ name: String(i) }));
      const from = performance.now();
      diagnose(school);
      expect(performance.now() - from).toBeLessThan(2000);
    }
  });
  it('takes any id', () => {
    const school = tiny([{ id: 'constructor' }], [{ id: 'r', type: 'lesson.endsDay', required: true, on: { blocksOf: {} } }]);
    expect(() => diagnose(school)).not.toThrow();
  });
  it('refuses a weekday that is none', () => {
    const school = tiny([{}]);
    for (const weekday of [0, 8, 1.5, '1\n9']) expect(schoolProblems({ ...school, days: [{ name: 'Monday', weekday }] })).toEqual(['"weekday" of a day is not a number from 1 to 7']);
  });
});

describe('diagnose', () => {
  const codes = (s: ReturnType<typeof tiny>): string[] => [...new Set(diagnose(s).map((f) => f.code))];

  it('has the example school in every language, with the same lessons', () => {
    const plain = demoSchool();
    for (const m of Object.values(locales)) {
      const school = demoSchool(m);
      expect(schoolProblems(school)).toEqual([]);
      expect([school.lessons, school.rules]).toEqual([plain.lessons, plain.rules]);
      expect(school.days.map((d) => d.name)).toEqual(m.weekdays.slice(0, 5));
      expect(JSON.stringify(school)).not.toMatch(/undefined|\{n\}/);
    }
    expect(demoSchool(locales.de).subjects[0]!.name).toBe('Mathematik');
  });
  it('has nothing to say about a school that works', () => expect(diagnose(demoSchool())).toEqual([]));
  it('finds a teacher with too many lessons', () => {
    const school = tiny([{ blocks: [1, 1, 1] }], [], 1, 2);
    school.classes[0]!.groups = [];
    expect(codes(school)).toEqual(['overloaded']);
  });
  it('finds two people who are never free together often enough', () => {
    const school = tiny([{ blocks: [1, 1] }], [], 1, 3);
    school.teachers[0]!.blocked = [[0, 0]];
    school.classes[0]!.blocked = [[0, 1]];
    expect(codes(school)).toEqual(['pairOverloaded']);
  });
  it('finds rooms that are needed too often', () => {
    const school = tiny([{ roomIds: ['r1'] }, { teacherIds: ['t2'], audience: [{ classId: 'b' }], roomIds: ['r1'] }], [], 1, 1);
    expect(codes(school)).toEqual(['roomsOverloaded']);
  });
  it('adds up overlapping choices of rooms', () => {
    const three = ['a', 'b', 'c'].map((c, i) => ({ teacherIds: [`t${i + 1}`], audience: [{ classId: c }], roomIds: i === 2 ? ['r1', 'r2'] : [`r${i + 1}`] }));
    const school = tiny(three, [], 1, 1);
    school.classes.push({ id: 'c', name: 'C' });
    expect(diagnose(school)).toEqual([{ code: 'roomsOverloaded', roomIds: ['r1', 'r2'], needed: 3, available: 2 }]);
  });
  it('finds a lesson that can’t start, too few days, a daily limit and a parallel clash', () => {
    const school = tiny([{ blocks: [1, 1, 1] }, { blocks: [1, 1, 1] }], [
      { id: 's', type: 'lesson.spread', required: true, params: { days: 1 } },
      { id: 'd', type: 'teacher.maxPerDay', required: true, params: { max: 2 } },
      { id: 'p', type: 'lessons.sameTime', required: true, on: { lessonIds: ['l1', 'l2'] } },
    ], 2, 6);
    school.lessons.push({ ...school.lessons[0]!, id: 'l3', teacherIds: ['t2'], blocks: [7] });
    // Teacher t1 has 6 periods in 12 free ones, but at most 2 on each of the 2 days.
    // Class a has 13 periods in 12, because its two lessons can't share a time.
    expect(codes(school).sort()).toEqual(['dailyLimit', 'noStart', 'notEnoughDays', 'overloaded', 'parallelClash']);
    school.lessons = [{ ...school.lessons[0]!, blocks: [1, 1, 1, 1, 1] }];
    expect(codes(school).sort()).toEqual(['dailyLimit', 'notEnoughDays']);
    for (const m of Object.values(locales)) for (const f of diagnose(school)) expect(describeFinding(school, f, m)).not.toMatch(/[{}]|undefined/);
  });

  const need = (type: string, params: Record<string, unknown> = {}, on?: object) => ({ id: type, type, required: true, params, ...(on ? { on } : {}) });
  it('finds a lesson without a time that keeps the rules about times', () => {
    const only = (...slots: number[][]) => tiny([{ blocks: [2] }], [need('lesson.onlyAt', { slots })]);
    expect(diagnose(only([0, 0], [0, 2]))).toEqual([{ code: 'noTime', lessonIds: ['l1'] }]);
    expect(diagnose(only([0, 0], [0, 1]))).toEqual([]);
  });
  it('finds two lessons that can’t follow each other', () => {
    const row = (day: number) => tiny([{}, {}], [need('lessons.backToBack', {}, { lessonIds: ['l1', 'l2'] }), need('lesson.onlyAt', { slots: [[day, 3]] }, { lessonIds: ['l2'] }), need('lesson.onlyAt', { slots: [[1, 2]] }, { lessonIds: ['l1'] })]);
    expect(diagnose(row(0))).toEqual([{ code: 'noTime', lessonIds: ['l1', 'l2'] }]);
    expect(diagnose(row(1))).toEqual([]);
  });
  it('finds a locked lesson in the way of another one', () => {
    const school = tiny([{}, { audience: [{ classId: 'b' }] }], [need('lesson.onlyAt', { slots: [[0, 0]] }, { lessonIds: ['l2'] })]);
    school.plan = [{ ...at('l1', 0, 0), locked: true }];
    expect(diagnose(school)).toEqual([{ code: 'noTime', lessonIds: ['l1', 'l2'] }]);
    school.plan = [at('l1', 0, 0)];
    expect(diagnose(school)).toEqual([]);
  });
  it('finds lessons that share too few possible times', () => {
    const few = (slots: number[][]) => tiny([{ blocks: [1, 1] }, { audience: [{ classId: 'b' }] }, { audience: [{ classId: 'b' }] }], [need('lesson.onlyAt', { slots }, { lessonIds: ['l1', 'l2'] })]);
    expect(diagnose(few([[0, 0], [1, 0]]))).toEqual([{ code: 'timesOverloaded', kind: 'teacher', id: 't1', lessonIds: ['l1', 'l2'], needed: 3, available: 2 }]);
    expect(diagnose(few([[0, 0], [1, 0], [2, 0]]))).toEqual([]);
  });
  it('adds up the daily limit, the number of days and blocked times', () => {
    const week = (blocks: number) => {
      const school = tiny([{ blocks: Array<number>(blocks).fill(1) }], [need('teacher.maxDays', { max: 2 }), need('teacher.maxPerDay', { max: 4 })]);
      school.teachers[0]!.blocked = [0, 1, 2, 3].flatMap((d) => [0, 1, 2].map((p): [number, number] => [d, p]));
      return school;
    };
    // 4 periods on the only full day and 3 on another one.
    expect(diagnose(week(8))).toEqual([{ code: 'weekOverloaded', kind: 'teacher', id: 't1', ruleIds: ['teacher.maxDays', 'teacher.maxPerDay'], needed: 8, available: 7 }]);
    expect(diagnose(week(7))).toEqual([]);
  });
  it('counts one block a day for lessons on different days', () => {
    const spread = (max: number) => tiny([{ blocks: [1, 1, 1] }], [need('lesson.spread', { days: 1 }), need('teacher.maxDays', { max })]);
    expect(diagnose(spread(2))).toMatchObject([{ code: 'weekOverloaded', needed: 3, available: 2 }]);
    expect(diagnose(spread(3))).toEqual([]);
  });
  it('finds afternoons, gaps and rows that leave too little space', () => {
    const full = (rule: ReturnType<typeof need>) => diagnose(tiny([{ blocks: Array<number>(9).fill(1) }], [rule], 2)).map((f) => f.code);
    expect([full(need('teacher.maxAfternoons', { from: 3, max: 0 })), full(need('teacher.maxAfternoons', { from: 3, max: 1 }))]).toEqual([['weekOverloaded'], []]);
    expect([full(need('teacher.maxInARow', { max: 1 })), full(need('teacher.maxInARow', { max: 3 }))]).toEqual([['weekOverloaded'], []]);
    const gap = (max: number) => tiny([{ blocks: [1, 1] }], [need('class.noGaps', { max }), need('lesson.onlyAt', { slots: [[0, 0], [0, 2]] })]);
    expect(diagnose(gap(0))).toMatchObject([{ code: 'weekOverloaded', needed: 2, available: 1 }]);
    expect(diagnose(gap(1))).toEqual([]);
  });
  it('finds lessons that can’t be shared out with enough on each day', () => {
    const min = (blocks: number[]) => diagnose(tiny([{ blocks }], [need('teacher.minPerDay', { min: 3 }), need('teacher.maxPerDay', { max: 4 })]));
    expect(min([1, 1, 1, 1, 1])).toEqual([{ code: 'weekMinimum', kind: 'teacher', id: 't1', ruleIds: ['teacher.minPerDay', 'teacher.maxPerDay'], needed: 5 }]);
    expect(min([1, 1, 1, 1, 1, 1])).toEqual([]);
    // A single period needs a single day, even if five are free.
    expect(diagnose(tiny([{}], [need('teacher.maxPerDay', { max: 1 })]))).toEqual([]);
  });
  it('explains the findings in every language', () => {
    const on = { kind: 'teacher' as const, id: 't1', ruleIds: [], lessonIds: ['l1'], needed: 3, available: 2 };
    for (const m of Object.values(locales))
      for (const code of ['noTime', 'timesOverloaded', 'weekOverloaded', 'weekMinimum'] as const) expect(describeFinding(tiny([{}]), { code, ...on }, m)).not.toMatch(/[{}]|undefined/);
  });
});

describe('moves', () => {
  it('moves tied lessons whose blocks have different numbers', () => {
    const school = tiny([{ blocks: [1, 1] }, { teacherIds: ['t2'], audience: [{ classId: 'b' }] }], [
      { id: 'p', type: 'lessons.sameTime', required: true, on: { lessonIds: ['l1', 'l2'], blocksOf: { l1: [1] } } },
    ]);
    school.plan = [at('l1', 0, 0), at('l1', 1, 1, 1), at('l2', 1, 1)];
    for (const [id, block] of [['l1', 1], ['l2', 0]] as const) {
      const plan = applyMove(school, id, block, moveOptions(school, id, block).find((o) => o.day === 3 && o.period === 3)!);
      expect(schoolProblems({ ...school, plan })).toEqual([]);
      expect(checkPlan({ ...school, plan }).score.required).toBe(0);
      expect(plan).toContainEqual(at('l1', 0, 0));
    }
  });
  it('says what is in the way and moves parallel lessons together', () => {
    const school = tiny(
      [{ audience: [{ classId: 'a', groupId: 'fr' }] }, { teacherIds: ['t2'], audience: [{ classId: 'a', groupId: 'la' }] }, { teacherIds: ['t3'] }],
      [{ id: 'p', type: 'lessons.sameTime', required: true, on: { lessonIds: ['l1', 'l2'] } }],
    );
    school.plan = [at('l1', 0, 0), at('l2', 0, 0), at('l3', 0, 1)];
    const options = moveOptions(school, 'l1', 0);
    expect(options.find((o) => o.day === 0 && o.period === 1)!.clashes).toEqual(['l3']);
    const free = options.find((o) => o.day === 2 && o.period === 2)!;
    expect(free.clashes).toEqual([]);
    const plan = applyMove(school, 'l1', 0, free);
    expect(plan).toHaveLength(3);
    expect(plan.filter((p) => p.day === 2 && p.period === 2).map((p) => p.lessonId).sort()).toEqual(['l1', 'l2']);
  });

  it('sees the change in rules', () => {
    const school = tiny([{ blocks: [1, 1] }], [{ id: 'g', type: 'class.noGaps', required: true }]);
    school.plan = [at('l1', 0, 0, 0), at('l1', 0, 2, 1)];
    const better = moveOptions(school, 'l1', 1).find((o) => o.day === 0 && o.period === 1)!;
    expect(better.required).toBeLessThan(0);
  });
});

describe('files', () => {
  it('survives saving and loading', () => {
    const school = demoSchool();
    expect(parseSchool(stringifySchool(school))).toEqual(school);
  });
  it('explains what is wrong with a broken file', () => {
    expect(() => parseSchool('nope')).toThrow(SchoolFormatError);
    expect(() => parseSchool('{"format":"other"}')).toThrow(/format/);
    const school = demoSchool();
    school.lessons[0]!.teacherIds = ['ghost'];
    school.plan = [at(school.lessons[1]!.id, 9, 0)];
    expect(() => parseSchool(stringifySchool(school))).toThrow(/ghost[\s\S]*outside the week/);
  });
});

describe('files from others', () => {
  const problemsAfter = (change: (s: any) => void): string[] => {
    const s = JSON.parse(stringifySchool(demoSchool()));
    change(s);
    return schoolProblems(s);
  };
  it('refuses names that are not text, which the app could not show', () => {
    expect(problemsAfter(() => {})).toEqual([]);
    for (const change of [
      (s: any) => (s.periods[0].name = { a: 1 }), (s: any) => delete s.days[0].name, (s: any) => (s.periods[0].start = 8),
      (s: any) => (s.subjects[0].name = ['x']), (s: any) => (s.subjects[0].color = {}), (s: any) => (s.teachers[0].short = {}),
      (s: any) => (s.classes.find((c: any) => c.groups).groups[0].name = {}), (s: any) => (s.termStart = {}),
      (s: any) => (s.holidays = {}), (s: any) => (s.holidays = [{ from: '2027-01-04', to: '2027-01-04' }]), (s: any) => (s.holidays = [{ name: 'x', from: '2027-01-04' }]),
      (s: any) => (s.rules[0].on = { classIds: 7 }), (s: any) => (s.absences = [{ id: 'a', kind: 7, refId: 'x', from: '2027-01-04', to: '2027-01-04' }]),
    ]) expect(problemsAfter(change)).not.toEqual([]);
  });
  it('refuses a week too long to show', () => {
    expect(problemsAfter((s) => (s.periods = Array.from({ length: 100_000 }, () => ({ name: 'x' }))))).toEqual(['there are more than 200 periods']);
  });
  it('stops at a wild number in an Untis file', () => {
    expect(() => importUntis([{ name: 'GPU001.TXT', text: '1,"7a","AB","MA","R1",1,100000' }])).toThrow(/period outside/);
    expect(() => importUntis([{ name: 'GPU002.TXT', text: '1,100000,,,"7a","AB","MA","R1"' }])).toThrow(/more than 200/);
  });
});
