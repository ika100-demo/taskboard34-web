import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const API = "http://task-api.test";

type Handler = (url: string, init: RequestInit | undefined) => Response | Promise<Response>;

function stubFetch(handler: Handler) {
  const fn = vi.fn(async (input: unknown, init?: RequestInit) => {
    if (init?.signal?.aborted) throw init.signal.reason ?? new DOMException("aborted", "AbortError");
    return handler(String(input), init);
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

beforeEach(() => {
  vi.stubEnv("API_URL", API);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("AC-001.1 listTasks returns tasks in API order", () => {
  it("AC-001.1 GETs ${API_URL}/tasks uncached and keeps order, dropping extra fields", async () => {
    const { listTasks } = await import("@/lib/tasks/api");
    const fetchMock = stubFetch(() =>
      json(200, [
        { id: "1", title: "A", due_date: "2027-01-15", extra: "x" },
        { id: "2", title: "B", due_date: null },
        { id: "3", title: "C", due_date: null },
      ]),
    );
    const result = await listTasks();
    expect(result).toEqual({
      ok: true,
      tasks: [
        { id: "1", title: "A", due_date: "2027-01-15" },
        { id: "2", title: "B", due_date: null },
        { id: "3", title: "C", due_date: null },
      ],
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${API}/tasks`);
    expect(init.cache).toBe("no-store");
  });
});

describe("AC-001.2 listTasks with no tasks", () => {
  it("AC-001.2 treats 200 [] as success with an empty list", async () => {
    const { listTasks } = await import("@/lib/tasks/api");
    stubFetch(() => json(200, []));
    expect(await listTasks()).toEqual({ ok: true, tasks: [] });
  });
});

describe("AC-001.3 createTask sends the task and returns the created one", () => {
  it("AC-001.3 POSTs title and due_date as JSON and maps 201 to created", async () => {
    const { createTask } = await import("@/lib/tasks/api");
    const fetchMock = stubFetch(() => json(201, { id: "9", title: "Buy milk", due_date: "2027-01-15" }));
    const result = await createTask({ title: "Buy milk", due_date: "2027-01-15" });
    expect(result).toEqual({ status: "created", task: { id: "9", title: "Buy milk", due_date: "2027-01-15" } });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${API}/tasks`);
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("content-type")).toBe("application/json");
    expect(JSON.parse(String(init.body))).toEqual({ title: "Buy milk", due_date: "2027-01-15" });
  });
});

describe("AC-001.4 createTask sends null for no due date", () => {
  it("AC-001.4 passes due_date null through and returns the task without a date", async () => {
    const { createTask } = await import("@/lib/tasks/api");
    const fetchMock = stubFetch(() => json(201, { id: "9", title: "No date", due_date: null }));
    const result = await createTask({ title: "No date", due_date: null });
    expect(result).toEqual({ status: "created", task: { id: "9", title: "No date", due_date: null } });
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({ title: "No date", due_date: null });
  });
});

describe("AC-001.6 createTask maps 422 field entries", () => {
  it("AC-001.6 returns the first message per field for title and due_date, ignoring others", async () => {
    const { createTask } = await import("@/lib/tasks/api");
    stubFetch(() =>
      json(422, {
        errors: [
          { field: "body", rule: "body-json", message: "Request body must be a JSON object" },
          { field: "title", rule: "title-max-length", message: "Title must be 1 to 200 characters" },
          { field: "title", rule: "title-required", message: "second title message" },
          { field: "due_date", rule: "due-date-format", message: "Due date must be a date in the form YYYY-MM-DD" },
        ],
      }),
    );
    expect(await createTask({ title: "x", due_date: "2027-02-30" })).toEqual({
      status: "invalid",
      fields: {
        title: "Title must be 1 to 200 characters",
        due_date: "Due date must be a date in the form YYYY-MM-DD",
      },
    });
  });

  it("AC-001.6 a 422 with only a due_date entry yields only that field", async () => {
    const { createTask } = await import("@/lib/tasks/api");
    stubFetch(() => json(422, { errors: [{ field: "due_date", rule: "due-date-format", message: "bad date" }] }));
    expect(await createTask({ title: "x", due_date: "2027-02-30" })).toEqual({
      status: "invalid",
      fields: { due_date: "bad date" },
    });
  });
});

describe("AC-001.7 listTasks failures are unavailable and never throw", () => {
  it.each([
    ["503", () => json(503, { errors: [{ field: null, rule: "database-unavailable", message: "x" }] })],
    ["500", () => json(500, {})],
    ["201 instead of 200", () => json(201, [])],
    ["body not JSON", () => new Response("<html>", { status: 200 })],
    ["body not an array", () => json(200, { tasks: [] })],
    ["item not a task", () => json(200, [{ id: "", title: "A", due_date: null }])],
    ["item with numeric id", () => json(200, [{ id: 1, title: "A", due_date: null }])],
  ])("AC-001.7 %s -> { ok: false }", async (_name, handler) => {
    const { listTasks } = await import("@/lib/tasks/api");
    stubFetch(handler);
    expect(await listTasks()).toEqual({ ok: false });
  });

  it("AC-001.7 network error -> { ok: false }", async () => {
    const { listTasks } = await import("@/lib/tasks/api");
    stubFetch(() => {
      throw new TypeError("fetch failed");
    });
    expect(await listTasks()).toEqual({ ok: false });
  });

  it("AC-001.7 unset API_URL -> { ok: false } without calling fetch", async () => {
    const { listTasks } = await import("@/lib/tasks/api");
    vi.stubEnv("API_URL", "");
    const fetchMock = stubFetch(() => json(200, []));
    expect(await listTasks()).toEqual({ ok: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("AC-001.7 uses a 5 second timeout signal and maps a timeout to { ok: false }", async () => {
    const mod = await import("@/lib/tasks/api");
    expect(mod.TASK_API_TIMEOUT_MS).toBe(5000);
    const timeout = vi
      .spyOn(AbortSignal, "timeout")
      .mockReturnValue(AbortSignal.abort(new DOMException("timed out", "TimeoutError")));
    stubFetch(() => json(200, []));
    expect(await mod.listTasks()).toEqual({ ok: false });
    expect(timeout).toHaveBeenCalledWith(5000);
  });
});

describe("AC-001.8 createTask failures are unavailable and never throw", () => {
  it.each([
    ["503", () => json(503, { errors: [{ field: null, rule: "database-unavailable", message: "x" }] })],
    ["500", () => json(500, {})],
    ["200 instead of 201", () => json(200, { id: "1", title: "t", due_date: null })],
    ["422 without title/due_date entry", () => json(422, { errors: [{ field: "body", rule: "body-json", message: "m" }] })],
    ["422 with entry whose message is not a string", () => json(422, { errors: [{ field: "title", rule: "r", message: 5 }] })],
    ["422 body not parsable", () => new Response("nope", { status: 422 })],
    ["201 with body that is not a task", () => json(201, { hello: "world" })],
    ["201 with body not JSON", () => new Response("created", { status: 201 })],
  ])("AC-001.8 %s -> unavailable", async (_name, handler) => {
    const { createTask } = await import("@/lib/tasks/api");
    stubFetch(handler);
    expect(await createTask({ title: "t", due_date: null })).toEqual({ status: "unavailable" });
  });

  it("AC-001.8 network error -> unavailable", async () => {
    const { createTask } = await import("@/lib/tasks/api");
    stubFetch(() => {
      throw new TypeError("fetch failed");
    });
    expect(await createTask({ title: "t", due_date: null })).toEqual({ status: "unavailable" });
  });

  it("AC-001.8 unset API_URL -> unavailable without calling fetch", async () => {
    const { createTask } = await import("@/lib/tasks/api");
    vi.stubEnv("API_URL", "");
    const fetchMock = stubFetch(() => json(201, { id: "1", title: "t", due_date: null }));
    expect(await createTask({ title: "t", due_date: null })).toEqual({ status: "unavailable" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("AC-001.8 uses a 5 second timeout, does not retry, and maps a timeout to unavailable", async () => {
    const { createTask } = await import("@/lib/tasks/api");
    const timeout = vi
      .spyOn(AbortSignal, "timeout")
      .mockReturnValue(AbortSignal.abort(new DOMException("timed out", "TimeoutError")));
    const fetchMock = stubFetch(() => json(201, { id: "1", title: "t", due_date: null }));
    expect(await createTask({ title: "t", due_date: null })).toEqual({ status: "unavailable" });
    expect(timeout).toHaveBeenCalledWith(5000);
    expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(1);
  });
});

describe("AC-001.3 / AC-001.7 server actions wrap the client", () => {
  it("AC-001.3 createTaskAction returns the created result", async () => {
    const { createTaskAction } = await import("@/app/_actions/tasks");
    stubFetch(() => json(201, { id: "9", title: "Buy milk", due_date: null }));
    expect(await createTaskAction({ title: "Buy milk", due_date: null })).toEqual({
      status: "created",
      task: { id: "9", title: "Buy milk", due_date: null },
    });
  });

  it("AC-001.7 listTasksAction returns { ok: false } when the API fails", async () => {
    const { listTasksAction } = await import("@/app/_actions/tasks");
    stubFetch(() => json(503, {}));
    expect(await listTasksAction()).toEqual({ ok: false });
  });
});
