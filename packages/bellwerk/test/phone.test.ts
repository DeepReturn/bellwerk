import { describe, expect, it } from 'vitest';
import { exportPhoneHtml, locales, phoneData, type School } from '../src/index.js';
import { at, tiny } from './helpers.js';

/** Monday 2027-01-04, when most of the changes below happen. */
const now = new Date(2027, 0, 4, 7);
const monday = '2027-01-04';

function school(): School {
  const s = tiny([{}, { teacherIds: ['t2'], audience: [{ classId: 'a', groupId: 'fr' }] }, { teacherIds: ['t2'], audience: [{ classId: 'a' }, { classId: 'b' }] }]);
  s.plan = [at('l1', 0, 0, 0, 'r1'), at('l2', 0, 1, 0, 'r1'), at('l3', 0, 2, 0, 'r2')];
  s.teachers[0]!.email = 'private@school.example';
  s.teachers[0]!.target = 1234;
  s.absences = [{ id: 'x', kind: 'teacher', refId: 't1', from: monday, to: monday, reason: 'Operation' }];
  return s;
}

describe('the page for phones', () => {
  it('tells what is different on a date', () => {
    const s = school();
    expect(phoneData(s, { now }).changes).toEqual({ [monday]: [{ lesson: 0, kinds: ['open'], teachers: [], room: 0 }] });

    s.covers = [
      { date: monday, lessonId: 'l1', block: 0, kind: 'substitute', absentTeacherId: 't1', teacherId: 't3' },
      { date: monday, lessonId: 'l1', block: 0, kind: 'room', roomId: 'r2', note: 'Bring a pen' },
      { date: monday, lessonId: 'l2', block: 0, kind: 'cancel' },
    ];
    const data = phoneData(s, { now });
    const t3 = data.teachers.indexOf('Teacher t3');
    expect(t3).toBeGreaterThanOrEqual(0);
    expect(data.changes[monday]).toEqual([
      { lesson: 0, kinds: ['substitute', 'room'], teachers: [t3], room: 1, note: 'Bring a pen' },
      { lesson: 1, kinds: ['cancel'], teachers: [data.teachers.indexOf('Teacher t2')], room: 0 },
    ]);
    expect(data.lessons[1]!.audience).toEqual([[0, 0]]);
  });

  it('knows which classes are away', () => {
    const s = school();
    s.absences = [{ id: 'trip', kind: 'class', refId: 'a', from: monday, to: monday }];
    expect(phoneData(s, { now }).changes[monday]!.map((c) => [c.lesson, c.kinds, c.away])).toEqual([[0, ['classAway'], [0]], [1, ['classAway'], [0]], [2, ['classAway'], [0]]]);
  });

  it('covers this week and the next four, and nothing outside the term', () => {
    const s = school();
    s.absences = [{ id: 'x', kind: 'teacher', refId: 't1', from: '2026-09-01', to: '2027-12-31' }];
    const data = phoneData(s, { now: new Date(2027, 0, 6, 12) });
    expect([data.from, data.to]).toEqual([monday, '2027-02-03']);
    expect(Object.keys(data.changes)).toEqual([monday, '2027-01-11', '2027-01-18', '2027-01-25', '2027-02-01']);
    s.termEnd = '2027-01-15';
    expect(Object.keys(phoneData(s, { now }).changes)).toEqual([monday, '2027-01-11']);
  });

  it('knows the holidays', () => {
    const s = school();
    s.holidays = [{ name: 'Ski week', from: monday, to: '2027-01-08' }];
    const data = phoneData(s, { now });
    expect(data.holidays).toEqual(s.holidays);
    expect(data.changes).toEqual({});
  });

  it('hands over break duties', () => {
    const s = school();
    s.dutyPosts = [{ id: 'yard', name: 'Yard', after: 0 }];
    s.duties = [{ postId: 'yard', day: 0, teacherId: 't1' }];
    expect(phoneData(s, { now }).dutyChanges).toEqual({ [monday]: [{ duty: 0 }] });
    s.dutyCovers = [{ date: monday, postId: 'yard', absentTeacherId: 't1', teacherId: 't3' }];
    const data = phoneData(s, { now });
    expect(data.dutyChanges[monday]).toEqual([{ duty: 0, teacher: data.teachers.indexOf('Teacher t3') }]);
  });

  it('leaves out what is nobody else’s business', () => {
    const s = school();
    s.teachers.push({ id: 'unused', name: 'Not in the plan' });
    s.dutyPosts = [{ id: 'yard', name: 'Yard', after: 0 }];
    s.duties = [{ postId: 'yard', day: 0, teacherId: 't3' }];
    const html = exportPhoneHtml(s, { now });
    for (const secret of ['Operation', 'private@school.example', '1234', 'Not in the plan']) expect(html).not.toContain(secret);
    expect(html).toContain('Teacher t3');
    const less = phoneData(s, { now, teachers: false });
    expect(less).toMatchObject({ teacherPages: false, duties: [], dutyChanges: {} });
    expect(less.teachers).toEqual(['Teacher t1', 'Teacher t2']);
  });

  it('tells people with the same name apart', () => {
    const s = school();
    s.teachers[1]!.name = s.teachers[0]!.name;
    expect(phoneData(s, { now }).teachers).toEqual(['Teacher t1', 'Teacher t1 (2)']);
  });

  it('leaves out lessons without a class when teachers can’t be looked up', () => {
    const s = school();
    s.lessons.push({ id: 'meeting', subjectId: 'la', teacherIds: ['t3'], audience: [], blocks: [1] });
    s.plan.push(at('meeting', 0, 4));
    s.absences!.push({ id: 'y', kind: 'teacher', refId: 't3', from: monday, to: monday });
    expect(phoneData(s, { now }).lessons).toHaveLength(4);
    const less = phoneData(s, { now, teachers: false });
    expect(less.changes[monday]!.map((c) => c.lesson)).toEqual([0]);
    expect(exportPhoneHtml(s, { now, teachers: false })).not.toContain('Teacher t3');
  });

  it('names a colleague who steps in only once', () => {
    const s = school();
    s.lessons[0]!.teacherIds = ['t1', 't2'];
    s.covers = [{ date: monday, lessonId: 'l1', block: 0, kind: 'substitute', absentTeacherId: 't1', teacherId: 't2' }];
    expect(phoneData(s, { now }).changes[monday]![0]!.teachers).toHaveLength(1);
  });

  it('tells groups with the same name apart', () => {
    const s = school();
    s.classes[0]!.groups = [{ id: 'x', name: '1', division: 'lab' }, { id: 'y', name: '1', division: 'sport' }, { id: 'z', name: '2', division: 'lab' }];
    expect(phoneData(s, { now }).classes[0]!.groups).toEqual(['1 (lab)', '1 (sport)', '2']);
  });

  it('refuses days without a weekday', () => {
    const s = school();
    s.days = s.days.map(({ name }) => ({ name }));
    expect(() => exportPhoneHtml(s, { now })).toThrow(/weekdays/);
  });

  it('can’t be broken by names or colours', () => {
    const s = school();
    s.name = '</title><script>alert(1)</script>';
    s.classes[0]!.name = '</script><script>alert(2)</script>';
    s.subjects[0]!.color = 'red;background:url(x)';
    const html = exportPhoneHtml(s, { now });
    expect(html).not.toMatch(/<script>alert/);
    expect(html).not.toContain('url(x)');
    expect(html.match(/<\/script>/g)).toHaveLength(2);
  });

  it('has every text in every language', () => {
    for (const [language, messages] of Object.entries(locales)) {
      const html = exportPhoneHtml(school(), { now, messages, language });
      const { texts } = JSON.parse(/id="data">(.*)<\/script>/.exec(html)![1]!) as { texts: Record<string, string> };
      // Every `t.name` in the script, and the changes it looks up by kind.
      for (const key of new Set([...[...html.matchAll(/\bt\.(\w+)/g)].map((m) => m[1]!), 'day', 'week', 'cancel', 'room', 'selfStudy', 'substitute', 'open', 'classAway'])) expect(texts[key], `${language} ${key}`).toBeTruthy();
    }
  });
});
