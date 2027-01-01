import { audienceLabel, emptySchool, type Audience, type Lesson, type School } from '../model.js';
import { defaultRules } from '../rules/index.js';
import { en, type Messages } from '../locales/en.js';
import { fillIn } from '../locales/index.js';
import { workloads } from '../workload.js';
import { Ids, Notes, type ImportResult } from './report.js';

/** Reads files saved by Excel and old Windows programs as well as UTF-8. */
export function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** Finds the separator: the one that appears most outside quotes in the first line. */
function separatorOf(text: string): string {
  const line = (text.split(/\r?\n/, 1)[0] ?? '').replace(/"[^"]*"/g, '');
  return [';', '\t', ','].map((s) => [s, line.split(s).length] as const).sort((a, b) => b[1] - a[1])[0]![0];
}

export function parseCsv(source: string, separator = separatorOf(source), numbers?: number[]): string[][] {
  const text = source.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let number = 0;
  const endRow = (): void => {
    row.push(cell);
    number++;
    if (row.some((c) => c.trim())) numbers?.push(number);
    if (row.some((c) => c.trim())) rows.push(row.map((c) => c.trim()));
    row = [];
    cell = '';
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (ch === '"' && !cell.trim()) {
      quoted = true;
      cell = '';
    } else if (ch === separator) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') endRow();
    else if (ch !== '\r') cell += ch;
  }
  endRow();
  return rows;
}

/** Spreadsheets run cells that start like a formula, so those get a leading apostrophe. */
export function csvCell(value: string | number): string {
  let s = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";,\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export const toCsv = (rows: (string | number)[][]): string => rows.map((r) => r.map(csvCell).join(';')).join('\r\n') + '\r\n';

const COLUMNS: Record<keyof Messages['columns'], string[]> = {
  class: ['class', 'classes', 'klasse', 'klassen', 'classe', 'classi'],
  group: ['group', 'gruppe', 'groupe', 'gruppo'],
  subject: ['subject', 'fach', 'branche', 'matière', 'matiere', 'materia'],
  teacher: ['teacher', 'teachers', 'lehrer', 'lehrperson', 'lehrpersonen', 'lehrkraft', 'lp', 'enseignant', 'enseignants', 'enseignante', 'docente', 'docenti', 'insegnante', 'insegnanti'],
  periods: ['periods', 'lessons', 'lektionen', 'stunden', 'wochenstunden', 'périodes', 'periodes', 'ore', 'lezioni'],
  room: ['room', 'rooms', 'raum', 'räume', 'zimmer', 'salle', 'salles', 'aula', 'aule'],
  week: ['week', 'woche', 'semaine', 'settimana'],
};

/** "4" is four single periods, "2+1+1" is one double and two singles, "1x2" is one double alone. */
export function parseBlocks(text: string): number[] | undefined {
  const parts = text.split('+').map((p) => /^(?:(\d+)\s*[x×*]\s*)?(\d+)(?:[.,]0+)?$/i.exec(p.trim()));
  const blocks: number[] = [];
  for (const part of parts) {
    const [times, length] = [Number(part?.[1] ?? 1), Number(part?.[2] ?? 0)];
    if (times < 1 || length < 1 || times * length > 60) return undefined;
    if (parts.length === 1 && part![1] === undefined) return Array<number>(length).fill(1);
    blocks.push(...Array<number>(times).fill(length));
  }
  return blocks;
}

/** The shortest text that `parseBlocks` reads as these blocks. */
export function formatBlocks(blocks: number[]): string {
  if (blocks.length === 1 && blocks[0]! > 1) return `1x${blocks[0]}`;
  return blocks.every((b) => b === 1) ? String(blocks.length) : blocks.join('+');
}

export function lessonTemplate(m: Messages = en): string {
  const [c, s] = [m.columns, m.demo.subjects];
  return toCsv([
    [c.class, c.group, c.subject, c.teacher, c.periods, c.room, c.week],
    ['7a', '', s.mathematics!, 'Anna Frei', '2+1+1', 'R101', ''],
    ['7a', s.french!, s.french!, 'Luc Favre', '1+1+1', '', ''],
    ['7a', s.latin!, s.latin!, 'Eva Roth', '1+1+1', '', ''],
    ['7a, 7b', '', s.choir!, 'Jan Vogt', '1', m.templateRoom, 'A'],
  ]);
}

/** Builds a school from a simple list of lessons, the kind most schools already have in a spreadsheet. */
export function importLessonCsv(source: string, base: School = emptySchool(), m: Messages = en): ImportResult {
  const numbers: number[] = [];
  const rows = parseCsv(source, undefined, numbers);
  const header = rows.shift()?.map((h) => h.toLowerCase()) ?? [];
  const column = Object.fromEntries(Object.entries(COLUMNS).map(([key, names]) => [key, header.findIndex((h) => names.includes(h))])) as Record<string, number>;
  const missing = (['class', 'subject', 'teacher', 'periods'] as const).filter((k) => column[k]! < 0);
  if (missing.length) throw new Error(fillIn(m.imports.missingColumns, { columns: missing.map((k) => m.columns[k]).join(', ') }));

  const notes = new Notes();
  const school: School = { ...base, subjects: [], teachers: [], classes: [], rooms: [], lessons: [], plan: [], rules: base.rules.length ? base.rules : defaultRules() };
  const ids = { subjects: new Ids('s'), teachers: new Ids('t'), rooms: new Ids('r'), classes: new Ids('c'), groups: new Ids('g') };
  const use = (kind: 'subjects' | 'teachers' | 'rooms' | 'classes', name: string): string => {
    const known = ids[kind].has(name);
    const id = ids[kind].get(name);
    if (!known) (school[kind] as { id: string; name: string }[]).push({ id, name });
    return id;
  };
  const many = (text: string): string[] => text.split(/[,/]/).map((x) => x.trim()).filter(Boolean);
  rows.forEach((row, i) => {
    const get = (key: string): string => (column[key]! >= 0 ? (row[column[key]!] ?? '') : '');
    const blocks = parseBlocks(get('periods'));
    if (!get('subject') || !blocks) {
      notes.add('skipped', fillIn(m.imports.badRow, { row: numbers[i + 1]! }));
      return;
    }
    const groupName = get('group');
    const audience: Audience[] = many(get('class')).map((name) => {
      const classId = use('classes', name);
      if (!groupName) return { classId };
      const cls = school.classes.find((c) => c.id === classId)!;
      const groupId = ids.groups.get(`${name} ${groupName}`);
      cls.groups ??= [];
      // Groups of one class are taken as parallel, which is what a spreadsheet nearly always means.
      if (!cls.groups.some((g) => g.id === groupId)) cls.groups.push({ id: groupId, name: groupName, division: 'groups' });
      return { classId, groupId };
    });
    const weeks = get('week').toUpperCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w === 'A' || w === 'B') as ('A' | 'B')[];
    const lesson: Lesson = {
      id: `l${school.lessons.length + 1}`,
      subjectId: use('subjects', get('subject')),
      teacherIds: many(get('teacher')).map((t) => use('teachers', t)),
      audience,
      blocks,
    };
    const roomIds = many(get('room')).map((r) => use('rooms', r));
    if (roomIds.length) lesson.roomIds = roomIds;
    if (weeks.length === 1) lesson.week = weeks[0]!;
    else if (get('week')) notes.add('changed', fillIn(m.imports.badWeek, { row: numbers[i + 1]!, week: get('week') }));
    school.lessons.push(lesson);
  });
  return { school, notes: notes.list() };
}

/** The whole plan as a table, one row for each period and lesson. */
export function planCsv(school: School, m: Messages = en): string {
  const w = m.words;
  const name = (list: { id: string; name: string }[], id: string | undefined): string => list.find((x) => x.id === id)?.name ?? '';
  const lessons = new Map(school.lessons.map((l) => [l.id, l]));
  const rows = [...school.plan]
    .sort((a, b) => a.day - b.day || a.period - b.period)
    .flatMap((p) => {
      const l = lessons.get(p.lessonId);
      if (!l) return [];
      return Array.from({ length: l.blocks[p.block] ?? 1 }, (_, k) => [
        school.days[p.day]!.name,
        school.periods[p.period + k]?.name ?? '',
        l.audience.map((a) => audienceLabel(school, a)).join(', '),
        name(school.subjects, l.subjectId),
        l.teacherIds.map((t) => name(school.teachers, t)).join(', '),
        name(school.rooms, p.roomId),
        l.week ?? '',
      ]);
    });
  const titles = [w.day, w.period, w.class, w.subject, w.teacher, w.room, w.week];
  // The English titles have always been in small letters, and scripts may look for them.
  return toCsv([m === en ? titles.map((x) => x.toLowerCase()) : titles, ...rows]);
}

/** Teaching load, duties and substitutions of every teacher. */
export function workloadCsv(school: School, m: Messages = en): string {
  const w = m.words;
  return toCsv([
    [w.teacher, w.periodsAWeek, w.target, w.difference, w.days, w.gaps, w.duties, w.covered, w.missed],
    ...workloads(school).map((x) => [school.teachers.find((t) => t.id === x.teacherId)!.name, x.periods, x.target ?? '', x.difference ?? '', x.days, x.gaps, x.duties, x.covered, x.missed]),
  ]);
}
