import { en, type Messages } from './locales/en.js';
import { emptySchool, type Lesson, type RuleInstance, type School } from './model.js';

const COLORS: Record<string, string> = {
  Mathematics: '#2f6fb0', German: '#c0503c', French: '#7a4fa3', Latin: '#9a6a2f', English: '#b8442f', Biology: '#3b8a4e', Physics: '#2a8c8c',
  Chemistry: '#5f8f2a', History: '#8a6d3b', Geography: '#4b7f9e', Music: '#b0568c', Art: '#c77d1e', Sports: '#4c9a2a', Computing: '#45567a', Workshop: '#7b5b45', Choir: '#a14f7f',
};

const TEACHERS: [name: string, short: string, subjects: string[]][] = [
  ['Anna Frei', 'FRE', ['Mathematics', 'Physics']],
  ['Beat Keller', 'KEL', ['Mathematics', 'Computing']],
  ['Carla Moser', 'MOS', ['Mathematics']],
  ['Daniel Suter', 'SUT', ['German', 'History']],
  ['Eva Roth', 'ROT', ['German', 'Latin']],
  ['Flavia Steiner', 'STE', ['German', 'Geography']],
  ['Georges Favre', 'FAV', ['French']],
  ['Hanna Vogel', 'VOG', ['French', 'English']],
  ['Ivan Baumann', 'BAU', ['English']],
  ['Julia Graf', 'GRA', ['English', 'History']],
  ['Karim Weber', 'WEB', ['Biology', 'Chemistry']],
  ['Lea Brunner', 'BRU', ['Biology', 'Geography']],
  ['Marco Huber', 'HUB', ['Physics', 'Chemistry']],
  ['Nina Gerber', 'GER', ['Music', 'Choir']],
  ['Oliver Kunz', 'KUN', ['Art', 'Workshop']],
  ['Petra Lang', 'LAN', ['Sports']],
  ['Reto Zaugg', 'ZAU', ['Sports', 'Geography']],
  ['Sara Wyss', 'WYS', ['History', 'Geography']],
];

/** A made-up school with 9 classes, for the demo, the docs and the tests. Its names come in the language of `m`. */
export function demoSchool(m: Messages = en): School {
  const { demo } = m;
  const numbered = (text: string, n: number): string => text.replace('{n}', String(n));
  const named = (key: string, n = 0): { name: string; short: string } => {
    const [name, short] = demo.rooms[key]!;
    return { name: numbered(name, n), short: numbered(short, n) };
  };
  const school = emptySchool(demo.name, m.weekdays);
  const times = ['07:45', '08:35', '09:40', '10:30', '11:20', '12:10', '13:30', '14:20', '15:20'];
  const end = (t: string): string => {
    const m = Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) + 45;
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  };
  school.periods = times.map((start, i) => ({ name: String(i + 1), start, end: end(start), ...(i === 1 || i === 5 || i === 7 ? { breakAfter: true } : {}) }));
  school.subjects = Object.entries(COLORS).map(([key, color]) => {
    const name = demo.subjects[key.toLowerCase()]!;
    return { id: key.toLowerCase(), name, short: name.slice(0, 3), color };
  });
  school.teachers = TEACHERS.map(([name, short, subjects]) => ({ id: short.toLowerCase(), name, short, subjectIds: subjects.map((s) => s.toLowerCase()) }));
  const teacher = (id: string): School['teachers'][number] => school.teachers.find((t) => t.id === id)!;
  const day = (d: number, from = 0, to = 8): [number, number][] => Array.from({ length: to - from + 1 }, (_, i) => [d, from + i]);
  teacher('ger').blocked = day(0);
  teacher('fav').blocked = day(4);
  teacher('mos').blocked = day(2, 4);
  teacher('wys').blocked = [...day(1, 6), ...day(3, 6)];

  school.rooms = [
    ...Array.from({ length: 9 }, (_, i) => ({ id: `r${i + 1}`, name: numbered(demo.room, 101 + i), short: String(101 + i), capacity: 26 })),
    { id: 'lab1', ...named('lab', 1), capacity: 24 },
    { id: 'lab2', ...named('lab', 2), capacity: 24 },
    { id: 'music', ...named('music'), capacity: 60 },
    { id: 'art', ...named('art'), capacity: 24 },
    { id: 'gym', ...named('gym'), capacity: 60 },
    { id: 'it', ...named('it'), capacity: 24 },
    { id: 'workshop', ...named('workshop'), capacity: 14 },
  ];
  const names = ['7a', '7b', '7c', '8a', '8b', '8c', '9a', '9b', '9c'];
  school.classes = names.map((name, i) => ({
    id: name,
    name,
    size: 20 + ((i * 7) % 5),
    homeRoomId: `r${i + 1}`,
    blocked: [[2, 6], [2, 7], [2, 8]],
    groups: [
      { id: `${name}-fr`, name: demo.subjects.french!, division: 'language' },
      { id: `${name}-la`, name: demo.subjects.latin!, division: 'language' },
      { id: `${name}-g1`, name: numbered(demo.group, 1), division: 'half' },
      { id: `${name}-g2`, name: numbered(demo.group, 2), division: 'half' },
    ],
  }));

  const lessons: Lesson[] = [];
  const rules: RuleInstance[] = [];
  const add = (id: string, subject: string, teachers: string[], audience: Lesson['audience'], blocks: number[], roomIds: string[], extra: Partial<Lesson> = {}): string => {
    lessons.push({ id, subjectId: subject.toLowerCase(), teacherIds: teachers, audience, blocks, roomIds, ...extra });
    return id;
  };
  // Teacher for each grade and parallel class. Rows are grades 7, 8, 9.
  const staff = {
    Mathematics: [['fre', 'kel', 'mos'], ['mos', 'fre', 'kel'], ['kel', 'mos', 'fre']],
    German: [['sut', 'rot', 'ste'], ['ste', 'sut', 'rot'], ['rot', 'ste', 'sut']],
    English: [['bau', 'gra', 'vog'], ['bau', 'gra', 'bau'], ['gra', 'bau', 'gra']],
    Biology: [['web', 'bru', 'bru'], ['web', 'bru', 'web'], ['bru', 'web', 'bru']],
    Physics: [['hub', 'hub', 'hub'], ['hub', 'hub', 'hub'], ['hub', 'hub', 'hub']],
    History: [['wys', 'wys', 'wys'], ['wys', 'wys', 'wys'], ['wys', 'gra', 'sut']],
    Geography: [['zau', 'bru', 'ste'], ['zau', 'zau', 'bru'], ['zau', 'bru', 'zau']],
  };
  names.forEach((c, i) => {
    const grade = Math.floor(i / 3);
    const k = i % 3;
    const whole = [{ classId: c }];
    const home = [`r${i + 1}`];
    const g = (x: string): Lesson['audience'] => [{ classId: c, groupId: `${c}-${x}` }];
    add(`${c}-ma`, 'Mathematics', [staff.Mathematics[grade]![k]!], whole, [2, 1, 1, 1], home);
    add(`${c}-de`, 'German', [staff.German[grade]![k]!], whole, [2, 1, 1, 1], home);
    add(`${c}-en`, 'English', [staff.English[grade]![k]!], whole, [1, 1, 1], home);
    add(`${c}-bi`, 'Biology', [staff.Biology[grade]![k]!], whole, [2], ['lab1', 'lab2']);
    add(`${c}-ph`, 'Physics', [staff.Physics[grade]![k]!], whole, [2], ['lab2', 'lab1']);
    add(`${c}-hi`, 'History', [staff.History[grade]![k]!], whole, [1, 1], home);
    add(`${c}-ge`, 'Geography', [staff.Geography[grade]![k]!], whole, [1, 1], home);
    add(`${c}-mu`, 'Music', ['ger'], whole, [1], ['music']);
    add(`${c}-sp`, 'Sports', [i % 2 ? 'lan' : 'zau'], whole, [2, 1], ['gym']);
    // Half the class does art while the other half is in the workshop or computer room, then they swap.
    const art = add(`${c}-ar`, 'Art', ['kun'], g('g1'), [2], ['art'], { week: 'A' });
    const it = add(`${c}-co`, 'Computing', ['kel'], g('g2'), [2], ['it'], { week: 'A' });
    const art2 = add(`${c}-ar2`, 'Art', ['kun'], g('g2'), [2], ['art'], { week: 'B' });
    const it2 = add(`${c}-co2`, 'Computing', ['kel'], g('g1'), [2], ['it'], { week: 'B' });
    rules.push({ id: `half-${c}-a`, type: 'lessons.sameTime', required: true, on: { lessonIds: [art, it] } });
    rules.push({ id: `half-${c}-b`, type: 'lessons.sameTime', required: true, on: { lessonIds: [art2, it2] } });
  });
  // French and Latin run in parallel across each grade.
  for (let grade = 0; grade < 3; grade++) {
    const three = names.slice(grade * 3, grade * 3 + 3);
    const fr = add(`g${7 + grade}-fr`, 'French', [['fav', 'vog', 'fav'][grade]!], three.map((c) => ({ classId: c, groupId: `${c}-fr` })), [1, 1, 1], ['music', `r${grade * 3 + 1}`]);
    const la = add(`g${7 + grade}-la`, 'Latin', ['rot'], three.map((c) => ({ classId: c, groupId: `${c}-la` })), [1, 1, 1], [`r${grade * 3 + 2}`]);
    rules.push({ id: `language-${7 + grade}`, type: 'lessons.sameTime', required: true, on: { lessonIds: [fr, la] } });
  }
  add('choir', 'Choir', ['ger'], names.slice(0, 3).map((classId) => ({ classId })), [1], ['music']);

  school.lessons = lessons;
  school.rules = [
    { id: 'no-gaps', type: 'class.noGaps', required: true, params: { max: 0 } },
    { id: 'spread', type: 'lesson.spread', required: true, params: { days: 1 } },
    { id: 'day', type: 'class.maxPerDay', required: true, params: { max: 8 } },
    { id: 'start', type: 'class.startBy', weight: 6, params: { period: 0, lateDays: 1 } },
    { id: 'teacher-gaps', type: 'teacher.maxGaps', weight: 4, params: { max: 3 } },
    { id: 'teacher-day', type: 'teacher.maxPerDay', weight: 6, params: { max: 7 } },
    { id: 'maths-morning', type: 'lesson.between', weight: 3, params: { from: 0, to: 5 }, on: { subjectIds: ['mathematics'] } },
    ...rules,
  ];
  school.dutyPosts = [
    { id: 'yard', name: demo.yard, after: 1, people: 2 },
    { id: 'hall', name: demo.hall, after: 1 },
    { id: 'canteen', name: demo.canteen, after: 5, days: [0, 1, 3, 4] },
  ];
  const parts: Record<string, number> = { fre: 15, kel: 30, mos: 16, sut: 17, rot: 24, ste: 17, wys: 17, zau: 24, lan: 12 };
  for (const t of school.teachers) if (parts[t.id]) t.target = parts[t.id]!;
  school.termStart = '2027-01-04';
  school.termEnd = '2027-07-02';
  school.weekAStart = '2027-01-04';
  return school;
}
