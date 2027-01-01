# Changelog

## 0.2.0 (2027-01-01)

- A page for phones: students, parents and teachers look up their own timetable with each day's substitutions. The school saves it as one file and publishes it itself. Also as `bellwerk publish`.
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
- More reasons are found before planning why a timetable can't work: all rules about one person's week together, lessons that share too few possible times, and rules about order and time that leave no time at all.
- Fixed: when a substitute falls ill too, their lessons and break duties are open again. In A and B weeks, break duties only go to teachers who are at school that week.
- Fixed: the FET import knows weekdays by their names, so a week that starts on Sunday gets the right dates. It also keeps the rooms of a finished timetable, tells a subject without a visible name from any subject, and no longer counts mornings and afternoons as days.
- Fixed: undo while the planner runs stops it. Before, its result could land on the changed school, and the school was gone after a reload. A date with a five-digit year could do the same.
- When a browser can no longer read its kept school, the start page offers it as a file instead of staying silent. Two open tabs no longer overwrite each other.
- Fixed: number fields, the periods of a lesson and names found by search can be typed again without losing anything on the way. Removing a period moves absences and rules along. A sixth day can be reached in the timetable.
- Fixed: lessons of A weeks and of B weeks no longer count as meeting in the rules about the same time and the same day.
- Fixed: a plan is never called perfect when parallel lessons share a class or a teacher, and the check finds lessons that run over a break.
- Fixed: moving a lesson takes the right block of parallel lessons along. Before, the saved file could be refused.
- Fixed: days that don't exist, such as 31 February, and blocked times of groups outside the week are refused. The printed duty plan shows everyone assigned, and blocked times are no gaps in the staff list.
- An absence over several days can start in the middle of the first day and end in the middle of the last one. Removing an absence takes back what was decided for it, and a school with A and B weeks is asked for the date of an A week.
- The lesson table reads "Week A" too, and says so when a week is neither A nor B.
- Errors in a broken file are shown in the reader's language, and a double lesson can be moved down by one period with the mouse.
- Fixed: a file with odd contents, such as a negative limit or a week of 10,000 periods, could leave the app blank or frozen.
- Dates are shown the way each language writes them, and one clash is no longer "1 clashes".
- Fixed: the GPU001 export keeps period 0 and the real weekdays.

## 0.1.0 (2026-12-31)

First version: planner with 23 rules, reasons why a plan can't work, moving lessons by hand, substitutions, import of FET, Untis and CSV files, export to HTML, CSV, iCalendar and GPU001, break duty, workloads, command line, and a web app in English, German, French and Italian.
