import { describe, expect, it } from 'vitest';
import { applyMove, checkPlan, demoSchool, describeFinding, diagnose, importUntis, locales, moveOptions, parseSchool, SchoolFormatError, schoolProblems, stringifySchool } from '../src/index.js';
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
    expect(codes(school).sort()).toEqual(['dailyLimit', 'noStart', 'notEnoughDays', 'parallelClash']);
    school.lessons = [{ ...school.lessons[0]!, blocks: [1, 1, 1, 1, 1] }];
    expect(codes(school).sort()).toEqual(['dailyLimit', 'notEnoughDays']);
    for (const m of Object.values(locales)) for (const f of diagnose(school)) expect(describeFinding(school, f, m)).not.toMatch(/[{}]|undefined/);
  });
});

describe('moves', () => {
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
