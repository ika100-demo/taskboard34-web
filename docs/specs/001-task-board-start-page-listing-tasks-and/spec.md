---
spec_id: 001-task-board-start-page-listing-tasks-and
title: Task board start page listing tasks and creating them
status: done
priority: P1
shape: web-nextjs
parent: ika100-demo/taskboard34-gitops:001-persistent-tasks-with-web-task-board
---

# 001 — Task board start page listing tasks and creating them

## Problem

The Task API keeps tasks in memory, so every restart or redeploy loses them and two running instances each show a different list. The only way to create or see tasks is to call the API directly; the freshly created website shows nothing about tasks. People who want to use taskboard34 as a task board need tasks that stay put and a page where they can see and add them.

## System context

Slice of the system plan `001-persistent-tasks-with-web-task-board` in `ika100-demo/taskboard34-gitops` for `taskboard34-web` (web-nextjs). The system criteria and the contract below are binding: every criterion of this spec implements one of them and names it: `(system AC-<NNN>.<n>)`.

### System criteria

- **AC-001.4** Given tasks A (due `2027-01-15`), B (no due date) and C created in that order, when a visitor opens the website's start page, then the page lists the titles A, B, C in that order, shows `2027-01-15` next to A and no date next to B.
- **AC-001.5** Given no tasks exist in the environment, when a visitor opens the website's start page, then the page shows the text "No tasks yet" and the create form.
- **AC-001.6** Given the start page, when a visitor enters the title "Buy milk" and the due date 2027-01-15 in the create form and submits it, then the task appears in the page's list without a manual reload, the form is cleared, and `GET /tasks` on the Task API returns a task with `title` `"Buy milk"` and `due_date` `"2027-01-15"`; submitting with an empty due date creates a task with `due_date` `null`.
- **AC-001.7** Given the create form, when a visitor submits a title that is empty, only whitespace or longer than 200 characters, then the page shows the message "Title must be 1 to 200 characters" at the title field, no task is created, and the entered values stay in the form.
- **AC-001.8** Given the website cannot reach the Task API or the API answers with an error, when a visitor opens the start page, then the page still loads and shows "Tasks could not be loaded. Please try again later." instead of the list; when a visitor submits the create form in that state, then the page shows "The task could not be saved. Please try again." and the entered values stay in the form.

### Contract

Provider: `taskboard34-api`. Consumer: `taskboard34-web` (server side, base URL from `API_URL`). JSON over HTTP, UTF-8,
no authentication (spec non-goal).

**Task object**

| Field | Type | Notes |
|---|---|---|
| `id` | string | opaque, server-assigned, non-empty, unique within the environment |
| `title` | string | 1 to 200 characters, stored and returned trimmed |
| `due_date` | string or null | calendar date `YYYY-MM-DD`, or `null` |

**`GET /tasks`**

- `200`: JSON array of task objects, every task ever created in the environment, creation order, oldest first,
  unpaginated. `[]` when none exist.
- `503`: the database is unreachable; error body below.

**`POST /tasks`**

- Request: `{"title": string, "due_date": string | null}`; `due_date` may be omitted (same as `null`); unknown fields
  are ignored.
- `201`: the created task object.
- `422`: invalid input; error body below; no task stored.
- `503`: the database is unreachable; error body below; no task stored.

**Probes:** `GET /health` answers `200` while the process runs. `GET /ready` answers `200` when the database answers a
trivial query, otherwise `503`.

### Rules

```yaml
rules:
  - id: title-required
    endpoint: POST /tasks
    field: title
    kind: required
    value: true
    provider: taskboard34-api
    consumers: [taskboard34-web]
  - id: title-min-length
    endpoint: POST /tasks
    field: title
    kind: min_length
    value: 1
    provider: taskboard34-api
    consumers: [taskboard34-web]
  - id: title-max-length
    endpoint: POST /tasks
    field: title
    kind: max_length
    value: 200
    provider: taskboard34-api
    consumers: [taskboard34-web]
```

- Title lengths count characters after trimming surrounding whitespace; a title of only whitespace violates
  `title-min-length`. The board applies the same check before sending (A7) and shows "Title must be 1 to 200
  characters" at the title field; the API sends that same text as `message` for all three title rules.
- `due_date`, when present and not null, is a calendar date `YYYY-MM-DD` (rule id `due-date-format`; `2027-02-30` is
  invalid). The board's date input produces this form or an empty value, which it sends as `null`.

### Errors

```yaml
errors:
  status: 422
  body:
    list: errors
    field: field
    rule: rule
    message: message
  unlisted:
    message: "The task could not be saved. Please try again."
```

Every error response of the API (`422` and `503`) has the body `{"errors": [{"field": ..., "rule": ..., "message": ...}]}`.

| Status | `field` | `rule` | `message` |
|---|---|---|---|
| 422 | `title` | `title-required`, `title-min-length`, `title-max-length` | `Title must be 1 to 200 characters` |
| 422 | `due_date` | `due-date-format` | `Due date must be a date in the form YYYY-MM-DD` |
| 422 | `body` | `body-json` | `Request body must be a JSON object` |
| 503 | `null` | `database-unavailable` | `Tasks are unavailable. Please try again later.` |

The board shows the `message` of each `422` entry whose `field` is `title` or `due_date` at that form field. Anything
else on `POST /tasks` (a `422` without such an entry, `503`, any other status, a body that does not parse, no answer, a
timeout) is unlisted: the board shows "The task could not be saved. Please try again." above the form and keeps the
entered values. On `GET /tasks`, anything but `200` with a JSON array, including no answer and a timeout, shows "Tasks
could not be loaded. Please try again later." where the list would be; the page itself still renders with `200`.

### Timeouts

- Board to API, `GET /tasks`: 5 seconds, no retry (the visitor reloads). Down or slow: the load-failure message above.
- Board to API, `POST /tasks`: 5 seconds, no retry (a retry could create a duplicate). Down or slow: the save-failure
  message, values kept.
- API to database: connect timeout 3 seconds, statement timeout 3 seconds, so a task endpoint answers `503` within 6
  seconds when the database is down or hangs. `/ready` checks with a 2 second timeout. The API reconnects by itself once
  the database is back; no restart is needed.
- While every API pod is unready, the Kubernetes Service has no endpoint and the board gets a connection error, which it
  treats as "down" above.

### Contract rules

Copy: `contract/001-persistent-tasks-with-web-task-board.json`, from plan `001-persistent-tasks-with-web-task-board` at `ika100-demo/taskboard34-gitops@e9837d5`. The repo's contract check reads it.

| Rule | Endpoint | Field | Kind | Value | Status | Role |
|---|---|---|---|---|---|---|
| title-max-length | POST /tasks | title | max_length | 200 | 422 | consumer |
| title-min-length | POST /tasks | title | min_length | 1 | 422 | consumer |
| title-required | POST /tasks | title | required | True | 422 | consumer |

Errors: status 422; body `errors[]` of objects with `field`, `rule`, `message`; responses the contract does not list: show "The task could not be saved. Please try again.".

### Notes for this repo

`API_URL` (already wired, http://taskboard34-api) is cluster-internal: the page reads the list on the server, and
the form submits through a Next.js server action or route handler that calls the Task API; the browser never
calls the API directly. Due dates are shown exactly as the API returns them (`YYYY-MM-DD`).

## Stories

<!-- As a <persona>, I want <goal>, so that <benefit>. -->

## Acceptance criteria

- **AC-001.1** Given `GET /tasks` on the Task API returns A (`due_date` `2027-01-15`), B (`due_date` null) and C in that order, when a visitor opens `/`, then the page lists the titles A, B, C in that order, shows `2027-01-15` next to A and no date next to B or C (system AC-001.4)
- **AC-001.2** Given `GET /tasks` returns `[]`, when a visitor opens `/`, then the page shows the text "No tasks yet" and the create form with a title field and a due date field (system AC-001.5)
- **AC-001.3** Given the start page, when a visitor enters the title "Buy milk" and the due date 2027-01-15 and submits, then `POST /tasks` is sent with `{"title": "Buy milk", "due_date": "2027-01-15"}`, and after the `201` the new task appears at the end of the list without a page reload and both fields are empty (system AC-001.6)
- **AC-001.4** Given the start page, when a visitor submits a title with the due date field left empty, then `POST /tasks` is sent with `due_date` `null` and the returned task is listed with no date (system AC-001.6)
- **AC-001.5** Given the create form, when a visitor submits a title that is empty, only whitespace or longer than 200 characters after trimming, then the page shows "Title must be 1 to 200 characters" at the title field, sends no `POST /tasks`, and both fields keep their values (system AC-001.7)
- **AC-001.6** Given `POST /tasks` answers `422` with an `errors` entry whose `field` is `title` or `due_date`, when the visitor submitted the form, then the page shows that entry's `message` at that field and both fields keep their values (system AC-001.7)
- **AC-001.7** Given `GET /tasks` is unreachable, takes longer than 5 seconds, or answers any status other than `200`, when a visitor opens `/`, then the page loads with status `200` and shows "Tasks could not be loaded. Please try again later." in place of the list, and the create form (system AC-001.8)
- **AC-001.8** Given `POST /tasks` is unreachable, takes longer than 5 seconds, or answers a status other than `201` that is not a `422` with a `title` or `due_date` entry, when the visitor submits the form, then the page shows "The task could not be saved. Please try again." and both fields keep their values (system AC-001.8)

## Non-goals

## Assumptions

<!-- Spec 149: decisions taken by default, approved with the spec. One bullet each: - **A1** <the decision> (other option: <…>; affects AC-…). A revised one is struck through (~~…~~), never deleted. -->

## Open questions

<!-- Only what may not be decided by default (spec 149): security or access, money, destroying or migrating data, or a request too ambiguous to build. Approval is refused while any is open. Strike answered ones (~~…~~) and fold the answer into the criteria. -->

<!-- Priority levels (spec 196) for the product-manager's PRIORITY line: P0 an outage, data loss, a security problem, or something that blocks all other work; P1 a normal bug or feature; the fallback when nothing signals urgency; P2 cosmetic, a convenience, or something with an easy workaround. A reason is "P<n>: <phrase>", one of: P0: outage, data loss, security problem, blocks all other work; P1: normal bug or feature; P2: cosmetic, convenience, easy workaround. -->

## Changelog

- 2026-12-03 created from the system plan, with its criteria (spec 147)
- 2026-12-03 approved
- 2026-12-03 building
- 2026-12-03 done
