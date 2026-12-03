---
spec_id: 001-task-board-start-page-listing-tasks-and
shape: web-nextjs
spec_hash: b5455f4e651b
summary: Start page lists tasks from the Task API (server side) and creates them through a server action
tasks:
- id: t1
  title: Task API client (list, create, timeout, outcome mapping)
  files: [lib/tasks/api.ts, docs/env-vars.md]
  covers: [AC-001.1, AC-001.3, AC-001.4, AC-001.6, AC-001.7, AC-001.8]
  parallel_safe: true
  depends_on: []
  done: true
- id: t2
  title: Board-side title validation
  files: [lib/tasks/validation.ts]
  covers: [AC-001.5]
  parallel_safe: true
  depends_on: []
  done: true
- id: t3
  title: Task list component, alert icon and board styles
  files: [app/_components/task-list.tsx, app/_components/icons.tsx, app/globals.css]
  covers: [AC-001.1, AC-001.2, AC-001.7]
  parallel_safe: true
  depends_on: [t1]
  done: true
- id: t4
  title: Server actions for creating and re-reading tasks
  files: [app/_actions/tasks.ts]
  covers: [AC-001.3, AC-001.4, AC-001.6, AC-001.8]
  parallel_safe: true
  depends_on: [t1]
  done: true
- id: t6
  title: Replace the template start page with the task board
  files: [app/page.tsx, app/_components/feature-card.tsx, app/_components/icons.tsx, tests/page.test.tsx, e2e/home.spec.ts,
    e2e/smoke.spec.ts, app/_components/task-board.tsx, tests/contract/adapter.ts]
  covers: [AC-001.1, AC-001.2, AC-001.3, AC-001.7, AC-001.4, AC-001.5, AC-001.6, AC-001.8]
  parallel_safe: true
  depends_on: [t2, t3, t4]
  done: true
---

# Plan — 001 Task board start page listing tasks and creating them

Interfaces, texts, DOM hooks and the outbound Task API contract are fixed in [design.md](design.md); screens, states
and focus behaviour in [ux.md](ux.md). Levels: t1, t2 → t3, t4 → t5 → t6.

## t1 — Task API client (list, create, timeout, outcome mapping)

**Files:** lib/tasks/api.ts, docs/env-vars.md
**Covers:** AC-001.1, AC-001.3, AC-001.4, AC-001.6, AC-001.7, AC-001.8
**Goal:** one server-side module that talks to the Task API and turns every answer, error and timeout into the
`ListResult` / `CreateResult` of design.md, so nothing else touches `fetch`.

**Implementation notes:**
- Export exactly the types, constants and functions of design.md "Internal interfaces" for `lib/tasks/api.ts`.
- Read `process.env.API_URL` on every call; unset or empty → `unavailable` / `{ ok: false }` without a request. Strip a
  trailing `/` before appending `/tasks`.
- `fetch` with `signal: AbortSignal.timeout(TASK_API_TIMEOUT_MS)`, `cache: "no-store"`; no retry.
- Parse defensively (`unknown` → type guard `isTask`); drop extra fields; any item that is not a task fails the whole
  list (`{ ok: false }`).
- `createTask` sends `JSON.stringify({ title, due_date })` with `content-type: application/json`; title as given,
  `due_date` passed through (`null` stays `null`).
- `422` mapping per design.md: first `message` per `title` / `due_date`; none → `unavailable`.
- Never throw; log per design.md "Logging" through `@/lib/logger`, never the title.
- `docs/env-vars.md`: add `API_URL` (no default; base URL of the Task API, server-only, set in the gitops entry).

**Done when:** the acceptance tests of the API client for AC-001.3/.4 (request body), AC-001.6 (422 mapping),
AC-001.7 (list failures incl. timeout, non-200, non-array) and AC-001.8 (create failures) pass; `devbox run quality`
is clean.

## t2 — Board-side title validation

**Files:** lib/tasks/validation.ts
**Covers:** AC-001.5
**Goal:** the board's own check of the contract's title rules, shared by the form and the contract check.

**Implementation notes:**
- Export `TITLE_MESSAGE` and `validateTask(body)` as in design.md.
- Invalid when `title` is missing, not a string, or `title.trim().length` is 0 or greater than 200 (count characters
  with `[...s].length` is not required; `length` on the trimmed string matches the API's rule for the test values).
- Returns `{}` when valid, `{ title: TITLE_MESSAGE }` otherwise; `due_date` is not checked here (the date input
  yields `YYYY-MM-DD` or empty; the API's `422` covers the rest).

**Done when:** the acceptance tests for AC-001.5 that target validation pass; `devbox run quality` is clean.

## t3 — Task list component, alert icon and board styles

**Files:** app/_components/task-list.tsx, app/_components/icons.tsx, app/globals.css
**Covers:** AC-001.1, AC-001.2, AC-001.7
**Goal:** the presentational list area of ux.md S1 and every style the board needs.

**Implementation notes:**
- `TaskList({ result })` (no `"use client"`, usable from server and client): `ok` with tasks → `<ol>` in given order,
  each `<li>` the title and, only when `due_date` is not null,
  `<span class="visually-hidden">Due </span><time dateTime=…>…</time>`; `ok` with `[]` → "No tasks yet";
  `ok: false` → `AlertIcon` + "Tasks could not be loaded. Please try again later.". Texts exactly as design.md.
- `icons.tsx`: add `AlertIcon` (decorative, `aria-hidden`, `focusable="false"`); additive only, keep the template
  icons (t6 removes them with the page that imports them).
- `globals.css`, existing tokens only: `.visually-hidden`; `.card-static` (card without hover lift); form field,
  label, hint and input styles (full width below 40rem, thicker border on `[aria-invalid="true"]`); field message and
  form message styles (error colour with 4.5:1 contrast in light and dark); list rows with `overflow-wrap: anywhere`,
  date right-aligned on wide screens and on its own line below 40rem; muted centred empty / error text.
- Leave the template classes the current page still uses.

**Done when:** the acceptance tests for AC-001.1, AC-001.2 and AC-001.7 that render `TaskList` pass;
`devbox run quality` is clean.

## t4 — Server actions for creating and re-reading tasks

**Files:** app/_actions/tasks.ts
**Covers:** AC-001.3, AC-001.4, AC-001.6, AC-001.8
**Goal:** the only path from the browser to the Task API.

**Implementation notes:**
- File starts with `"use server"`; exports `createTaskAction(input: NewTask)` and `listTasksAction()` returning
  `createTask` / `listTasks` results unchanged.
- Normalise input defensively (server actions take untrusted input): non-string title → `""`, empty or non-string
  `due_date` → `null`; do not trim the title (the API trims).
- No other logic; never throw.

**Done when:** the acceptance tests for the actions (if any) pass and `devbox run quality` is clean.

## t6 — Replace the template start page with the task board

**Files:** app/page.tsx, app/_components/feature-card.tsx, app/_components/icons.tsx, tests/page.test.tsx, e2e/home.spec.ts, e2e/smoke.spec.ts, app/_components/task-board.tsx, tests/contract/adapter.ts
**Covers:** AC-001.1, AC-001.2, AC-001.3, AC-001.7, AC-001.4, AC-001.5, AC-001.6, AC-001.8
**Goal:** `/` becomes the board: heading, server-side list read, `TaskBoard`; the template content and its tests go.

**Implementation notes:**
- `app/page.tsx`: `export const dynamic = "force-dynamic"`; `async` default export; `const initial = await listTasks()`;
  render `<main id="main-content">` with `h1` "Tasks", lead line, `<TaskBoard initial={initial} />`. The page renders
  with `200` whatever the API does (no `throw`, no `notFound`).
- Delete `app/_components/feature-card.tsx`; remove the six template icons from `icons.tsx`, keep `AlertIcon`
  (coverage counts every file under `app/`).
- `tests/page.test.tsx`: replace the template assertions with board ones (main landmark id, single `h1` "Tasks",
  `h2` order "Add a task", "All tasks") using `render(await HomePage())` with `fetch` stubbed.
- `e2e/home.spec.ts`: `h1` is "Tasks"; drop the "Check health" link test (keep the `/api/health` request check);
  keep the 404 and phone-width tests. The local e2e server has no `API_URL`, so the page shows the load error there.
- `e2e/smoke.spec.ts`: keep the root-page check; add a read-only `@smoke` check that the "Add a task" form is shown
  and "Tasks could not be loaded" is absent (proves the API wiring in every environment); add a
  `@smoke @writes` test that creates `smoke-<uuid>` with no date and sees it appended without reload.

**Done when:** the acceptance tests for AC-001.1, AC-001.2, AC-001.3 and AC-001.7 at page level pass,
`devbox run test` meets the coverage thresholds, and `devbox run e2e` passes.

**Merged from t5 — Task board client component (create form + list state) and contract adapter** (t5's validation (typecheck of tests/task-board.test.tsx needs page.dynamic) and TaskBoard acceptance tests render app/page, which only t6 changes; t5 cannot be green alone):

**Files:** app/_components/task-board.tsx, tests/contract/adapter.ts
**Covers:** AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.8
**Goal:** the interactive part of S1: the "Add a task" section with the form and the "All tasks" section with the
list state, behaving as ux.md F2 to F6 and design.md "Board behaviour".

**Implementation notes:**
- `"use client"`; `TaskBoard({ initial })` renders both `section`s (each `aria-labelledby` its `h2`) and holds
  `list: ListResult` state; renders `TaskList` for the list area.
- Controlled inputs, `onSubmit` + `useTransition`, `noValidate`; never `<form action>` (design.md decision).
- Validate with `validateTask` first; invalid → message under Title, focus Title, no action call.
- Call `createTaskAction`; a rejected promise counts as `unavailable`. Handle `created` / `invalid` / `unavailable`
  exactly as design.md, including the re-read via `listTasksAction` when the list is in the error state.
- DOM hooks and texts exactly as design.md (ids `title`, `due_date`, `title-error`, `due_date-error`,
  `due_date-hint`; `role="alert"` form message; `aria-busy`; button "Add task" / "Adding…" disabled while pending).
- Visually hidden `role="status"` `aria-live="polite"` region announcing "Task added: <title>".
- Focus moves per ux.md "Focus after each action" (refs + effect after state commit).
- `tests/contract/adapter.ts`: `base` → `{ title: "Buy milk", due_date: null }`; `validate` → `validateTask(body)`;
  `showResponse` → set `process.env.API_URL`, stub `fetch` to answer `{status, body}`, render
  `<TaskBoard initial={{ ok: true, tasks: [] }} />`, type a valid title, submit, wait until the button reads
  "Add task" again, return `{ fields: { title?, due_date? } from #title-error / #due_date-error, form: role=alert text }`;
  restore `fetch` and clean up.

**Done when:** the acceptance tests for AC-001.3 to AC-001.6 and AC-001.8 that render `TaskBoard` pass, and
`tests/contract.test.ts` passes every case; `devbox run quality` is clean.

