# Bellwerk

**School timetables and daily substitutions, planned on your own computer. Free and open source.**

![Bellwerk plans the example school in a few seconds, shows where a lesson can go and fills in substitutes for an absent teacher](docs/demo.gif)

**[Try it in your browser](https://deepreturn.github.io/bellwerk/)**, without an account. The recording shows the example school in real time.

Bellwerk is an open source alternative to timetabling programs such as Untis. Enter lessons, teachers and rooms, and it plans the week. It runs in the browser without an account or a server, and the school's data stays on the computer until you publish something yourself.

- **Plans the whole week.** Groups across classes, team teaching, double lessons, A and B weeks, several possible rooms, and 31 rules that can each be required or a wish.
- **Says why it doesn't fit.** If a teacher has more periods than free times, or six classes need the only lab, Bellwerk names it instead of searching forever.
- **Shows where a lesson can go.** Pick a lesson and every time in the week turns green, yellow or red, with the reason. Then drag it there.
- **Handles sick calls.** Enter an absence and get ranked substitutes: who is free, knows the class, teaches the subject and has not stepped in too often. Then print the list.
- **Shows everyone their own week.** Save one page for phones and put it on the school's website. Students, parents and teachers pick their class or name and see each day with its substitutions.
- **Shares out break duty.** Only people who are at school anyway get a duty, and those who teach more get more. If someone is absent, the duty shows up next to their lessons.
- **Keeps an eye on workloads.** Periods against the contract, free periods, duties and substitutions for every teacher, also as a table for Excel.
- **Reads what you have.** FET files, Untis text exports (GPU001 to GPU006 and GPU016) and plain spreadsheets.
- **Gives it back.** Printable pages, CSV, calendars (.ics), Untis GPU001 and an open JSON format.
- **English, German, French and Italian.** Another language is one file per package.

> **This is an early version.** No school has planned a real year with it yet. Check a plan before you use it, and [tell us what doesn't fit your school](CONTRIBUTING.md#try-it-with-your-school).

![Substitutions with ranked proposals](docs/substitutions.png)

## Try it

**[Open Bellwerk in your browser](https://deepreturn.github.io/bellwerk/)**, open the example school and press **Plan timetable**. The page only delivers the app. What you enter stays in your browser.

New to it? The guide for schools shows the first plan, imports, substitutions and sharing step by step, with pictures: [Deutsch](docs/anleitung.md) · [English](docs/guide.md).

To run it from the code, you need [Node.js](https://nodejs.org) 22.12 or newer.

```sh
git clone https://github.com/DeepReturn/bellwerk.git
cd bellwerk
npm install
npm run dev
```

`npm run build` also writes `apps/web/dist/bellwerk.html`. That one file is the whole app. It works offline with a double click, so you can put it on a USB stick or a school share.

## Timetables on the phone

<img src="docs/phone.png" alt="The day of class 7b on a phone, with a substitution" width="320">

**Files > Save page for phones** writes one HTML file. Put it on your school's website, in a protected area if only your school should see it, and replace it whenever something changes. An open page notices the new version by itself. Each class and teacher has an own address, such as `phone.html#class=7a`, to bookmark or pass on.

The page needs no account and talks to no other server. It contains names of classes, teachers and rooms, and the changes of the next four weeks. It leaves out reasons for absences, e-mail addresses and workloads, and teachers' own timetables if you want.

## Command line

Bellwerk is [on npm](https://www.npmjs.com/package/bellwerk). With Node.js installed, these commands work in any folder:

```sh
npx bellwerk demo -o school.json
npx bellwerk solve school.json -o planned.json
npx bellwerk check planned.json
npx bellwerk export planned.json -o timetables.html
npx bellwerk publish planned.json -o phone.html
npx bellwerk absent planned.json --date 2027-02-01 --teacher "Beat Keller"
npx bellwerk duties planned.json
```

`solve` runs one search per processor core and keeps the best plan. Bring your own data with `npx bellwerk import <file or folder> -o school.json`. `npx bellwerk template` writes a spreadsheet to fill in. There a lesson of `2+1+1` periods is one double and two singles, and `1x2` is one double alone. `npx bellwerk` without a command lists all of them, among them `diagnose`, `staff` and `rules`.

## Library

```sh
npm install bellwerk
```

```ts
import { checkPlan, demoSchool, diagnose, solve } from 'bellwerk';

const school = demoSchool();
console.log(diagnose(school)); // reasons why no plan can work, here none
const { plan, unplaced } = await solve(school, { timeMs: 10_000 });
console.log(unplaced, checkPlan({ ...school, plan }).clashes);
```

The package has no dependencies and runs in Node.js and in browsers. The file format is described in [docs/file-format.md](docs/file-format.md).

## What it can't do yet

- **Very tight schools.** The planner searches for a good plan and does not try every possibility. With many strict rules it can leave a few lessons open or a required rule broken. It always tells you which.
- **Untis imports are partial.** Untis text files leave out most planning rules, groups and A/B weeks. After an import Bellwerk lists what it left out or changed.
- **Some FET rules are skipped,** for example those about buildings, activity tags and terms. The import lists them.
- **One planner at a time.** There is no shared server. The page for phones shows what you published last, and it can't send notifications.

## Help build it

Every school has a rule nobody else thought of. In Bellwerk a rule is one small object and one test line, and a language is one text file per package. [CONTRIBUTING.md](CONTRIBUTING.md) shows both step by step. Reports from people who plan timetables are just as useful as code.

## Maintainer

[Luca Kern](https://github.com/LucaKern), [DeepReturn](https://github.com/DeepReturn)

## License

[MIT](LICENSE). Untis is a trademark of Untis GmbH. Bellwerk is an independent project with no connection to Untis GmbH or to FET.
