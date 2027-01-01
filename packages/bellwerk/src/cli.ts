#!/usr/bin/env node
import { availableParallelism } from 'node:os';
import { solveParallel } from './parallel.js';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { parseArgs } from 'node:util';
import * as bw from './index.js';

const HELP = `Bellwerk, school timetables from the command line

  bellwerk demo [-o school.json]              write an example school
  bellwerk import <file or folder> -o <out>   read a FET file (.fet), Untis text
                                              files (GPU001.TXT ...) or a lesson
                                              table (.csv)
  bellwerk template [-o lessons.csv]          write an empty lesson table
  bellwerk diagnose <school.json>             show why a timetable can't work
  bellwerk solve <school.json> [-o out.json]  plan all lessons
  bellwerk check <school.json>                list clashes and broken rules
  bellwerk export <school.json> -o <file>     .html, .csv, .txt (GPU001) or .ics
  bellwerk publish <school.json> -o <file>    one page for phones: own timetable and
                                              substitutions [--no-teachers]
  bellwerk absent <school.json> --date 2027-01-31 --teacher "Anna Frei"
                                              propose substitutions [-o list.html]
  bellwerk duties <school.json> [-o out]      share out break duties (.json or .html)
  bellwerk staff <school.json> [-o staff.csv] periods, duties and substitutions
                                              of every teacher
  bellwerk rules                              list all rules

Options
  -o, --out <file>      where to write
  -t, --time <seconds>  time for solve, default 20
      --seed <n>        another seed gives another plan
      --threads <n>     searches at once, default one per processor core
      --moves <n>       stop after n moves, for repeatable plans
      --keep            solve: start from the plan in the file
      --teacher, --class <name>   for .ics files and absent
      --lang <en|de|fr|it>    language of texts
      --no-teachers     publish: leave out the timetables of teachers
      --json            print results as JSON
`;

/** Names come from files of other people, and must not be able to control the terminal. */
const plain = (text: string): string => text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g, '?');

class Stop extends Error {}
const fail = (message: string): never => {
  throw new Stop(message);
};

function read(path: string | undefined, m: bw.Messages): bw.School {
  if (!path) return fail('Which file? See: bellwerk --help');
  if (!existsSync(path)) return fail(`${path} does not exist`);
  return bw.parseSchool(readFileSync(path, 'utf8'), m);
}

function importAny(path: string | undefined, m: bw.Messages): bw.ImportResult {
  if (!path || !existsSync(path)) return fail(`${path ?? 'The file to import'} does not exist`);
  const text = (p: string): string => bw.decodeText(readFileSync(p));
  if (statSync(path).isDirectory()) {
    const files = readdirSync(path).filter(bw.isUntisFile);
    if (!files.length) return fail('There are no GPU…TXT files in this folder');
    return bw.importUntis(files.map((name) => ({ name, text: text(join(path, name)) })), m);
  }
  if (bw.isUntisFile(path)) return bw.importUntis([{ name: basename(path), text: text(path) }], m);
  if (extname(path).toLowerCase() === '.fet') return bw.importFet(text(path), m);
  if (/\.(csv|tsv|txt)$/i.test(path)) return bw.importLessonCsv(text(path), bw.emptySchool(m.newSchool, m.weekdays), m);
  return fail('Only .fet, .csv and GPU…TXT files can be imported');
}

async function main(argv: string[]): Promise<number> {
  const { values: o, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      out: { type: 'string', short: 'o' }, time: { type: 'string', short: 't' }, seed: { type: 'string' }, threads: { type: 'string' }, moves: { type: 'string' },
      keep: { type: 'boolean' }, teacher: { type: 'string' }, class: { type: 'string' }, date: { type: 'string' }, lang: { type: 'string' },
      json: { type: 'boolean' }, 'no-teachers': { type: 'boolean' }, help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' },
    },
  });
  const [command, file] = positionals;
  const say = (text: string): void => void process.stdout.write(plain(text) + '\n');
  const status = (text: string): void => void process.stderr.write(plain(text));
  if (o.version) {
    say((JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }).version);
    return 0;
  }
  if (o.help || !command) {
    say(HELP);
    return o.help ? 0 : 1;
  }
  const language = o.lang ?? 'en';
  const m = bw.messagesFor(language);
  const write = (content: string): void => {
    if (!o.out) return void process.stdout.write(content);
    writeFileSync(o.out, content);
    status(`Wrote ${o.out}\n`);
  };
  const number = (name: 'time' | 'seed' | 'moves' | 'threads'): number | undefined => {
    if (o[name] === undefined) return undefined;
    const n = Number(o[name]);
    return Number.isFinite(n) && n >= 0 ? n : fail(`--${name} needs a number`);
  };
  const find = <T extends { id: string; name: string; short?: string }>(list: T[], name: string): T =>
    list.find((x) => [x.id, x.name, x.short].some((n) => n?.toLowerCase() === name.toLowerCase())) ?? fail(`"${name}" is not in this school`);

  switch (command) {
    case 'demo':
      write(bw.stringifySchool(bw.demoSchool(m)));
      return 0;
    case 'template':
      write(bw.lessonTemplate(m));
      return 0;
    case 'import': {
      const { school, notes } = importAny(file, m);
      write(bw.stringifySchool(school));
      status(`${school.classes.length} classes, ${school.teachers.length} teachers, ${school.rooms.length} rooms, ${school.lessons.length} lessons, ${school.rules.length} rules\n`);
      for (const n of notes) status(`  ${n.level}: ${n.what}${n.count > 1 ? ` (${n.count} times)` : ''}\n`);
      return 0;
    }
    case 'diagnose': {
      const school = read(file, m);
      const findings = bw.diagnose(school);
      if (o.json) say(JSON.stringify(findings, null, 2));
      else if (!findings.length) say('No contradictions found.');
      else for (const f of findings) say(`- ${bw.describeFinding(school, f, m)}`);
      return findings.length ? 1 : 0;
    }
    case 'solve': {
      const school = read(file, m);
      for (const f of bw.diagnose(school)) status(`Warning: ${bw.describeFinding(school, f, m)}\n`);
      const moves = number('moves');
      const seconds = number('time');
      const seed = number('seed');
      let last = 0;
      const solution = await solveParallel(school, {
        ...(moves !== undefined ? { maxMoves: moves } : {}), ...(seconds !== undefined ? { timeMs: seconds * 1000 } : {}), ...(seed !== undefined ? { seed } : {}), keepPlan: !!o.keep,
        onProgress: (p) => {
          if (!process.stderr.isTTY || (p.phase !== 'done' && Date.now() - last < 200)) return;
          last = Date.now();
          status(`\r${Math.round(p.progress * 100)} %  unplaced ${p.unplaced}  required ${p.required}  wishes ${p.wishes}   `);
        },
      }, Math.max(1, Math.round(number('threads') ?? Math.min(8, availableParallelism()))));
      if (process.stderr.isTTY) status('\n');
      write(bw.stringifySchool({ ...school, plan: solution.plan }));
      status(`Unplaced ${solution.unplaced}, required rules ${solution.required}, wishes ${solution.wishes} (0 is perfect)\n`);
      for (const u of solution.unplacedBlocks) status(`  no place for ${bw.lessonLabel(school, u.lessonId)}${u.rivals.length ? `, most often blocked by ${u.rivals.map((r) => bw.lessonLabel(school, r)).join(', ')}` : ''}\n`);
      return solution.unplaced || solution.required ? 1 : 0;
    }
    case 'check': {
      const school = read(file, m);
      const check = bw.checkPlan(school);
      const bad = check.clashes.length + check.blocked.length + check.acrossBreak.length + check.unplaced.length + check.broken.filter((b) => b.required).length;
      if (o.json) {
        say(JSON.stringify(check, null, 2));
        return bad ? 1 : 0;
      }
      const nameOf = (id: string | undefined): string => [...school.teachers, ...school.classes, ...school.rooms].find((x) => x.id === id)?.name ?? '';
      const when = (day: number, period: number): string => `${school.days[day]!.name} ${school.periods[period]!.name}`;
      for (const c of check.clashes) say(`Clash: ${nameOf(c.id)}, ${when(c.day, c.period)}: ${c.lessonIds.map((l) => bw.lessonLabel(school, l)).join(' / ')}`);
      for (const b of check.blocked) say(`Blocked: ${nameOf(b.id)}, ${when(b.day, b.period)}: ${bw.lessonLabel(school, b.lessonId)}`);
      for (const b of check.acrossBreak) say(`Over a break: ${when(b.day, b.period)}: ${bw.lessonLabel(school, b.lessonId)}`);
      for (const b of check.broken) {
        const rule = school.rules.find((r) => r.id === b.ruleId)!;
        const who = b.who.teacherId ? nameOf(b.who.teacherId) : (b.who.classIds?.map(nameOf) ?? b.who.lessonIds?.slice(0, 3).map((l) => bw.lessonLabel(school, l)) ?? []).join(', ');
        say(`${b.required ? 'Required' : 'Wish'}: ${who}: ${bw.describeRule(school, rule, m)}${b.slots[0] ? ` (${when(...b.slots[0])})` : ''}`);
      }
      say(`${check.unplaced.length} unplaced, ${check.clashes.length} clashes, ${check.blocked.length} blocked, required ${check.score.required}, wishes ${check.score.wishes}`);
      return bad ? 1 : 0;
    }
    case 'export': {
      const school = read(file, m);
      switch (extname(o.out ?? '').toLowerCase()) {
        case '.html': write(bw.exportHtml(school, { messages: m, language })); return 0;
        case '.csv': write(bw.planCsv(school, m)); return 0;
        case '.txt': write(bw.exportGpu001(school)); return 0;
        case '.ics': {
          if (!o.teacher && !o.class) return fail('A calendar needs --teacher or --class');
          write(bw.exportIcs(school, o.teacher ? { teacherId: find(school.teachers, o.teacher).id } : { classId: find(school.classes, o.class!).id }));
          return 0;
        }
        default: return fail('Name the output file with -o, ending in .html, .csv, .txt or .ics');
      }
    }
    case 'publish': {
      const school = read(file, m);
      if (!school.plan.length) return fail('There is no plan yet. Run "bellwerk solve" first.');
      write(bw.exportPhoneHtml(school, { messages: m, language, teachers: !o['no-teachers'] }));
      return 0;
    }
    case 'absent': {
      const school = read(file, m);
      const date = o.date ?? fail('Which day? Add --date 2027-01-31');
      if (bw.dayIndexOf(school, date) < 0) return fail(`${date} is not a school day`);
      const teacher = o.teacher ? find(school.teachers, o.teacher) : undefined;
      if (teacher) school.absences = [...(school.absences ?? []), { id: `cli-${teacher.id}`, kind: 'teacher', refId: teacher.id, from: date, to: date }];
      school.covers = [...(school.covers ?? []).filter((c) => !bw.isVoid(school, c)), ...bw.proposeCovers(school, date)];
      if (o.out && extname(o.out).toLowerCase() === '.html') write(bw.exportCoversHtml(school, date, { messages: m, language }));
      else if (o.out) write(bw.stringifySchool(school));
      else if (o.json) say(JSON.stringify(school.covers.filter((c) => c.date === date), null, 2));
      else {
        const rows = bw.coverRows(school, date, m);
        if (!rows.length) say(m.words.nothingToday);
        for (const r of rows) say(`${r.period.padEnd(4)} ${r.audience.padEnd(14)} ${r.subject.padEnd(14)} ${r.absent} -> ${r.instead || r.kind}${r.room ? `, ${r.room}` : ''}`);
      }
      return 0;
    }
    case 'duties': {
      const school = read(file, m);
      if (!school.dutyPosts?.length) return fail('This school has no "dutyPosts". docs/file-format.md shows how to add them.');
      school.duties = bw.proposeDuties(school);
      if (o.out) write(extname(o.out).toLowerCase() === '.html' ? bw.exportDutiesHtml(school, { messages: m, language }) : bw.stringifySchool(school));
      else if (o.json) say(JSON.stringify(school.duties, null, 2));
      else
        for (const post of school.dutyPosts)
          for (const day of bw.dutyDays(school, post)) {
            const who = school.duties.filter((d) => d.postId === post.id && d.day === day).map((d) => school.teachers.find((t) => t.id === d.teacherId)!.name);
            say(`${school.days[day]!.name.padEnd(10)} ${bw.breakName(school, post.after, m).padEnd(16)} ${post.name.padEnd(16)} ${who.join(', ')}`);
          }
      const open = bw.dutyProblems(school).filter((p) => p.code === 'open').length;
      if (open) status(`${open} duties have nobody left who is at school then\n`);
      return open ? 1 : 0;
    }
    case 'staff':
      write(bw.workloadCsv(read(file, m), m));
      return 0;
    case 'rules':
      for (const r of bw.listRules()) say(`${r.type.padEnd(24)} ${bw.ruleTitle(r.type, m)}  ${JSON.stringify(Object.fromEntries(Object.entries(r.params as Record<string, { default: unknown }>).map(([k, v]) => [k, v.default])))}`);
      return 0;
    default:
      return fail(`There is no command "${command}". See: bellwerk --help`);
  }
}

// `bellwerk rules | head` closes the pipe early, which is fine.
process.stdout.on('error', (e: NodeJS.ErrnoException) => process.exit(e.code === 'EPIPE' ? 0 : 1));

main(process.argv.slice(2)).then(
  (code) => (process.exitCode = code),
  (e: unknown) => {
    // Only bugs deserve a stack trace.
    const known = e instanceof Stop || e instanceof bw.SchoolFormatError || (e instanceof Error && (!!(e as NodeJS.ErrnoException).code || e.constructor === Error));
    process.stderr.write(plain(`${known ? (e as Error).message : (e as Error).stack}\n`));
    process.exitCode = 2;
  },
);
