# Contributing

Thank you for helping. You don't have to write code: a description of a rule your school needs, or a file that imports wrongly, is a real contribution. Remove real names of students and teachers before you attach a file.

## Try it with your school

The most useful report comes from someone who plans a real timetable. Import your file (FET, Untis text files or a table), press **Plan timetable**, and [tell us](https://github.com/DeepReturn/bellwerk/issues/new) how many lessons and teachers you have, what was left open, which rule was missing, and what was hard to find.

## Set up

```sh
npm install
npm run dev        # the app, with live reload
npm test           # tests of the planner and the file formats
npm run typecheck
npm run build && npm run e2e   # the app in a real browser, needs `npm i --no-save playwright && npx playwright install chromium`
```

| Folder | What is in it |
| --- | --- |
| `packages/bellwerk/src/rules` | the rules |
| `packages/bellwerk/src/solver.ts` | the planner |
| `packages/bellwerk/src/substitute.ts` | who can step in |
| `packages/bellwerk/src/duties.ts` | break duty |
| `packages/bellwerk/src/io` | file formats |
| `packages/bellwerk/src/locales` | texts of rules and messages |
| `apps/web/src` | the app, with its texts in `texts` |

## Add a rule

As an example, here is a rule that keeps Friday's last period free, or that of any other last day.

1. Add it to the list in [`rules/person.ts`](packages/bellwerk/src/rules/person.ts). Rules about people see one teacher's or class's week. Rules about lessons are in `lesson.ts` next to it.

   ```ts
   personRule({
     type: 'teacher.lastDayEndsBy',
     scope: 'teacher',
     params: { period: { kind: 'period', default: -2 } }, // -2 is the second to last
     check(view, { period }, report) {
       const day = view.days - 1;
       const late = view.last(day) - period;
       if (late <= 0) return 0;
       report?.([[day, view.last(day)]]);
       return late;
     },
   }),
   ```

   `check` returns 0 if the rule is kept, and otherwise how badly it is broken. The planner calls it very often, so don't create arrays or objects outside of `report`.

2. Add its title and text to every file in [`locales`](packages/bellwerk/src/locales).
3. Add a plan that breaks it and one that keeps it to `CASES` in [`rules.test.ts`](packages/bellwerk/test/rules.test.ts).

That is all. The planner, the checks, the command line and the app pick it up from there.

## Add a language

Copy `en.ts` in [`locales`](packages/bellwerk/src/locales) and add it to `index.ts` there. Then copy `en.ts` in the app's [`texts`](apps/web/src/texts) and add it to [`i18n.ts`](apps/web/src/i18n.ts). The type checker and the tests name every text that is missing.

The French and Italian texts were not written by native speakers. If you work at a school that speaks one of these languages, corrections to `fr.ts` and `it.ts` are welcome. Say where you are from, because words differ between countries.

## Pull requests

- One topic per pull request, with a test for changed behaviour.
- A change to the planner should not make plans worse. Say in the pull request which schools you compared, with the same time and several seeds.
- Bellwerk is MIT licensed. Don't copy code from FET, which is AGPL. Reading its file format is fine.
