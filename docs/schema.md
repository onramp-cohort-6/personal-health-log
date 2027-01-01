# Personal Health Log: Schema

The design behind the database: what each table is for, who can see what, and why it is built this way. [`schema.prisma`](../packages/database/prisma/schema.prisma) is the source of truth for fields and types; the diagram is in [`schema-erd.md`](schema-erd.md).

The schema has three parts: clinics and who belongs to them, the patient's diary, and sign-in. Rules marked **(not enforced yet)** are agreed design with no code behind them, because the routes that need them do not exist.

## The tables

```
User ──< Membership >── Clinic
 │            │
 │            ├──< CareAssignment.doctorId
 │            ├──< CareAssignment.patientId
 │            ├──< Entry.patientId ──< EntrySymptom >── Symptom
 │            ├──< Symptom.patientId (a patient's own symptoms)
 │            ├──< Medication.patientId ──< Dose
 │            └──< SleepRecord.patientId
 ├──< Session
 └──< MagicLink

──<  means "one to many" (one membership, many assignments or entries)
```

Clinic tables name people by `Membership`, never by `User`, and carry `clinicId`. The one exception is a library symptom, which belongs to no clinic.

### User: who a person is

Identity only: email (always lowercase; the database refuses anything else), name, and `isConfirmed`, set on the first sign-in. A user has **no role and no clinic**. Those belong to the membership, because the same person can be a doctor at one clinic and a patient at another.

### Clinic: the tenant

A name. Every row of clinic data carries a `clinicId`.

### Membership: this person belongs to this clinic, in this capacity

One row per (user, clinic) pair. It answers two questions on every request: *is this person in this clinic*, and *what may they do there*.

| Field | Meaning |
| --- | --- |
| `id` | What other tables point to |
| `clinicId`, `userId` | The tenant and the person |
| `roles` | A set: `PATIENT` alone, or any mix of `DOCTOR` and `ADMIN` |
| `createdAt` | When they joined |
| `removedAt` | Empty while active; set when the person is removed from the clinic |

- One membership per person per clinic. All of a person's roles at a clinic sit in that one row.
- A user may belong to several clinics.
- `PATIENT` cannot be combined with `DOCTOR` or `ADMIN` in the same clinic. The **database** refuses any other role set, through a `CHECK` constraint written in the migration because Prisma cannot express it. Across clinics there is no restriction.
- Nobody moves between patient and staff at the same clinic later either, not even after being removed. Invitations refuse it. A patient who became a doctor or an admin would leave a diary behind that nobody can open. Someone who needs both uses a second account.

**Why other tables point to the membership, not the user.** The membership row carries the clinic. Dr Saab's Cedar patients hang off his Cedar membership and his Harbour patients off his Harbour one, so they cannot mix.

### CareAssignment: this doctor looks after this patient

Links a doctor's membership to a patient's membership in the same clinic. A patient can have several doctors; a doctor has many patients.

| Field | Meaning |
| --- | --- |
| `clinicId` | The tenant |
| `doctorId`, `patientId` | `Membership.id` of each |
| `createdAt` | When the doctor was assigned |

- One row per doctor and patient in a clinic.
- The **database** refuses a row that links two clinics, through composite foreign keys (listed in the ERD).
- The database does not check the roles of the two members. The service checks that `doctorId` is a doctor and `patientId` a patient.
- An assignment gives the doctor no access to the diary. It decides which doctors the patient can share a report with, once reports exist.
- Admins create and end assignments, and nobody can change one. The scoped client enforces this.
- Ending an assignment deletes the row. No history is kept.

### Entry: one moment in the diary

| Field                    | Meaning                                             |
| ------------------------ | --------------------------------------------------- |
| `clinicId`, `patientId`  | The tenant, and the owner: the patient's membership |
| `occurredAt`             | The exact moment                                    |
| `localDate`              | The diary day, which runs from 4 am to 4 am         |
| `timeZone`               | The IANA zone they were in, such as `Asia/Beirut`   |
| `mood`                   | 1 Rough to 5 Great. Optional                        |
| `note`                   | Free text. Optional                                 |
| `createdAt`, `updatedAt` |                                                     |

A patient can have any number of entries per day. A patient at two clinics keeps two separate diaries.

An entry needs at least one of a mood, a note or a symptom. The service checks this: symptoms are in another table, so a `CHECK` cannot see them.

**Why a day is stored as well as a moment.** An entry saved at 23:30 in Beirut is already the next day in Melbourne. If the day were worked out from `occurredAt`, entries would jump between days when the patient travels. `localDate` fixes the day when the entry is saved, and `timeZone` lets the screen show the time the patient saw. `Dose` works the same way.

**A diary day runs from 4 am to 4 am**. An entry or dose at 00:20 on Monday belongs to Sunday, so `localDate` can be the day before the date in `occurredAt` or `takenAt`. Sleep is the exception: its `localDate` is the calendar date the patient woke up. [`diary-design.md`](design/diary-design.md) explains why.

### Symptom and EntrySymptom: what the patient felt

`Symptom` is a list of names. `EntrySymptom` links one to an entry, with a `severity` from 1 (very mild) to 5 (very severe).

- A symptom with no `clinicId` and no `patientId` is in the **library**, which every patient can pick from. With both, it is **one patient's own**. The database refuses a row with only one of them.
- Names are unique per owner, ignoring case. The database does not compare a patient's own names with the library's, so the service looks in the library first. Otherwise a patient could add "headache" next to the library's "Headache" and split a count in two.
- A symptom appears once per entry. Deleting the entry deletes its `EntrySymptom` rows. A patient's own `Symptom` that no entry uses any more is deleted too, by the service.
- An entry may use only library symptoms and the patient's own. The database does not check this, so the service looks the symptom up through the scoped client first.

### Medication: what the patient takes

| Field                  | Meaning                                                            |
| ---------------------- | ------------------------------------------------------------------ |
| `name`, `dose`         | As the patient writes them: "Propranolol", "40 mg"                 |
| `instructions`         | How to take it, as the patient writes it: "after a meal"           |
| `times`                | Local times it is due each day, `HH:mm`. Empty means "when needed" |
| `reason`               | What a when-needed medication is for                               |
| `startedOn`, `endedOn` | The first and last day it applies. No `endedOn` means current      |
| `replacesId`           | The version this one took over from. Empty for the first version   |

- The patient creates and edits their own medications. Doctors and admins never see them.
- Changing the dose or the times ends the row and adds a new version, linked by `replacesId`. Old doses then still point to the dose and times they were taken under. Correcting the name, the instructions or the reason edits every version, and starts no new one.
- The new version starts on the day of the change, and the old one ends the day before. If a dose was already recorded that day, the old version ends on that day too, so both apply to it: a **crossover day**.
- A version that started today and has no recorded doses is edited in place, because it cannot end before it starts. If the edit brings back the dose and times of the version before it, that version is reopened and the unused one is deleted, so an undone change leaves no trace.
- A change or a stop takes effect today, or on the start date or last recorded dose if that is later. After a flight west, that can be a day later than today.
- Stopping sets `endedOn` to that day. A version that started on that day and has no recorded dose is deleted instead. If it replaced an older version, that one keeps the end date it already has. The last day of a stopped medication is left out of reports, because the table does not say whether that day was complete.
- The link is what lets a report group the versions of one medication. Matching by name would break on a corrected spelling, or on two medications with the same name.
- A medication is deleted with all its versions, and only if none of them has a recorded dose. Otherwise it can only be ended.

### Dose: what happened to one dose

| Field                 | Meaning                                                                |
| --------------------- | ---------------------------------------------------------------------- |
| `medicationId`        | Which medication, and so which dose and schedule                       |
| `localDate`           | The day it was due. For a when-needed dose, the day it was taken       |
| `scheduledTime`       | Which of the medication's `times`. Empty for a when-needed dose        |
| `status`              | `TAKEN` or `SKIPPED`                                                   |
| `takenAt`, `timeZone` | The exact moment it was taken, and the zone. No `takenAt` when skipped |

- **No row means "not recorded".** Due doses are worked out from `Medication.times` for each day, not created in advance. "Undo" deletes the row.
- Each due dose has at most one row, so a double tap cannot record it twice. When-needed doses have no limit.
- "Late" is not stored: it is the gap between `scheduledTime` and `takenAt`.
- Figures are worked out day by day, against the version that applied on that day. A due dose counts as "not recorded" only once its time has passed.
- A crossover day is left out of that medication's taken, skipped and not recorded figures, and a report says so. Its doses stay in the diary. When-needed doses are only counted, never due, so they always count.
- On a medication's first day, a time that had already passed when the medication was added (`createdAt`) and has no recorded dose is left out of the figures, because it may never have been due. The diary still lists it, so that a dose taken before can be recorded, also after a medication was deleted and added again. Everything else that day counts. This does not apply to a new version after a dose change.
- Doses are separate from entries. A day's screen shows both by `localDate`.

### SleepRecord: one period of sleep

| Field             | Meaning                                             |
| ----------------- | --------------------------------------------------- |
| `bedAt`, `wokeAt` | When they fell asleep and woke up, as exact moments |
| `localDate`       | The day the patient woke up                         |
| `timeZone`        | The IANA zone they were in                          |

- A day can have several: a night, a nap, or a night in two parts. The times tell them apart, so there is no "nap" type.
- A patient's periods cannot overlap. That also stops a double tap saving the same night twice.
- Time slept is not stored: it is `wokeAt` minus `bedAt`, and a day's total is the sum of its periods.

### Invitation: an offer to join a clinic

| Field | Meaning |
| --- | --- |
| `clinicId`, `email` | Who is invited, and where. One row per pair |
| `roles` | The roles they get. The same valid sets as a membership |
| `tokenHash` | SHA-256 of the emailed token |
| `expiresAt`, `acceptedAt` | Pending, expired and accepted all follow from these |
| `invitedById` | The admin's membership |

- Sending an invitation again replaces the token on the same row, so the old link stops working. Cancelling deletes the row.
- Only admins of the clinic can read or write invitations.
- An invitation may create an account. It never signs anyone in to an account that already exists: the link lasts 7 days, and whoever holds a forwarded email could use it.

### ActivityEvent: who did what

| Field | Meaning |
| --- | --- |
| `actorId` | The membership that did it |
| `action` | An invitation sent or cancelled, a member joined, a doctor assigned or unassigned |
| `email`, `roles` | Who was invited, and as what. Joining has only the roles |
| `doctorId`, `patientId` | The pair, for an assignment |

- A row is saved in the same transaction as the change, so there is no change without its record.
- Only admins of the clinic can read it. Nobody can change or delete a row through the scoped client.
- It never holds anything from the diary.
- Clinics made with `npm run clinic:create` start with an empty record.

### Session and MagicLink: sign-in

There are no passwords. A `MagicLink` is a one-time token emailed to the user, valid for 15 minutes. Using it creates a `Session`, valid for 7 days. The database stores only SHA-256 hashes of both: `MagicLink.tokenHash` is the hash of the emailed token, and `Session.id` is the hash of the session cookie's value. The raw values exist only in the email and the cookie, so a copy of the database cannot be used to sign in. Sessions are cached in Redis under the same hash. Neither table has a clinic: a session identifies the user only.

## Who can see what

Rights come from the roles on the active membership.

| Who              | Diary                                                         | Assignments                                     | Members                                                         |
| ---------------- | ------------------------------------------------------------- | ----------------------------------------------- | --------------------------------------------------------------- |
| Patient          | Create, read, edit and delete their own, in the active clinic | See their own                                   | See themselves and their doctors                                |
| Doctor           | None                                                          | See their own, except those of removed patients | See themselves and their assigned patients, except removed ones |
| Admin            | None. Admins never read clinical content.                     | See all; create and end them                    | See all; add, change and remove them                            |
| Doctor and admin | None                                                          | Both sets of rights                             | Both sets of rights                                             |

The diary is entries, symptoms, medications, doses and sleep. Library symptoms are read-only for everyone. Doctors will see only the reports a patient shares with them.

The scoped client enforces all of this. Today's routes let a patient add, edit, delete and read their own entries, a doctor read their patient list, and admins invite people and assign doctors. Nobody can change a row's clinic or owner (the user of a membership, the doctor and patient of an assignment, the patient of an entry).

Anything the caller cannot see should answer 404, the same as something that does not exist.

## How each request finds its clinic

1. **Authentication.** The session cookie gives the user, not a clinic.
2. **Clinic resolution.** The client sends `X-Clinic-Id`. The server loads the user's active membership there; no membership, or a removed one, is a 403. Roles come from this membership, never from the client.
3. **Scope.** `{ clinicId, membershipId, roles }` is stored for the request in `AsyncLocalStorage`.
4. **Central filter.** The scoped client adds `clinicId` to every query on a clinic table, plus the role rules above. Library symptoms, which have no clinic, are the one exception. `Clinic` is read-only and limited to the active clinic. With no scope, the query throws rather than running unfiltered. A clinic model with no rule of its own throws too, so a new table is never readable by default.

**Relations.** Prisma does not filter nested relations, so the scoped client throws if a query names one that leads to diary rows, memberships, assignments, sessions or sign-in links, anywhere in its arguments. `db.membership.findMany({ include: { entries: true } })` is refused; use `db.entry`. Relations to a single row (`clinic`, `user`, `doctor`, `patient`) are still allowed, and are not filtered.

**Models outside a clinic.** The scoped client refuses any model it does not list as a clinic model, such as `User`, `Session` and `MagicLink`. The API reads those three through the plain client.

**Raw SQL.** `$queryRaw`, `$executeRaw` and their unsafe forms are refused on the scoped client, because the filter cannot reach inside SQL.

Three actions have no clinic yet: "list my memberships", for the clinic picker, creating a clinic, and opening an invitation. A doctor at two clinics sees one clinic at a time.

## Removing people and deleting data

Removing someone from a clinic is a **soft delete**: set `removedAt` on their membership. Access ends at once, the data stays, and clearing `removedAt` undoes it. The sign-in lookups and the doctor's queries already respect `removedAt`; there is no route that sets it yet.

| Removed member | Their assignments | Their entries |
| --- | --- | --- |
| Doctor | Deleted, so patients cannot share a report with someone who has left **(not enforced yet)** | Not affected |
| Patient | Kept, but hidden from doctors | Kept, hidden from everyone |
| Last active admin | Refused: a clinic keeps at least one active admin **(not enforced yet: no route removes anyone)** | Not applicable |

Foreign keys between clinic tables are `RESTRICT`, so deleting a membership that still has data fails instead of wiping a diary. The one exception is `EntrySymptom`, which is part of its entry and is deleted with it. Sessions and magic links are deleted with their user.

A patient who deletes an entry deletes it for good, with its symptoms. There is no hidden copy to restore: an entry is quick to add again. A report will keep its own copy of what it shows, so deleting an entry will not change a report already shared.

## Extending the schema

Every new table with patient data follows the `Entry` pattern: it carries `clinicId` and `patientId`, with a composite foreign key to `Membership`. A table that hangs off another patient table points to that parent on `(clinicId, patientId, id)` instead, as `EntrySymptom` and `Dose` do. The parent already points to the membership, and the database then refuses a child whose owner differs from its parent's. It also needs an entry in `CLINIC_MODELS` in the scoped client, its own rule in `scopeFilter` (a model without one is refused), its clinic and owner fields in `PROTECTED_FIELDS`, any list relation to it in `GUARDED_RELATIONS`, and an isolation test.

### Rules the migration adds

Prisma cannot express these, so they are written by hand in the migration SQL, like the role check on `memberships`:

| Table            | Rule                                                                                                    |
| ---------------- | ------------------------------------------------------------------------------------------------------- |
| `entries`        | `mood` is 1 to 5                                                                                        |
| `entry_symptoms` | `severity` is 1 to 5                                                                                    |
| `sleep_records`  | `woke_at` is after `bed_at`, by 24 hours at most                                                        |
| `sleep_records`  | No overlapping periods for one patient: an exclusion constraint, which needs the `btree_gist` extension |
| `medications`    | `times` is not null; `ended_on` is not before `started_on`                                              |
| `doses`          | Taken has a `taken_at`. Skipped has none, and has a `scheduled_time`.                                   |
| `activity_events` | An email for invitations only; a doctor and a patient for assignments only |
| `symptoms`       | `clinic_id` and `patient_id` are both set or both empty                                                 |
| `symptoms`       | Unique on `(clinic_id, patient_id, lower(name))`, with `NULLS NOT DISTINCT` so it covers the library    |

## Decisions and why

| Rejected                                               | Reason                                                                                                    |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| One membership per user                                | The project guide asks for users linked to one or more tenants                                            |
| Separate patient and staff accounts                    | Needs its own registration logic for no gain over roles on a membership                                   |
| Diary rows owned by the user ID                        | Does not keep a person's data apart per clinic                                                            |
| One diary shared out to several clinics                | Entries would not belong to a tenant                                                                      |
| Clinic stored in the session or token                  | Needs a new one on every clinic switch                                                                    |
| Doctors see every patient in their clinic              | Patient data is private by default                                                                        |
| A merged view for doctors at several clinics           | It is a query across tenants                                                                              |
| A switch that shares the diary with a doctor           | All or nothing, and it covers entries written later. The patient shares reports instead.                  |
| Cascade deletes from `Membership`                      | One mistaken delete would wipe a diary                                                                    |
| One daily log row with mood, sleep, symptoms and doses | Several episodes in a day each need their own time, and the patient picks entries one by one for a report |
| Matching medication versions by name                   | Breaks on a corrected spelling, or on two medications with the same name                                  |
| A separate mood table                                  | Mood is part of an entry. An entry with only a mood covers a quick check-in.                              |
| Doses attached to an entry                             | A dose is recorded when it is taken, with or without an entry. Adherence counts doses, not entries.       |
| A "not recorded" row for every due dose                | Needs a job to create rows for days that may never be opened. A missing row says the same.                |
| The day worked out from the timestamp                  | Moves entries to another day when the patient travels                                                     |
| Symptom names typed into each entry                    | Spelling variants would split the counts behind charts and reports                                        |
| Stored averages and adherence rates                    | They can be worked out from the rows, and would go stale after an edit                                    |
| One sleep total per day                                | Cannot hold naps or broken sleep, or show when the patient went to bed                                    |
| Severity from 1 to 10                                  | Five steps match the mood scale and are quick to pick on a phone                                          |
| Keeping a hidden copy of a deleted entry               | Health data the patient deletes should be gone. An entry is quick to add again.                           |
