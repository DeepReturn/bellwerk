import { addDays } from '../dates.js';
import { audienceLabel, type School } from '../model.js';
import { lessonsOn } from '../substitute.js';

export interface CalendarOptions {
  teacherId?: string;
  classId?: string;
  /** Fixed time stamp, for repeatable output. */
  now?: Date;
}

const escape = (s: string): string => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([;,])/g, '\\$1');

/** Lines may be 75 bytes long, longer ones continue on the next line after a space. */
function fold(line: string): string {
  const encoder = new TextEncoder();
  let out = '';
  let size = 0;
  for (const ch of line) {
    const n = encoder.encode(ch).length;
    if (size + n > 74) {
      out += '\r\n ';
      size = 1;
    }
    out += ch;
    size += n;
  }
  return out;
}

/**
 * A calendar file for one teacher or class, with substitutions and
 * cancellations worked in. Needs term dates and period times.
 */
export function exportIcs(school: School, options: CalendarOptions): string {
  const { termStart, termEnd } = school;
  if (!termStart || !termEnd) throw new Error('Set the first and last day of the term first');
  if (school.periods.some((p) => !p.start || !p.end)) throw new Error('Every period needs a start and an end time');
  const stamp = (options.now ?? new Date()).toISOString().replace(/[-:]|\.\d+/g, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Bellwerk//Bellwerk//EN', 'CALSCALE:GREGORIAN'];
  const who = options.teacherId ? school.teachers.find((t) => t.id === options.teacherId) : school.classes.find((c) => c.id === options.classId);
  if (!who) throw new Error('No such teacher or class');
  lines.push(`X-WR-CALNAME:${escape(who.name)}`);
  const roomName = (id: string | undefined): string => school.rooms.find((r) => r.id === id)?.name ?? '';
  const at = (date: string, time: string): string => `${date.replace(/-/g, '')}T${time.replace(':', '')}00`;

  for (let date = termStart; date <= termEnd; date = addDays(date, 1)) {
    const today = (school.covers ?? []).filter((c) => c.date === date);
    for (const { lesson, placement, length } of lessonsOn(school, date)) {
      const covers = today.filter((c) => c.lessonId === lesson.id && c.block === placement.block);
      if (covers.some((c) => c.kind === 'cancel')) continue;
      const away = (kind: string, id: string): boolean =>
        (school.absences ?? []).some(
          (a) => a.kind === kind && a.refId === id && a.from <= date && date <= a.to && (a.firstPeriod ?? 0) < placement.period + length && placement.period <= (a.lastPeriod ?? Infinity),
        );
      const present = lesson.teacherIds
        .map((t) => covers.find((c) => c.kind === 'substitute' && c.absentTeacherId === t)?.teacherId ?? t)
        .filter((t) => !away('teacher', t));
      if (options.teacherId ? !present.includes(options.teacherId) : !lesson.audience.some((a) => a.classId === options.classId)) continue;
      if (lesson.audience.length && lesson.audience.every((a) => away('class', a.classId))) continue;
      if (options.classId && away('class', options.classId)) continue;
      const room = covers.find((c) => c.roomId)?.roomId ?? placement.roomId;
      const subject = school.subjects.find((s) => s.id === lesson.subjectId)?.name ?? '';
      const others = options.teacherId
        ? lesson.audience.map((a) => audienceLabel(school, a)).join(', ')
        : present.map((t) => school.teachers.find((x) => x.id === t)?.name ?? '').join(', ');
      lines.push(
        'BEGIN:VEVENT',
        `UID:${date}-${lesson.id}-${placement.block}-${who.id}@bellwerk`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${at(date, school.periods[placement.period]!.start!)}`,
        `DTEND:${at(date, school.periods[placement.period + length - 1]!.end!)}`,
        `SUMMARY:${escape([subject, others].filter(Boolean).join(' · '))}`,
        ...(room ? [`LOCATION:${escape(roomName(room))}`] : []),
        'END:VEVENT',
      );
    }
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
