# Verification — 001 Task board start page listing tasks and creating them

**Result:** pass
**Commit:** 9f9f765 · **Base:** 503f831 · **Trace:** 8/8 criteria named by tests (missing: none)

| Criterion | Verdict | Tests | Implementation | Notes |
|---|---|---|---|---|
| AC-001.1 | met | `tests/task-board.test.tsx::AC-001.1 shows A, B, C in order with the date only next to A`, `::AC-001.1 reads the list from the server-side API_URL`; `tests/tasks-api.test.ts::AC-001.1 GETs ${API_URL}/tasks uncached and keeps order` | `app/page.tsx:9`, `lib/tasks/api.ts:71-100`, `app/_components/task-list.tsx:19-30` | Order asserted per row; `2027-01-15` in row A with `<time datetime>`; rows B and C have no `<time>`. |
| AC-001.2 | met | `tests/task-board.test.tsx::AC-001.2 shows 'No tasks yet', no list, and the create form…`; `tests/tasks-api.test.ts::AC-001.2 treats 200 [] as success` | `app/_components/task-list.tsx:15-17`, `app/_components/task-board.tsx:102-149` | Title field (`id/name=title`) and date field (`type=date`) asserted. |
| AC-001.3 | met | `tests/task-board.test.tsx::AC-001.3 POSTs {title, due_date}, appends the task at the end and clears both fields`, `::AC-001.3 replaces 'No tasks yet' with the new task`; `tests/tasks-api.test.ts::AC-001.3 POSTs title and due_date as JSON…` | `app/_components/task-board.tsx:56,61-75`, `lib/tasks/api.ts:109-125`, `app/_actions/tasks.ts:6-16` | Exact POST body `{"title":"Buy milk","due_date":"2027-01-15"}`, new row last, both fields `""`, no reload (client state). |
| AC-001.4 | met | `tests/task-board.test.tsx::AC-001.4 sends due_date null and lists the task with no date`; `tests/tasks-api.test.ts::AC-001.4 passes due_date null through…` | `app/_components/task-board.tsx:56`, `app/_actions/tasks.ts:11-14`, `app/_components/task-list.tsx:23` | |
| AC-001.5 | met | `tests/task-board.test.tsx::AC-001.5 a title that is %s shows the message at the title field, sends no POST, keeps values` (empty, whitespace, 201 chars); `tests/tasks-validation.test.ts::AC-001.5 rejects…/accepts…` (incl. 200/201 after trimming) | `lib/tasks/validation.ts:4-9`, `app/_components/task-board.tsx:46-51,117-122` | Message in `#title-error`, zero POSTs, both values kept. |
| AC-001.6 | met | `tests/task-board.test.tsx::AC-001.6 shows the title and due_date messages at their fields and keeps values`, `::AC-001.6 shows only the due_date message…`; `tests/tasks-api.test.ts::AC-001.6 …` (2 tests) | `lib/tasks/api.ts:126-142`, `app/_components/task-board.tsx:76-78,117-148` | |
| AC-001.7 | met | `tests/task-board.test.tsx::AC-001.7 %s -> page renders with the load error and the form` (503, 500, non-array, unreachable), `::AC-001.7 a timeout (5 s signal)…`, `::AC-001.7 the page is dynamic…`; `tests/tasks-api.test.ts::AC-001.7 …` (non-200, timeout 5000, network, unset `API_URL`) | `lib/tasks/api.ts:49-61,71-90`, `app/page.tsx:6-9`, `app/_components/task-list.tsx:7-13` | "Status 200" is evidenced by `HomePage()` resolving without throwing in every failure mode (no `throw`/`notFound` in `app/page.tsx`); no test reads the HTTP status, which a unit render cannot. Accepted as equivalent. |
| AC-001.8 | met | `tests/task-board.test.tsx::AC-001.8 %s -> form message above the form, values kept` (503, 500, 422 w/o field entry, unparsable, unreachable), `::AC-001.8 a timeout on POST…`, `::…while the list failed to load…`, `::…cleared by the next successful one`; `tests/tasks-api.test.ts::AC-001.8 …` | `lib/tasks/api.ts:114-147`, `app/_components/task-board.tsx:57-59,79-82,95-100` | Exact `role=alert` text, both values kept. |

## Non-goals

The spec lists no non-goals. No authentication, retry, or browser-side call to the Task API was added (`API_URL` is read
only server-side in `lib/tasks/api.ts:42`). The root layout, `SiteHeader`, `SiteFooter` and navigation are untouched
(`app/layout.tsx` not in the diff); `app/globals.css` only appends board classes. ✔

## Deviations from the plan

- Files outside every task's `files`: `tests/task-board.test.tsx`, `tests/tasks-api.test.ts`,
  `tests/tasks-validation.test.ts` (acceptance tests from the red-tests phase), `contract/001-…json`, `docs/backlog.md`,
  `docs/specs/001-*/…` (spec tooling output). Acceptable.
- t5 merged into t6 (documented in plan.md with reason). All tasks `done: true`. Acceptable.
- `app/globals.css` uses literal error colours `#b42318` / `#ff8a80` where t3 said "existing tokens only". Acceptable
  (contrast noted in comments; cosmetic).
- `tests/page.test.tsx` stubs `GET` with `{ value: [] }` (not an array), so those page tests render the load-error
  state; they assert only headings/landmarks, so harmless. Acceptable.
- Every screen and state of `ux.md` S1 (success, empty, error list; initial, pending, success, invalid, 422, save-failed
  form; status live region; focus targets) is present in `app/_components/task-board.tsx` / `task-list.tsx`.

## Contract

Matches `design.md` "Outbound: Task API": `GET`/`POST ${API_URL}/tasks`, `no-store`, 5 s `AbortSignal.timeout`, no retry,
`422` first message per `title`/`due_date`, everything else `unavailable` (`lib/tasks/api.ts`). Contract adapter wired
in `tests/contract/adapter.ts` to `validateTask` and `TaskBoard`. ✔

## Mutation check (report only)

Skipped: no mutation check for shape web-nextjs yet.
