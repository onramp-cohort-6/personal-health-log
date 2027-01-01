# The diary: technical design

## Problem

People with chronic or recurring conditions see their doctor for a few minutes, often weeks or months apart. By then they have forgotten much of what happened in between: when symptoms came, how bad they were, how they slept and which doses they missed. The doctor has to rely on that memory. Patients need a quick way to record each day as it happens, and to turn those records into a short report for their doctor. A health diary is also very personal, so they must be able to keep it private and choose exactly what they share.

## About this document

How we turn the diary in the v0 prototype into a working feature on the real system. [`diary-implementation.md`](diary-implementation.md) lists the steps and files that build it. [`schema.md`](../schema.md) describes the tables as they are, and wins where the two disagree.

This covers recording and finding diary entries, sleep and medications. Two features build on it next, each with its own design:

1. **Reports:** the patient chooses a period and what to include, gets a short report made from the diary, and shares it with the doctors they choose.
2. **The doctor's view:** a doctor reads the reports shared with them, and adds private notes.

## What the patient gets

One page, the diary, where a patient records how they are. It opens on today and has three views, built in this order:

1. **Day:** everything recorded for one day: entries, sleep and medications. This is where all recording happens.
2. **Calendar:** a month at a glance, showing which days have entries.
3. **Search:** finding past entries by a word, a symptom or a mood.

The search field is always visible at the top of the page. Beside it, one icon button switches between Day and Calendar. It shows the icon of the view it leads to, and screen readers hear "Show calendar" or "Show day". Switching view clears the search.

Only the patient can open the diary. A doctor or an admin gets the existing "no access" page, and the API refuses them separately.

**Not in this design:** describing a day to an AI, reminders, visits, sleep quality, medications suggested by a doctor, and the patient dashboard with its averages.

## How it fits the system

The diary adds no new kind of machinery. Each feature goes through the layers the API already has. `GET /entries` uses all of them except the pipe, because it takes no input.

```mermaid
flowchart TB
    subgraph web["Web app (Next.js)"]
        page["Diary page"] --> hooks["SWR hooks, one per resource"]
        hooks --> client["lib/api.ts: adds the cookie and X-Clinic-Id"]
    end
    subgraph api["API (NestJS)"]
        guards["AuthGuard, then ClinicScopeGuard: PATIENT only"] --> pipe["ZodValidationPipe: checks the shape"]
        pipe --> service["Feature service: checks the diary's rules"]
        service --> scoped["Scoped client: only this patient's rows, in this clinic"]
    end
    contracts["packages/contracts: the shapes both sides use"]
    client --> guards
    scoped --> db[("Postgres: ranges, links and overlaps")]
    contracts -.- hooks
    contracts -.- pipe
```

Each layer has one job, and a mistake in one is caught by the next:

- **The guards** decide who is calling and in which clinic. The patient's identity always comes from their membership, never from the request.
- **The pipe** checks the shape: a mood is a number from 1 to 5, a date looks like a date.
- **The service** checks what needs other rows or the clock: an entry has some content, a time is not in the future, a symptom belongs to this patient.
- **The scoped client** limits every query to the patient's own rows. A request for someone else's entry finds nothing, so the answer is 404, the same as for an entry that does not exist.
- **The database** refuses what must never be stored, such as overlapping sleep, even if the service has a bug.

One consequence shapes the services. The scoped client refuses to follow links from one table into a patient's other rows, because Prisma would not filter them. A service therefore reads entries and their symptoms as two queries and joins them in code, and writes them as two steps in one transaction.

**Symptom names are always read from the symptoms table,** never by following the link from an entry's symptom. The table read is limited to the library and the patient's own names, while Prisma follows a link without checking the owner. Two protections keep another patient's symptom private: the service refuses its ID when an entry is saved, and the scoped client refuses any query that follows that link.

## The app shell

The top navigation bar is replaced by one sidebar, the same on desktop and phones. A burger button in the top bar opens and closes it at every width. When closed it is fully hidden, not reduced to icons as in the prototype. On a wide screen it pushes the page aside. Below 768 px it slides over the page and closes when a link is chosen. The prototype's bottom tab bar is not built.

The top bar keeps the clinic selector and the account menu. The sidebar shows only pages that exist: **Diary** for patients, **My patients** for doctors, and **Members** for admins. A doctor with several clinics also has **Your clinics**, because doctors choose a clinic after signing in. Everyone else goes straight to the clinic they used last. Each link is added together with its page.

It is built from shadcn's sidebar component, which supports this behaviour. The members pages will use the same layout.

**Component library.** Before any new screen, the web app moves from Radix to Base UI, the library under shadcn's components. The prototype is built on it, so its code can be reused with fewer changes, and it is now shadcn's default.

**Start page.** The diary is where a patient lands after choosing a clinic. The current patient dashboard is removed, along with `GET /entries`, until we build a real one: it is mostly placeholders, and its one real part, the entries list, moves to the diary. Doctors still land on their patients, and an admin who is not a doctor lands on Members.

**Addresses.** The diary lives at `/clinics/[clinicId]/diary`, so the clinic stays in the address like every other clinic page. The day and view are in the address too (`?date=2026-12-20`, `?view=calendar`), so the back button and a page refresh work. Search words are kept out of it, because an address stays in the browser's history and may name a symptom.

## Days, times and time zones

This is the part most likely to go wrong, so it has one rule: **the browser says what the patient's clock and calendar show, and the server works out the exact moment.**

Every new record sends a local date, a local time and the device's time zone. An edit sends only the time, and keeps the saved date and zone. The server turns them into a moment and stores all of it: the moment for ordering and durations, the date for "which day is this on", and the zone so the screen can show the time the patient saw. One shared helper does the conversion for entries, sleep and doses. It has its own small package, `packages/time`, because the API needs it to save times and the browser needs it for the line under the sleep form, while `packages/contracts` holds data shapes only. It uses the `temporal-polyfill` library, which supplies JavaScript's built-in `Temporal` feature until Node and every browser we support have it built in. Node has it from version 26, and the project is on 24. Safari on iPhone does not have it yet. The library can then be removed without rewriting the helper.

**A diary day runs from 4 am to 4 am, not from midnight.** Someone still awake at 00:20 on Monday is, to them, still having Sunday. The diary opens on Sunday as "Today" and moves on at 4 am. The app cannot know when a patient goes to sleep, so it uses a fixed hour.

- **On a diary day, a time before 04:00 means the night after it.** 00:20 on Sunday's page is saved as Monday 00:20, stored under Sunday, and shown as "Mon 00:20". The browser and the server use the same helper, so they always agree.
- **Everywhere in this design, "day" and "today" mean the diary day,** including when a medication changes or stops, and in the calendar's counts.
- **Sleep is the one exception.** It belongs to the calendar date the patient woke up. Otherwise someone who wakes at 03:00 and goes back to sleep would have one night split over two days.
- **A page left open past 4 am** moves to the new day when the patient comes back to it, so a morning entry is not saved under the day before.
- **A page still in use at 4 am** has not moved yet. So when the time is "now", the app takes both the day and the time from the clock at the moment of saving. An entry saved at 04:02 on Monday from Sunday's page goes under Monday, and the page moves there. Sending Sunday with 04:02 would save it a day early. A scheduled dose stays on its own day: Sunday's 23:00 dose is saved as Sunday's, taken on Monday at 04:02. A time the patient typed still belongs to the day on screen.
- **The day on screen is loaded again whenever the patient comes back to the page,** so a page left open on another device is rarely out of date. What was typed stays.
- **Limits:** an early riser still sees the day before until 4 am, so a 05:00 dose taken at 03:50 can only be recorded from 4 am, a few minutes off. For someone who works nights, 4 am may be the middle of the day. A personal setting could come later.

Other rules for times:

- **Travel:** an entry, a dose or a period of sleep stays on the day it was recorded for, wherever the patient is later. Editing it uses the zone it was saved with, not the current one.
- **Limits of travel:** something added to a past day uses the zone the patient is in now. The day and the time on screen are right, and only the exact moment is off by the time difference. A period of sleep has one zone, so its length is off by the same amount when the patient falls asleep in one zone and wakes in another. After a flight west, it can be the day before again, and what was recorded on the later day shows once that day begins there.
- **Clock changes:** some local times do not exist. In Beirut the clocks go forward at midnight, so on 29 March 2026 there was no 00:30. The helper moves such a time forward by the missing hour. When the clocks go back and a time happens twice, it takes the first, which is the likelier one for a bedtime. If the patient meant the second, that night's sleep is an hour too long, and the form does not offer the choice.
- **The future:** a date or time that has not happened yet in the patient's zone is refused by the server, not only by the form. A minute or two is allowed, because device clocks differ.

## The Day view

```mermaid
flowchart TB
    nav["Date navigator: previous, next, back to today"] --> form["Add an entry: mood, note, symptoms, time"]
    form --> sleep["Sleep: periods, total, Add sleep"]
    sleep --> meds["Medications: due this day, when needed, Add medication"]
    meds --> list["Entries: newest first, each with edit and delete"]
    list -. "edit" .-> panel["Side panel: the same fields"]
```

The order follows the prototype. The next-day button is disabled on today, so the patient can go back to fill in a forgotten day but never forward.

One request loads the whole day. This keeps the cards consistent with each other and lets the page show a single loading state. After any change, the page asks for that day again and does not patch its own copy, because one change can affect several cards: changing a medication changes which doses are due. While a save is in progress its button is disabled, so a double tap cannot save twice.

### Entries

An entry holds an optional mood, an optional note, any number of symptoms with a severity from 1 to 5, and a time. It needs at least one of the first three. The save button stays disabled until there is something to save.

**Adding** uses the form on the page. On today, the time defaults to the moment of saving unless the patient sets it. On a past day it starts empty and must be filled in, because "now" would be a guess. The prototype's second "Add entry" button is not built.

**Editing** opens the side panel with everything filled in. All fields can change, including the time, but not the date. The panel sends the whole entry back, and the server replaces its contents. **Deleting** asks for confirmation, then removes the entry and its symptoms for good.

**A symptom name of the patient's own goes when no entry uses it any more.** After an entry is deleted or edited, the server checks the patient's own names that it used, and deletes those that no other entry uses. Otherwise a private or misspelt name would stay as a chip with no way to remove it. Library names always stay. If the patient deletes the only entry with a name they wanted to keep, they type it again.

**Symptoms** are chosen from chips: the shared library first, then the patient's own. Typing a name that is not there adds it. A new name is saved together with the entry, not when it is typed, so an abandoned form leaves nothing behind. The server first looks for the name, ignoring case, in the library and then in the patient's own list, and creates it only if both miss. Typing "headache" therefore picks the library's "Headache" and does not split later counts in two. The same symptom twice in one entry is refused with "You added Headache twice." The characters `%` and `_`, which a database reads as "any text" and "any one character", are treated as plain text. Otherwise "h%" would pick "Headache".

```mermaid
sequenceDiagram
    actor P as Patient
    participant W as Diary page
    participant A as Entries service
    participant D as Database
    P->>W: Mood 2, "Bad headache", Headache 4/5, 13:00
    W->>A: The entry, with date, time and time zone
    A->>A: Has content? Not in the future? Work out the moment
    A->>D: Find the symptoms this patient may use
    A->>D: In one transaction: save the entry, then its symptoms
    A-->>W: The saved entry
    W->>A: Load the day again
    W-->>P: The entry at the top of the list, and an empty form
```

If the save fails, the form keeps what the patient wrote and shows the reason.

### Sleep

The prototype's single number of hours is replaced by a list of periods, because a day can hold a night, a nap, or a night in two parts. The card shows each period with its length, and the total for the day.

Adding one asks for two times, "Fell asleep" and "Woke up", and no dates. The period belongs to the calendar date the patient woke up, which is the date on screen. The 4 am rule does not apply here, so waking at 03:00 on Sunday's page means Sunday 03:00. A sleep that ends between midnight and 4 am therefore belongs to a page that opens at 4 am, and can only be added from then. During those hours, today's form says so: "Woke up after midnight tonight? You can add that sleep from 4 am." If the first time is later than the second, the patient fell asleep the evening before. A line under the form shows how the times were read, so a mistake is visible before saving:

```
Fell asleep 23:30, woke up 07:00   ->   Sat 23:30 to Sun 07:00 · 7 h 30 min
Fell asleep 14:00, woke up 14:40   ->   Sun 14:00 to 14:40 · 40 min
```

Each period has its own edit and delete, separate from the others. The length comes from the exact moments, so it stays right on a night when the clocks change. Two equal times are refused, and so is a period that ends before it starts once both times are converted. That can happen on the night the clocks go forward: 00:40 to 01:20 on 29 March 2026 in Beirut becomes 01:40 to 01:20. The message says that 00:40 did not exist that night. A period that overlaps another is refused too, with a message naming the one it clashes with. The service checks for overlaps to give that message, and the database constraint is the backstop when two saves arrive together.

### Medications and doses

The card has two groups. **Due this day** lists each scheduled time of each medication that applies on that day. **When needed** lists the rest, each with a button to record a dose.

The due list is never stored. The server works it out each time from the medications' schedules, and matches it with the doses recorded for that day. A due time with no recorded dose shows as "Not recorded", with **Taken** and **Skipped** buttons. **Undo** removes the record and returns to "Not recorded".

On today, **Taken** uses the current time. On a past day the patient is asked for the time first, starting from the scheduled time.

**A recorded dose can be corrected** with **Edit**, which changes the time, or switches between Taken and Skipped:

```
Propranolol 50 mg, due 08:00
( ) Skipped
(•) Taken at  [08:05]
[ Save ]   [ Cancel ]
```

The record stays with the version it was saved under, so a wrong tap can be fixed without losing the 50 mg, even after a change to 100 mg. When a skipped dose becomes taken, the time starts from the scheduled time, or from the current time if the scheduled one is still to come. A when-needed dose has only the time to correct, because it is never due and so cannot be skipped.

**Doses on past days** can be undone and recorded again, whether or not the medication has changed since. They are saved under the schedule that applied on that day, not today's. If a medication went from 50 mg to 100 mg on 11 January, a dose recorded again for 5 January is still 50 mg.

**A scheduled dose is accepted only if that day's list offers it.** Otherwise the API answers 409. Say the patient changes to 100 mg on a phone, then ticks 20:00 on a laptop that still shows 50 mg: without this check, the dose would be saved as 50 mg. Sending the same answer again for a recorded dose changes nothing. Sending the other answer gets 409: if a phone saved Taken and an out-of-date laptop sends Skipped, the first answer stays, and the laptop reloads the day. Only Edit switches it. A when-needed dose gets the same check: it is accepted only if that day's list still offers a button for that version.

**A dose around midnight** needs no special handling, because the diary day runs to 4 am. At 00:20 the diary is still on Sunday, so Sunday's 23:00 dose is there to tick, and is saved as taken on Monday at 00:20. A 00:30 dose is the last one on Sunday's list, so taking it at 23:50 is just 40 minutes early. A when-needed dose belongs to the diary day it was taken.

**A dose ticked more than 4 hours early is checked first.** A patient takes Sunday's 20:00 dose, forgets to record it, and opens the diary at 09:00 on Monday. Monday's own 20:00 dose is on the list, so they could tick that one by mistake, and then skip a real dose that night. So the app asks:

```
This dose is due tonight at 20:00.
[ It was last night's ]   [ I took tonight's early ]   [ Cancel ]
```

"It was last night's" records the dose under Sunday, after asking for the time as on any past day, starting from 20:00. That choice is left out when last night's dose is already recorded, or was never due. The same check runs when the patient types a time on a past day: 08:30 for Sunday's 20:00 dose could mean either morning, so the app asks which one. The request to the API then says that the time is on the morning after, because on Sunday's diary day 08:30 would otherwise mean Sunday morning.

**Adding a medication** starts it on the day on screen. The name and dose are free text, as in the prototype, so the app cannot tell when two names mean the same medicine. The instructions are free text too, such as "after a meal". They are not in the prototype. The day shows them under each dose still to record.

**Managing medications** goes beyond the prototype, which can only add them. Each row has a "⋯" button that opens a menu. What it offers depends on the day on screen:

| Action                  | Today                       | A past day                  |
| ----------------------- | --------------------------- | --------------------------- |
| Edit the name, instructions or reason | Yes | No |
| Edit the dose or times  | Yes                         | No                          |
| Stop                    | Yes                         | No                          |
| Delete                  | Only if no dose is recorded | Only if no dose is recorded |

- **Edit the name, instructions or reason:** corrects it in place, on every version of that medication, so a report does not show two spellings.
- **Edit the dose or times:** ends the current version and starts a new one today. Past doses keep the details they were taken under. The form is sent whole, and the server compares it with the current version, so correcting only the name starts nothing new. The same times in another order are not a change, and the same time twice is refused.
- **Stop:** nothing more is due from now on, including doses still to come today. Past days do not change. If a dose is already recorded today, today is the medication's last day, and the dose stays in the diary. Reports always leave out the last day of a stopped medication, because the table does not say whether that day was complete. Counting it could show a missed dose that was never due. Switching to a different medication works the same way: the patient stops one and adds the other. A version that started today and has no recorded dose is deleted instead, because it was never taken and the database refuses an end date before the start date. If it replaced an older version, that one stays, with the end date it already has.
- **Delete:** removes the medication with all its versions, and only if none of them has a recorded dose. This keeps one click from wiping months of history. Otherwise Delete is greyed out, with "Has recorded doses" in small grey text underneath. The server sends whether a medication can be deleted along with the day, because the page has loaded only that day's doses. The API checks again when Delete is pressed.

A stopped medication offers only Delete, even on the day it was stopped.

Stop and Delete ask for confirmation, because neither can be undone. The question for Stop says that nothing more will be due from now on, for a patient who only meant to skip today's dose. It also warns about a dose that was taken but not recorded, which matters most when a new medication causes a bad reaction:

```
Stop Amoxicillin 500 mg?
Nothing more will be due from now on. You can't undo this.

Today's 08:00 dose isn't recorded. If you took it, record it first.
This medication started today, so without a recorded dose it will be
removed from your diary.

[ Stop ]   [ Cancel ]
```

The line about the dose shows only when one of today's times has passed without a record. The line about removal shows only when the whole medication would be deleted: it started today, replaced no older version, and has no recorded dose.

**On today, the menu acts on the current version,** even on the row of a dose recorded before a change. If a once-a-day dose is recorded at 50 mg and the medication then changes to 100 mg, that row is the only one, and the patient can still correct the 100 mg from it.

**The API changes or stops only the current version.** For any other it answers 409, and the patient reloads the page. This happens when a page is out of date, or when two devices save at once. Stopping an old version would move its end date later, so that it overlaps the one that replaced it and both are due.

**An edit also says when the medication was last updated,** and gets 409 if that has changed since. A dose corrected in place keeps the same version, so the check above does not notice it. Without this, a page that still shows a typo of 10 mg could change only the time, and put 10 mg back over the corrected 100 mg.

**Past schedules are not edited.** To fix a medication that was entered wrongly, the patient undoes its doses, deletes it, and adds it again on the right day. Two limits remain. A typo in the dose that is noticed long after stays on the past doses, unless the patient undoes them all: editing the dose only corrects it from today, so a report can show 5 mg followed by 50 mg. And a re-added medication runs until it is changed or stopped, and both happen only today, so an old version that has since been replaced cannot be entered again.

**The last day of a stopped medication** lists only its recorded doses while it is still today, so nothing more is due. Once that day is past, it lists every time, like any other past day. The table does not say whether the patient stopped during that day or on the morning after, and in the second case last night's dose must still be there to record. A dose that was never needed can therefore show as "Not recorded" afterwards. Reports leave the day out either way. A dose undone on the day of the stop comes back to the list the next day.

**A stopped medication is not restarted.** The patient adds it again, and it counts as a separate medication. Its figures stay right, because nothing is due in the gap, but a report shows two lines. A "Start again" action could link the two later without a migration.

What a dose or time change does depends on today:

```mermaid
flowchart TB
    change["Patient changes the dose or times"] --> q1{"Any dose recorded today under the current version?"}
    q1 -- "No" --> q2{"Did this version start today?"}
    q2 -- "Yes" --> inplace["Correct it in place"]
    q2 -- "No" --> clean["Old version ends yesterday, new one starts today"]
    q1 -- "Yes" --> cross["Crossover day: old version ends today, new one starts today"]
```

**A change or a stop never takes effect before the medication's start date or its last recorded dose.** For almost everyone that is today. After a flight west it can be a day later: a medication started and taken in Beirut on the 26th can be stopped in New York while it is still the 25th there. It then stops on the 26th, because the database refuses an end date before the start date.

A second change on the same day asks the same questions of the version that the first change made. If that version has no recorded dose yet, it is corrected in place, so fixing a typo does not leave an empty version behind. If it has one, a third version starts. Only the last version has due times that day, and doses recorded under either earlier one count towards them.

**A dose taken but not yet recorded** would be saved at the new dose, because the new version covers all of today. So when one of today's times has passed without a record, the form says so before the patient saves:

```
Today's 08:00 dose isn't recorded. If you took it, record it before
making this change. Otherwise it will be saved as the new dose.
```

**On a crossover day, doses already recorded count towards the new schedule.** Say a patient takes 50 mg at 08:00 and 20:00, records the morning dose, and then changes to 100 mg. The day now shows:

```
08:00   Taken at 08:05   50 mg
20:00   Due              100 mg
```

The 08:00 dose is not asked for again, and nothing more is due under the old version. The recorded dose still belongs to the old version, so the diary shows the 50 mg the patient really took. Undoing it makes 08:00 due again, at the new dose, so on this one day the app asks first:

```
Undo this 50 mg dose?
You changed to 100 mg that day, so it can't be recorded as 50 mg again.
If you only need to correct it, use Edit instead.
[ Undo ]   [ Cancel ]
```

If only the times changed, the second line says "You changed the times that day, so it can't be recorded at 08:00 again." If the new version has the same dose and still has that time, nothing is lost and the app does not ask.

If the times change too, a dose that was taken counts towards the nearest new time, comparing scheduled times in the order of the diary day, so 00:30 comes after 23:00. When 08:00 and 20:00 become 09:00 and 21:00 after the morning dose, that dose counts for 09:00. If it is equally near to two, it counts for the earlier one, so the later one stays on the list. A skipped dose counts only if its time stays the same: skipping 08:00 and then moving the dose to 20:00 leaves 20:00 due.

**A dose does not count for a new time if an old dose that was not taken is nearer to it.** This tells two similar changes apart, after the 08:00 dose was taken:

| Before the change   | After the change    | 20:00 today                                                          |
| ------------------- | ------------------- | -------------------------------------------------------------------- |
| Once a day at 08:00 | Once a day at 20:00 | Not due. Today's only dose was already taken.                        |
| 08:00 and 20:00     | Once a day at 20:00 | Due. The old 20:00 dose was still to come, and is nearer than 08:00. |

Whether to take the second one is a medical question that the app cannot answer. It shows the dose, and the patient can mark it as skipped.

**Several recorded doses can count for the same new time.** Say 08:00 and 14:00 are recorded, and the times become 09:00 and 21:00. Both doses are nearest to 09:00, so both stay in the list and 21:00 is still due:

```
08:00   Taken at 08:05   50 mg
14:00   Taken at 14:10   50 mg
21:00   Due              100 mg
```

Giving each dose its own new time would use up 21:00 and hide it. A dose that is shown but not needed can be marked as skipped, while a hidden one may never be noticed.

**Switching to or from "when needed" matches nothing:**

- **From fixed times to when needed:** nothing more is due. The doses already recorded stay in the diary.
- **From when needed to fixed times:** the doses already recorded do not count towards the new times, because they were never part of a schedule. If a painkiller taken at 09:00 counted for a new daily time of 20:00, tonight's dose would be hidden. A new time that has already passed shows as "Not recorded", and the patient can mark it as skipped.

Reports leave the whole day out of the figures, as [`schema.md`](../schema.md) explains.

## The Calendar view

A month grid, Monday first, with the number of entries on each day that has any. It counts entries only: a day with just sleep or doses shows no number. Today is marked, and later days and months cannot be opened. The server returns the counts for one month at a time, so moving between months is one small request each.

Choosing a day shows it under the grid, from top to bottom:

1. **Total sleep** for the day, such as "Slept 7 h 30 min", or "No sleep recorded". Read-only.
2. **A medication summary** in one line, such as "3 of 4 doses taken", read-only. It counts scheduled doses that are already recorded or whose time has passed, so this evening's dose is not counted as missed this morning. When-needed doses are added separately, as in "3 of 4 doses taken, 1 when needed".
3. **The entries,** newest first, each with edit and delete. They use the same list and side panel as the Day view.

An **Open day** button beside the date opens the Day view for it. Sleep and medications are edited there, and new entries added. Switching back to the calendar returns to the same month and day.

The day comes from the same request as the Day view. Deleting an entry here also refreshes the month's counts. Editing one never changes them, because an entry's date cannot change.

## The Search view

Typing in the search field replaces the Day or Calendar view with results, grouped by day, newest first. It looks in notes, symptom names and mood names, and every word must match somewhere in the same entry. **Go to entry** opens that day with the entry highlighted, with a way back to the results.

The first version is a plain "contains" match: it finds the letters typed, anywhere in those fields, ignoring case. It works the same in every language, and one patient's diary is small enough for it to be fast. As with symptom names, `%` and `_` are plain text, so searching for "50%" finds only that.

The page waits for a short pause in typing before it asks, and ignores answers to earlier words that arrive late. Results come in pages.

### Making search better later

The plain match misses three things. Each has its own remedy:

| What it misses                                        | Remedy                                                                          | What it needs               |
| ----------------------------------------------------- | ------------------------------------------------------------------------------- | --------------------------- |
| Spelling: "headake" does not find "Headache"          | Compare groups of three letters, so that words sharing most of them match       | `pg_trgm`, part of Postgres |
| Word forms: "sleeping" does not find "couldn't sleep" | Postgres text search, which reduces words to their stem, one language at a time | Built into Postgres         |
| Meaning: "exhausted" does not find "no energy at all" | Compare meanings, using embeddings                                              | `pgvector` and an AI model  |

We would add spelling first, then meaning, and skip word forms. Text search needs to know the language of each note, and still does not connect "slept" with "sleep". Search by meaning covers both.

**Search by meaning** works by having an AI model turn a text into a list of numbers, called an embedding. Texts with similar meanings get similar numbers. An entry's text is its note with its symptom and mood names. Each entry's embedding is stored, the search words get one too, and the entries whose numbers are closest are the best matches.

```mermaid
flowchart TB
    subgraph saving["When an entry is saved or edited"]
        entry["Entry"] --> job["Background job"] --> model1["AI model"] --> store[("Embedding, stored with the entry")]
    end
    subgraph searching["When the patient searches"]
        words["Search words"] --> plain["Plain and spelling match"] --> top["Matches"]
        words --> model2["AI model"] --> near["Closest embeddings of this patient"] --> related["Related entries"]
    end
    store --> near
```

- **Exact matches stay first.** Results by meaning go under a separate "Related entries" heading. There is always a closest entry, even when nothing is related, so a cut-off hides weak ones.
- **Saving never waits for the model.** The job runs in the background, and the plain match finds the entry meanwhile. If the model is unavailable, search still works without the related entries.
- **An embedding is as private as the note.** It follows the same access rules, is replaced when the entry is edited, and is deleted with it.

**The safe way through the filter.** Spelling and meaning both need raw SQL, which the scoped client refuses because it cannot add the clinic and patient filter to it. The refusal stays. One search function is added beside the scoped client in `packages/database/src/tenancy/`:

1. It takes the clinic and patient from the current scope, never from its caller, and puts them in the query itself.
2. It returns only entry IDs. The entries are then loaded through the scoped client, so even a mistake in the SQL could not show another patient's entry.
3. Isolation tests cover it like any other access rule.

**To decide before building search by meaning:** which model to use. An outside provider would receive the patients' notes and search words, so patients would have to be told and agree. Running a model ourselves keeps them private, but is more to operate.

The route does not change, so both can be added without rebuilding the screen.

## API routes

All are `@ClinicScoped('PATIENT')`. The full reference goes into [`api.md`](../api.md) with each pull request.

Loading a day sends the browser's time zone, because the server cannot otherwise know which day is today for this patient. That decides what is still due and which medications can be changed.

| Route                                | What it does                                                          |
| ------------------------------------ | --------------------------------------------------------------------- |
| `GET /diary/days/:date?timeZone=`    | One day: entries with symptoms, sleep, due and when-needed doses      |
| `GET /diary/calendar?month=`         | The number of entries on each day of a month                          |
| `POST /diary/search`                 | Matching entries, in pages. The words go in the body, not the address |
| `GET /symptoms`                      | The library and the patient's own names, for the chips                |
| `POST /entries`                      | Add an entry with its symptoms                                        |
| `PUT`, `DELETE /entries/:id`         | Replace or delete it                                                  |
| `POST /sleep`                        | Add a period                                                          |
| `PUT`, `DELETE /sleep/:id`           | Change or delete it                                                   |
| `POST /medications`                  | Add a medication, starting on the day on screen                       |
| `PUT`, `DELETE /medications/:id`     | Correct or change it, or delete it if it has no doses                 |
| `POST /medications/:id/stop`         | Stop it                                                               |
| `PUT /medications/:id/doses/due`     | Record one due dose as taken or skipped. Repeating it changes nothing |
| `POST /medications/:id/doses`        | Record a when-needed dose                                             |
| `PUT`, `DELETE /doses/:id`           | Correct the time, switch between taken and skipped, or undo           |

**When something is wrong,** the API answers in three ways: 400 for input that breaks a rule, 404 for a row the patient does not have, and 409 for a clash with something already recorded, such as overlapping sleep or a medication that has changed since the page was opened. The message is written for the patient, because the page shows it as it is.

A rule that the service checks has its own message. The general cases share these:

| Case                                                             | Message                                                          |
| ---------------------------------------------------------------- | ---------------------------------------------------------------- |
| 400, the input has the wrong shape                               | "Something you entered isn't valid. Check it and try again."     |
| 404                                                              | "This no longer exists. Reload the page."                        |
| 409, when two saves arrive together and the database refuses one | "This clashes with something already recorded. Reload the page." |
| Anything unexpected                                              | "Something went wrong. Please try again."                        |

The forms check the same shared rules before sending, so those rules carry their own messages too, such as "Keep the note to 1000 characters or fewer". Zod's built-in ones are written for developers.

**When no answer arrives at all,** the save may still have worked. The page keeps what was typed, reloads the day once it can, and says "We couldn't tell whether this was saved. Check the list before trying again." A patient who saves again anyway can end up with a second entry, when-needed dose or medication, and can remove it. A scheduled dose and a period of sleep cannot be saved twice, because the database refuses it.

**Text limits** follow the prototype: 1000 characters for a note, 40 for a symptom, 60 for a medication name, 40 for a dose and 80 for a reason. Instructions, which the prototype does not have, get 200.

**Logs** never contain notes, symptoms, medication names or search words, only row IDs. This is why search is a `POST`: servers often log the addresses they are asked for.

Database errors need care, because they can hold the whole row that was refused, note included. One error handler catches every Prisma error, and logs only its code, the table, the route and where in the code it happened, never its message or details. A log therefore does not show which value was refused.

## What must exist first

- **Clinic-aware writes in `lib/api.ts`.** Only reads send the `X-Clinic-Id` header today, and there are no helpers for `PUT` or `DELETE`.
- **Web tests.** `AGENTS.md` describes them, but the web app has no test setup yet. It is one shared setup, merged before the first screen, and the members and invitation pages will use it too.
- **Three shadcn components:** badge, empty and textarea, added with the shadcn command.
- **Demo data.** The seed has one entry per diary. Rana needs about 30 days of entries, sleep and doses for the calendar and search to be worth looking at.

## What the tests must prove

- **The time helper (unit):** time zones, the change of day at 4 am, both kinds of clock change, falling asleep before or after midnight, and refusing the future.
- **Medication versions (unit and integration):** each way a change or a stop can go, and refusing to change or stop a version that is not current.
- **Due doses (unit):** medications that start, stop or change on the day, crossover days, a second change on the same day, switching to and from when needed, and the check for a dose more than 4 hours early.
- **Each route (integration):** it works for the patient. It answers 403 to a doctor and an admin, and 404 for another patient's row. Each rule in this document has a refused case.
- **Each view (web):** loading, empty, error and wrong role, as `AGENTS.md` requires, plus a failed save and a save with no answer, which both keep what was typed.

## How it is built

In small pull requests, each leaving the app working. The groundwork comes first, so that every screen starts with its data and its tests in place. [`diary-implementation.md`](diary-implementation.md) has the order, the files, and when each one counts as done.

## Alternatives considered and rejected

| Alternative                                                               | Why we rejected it                                                                                                               |
| ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| A switch that lets a doctor read a patient's whole diary                  | It is all or nothing, and covers future entries too. Reports let the patient choose what to share, and with whom                 |
| A diary day that changes at midnight                                      | After midnight the diary would open on the next day, so a late dose or note would easily be saved under the wrong one            |
| Asking after midnight whether it is still yesterday                       | It is one more question for a tired person, every time                                                                           |
| A "Taken the next day" tick box for late doses                            | It helps only a patient who first goes back a day, and cannot record a 00:30 dose taken at 23:50                                 |
| One number of hours for a day's sleep, as in the prototype                | It cannot hold a nap or a broken night, or show when the patient slept                                                           |
| Overwriting a medication when its dose or times change                    | Past doses would appear to have been taken under the new details                                                                 |
| Starting a medication change tomorrow if a dose is already recorded today | The patient may follow the new schedule today. A crossover day, left out of the figures, records what happened                   |
| A column for the moment a medication was stopped                          | It needs a migration and upkeep, to save at most one day of figures                                                              |
| Editing the schedule of a past day                                        | It would rewrite what past doses were taken under. Deleting and adding again covers most mistakes                                |
| Asking "correction or change?" when a dose is edited                      | It is one more question on every change, and a wrong answer would rewrite the history                                            |
| Making only the times after a dose change due, without matching           | Moving a once-a-day dose from 08:00 to 20:00 after taking it would ask for a second one the same day                             |
| Choosing a medication from a known list                                   | It needs a drug database kept up to date, brand names differ by country, and free text would still be needed for the rest        |
| A bottom tab bar on phones, as in the prototype                           | It is a second navigation to build and keep in step. One sidebar works at every width                                            |
| Staying on Radix                                                          | It is still supported, but the prototype's code would need more rewriting, and moving later would mean changing every new screen |
| Short page addresses such as `/diary`, as in the prototype                | A link would not say which clinic it belongs to, and could open the wrong one                                                    |
| Adding entries in the side panel as well as on the page                   | It gives two ways to do the same thing on one screen. The panel is only for editing                                              |
| Opening the Day view as soon as a day is chosen in the calendar           | Looking through several days would mean going back and forth                                                                     |
| Sleep icons or hours in the calendar grid                                 | They crowd the grid, most of all on a phone. Sleep is shown for the chosen day instead                                           |
| Postgres text search for the first version                                | It needs raw SQL, which the scoped client refuses, and handles one language at a time, for a modest gain                         |
| Loading the whole diary and filtering it in code for search               | It takes as many queries, and reads every entry again at each pause in typing, more slowly as the diary grows                    |
| A unique ID on each save, so that a repeat is recognised                  | It adds a rule to several routes for a rare case, and the patient can see and remove the duplicate                               |
| Writing our own time zone conversion                                      | Clock changes are easy to get wrong, and a tested library already handles them                                                   |
| `luxon`, `@date-fns/tz` or `@js-temporal/polyfill` for time zones         | They work, but the first two would stay in the code for good, and the third is over twice the size of `temporal-polyfill`        |
| Putting the time helper in `packages/contracts`                           | That package holds data shapes only                                                                                              |

Postponed ideas are not listed here, because we may still build them. [Making search better later](#making-search-better-later) covers search.
