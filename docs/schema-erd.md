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
    Membership ||--o{ CareAssignment : "doctorId"
    Membership ||--o{ CareAssignment : "patientId"
    Membership ||--o{ Entry : "patientId (owner)"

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
    CareAssignment {
        uuid id PK
        uuid clinicId FK
        uuid doctorId FK "Membership.id"
        uuid patientId FK "Membership.id"
        boolean sharesEntries "default false"
        timestamptz createdAt
    }
    Entry {
        uuid id PK
        uuid clinicId FK
        uuid patientId FK "Membership.id"
        timestamptz occurredAt
        text note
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

Mermaid cannot draw composite foreign keys, so they are listed here. They keep both ends of a link in the same clinic:

- `CareAssignment(clinicId, doctorId)` → `Membership(clinicId, id)`
- `CareAssignment(clinicId, patientId)` → `Membership(clinicId, id)`
- `Entry(clinicId, patientId)` → `Membership(clinicId, id)`

**Unique keys:** `User(email)`, `Membership(clinicId, userId)`, `Membership(clinicId, id)`, `CareAssignment(clinicId, doctorId, patientId)`, `MagicLink(tokenHash)`.

**On delete:** `Session` and `MagicLink` are deleted with their user. Every other foreign key is `RESTRICT`.
