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

The diary adds no new kind of machinery. Each feature goes through the same layers that `GET /entries` already uses.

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

## The app shell

The top navigation bar is replaced by one sidebar, the same on desktop and phones. A burger button in the top bar opens and closes it at every width. When closed it is fully hidden, not reduced to icons as in the prototype. On a wide screen it pushes the page aside. Below 768 px it slides over the page and closes when a link is chosen. The prototype's bottom tab bar is not built.

The top bar keeps the clinic selector and the account menu. The sidebar shows only pages that exist: **Diary** for patients and **My patients** for doctors, who also keep **Clinics**. Reports joins when that feature is built.

It is built from shadcn's sidebar component, which supports this behaviour. The clinic's members pages will use the same layout.

**Component library.** Before any new screen, the web app moves from Radix to Base UI, the library under shadcn's components. The prototype is built on it, so its code can be reused with fewer changes, and it is now shadcn's default.

**Start page.** The diary is where a patient lands after choosing a clinic. The current patient dashboard is removed, along with `GET /entries`, until we build a real one: it is mostly placeholders, and its one real part, the entries list, moves to the diary.

**Addresses.** The diary lives at `/clinics/[clinicId]/diary`, so the clinic stays in the address like every other clinic page. The day and view are in the address too (`?date=2026-12-20`, `?view=calendar`), so the back button and a page refresh work. Search words are kept out of it, because an address stays in the browser's history and may name a symptom.

## Days, times and time zones

This is the part most likely to go wrong, so it has one rule: **the browser says what the patient's clock and calendar show, and the server works out the exact moment.**

Every write sends a local date, a local time and the device's time zone. The server turns them into a moment and stores all of it: the moment for ordering and durations, the date for "which day is this on", and the zone so the screen can show the time the patient saw. One shared helper does the conversion for entries, sleep and doses. It has its own small package, `packages/time`, because the API needs it to save times and the browser needs it for the line under the sleep form, while `packages/contracts` holds data shapes only. It uses the `temporal-polyfill` library, which supplies JavaScript's built-in `Temporal` feature until the project moves from Node 24 to Node 26. The library can then be removed without rewriting the helper.

**A diary day runs from 4 am to 4 am, not from midnight.** Someone still awake at 00:20 on Monday is, to them, still having Sunday. The diary opens on Sunday as "Today" and moves on at 4 am. The app cannot know when a patient goes to sleep, so it uses a fixed hour.

- **On a diary day, a time before 04:00 means the night after it.** 00:20 on Sunday's page is saved as Monday 00:20, stored under Sunday, and shown as "Mon 00:20". The browser and the server use the same helper, so they always agree.
- **Everywhere in this design, "day" and "today" mean the diary day,** including when a medication changes or stops, and in the calendar's counts.
- **Sleep is the one exception.** It belongs to the calendar date the patient woke up. Otherwise someone who wakes at 03:00 and goes back to sleep would have one night split over two days.
- **A page left open past 4 am** moves to the new day when the patient comes back to it, so a morning entry is not saved under the day before.
- **Limits:** an early riser still sees the day before until 4 am, so a 05:00 dose taken at 03:50 can only be recorded from 4 am, a few minutes off. For someone who works nights, 4 am may be the middle of the day. A personal setting could come later.

Other rules for times:

- **Travel:** an entry stays on the day it was written for, wherever the patient is later. Editing it uses the zone it was saved with, not the current one.
- **Clock changes:** some local times do not exist. In Beirut the clocks go forward at midnight, so on 29 March 2026 there was no 00:30. The helper moves such a time forward by the missing hour. When the clocks go back and a time happens twice, it takes the first.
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

**Symptoms** are chosen from chips: the shared library first, then the patient's own. Typing a name that is not there adds it. A new name is saved together with the entry, not when it is typed, so an abandoned form leaves nothing behind. The server first looks for the name, ignoring case, in the library and then in the patient's own list, and creates it only if both miss. Typing "headache" therefore picks the library's "Headache" and does not split later counts in two.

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

Adding one asks for two times, "Fell asleep" and "Woke up", and no dates. The period belongs to the calendar date the patient woke up, which is the date on screen. The 4 am rule does not apply here, so waking at 03:00 on Sunday's page means Sunday 03:00. If the first time is later than the second, the patient fell asleep the evening before. A line under the form shows how the times were read, so a mistake is visible before saving:

```
Fell asleep 23:30, woke up 07:00   ->   Sat 23:30 to Sun 07:00 · 7 h 30 min
Fell asleep 14:00, woke up 14:40   ->   Sun 14:00 to 14:40 · 40 min
```

Each period has its own edit and delete, separate from the others. The length comes from the exact moments, so it stays right on a night when the clocks change. Two equal times are refused. So is a period that overlaps another, with a message naming the one it clashes with. The service checks for overlaps to give that message, and the database constraint is the backstop when two saves arrive together.

### Medications and doses

The card has two groups. **Due this day** lists each scheduled time of each medication that applies on that day. **When needed** lists the rest, each with a button to record a dose.

The due list is never stored. The server works it out each time from the medications' schedules, and matches it with the doses recorded for that day. A due time with no recorded dose shows as "Not recorded", with **Taken** and **Skipped** buttons. **Undo** removes the record and returns to "Not recorded".

**The time a dose was taken** can be corrected afterwards. On today, **Taken** uses the current time. On a past day the patient is asked for the time first, starting from the scheduled time.

**A dose around midnight** needs no special handling, because the diary day runs to 4 am. At 00:20 the diary is still on Sunday, so Sunday's 23:00 dose is there to tick, and is saved as taken on Monday at 00:20. A 00:30 dose is the last one on Sunday's list, so taking it at 23:50 is just 40 minutes early. A when-needed dose belongs to the diary day it was taken.

**A dose ticked more than 12 hours early is checked first.** At 04:30 on Monday the diary has moved on, and Monday's own 23:00 dose is on the list. A patient who has just taken Sunday's could tick Monday's by mistake, and then skip a real dose that night. So the app asks:

```
This dose is due tonight at 23:00.
[ It was last night's ]   [ I took tonight's early ]   [ Cancel ]
```

"It was last night's" records the dose under Sunday with the real time, Monday 04:30. That choice is left out when last night's dose is already recorded, or was never due. The same check runs when the patient types a time on a past day: 04:30 for Sunday's 23:00 dose could mean either morning, so the app asks which one. The request to the API then says that the time is on the morning after, because on Sunday's diary day 04:30 would otherwise mean Sunday morning.

**Managing medications** goes beyond the prototype, which can only add them. Each medication has a menu:

- **Edit the name or reason:** corrects it in place. A corrected name applies to every version of that medication, so a report does not show two spellings.
- **Edit the dose or times:** ends the current version and starts a new one today. Past doses keep the details they were taken under.
- **Stop:** nothing more is due from now on, including doses still to come today. Past days do not change. If a dose is already recorded today, today is the medication's last day, and the dose stays in the diary. Reports always leave out the last day of a stopped medication, because the table does not say whether that day was complete. Counting it could show a missed dose that was never due. Switching to a different medication works the same way: the patient stops one and adds the other. A version that started today and has no recorded dose is deleted instead, because it was never taken and the database refuses an end date before the start date. If it replaced an older version, that one stays, with the end date it already has.
- **Delete:** only if no dose was ever recorded, in any version. Otherwise the menu offers Stop.

What a dose or time change does depends on today:

```mermaid
flowchart TB
    change["Patient changes the dose or times"] --> q1{"Any dose recorded today?"}
    q1 -- "No" --> q2{"Did this version start today?"}
    q2 -- "Yes" --> inplace["Correct it in place"]
    q2 -- "No" --> clean["Old version ends yesterday, new one starts today"]
    q1 -- "Yes" --> cross["Crossover day: old version ends today, new one starts today"]
```

**On a crossover day, doses already recorded count towards the new schedule.** Say a patient takes 50 mg at 08:00 and 20:00, records the morning dose, and then changes to 100 mg. The day now shows:

```
08:00   Taken at 08:05   50 mg
20:00   Due              100 mg
```

The 08:00 dose is not asked for again, and nothing more is due under the old version. The recorded dose still belongs to the old version, so the diary shows the 50 mg the patient really took. Undoing it makes 08:00 due again, at the new dose.

If the times change too, a recorded dose counts towards the nearest new time. When 08:00 and 20:00 become 09:00 and 21:00 after the morning dose, that dose counts for 09:00.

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

The first version is a plain "contains" match: it finds the letters typed, anywhere in those fields, ignoring case. It works the same in every language, and one patient's diary is small enough for it to be fast.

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

| Route                                | What it does                                                          |
| ------------------------------------ | --------------------------------------------------------------------- |
| `GET /diary/days/:date`              | One day: entries with symptoms, sleep, due and when-needed doses      |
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
| `PUT`, `DELETE /doses/:id`           | Correct the time taken, or undo                                       |

**When something is wrong,** the API answers in three ways: 400 for input that breaks a rule, 404 for a row the patient does not have, and 409 for a clash with something already recorded, such as overlapping sleep. The message is written for the patient, because the page shows it as it is.

**Text limits** follow the prototype: 1000 characters for a note, 40 for a symptom, 60 for a medication name, 40 for a dose and 80 for a reason.

**Logs** never contain notes, symptoms, medication names or search words, only row IDs. This is why search is a `POST`: servers often log the addresses they are asked for.

## What must exist first

- **Clinic-aware writes in `lib/api.ts`.** Only reads send the `X-Clinic-Id` header today, and there are no helpers for `PUT` or `DELETE`.
- **Web tests.** `AGENTS.md` describes them, but the web app has no test setup yet. It is one shared setup, merged before the first screen, and the members and invitation pages will use it too.
- **Three shadcn components:** badge, empty and textarea, added with the shadcn command.
- **Demo data.** The seed has one entry per patient. Rana needs about 30 days of entries, sleep and doses for the calendar and search to be worth looking at.

## What the tests must prove

- **The time helper (unit):** time zones, the change of day at 4 am, both kinds of clock change, falling asleep before or after midnight, and refusing the future.
- **Due doses (unit):** medications that start, stop or change on the day, crossover days, when-needed ones, and the check for a dose more than 12 hours early.
- **Each route (integration):** it works for the patient. It answers 403 to a doctor and an admin, and 404 for another patient's row. Each rule in this document has a refused case.
- **Each view (web):** loading, empty, error and wrong role, as `AGENTS.md` requires, plus a failed save that keeps what was typed.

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
| A bottom tab bar on phones, as in the prototype                           | It is a second navigation to build and keep in step. One sidebar works at every width                                            |
| Staying on Radix                                                          | It is still supported, but the prototype's code would need more rewriting, and moving later would mean changing every new screen |
| Short page addresses such as `/diary`, as in the prototype                | A link would not say which clinic it belongs to, and could open the wrong one                                                    |
| Adding entries in the side panel as well as on the page                   | It gives two ways to do the same thing on one screen. The panel is only for editing                                              |
| Opening the Day view as soon as a day is chosen in the calendar           | Looking through several days would mean going back and forth                                                                     |
| Sleep icons or hours in the calendar grid                                 | They crowd the grid, most of all on a phone. Sleep is shown for the chosen day instead                                           |
| Postgres text search for the first version                                | It needs raw SQL, which the scoped client refuses, and handles one language at a time, for a modest gain                         |
| Writing our own time zone conversion                                      | Clock changes are easy to get wrong, and a tested library already handles them                                                   |
| `luxon`, `@date-fns/tz` or `@js-temporal/polyfill` for time zones         | They work, but the first two would stay in the code for good, and the third is over twice the size of `temporal-polyfill`        |
| Putting the time helper in `packages/contracts`                           | That package holds data shapes only                                                                                              |

Postponed ideas are not listed here, because we may still build them. [Making search better later](#making-search-better-later) covers search.
