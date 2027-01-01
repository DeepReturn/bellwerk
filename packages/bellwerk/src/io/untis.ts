import { en, type Messages } from '../locales/en.js';
import { fillIn } from '../locales/index.js';
import { emptySchool, type Group, type Lesson, type Placement, type School, type Slot } from '../model.js';
import { defaultRules } from '../rules/index.js';
import { parseCsv } from './csv.js';
import { MAX_PERIODS } from '../validate.js';
import { Ids, Notes, type ImportResult } from './report.js';

/**
 * Untis can export its data as text files (GPU001.TXT and so on). The field
 * order is documented at https://webhelp.untis.com/HTML/WebHelp/uk/untis/hid_export.htm
 *
 * Read here: GPU001 timetable, GPU002 lessons, GPU003 classes, GPU004 teachers,
 * GPU005 rooms, GPU006 subjects, GPU016 time requests.
 * "Untis" is a trademark of Untis GmbH, which has nothing to do with this project.
 */
export interface NamedFile {
  name: string;
  text: string;
}

export const isUntisFile = (name: string): boolean => /gpu0\d\d[^/\\]*\.(txt|csv|dif)$/i.test(name);

interface Line {
  teacher: string;
  subject: string;
  rooms: string[];
  classes: string[];
  blocks: number[];
}

/** The Untis lesson number inside our lesson id. */
const number = (lessonId: string): string => lessonId.slice(1).split('-')[0]!;

/** `m` gives the language of the notes and the names of the days, which these files don't contain. */
export function importUntis(files: NamedFile[], m: Messages = en): ImportResult {
  const table = new Map<string, string[][]>();
  for (const f of files) {
    const n = /gpu0(\d\d)/i.exec(f.name)?.[1];
    if (n) table.set(n, parseCsv(f.text));
  }
  const lessonRows = table.get('02');
  const planRows = (table.get('01') ?? []).filter((r) => Number(r[5]) > 0 && r[6] !== undefined && r[6] !== '');
  if (!lessonRows && !planRows.length) throw new Error(m.imports.untisFiles);

  const notes = new Notes();
  const requests = table.get('16') ?? [];
  const maxDay = Math.max(5, ...planRows.map((r) => Number(r[5])), ...requests.map((r) => Number(r[2]) || 0));
  const periodNumbers = [...planRows.map((r) => Number(r[6])), ...requests.map((r) => Number(r[3])).filter((n, i) => n > 0 || Number(requests[i]![2]) > 0)];
  const firstPeriod = Math.min(1, ...periodNumbers);
  const lastPeriod = Math.max(8, ...periodNumbers);
  // One wrong number must not ask for a week with millions of periods.
  if (lastPeriod - firstPeriod >= MAX_PERIODS) throw new Error(fillIn(m.imports.untisPeriod, { max: MAX_PERIODS }));
  const school: School = {
    ...emptySchool(m.untisImport),
    days: Array.from({ length: Math.min(7, maxDay) }, (_, i) => ({ name: m.weekdays[i]!, weekday: i + 1 })),
    periods: Array.from({ length: lastPeriod - firstPeriod + 1 }, (_, i) => ({ name: String(firstPeriod + i) })),
    rules: defaultRules(),
  };

  type Kind = 'classes' | 'teachers' | 'rooms' | 'subjects';
  const ids: Record<Kind, Ids> = { classes: new Ids('c'), teachers: new Ids('t'), rooms: new Ids('r'), subjects: new Ids('s') };
  const use = (kind: Kind, short: string, full = ''): string => {
    const known = ids[kind].has(short);
    const id = ids[kind].get(short);
    if (!known) (school[kind] as { id: string; name: string; short?: string }[]).push({ id, name: full || short, ...(full && full !== short ? { short } : {}) });
    return id;
  };
  for (const [file, kind] of [['03', 'classes'], ['04', 'teachers'], ['05', 'rooms'], ['06', 'subjects']] as const)
    for (const r of table.get(file) ?? []) if (r[0]) use(kind, r[0], r[1]);

  const split = (s: string | undefined): string[] => (s ?? '').split(/[~,]/).map((x) => x.trim()).filter(Boolean);
  const blocksOf = (r: string[]): number[] => {
    // Lines after the first can carry 0 periods, see the notes on fields 2 to 4.
    const total = Math.round(Number(r[1]?.replace(',', '.'))) || 0;
    if (total > MAX_PERIODS) throw new Error(fillIn(m.imports.untisLong, { number: r[0], max: MAX_PERIODS }));
    const size = Number(r[29]) || 0;
    if (size > 1) return [...Array<number>(Math.floor(total / size)).fill(size), ...(total % size ? [total % size] : [])];
    const doubles = Math.min(Number(r[27]) || 0, Math.floor(total / 2));
    return [...Array<number>(doubles).fill(2), ...Array<number>(total - 2 * doubles).fill(1)];
  };

  const byNumber = new Map<string, Line[]>();
  const addLine = (number: string, line: Line): void => {
    const lines = byNumber.get(number) ?? [];
    const same = lines.find((l) => l.teacher === line.teacher && l.subject === line.subject);
    if (same) {
      for (const c of line.classes) if (!same.classes.includes(c)) same.classes.push(c);
      for (const r of line.rooms) if (!same.rooms.includes(r)) same.rooms.push(r);
      if (line.blocks.length > same.blocks.length) same.blocks = line.blocks;
    } else lines.push(line);
    byNumber.set(number, lines);
  };
  /** Runs of periods on the same day, taken from the timetable. */
  const runs = new Map<string, Map<number, Set<number>>>();
  for (const [no, cls, teacher, subject, room, day, period] of planRows as [string, string, string, string, string, string, string][]) {
    if (!lessonRows) addLine(no, { teacher, subject, rooms: split(room), classes: split(cls), blocks: [] });
    const at = runs.get(no) ?? new Map<number, Set<number>>();
    at.set(Number(day) - 1, (at.get(Number(day) - 1) ?? new Set()).add(Number(period) - firstPeriod));
    runs.set(no, at);
  }
  for (const r of lessonRows ?? []) {
    if (!r[0] || !r[6]) continue;
    addLine(r[0], { teacher: r[5] ?? '', subject: r[6], rooms: split(r[7]), classes: split(r[4]), blocks: blocksOf(r) });
  }

  const placed = new Map<string, { day: number; period: number; length: number }[]>();
  for (const [number, days] of runs) {
    const list: { day: number; period: number; length: number }[] = [];
    for (const [day, set] of days)
      for (const period of [...set].sort((a, b) => a - b)) {
        const last = list[list.length - 1];
        if (last && last.day === day && last.period + last.length === period) last.length++;
        else list.push({ day, period, length: 1 });
      }
    placed.set(number, list);
  }

  const plan: Placement[] = [];
  const planRoom = (number: string, teacher: string, day: number, period: number): string | undefined =>
    planRows.find((r) => r[0] === number && r[2] === teacher && Number(r[5]) - 1 === day && Number(r[6]) - firstPeriod === period)?.[4] || undefined;

  for (const [number, lines] of byNumber) {
    const blocks = lines.map((l) => l.blocks).reduce((a, b) => (b.reduce((x, y) => x + y, 0) > a.reduce((x, y) => x + y, 0) ? b : a), []);
    const slots = placed.get(number) ?? [];
    const shape = blocks.length ? blocks : slots.map((s) => s.length);
    if (!shape.length) {
      notes.add('skipped', fillIn(m.imports.untisEmpty, { number }));
      continue;
    }
    // Two teachers with the same subject, classes and room teach together. Otherwise each line is a group of its own.
    const teams: { teachers: string[]; line: Line }[] = [];
    for (const line of lines) {
      const team = teams.find((t) => t.line.subject === line.subject && t.line.rooms.join() === line.rooms.join() && t.line.classes.join() === line.classes.join());
      if (team) team.teachers.push(line.teacher);
      else teams.push({ teachers: [line.teacher], line });
    }
    const shared = new Set(lines.flatMap((l) => l.classes).filter((c) => teams.filter((t) => t.line.classes.includes(c)).length > 1));
    const made: Lesson[] = teams.map(({ teachers, line }, i) => {
      const lesson: Lesson = {
        id: teams.length > 1 ? `l${number}-${i + 1}` : `l${number}`,
        subjectId: use('subjects', line.subject),
        teacherIds: teachers.filter(Boolean).map((t) => use('teachers', t)),
        audience: line.classes.map((c) => {
          const classId = use('classes', c);
          if (!shared.has(c)) return { classId };
          const cls = school.classes.find((x) => x.id === classId)!;
          const group: Group = { id: `g${number}-${i + 1}`, name: teams.some((t, j) => j !== i && t.line.subject === line.subject) ? `${line.subject} ${i + 1}` : line.subject, division: `lesson ${number}` };
          (cls.groups ??= []).push(group);
          return { classId, groupId: group.id };
        }),
        blocks: shape,
      };
      const roomIds = line.rooms.map((r) => use('rooms', r));
      if (roomIds.length) lesson.roomIds = roomIds;
      return lesson;
    });
    school.lessons.push(...made);
    if (made.length > 1) school.rules.push({ id: `parallel-${number}`, type: 'lessons.sameTime', required: true, on: { lessonIds: made.map((l) => l.id) } });

    // Match the timetable to the blocks, longest first, cutting long runs where needed.
    const open = slots.map((s) => ({ ...s })).sort((a, b) => b.length - a.length);
    shape
      .map((length, block) => ({ length, block }))
      .sort((a, b) => b.length - a.length)
      .forEach(({ length, block }) => {
        const slot = open.find((s) => s.length >= length);
        if (!slot) {
          if (slots.length) notes.add('changed', m.imports.untisSplit);
          return;
        }
        made.forEach((l, i) => {
          const room = planRoom(number, teams[i]!.line.teacher, slot.day, slot.period);
          const roomId = room ? use('rooms', split(room)[0] ?? room) : undefined;
          plan.push({ lessonId: l.id, block, day: slot.day, period: slot.period, ...(roomId ? { roomId } : {}) });
        });
        slot.period += length;
        slot.length -= length;
      });
  }
  school.plan = plan;
  const taken = new Set<string>();
  for (const p of plan) {
    const l = school.lessons.find((x) => x.id === p.lessonId)!;
    for (const a of l.audience)
      for (let k = 0; k < l.blocks[p.block]!; k++) {
        const key = `${a.classId} ${a.groupId ? number(l.id) : ''} ${p.day} ${p.period + k}`;
        const plain = `${a.classId}  ${p.day} ${p.period + k}`;
        if (taken.has(plain) || (!a.groupId && taken.has(key))) notes.add('changed', m.imports.untisClash);
        taken.add(key);
      }
  }

  const wishes = new Map<string, { kind: 'teacher' | 'class'; id: string; slots: Slot[]; weight: number }>();
  for (const [short, type, day, period, value] of requests as [string, string, string, string, string][]) {
    const kind = { T: 'teachers', L: 'teachers', C: 'classes', K: 'classes', R: 'rooms' }[type?.toUpperCase()] as Kind | undefined;
    const slot: Slot = [Number(day) - 1, Number(period) - firstPeriod];
    const strength = Number(value);
    if (!kind || !ids[kind].has(short) || slot[0] < 0 || slot[1] < 0) {
      notes.add('skipped', m.imports.untisRequests);
      continue;
    }
    const id = ids[kind].get(short);
    if (strength === -3) {
      const item = (school[kind] as { id: string; blocked?: Slot[] }[]).find((x) => x.id === id)!;
      (item.blocked ??= []).push(slot);
    } else if (strength < 0 && kind !== 'rooms') {
      const key = `${id} ${strength}`;
      const wish = wishes.get(key) ?? { kind: kind === 'teachers' ? 'teacher' : 'class', id, slots: [], weight: strength === -2 ? 6 : 3 };
      wish.slots.push(slot);
      wishes.set(key, wish);
    } else notes.add('skipped', m.imports.untisPositive);
  }
  let n = 0;
  for (const w of wishes.values())
    school.rules.push({ id: `wish-${++n}`, type: `${w.kind}.avoidTimes`, weight: w.weight, params: { slots: w.slots }, on: w.kind === 'teacher' ? { teacherIds: [w.id] } : { classIds: [w.id] } });
  return { school, notes: notes.list() };
}

/** Writes the plan in the GPU001 format, which many school portals can read. */
export function exportGpu001(school: School): string {
  const short = (list: { id: string; name: string; short?: string }[], id: string | undefined): string => {
    const x = list.find((i) => i.id === id);
    return x ? (x.short ?? x.name) : '';
  };
  const text = (s: string): string => `"${s.replace(/"/g, "'")}"`;
  const rows: string[] = [];
  // Schools with a period 0 count from there.
  const first = school.periods[0]?.name === '0' ? 0 : 1;
  const number = new Map(school.lessons.map((l, i) => [l.id, i + 1]));
  // Parallel lessons share one number, that is how Untis ties them together.
  for (const r of school.rules)
    if (r.type === 'lessons.sameTime' && r.required && !r.disabled) {
      const ids = (r.on?.lessonIds ?? []).filter((id) => number.has(id));
      const lowest = Math.min(...ids.map((id) => number.get(id)!));
      for (const id of ids) number.set(id, lowest);
    }
  for (const p of [...school.plan].sort((a, b) => number.get(a.lessonId)! - number.get(b.lessonId)! || a.day - b.day || a.period - b.period)) {
    const l = school.lessons.find((x) => x.id === p.lessonId);
    if (!l) continue;
    const classes = l.audience.length ? [...new Set(l.audience.map((a) => short(school.classes, a.classId)))] : [''];
    const teachers = l.teacherIds.length ? l.teacherIds.map((t) => short(school.teachers, t)) : [''];
    for (let k = 0; k < l.blocks[p.block]!; k++)
      for (const c of classes)
        for (const t of teachers)
          rows.push([number.get(l.id)!, text(c), text(t), text(short(school.subjects, l.subjectId)), text(short(school.rooms, p.roomId)), school.days[p.day]?.weekday ?? p.day + 1, p.period + k + first].join(','));
  }
  return rows.join('\r\n') + (rows.length ? '\r\n' : '');
}
