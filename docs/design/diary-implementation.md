# Diary implementation plan: every file, step by step

Builds what [`diary-design.md`](diary-design.md) describes. The schema step is done and merged.

The design says what we build and why. This says in what order, and in which files.

**It is kept for good, and treated like source code.** The plan changes first, then the code follows it:
- Read it before starting a PR, and build what it says.
- If the work needs something different, agree the change to the plan first, then write the code. Both go in the same PR.
- Each PR marks its own section as done.
- Once the diary is built, it stays as the record of how. Later changes to the diary get a new section here, and finished sections aren't rewritten.

**How we work:** each PR is reviewed before the next one that depends on it is merged. Tickets and PRs say who is working on what. An AI assistant leaves its work uncommitted, with the commands to test it, for a person to review and commit.

**Key:** `+` new, `~` changed, `-` deleted. Paths start at the repo root unless a heading names a folder.

**Order:** an arrow means "must be merged first", or be the branch below it in a stack. PRs 1, 2 and 4 can start now. PR 4 blocks nothing, but the screens are easier to check with it in place.

```mermaid
flowchart TB
    p1["1. Web test setup"] --> p5a["5a. Base UI"] --> p5b["5b. Shared layout"] --> p6a["6a. Read a diary day"]
    p2["2. Time helper"] --> p3a["3a. Read entries"] --> p3b["3b. Add, edit and delete entries"] --> p6a
    p6a --> p6b["6b. Add an entry"] --> p7a["7a. Edit and delete entries"] --> p7b["7b. Remove the dashboard"] --> p8a["8a. Sleep API"] --> p8b["8b. Sleep on the day"] --> p11a["11a. Record doses on today"]
    p3b --> p9a["9a. Medications API"] --> p9b["9b. Medications API tests"] --> p10a["10a. Due doses on a day"] --> p10b["10b. Record, correct and undo doses"] --> p11a
    p11a --> p11b["11b. Correct doses and past days"] --> p11c["11c. Add, edit, stop and delete"] --> p12a["12a. Calendar counts"] --> p12b["12b. Calendar view"] --> p13["13. Search"]
    p4["4. Demo data"]
```

**Size:** CI fails a pull request above 1000 changed lines and warns above 400.

## PR 1. Web test setup

Status: done

Goal: `npm test` can render a page with a fake API.

Done when: `npm test` runs a web test that renders a page through `renderPage`.

- `~ apps/web/package.json`: the `test` script, and Vitest, React Testing Library, `user-event`, `jest-dom`, jsdom and the React plugin
- `~ package-lock.json`: those packages
- `+ apps/web/vitest.config.ts`: jsdom, the `@/` paths and a test API address
- `+ apps/web/test/setup.ts`: extra matchers, clean-up after each test, and stand-ins for browser features jsdom lacks
- `+ apps/web/test/render.tsx`: `renderPage`, which fakes the API at `fetch` as `AGENTS.md` describes
- `+ apps/web/test/fixtures.ts`: a sample user, clinics and roles
- `+ apps/web/test/patients-page.test.tsx`: proves the setup on a page we already have: loading, empty, error and wrong role
- `~ apps/web/README.md`, `~ docs/repo-layout.md`: the new test folder

## PR 2. Time helper

Status: done

Goal: one tested place that turns a local date, time and zone into an exact moment.

Done when: its unit tests pass for time zones, the change of day at 4 am, both kinds of clock change, and future times.

In `packages/time/`:
- `+ package.json`: the package `@repo/time`, with `temporal-polyfill` and Vitest
- `+ tsconfig.json`, `+ tsconfig.build.json`: check source and tests, but build only the source
- `+ .prettierrc`: same formatting as the other packages
- `+ src/index.ts`: what the package exports
- `+ src/local-time.ts`: local time to moment and back, the diary day and its 4 am start, next and previous day, and "is this in the future?" with the two-minute allowance
- `+ test/local-time.test.ts`: zones, either side of 4 am, both Beirut clock changes, and future times

Elsewhere:
- `~ package-lock.json`: the new package
- `~ AGENTS.md`, `~ README.md`, `~ docs/repo-layout.md`: list the package

## PR 3a. Read entries

Status: done

Goal: read one diary day, the symptom names, and `GET /entries`. Adding, editing and deleting wait for PR 3b, because one PR for all of that is over 1000 lines. `GET /entries` stays until PR 7, because the dashboard still uses it.

Done when: a patient can read their own entries by day over HTTP, and the symptom names for the chips.

In `packages/contracts/src/`:
- `+ common/local-date.schema.ts`, `+ common/time-zone.schema.ts`: `YYYY-MM-DD` and zone names
- `~ common/index.ts`: export them
- `+ entries/mood.schema.ts`: moods 1 to 5 and their names, shared by the screen and search
- `~ entries/entry.response.ts`: adds local date, zone, mood and symptoms
- `~ entries/index.ts`: export them
- `+ symptoms/symptom.response.ts`, `+ symptoms/symptom-list.response.ts`, `+ symptoms/index.ts`: names for the chips
- `+ diary/diary-day.request.ts`: the browser's time zone, required, so the server knows which day is today
- `+ diary/diary-day.response.ts`, `+ diary/index.ts`: one day, with entries only for now
- `~ index.ts`: export the new folders

In `apps/api/`:
- `~ src/entries/entries.service.ts`: list every entry, and list one diary day, each with its symptoms. Relations to diary rows are refused, so the names are loaded in a second query
- `~ src/entries/entries.module.ts`: exports the service for the diary
- `+ src/symptoms/symptoms.controller.ts`, `+ symptoms.service.ts`, `+ symptoms.module.ts`: `GET /symptoms`, library first, then the patient's own names
- `+ src/diary/diary.controller.ts`, `+ diary.service.ts`, `+ diary.module.ts`: `GET /diary/days/:date`
- `+ src/common/local-time.ts`, `+ src/common/local-time.spec.ts`: convert database dates
- `~ src/common/index.ts`: export them
- `- src/common/filters/prisma-not-found.filter.ts`, `- prisma-not-found.filter.spec.ts`: replaced by the next line
- `+ src/common/filters/prisma-error.filter.ts`, `+ prisma-error.filter.spec.ts`: answers 404 for a missing row and 409 when a unique or overlap constraint refuses a save, both with a message for the patient. 409 is for `P2002`, `P2003`, and `P2039` only when the Postgres code inside it is `23P01` (overlap). Prisma also uses `P2039` for a failed `CHECK`, which is a bug of ours and stays 500. Logs every other Prisma error without its message or details, which can hold a patient's note
- `~ src/common/filters/index.ts`, `~ src/app.setup.ts`: use it
- `~ src/common/pipes/zod-validation.pipe.ts`, `+ zod-validation.pipe.spec.ts`: a message the patient can read instead of "Validation failed"
- `~ src/app.module.ts`: register both modules
- `+ test/helpers.ts`: starting the app and signing in, moved out of the clinics test so every test can use it
- `~ test/clinics.int-spec.ts`: uses those helpers
- `+ test/entries.int-spec.ts`: each read route's success, 400 without a time zone, 403 for doctors and admins, and another patient's entries stay hidden

Elsewhere:
- `~ packages/database/src/tenancy/scoped-client.ts`: `symptom` joins the refused relations, so a name can only be read where the owner is checked
- `~ packages/database/test/diary.test.ts`: following that link is refused
- `~ packages/database/prisma/schema.prisma`: its comment on `localDate` says a day starts at 4 am. No migration
- `~ docs/schema.md`: today's routes read a diary day as well as the entries list
- `~ docs/api.md`, `~ README.md`, `~ docs/repo-layout.md`, `~ apps/api/README.md`, `~ packages/contracts/README.md`: new routes and folders
- `~ apps/web/test/fixtures.ts`: the sample entry gains the new response fields, so the dashboard tests still type-check

## PR 3b. Add, edit and delete entries

Status: done

Goal: add, edit and delete entries over HTTP. Depends on PR 3a.

Done when: entries can be added, edited, deleted and read by day over HTTP, by their patient only.

In `packages/contracts/src/`:
- `+ common/local-time.schema.ts`: `HH:mm`
- `~ common/index.ts`: export it
- `+ entries/entry-create.request.ts`: a new entry, with its date and zone. Each symptom is `{ symptomId, severity }` for a chip or `{ name, severity }` for a typed name. Each limit has a message written for the patient, here and in every later request the patient fills in
- `+ entries/entry-update.request.ts`: the same without date or zone, because those can't change
- `~ entries/index.ts`: export them

In `apps/api/`:
- `~ package.json`, `~ test/jest-int.json`: add `@repo/time`, and let Jest load `temporal-polyfill`. Jest fails without this
- `~ src/entries/entries.controller.ts`: `POST`, `PUT` and `DELETE`
- `~ src/entries/entries.service.ts`: the rules, and saving an entry with its symptoms in one transaction. After a delete or an edit, it deletes the patient's own symptom names that no entry uses any more. Refuses the same symptom twice with 400, after typed names are looked up, so a chip and a typed "headache" count as the same
- `~ src/entries/entries.module.ts`: uses the symptoms module
- `~ src/symptoms/symptoms.service.ts`: find-or-create by name, with special characters escaped
- `~ src/common/local-time.ts`, `~ src/common/local-time.spec.ts`: answer 400 for a future time
- `+ src/common/escape-like.ts`, `+ src/common/escape-like.spec.ts`: makes `%`, `_` and `\` plain text in a case-insensitive match. Used for symptom names here, and for search in PR 13
- `~ src/common/index.ts`: export it
- `~ test/entries.int-spec.ts`: each write route's success, an entry after midnight, each broken rule, the same symptom as a chip and as a typed name, a new symptom called "h%", a patient's own symptom name that goes with its last entry but stays while another entry uses it, a library name that always stays, 403 for doctors and admins, 404 for another patient's entry, 404 when adding or editing an entry with another patient's symptom, and a note that stays out of the log when the database refuses it

Elsewhere:
- `~ package-lock.json`: the link to `@repo/time`
- `~ docs/schema.md`: remove "not enforced yet" from the entry, symptom and diary day rules, and the line that says today's routes only read
- `~ docs/api.md`, `~ README.md`: the write routes

## PR 4. Demo data

Status: done

Goal: about 30 days of entries, sleep and doses for Rana, so the screens have something to show.

Done when: after `npm run db:reset`, Rana has about 30 days of entries, sleep and doses, and the existing tests still pass.

- `+ packages/database/prisma/seed-history.ts`: the 30 days. Kept apart because the tests rely on the small seed
- `~ packages/database/prisma/seed-data.ts`: export its date helper and time zone, and make the helper follow the 4 am rule
- `~ packages/database/prisma/seed.ts`: load the history after the small seed
- `~ docs/dev-walkthrough.md`, `~ docs/repo-layout.md`: what the seed now creates

## PR 5a. Move from Radix to Base UI

Status: done, in the admin track

Goal: the same pages on the component library the prototype uses, before any new screen is built.

Done when: every existing page works on Base UI, and no Radix package is left.

In `apps/web/`:
- `~ components.json`: `"style"` changes from `new-york` to `base-nova`, as in the prototype
- `~ components/ui/`: `avatar`, `button`, `checkbox`, `dialog`, `dropdown-menu`, `label`, `menubar`, `select`, `separator`, `sheet`, `sidebar` and `tooltip`, the 12 files that use Radix. The shadcn command regenerates them, nobody edits them by hand
- `~ components/ui/`: `card`, `input`, `skeleton`, `sonner` and `table`, regenerated too so the style matches
- `~ package.json`, `~ package-lock.json` (root): add `@base-ui/react`, remove the 10 Radix packages
- `~ app/not-found.tsx`, `~ components/no-access.tsx`: links that look like buttons use `buttonVariants` instead of `asChild`, so they stay links for screen readers
- `~ components/top-navbar.tsx`: only what's needed to keep it working, because 5b replaces it
- `~ app/globals.css`: only if the new style needs it. Our colours stay
- `~ test/setup.ts`: different browser stand-ins, if Base UI needs them
- `~ README.md` (the web one): says Base UI instead of Radix

Check every existing page in a real browser, because the new style changes sizes and spacing.

## PR 5b. Shared layout

Status: done, in the admin track

Goal: one sidebar at every width, opened and closed by a burger button. It follows "The app shell" in the design. The diary and the members pages both use it.

Done when: the burger opens and closes the sidebar at every width, and every link leads to a page that exists.

In `apps/web/`:
- `+ components/app-sidebar.tsx`: the links. On phones it closes when one is chosen
- `+ components/app-header.tsx`: the burger, clinic selector and account menu
- `+ components/page-header.tsx`: the title at the top of every page
- `+ lib/navigation.ts`: which links each role sees. A new page adds its link here. Settings gets none, because it's a placeholder
- `- components/top-navbar.tsx`: replaced
- `~ app/(authenticated)/layout.tsx`: puts the sidebar, header and page together
- `~ app/(authenticated)/dashboard/page.tsx`: only a doctor with several clinics chooses one here. Everyone else goes straight to a clinic
- `~ lib/format.ts`: the initials in the account button
- `+ test/app-shell.test.tsx`, `+ test/dashboard.test.tsx`: links per role, opening and closing, changing clinic, and where each role lands
- `~ README.md` (the web one): the new files

There is no "Coming soon" page for members: the real one is the next step of the admin track, and adds its own link.

## PR 6a. Day view: read a day

Status: done

Goal: a patient opens the diary and sees one day. Adding an entry waits for PR 6b, because one PR for both is over 1,000 lines.

Done when: a patient can open any day up to today and read its entries.

In `apps/web/`:
- `~ package.json`, `~ package-lock.json` (root): add `@repo/time`
- `~ next.config.js`: let Next.js load `@repo/time`
- `~ lib/api.ts`: show "Something went wrong. Please try again." for a server error
- `~ lib/format.ts`: day titles, and times in the zone they were saved in
- `~ lib/navigation.ts`: the Diary link
- `+ hooks/use-diary-day.ts`: loads one day with the browser's time zone, and loads it again when the patient comes back to the page, which is turned off for the rest of the app
- `+ hooks/use-today.ts`: today's diary day, updated when the patient comes back to the page
- `+ app/(authenticated)/clinics/[clinicId]/diary/page.tsx`: the page and its role check
- `+ components/diary/diary-page.tsx`: the header, and the day taken from the address
- `+ components/diary/day-view.tsx`: puts the day's cards in order
- `+ components/diary/date-navigator.tsx`: previous, next and back to today
- `+ components/diary/entry-list.tsx`: the day's entries
- `+ components/ui/badge.tsx`, `+ components/ui/empty.tsx`: added by shadcn, not hand-written
- `~ test/fixtures.ts`: sample diary days
- `~ test/app-shell.test.tsx`: the Diary link for patients
- `~ test/api-client.test.tsx`: a server error
- `~ test/patients-page.test.tsx`, `~ test/invitations.test.tsx`: a server error now shows the generic message
- `+ test/diary-day.test.tsx`: the four page states
- `~ docs/repo-layout.md` (root): the diary folder

## PR 6b. Day view: add an entry

Status: done

Goal: a patient adds an entry on the day view. Depends on PR 6a.

Done when: a patient can add an entry with their own symptoms.

In `apps/web/`:
- `~ lib/api.ts`: send the clinic with writes, add `PUT`, and when no answer arrives say that the save may have worked
- `+ lib/moods.ts`: an icon for each mood
- `+ hooks/use-symptoms.ts`: loads the chips
- `~ hooks/use-entries.ts`: saves an entry, then reloads the day
- `+ components/diary/entry-form.tsx`: adding an entry. When the time is "now", the day and the time both come from the clock at the moment of saving
- `+ components/diary/entry-fields.tsx`: the fields, shared with editing
- `+ components/diary/mood-picker.tsx`, `+ components/diary/symptom-picker.tsx`: moods, and symptoms with severity
- `~ components/diary/day-view.tsx`: show the form
- `~ components/diary/diary-page.tsx`: load the symptom chips, and reload them with the day after a save
- `+ components/ui/textarea.tsx`: added by shadcn, not hand-written
- `~ test/api-client.test.tsx`: `PUT` and a save with no answer
- `~ test/diary-day.test.tsx`: adding, saving at 04:02 from a page opened before 4 am, and a failed save and one with no answer, which both keep the text. The second also reloads the day

## PR 7a. Edit and delete entries

Status: done

Goal: a patient edits and deletes entries on the day view. Removing the dashboard and `GET /entries` waits for PR 7b, because one PR for both is over 1,000 lines.

Done when: a patient can edit and delete entries.

In `apps/web/`:
- `+ components/diary/entry-panel.tsx`: the side panel for editing
- `~ components/diary/entry-list.tsx`: edit, and delete with confirmation
- `+ components/diary/confirm-dialog.tsx`: asks before something that cannot be undone. Medications use it too
- `~ components/diary/day-view.tsx`: opens the panel
- `~ components/diary/entry-fields.tsx`: unique field ids, so the add form and the panel can be open together
- `~ hooks/use-entries.ts`: edit and delete. The old list request stays until PR 7b
- `+ test/diary-edit.test.tsx`: editing and deleting
- `~ docs/repo-layout.md` (root): the edit panel and the confirmation

## PR 7b. Remove the dashboard and `GET /entries`

Status: done

Done when: a patient lands on the diary, and the dashboard and `GET /entries` are gone.

In `apps/web/`:
- `~ app/(authenticated)/clinics/[clinicId]/page.tsx`: the dashboard goes. Patients are sent to the diary, doctors to their patients, and other admins to Members
- `~ app/(authenticated)/dashboard/page.tsx`: "My dashboard" becomes "My diary"
- `~ app/auth/verify/page.tsx`: no longer says "Redirecting to dashboard..."
- `~ lib/active-clinic.ts`: a patient's home is the diary, and an admin's is Members. Its comment no longer says that someone can be a patient and a doctor at one clinic
- `~ lib/navigation.ts`: the Dashboard link goes
- `~ lib/format.ts`: remove what only the dashboard used
- `~ hooks/use-entries.ts`: the old list request goes
- `+ test/clinic-home.test.tsx`: where each role lands
- `- test/clinic-dashboard.test.tsx`: the dashboard page is gone
- `~ test/app-shell.test.tsx`, `~ test/dashboard.test.tsx`, `~ test/invite.test.tsx`, `~ test/api-client.test.tsx`: the new home pages, and a request that is not `GET /entries`

Removing `GET /entries`:
- `~ apps/api/src/entries/entries.controller.ts`, `~ apps/api/src/entries/entries.service.ts`: the route
- `- packages/contracts/src/entries/entry-list.response.ts`, `~ packages/contracts/src/entries/index.ts`: its shape
- `~ apps/api/test/clinics.int-spec.ts`, `~ apps/api/test/entries.int-spec.ts`: isolation and diary reads use `GET /diary/days/:date` instead
- `~ apps/api/test/app.e2e-spec.ts`: a new patient lands on the diary
- `~ docs/api.md`, `~ README.md`, `~ docs/repo-layout.md`, `~ apps/api/README.md`: no longer mention it

## PR 8a. Sleep API

Status: done

Goal: sleep can be added, edited and deleted over HTTP. The day view waits for PR 8b, because one PR for both is over 1,000 lines.

Done when: a patient can add, edit and delete sleep periods, and overlaps are refused.

- `+ packages/time/src/sleep-period.ts`, `+ packages/time/test/sleep-period.test.ts`, `~ packages/time/src/index.ts`: two times and a wake date become a period and its length, without the 4 am rule. The order is checked after converting, because a skipped time moves forward

In `packages/contracts/src/`:
- `+ sleep/sleep-create.request.ts`, `+ sleep/sleep-update.request.ts`, `+ sleep/sleep.response.ts`, `+ sleep/index.ts`: the shapes
- `~ diary/diary-day.response.ts`, `~ index.ts`: sleep joins the day

In `apps/api/`:
- `+ src/sleep/sleep.controller.ts`, `+ sleep.service.ts`, `+ sleep.module.ts`: add, edit and delete, with 409 for an overlap
- `~ src/diary/diary.service.ts`, `~ src/diary/diary.module.ts`, `~ src/app.module.ts`: include sleep
- `+ test/sleep.int-spec.ts`: midnight, naps, overlaps, two overlapping saves at once (409), both clock-change nights, and access

- `~ apps/web/test/fixtures.ts`: a diary day now includes `sleep`

Docs: `~ docs/api.md`, `~ README.md`, `~ docs/repo-layout.md`, `~ apps/api/README.md`, `~ packages/contracts/README.md`

## PR 8b. Sleep on the day

Status: done

Done when: several sleep periods a day can be added, edited and deleted on the day view, and overlaps are refused.

In `apps/web/`:
- `+ hooks/use-sleep.ts`: the three writes
- `+ components/diary/sleep-card.tsx`, `+ components/diary/sleep-dialog.tsx`: the list with its total, and the form with its "Sat 23:30 to Sun 07:00" line. Between midnight and 4 am, today's form says that tonight's sleep can be added from 4 am
- `~ components/diary/day-view.tsx`, `~ lib/format.ts`: show the card, and write "7 h 30 min"
- `~ test/fixtures.ts`, `+ test/sleep-card.test.tsx`: the card's behaviour

- `~ docs/repo-layout.md`: the sleep card and its hook

## PR 9a. Medications API

Status: done

Goal: medications can be added, changed, stopped and deleted over HTTP. The HTTP tests wait for PR 9b, because one PR for both is over 1,000 lines.

Done when: a patient can add, change, stop and delete medications, following the design's rules for versions.

- `+ packages/contracts/src/medications/`: `medication-create.request.ts`, `medication-update.request.ts`, `medication-stop.request.ts`, `medication.response.ts`, `index.ts`
- `~ packages/contracts/src/index.ts`: export them

A change sends `{ timeZone, updatedAt, name, dose, times, reason }`, always complete. A stop sends `{ timeZone }` and answers 204. The server works out today from the zone.

In `apps/api/`:
- `+ src/medications/medications.controller.ts`, `+ medications.service.ts`, `+ medications.module.ts`: add, change, stop and delete. The name and reason are written to every version. Delete accepts the ID of any version and removes them all, or answers 409 if any has a recorded dose
- `+ src/medications/medication-versions.ts`, `+ medication-versions.spec.ts`: decides between correcting in place, a clean change and a crossover day, also for a second or third change on the same day. Times are compared sorted, and an unchanged dose and times start no new version. Refuses a version that is not current, or an edit based on an older `updatedAt`. The check is part of the update itself, so two requests at once cannot both pass. Takes effect today, or on the start date or last recorded dose if that is later
- `~ src/app.module.ts`: register it

Docs: `~ docs/schema.md` (remove "not enforced yet", add the last-day rule), `~ docs/api.md`, `~ README.md`, `~ docs/repo-layout.md`, `~ apps/api/README.md`, `~ packages/contracts/README.md`

## PR 9b. Medications API tests

Status: done

Done when: the medication routes are covered over HTTP, including each version branch and the access rules.

- `+ apps/api/test/medications.int-spec.ts`: each branch of that decision, changing only the name or the order of the times, the same time twice, stopping on the first day, 409 for changing or stopping an old or stopped version, 409 for an edit from an out-of-date page, two changes at once, a change and a stop at once, stopping one that started "tomorrow" after a flight west, deleting with and without doses, and access

## PR 10a. Due doses on a day

Status: done

Goal: a diary day lists due and when-needed doses. Recording waits for PR 10b, because one PR for both is over 1,000 lines.

Done when: `GET /diary/days/:date` includes due doses, when-needed doses, and `canDelete`.

- `+ packages/time/src/dose-time.ts`, `+ packages/time/test/dose-time.test.ts`, `~ packages/time/src/index.ts`: the nearest new time when a medication's times change (several doses can share one, a tie goes to the earlier, a skipped dose counts only for the same time, and an old dose not taken that is nearer keeps the new time due), and whether a dose is more than 4 hours early
- `+ packages/contracts/src/doses/dose-status.ts`, `+ packages/contracts/src/doses/index.ts`
- `~ packages/contracts/src/diary/diary-day.response.ts`, `~ packages/contracts/src/index.ts`: due and when-needed doses join the day, with the fields below

```ts
due: {
  medicationId, name, dose, reason, scheduledTime,
  record: { id, status, takenAt, timeZone } | null,
  replacedBy, current, canDelete,
}[]
whenNeeded: {
  medicationId, name, dose, reason,
  canRecord, // false for a version that no longer applies
  records: { id, takenAt, timeZone }[],
  replacedBy, current, canDelete,
}[]

// Each row is one version, and medicationId is that version's ID.
// The last version that started that day, if undoing a dose of this row would lose its dose or its time.
replacedBy: { dose, times } | null
// The version the menu edits and stops. Null once the medication is stopped.
current: { id, name, dose, times, reason, updatedAt } | null
// False if any version has a recorded dose on any day.
canDelete: boolean
```

In `apps/api/`:
- `+ src/doses/doses.service.ts`, `+ doses.module.ts`: lists the day's due and when-needed doses, with one more query for `canDelete`
- `+ src/diary/due-doses.ts`, `+ src/diary/due-doses.spec.ts`: works out what's due on a day, including crossover days, three versions in one day, switching to or from when needed, and a stopped medication's last day, both on the day and afterwards
- `~ src/diary/diary.service.ts`, `~ src/diary/diary.controller.ts`, `~ src/diary/diary.module.ts`, `~ src/app.module.ts`: include doses. The day uses the browser's time zone for today, a stopped medication's last day, and a first day's times that had already passed, which are listed so that they can be recorded

In `apps/web/`:
- `~ test/fixtures.ts`: the sample days get the new fields, or the type check fails. Only if PR 6 is merged first

Docs: `~ docs/api.md`, `~ docs/repo-layout.md`, `~ apps/api/README.md`, `~ packages/contracts/README.md`

## PR 10b. Record, correct and undo doses

Status: done

Done when: doses can be recorded, corrected and undone over HTTP.

- `+ packages/contracts/src/doses/`: `dose-due.request.ts`, `dose-when-needed.request.ts`, `dose-update.request.ts`, `dose.response.ts`, `~ index.ts`

Recording and correcting a scheduled dose both take `nextMorning`, which says that a time from 04:00 on is on the morning after: Sunday's 20:00 dose, taken on Monday at 08:30. Without it, 08:30 would mean Sunday.

In `apps/api/`:
- `+ src/doses/doses.controller.ts`, `~ doses.service.ts`, `~ doses.module.ts`: record, correct and undo. A correction changes the time or switches between taken and skipped, and keeps the medication version. Recording the other answer for a recorded dose gets 409
- `+ test/doses.int-spec.ts`: repeats, 409 for the other answer to a recorded dose, switching between taken and skipped after the medication changed, 400 for skipping a when-needed dose, after midnight, last night's dose after 4 am, a dose taken the next morning and then corrected, `canDelete` with a dose on another day, when needed, a past day that uses its own schedule, 409 for a scheduled or when-needed dose that is no longer on the list, and access

Docs: `~ docs/api.md`, `~ README.md`, `~ docs/repo-layout.md`, `~ apps/api/README.md`, `~ packages/contracts/README.md`

## PR 11a. Record doses on today

Status: done

Goal: the Day view shows medications and records today's doses. Correcting a dose, recording on a past day, and adding or stopping a medication wait for later, because one PR for all of that is over 1,000 lines.

Done when: a patient sees due and when-needed doses, and can mark today's due doses Taken or Skipped and record a when-needed dose.

In `apps/web/`:
- `+ hooks/use-doses.ts`: records a due or when-needed dose. When no answer arrives, it reloads the day. A dose taken "now" uses the clock at the moment of saving, so after 4 am a when-needed dose goes under the new day and a scheduled one keeps its own
- `+ components/diary/medications-card.tsx`: "Due this day" and "When needed"
- `+ components/diary/dose-row.tsx`: Taken and Skipped on today. A past day shows the list without recording buttons
- `~ components/diary/day-view.tsx`: show the card
- `~ test/fixtures.ts`, `+ test/medications-card.test.tsx`: the behaviour above
- `~ docs/repo-layout.md` (root): the new hook and the card

## PR 11b. Correct doses and past days

Status: done

Done when: a recorded dose can be edited or undone, a past day asks for the time, and a dose ticked more than 4 hours early asks whether it was last night's.

In `apps/web/`:
- `~ hooks/use-doses.ts`: correct and undo
- `~ components/diary/dose-row.tsx`: Edit and Undo once recorded. Undo asks first when `replacedBy` is set
- `+ components/diary/dose-dialog.tsx`: asks for the time on a past day, and corrects a recorded dose: its time, or Taken and Skipped (only the time for a when-needed dose). It starts `nextMorning` from the saved moment, so correcting 08:30 to 08:45 stays on the morning after
- `+ components/diary/early-dose-dialog.tsx`: asks whether a dose ticked more than 4 hours early was last night's, and then for its time. It loads the day before with `use-diary-day.ts`, finds the row with the same `current.id` and `scheduledTime`, and saves to that row's `medicationId`, so the dose gets the version that applied then
- `~ components/diary/medications-card.tsx`: open those dialogs
- `~ test/medications-card.test.tsx`: the behaviour above

## PR 11c. Add, edit, stop and delete a medication

Status: done

Done when: a patient can do everything in PRs 9 and 10 from the Day view.

In `apps/web/`:
- `+ hooks/use-medications.ts`: add, edit, stop and delete. When no answer arrives, it reloads the day
- `+ components/diary/medication-dialog.tsx`: add and edit, with the note about today's doses that are not recorded yet
- `+ components/diary/medication-menu.tsx`: the "⋯" menu, which offers only Delete on a past day or for a stopped medication. Delete is greyed out with "Has recorded doses" underneath when `canDelete` is false. Stop warns about today's doses that are not recorded yet, and when the medication would be removed
- `~ components/diary/medications-card.tsx`, `~ components/diary/dose-row.tsx`: Add medication and the menu
- `+ test/medication-dialog.test.tsx`, `+ test/medication-menu.test.tsx`: the behaviour above
- `~ packages/contracts/src/diary/diary-day.response.ts`, `~ apps/api/src/diary/due-doses.ts`: `current` also sends `startedOn` and `replacesId`, so Stop can say when the medication would be removed
- `~ docs/api.md`, `~ docs/repo-layout.md` (root): the new fields and the medications hook

## PR 12a. Calendar counts

Status: done

Done when: `GET /diary/calendar` returns the number of entries on each day of a month.

- `+ packages/contracts/src/diary/diary-calendar.request.ts`, `+ diary-calendar.response.ts`, `~ diary/index.ts`: a month and its counts
- `~ apps/api/src/diary/diary.controller.ts`, `~ apps/api/src/diary/diary.service.ts`: `GET /diary/calendar`
- `+ apps/api/test/diary-calendar.int-spec.ts`: counts, month edges and access
- `~ docs/api.md`, `~ docs/repo-layout.md` (root): the route

## PR 12b. Calendar view

Status: done

Done when: a month shows its entry counts, and a chosen day shows its summary and its entries, which can be edited there.

In `apps/web/`:
- `+ hooks/use-diary-calendar.ts`: loads a month
- `+ components/diary/calendar-view.tsx`, `+ components/diary/month-grid.tsx`: the view and its grid
- `+ components/diary/day-summary.tsx`: the sleep and medication lines
- `~ components/diary/diary-page.tsx`: the Day/Calendar button
- `~ components/diary/entry-list.tsx`: a title and the "Open day" button
- `~ hooks/use-entries.ts`: deleting also reloads the counts
- `~ test/fixtures.ts`, `+ test/calendar-view.test.tsx`: the behaviour above

Docs: `~ README.md`, `~ docs/repo-layout.md`

## PR 13. Search

Status: done

Done when: a word, symptom or mood finds the entry, and opens it on its day.

- `+ packages/contracts/src/diary/diary-search.request.ts`, `+ diary-search.response.ts`, `~ diary/index.ts`: words in, a page of entries out
- `+ apps/api/src/diary/diary-search.service.ts`: every word must match a note, symptom or mood name, with special characters escaped
- `~ apps/api/src/diary/diary.controller.ts`, `~ apps/api/src/diary/diary.module.ts`: `POST /diary/search`
- `+ apps/api/test/diary-search.int-spec.ts`: matching, `%` as plain text, pages, and no other patient's entries

In `apps/web/`:
- `+ hooks/use-diary-search.ts`, `+ hooks/use-debounced-value.ts`: ask after a pause in typing, and ignore late answers
- `+ components/diary/search-results.tsx`: results by day, and "Go to entry"
- `~ components/diary/diary-page.tsx`: the search field, and back to results
- `~ components/diary/day-view.tsx`, `~ components/diary/entry-list.tsx`: highlight the chosen entry
- `~ test/fixtures.ts`, `+ test/diary-search.test.tsx`: the behaviour above

Docs: `~ docs/api.md`, `~ README.md`, `~ docs/repo-layout.md`

## Checks after every PR

- Lint, types, unit tests, format, build and integration tests, with the commands to run them in the PR description
- Screens also in a real browser at phone and desktop width, because jsdom can't check layout
- Size: PRs 3a, 3b, 6a, 6b, 8, 9, 10, 11 and 12 are the likeliest to pass 1000 lines. If one does, split it. PR 11 is split into 11a, 11b and 11c. PR 12 is split into 12a and 12b

## Not touched

- `schema.prisma`, the migrations and the scoped client: the diary needs no change to them, apart from one comment and one more refused relation in PR 3a. If that turns out wrong, stop and agree the change first
- Existing files in `components/ui/`, except in PR 5a

If a file outside this list turns out to be needed, the rule at the top applies: the plan changes first.
