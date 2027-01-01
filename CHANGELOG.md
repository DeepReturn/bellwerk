# Changelog

## Not released yet

- A page for phones: students, parents and teachers look up their own timetable with each day's substitutions. The school saves it as one file and publishes it itself. Also as `bellwerk publish`.
- Better plans for tight schools. The planner weighs every possible time of a lesson, moves up to three more lessons out of the way, and tries different settings in searches that run side by side.
- Five new rules: last lesson of the day, side by side, on the same day, at most so many at the same time, and at most so many at certain times.
- Three new rules for teachers: free periods per day, working days at least, and afternoons at most. The FET import reads them too.
- The French and Italian texts were read through again, and about thirty of them are clearer.
- A teacher's break duties show up in the timetable view. Thank you, [@itshussainsprojects](https://github.com/itshussainsprojects)!
- The example school, a new school and the days of an Untis import come in the chosen language.
- "On different days" can ask for more than one day in between, and "One after the other" follows the order in which the lessons were picked.
- Rules about several lessons can look at single blocks of a lesson (`blocksOf` in the file format).
- The FET import reads many more rules, among them those about single activities. Rules and blocked times for a whole year now reach all its classes. Before, blocked times of a year were lost without a notice.

## 0.1.0 (2026-12-31)

First version: planner with 23 rules, reasons why a plan can't work, moving lessons by hand, substitutions, import of FET, Untis and CSV files, export to HTML, CSV, iCalendar and GPU001, break duty, workloads, command line, and a web app in English, German, French and Italian.
