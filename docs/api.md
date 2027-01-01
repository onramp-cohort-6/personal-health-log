# API reference

Every route of the API (`apps/api`, <http://localhost:3001> in development). Update this file in the same pull request as any route.

## Overview

| Method and path | Who may call it |
| --- | --- |
| [`GET /health`](#get-health) | Anyone |
| [`POST /auth/magic-link`](#post-authmagic-link) | Anyone |
| [`POST /auth/magic-link/verify`](#post-authmagic-linkverify) | Anyone with a link |
| [`POST /auth/register/invitation`](#post-authregisterinvitation) | Anyone with an invitation |
| [`GET /auth/me`](#get-authme) | Signed in |
| [`POST /auth/logout`](#post-authlogout) | Signed in |
| [`GET /clinics`](#get-clinics) | Signed in |
| [`GET /members`](#get-members) | `ADMIN` |
| [`GET /members/:id/assignments`](#get-membersidassignments) | `ADMIN` |
| [`PATCH /members/:id/assignments`](#patch-membersidassignments) | `ADMIN` |
| [`GET /invitations`](#get-invitations) | `ADMIN` |
| [`POST /invitations`](#post-invitations) | `ADMIN` |
| [`POST /invitations/:id/resend`](#post-invitationsidresend) | `ADMIN` |
| [`DELETE /invitations/:id`](#delete-invitationsid) | `ADMIN` |
| [`POST /invitations/preview`](#post-invitationspreview) | Anyone with a link |
| [`POST /invitations/accept`](#post-invitationsaccept) | Signed in |
| [`GET /patients`](#get-patients) | `DOCTOR` |
| [`GET /diary/days/:date`](#get-diarydaysdate) | `PATIENT` |
| [`GET /diary/calendar`](#get-diarycalendar) | `PATIENT` |
| [`POST /diary/search`](#post-diarysearch) | `PATIENT` |
| [`GET /symptoms`](#get-symptoms) | `PATIENT` |
| [`POST /entries`](#post-entries) | `PATIENT` |
| [`PUT /entries/:id`](#put-entriesid) | `PATIENT` |
| [`DELETE /entries/:id`](#delete-entriesid) | `PATIENT` |
| [`POST /sleep`](#post-sleep) | `PATIENT` |
| [`PUT /sleep/:id`](#put-sleepid) | `PATIENT` |
| [`DELETE /sleep/:id`](#delete-sleepid) | `PATIENT` |
| [`GET /medications`](#get-medications) | `PATIENT` |
| [`POST /medications`](#post-medications) | `PATIENT` |
| [`PUT /medications/:id`](#put-medicationsid) | `PATIENT` |
| [`DELETE /medications/:id`](#delete-medicationsid) | `PATIENT` |
| [`POST /medications/:id/stop`](#post-medicationsidstop) | `PATIENT` |
| [`PUT /medications/:id/doses/due`](#put-medicationsiddosesdue) | `PATIENT` |
| [`POST /medications/:id/doses`](#post-medicationsiddoses) | `PATIENT` |
| [`PUT /doses/:id`](#put-dosesid) | `PATIENT` |
| [`DELETE /doses/:id`](#delete-dosesid) | `PATIENT` |

## Rules for every route

**Shapes.** Requests and responses are Zod schemas in [`packages/contracts`](../packages/contracts/src), shared by the API and the web app. This page explains them; the schemas decide.

**Signing in.** Routes need the `phl_session` cookie unless marked public. It is `HttpOnly` and lasts 7 days. There are no passwords and no tokens for JavaScript to handle.

**Choosing a clinic.** Routes marked *clinic* also need the clinic to act in:

```http
X-Clinic-Id: 7d0c8a5e-2f43-4b8e-9c1a-3f5d6e7a8b9c
```

The API checks the caller's membership at that clinic on every request. The header only chooses among clinics the caller belongs to; it never grants access.

**Origin.** Routes that set or clear the session cookie accept only requests whose `Origin` is the web app (`APP_URL`), and answer 403 otherwise.

**Headers.** Every API answer has `Cache-Control: no-store`, so browsers and proxies do not keep a copy of health data. The web app's own files are still cached. The usual security headers are sent too.

**Record.** Sending or cancelling an invitation, joining, and changing assignments are saved in the clinic's record, with who did it. No route reads it yet: see [`ActivityEvent`](schema.md#activityevent-who-did-what).

**Dates** are ISO 8601 in UTC, such as `2026-12-22T09:30:00.000Z`. **IDs** are UUIDs.

### Errors

Errors use the HTTP status, with a JSON body:

```json
{ "statusCode": 403, "message": "You do not have access to this", "error": "Forbidden" }
```

| Status | When |
| --- | --- |
| 400 | The body or query is invalid (`errors` lists each problem), or `X-Clinic-Id` is missing or not a UUID |
| 401 | No session, or an expired one. A stale cookie is cleared |
| 403 | Not an active member of the clinic, lacking the role, or wrong `Origin`. The answer is the same for each, so it never says why. The reason is in the log of the API |
| 404 | Not found. A row in another clinic gives the same answer as a missing one, so the API never confirms it exists |
| 409 | The request conflicts with current data |
| 429 | Too many requests. The `Retry-After` header or `retryAfter` in the body gives the seconds to wait. All API processes count together, in Redis. A patient has 300 calls an hour for each route that writes to the diary |
| 500 | A bug. Details are logged and never returned |

## Health

### `GET /health`

Public. Answers `{ "status": "ok" }` when the API is running. It does not check Postgres or Redis.

## Signing in

### `POST /auth/magic-link`

Public. Emails a sign-in link that works once, within 15 minutes.

```json
{ "email": "rana@example.test" }
```

Someone signing in to accept an invitation also sends `invitationToken`, the 64 hex characters from their invitation. The emailed link then leads back to it.

**200** `{ "success": true }`, whether or not the email has an account, so nobody can find out who is registered.

**429** more than 5 requests in 15 minutes from one IP address, or a second request for the same email within 60 seconds.

### `POST /auth/magic-link/verify`

Public. Exchanges the token from the emailed link for a session.

```json
{ "token": "<64 hex characters>" }
```

**200**, and sets the session cookie. Any session this browser already had is ended.

```json
{
  "user": {
    "id": "0b8c…",
    "email": "rana@example.test",
    "name": "Rana",
    "isConfirmed": true
  }
}
```

**404** the link is unknown, used or expired.

### `POST /auth/register/invitation`

Public. Creates an account for an invited person, joins the clinic and sets the session cookie.

```json
{ "token": "<64 hex characters>", "name": "Lina Haddad" }
```

**201** `{ user, membership }`: the user as in `GET /auth/me`, and the membership as one item of `GET /clinics`. The email comes from the invitation and counts as confirmed, because the link reached it.

**404** the link does not work any more. **409** the email already has an account: sign in and accept instead, because an invitation never opens an existing account. **429** more than 30 in 15 minutes from one address.

### `GET /auth/me`

**200** the signed-in user: `id`, `email`, `name`, `isConfirmed`. Roles are not here, because they belong to a clinic: see `GET /clinics`.

### `POST /auth/logout`

**200** `{ "success": true }`. Ends the session and clears the cookie.

## Clinics

### `GET /clinics`

The clinics the caller can act in, with their roles at each. No clinic header.

```json
{
  "memberships": [
    {
      "id": "a41d…",
      "roles": ["DOCTOR", "ADMIN"],
      "clinic": { "id": "7d0c…", "name": "Cedar Clinic" }
    }
  ]
}
```

`id` is the membership, not the user or the clinic.

There is no route to create a clinic. Our team does it with `npm run clinic:create`, which also makes the first admin.

## Members

### `GET /members`

*Clinic, `ADMIN`.* The clinic's active members: admins, then doctors, then patients.

| Query | Default | Meaning |
| --- | --- | --- |
| `limit` | 50 | 1 to 100 |
| `cursor` | none | `nextCursor` from the previous page |

```json
{
  "members": [
    {
      "id": "a41d…",
      "name": "Dr Haddad",
      "email": "haddad@cedar.test",
      "roles": ["DOCTOR", "ADMIN"],
      "joinedAt": "2026-12-20T08:00:00.000Z",
      "doctors": [],
      "patientCount": 2
    }
  ],
  "total": 1,
  "nextCursor": null
}
```

`id` is the membership. `doctors` holds the names of a patient's doctors, and `patientCount` how many patients a doctor has. `total` counts every active member, not only this page. `nextCursor` is `null` on the last page.

### `GET /members/:id/assignments`

*Clinic, `ADMIN`.* Who this member can be assigned to, by name: the clinic's doctors for a patient, its patients for a doctor.

```json
{ "options": [{ "id": "c07e…", "name": "Dr Saab", "assigned": true }] }
```

**400** the member is neither a doctor nor a patient. **404** unknown, removed, or another clinic's member.

### `PATCH /members/:id/assignments`

*Clinic, `ADMIN`.* Assigns people to this member and ends assignments. Send only the changes. Anyone not named stays as they are.

```json
{ "add": ["c07e…"], "remove": [] }
```

**200** the list after the change, as above. **400** someone in `add` is not a doctor for a patient, or a patient for a doctor, at this clinic. **404** as above.

An assignment alone shows a doctor nothing from the diary.

## Invitations

### `GET /invitations`

*Clinic, `ADMIN`.* The clinic's invitations that nobody has accepted yet, newest first.

```json
{
  "invitations": [
    {
      "id": "5c1f…",
      "email": "lina@olive.test",
      "roles": ["DOCTOR"],
      "invitedBy": "Omar",
      "sentAt": "2026-12-22T09:30:00.000Z",
      "expiresAt": "2026-12-29T09:30:00.000Z",
      "expired": false
    }
  ]
}
```

### `POST /invitations`

*Clinic, `ADMIN`.* Emails an invitation that works for 7 days. Inviting the same email again replaces the first invitation, and its link stops working.

```json
{ "email": "lina@olive.test", "roles": ["DOCTOR"] }
```

`roles` is `PATIENT` alone, `DOCTOR`, `ADMIN`, or `DOCTOR` with `ADMIN`.

**201** the invitation, in the same shape as one item of the list. The link is only in the email.

**409** the person already has that role here, is a patient invited as staff or the reverse (even if they were removed), the clinic has 100 open invitations, or someone else invited the same email at the same moment.

**429** more than 30 in an hour by the same person.

### `POST /invitations/:id/resend`

*Clinic, `ADMIN`.* Sends the email again with a new link and 7 new days. The old link stops working. **200** the invitation. **404** unknown, accepted, or another clinic's. **429** as above, or the last email went out less than a minute ago.

### `DELETE /invitations/:id`

*Clinic, `ADMIN`.* Cancels an invitation. **204**, with no body. **404** as above.

### `POST /invitations/preview`

Public. What the invitation page shows. No clinic header. The emailed link is `/invite#token=...`: browsers do not send the part after the `#`, so no server logs the token.

```json
{ "token": "<64 hex characters>" }
```

**200**

```json
{
  "clinicName": "Harbour Clinic",
  "email": "lina@olive.test",
  "roles": ["DOCTOR"],
  "hasAccount": false
}
```

A `POST` although it only reads, because the token is a secret and URLs end up in logs.

**404** the link is unknown, used, expired, replaced or cancelled. **429** more than 30 in a minute from one address.

### `POST /invitations/accept`

Signed in. Joins the clinic. Takes the same body as the preview. No clinic header.

**200** the membership, in the same shape as one item of `GET /clinics`.

| Membership in this clinic | Result |
| --- | --- |
| None | Created with the invited roles |
| Active staff | The invited role is added |
| Removed | Back, with only the invited roles. A patient finds their diary again. An invitation sent before they were removed gives a 404 |
| Patient invited as staff, or the reverse, even after being removed | 409 |

**403** the invitation was sent to another email. **404** as for the preview.

## Care

### `GET /patients`

*Clinic, `DOCTOR`.* The caller's assigned patients.

```json
{
  "patients": [
    {
      "id": "c93e…",
      "name": "Rana",
      "assignedAt": "2026-12-20T08:00:00.000Z"
    }
  ]
}
```

Nothing here comes from the diary: doctors cannot read it.

### `GET /diary/days/:date`

*Clinic, `PATIENT`.* One diary day. Send the browser's time zone as `timeZone`.

```json
{
  "date": "2026-12-20",
  "entries": [],
  "sleep": [],
  "due": [],
  "whenNeeded": []
}
```

Each entry has `id`, `patientId`, `occurredAt`, `localDate`, `timeZone`, `mood`, `note`, `symptoms`, `createdAt` and `updatedAt`. Newest first.

Each sleep period has `id`, `patientId`, `bedAt`, `wokeAt`, `localDate`, `timeZone`, `createdAt` and `updatedAt`. `localDate` is the day the patient woke up.

Each medication version has `id`, `patientId`, `name`, `dose`, `instructions`, `times`, `reason`, `startedOn`, `endedOn`, `replacesId`, `createdAt` and `updatedAt`. Empty `times` means when needed. No `endedOn` means current.

Each due dose has `medicationId`, `name`, `dose`, `instructions`, `reason`, `scheduledTime`, `record`, `replacedBy`, `current` and `canDelete`. Each when-needed row has `medicationId`, `name`, `dose`, `instructions`, `reason`, `canRecord`, `records`, `replacedBy`, `current` and `canDelete`. `current` has `id`, `name`, `dose`, `instructions`, `times`, `reason`, `startedOn`, `replacesId` and `updatedAt`, or is null once the medication is stopped.

### `GET /diary/calendar`

*Clinic, `PATIENT`.* The number of entries on each day of a month. Send the month as `month=YYYY-MM`. Days with no entries are left out. Sleep and doses are not counted.

```json
{
  "month": "2026-12",
  "days": [{ "date": "2026-12-20", "count": 2 }]
}
```

### `POST /diary/search`

*Clinic, `PATIENT`.* Matching entries, newest first. The words go in the body, not the address. Every word must match a note, a symptom name or a mood name on the same entry. `%` and `_` are plain text. At most 10 words, and 1,000 searches an hour. Send `limit` and, for the next page, `cursor` from `nextCursor`.

```json
{
  "words": "headache low",
  "limit": 20
}
```

```json
{
  "entries": [],
  "nextCursor": null
}
```

**409** the entry that `cursor` names was deleted: search again.

### `GET /symptoms`

*Clinic, `PATIENT`.* The library, then the patient's own names.

```json
{
  "symptoms": [{ "id": "a11e…", "name": "Headache", "library": true }]
}
```

### `POST /entries`

*Clinic, `PATIENT`.* Adds an entry. Send the diary day, the clock time and the time zone. An entry holds at most 20 symptoms.

```json
{
  "localDate": "2026-12-20",
  "time": "13:00",
  "timeZone": "Asia/Beirut",
  "mood": 2,
  "note": "Headache after lunch",
  "symptoms": [{ "symptomId": "a11e…", "severity": 4 }]
}
```

A typed name is `{ "name": "Tingling hands", "severity": 2 }`. **201** the saved entry.

**400** no mood, note or symptom; a future time; the same symptom twice. **404** another patient's symptom.

### `PUT /entries/:id`

*Clinic, `PATIENT`.* Replaces the entry. Send `time`, `mood`, `note` and `symptoms`. The date and zone stay as saved. **200** the saved entry. **404** unknown or another patient's.

### `DELETE /entries/:id`

*Clinic, `PATIENT`.* Deletes the entry and its symptoms. **204**. **404** as above.

### `POST /sleep`

*Clinic, `PATIENT`.* Adds a period. Send the wake date, the two clock times and the time zone.

```json
{
  "localDate": "2026-12-20",
  "timeZone": "Asia/Beirut",
  "bedTime": "23:30",
  "wokeTime": "07:00"
}
```

If falling asleep is later than waking, the patient went to bed the evening before. **201** the saved period.

**400** equal times, a skipped clock time, a future wake time, or more than 24 hours. **409** an overlap.

### `PUT /sleep/:id`

*Clinic, `PATIENT`.* Replaces the two times. The wake date and zone stay as saved. **200** the saved period. **404** unknown or another patient's. **409** an overlap.

### `DELETE /sleep/:id`

*Clinic, `PATIENT`.* Deletes the period. **204**. **404** as above.

### `GET /medications`

*Clinic, `PATIENT`.* Every medication of the patient: the current ones by name, then the stopped ones, last stopped first.

```json
{ "medications": [{ "versions": [{ "id": "c7e1…", "dose": "100 mg", "startedOn": "2026-12-20", "endedOn": null }], "canDelete": false }] }
```

`versions` are newest first, each like the answer of `POST /medications`. `canDelete` is false once any version has a recorded dose.

### `POST /medications`

*Clinic, `PATIENT`.* Adds a medication, starting on the day on screen. Empty `times` means when needed.

```json
{
  "localDate": "2026-12-20",
  "timeZone": "Asia/Beirut",
  "name": "Propranolol",
  "dose": "40 mg",
  "instructions": "after a meal",
  "times": ["08:00", "20:00"],
  "reason": null
}
```

**201** the saved version. **400** a future day, or the same time twice.

### `PUT /medications/:id`

*Clinic, `PATIENT`.* Sends the whole form, plus `timeZone` and the `updatedAt` the page loaded. Correcting the name, the instructions or the reason edits every version. Changing the dose or the times starts a new version today, or on the start date or last recorded dose if that is later. The same times in another order start nothing new.

**200** the current version. **404** unknown or another patient's. **409** a version that is not current, a stopped medication, or an edit from an out-of-date page.

### `DELETE /medications/:id`

*Clinic, `PATIENT`.* Deletes every version. The ID of any version is accepted. **204**. **404** as above. **409** if any version has a recorded dose.

### `POST /medications/:id/stop`

*Clinic, `PATIENT`.* Stops the current version. Send `{ "timeZone": "Asia/Beirut" }`. **204**. A version that started on the effect day and has no recorded dose is deleted instead. **404** as above. **409** a version that is not current, or one already stopped.

### `PUT /medications/:id/doses/due`

*Clinic, `PATIENT`.* Records one due dose as taken or skipped. Repeating the same answer changes nothing.

```json
{
  "localDate": "2026-12-20",
  "timeZone": "Asia/Beirut",
  "scheduledTime": "08:00",
  "status": "TAKEN",
  "time": "08:05",
  "nextMorning": false
}
```

`nextMorning` puts a time from 04:00 on the morning after. **200** the saved dose. **400** a taken dose without a time, or a future time. **409** the other answer for a recorded dose, or a dose that is no longer on the list.

### `POST /medications/:id/doses`

*Clinic, `PATIENT`.* Records a when-needed dose. **201** the saved dose. **409** if that version no longer offers a button.

### `PUT /doses/:id`

*Clinic, `PATIENT`.* Corrects the time, or switches between taken and skipped. Send `status`, and `time` and `nextMorning` for a taken dose. The date and zone stay as saved. A correction keeps the medication version. **200** the saved dose. **400** skipping a when-needed dose. **404** unknown or another patient's.

### `DELETE /doses/:id`

*Clinic, `PATIENT`.* Undoes the dose. **204**. **404** as above.

## Adding a route

1. Add the request and response schemas in `packages/contracts`.
2. Use `@ClinicScoped(...roles)` for clinic data, and read it through `SCOPED_DB`.
3. Add an integration test in `apps/api/test/`: the success, each refusal, and another clinic's data.
4. Describe the route here.