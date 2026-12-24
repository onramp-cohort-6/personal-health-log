# Personal Health Log: Schema

The design behind the database: what each table is for, who can see what, and why it is built this way. [`schema.prisma`](../packages/database/prisma/schema.prisma) is the source of truth for fields and types; the diagram is in [`schema-erd.md`](schema-erd.md).

The schema is small on purpose: five tables that every later feature depends on, plus two for sign-in. Rules marked **(not enforced yet)** are agreed design with no code behind them, because the routes that need them do not exist.

## The tables

```
User ──< Membership >── Clinic
 │            │
 │            ├──< CareAssignment.doctorId
 │            ├──< CareAssignment.patientId
 │            └──< Entry.patientId
 ├──< Session
 └──< MagicLink

──<  means "one to many" (one membership, many assignments or entries)
```

`CareAssignment` and `Entry` name people by `Membership`, never by `User`. Both also carry `clinicId`.

### User: who a person is

Identity only: email, name, and `isConfirmed`, set on the first sign-in. A user has **no role and no clinic**. Those belong to the membership, because the same person can be a doctor at one clinic and a patient at another.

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

**Why other tables point to the membership, not the user.** The membership row carries the clinic. Dr Saab's Cedar patients hang off his Cedar membership and his Harbour patients off his Harbour one, so they cannot mix.

### CareAssignment: this doctor looks after this patient

Links a doctor's membership to a patient's membership in the same clinic. A patient can have several doctors; a doctor has many patients.

| Field | Meaning |
| --- | --- |
| `clinicId` | The tenant |
| `doctorId`, `patientId` | `Membership.id` of each |
| `sharesEntries` | The patient's switch: may this doctor read my entries? Default `false` |
| `createdAt` | When the doctor was assigned |

- One row per doctor and patient in a clinic.
- The **database** refuses a row that links two clinics, through composite foreign keys (listed in the ERD).
- The database does not check the roles of the two members. That `doctorId` is a doctor and `patientId` a patient is a service check **(not enforced yet)**.
- Admins create and end assignments; only the patient changes `sharesEntries`. A new assignment always starts unshared. The scoped client enforces all of this, but there are no routes for it yet.
- Sharing is a live view, not a copy: turning it off hides the entries again.
- Ending an assignment deletes the row, and the share with it. No history is kept.

### Entry: a diary entry

| Field | Meaning |
| --- | --- |
| `clinicId` | The tenant |
| `patientId` | The owner: the patient's membership |
| `occurredAt` | When it happened |
| `note` | Free text |
| `createdAt`, `updatedAt` | |

A patient can have any number of entries per day. A patient at two clinics keeps two separate diaries.

### Session and MagicLink: sign-in

There are no passwords. A `MagicLink` is a one-time token emailed to the user, valid for 15 minutes. Using it creates a `Session`, valid for 7 days. The database stores only SHA-256 hashes of both: `MagicLink.tokenHash` is the hash of the emailed token, and `Session.id` is the hash of the session cookie's value. The raw values exist only in the email and the cookie, so a copy of the database cannot be used to sign in. Sessions are cached in Redis under the same hash. Neither table has a clinic: a session identifies the user only.

## Who can see what

Rights come from the roles on the active membership.

| Who              | Entries                                                                 | Assignments                                                                      | Members                                                         |
| ---------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Patient          | Create, read, edit and delete their own, in the active clinic           | See their own; turn `sharesEntries` on or off                                    | See themselves and their doctors                                |
| Doctor           | Read entries of patients assigned to them **and** sharing. Never write. | See their own, except those of removed patients, and whether each patient shares | See themselves and their assigned patients, except removed ones |
| Admin            | None. Admins never read clinical content.                               | See all; create and end them                                                     | See all; add, change and remove them                            |
| Doctor and admin | The doctor rights, nothing more                                         | Both sets of rights                                                              | Both sets of rights                                             |

The scoped client enforces all three columns. Today's routes only read: a patient's or doctor's entries, and a doctor's patient list. Nobody can change a row's clinic or owner (the user of a membership, the doctor and patient of an assignment, the patient of an entry).

Anything the caller cannot see should answer 404, the same as something that does not exist.

## How each request finds its clinic

1. **Authentication.** The session cookie gives the user, not a clinic.
2. **Clinic resolution.** The client sends `X-Clinic-Id`. The server loads the user's active membership there; no membership, or a removed one, is a 403. Roles come from this membership, never from the client.
3. **Scope.** `{ clinicId, membershipId, roles }` is stored for the request in `AsyncLocalStorage`.
4. **Central filter.** The scoped client adds `clinicId` to queries on `Membership`, `CareAssignment` and `Entry`, plus the role rules above. `Clinic` is read-only and limited to the active clinic. With no scope, the query throws rather than running unfiltered. A clinic model with no rule of its own throws too, so a new table is never readable by default.

**Relations.** Prisma does not filter nested relations, so the scoped client throws if a query names one that leads to entries, memberships, assignments, sessions or sign-in links, anywhere in its arguments. `db.membership.findMany({ include: { entries: true } })` is refused; use `db.entry`. Relations to a single row (`clinic`, `user`, `doctor`, `patient`) are still allowed, and are not filtered.

**Models outside a clinic.** The scoped client refuses any model it does not list as a clinic model, such as `User`, `Session` and `MagicLink`. The API reads those three through the plain client.

**Raw SQL.** `$queryRaw`, `$executeRaw` and their unsafe forms are refused on the scoped client, because the filter cannot reach inside SQL.

The one query without a clinic is "list my memberships", for the clinic picker. A doctor at two clinics sees one clinic at a time.

## Removing people and deleting data

Removing someone from a clinic is a **soft delete**: set `removedAt` on their membership. Access ends at once, the data stays, and clearing `removedAt` undoes it. The sign-in lookups and the doctor's queries already respect `removedAt`; there is no route that sets it.

| Removed member | Their assignments | Their entries |
| --- | --- | --- |
| Doctor | Deleted, so patients stop sharing with someone who has left **(not enforced yet)** | Not affected |
| Patient | Kept, but hidden from doctors | Kept, hidden from everyone |
| Last active admin | Refused: a clinic keeps at least one active admin **(not enforced yet)** | Not applicable |

Foreign keys between clinic tables are `RESTRICT`, so deleting a membership that still has data fails instead of wiping a diary. Sessions and magic links are deleted with their user.

## Extending the schema

Every new table with patient data follows the `Entry` pattern: it carries `clinicId` and `patientId`, with a composite foreign key to `Membership`. It also needs an entry in `CLINIC_MODELS` in the scoped client, its access rules there, its clinic and owner fields in `PROTECTED_FIELDS`, any list relation to it in `GUARDED_RELATIONS`, and an isolation test.

## Decisions and why

| Rejected | Reason |
| --- | --- |
| One membership per user | The project guide asks for users linked to one or more tenants |
| Separate patient and staff accounts | Needs its own registration logic for no gain over roles on a membership |
| Diary rows owned by the user ID | Does not keep a person's data apart per clinic |
| One diary shared out to several clinics | Entries would not belong to a tenant |
| Clinic stored in the session or token | Needs a new one on every clinic switch |
| Doctors see every patient in their clinic | Patient data is private by default |
| A merged view for doctors at several clinics | It is a query across tenants |
| Cascade deletes from `Membership` | One mistaken delete would wipe a diary |
