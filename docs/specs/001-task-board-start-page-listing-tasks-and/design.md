# Design — 001 Task board start page listing tasks and creating them

The UX (screens, states, focus, texts) is binding as written in [ux.md](ux.md); this file fixes the modules, the
internal interfaces the acceptance tests drive, and the outbound contract to the Task API.

## Decisions

- **The browser never calls the Task API.** The start page is an async Server Component that reads `GET /tasks` per
  request; the form calls a Next.js **Server Action** that calls `POST /tasks` (the spec's note allowed a server action
  or a route handler; a server action needs no second public endpoint and no extra error format). `API_URL` stays
  server-only (never `NEXT_PUBLIC_*`).
- **The page is dynamic** (`export const dynamic = "force-dynamic"`, fetch with `cache: "no-store"`): otherwise
  `next build` prerenders `/` with whatever the build machine's API answered (AC-001.1, AC-001.7).
- **The form is controlled and submits through `onSubmit` + `useTransition`, not `<form action={…}>`.** React 19
  resets uncontrolled forms after a form action, which would break "both fields keep their values" (AC-001.5,
  AC-001.6, AC-001.8). The form sets `noValidate`.
- **One API client module** (`lib/tasks/api.ts`) maps every outcome to a discriminated result; the page, the actions
  and the tests depend only on that result type, never on `fetch` details. Timeout 5 s via
  `AbortSignal.timeout(TASK_API_TIMEOUT_MS)`, no retry (spec Timeouts).
- **`/api/ready` does not check the Task API.** AC-001.7 requires the page to load while the API is down; marking the
  web unready would remove it from the Service instead.
- **After a create while the list shows the load error,** the board re-reads the list through a second server action
  (`listTasksAction`) as ux.md S1 "Success" requires; otherwise the returned task is appended locally (no reload).
- **Template leftovers are removed** with the page change (`feature-card.tsx`, the six template icons), because
  coverage counts every file under `app/` and unused components would pull function coverage below 80%.
- No ADR: the server-side access pattern is dictated by the system plan and is local to this page; nothing here is a
  new technology or a cross-cutting rule beyond it.

## Modules

| Module | Responsibility | New / changed |
|---|---|---|
| `lib/tasks/api.ts` | `Task` type, `listTasks()`, `createTask()`: Task API calls, 5 s timeout, response parsing, outcome mapping, logging | new |
| `lib/tasks/validation.ts` | `validateTask()` and `TITLE_MESSAGE`: the board's own title check (contract rules) | new |
| `app/_actions/tasks.ts` | `"use server"`: `createTaskAction()`, `listTasksAction()` wrapping the client | new |
| `app/_components/task-list.tsx` | renders the list area: rows, "No tasks yet" or the load error | new |
| `app/_components/task-board.tsx` | `"use client"`: create form + list state, validation, pending, messages, focus, live region | new |
| `app/_components/icons.tsx` | add `AlertIcon` (decorative); later drop the template icons | changed |
| `app/globals.css` | form fields, field/form messages, list rows, `.visually-hidden`, `.card-static` | changed |
| `app/page.tsx` | async Server Component: heading, reads the list, renders `TaskBoard` | changed |
| `tests/contract/adapter.ts` | wires the contract check to `validateTask` and `TaskBoard` | changed |

## Contract

### Outbound: Task API (binding, from the system plan)

Base URL `process.env.API_URL` (read on every call, not at module load, so tests can set it). JSON, UTF-8.

- `GET ${API_URL}/tasks`, `cache: "no-store"`, signal `AbortSignal.timeout(5000)`.
  `200` with a JSON array whose every item is a task object → success. Anything else (no `API_URL`, network error,
  timeout, non-200, body not JSON, not an array, an item that is not a task object) → `unavailable`.
- `POST ${API_URL}/tasks`, header `content-type: application/json`, body exactly
  `{"title": <title as typed>, "due_date": <"YYYY-MM-DD" | null>}` (empty date input → `null`), same timeout.
  - `201` with a task object → `created`.
  - `422` whose body is `{"errors": [...]}` with at least one entry whose `field` is `"title"` or `"due_date"` and
    whose `message` is a string → `invalid` with the first message per field. Other entries are ignored.
  - Anything else (incl. `422` without such an entry, `503`, `201` with a body that is not a task, a body that does
    not parse, network error, timeout, no `API_URL`) → `unavailable`.

A task object is `{ id: non-empty string, title: string, due_date: string | null }`; extra fields are ignored and
dropped.

### Internal interfaces (the acceptance tests drive these)

```ts
// lib/tasks/api.ts
export const TASK_API_TIMEOUT_MS = 5000;
export interface Task { id: string; title: string; due_date: string | null }
export interface NewTask { title: string; due_date: string | null }
export type ListResult = { ok: true; tasks: Task[] } | { ok: false };
export type TaskFieldErrors = { title?: string; due_date?: string };
export type CreateResult =
  | { status: "created"; task: Task }
  | { status: "invalid"; fields: TaskFieldErrors }
  | { status: "unavailable" };
export function listTasks(): Promise<ListResult>;                  // never throws
export function createTask(input: NewTask): Promise<CreateResult>; // never throws

// lib/tasks/validation.ts
export const TITLE_MESSAGE = "Title must be 1 to 200 characters";
/** title missing, not a string, or trimmed length 0 or > 200 -> { title: TITLE_MESSAGE }; else {} */
export function validateTask(body: Record<string, unknown>): Record<string, string>;

// app/_actions/tasks.ts  ("use server")
export async function createTaskAction(input: NewTask): Promise<CreateResult>;
export async function listTasksAction(): Promise<ListResult>;

// app/_components/task-list.tsx
export function TaskList(props: { result: ListResult }): JSX.Element;

// app/_components/task-board.tsx  ("use client")
export function TaskBoard(props: { initial: ListResult }): JSX.Element;

// app/page.tsx
export const dynamic = "force-dynamic";
export default async function HomePage(): Promise<JSX.Element>; // tests: render(await HomePage())
```

### Fixed texts

| Text | Where |
|---|---|
| `Tasks` | `h1` |
| `Add a task and see everything on the board.` | lead under the `h1` |
| `Add a task` / `All tasks` | the two `h2`, labelling their `section` |
| `Title` / `Due date` / `Optional` | labels, hint |
| `Add task` / `Adding…` | submit button idle / pending |
| `No tasks yet` | list area, `200 []` (AC-001.2) |
| `Tasks could not be loaded. Please try again later.` | list area on load failure (AC-001.7) |
| `Title must be 1 to 200 characters` | under Title (AC-001.5, from the board; AC-001.6, from the API) |
| `The task could not be saved. Please try again.` | form-level message (AC-001.8) |
| `Task added: <title>` | visually hidden `role="status"` region after `201` |

### DOM hooks (stable for tests)

- Inputs: `id="title" name="title"` (type text, no `maxlength`, no `required`), `id="due_date" name="due_date"`
  (type date). Form has `noValidate`, `aria-busy="true"` while pending.
- Field messages: `id="title-error"` and `id="due_date-error"`, rendered only when present; the field then has
  `aria-invalid="true"` and the id in `aria-describedby` (with the hint id `due_date-hint` for Due date). The
  element's `textContent` is exactly the message (the icon is an `aria-hidden` SVG with no text).
- Form message: `role="alert"`, `tabIndex={-1}`, `textContent` exactly the save-failure text.
- List: `<ol>` with one `<li>` per task in API order; a dated row contains
  `<span class="visually-hidden">Due </span><time dateTime="YYYY-MM-DD">YYYY-MM-DD</time>`; an undated row contains
  no `<time>` and no placeholder. The empty and error texts replace the `<ol>` (no empty `<ol>`).

### Board behaviour (pseudocode)

```
onSubmit(e): e.preventDefault(); clear all messages
  errs = validateTask({ title, due_date })
  if errs.title: show at title; focus #title; return            // no request (AC-001.5)
  startTransition(async () => {
    r = await createTaskAction({ title, due_date: due_date || null }) catch -> { status: "unavailable" }
    created:     append r.task (or, if list is in error state, list = await listTasksAction());
                 title = due_date = ""; announce "Task added: " + r.task.title; focus #title
    invalid:     show r.fields; focus first of title, due_date with a message    // values kept (AC-001.6)
    unavailable: show form message; focus it                                     // values kept (AC-001.8)
  })
```

## Data

None in this repo. Configuration: `API_URL` (server-only, no default; already wired in the gitops entry as
`http://taskboard34-api`), documented in `docs/env-vars.md`. Unset `API_URL` behaves as "API unreachable".

## Logging

Through `@/lib/logger`: `warn` `"task api call failed"` with `{ op: "list" | "create", reason: "timeout" |
"network" | "status" | "body" | "config", status?: number }` for every `unavailable` outcome (`config` = `API_URL`
unset); `info` `"task rejected by api"` with `{ fields: [...] }` for `invalid`. Never log titles.
