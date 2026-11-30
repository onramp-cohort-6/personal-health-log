# Personal Health Log: Core Schema for the First Prototype

* **Author:** Sam
* **Date:** 2026-11-30
* **Version:** 3 (Prisma 6; removing members; suggested answers to the open questions)
* **Status:** Proposal for team review. Not reviewed by the Goldfish reviewers (skipped to start prototyping sooner).
* **Builds on:** `plan-comparison-v1.md`, `design-draft-v3.md`, `erd-v3.md`. Where they differ, this brief wins for the prototype.

## Overview

The three team plans describe 15 to 21 tables each and disagree on the user model, which makes it hard to start coding. This brief cuts the schema to the five tables every later feature depends on: who a person is, which clinic they belong to and in what role, which doctor looks after which patient, and the patient's diary entries.

First features on top: a patient writes entries, a doctor cannot read them until the patient shares, and nothing crosses between clinics. Symptoms, medications, reports and AI come later as new tables hanging off these five.

## The five tables

```
User ──< Membership >── Clinic
              │
              ├──< CareAssignment.doctorId
              ├──< CareAssignment.patientId
              └──< Entry.patientId

──<  means "one to many" (one membership, many assignments or entries)
```

Every arrow from `CareAssignment` and `Entry` points to `Membership`, never to `User`.

**User: who a person is.** Identity only: `id`, `email` (unique), `passwordHash`, `name`, `createdAt`. A user has **no role and no clinic**; those belong to the membership, because the same person can be a doctor at one clinic and have no role at another.

**Clinic: the tenant.** `id`, `name`, `createdAt`. Every row of clinic data carries a `clinicId`.

### Membership: this person belongs to this clinic, in this capacity

One row per (user, clinic) pair. It answers the two questions the server asks on every request: *which clinic is this request about*, and *what may this person do there*.

| Field | Meaning |
| --- | --- |
| `id` | What other tables point to |
| `clinicId`, `userId` | The tenant and the person |
| `roles` | A set: `PATIENT` alone, or any mix of `DOCTOR` and `ADMIN` |
| `createdAt` | When they joined |
| `removedAt` | Empty while active; set when the person is removed from the clinic |

Rules:

* One membership per person per clinic (unique on `clinicId`, `userId`). All of a person's roles at a clinic sit in that one row.
* A user may belong to several clinics, as the guide asks (users "linked to one or more tenants through a membership that carries their role", guide p.2).
* `PATIENT` cannot be combined with `DOCTOR` or `ADMIN` in the same clinic (service check). Across clinics there is no restriction.
* `DOCTOR` and `ADMIN` together are allowed, for small clinics where the doctor runs the clinic.

| Membership `id` | Person | Clinic | Roles |
| --- | --- | --- | --- |
| m1 | Dr Saab | Cedar | DOCTOR |
| m2 | Dr Saab | Harbour | DOCTOR |
| m3 | Rana | Cedar | PATIENT |
| m4 | Dr Haddad | Cedar | DOCTOR, ADMIN |

**Why other tables point to the membership, not the user.** The membership row carries the clinic. Dr Saab's Cedar patients hang off m1 and his Harbour patients off m2, so they can never mix.

### CareAssignment: this doctor looks after this patient

One row links a doctor's membership to a patient's membership in the same clinic. A patient can have several doctors; a doctor has many patients.

| Field | Meaning |
| --- | --- |
| `id` | The assignment's own ID |
| `clinicId` | The tenant, repeated so the central filter works as on every other table |
| `doctorId` | `Membership.id` of the doctor at this clinic (m1 above) |
| `patientId` | `Membership.id` of the patient at this clinic (m3 above) |
| `sharesEntries` | The patient's switch: may this doctor read my entries? Default `false` |
| `createdAt` | |

Rules:

* Unique on (`clinicId`, `doctorId`, `patientId`).
* Both memberships must belong to `clinicId`. Composite foreign keys on (`clinicId`, `doctorId`) and (`clinicId`, `patientId`), referencing (`clinicId`, `id`) on `Membership`, make the **database** refuse a row that links two clinics: `clinicId = Cedar` with `doctorId = m2` fails.
* The service checks that `doctorId` has the `DOCTOR` role and `patientId` the `PATIENT` role; the database cannot look inside the `roles` array.
* An admin creates assignments (the seed script, for now). Ending an assignment deletes the row. Only the patient changes `sharesEntries`; turning it off hides the entries again, because sharing raw entries is a live view, not a copy.

**Known weakness.** `sharesEntries` mixes the clinic's decision (assignment) with the patient's (sharing), so ending an assignment ends the share. Acceptable for now; report sharing gets its own table later.

### Entry: a diary entry

| Field | Meaning |
| --- | --- |
| `id` | |
| `clinicId` | The tenant |
| `patientId` | The owner: the patient's membership |
| `occurredAt` | When it happened |
| `note` | Free text (length limit in Zod, for example 4,000 characters) |
| `createdAt`, `updatedAt` | |

Mood, sleep, symptoms and medications are left out on purpose. Plain text is enough to prove ownership, isolation and sharing, and each of those fields arrives later as a new nullable column or table, without rework.

## Who can see what

Rights come from the roles on the active membership.

| Who | Entries | Assignments |
| --- | --- | --- |
| Patient | Create, read, edit, delete their own, in the active clinic | See their doctors' names; turn `sharesEntries` on or off |
| Doctor | Read entries of patients assigned to them **and** sharing. Never write | See their assigned patients and whether each shares |
| Admin | None. Admins never read clinical content | Create and end assignments (seed only, for now) |
| Doctor and admin | The doctor rights, nothing more | Both sets of rights |

A doctor's entry query, in words:

```
Entry where clinicId = the active clinic
  and patientId in (CareAssignment where doctorId = my membership
                                     and sharesEntries = true
                                     and the patient's membership is not removed)
```

An unassigned doctor, or an assigned doctor whose patient has not shared, sees nothing. A doctor at another clinic fails the `clinicId` filter first. Anything the caller cannot see answers **404**, the same as something that does not exist.

## How each request finds its clinic

1. **Authentication.** Check the access token (JWT). It carries the user ID only, no clinic.
2. **Clinic resolution.** The client sends an `X-Clinic-Id` header. The server loads the membership for (user, clinic). If there is none, or it has `removedAt` set, the answer is 403. Roles come from this membership, never from the client. The guide allows this method ("header validated against membership", guide p.2).
3. **Scope.** Middleware stores `{ clinicId, membershipId, roles }` for the request (Node's `AsyncLocalStorage`). Services read `membershipId` from the scope and never see the user ID, so they cannot pass one where a membership ID belongs.
4. **Central filter.** One Prisma client extension adds `clinicId` to every query on `Membership`, `CareAssignment` and `Entry`, and adds the owner rule above to `Entry` queries. With no scope, the query fails rather than running unfiltered.

The one query without a clinic is "list my memberships", for the clinic picker after login (skipped with one membership). A doctor at two clinics sees **one clinic at a time**; a merged "all my patients" list would be a query across tenants, which the filter exists to block.

## Removing people and deleting data

**Removing someone from a clinic is a soft delete:** set `removedAt` on their membership. The row and everything linked to it stay in the database. Undoing it means clearing `removedAt`, and the person's data comes back with them.

| Removed member | Their assignments | Their entries |
| --- | --- | --- |
| Doctor | Deleted, so patients stop sharing with someone who has left | Not affected |
| Patient | Kept, but unreachable (the doctor query skips removed patients) | Kept, hidden from everyone |
| Last active admin | Refused: a clinic keeps at least one active admin | n/a |

**Real deletion** (later, not in the prototype) uses one `eraseMembership(id)` function that deletes assignments, then entries, then the membership, in one transaction. Foreign keys stay on Prisma's default, **Restrict**, so if a new table is forgotten in that function the erase fails instead of leaving orphans. Backups and copies sent to an AI provider are out of reach; the feature must say so.

## Seed data, demo and tests

The seed script creates two clinics and these members:

| Person | Cedar Clinic | Harbour Clinic |
| --- | --- | --- |
| Dr Haddad | DOCTOR, ADMIN | |
| Dr Saab | DOCTOR | DOCTOR |
| Nour | | ADMIN |
| Rana | PATIENT | |
| Karim | | PATIENT |
| Maya *(tests only)* | PATIENT | PATIENT |

Assignments: Dr Saab to Rana (Cedar, not yet shared); Dr Saab to Karim (Harbour, shared). Dr Haddad is not assigned to Rana.

**Demo script:**

1. Rana writes an entry at Cedar.
2. Dr Saab, at Cedar, sees Rana in his list, marked "not shared"; her entries are hidden.
3. Rana turns sharing on. Dr Saab now reads her entry.
4. Dr Haddad, same clinic but not assigned, cannot see Rana's entries.
5. Dr Saab switches to Harbour. He sees Karim only. Rana's entry requested with the Harbour header returns 404.

**Isolation tests** (in CI, against a real database):

* A doctor at another clinic cannot read or change an entry (404).
* An unassigned doctor, and an assigned doctor without sharing, cannot read entries.
* A patient cannot read another patient's entries; an admin-only member cannot read any.
* Maya sees only the active clinic's entries; her two diaries never mix.
* A removed member gets 403 at that clinic, and still works at their other clinic.
* A `CareAssignment` or `Entry` whose memberships are in another clinic cannot be stored.

## Prisma schema

Prisma 6. Checked with Prisma's schema validator.

```prisma
// Rule: any field that names a person in a role (patientId, doctorId)
// points to Membership. Only Membership.userId points to User.

generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum Role {
  PATIENT
  DOCTOR
  ADMIN
}

model User {
  id           String       @id @default(uuid()) @db.Uuid
  email        String       @unique
  passwordHash String
  name         String
  createdAt    DateTime     @default(now())
  memberships  Membership[]
}

model Clinic {
  id              String           @id @default(uuid()) @db.Uuid
  name            String
  createdAt       DateTime         @default(now())
  memberships     Membership[]
  careAssignments CareAssignment[]
  entries         Entry[]
}

model Membership {
  id        String    @id @default(uuid()) @db.Uuid
  clinicId  String    @db.Uuid
  userId    String    @db.Uuid
  roles     Role[]
  createdAt DateTime  @default(now())
  removedAt DateTime?

  clinic Clinic @relation(fields: [clinicId], references: [id])
  user   User   @relation(fields: [userId], references: [id])

  doctorAssignments  CareAssignment[] @relation("AssignmentDoctor")
  patientAssignments CareAssignment[] @relation("AssignmentPatient")
  entries            Entry[]

  @@unique([clinicId, userId])
  @@unique([clinicId, id]) // target of the composite foreign keys
  @@index([userId])
}

model CareAssignment {
  id            String   @id @default(uuid()) @db.Uuid
  clinicId      String   @db.Uuid
  doctorId      String   @db.Uuid
  patientId     String   @db.Uuid
  sharesEntries Boolean  @default(false)
  createdAt     DateTime @default(now())

  clinic  Clinic     @relation(fields: [clinicId], references: [id])
  doctor  Membership @relation("AssignmentDoctor", fields: [clinicId, doctorId], references: [clinicId, id])
  patient Membership @relation("AssignmentPatient", fields: [clinicId, patientId], references: [clinicId, id])

  @@unique([clinicId, doctorId, patientId])
  @@index([clinicId, patientId])
}

model Entry {
  id         String   @id @default(uuid()) @db.Uuid
  clinicId   String   @db.Uuid
  patientId  String   @db.Uuid
  occurredAt DateTime
  note       String
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt

  clinic  Clinic     @relation(fields: [clinicId], references: [id])
  patient Membership @relation(fields: [clinicId, patientId], references: [clinicId, id])

  @@index([clinicId, patientId, occurredAt])
}
```

## How the schema grows

Every later table follows the `Entry` pattern: it carries `clinicId` and, for patient data, `patientId` with a composite foreign key to `Membership`. The five core tables do not change.

| Feature | Added as |
| --- | --- |
| Mood, sleep hours | Nullable columns on `Entry` (or a `SleepRecord` table) |
| Symptoms | `LibrarySymptom` (reference data, no clinic); `CustomSymptom`, `EntrySymptom` |
| Medications and doses | `Medication`, `Dose` |
| Invitations; adding clinics and doctors | `Invitation` (`clinicId`, roles, code or email); backend endpoints writing `Clinic` and `Membership` |
| Composite reports | `Report` (frozen content) and `ReportShare` (report to assignment) |
| Semantic search | `EntryEmbedding` (`clinicId`, `patientId`, `entryId`, vector) |
| Assignment history | `startedAt` / `endedAt` on `CareAssignment`, one row per period of care, with a hand-written unique index on active rows |

## Goals and non-goals

* **In scope:** the five tables; several memberships per user with roles per membership; patient entry CRUD; doctors read only assigned, sharing patients; clinic chosen per request by a header checked against membership, with a clinic picker; one Prisma extension that filters centrally and fails closed; soft removal of members; seed with two clinics; isolation tests in CI.
* **Not in this first pass:** invitations and creating clinics from the app; mood, sleep, symptoms, medications, visit records, calendar, dashboard; reports, AI, embeddings; a merged cross-clinic view; data shared across a patient's clinics (a patient at two clinics keeps two diaries); assignment history; erasing data; row-level security.

## Alternatives weighed

* **Separate patient and staff account types** (design draft v3): rejected; needs its own registration logic, and both teammates' plans use one user model.
* **One membership per user:** rejected; the guide asks for one or more tenants per user.
* **Diary rows owned by the user ID:** rejected; it does not keep a person's data apart per clinic.
* **Clinic in the JWT with a switch endpoint** (Fakhr, Mohammad): rejected; needs new tokens on every switch.
* **Doctors see every patient in their clinic:** rejected; can be added later as a role or flag.
* **A separate sharing table now:** deferred until reports.
* **Renaming `Membership` to `Role`, or one row per role:** rejected; the row holds a set of roles, the name collides with the enum, and the guide says "membership".
* **`patientMembershipId` / `doctorMembershipId`; `entriesShared`:** replaced by `patientId` / `doctorId` plus the naming rule, and by `sharesEntries` (cannot be read as a count).
* **Mood and other fields now:** deferred; not needed to prove isolation.
* **A merged view for doctors at several clinics:** rejected; it is a query across tenants.
* **One personal diary shared out to several clinics:** rejected; entries would not belong to a tenant.
* **`removedAt` on `CareAssignment`:** rejected; it adds a condition to every doctor query and, with the unique rule, keeps only the last removal, not real history.
* **Cascade deletes from `Membership`:** rejected; one mistaken delete would wipe a diary.
* **Prisma 7:** deferred; Prisma 6 is more common and familiar. Upgrading later changes setup files, not the design.

## Next steps

1. **Adopt the five tables as the starting schema**; the three plans remain a source of later features. Conventions: person-in-role fields point to `Membership`; the tenant column is `clinicId`; IDs are database-generated UUIDs.
2. **Build order:** (1) repository in the guide's monorepo layout, schema, first migration, seed; (2) register, login, refresh, logout; (3) clinic resolution, scope, Prisma extension and isolation tests, before any feature route; (4) patient entries; (5) doctor patient list, shared entries, patient share switch; (6) web app: login, clinic picker, patient diary, doctor patient list.

## Open questions: Sam's suggested answers, for team review

| Question | Suggested answer |
| --- | --- |
| Prisma 6 or 7? | **Prisma 6** for now: more common, and most examples and AI-generated code use it. Upgrade later if the team prefers; only setup files change (database URL moves to `prisma.config.ts`, a driver adapter is added). |
| Can a patient see the names of their assigned doctors? | **Yes.** The patient's screen lists their doctors, with a share switch for each. |
| What happens when a membership is removed? | **Soft delete** with `removedAt`: access ends at once, data stays, undo by clearing it. A removed doctor's assignments are deleted; a removed patient's entries and assignments stay hidden. The last active admin cannot be removed. |
| How is data really deleted? | **Later, by one `eraseMembership` function** in a transaction, with foreign keys left on Restrict so a forgotten table makes it fail rather than leave orphans. Backups and AI provider copies are out of reach and must be stated. |
| Does ending an assignment keep history? | **No, for now:** the row is deleted. Proper history (one row per period of care) can be added later without changing anything else. |
