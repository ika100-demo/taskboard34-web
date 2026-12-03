---
spec_id: 001-task-board-start-page-listing-tasks-and
spec_hash: b5455f4e651b
---

# UX — 001 Task board start page listing tasks and creating them

The spec has no stories, so the flows below are grouped by visitor goal (see a board, add a task, recover from a
mistake, meet an outage), each traced to the criteria it serves.

One screen: the start page `/`. Its template content (hero, "What's included", "Get started") is replaced by the
board. The root layout stays as it is: skip link, `SiteHeader` (brand + Health/Ready/Metrics nav), `SiteFooter`.

## Flows

### F1 — See the board

1. The visitor opens `/`. The server reads `GET /tasks` (5 s timeout) before sending the page. (AC-001.1, AC-001.2, AC-001.7)
2. With tasks: the visitor sees the heading "Tasks", the create form, then the task list in API order (oldest
   first), each row a title and, when the task has one, its due date as `YYYY-MM-DD`. (AC-001.1)
3. With no tasks: in place of the list the visitor reads "No tasks yet"; the create form with the Title and Due date
   fields is shown above it. (AC-001.2)

### F2 — Add a task

1. On `/`, the visitor types a title into "Title" and optionally picks a date in "Due date". (AC-001.3, AC-001.4)
2. The visitor presses "Add task" (button or Enter in either field). (AC-001.3)
3. The board checks the title in the browser (trimmed length 1 to 200); it passes. (AC-001.5)
4. The button shows "Adding…" and is disabled while the request runs; the fields stay editable-looking but the form
   cannot be submitted twice. The server sends `POST /tasks` with `{"title": <as typed>, "due_date": "YYYY-MM-DD"}`,
   or `"due_date": null` when the date field is empty. (AC-001.3, AC-001.4)
5. On `201`, without a page reload: the new task is appended as the last row of the list (with its date, or no date),
   both fields are emptied, the button returns to "Add task", and a polite announcement "Task added: <title>" is
   made. If the list was showing "No tasks yet", that text is replaced by the list with the one new row. (AC-001.3, AC-001.4)

### F3 — Fix an invalid title

1. The visitor submits with Title empty, only spaces, or over 200 characters after trimming. (AC-001.5)
2. No request is sent. "Title must be 1 to 200 characters" appears directly under the Title field; the Title field
   is marked invalid and receives focus; both fields keep exactly what the visitor typed. (AC-001.5)
3. The visitor corrects the title and submits again (continues at F2 step 3). The field message disappears on the
   next successful check. (AC-001.5)

### F4 — Server rejects the input

1. The visitor submits a title that passes the browser check; `POST /tasks` answers `422`. (AC-001.6)
2. For each `errors` entry whose `field` is `title` or `due_date`, its `message` appears under that field (e.g. "Due
   date must be a date in the form YYYY-MM-DD" under Due date); focus moves to the first field with a message (Title
   before Due date); both fields keep their values. (AC-001.6)
3. A `422` with no such entry is handled as F6. (AC-001.8)

### F5 — The list cannot be loaded

1. The visitor opens `/` while `GET /tasks` is unreachable, slower than 5 s, or not `200` with an array. (AC-001.7)
2. The page loads normally (HTTP 200) with heading and create form; in place of the list the visitor reads "Tasks
   could not be loaded. Please try again later." (AC-001.7)
3. The visitor may reload the page later to retry; there is no retry button (the spec says the visitor reloads). (AC-001.7)

### F6 — The task cannot be saved

1. The visitor submits a valid form; `POST /tasks` is unreachable, slower than 5 s, or answers anything other than
   `201` or a `422` with a `title`/`due_date` entry. (AC-001.8)
2. Above the form the visitor reads "The task could not be saved. Please try again."; both fields keep their values;
   the button returns to "Add task"; focus moves to the message. (AC-001.8)
3. The visitor presses "Add task" again to retry; on the next submit the message is cleared first. (AC-001.8)

## Screens

### S1 — Start page (`/`)

Purpose: see all tasks and add a new one. Criteria: AC-001.1, AC-001.2, AC-001.3, AC-001.4, AC-001.5, AC-001.6,
AC-001.7, AC-001.8.

Elements in order, inside `<main id="main-content">`:

1. **Page heading** `h1` "Tasks", with a short muted lead line "Add a task and see everything on the board." (class
   `lead`).
2. **Create section** (`section`, labelled by an `h2` "Add a task", class `section-title`), containing the form,
   styled as one `card` without the hover lift:
   1. Form-level message slot (only when F6 applies): "The task could not be saved. Please try again."
   2. **Title** — label "Title", text input, `name="title"`, no `maxlength` attribute (it would cut input at 200 and
      hide the over-length case) and no native `required` (the form uses `noValidate` so the board's own message is
      shown, not the browser's). Field message slot under it.
   3. **Due date** — label "Due date", hint "Optional", `type="date"` input, `name="due_date"`. Field message slot
      under it.
   4. **Add task** — submit button, `btn btn-primary`; label "Adding…" and disabled while pending.
3. **List section** (`section`, labelled by an `h2` "All tasks", class `section-title`), containing exactly one of:
   - the **task list**: an ordered list `<ol>` in API order; each item shows the title (wraps, `overflow-wrap:
     anywhere`) and, only when `due_date` is not null, the date right-aligned on wide screens and on its own line on
     narrow ones, as `<time dateTime="YYYY-MM-DD">YYYY-MM-DD</time>`, with a visually hidden "Due " before it. A task
     without a date shows nothing in that place (no dash, no placeholder);
   - the **empty text** "No tasks yet";
   - the **load error** "Tasks could not be loaded. Please try again later."

Sketch (wide screen):

```
+---------------------------------------------------------------+
| [T] taskboard34-web                     Health  Ready  Metrics |
+---------------------------------------------------------------+
  Tasks                                                    (h1)
  Add a task and see everything on the board.

  Add a task                                               (h2)
  +-----------------------------------------------------------+
  | [ form-level message, only on save failure ]              |
  | Title                                                     |
  | [________________________________________]                |
  |   field message                                           |
  | Due date  Optional                                        |
  | [ yyyy-mm-dd ]                                            |
  |   field message                                           |
  | [ Add task ]                                              |
  +-----------------------------------------------------------+

  All tasks                                                (h2)
  +-----------------------------------------------------------+
  | A                                             2027-01-15  |
  |-----------------------------------------------------------|
  | B                                                         |
  |-----------------------------------------------------------|
  | C                                                         |
  +-----------------------------------------------------------+
+---------------------------------------------------------------+
| footer                                                        |
```

Below 40rem the form fields go full width and the due date of a row moves under its title.

Reuses: root layout with `SiteHeader`, `SiteFooter` and skip link; CSS tokens and classes from `app/globals.css`
(`section`, `section-head`, `section-title`, `lead`, `card`, `btn`, `btn-primary`, `state` spacing for the empty and
error texts, `:focus-visible` ring). New pieces: a create-form client component and a task-list component; new CSS
for form fields, field/form messages and list rows, using the existing tokens. The template's `FeatureCard` and the
hero are no longer used on this page.

Why the form is above the list: it stays in the same place however long the list grows; the new row's arrival is
announced, so a visitor does not need to see the list end to know it worked.

## States

### S1 — list area

| State | When | What the visitor reads |
|---|---|---|
| Success | `GET /tasks` 200 with a non-empty array | The `h2` "All tasks" and one row per task, titles in API order, `YYYY-MM-DD` next to dated tasks, nothing next to undated ones. (AC-001.1) |
| Empty | `GET /tasks` 200 with `[]` | "No tasks yet" (muted, centred, in the list's place). (AC-001.2) |
| Loading | None visible: the list is read on the server before the page is sent (at most 5 s). No spinner or skeleton is shown. | — |
| Error | unreachable, > 5 s, non-200, or not a JSON array | "Tasks could not be loaded. Please try again later." in the list's place, with a leading warning icon (decorative). The rest of the page, including the form, is shown. (AC-001.7) |

### S1 — create form

| State | When | What the visitor reads |
|---|---|---|
| Empty (initial) | page load | Empty "Title" and "Due date" fields, "Optional" hint, button "Add task". No messages. (AC-001.2) |
| Loading (pending) | after a valid submit, until the answer or the 5 s timeout | Button "Adding…", disabled; values unchanged. |
| Success | `201` | Both fields empty; button "Add task"; new row at the end of the list; screen-reader announcement "Task added: <title>". If the list was in the empty state it now shows that row; if it was in the load-error state the board re-reads the list and shows it, or keeps the load-error text when the re-read fails (the announcement is still made). (AC-001.3, AC-001.4) |
| Error — invalid title (browser) | trimmed title length 0 or > 200 | Under Title: "Title must be 1 to 200 characters". Values kept, no request. (AC-001.5) |
| Error — `422` field entries | `422` with `title`/`due_date` entries | Each entry's `message` under its field, e.g. "Title must be 1 to 200 characters", "Due date must be a date in the form YYYY-MM-DD". Values kept. (AC-001.6) |
| Error — save failed | anything else (unreachable, > 5 s, 503, other status, unparseable body, `422` without a field entry) | Above the fields: "The task could not be saved. Please try again." Values kept. (AC-001.8) |

Messages from a previous attempt are cleared when the visitor submits again.

## Accessibility

- **Headings:** one `h1` "Tasks"; `h2` "Add a task" and `h2` "All tasks"; each section is labelled by its `h2`
  (`aria-labelledby`). The template's existing skip link targets `#main-content`.
- **Keyboard order:** skip link → brand → Health → Ready → Metrics → Title → Due date → Add task → (list has no
  interactive elements) → footer. Enter in Title or Due date submits. Nothing is reachable by mouse only.
- **Labels:** every input has a visible `<label for>` ("Title", "Due date"); the "Optional" hint and any field message
  are linked through `aria-describedby`. The button's accessible name is its text ("Add task" / "Adding…"); while
  pending, the form carries `aria-busy="true"`.
- **Field errors:** the message element has an id referenced by the field's `aria-describedby`, and the field gets
  `aria-invalid="true"`. Each message starts with a decorative icon (`aria-hidden`) and is written in text, so it is
  understood without colour; the invalid field also gets a thicker border, not only a red one.
- **Form-level error:** rendered in a container with `role="alert"` and `tabindex="-1"`; it receives focus when it
  appears.
- **Load error and empty text:** plain text in the list's place (present at page load, so no live region needed);
  the load error has a decorative icon and its meaning is carried by its words.
- **Focus after each action:**
  - valid submit → focus stays on the button while pending;
  - success → focus moves to the Title field (ready for the next task); a visually hidden `role="status"`
    (`aria-live="polite"`) region announces "Task added: <title>";
  - invalid title (browser) → focus to Title;
  - `422` with field entries → focus to the first field with a message (Title, then Due date);
  - save failed → focus to the form-level message.
- **List semantics:** `<ol>` so screen readers announce position and count ("list, 3 items"); due dates use `<time>`
  with a visually hidden "Due " prefix so a row reads "A, Due 2027-01-15". The "Due " prefix is not visible, so the
  visible text next to A stays exactly `2027-01-15`.
- **Contrast and motion:** text uses `--text`/`--muted` tokens in light and dark themes; error text uses a colour with
  at least 4.5:1 contrast in both themes; no animation beyond the existing reduced-motion-aware transitions.
