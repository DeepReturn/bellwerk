import { describe, expect, it } from 'vitest';
import {
  coverRows, demoSchool, dutyCandidates, dutyDays, dutyProblems, exportDutiesHtml, exportHtml, exportIcs, locales, openDuties, proposeDuties, proposeDutyCovers,
  schoolProblems, solve, workloadCsv, workloads, type School,
} from '../src/index.js';
import { at, tiny } from './helpers.js';

const MONDAY = '2027-01-04';

/** Monday: t1 teaches 1 and 2, t2 teaches 2 and 3, t3 teaches 5. */
function school(): School {
  const s = tiny([
    { id: 'x', teacherIds: ['t1'], blocks: [2] },
    { id: 'y', teacherIds: ['t2'], audience: [{ classId: 'b' }], blocks: [2] },
    { id: 'z', teacherIds: ['t3'], blocks: [1] },
  ]);
  s.plan = [at('x', 0, 0), at('y', 0, 1), at('z', 0, 4)];
  s.dutyPosts = [{ id: 'yard', name: 'Yard', after: 1 }];
  return s;
}

describe('break duty', () => {
  it('offers only teachers who are at school, and prefers those with a free side', () => {
    const s = school();
    expect(dutyDays(s, s.dutyPosts![0]!)).toEqual([0]);
    expect(dutyCandidates(s, s.dutyPosts![0]!, 0).map((c) => c.teacherId)).toEqual(['t1', 't2']);
    s.teachers[0]!.maxDuties = 0;
    expect(dutyCandidates(s, s.dutyPosts![0]!, 0).map((c) => c.teacherId)).toEqual(['t2']);
    s.teachers[1]!.blocked = [[0, 1], [0, 2]];
    expect(dutyCandidates(s, s.dutyPosts![0]!, 0)).toEqual([]);
  });

  it('leaves a place open instead of sending someone twice', () => {
    const s = school();
    s.dutyPosts!.push({ id: 'hall', name: 'Hall', after: 1, people: 2 });
    s.duties = proposeDuties(s);
    expect(s.duties).toHaveLength(2);
    expect(new Set(s.duties.map((d) => d.teacherId)).size).toBe(2);
    expect(dutyProblems(s)).toEqual([expect.objectContaining({ code: 'open', missing: 1 })]);
  });

  it('moves someone to another duty when that is the only way to fill all', () => {
    const s = school();
    // Only t1 can be at the gate, so t2 has to take the yard.
    s.teachers[1]!.maxDuties = 1;
    s.teachers[0]!.maxDuties = 1;
    s.dutyPosts = [{ id: 'yard', name: 'Yard', after: 1 }, { id: 'early', name: 'Gate', after: -1 }];
    s.duties = proposeDuties(s);
    expect(s.duties).toEqual(expect.arrayContaining([{ postId: 'early', day: 0, teacherId: 't1' }, { postId: 'yard', day: 0, teacherId: 't2' }]));
  });

  it('keeps what is there and reports what no longer fits', () => {
    const s = school();
    s.duties = [{ postId: 'yard', day: 0, teacherId: 't3' }];
    expect(proposeDuties(s)).toEqual(s.duties);
    expect(dutyProblems(s)).toEqual([{ code: 'notThere', postId: 'yard', day: 0, teacherId: 't3' }]);
    s.duties = [{ postId: 'yard', day: 0, teacherId: 't1' }];
    s.teachers[0]!.maxDuties = 0;
    expect(dutyProblems(s)).toEqual([{ code: 'tooMany', teacherId: 't1', duties: 1 }]);
  });

  it('shares duties out by teaching load', async () => {
    const s = demoSchool();
    s.plan = (await solve(s, { maxMoves: 30_000 })).plan;
    s.duties = proposeDuties(s);
    expect(dutyProblems(s)).toEqual([]);
    expect(s.duties).toHaveLength(19);
    expect(Math.max(...workloads(s).map((w) => w.duties))).toBeLessThanOrEqual(2);
    expect(schoolProblems(JSON.parse(JSON.stringify(s)))).toEqual([]);
  });

  it('finds someone when a teacher is absent, and prints it', () => {
    const s = school();
    s.duties = [{ postId: 'yard', day: 0, teacherId: 't1' }];
    s.absences = [{ id: 'a', kind: 'teacher', refId: 't1', from: MONDAY, to: MONDAY }];
    expect(openDuties(s, MONDAY)).toHaveLength(1);
    expect(coverRows(s, MONDAY).at(-1)).toMatchObject({ subject: 'Break duty', open: true, absent: 'Teacher t1' });
    s.dutyCovers = proposeDutyCovers(s, MONDAY);
    expect(s.dutyCovers).toEqual([{ date: MONDAY, postId: 'yard', absentTeacherId: 't1', teacherId: 't2' }]);
    expect(proposeDutyCovers(s, MONDAY)).toEqual([]);
    expect(coverRows(s, MONDAY).at(-1)).toMatchObject({ open: false, instead: 'Teacher t2', room: 'Yard' });
    expect(openDuties(s, '2027-01-05')).toEqual([]);

    // t2 falls ill as well, and then t3 is not there in this week.
    const ill: School = { ...s, absences: [...s.absences, { id: 'b', kind: 'teacher', refId: 't2', from: MONDAY, to: MONDAY }] };
    ill.plan = [...s.plan.filter((p) => p.lessonId !== 'z'), at('z', 0, 2)];
    expect(proposeDutyCovers(ill, MONDAY).map((c) => c.teacherId)).toEqual(['t3']);
    ill.weekAStart = MONDAY;
    ill.lessons = s.lessons.map((l) => (l.id === 'z' ? { ...l, week: 'B' } : l));
    expect(proposeDutyCovers(ill, MONDAY)).toEqual([]);

    s.periods = s.periods.map((p, i) => ({ ...p, start: `0${i + 1}:00`, end: `0${i + 1}:45` }));
    s.termStart = MONDAY;
    s.termEnd = '2027-01-11';
    const now = new Date(0);
    expect(exportIcs(s, { teacherId: 't2', now }).match(/SUMMARY:Yard/g)).toHaveLength(1);
    expect(exportIcs(s, { teacherId: 't1', now })).toMatch(/DTSTART:20270111T024500\r\nDTEND:20270111T030000\r\nSUMMARY:Yard/);
    expect(exportIcs(s, { teacherId: 't1', now })).not.toContain('20270104T024500');
    expect(exportIcs({ ...s, holidays: [{ name: 'Day off', from: '2027-01-11', to: '2027-01-11' }] }, { teacherId: 't1', now })).not.toContain('SUMMARY:Yard');
    for (const messages of Object.values(locales)) {
      expect(exportDutiesHtml(s, { messages })).toContain('02:45–03:00');
      expect(exportHtml(s, { messages })).toContain(messages.words.duties);
    }
  });

  it('refuses broken files', () => {
    const s = school();
    s.duties = [{ postId: 'nowhere', day: 0, teacherId: 't1' }];
    s.dutyPosts![0]!.after = 17;
    expect(schoolProblems(s)).toHaveLength(2);
  });
});

describe('workload', () => {
  it('counts periods, targets, gaps and substitutions', () => {
    const s = school();
    s.lessons[2]!.week = 'A';
    s.lessons.push({ ...s.lessons[2]!, id: 'q', week: 'B' }, { ...s.lessons[0]!, id: 'late', blocks: [1] });
    s.plan.push(at('q', 0, 0), at('late', 0, 4));
    s.teachers[0]!.target = 4;
    s.covers = [{ date: MONDAY, lessonId: 'x', block: 0, kind: 'substitute', absentTeacherId: 't1', teacherId: 't3' }];
    const [t1, , t3] = workloads(s);
    expect(t1).toMatchObject({ periods: 3, target: 4, difference: -1, gaps: 2, days: 1, covered: 0, missed: 2 });
    expect(t3).toMatchObject({ periods: 1, gaps: 0, covered: 2 });
    expect(workloadCsv(s).split('\r\n')[1]).toBe('Teacher t1;3;4;-1;1;2;0;0;2');
  });
});
