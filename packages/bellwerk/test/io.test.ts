import { describe, expect, it } from 'vitest';
import {
  checkPlan, decodeText, demoSchool, formatBlocks, exportCoversHtml, exportGpu001, exportHtml, exportIcs, importFet, importLessonCsv, importUntis, lessonTemplate, locales,
  parseBlocks, parseCsv, planCsv, schoolProblems, showDate, Solver, type School,
} from '../src/index.js';
import { at, tiny } from './helpers.js';

const planned = (): School => {
  const school = demoSchool();
  const solver = new Solver(school, { maxMoves: 60_000 });
  while (!solver.run(1000));
  return { ...school, plan: solver.solution().plan };
};

describe('lesson tables', () => {
  it('reads the template', () => {
    const { school, notes } = importLessonCsv(lessonTemplate());
    expect(notes).toEqual([]);
    expect(schoolProblems(school)).toEqual([]);
    expect(school.classes.map((c) => c.name)).toEqual(['7a', '7b']);
    expect(school.lessons[0]).toMatchObject({ blocks: [2, 1, 1], roomIds: ['r-r101'] });
    expect(school.classes[0]!.groups!.map((g) => g.name)).toEqual(['French', 'Latin']);
    expect(school.lessons[3]).toMatchObject({ week: 'A', audience: [{ classId: 'c-7a' }, { classId: 'c-7b' }] });
  });
  it('writes and reads the template in every language', () => {
    for (const m of Object.values(locales)) {
      const { school, notes } = importLessonCsv(lessonTemplate(m), undefined, m);
      expect(notes).toEqual([]);
      expect(schoolProblems(school)).toEqual([]);
      expect(school.subjects.map((s) => s.name)).toEqual(['mathematics', 'french', 'latin', 'choir'].map((s) => m.demo.subjects[s]));
      expect(school.classes[0]!.groups).toHaveLength(2);
      expect(school.teachers).toHaveLength(4);
      expect(school.lessons[0]).toMatchObject({ blocks: [2, 1, 1], roomIds: ['r-r101'] });
      expect(school.lessons[3]).toMatchObject({ week: 'A', roomIds: [school.rooms[1]!.id] });
    }
    expect(lessonTemplate().split('\r\n')[0]).toBe('class;group;subject;teacher;periods;room;week');
  });
  it('speaks the language of the user', () => {
    const de = locales.de!;
    expect(importLessonCsv('Klasse;Fach;Lehrperson;Lektionen\n1a;Sport;Müller;viele\n', undefined, de).notes[0]!.what).toBe('Zeile 2: Fach oder Anzahl Lektionen fehlt');
    expect(importLessonCsv('Klasse;Fach;Lehrperson;Lektionen\n\n1a;Sport;Müller;2\n;;;\n1a;Sport;Müller;viele\n', undefined, de).notes[0]!.what).toBe('Zeile 5: Fach oder Anzahl Lektionen fehlt');
    const weeks = importLessonCsv('Class;Subject;Teacher;Periods;Week\n1a;A;X;1;Week A\n1a;B;X;1;B week\n1a;C;X;1;a\n1a;D;X;1;\n\n1a;E;X;1;both\n1a;F;X;1;A/B\n');
    expect(weeks.school.lessons.map((l) => l.week)).toEqual(['A', 'B', 'A', undefined, undefined, undefined]);
    expect(weeks.notes.map((n) => [n.level, n.what])).toEqual([['changed', 'row 7: week "both" is neither A nor B, the lesson takes place every week'], ['changed', 'row 8: week "A/B" is neither A nor B, the lesson takes place every week']]);
    expect(() => importLessonCsv('Klasse;Fach\n1;2', undefined, de)).toThrow('In der Tabelle fehlen diese Spalten: Lehrperson, Lektionen');
    expect(() => importUntis([], de)).toThrow('Es braucht GPU002.TXT');
    expect(importUntis([{ name: 'GPU002.TXT', text: '7,0,,,"7a","AB","MA","R1"' }], de).notes[0]!.what).toBe('Unterricht 7 ohne Lektionen');
    expect(() => importFet('<x></x>', de)).toThrow('Das ist keine FET-Datei');
    expect(planCsv(tiny([{}]), de)).toBe('Tag;Lektion;Klasse;Fach;Lehrperson;Zimmer;Woche\r\n');
    expect(planCsv(tiny([{}]))).toBe('day;period;class;subject;teacher;room;week\r\n');
  });
  it('reads German headings and reports rows it can’t use', () => {
    const { school, notes } = importLessonCsv('Klasse;Fach;Lehrperson;Lektionen\n1a;Mathe;Müller;3\n1a;Sport;Müller;viele\n');
    expect(school.lessons).toHaveLength(1);
    expect(notes[0]!.what).toContain('row 3');
    expect(() => importLessonCsv('a;b\n1;2')).toThrow(/class, subject, teacher, periods/);
  });
  it('reads quotes, separators and old encodings', () => {
    expect(parseCsv('a,"b, ""c"""\r\n1,"2\n3"\n')).toEqual([['a', 'b, "c"'], ['1', '2\n3']]);
    expect(decodeText(new Uint8Array([0x4d, 0xfc, 0x6c]))).toBe('Mül');
    expect([parseBlocks('3'), parseBlocks('2+1'), parseBlocks('0'), parseBlocks('x')]).toEqual([[1, 1, 1], [2, 1], undefined, undefined]);
    expect([parseBlocks('1x2'), parseBlocks('2 × 2 + 1'), parseBlocks('3,0'), parseBlocks('1,5'), parseBlocks('61'), parseBlocks('2+')]).toEqual([[2], [2, 2, 1], [1, 1, 1], undefined, undefined, undefined]);
    for (const blocks of [[2], [1], [1, 1], [2, 1, 1], [3, 3]]) expect(parseBlocks(formatBlocks(blocks))).toEqual(blocks);
  });
  it('defuses cells that a spreadsheet would run as a formula', () => {
    const school = tiny([{}]);
    school.teachers[0]!.name = '=HYPERLINK("http://x")';
    school.plan = [at('l1', 0, 0)];
    expect(planCsv(school)).toContain(`"'=HYPERLINK(""http://x"")"`);
  });
});

const FET = `<?xml version="1.0" encoding="UTF-8"?>
<fet version="6.8.5"><Institution_Name>Test &amp; Co</Institution_Name>
<Days_List><Number_of_Days>2</Number_of_Days><Day><Name>Mo</Name></Day><Day><Name>Tu</Name></Day></Days_List>
<Hours_List><Number_of_Hours>3</Number_of_Hours><Hour><Name>08:00</Name></Hour><Hour><Name>09:00</Name></Hour><Hour><Name>10:00</Name></Hour></Hours_List>
<Subjects_List><Subject><Name>Maths</Name></Subject><Subject><Name>PE</Name></Subject></Subjects_List>
<Teachers_List><Teacher><Name>Ann</Name></Teacher><Teacher><Name>Bob</Name></Teacher></Teachers_List>
<Students_List><Year><Name>1</Name><Group><Name>1a</Name><Subgroup><Name>1a boys</Name></Subgroup><Subgroup><Name>1a girls</Name></Subgroup></Group><Group><Name>1b</Name></Group></Year></Students_List>
<Rooms_List><Room><Name>R1</Name><Capacity>30000</Capacity></Room><Room><Name>Gym</Name><Capacity>40</Capacity></Room></Rooms_List>
<Activities_List>
<Activity><Teacher>Ann</Teacher><Subject>Maths</Subject><Students>1a</Students><Duration>1</Duration><Total_Duration>2</Total_Duration><Id>1</Id><Activity_Group_Id>1</Activity_Group_Id><Active>true</Active></Activity>
<Activity><Teacher>Ann</Teacher><Subject>Maths</Subject><Students>1a</Students><Duration>1</Duration><Total_Duration>2</Total_Duration><Id>2</Id><Activity_Group_Id>1</Activity_Group_Id><Active>true</Active></Activity>
<Activity><Teacher>Ann</Teacher><Subject>PE</Subject><Students>1a boys</Students><Duration>1</Duration><Id>3</Id><Activity_Group_Id>0</Activity_Group_Id><Active>true</Active></Activity>
<Activity><Teacher>Bob</Teacher><Subject>PE</Subject><Students>1a girls</Students><Duration>1</Duration><Id>4</Id><Activity_Group_Id>0</Activity_Group_Id><Active>true</Active></Activity>
<Activity><Teacher>Bob</Teacher><Subject>PE</Subject><Students>1b</Students><Duration>1</Duration><Id>5</Id><Activity_Group_Id>0</Activity_Group_Id><Active>false</Active></Activity>
</Activities_List>
<Time_Constraints_List>
<ConstraintBasicCompulsoryTime><Weight_Percentage>100</Weight_Percentage></ConstraintBasicCompulsoryTime>
<ConstraintMinDaysBetweenActivities><Weight_Percentage>95</Weight_Percentage><Activity_Id>1</Activity_Id><Activity_Id>2</Activity_Id><MinDays>1</MinDays><Active>true</Active></ConstraintMinDaysBetweenActivities>
<ConstraintActivitiesSameStartingTime><Weight_Percentage>100</Weight_Percentage><Activity_Id>3</Activity_Id><Activity_Id>4</Activity_Id></ConstraintActivitiesSameStartingTime>
<ConstraintTeacherNotAvailableTimes><Weight_Percentage>100</Weight_Percentage><Teacher>Bob</Teacher><Not_Available_Time><Day>Mo</Day><Hour>08:00</Hour></Not_Available_Time></ConstraintTeacherNotAvailableTimes>
<ConstraintActivityPreferredStartingTime><Weight_Percentage>100</Weight_Percentage><Activity_Id>1</Activity_Id><Preferred_Day>Tu</Preferred_Day><Preferred_Hour>10:00</Preferred_Hour><Permanently_Locked>true</Permanently_Locked></ConstraintActivityPreferredStartingTime>
<ConstraintTeachersMaxGapsPerWeek><Weight_Percentage>100</Weight_Percentage><Max_Gaps>1</Max_Gaps></ConstraintTeachersMaxGapsPerWeek>
<ConstraintSomethingNew><Weight_Percentage>100</Weight_Percentage></ConstraintSomethingNew>
</Time_Constraints_List>
<Space_Constraints_List><ConstraintActivityPreferredRoom><Weight_Percentage>100</Weight_Percentage><Activity_Id>2</Activity_Id><Room>Gym</Room></ConstraintActivityPreferredRoom></Space_Constraints_List>
</fet>`;

describe('FET files', () => {
  it('reads people, groups, lessons, rules and locked times', () => {
    const { school, notes } = importFet(FET);
    expect(schoolProblems(school)).toEqual([]);
    expect(school.name).toBe('Test & Co');
    expect(school.classes.map((c) => c.name)).toEqual(['1a', '1b']);
    expect(school.lessons.map((l) => l.blocks)).toEqual([[1, 1], [1], [1]]);
    expect(school.lessons[1]!.audience[0]!.groupId).toBeDefined();
    expect(school.teachers[1]!.blocked).toEqual([[0, 0]]);
    expect(school.lessons[0]!.blockRoomIds).toEqual({ 0: [], 1: ['r-gym'] });
    expect(school.plan).toEqual([{ lessonId: 'l1', block: 0, day: 1, period: 2, locked: true }]);
    expect(school.rules.map((r) => [r.type, !!r.required])).toEqual([['lesson.spread', false], ['teacher.maxGaps', true], ['lessons.sameTime', true]]);
    expect(notes).toEqual([{ level: 'skipped', what: 'SomethingNew', count: 1 }]);
  });
  it('knows the weekdays by name, keeps the rooms of a finished plan and puts home rooms last', () => {
    const room = (name: string, inner: string, r: string): string => `<Constraint${name}><Weight_Percentage>100</Weight_Percentage>${inner}<Room>${r}</Room></Constraint${name}>`;
    const extra = room('StudentsSetHomeRoom', '<Students>1a boys</Students>', 'R1') + room('SubjectPreferredRoom', '<Subject>PE</Subject>', 'Gym') + room('ActivityPreferredRoom', '<Activity_Id>1</Activity_Id>', 'R1');
    const days = (x: string): number[] => importFet(x).school.days.map((d) => d.weekday!);
    const { school } = importFet(FET.replace('<Space_Constraints_List>', `<Space_Constraints_List>${extra}`));
    expect(school.plan[0]).toMatchObject({ lessonId: 'l1', roomId: 'r-r1' });
    expect(school.lessons[1]!.roomIds).toEqual(['r-gym']);
    expect(days(FET.replaceAll('>Mo<', '>Sunday<').replaceAll('>Tu<', '>Thu<'))).toEqual([7, 4]);
    expect(days(FET.replaceAll('>Mo<', '>Do.<').replaceAll('>Tu<', '>Freitag<'))).toEqual([4, 5]);
    // A subject called "   " is not the same as any subject.
    const spaces = FET.replaceAll('>PE<', '>   <').replace('<ConstraintSomethingNew>', '<ConstraintActivitiesPreferredTimeSlots><Weight_Percentage>100</Weight_Percentage><Subject>   </Subject><Preferred_Time_Slot><Preferred_Day>Mo</Preferred_Day><Preferred_Hour>10:00</Preferred_Hour></Preferred_Time_Slot></ConstraintActivitiesPreferredTimeSlots><ConstraintSomethingNew>');
    expect(importFet(spaces).school.rules.filter((r) => r.type === 'lesson.onlyAt').map((r) => r.on)).toEqual([{ lessonIds: ['l3', 'l4'] }]);
    expect(days(FET.replaceAll('>Mo<', '>Day 1<').replaceAll('>Tu<', '>Day 2<'))).toEqual([1, 2]);
  });
  it('gives a school that can be planned', () => {
    const { school } = importFet(FET);
    const solver = new Solver(school, { maxMoves: 2000 });
    while (!solver.run());
    expect(solver.solution()).toMatchObject({ unplaced: 0, required: 0 });
  });
  it('reads rules about single blocks and whole years', () => {
    const c = (name: string, inner: string): string => `<Constraint${name}><Weight_Percentage>100</Weight_Percentage>${inner}</Constraint${name}>`;
    const id = (...ids: number[]): string => ids.map((i) => `<Activity_Id>${i}</Activity_Id>`).join('');
    const pair = '<First_Activity_Id>4</First_Activity_Id><Second_Activity_Id>1</Second_Activity_Id>';
    const slot = (day: string, hour: string): string => `<Selected_Time_Slot><Selected_Day>${day}</Selected_Day><Selected_Hour>${hour}</Selected_Hour></Selected_Time_Slot>`;
    const everything = ['Mo', 'Tu'].flatMap((d) => ['08:00', '09:00', '10:00'].map((h) => slot(d, h))).join('');
    const extra = [
      c('ActivitiesSameStartingTime', id(2, 3)),
      c('ActivitiesSameStartingDay', id(1, 4)),
      c('TwoActivitiesConsecutive', pair),
      c('TwoActivitiesGrouped', pair),
      c('ActivityEndsStudentsDay', id(2)),
      c('ActivitiesEndStudentsDay', '<Teacher></Teacher><Students></Students><Subject>PE</Subject><Activity_Tag></Activity_Tag>'),
      c('MinDaysBetweenActivities', `${id(1, 4)}<MinDays>2</MinDays>`),
      c('ActivitiesOccupyMaxTimeSlotsFromSelection', `${id(1, 3, 4)}${slot('Mo', '08:00')}<Max_Number_of_Occupied_Time_Slots>0</Max_Number_of_Occupied_Time_Slots>`),
      c('ActivitiesMaxSimultaneousInSelectedTimeSlots', `${id(1, 2, 3)}${everything}<Max_Number_of_Simultaneous_Activities>2</Max_Number_of_Simultaneous_Activities>`),
      c('TeachersMaxGapsPerDay', '<Max_Gaps>0</Max_Gaps>'),
      c('TeacherMinDaysPerWeek', '<Teacher_Name>Ann</Teacher_Name><Minimum_Days_Per_Week>2</Minimum_Days_Per_Week>'),
      c('TeacherIntervalMaxDaysPerWeek', '<Teacher_Name>Ann</Teacher_Name><Interval_Start_Hour>10:00</Interval_Start_Hour><Interval_End_Hour></Interval_End_Hour><Max_Days_Per_Week>1</Max_Days_Per_Week>'),
      c('TeacherIntervalMaxDaysPerWeek', '<Teacher_Name>Ann</Teacher_Name><Interval_Start_Hour>08:00</Interval_Start_Hour><Interval_End_Hour>10:00</Interval_End_Hour><Max_Days_Per_Week>1</Max_Days_Per_Week>'),
      c('StudentsSetMaxHoursDaily', '<Students>1</Students><Maximum_Hours_Daily>2</Maximum_Hours_Daily>'),
      c('StudentsSetNotAvailableTimes', '<Students>1</Students><Not_Available_Time><Day>Tu</Day><Hour>08:00</Hour></Not_Available_Time>'),
    ].join('');
    const { school, notes } = importFet(FET.replace('<ConstraintSomethingNew>', `${extra}<ConstraintSomethingNew>`));
    expect(schoolProblems(school)).toEqual([]);
    // An interval that ends before the last period is no afternoon.
    expect(notes.map((n) => n.what).sort()).toEqual(['SomethingNew', 'TeacherIntervalMaxDaysPerWeek']);
    const rule = (type: string) => school.rules.filter((r) => r.type === type).map((r) => [r.on, r.params]);
    expect(rule('lessons.sameTime')).toContainEqual([{ lessonIds: ['l1', 'l3'], blocksOf: { l1: [1] } }, {}]);
    expect(rule('lessons.sameDay')).toEqual([[{ lessonIds: ['l1', 'l4'], blocksOf: { l1: [0] } }, {}]]);
    expect(rule('lessons.backToBack')).toEqual([[{ lessonIds: ['l4', 'l1'], blocksOf: { l1: [0] } }, {}]]);
    expect(rule('lessons.adjacent')).toHaveLength(1);
    expect(rule('lesson.endsDay')).toEqual([[{ lessonIds: ['l1'], blocks: [1] }, {}], [{ lessonIds: ['l3', 'l4'] }, {}]]);
    expect(rule('lessons.notOnSameDay')).toEqual([[{ lessonIds: ['l1', 'l4'], blocksOf: { l1: [0] } }, { days: 2 }]]);
    expect(rule('lessons.maxAtTimes')).toEqual([[{ lessonIds: ['l1', 'l3', 'l4'], blocksOf: { l1: [0] } }, { max: 0, slots: [[0, 0]] }]]);
    expect(rule('lessons.maxAtOnce')).toEqual([[{ lessonIds: ['l1', 'l3'] }, { max: 2 }]]);
    expect(rule('teacher.maxGapsPerDay')).toEqual([[undefined, { max: 0 }]]);
    expect(rule('teacher.minDays')).toEqual([[{ teacherIds: ['t-ann'] }, { min: 2 }]]);
    expect(rule('teacher.maxAfternoons')).toEqual([[{ teacherIds: ['t-ann'] }, { from: 2, max: 1 }]]);
    expect(rule('class.maxPerDay')).toEqual([[{ classIds: school.classes.map((x) => x.id) }, { max: 2 }]]);
    expect(school.classes.map((x) => x.blocked)).toEqual([[[1, 0]], [[1, 0]]]);
  });
  it('refuses other files', () => {
    expect(() => importFet('<html></html>')).toThrow(/not a FET file/);
    expect(() => importFet('<fet><a></fet>')).toThrow(/Broken XML/);
    expect(() => importFet('hello')).toThrow();
  });
});

describe('Untis files', () => {
  const gpu002 = [
    '1,4,4,4,"7a","FRE","Ma","101",,,,,,,,,,,,,,,,,,,,1,1,,,',
    '2,2,2,2,"7a","FAV","Fr","102",,,,,,,,,,,,,,,,,,,,,,,,',
    '2,2,0,2,"7a","ROT","La","103",,,,,,,,,,,,,,,,,,,,,,,,',
    '3,1,1,1,"7a","GER","Ch","Aula",,,,,,,,,,,,,,,,,,,,,,,,',
    '3,1,1,0,"7b","GER","Ch","Aula",,,,,,,,,,,,,,,,,,,,,,,,',
  ].join('\r\n');
  const gpu001 = ['1,"7a","FRE","Ma","101",1,1', '1,"7a","FRE","Ma","101",1,2', '1,"7a","FRE","Ma","101",2,1', '1,"7a","FRE","Ma","101",3,1', '2,"7a","FAV","Fr","102",1,3', '2,"7a","ROT","La","103",1,3'].join('\r\n');

  it('reads lessons with doubles, parallel groups and joined classes', () => {
    const { school } = importUntis([{ name: 'GPU002.TXT', text: gpu002 }, { name: 'gpu004.txt', text: '"FRE","Frei Anna"\r\n' }, { name: 'GPU016.TXT', text: '"FRE","T",5,1,-3\r\n"FRE","T",5,2,-2\r\n' }]);
    expect(schoolProblems(school)).toEqual([]);
    expect(school.lessons.map((l) => l.blocks)).toEqual([[2, 1, 1], [1, 1], [1, 1], [1]]);
    expect(school.teachers[0]).toMatchObject({ name: 'Frei Anna', short: 'FRE', blocked: [[4, 0]] });
    expect(school.lessons[3]!.audience.map((a) => a.classId)).toEqual(['c-7a', 'c-7b']);
    expect(school.lessons[1]!.audience[0]!.groupId).toBeDefined();
    expect(school.rules.find((r) => r.type === 'lessons.sameTime')!.on!.lessonIds).toEqual(['l2-1', 'l2-2']);
    expect(school.rules.find((r) => r.type === 'teacher.avoidTimes')!.params).toEqual({ slots: [[4, 1]] });
  });
  it('places lessons from the timetable file', () => {
    const { school } = importUntis([{ name: 'GPU001.TXT', text: gpu001 }, { name: 'GPU002.TXT', text: gpu002 }]);
    expect(school.plan).toContainEqual({ lessonId: 'l1', block: 0, day: 0, period: 0, roomId: 'r-101' });
    expect(school.plan.filter((p) => p.day === 0 && p.period === 2).map((p) => p.roomId)).toEqual(['r-102', 'r-103']);
    expect(checkPlan(school).clashes).toEqual([]);
  });
  it('writes a timetable that it can read back', () => {
    const { school } = importUntis([{ name: 'GPU001.TXT', text: gpu001 }]);
    const early = tiny([{}]);
    early.periods = early.periods.map((p, i) => ({ ...p, name: String(i) }));
    early.days = early.days.filter((d) => d.weekday !== 3);
    early.plan = [at('l1', 2, 0)];
    expect(exportGpu001(early)).toMatch(/,4,0\r\n$/);
    const again = importUntis([{ name: 'GPU001.TXT', text: exportGpu001(school) }]).school;
    expect(exportGpu001(again)).toBe(exportGpu001(school));
    expect(again.plan).toHaveLength(school.plan.length);
  });
  it('needs lessons or a timetable', () => expect(() => importUntis([{ name: 'GPU004.TXT', text: '"A"' }])).toThrow(/GPU002/));
});

describe('exports', () => {
  it('writes calendars with substitutions worked in', () => {
    const school = tiny([{ blocks: [2] }, { teacherIds: ['t2'], subjectId: 'de' }]);
    school.periods.forEach((p, i) => { p.start = `0${i + 1}:00`; p.end = `0${i + 1}:45`; });
    school.plan = [at('l1', 0, 0, 0, 'r1'), at('l2', 1, 0)];
    school.termStart = '2027-01-04';
    school.termEnd = '2027-01-17';
    school.absences = [{ id: 'a', kind: 'teacher', refId: 't1', from: '2027-01-11', to: '2027-01-11' }];
    school.covers = [
      { date: '2027-01-11', lessonId: 'l1', block: 0, kind: 'substitute', absentTeacherId: 't1', teacherId: 't3' },
      { date: '2027-01-12', lessonId: 'l2', block: 0, kind: 'cancel' },
    ];
    const events = (o: object): string[] => [...exportIcs(school, o).matchAll(/DTSTART:(\S+)/g)].map((m) => m[1]!);
    expect(events({ teacherId: 't1' })).toEqual(['20270104T010000']);
    expect(events({ teacherId: 't3' })).toEqual(['20270111T010000']);
    expect(events({ classId: 'a' })).toEqual(['20270104T010000', '20270105T010000', '20270111T010000']);
    expect(exportIcs(school, { classId: 'a' })).toContain('DTEND:20270104T024500');
    school.holidays = [{ name: 'Ski week', from: '2027-01-11', to: '2027-01-12' }];
    expect(events({ teacherId: 't3' })).toEqual([]);
    expect(events({ classId: 'a' })).toEqual(['20270104T010000', '20270105T010000']);
    delete school.termEnd;
    expect(() => exportIcs(school, { classId: 'a' })).toThrow(/term/);
  });
  it('writes pages for printing and escapes names', () => {
    const school = planned();
    school.classes[0]!.name = '<script>alert(1)</script>';
    school.subjects[0]!.color = 'red;background:url(x)';
    const html = exportHtml(school);
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('url(x)');
    expect(html).toContain('Anna Frei');
    expect(exportCoversHtml(school, '2027-01-05')).toContain('Everything runs as planned');
  });

  it('writes dates the way people do, and leaves odd ones alone', () => {
    expect(['en', 'de', 'de_CH'].map((l) => showDate('2027-04-19', l))).toEqual(['19 Apr 2027', '19.04.2027', '19.04.2027']);
    expect(showDate('12027-04-19', 'de')).toBe('12027-04-19');
    expect(showDate('2027-04-19', '1')).toBe('2027-04-19');
  });
});
