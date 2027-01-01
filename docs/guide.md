# Bellwerk for schools: a guide

[Deutsche Version](anleitung.md)

This guide is for people who make the timetable at a school. You need no technical knowledge, only a browser and your list of lessons.

> **Please read this first:** Bellwerk is a first version. No school has planned a real year with it yet. For now, use it alongside your current program, and check every plan before you hand it out.

**Contents**

1. [Before you start](#1-before-you-start)
2. [Your first plan](#2-your-first-plan)
3. [Bringing in your own data](#3-bringing-in-your-own-data) from a spreadsheet, Untis or FET
4. [When someone is absent](#4-when-someone-is-absent)
5. [Sharing the plan](#5-sharing-the-plan)
6. [Things that may confuse you](#6-things-that-may-confuse-you)
7. [What doesn't work yet](#7-what-doesnt-work-yet)

## 1. Before you start

Open **<https://deepreturn.github.io/bellwerk/>**. You don't need an account. Choose the language at the top right.

![The start page with the buttons Open the example school, Open or import a file and Start empty](guide/en/start.png)

**Your data stays on your computer.** Bellwerk has no server and remembers the school only in this one browser. This means:

- On another computer or in another browser, nothing is there.
- Clearing the browser data also deletes the school.
- On a shared computer, the next person can see everything.

So click **Save file** at the top right every time you finish working. That file is your backup. You can also use it to continue on another computer: **Files** → **Choose files**.

The arrow ↶ at the top right takes back a mistake. It only works while the page stays open.

## 2. Your first plan

The quickest way to learn Bellwerk is our small practice school: 4 classes, 10 teachers, all names made up.

1. Open [example-lessons.csv](guide/example-lessons.csv) and download it with the arrow icon at the top right ("Download raw file").
2. In Bellwerk, click **Open or import a file** and choose the file.

Bellwerk says "4 classes, 10 teachers and 49 lessons read." At the top, it says "109 not placed" in red. That is correct, because nothing is planned yet. The button **Open the example school** shows a larger school that is already filled in.

### Step 1: Days and periods

Open **School** and enter the name of the school on the left. Then click **Days and periods**.

![Days and periods with the start and end of every period](guide/en/times.png)

- Enter the start and end of every period. Without them you can't make calendars later. The times of the practice school are in the picture.
- Tick **Long break after it** for the period before every long break and for the last period before lunch, in the example for periods 2 and 5. The tick belongs to the period right above it. Otherwise Bellwerk puts double lessons across the break.

**Don't enter lunch as a period.** In the example, period 5 ends at 11:50 and period 6 starts at 13:30. If you enter lunch as a period of its own and leave it empty, it counts as a free period, a gap between two lessons. Such gaps are forbidden for classes unless you change the rules.

### Step 2: Who can't come when?

Under **Classes**, **Teachers** and **Rooms**, **Details** opens a small week. Click the times that are never possible. They turn red. You can also drag over them.

![Class 1a with Wednesday afternoon blocked](guide/en/class.png)

For the practice school:

- Block Wednesday afternoon (periods 6 to 8) for class 1a. Then click **Block these times for all classes too**. There is no confirmation. To check, open **Details** for another class.
- Block all of Friday for Claire Rochat.

Only block what is truly impossible. For "rather not" there are wishes, see step 4.

### Step 3: The lessons

**Lessons** lists who teaches what to whom. **Edit** changes an entry and **Add** makes a new one. The important field is **Periods per week**:

| You write | It means |
| --- | --- |
| `4` | four single periods |
| `2+1+1` | one double and two singles |
| `2+2` | two doubles |
| `1x2` | just one double |
| `2` | **two singles**, not a double |

**Several rooms** on one entry mean "any one of these", not "all of them".

**Half classes** are set up in the class, under **Details** → **Groups**. Groups in the same **Division** may have lessons at the same time, but don't have to. If they always should, add the rule **At the same time** and choose the two entries.

### Step 4: The rules

**Rules** starts with five common rules. Choose more at the top right in the list **Add rule**. Some appear twice, once for classes and once for teachers.

![The rules, with the new rule Afternoons, at most at the bottom](guide/en/rules.png)

- **Required** rules must be kept. Each one makes it harder to find a plan.
- A **Wish** is kept where possible. The **Weight** says how important it is, from 1 to 10.

To practise, add the rule **Afternoons, at most** for teachers, with **From period** 6 and **At most** 3.

Our advice: start with few required rules. Add more once you have a first plan.

### Step 5: Plan

Click **Plan timetable**. The practice school is ready within seconds. Large schools take up to two minutes.

![The finished timetable of class 1a](guide/en/plan.png)

The result is at the top. Green means no clashes and all required rules kept. On the left you switch between classes, teachers and rooms. Your plan will look different from our picture, because every run finds another one. After the import, all subjects are also grey. Choose colours under **School** → **Subjects**.

The two buttons at the top right do different things:

- **Improve plan** continues from the current plan.
- **Plan timetable** starts again from scratch. Only locked lessons (see step 6) stay where they are.

### Step 6: Adjust by hand

Click a lesson. Every time in the week now shows whether the lesson can go there:

![A selected lesson, with the week coloured green, yellow and red](guide/en/move.png)

- **Green:** it fits.
- **Yellow:** possible, but it breaks a required rule or no suitable room is free.
- **Red:** someone is busy or blocked.

Point at a time to see the reason on the right. Click to move the lesson there. Clicking red moves it too and causes a clash. Use ↶ to go back.

**Lock** keeps a lesson where it is when you plan again. You can still move it by hand.

### When it doesn't work out

Sometimes no plan is possible. Then the reason appears above the timetable:

![The message This can't work yet with four reasons](guide/en/impossible.png)

Here Claire Rochat is only at school on two days, but her four lessons with each class should be on different days. You can give her more times, turn the lessons into two doubles (`2+2`), or relax the rule **Spread over the week**.

If there is no such message and lessons are still left over, they are listed below the plan under **Not placed yet**. It often helps to click **Improve plan**, turn a required rule into a wish, or offer more rooms.

## 3. Bringing in your own data

Every import **replaces** the open school. Save it as a file first if you still need it. Then read the green message: it says what Bellwerk changed or left out.

### From a spreadsheet (Excel, LibreOffice, Numbers)

One row is one subject for one class or group:

| class | group | subject | teacher | periods | room | week |
| --- | --- | --- | --- | --- | --- | --- |
| 1a | | German | Sandra Meier | 2+1+1+1 | 101 | |
| 1a | Group 1 | Textiles | Monika Ammann | 1x2 | Textile room | |
| 1a | Group 2 | Workshop | Peter Hofer | 1x2 | Workshop room | |
| 1a, 1b, 2a, 2b | | Choir | Elena Rossi | 1 | Music room | A |

- **class**, **subject**, **teacher** and **periods** are needed. The rest is optional. The titles must be in the first row.
- Separate several classes, teachers or rooms with a comma. A slash separates too: the class `1/2` would become two classes.
- Always write names exactly the same. "S. Meier" and "Sandra Meier" become two people.
- **week** usually stays empty. Only lessons that take place every other week have `A` or `B`.

Save the table as CSV. In Excel, choose **Save As** and then **CSV UTF-8**. Bellwerk can't read a normal Excel file (.xlsx). If it says "The table needs a column for: …", a required title is missing in the first row.

You can use our [practice file](guide/example-lessons.csv) as a template. **Files** also has an **Empty lesson table**. It contains a few sample rows that you need to delete.

The period times and blocked times are still missing now: continue with [step 1](#step-1-days-and-periods).

### From Untis

Untis can write its data as text files. Look in Untis under **File** → **Import/Export**. The exact names depend on your version, and we could not check them in Untis ourselves. The [Untis help](https://webhelp.untis.com/HTML/WebHelp/uk/untis/hid_export.htm) describes the files.

| File | Contents | |
| --- | --- | --- |
| GPU002.TXT | lessons | needed to plan again |
| GPU001.TXT | existing timetable | if you want to keep using it |
| GPU003, 004, 005, 006 | classes, teachers, rooms, subjects | recommended, otherwise you only see short names |
| GPU016.TXT | time requests | recommended |

Don't rename the files. In Bellwerk, click **Choose files** and select all the files at once. One after the other doesn't work, because every import replaces the one before.

![The message after an Untis import](guide/en/untis.png)

The text files don't contain everything. Check these afterwards:

- **Groups and A/B weeks are missing.** If two half classes have lessons at the same time, Bellwerk reports clashes ("class with two lessons at once"), as in the picture. Create groups in the class and assign them to the lessons. Lessons that share one number in Untis are split into groups automatically.
- **Time requests:** −3 becomes "blocked". For teachers and classes, −2 and −1 become wishes. Everything else is left out, such as positive values and requests for whole days or subjects.
- **Planning rules** from Untis are missing. You start with the five common rules.
- **Period times** are missing.

### From FET

Choose your normal FET file (`.fet`). Bellwerk reads classes, groups, teachers, rooms, activities, locked times and many rules. Rules about buildings, for example, are missing. After the import, everything missing is listed under **Left out**.

After any import, open **Staff** and compare the periods of each teacher with your own numbers. That is the quickest way to notice if something is missing.

## 4. When someone is absent

Open **Substitutions** and choose the date at the top.

1. Under **Absent**, choose a teacher, a class (on a trip, for example) or a room.
2. Choose the name. The absence starts on the date at the top. For several days, set **To** to the last day. For part of a day, set **From period** and **To period**. Over several days, **From period** counts for the first day and **To period** for the last.
3. Click **Add absence**. The lessons affected appear below, all marked **Open**.
4. Click **Fill in proposals**. Bellwerk enters someone who is free for every lesson. If nobody is free, the lesson stays open.
5. **Check every proposal.** **Change** shows who else could do it and why.

![Substitutions with a ranked list of people who can step in](guide/en/covers.png)

People who know the class, teach the subject and are at school anyway come first. "0 in 4 weeks" shows how often someone has stepped in recently. Bellwerk may also propose someone who doesn't teach the subject. Instead of a substitute you can choose **Cancel lesson** or **Self-study**.

Bellwerk **notifies nobody**. Call or write to people as you do now. **Print list** opens a page for the notice board or to save as a PDF:

![The printed list of substitutions](guide/en/cover-list.png)

**Privacy:** the field **Reason** is optional. The printed list doesn't show the reason, but the saved Bellwerk file contains it. Don't write illnesses there.

If a **class** is absent, its lessons drop out and don't appear in the list. Its teachers are then preferred as substitutes.

For several days, go through them one by one: change the date, fill in the proposals, check.

If someone comes in after all, remove the absence with **×**. What you entered for it then goes away too.

If you have **A and B weeks**, the page asks for **A day in an A week** as long as that date is missing. Until then it lists the lessons of both weeks.

**Be careful when planning again:** if substitutions are entered for today or later, Bellwerk asks before **Plan timetable** and **Improve plan**. Lessons can move to other times, and the substitutions may then no longer fit. Check them afterwards.

You plan **Break duty** on the page with that name: add a place, then click **Share out open duties**. If someone is absent later, their duty also appears under the substitutions.

## 5. Sharing the plan

Everything is under **Files**, most of it in **Save and share**. Except for the Bellwerk file, this only works once a timetable is planned.

![The Files page with all formats for sharing](guide/en/files.png)

| Button | What it's for |
| --- | --- |
| **All timetables as a page to print** | for the staff, for printing or as a PDF |
| **Save page for phones** | for students, parents and teachers, with the substitutions |
| **Table for Excel** | for further work |
| **Untis format GPU001** | for programs that read the timetable from Untis |
| **Bellwerk file** | your backup, or for another person who continues planning |

**The page to print** is a single file with all classes, teachers and rooms. It opens in any browser. When printed, each timetable starts on a new page.

![The page to print](guide/en/print.png)

It contains the timetables and names of all teachers. Before you put it on the school's website, find out whether you may show this in public. Otherwise, print only the pages of the classes as a PDF.

**The page for phones** shows everyone their own timetable, day by day and with the substitutions. You find it at the bottom of the **Files** page, under **Timetables for phones**.

<img src="guide/en/phone.png" alt="The page for phones: the choice of timetables on the left, the day of class 1a with a substitution on the right" width="600">

1. Decide whether **Teachers can look up their own timetable** stays ticked. Without the tick, there are only the timetables of the classes. These also contain the names of the teachers.
2. Check the page with **Look at it first**.
3. Click **Save page for phones** and put the file on your school's website. Everyone who can open it can read all of it. If it is only meant for your school, it belongs in a protected area.

Bellwerk uploads nothing by itself. **Replace the file after every change**, for example when you have entered substitutions in the morning. The page contains the changes of the next four weeks. It doesn't contain the reasons for absences.

**A calendar** for Outlook, Google or a phone is under **Calendar for one person or class**: choose the person or class and click **.ics**. It needs the start and end of every period, and the first and last day of school under **Term**. If you have A and B weeks, also fill in **A day in an A week**. Three things to know:

- First enter the **Holidays**, right below the term. Each entry needs a **Name**. For a single day, leave **To** empty. The calendar then shows no lessons on those days, and the substitutions treat them as days without school. Bellwerk doesn't know any holidays by itself.
- The file is a snapshot. It contains the substitutions entered so far, but later changes don't arrive by themselves.
- There is one file per person or class. The browser version can't make all of them at once.

## 6. Things that may confuse you

- **"Nothing to fix here" although the top shows red.** The right side only lists open points of the class or person you have selected. Usually it also says where the others are. A red number on the left shows where something is open.
- **"groups" as a division.** Groups from a spreadsheet get this name. You can leave it.
- **"Print list" does nothing.** The browser has probably blocked the new window. Allow pop-ups for this page.
- **"30.5 periods" for a class.** Lessons every other week count half, and lessons of groups are not part of this number.

## 7. What doesn't work yet

- Two people can't work on the same plan at the same time. Whoever continues needs the latest file.
- Bellwerk sends no messages. The page for phones shows what you last put on the website.
- With very tight requirements, lessons may be left over even if a solution might exist.

## Tell us what doesn't fit

Did you try Bellwerk with your school's data? That helps us most. [Write to us](https://github.com/DeepReturn/bellwerk/issues/new) with the number of lessons and teachers, what was left over and what was hard to find. You need a free GitHub account for this. What you write is public: don't use real names of students or teachers.

---

The pictures show Bellwerk in early January 2027. The practice school and all names are made up. Untis is a trademark of Untis GmbH. Bellwerk has no connection to Untis GmbH or FET.
