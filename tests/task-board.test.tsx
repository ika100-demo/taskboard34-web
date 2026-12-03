import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const API = "http://task-api.test";
const LOAD_ERROR = "Tasks could not be loaded. Please try again later.";
const SAVE_ERROR = "The task could not be saved. Please try again.";
const TITLE_MESSAGE = "Title must be 1 to 200 characters";

type Handler = (url: string, init: RequestInit | undefined) => Response | Promise<Response>;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** Routes by method: GET and POST on `${API}/tasks`; returns the fetch mock. */
function stubApi(routes: { get?: Handler; post?: Handler }) {
  const fn = vi.fn(async (input: unknown, init?: RequestInit) => {
    const method = (init?.method ?? "GET").toUpperCase();
    const handler = method === "POST" ? routes.post : routes.get;
    if (!handler) throw new TypeError("fetch failed");
    return handler(String(input), init);
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

const posts = (fn: ReturnType<typeof stubApi>) =>
  fn.mock.calls.filter(([, init]) => ((init as RequestInit | undefined)?.method ?? "GET").toUpperCase() === "POST");

async function openStartPage() {
  const { default: HomePage } = await import("@/app/page");
  render(await HomePage());
}

const titleField = () => screen.getByLabelText(/^Title/) as HTMLInputElement;
const dueField = () => screen.getByLabelText(/^Due date/) as HTMLInputElement;

function fillAndSubmit(title: string, due?: string) {
  fireEvent.change(titleField(), { target: { value: title } });
  if (due !== undefined) fireEvent.change(dueField(), { target: { value: due } });
  fireEvent.click(screen.getByRole("button", { name: "Add task" }));
}

const rows = () => within(screen.getByRole("list")).getAllByRole("listitem");

beforeEach(() => {
  vi.stubEnv("API_URL", API);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("AC-001.1 start page lists tasks in order", () => {
  it("AC-001.1 shows A, B, C in order with the date only next to A", async () => {
    stubApi({
      get: () =>
        json(200, [
          { id: "1", title: "A", due_date: "2027-01-15" },
          { id: "2", title: "B", due_date: null },
          { id: "3", title: "C", due_date: null },
        ]),
    });
    await openStartPage();
    const items = rows();
    expect(items.map((li) => li.textContent)).toEqual([
      expect.stringContaining("A"),
      expect.stringContaining("B"),
      expect.stringContaining("C"),
    ]);
    expect(within(items[0]).getByText("2027-01-15")).toBeInTheDocument();
    expect(items[0].querySelector("time")).toHaveAttribute("datetime", "2027-01-15");
    expect(items[1].querySelector("time")).toBeNull();
    expect(items[2].querySelector("time")).toBeNull();
    expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument();
    expect(screen.queryByText(LOAD_ERROR)).not.toBeInTheDocument();
  });

  it("AC-001.1 reads the list from the server-side API_URL", async () => {
    const fetchMock = stubApi({ get: () => json(200, []) });
    await openStartPage();
    expect(String(fetchMock.mock.calls[0][0])).toBe(`${API}/tasks`);
  });
});

describe("AC-001.2 start page without tasks", () => {
  it("AC-001.2 shows 'No tasks yet', no list, and the create form with title and due date fields", async () => {
    stubApi({ get: () => json(200, []) });
    await openStartPage();
    expect(screen.getByText("No tasks yet")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(titleField()).toHaveAttribute("id", "title");
    expect(titleField()).toHaveAttribute("name", "title");
    expect(dueField()).toHaveAttribute("id", "due_date");
    expect(dueField()).toHaveAttribute("type", "date");
    expect(screen.getByRole("button", { name: "Add task" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Tasks" })).toBeInTheDocument();
  });
});

describe("AC-001.3 creating a task with a due date", () => {
  it("AC-001.3 POSTs {title, due_date}, appends the task at the end and clears both fields", async () => {
    const fetchMock = stubApi({
      get: () => json(200, [{ id: "1", title: "Existing", due_date: null }]),
      post: () => json(201, { id: "2", title: "Buy milk", due_date: "2027-01-15" }),
    });
    await openStartPage();
    fillAndSubmit("Buy milk", "2027-01-15");

    await waitFor(() => expect(rows()).toHaveLength(2));
    const sent = posts(fetchMock);
    expect(sent).toHaveLength(1);
    expect(JSON.parse(String((sent[0][1] as RequestInit).body))).toEqual({ title: "Buy milk", due_date: "2027-01-15" });
    const items = rows();
    expect(items[0].textContent).toContain("Existing");
    expect(items[1].textContent).toContain("Buy milk");
    expect(within(items[1]).getByText("2027-01-15")).toBeInTheDocument();
    expect(titleField().value).toBe("");
    expect(dueField().value).toBe("");
    expect(screen.getByRole("status")).toHaveTextContent("Task added: Buy milk");
  });

  it("AC-001.3 replaces 'No tasks yet' with the new task", async () => {
    stubApi({
      get: () => json(200, []),
      post: () => json(201, { id: "2", title: "Buy milk", due_date: "2027-01-15" }),
    });
    await openStartPage();
    fillAndSubmit("Buy milk", "2027-01-15");
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument();
  });
});

describe("AC-001.4 creating a task without a due date", () => {
  it("AC-001.4 sends due_date null and lists the task with no date", async () => {
    const fetchMock = stubApi({
      get: () => json(200, []),
      post: () => json(201, { id: "2", title: "No date", due_date: null }),
    });
    await openStartPage();
    fillAndSubmit("No date");

    await waitFor(() => expect(rows()).toHaveLength(1));
    const sent = posts(fetchMock);
    expect(JSON.parse(String((sent[0][1] as RequestInit).body))).toEqual({ title: "No date", due_date: null });
    expect(rows()[0].querySelector("time")).toBeNull();
  });
});

describe("AC-001.5 board validates the title before sending", () => {
  it.each([
    ["empty", ""],
    ["only whitespace", "    "],
    ["longer than 200 characters", "a".repeat(201)],
  ])("AC-001.5 a title that is %s shows the message at the title field, sends no POST, keeps values", async (_n, title) => {
    const fetchMock = stubApi({
      get: () => json(200, []),
      post: () => json(201, { id: "2", title: "x", due_date: null }),
    });
    await openStartPage();
    fillAndSubmit(title, "2027-01-15");

    const message = await screen.findByText(TITLE_MESSAGE);
    expect(message).toHaveAttribute("id", "title-error");
    expect(message.textContent).toBe(TITLE_MESSAGE);
    expect(titleField()).toHaveAttribute("aria-invalid", "true");
    expect(titleField().getAttribute("aria-describedby")).toContain("title-error");
    expect(posts(fetchMock)).toHaveLength(0);
    expect(titleField().value).toBe(title);
    expect(dueField().value).toBe("2027-01-15");
  });
});

describe("AC-001.6 API 422 messages are shown at the field", () => {
  it("AC-001.6 shows the title and due_date messages at their fields and keeps values", async () => {
    stubApi({
      get: () => json(200, []),
      post: () =>
        json(422, {
          errors: [
            { field: "title", rule: "title-max-length", message: TITLE_MESSAGE },
            { field: "due_date", rule: "due-date-format", message: "Due date must be a date in the form YYYY-MM-DD" },
          ],
        }),
    });
    await openStartPage();
    fillAndSubmit("Buy milk", "2027-01-15");

    const titleMsg = await screen.findByText(TITLE_MESSAGE);
    expect(titleMsg).toHaveAttribute("id", "title-error");
    const dueMsg = screen.getByText("Due date must be a date in the form YYYY-MM-DD");
    expect(dueMsg).toHaveAttribute("id", "due_date-error");
    expect(dueField()).toHaveAttribute("aria-invalid", "true");
    expect(titleField().value).toBe("Buy milk");
    expect(dueField().value).toBe("2027-01-15");
    expect(screen.queryByText(SAVE_ERROR)).not.toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("AC-001.6 shows only the due_date message when only that entry is returned", async () => {
    stubApi({
      get: () => json(200, []),
      post: () => json(422, { errors: [{ field: "due_date", rule: "due-date-format", message: "Bad date" }] }),
    });
    await openStartPage();
    fillAndSubmit("Buy milk", "2027-01-15");

    expect(await screen.findByText("Bad date")).toHaveAttribute("id", "due_date-error");
    expect(document.getElementById("title-error")).toBeNull();
    expect(titleField().value).toBe("Buy milk");
  });
});

describe("AC-001.7 start page when the list cannot be loaded", () => {
  const failures: [string, Handler][] = [
    ["503", () => json(503, { errors: [{ field: null, rule: "database-unavailable", message: "x" }] })],
    ["500", () => json(500, {})],
    ["a body that is not a list", () => json(200, { nope: true })],
    [
      "an unreachable API",
      () => {
        throw new TypeError("fetch failed");
      },
    ],
  ];

  it.each(failures)("AC-001.7 %s -> page renders with the load error and the form", async (_n, get) => {
    stubApi({ get });
    await openStartPage();
    expect(screen.getByText(LOAD_ERROR)).toBeInTheDocument();
    expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(titleField()).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add task" })).toBeInTheDocument();
  });

  it("AC-001.7 a timeout (5 s signal) shows the load error and the form", async () => {
    const timeout = vi
      .spyOn(AbortSignal, "timeout")
      .mockReturnValue(AbortSignal.abort(new DOMException("timed out", "TimeoutError")));
    const fn = vi.fn(async (_input: unknown, init?: RequestInit) => {
      if (init?.signal?.aborted) throw init.signal.reason;
      return json(200, []);
    });
    vi.stubGlobal("fetch", fn);
    await openStartPage();
    expect(timeout).toHaveBeenCalledWith(5000);
    expect(screen.getByText(LOAD_ERROR)).toBeInTheDocument();
    expect(titleField()).toBeInTheDocument();
  });

  it("AC-001.7 the page is dynamic so the list is read per request", async () => {
    const mod = await import("@/app/page");
    expect(mod.dynamic).toBe("force-dynamic");
  });
});

describe("AC-001.8 board when the task cannot be saved", () => {
  const failures: [string, Handler][] = [
    ["503", () => json(503, { errors: [{ field: null, rule: "database-unavailable", message: "x" }] })],
    ["500", () => json(500, {})],
    ["422 without a title or due_date entry", () => json(422, { errors: [{ field: "body", rule: "body-json", message: "m" }] })],
    ["an unparsable body", () => new Response("garbage", { status: 422 })],
    [
      "an unreachable API",
      () => {
        throw new TypeError("fetch failed");
      },
    ],
  ];

  it.each(failures)("AC-001.8 %s -> form message above the form, values kept", async (_n, post) => {
    stubApi({ get: () => json(200, []), post });
    await openStartPage();
    fillAndSubmit("Buy milk", "2027-01-15");

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(SAVE_ERROR);
    expect(titleField().value).toBe("Buy milk");
    expect(dueField().value).toBe("2027-01-15");
    expect(document.getElementById("title-error")).toBeNull();
    expect(screen.getByText("No tasks yet")).toBeInTheDocument();
  });

  it("AC-001.8 a timeout on POST shows the save error and keeps values", async () => {
    stubApi({ get: () => json(200, []), post: () => json(201, { id: "1", title: "Buy milk", due_date: null }) });
    await openStartPage();
    const timeout = vi
      .spyOn(AbortSignal, "timeout")
      .mockReturnValue(AbortSignal.abort(new DOMException("timed out", "TimeoutError")));
    const fn = vi.fn(async (_input: unknown, init?: RequestInit) => {
      if (init?.signal?.aborted) throw init.signal.reason;
      return json(201, { id: "1", title: "Buy milk", due_date: null });
    });
    vi.stubGlobal("fetch", fn);
    fillAndSubmit("Buy milk", "2027-01-15");

    expect((await screen.findByRole("alert")).textContent).toBe(SAVE_ERROR);
    expect(timeout).toHaveBeenCalledWith(5000);
    expect(titleField().value).toBe("Buy milk");
    expect(dueField().value).toBe("2027-01-15");
  });

  it("AC-001.8 submitting while the list failed to load shows the save error and keeps values", async () => {
    stubApi({ get: () => json(503, {}), post: () => json(503, {}) });
    await openStartPage();
    fillAndSubmit("Buy milk", "2027-01-15");

    expect((await screen.findByRole("alert")).textContent).toBe(SAVE_ERROR);
    expect(screen.getByText(LOAD_ERROR)).toBeInTheDocument();
    expect(titleField().value).toBe("Buy milk");
    expect(dueField().value).toBe("2027-01-15");
  });

  it("AC-001.8 a failed save is cleared by the next successful one", async () => {
    let attempt = 0;
    stubApi({
      get: () => json(200, []),
      post: () => (attempt++ === 0 ? json(503, {}) : json(201, { id: "1", title: "Buy milk", due_date: null })),
    });
    await openStartPage();
    fillAndSubmit("Buy milk");
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: "Add task" }));
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(titleField().value).toBe("");
  });
});
