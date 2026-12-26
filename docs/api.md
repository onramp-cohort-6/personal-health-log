# API reference

Every route of the API (`apps/api`, <http://localhost:3001> in development). Update this file in the same pull request as any route.

## Overview

| Method and path | Who may call it |
| --- | --- |
| [`GET /health`](#get-health) | Anyone |
| [`POST /auth/magic-link`](#post-authmagic-link) | Anyone |
| [`POST /auth/magic-link/verify`](#post-authmagic-linkverify) | Anyone with a link |
| [`GET /auth/me`](#get-authme) | Signed in |
| [`POST /auth/logout`](#post-authlogout) | Signed in |
| [`GET /clinics`](#get-clinics) | Signed in |
| [`GET /members`](#get-members) | `ADMIN` |
| [`GET /patients`](#get-patients) | `DOCTOR` |
| [`GET /entries`](#get-entries) | `PATIENT` |

## Rules for every route

**Shapes.** Requests and responses are Zod schemas in [`packages/contracts`](../packages/contracts/src), shared by the API and the web app. This page explains them; the schemas decide.

**Signing in.** Routes need the `phl_session` cookie unless marked public. It is `HttpOnly` and lasts 7 days. There are no passwords and no tokens for JavaScript to handle.

**Choosing a clinic.** Routes marked *clinic* also need the clinic to act in:

```http
X-Clinic-Id: 7d0c8a5e-2f43-4b8e-9c1a-3f5d6e7a8b9c
```

The API checks the caller's membership at that clinic on every request. The header only chooses among clinics the caller belongs to; it never grants access.

**Origin.** Routes that set or clear the session cookie accept only requests whose `Origin` is the web app (`APP_URL`), and answer 403 otherwise.

**Dates** are ISO 8601 in UTC, such as `2026-12-22T09:30:00.000Z`. **IDs** are UUIDs.

### Errors

Errors use the HTTP status, with a JSON body:

```json
{ "statusCode": 403, "message": "You are not a member of this clinic", "error": "Forbidden" }
```

| Status | When |
| --- | --- |
| 400 | The body or query is invalid (`errors` lists each problem), or `X-Clinic-Id` is missing or not a UUID |
| 401 | No session, or an expired one. A stale cookie is cleared |
| 403 | Not an active member of the clinic, lacking the role, or wrong `Origin` |
| 404 | Not found. A row in another clinic gives the same answer as a missing one, so the API never confirms it exists |
| 409 | The request conflicts with current data |
| 429 | Too many requests. The `Retry-After` header or `retryAfter` in the body gives the seconds to wait |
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
      "joinedAt": "2026-12-20T08:00:00.000Z"
    }
  ],
  "total": 1,
  "nextCursor": null
}
```

`id` is the membership. `total` counts every active member, not only this page. `nextCursor` is `null` on the last page.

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

### `GET /entries`

*Clinic, `PATIENT`.* The caller's own entries. Doctors and admins get a 403: nobody but the patient reads the diary.

```json
{
  "entries": [
    {
      "id": "e07b…",
      "patientId": "c93e…",
      "occurredAt": "2026-12-21T19:10:00.000Z",
      "note": "Headache after lunch",
      "createdAt": "2026-12-21T19:12:00.000Z",
      "updatedAt": "2026-12-21T19:12:00.000Z"
    }
  ]
}
```

`note` is `null` when the patient logged only a mood or symptoms.

Newest first, without pages. Add pages before patients can create entries in the app.

## Adding a route

1. Add the request and response schemas in `packages/contracts`.
2. Use `@ClinicScoped(...roles)` for clinic data, and read it through `SCOPED_DB`.
3. Add an integration test in `apps/api/test/`: the success, each refusal, and another clinic's data.
4. Describe the route here.