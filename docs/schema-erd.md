# Personal Health Log: Schema ERD

Every table in [`schema.prisma`](../packages/database/prisma/schema.prisma). The reasoning is in [`schema.md`](schema.md). Update this diagram in the same pull request as any schema change.

The diagram uses the Prisma model and field names. In the database, tables and columns are snake_case (`memberships.clinic_id`).

```mermaid
erDiagram
    User ||--o{ Membership : "belongs via"
    User ||--o{ Session : "signed in with"
    User ||--o{ MagicLink : "requested"
    Clinic ||--o{ Membership : "has"
    Clinic ||--o{ CareAssignment : "scopes"
    Clinic ||--o{ Entry : "scopes"
    Clinic |o--o{ Symptom : "scopes (none = library)"
    Clinic ||--o{ Medication : "scopes"
    Clinic ||--o{ SleepRecord : "scopes"
    Clinic ||--o{ Invitation : "scopes"
    Membership ||--o{ Invitation : "invitedById"
    Clinic ||--o{ ActivityEvent : "scopes"
    Membership ||--o{ ActivityEvent : "actorId"
    Membership |o--o{ ActivityEvent : "doctorId (assignments)"
    Membership |o--o{ ActivityEvent : "patientId (assignments)"
    Membership ||--o{ CareAssignment : "doctorId"
    Membership ||--o{ CareAssignment : "patientId"
    Membership ||--o{ Entry : "patientId (owner)"
    Membership |o--o{ Symptom : "patientId (none = library)"
    Membership ||--o{ Medication : "patientId (owner)"
    Membership ||--o{ SleepRecord : "patientId (owner)"
    Entry ||--o{ EntrySymptom : "felt"
    Symptom ||--o{ EntrySymptom : "names"
    Medication ||--o{ Dose : "recorded as"
    Medication |o--o| Medication : "replaces"

    User {
        uuid id PK
        text email UK
        text name
        boolean isConfirmed "set on first sign-in"
        timestamptz createdAt
    }
    Clinic {
        uuid id PK
        text name
        timestamptz createdAt
    }
    Membership {
        uuid id PK
        uuid clinicId FK
        uuid userId FK
        Role[] roles "PATIENT, DOCTOR, ADMIN"
        timestamptz createdAt
        timestamptz removedAt "null = active"
    }
    Invitation {
        uuid id PK
        uuid clinicId FK
        text email "lowercase"
        Role[] roles
        text tokenHash UK "SHA-256 of the emailed token"
        timestamptz expiresAt
        timestamptz acceptedAt "null = not accepted"
        uuid invitedById FK "Membership.id"
        timestamptz createdAt
        timestamptz updatedAt
    }
    ActivityEvent {
        uuid id PK
        uuid clinicId FK
        uuid actorId FK "Membership.id"
        ActivityAction action
        text email "invitations only"
        Role[] roles "invited, or joined, as"
        uuid doctorId FK "Membership.id, assignments only"
        uuid patientId FK "Membership.id, assignments only"
        timestamptz createdAt
    }
    CareAssignment {
        uuid id PK
        uuid clinicId FK
        uuid doctorId FK "Membership.id"
        uuid patientId FK "Membership.id"
        timestamptz createdAt
    }
    Entry {
        uuid id PK
        uuid clinicId FK
        uuid patientId FK "Membership.id"
        timestamptz occurredAt
        date localDate "the patient's day"
        text timeZone "IANA zone"
        smallint mood "1-5, optional"
        text note "optional"
        timestamptz createdAt
        timestamptz updatedAt
    }
    Symptom {
        uuid id PK
        uuid clinicId FK "null = library"
        uuid patientId FK "Membership.id, null = library"
        text name
        timestamptz createdAt
    }
    EntrySymptom {
        uuid id PK
        uuid clinicId FK
        uuid patientId FK
        uuid entryId FK
        uuid symptomId FK
        smallint severity "1-5"
    }
    Medication {
        uuid id PK
        uuid clinicId FK
        uuid patientId FK "Membership.id"
        text name
        text dose "optional"
        text instructions "optional"
        text[] times "HH:mm, empty = when needed"
        text reason "optional"
        date startedOn
        date endedOn "null = current"
        uuid replacesId FK "null = first version"
        timestamptz createdAt
        timestamptz updatedAt
    }
    Dose {
        uuid id PK
        uuid clinicId FK
        uuid patientId FK
        uuid medicationId FK
        date localDate "day due, or taken"
        text scheduledTime "null = when needed"
        DoseStatus status "TAKEN, SKIPPED"
        timestamptz takenAt "null = skipped"
        text timeZone "IANA zone"
        timestamptz createdAt
        timestamptz updatedAt
    }
    SleepRecord {
        uuid id PK
        uuid clinicId FK
        uuid patientId FK "Membership.id"
        timestamptz bedAt
        timestamptz wokeAt
        date localDate "the day of wokeAt"
        text timeZone "IANA zone"
        timestamptz createdAt
        timestamptz updatedAt
    }
    Session {
        text id PK "SHA-256 of the cookie value"
        uuid userId FK
        timestamptz expiresAt
        timestamptz createdAt
    }
    MagicLink {
        uuid id PK
        uuid userId FK
        text tokenHash UK "SHA-256 of the emailed token"
        timestamptz expiresAt
        timestamptz usedAt "null = unused"
        timestamptz createdAt
    }
```

Mermaid cannot draw composite foreign keys, so they are listed here. They keep both ends of a link in the same clinic, and a child row under the same patient as its parent:

- `Invitation(clinicId, invitedById)` → `Membership(clinicId, id)`
- `ActivityEvent(clinicId, actorId)`, and the same with `doctorId` and `patientId` → `Membership(clinicId, id)`
- `CareAssignment(clinicId, doctorId)` → `Membership(clinicId, id)`
- `CareAssignment(clinicId, patientId)` → `Membership(clinicId, id)`
- `Entry(clinicId, patientId)` → `Membership(clinicId, id)`
- `Symptom(clinicId, patientId)` → `Membership(clinicId, id)`, not checked for library symptoms
- `Medication(clinicId, patientId)` → `Membership(clinicId, id)`
- `SleepRecord(clinicId, patientId)` → `Membership(clinicId, id)`
- `EntrySymptom(clinicId, patientId, entryId)` → `Entry(clinicId, patientId, id)`
- `Dose(clinicId, patientId, medicationId)` → `Medication(clinicId, patientId, id)`
- `Medication(clinicId, patientId, replacesId)` → `Medication(clinicId, patientId, id)`, not checked for a first version

**Unique keys:** `User(email)`, `Membership(clinicId, userId)`, `Membership(clinicId, id)`, `CareAssignment(clinicId, doctorId, patientId)`, `Entry(clinicId, patientId, id)`, `EntrySymptom(entryId, symptomId)`, `Medication(clinicId, patientId, id)`, `Medication(clinicId, patientId, replacesId)`, `Dose(medicationId, localDate, scheduledTime)`, `MagicLink(tokenHash)`, `Invitation(clinicId, email)`, `Invitation(tokenHash)`.

**On delete:** `Session` and `MagicLink` are deleted with their user, and `EntrySymptom` with its entry. Every other foreign key is `RESTRICT`.
