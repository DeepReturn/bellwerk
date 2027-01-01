# Changelog

## 0.2.0 (2027-01-01)

- Better plans for tight schools. The planner weighs every possible time of a lesson, moves up to three more lessons out of the way, clears whole afternoons for the new afternoon rule, and tries different settings in searches that run side by side.
- Five new rules: last lesson of the day, side by side, on the same day, at most so many at the same time, and at most so many at certain times.
- Three new rules for teachers: free periods per day, working days at least, and afternoons at most. The FET import reads them too.
- The French and Italian texts were read through again, and about thirty of them are clearer.
- A teacher's break duties show up in the timetable view. Thank you, [@itshussainsprojects](https://github.com/itshussainsprojects)!
- The example school, a new school and the days of an Untis import come in the chosen language.
- A lesson that is one double period can be entered as `1x2`, in the app and in lesson tables.
- The timetable names who has open points when there is nothing to fix for the person shown, and Excel files get a message that says what to do.
- "On different days" can ask for more than one day in between, and "One after the other" follows the order in which the lessons were picked.
- Rules about several lessons can look at single blocks of a lesson (`blocksOf` in the file format).
- The FET import reads many more rules, among them those about single activities. Rules and blocked times for a whole year now reach all its classes. Before, blocked times of a year were lost without a notice.
- Files with a broken name, rule or absence, or with a week far too long, are refused with a reason. Before, such a file could leave the app blank, also after a reload.
- School holidays can be entered next to the term dates. Calendars, substitutions and break duties leave them out.
- Blocked times of one class or teacher can be added to all others with one click, for example for a free Wednesday afternoon.
- Planning again asks first when substitutions are entered for today or later.
- The notes of the import, the table for filling in lessons and the Excel export are now in German, French and Italian too. The import reads the column titles of all four languages.
- Fixed: when a substitute falls ill too, their lessons and break duties are open again. In A and B weeks, break duties only go to teachers who are at school that week.
- Fixed: the FET import knows weekdays by their names, so a week that starts on Sunday gets the right dates. It also keeps the rooms of a finished timetable.
- Fixed: the GPU001 export keeps period 0 and the real weekdays.

## 0.1.0 (2026-12-31)

First version: planner with 23 rules, reasons why a plan can't work, moving lessons by hand, substitutions, import of FET, Untis and CSV files, export to HTML, CSV, iCalendar and GPU001, break duty, workloads, command line, and a web app in English, German, French and Italian.
