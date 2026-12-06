# Personal Health Log: Core Schema ERD

* **Version:** 2 (matches `packages/shared/prisma/schema.prisma`)
* **Date:** 2026-12-01

The diagram uses the Prisma model and field names. In the database, tables and columns are snake_case (`memberships.clinic_id`).

GitHub renders this diagram directly in a README or any `.md` file. Mermaid cannot draw composite foreign keys, so the notes below the diagram state them.

```mermaid
erDiagram
    User ||--o{ Membership : "belongs via"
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
        boolean isConfirmed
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
        Role roles "array: PATIENT, or DOCTOR and/or ADMIN"
        timestamptz createdAt
        timestamptz removedAt "null = active"
    }
    CareAssignment {
        uuid id PK
        uuid clinicId FK
        uuid doctorId FK "Membership.id"
        uuid patientId FK "Membership.id"
        bool sharesEntries "default false"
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
```

**Composite foreign keys** (both ends in the same clinic):

* `CareAssignment(clinicId, doctorId)` → `Membership(clinicId, id)`
* `CareAssignment(clinicId, patientId)` → `Membership(clinicId, id)`
* `Entry(clinicId, patientId)` → `Membership(clinicId, id)`

**Unique keys:** `Membership(clinicId, userId)`, `Membership(clinicId, id)`, `CareAssignment(clinicId, doctorId, patientId)`, `User(email)`.
