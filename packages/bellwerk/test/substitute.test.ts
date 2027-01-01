import { describe, expect, it } from 'vitest';
import { freeRooms, lessonsOn, openLessons, proposeCovers, rankSubstitutes, weekOf, type School } from '../src/index.js';
import { at, tiny } from './helpers.js';

const MONDAY = '2027-01-04';

function school(): School {
  const s = tiny([
    { id: 'x', teacherIds: ['t1'], blocks: [1] },
    { id: 'y', teacherIds: ['t2'], audience: [{ classId: 'b' }], blocks: [1] },
    { id: 'z', teacherIds: ['t3'], audience: [{ classId: 'a' }], subjectId: 'de', blocks: [1] },
  ]);
  s.plan = [at('x', 0, 0, 0, 'r1'), at('y', 0, 0, 0, 'r2'), at('z', 0, 1, 0, 'r1')];
  s.absences = [{ id: 'a1', kind: 'teacher', refId: 't1', from: MONDAY, to: MONDAY }];
  return s;
}

describe('substitutions', () => {
  it('lists the lessons of an absent teacher', () => {
    expect(openLessons(school(), MONDAY).map((o) => [o.lesson.id, o.solved])).toEqual([['x', false]]);
    expect(openLessons(school(), '2027-01-05')).toEqual([]);
    expect(openLessons(school(), '2027-01-11')).toEqual([]);
  });

  it('looks at the periods of an absence', () => {
    const s = school();
    s.absences![0]!.firstPeriod = 1;
    expect(openLessons(s, MONDAY)).toEqual([]);
  });

  it('counts the first period on the first day and the last period on the last day', () => {
    const s = school();
    Object.assign(s.absences![0]!, { from: '2027-01-03', to: MONDAY, firstPeriod: 1 });
    expect(openLessons(s, MONDAY).map((o) => o.lesson.id)).toEqual(['x']);
    Object.assign(s.absences![0]!, { from: MONDAY, to: '2027-01-05' });
    expect(openLessons(s, MONDAY)).toEqual([]);
    s.absences![0] = { id: 'a', kind: 'teacher', refId: s.absences![0]!.refId, from: MONDAY, to: '2027-01-05', lastPeriod: -1 };
    expect(openLessons(s, MONDAY).map((o) => o.lesson.id)).toEqual(['x']);
    s.absences![0]!.to = MONDAY;
    expect(openLessons(s, MONDAY)).toEqual([]);
  });

  it('ranks only people who are free, with reasons', () => {
    const s = school();
    const [first, ...rest] = rankSubstitutes(s, openLessons(s, MONDAY)[0]!);
    expect(rest).toEqual([]);
    expect(first).toMatchObject({ teacherId: 't3', reasons: ['knowsClass', 'nextToLesson'] });
    s.teachers[2]!.blocked = [[0, 0]];
    expect(rankSubstitutes(s, openLessons(s, MONDAY)[0]!)).toEqual([]);
  });

  it('uses teachers whose class is away, and leaves that class alone', () => {
    const s = school();
    s.absences!.push({ id: 'a2', kind: 'class', refId: 'b', from: MONDAY, to: MONDAY });
    const candidates = rankSubstitutes(s, openLessons(s, MONDAY)[0]!);
    expect(candidates.find((c) => c.teacherId === 't2')!.reasons).toContain('released');
    s.absences!.push({ id: 'a3', kind: 'teacher', refId: 't2', from: MONDAY, to: MONDAY });
    expect(openLessons(s, MONDAY).map((o) => o.lesson.id)).toEqual(['x']);
  });

  it('shares substitutions fairly', () => {
    const s = tiny([{ id: 'x' }]);
    s.plan = [at('x', 0, 0)];
    s.absences = [{ id: 'a1', kind: 'teacher', refId: 't1', from: MONDAY, to: MONDAY }];
    const past = (date: string) => ({ date, lessonId: 'x', block: 0, kind: 'substitute' as const, absentTeacherId: 't1', teacherId: 't2' });
    s.covers = [past('2026-12-21'), past('2026-12-14')];
    expect(rankSubstitutes(s, openLessons(s, MONDAY)[0]!)[0]!.teacherId).toBe('t3');
  });

  it('never proposes one person for two lessons at once, and swaps to cover both', () => {
    // t2 can take either lesson, t3 only the one in class b.
    const s = tiny([{ id: 'x' }, { id: 'y', teacherIds: ['t4'], audience: [{ classId: 'b' }] }]);
    s.teachers.push({ id: 't4', name: 'Four' });
    s.plan = [at('x', 0, 0), at('y', 0, 0)];
    s.absences = ['t1', 't4'].map((refId) => ({ id: refId, kind: 'teacher', refId, from: MONDAY, to: MONDAY }));
    const covers = proposeCovers(s, MONDAY);
    expect(covers.map((c) => c.teacherId).sort()).toEqual(['t2', 't3']);
    s.covers = covers;
    expect(openLessons(s, MONDAY).every((o) => o.solved)).toBe(true);
    expect(proposeCovers(s, MONDAY)).toEqual([]);
  });

  it('finds another room when a room is closed', () => {
    const s = school();
    s.absences = [{ id: 'a', kind: 'room', refId: 'r1', from: MONDAY, to: MONDAY, firstPeriod: 1, lastPeriod: 1 }];
    expect(freeRooms(s, openLessons(s, MONDAY)[0]!)).toEqual(['r2']);
    expect(proposeCovers(s, MONDAY)).toEqual([{ date: MONDAY, lessonId: 'z', block: 0, kind: 'room', roomId: 'r2' }]);
  });

  it('opens a lesson again when its substitute falls ill too', () => {
    const s = school();
    s.covers = [{ date: MONDAY, lessonId: 'x', block: 0, kind: 'substitute', absentTeacherId: 't1', teacherId: 't2' }];
    expect(openLessons(s, MONDAY)[0]!.solved).toBe(true);
    s.absences!.push({ id: 'a2', kind: 'teacher', refId: 't2', from: MONDAY, to: MONDAY });
    expect(openLessons(s, MONDAY).map((o) => [o.lesson.id, o.solved])).toEqual([['x', false], ['y', false]]);
    expect(proposeCovers(s, MONDAY).map((c) => c.lessonId)).toContain('x');
  });

  it('leaves the teacher alone when a class works by itself and only the room is missing', () => {
    const s = school();
    s.rooms = ['r1', 'r2', 'r3', 'r4'].map((id) => ({ id, name: id }));
    s.lessons[0]!.blockRoomIds = { 0: ['r1', 'r4'] };
    s.covers = [{ date: MONDAY, lessonId: 'x', block: 0, kind: 'selfStudy' }];
    s.absences!.push({ id: 'a2', kind: 'room', refId: 'r1', from: MONDAY, to: MONDAY, lastPeriod: 0 });
    expect(proposeCovers(s, MONDAY)).toEqual([{ date: MONDAY, lessonId: 'x', block: 0, kind: 'room', roomId: 'r4' }]);
  });

  it('knows A and B weeks', () => {
    const s = tiny([{ id: 'x', week: 'B' }]);
    s.plan = [at('x', 0, 0)];
    s.weekAStart = '2027-01-06';
    expect([MONDAY, '2027-01-11', '2026-12-28', '2027-01-18'].map((d) => weekOf(s, d))).toEqual(['A', 'B', 'B', 'A']);
    expect(lessonsOn(s, MONDAY)).toEqual([]);
    expect(lessonsOn(s, '2027-01-11')).toHaveLength(1);
  });

  it('has no lessons on holidays and keeps A and B weeks in step', () => {
    const s = school();
    s.weekAStart = MONDAY;
    s.absences = [{ id: 'a', kind: 'teacher', refId: 't1', from: MONDAY, to: '2027-01-25' }];
    s.holidays = [{ name: 'Ski week', from: '2027-01-11', to: '2027-01-18' }];
    expect(['2027-01-11', '2027-01-18'].flatMap((d) => [...lessonsOn(s, d), ...openLessons(s, d), ...proposeCovers(s, d)])).toEqual([]);
    for (const d of [MONDAY, '2027-01-25']) expect(openLessons(s, d).length).toBeGreaterThan(0);
    expect(weekOf(s, '2027-01-25')).toBe('B');
  });
});
