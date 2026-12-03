import { logger } from "@/lib/logger";

export const TASK_API_TIMEOUT_MS = 5000;

export interface Task {
  id: string;
  title: string;
  due_date: string | null;
}
export interface NewTask {
  title: string;
  due_date: string | null;
}
export type ListResult = { ok: true; tasks: Task[] } | { ok: false };
export type TaskFieldErrors = { title?: string; due_date?: string };
export type CreateResult =
  | { status: "created"; task: Task }
  | { status: "invalid"; fields: TaskFieldErrors }
  | { status: "unavailable" };

type Op = "list" | "create";
type Reason = "timeout" | "network" | "status" | "body" | "config";

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function toTask(v: unknown): Task | null {
  if (!isRecord(v)) return null;
  const { id, title, due_date } = v;
  if (typeof id !== "string" || id === "") return null;
  if (typeof title !== "string") return null;
  if (due_date !== null && typeof due_date !== "string") return null;
  return { id, title, due_date };
}

function failed(op: Op, reason: Reason, status?: number): void {
  logger.warn("task api call failed", { op, reason, ...(status === undefined ? {} : { status }) });
}

function endpoint(): string | null {
  const base = process.env.API_URL;
  if (!base) return null;
  return `${base.endsWith("/") ? base.slice(0, -1) : base}/tasks`;
}

type Call = { res: Response } | { reason: Reason };

async function call(url: string, init: RequestInit): Promise<Call> {
  try {
    const res = await fetch(url, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(TASK_API_TIMEOUT_MS),
    });
    return { res };
  } catch (err) {
    const name = isRecord(err) || err instanceof Error ? (err as { name?: unknown }).name : undefined;
    return { reason: name === "TimeoutError" || name === "AbortError" ? "timeout" : "network" };
  }
}

async function readJson(res: Response): Promise<{ value: unknown } | null> {
  try {
    return { value: await res.json() };
  } catch {
    return null;
  }
}

export async function listTasks(): Promise<ListResult> {
  const url = endpoint();
  if (!url) {
    failed("list", "config");
    return { ok: false };
  }
  const out = await call(url, { method: "GET" });
  if ("reason" in out) {
    failed("list", out.reason);
    return { ok: false };
  }
  if (out.res.status !== 200) {
    failed("list", "status", out.res.status);
    return { ok: false };
  }
  const body = await readJson(out.res);
  if (!body || !Array.isArray(body.value)) {
    failed("list", "body", 200);
    return { ok: false };
  }
  const tasks: Task[] = [];
  for (const item of body.value) {
    const task = toTask(item);
    if (!task) {
      failed("list", "body", 200);
      return { ok: false };
    }
    tasks.push(task);
  }
  return { ok: true, tasks };
}

export async function createTask(input: NewTask): Promise<CreateResult> {
  const url = endpoint();
  if (!url) {
    failed("create", "config");
    return { status: "unavailable" };
  }
  const out = await call(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: input.title, due_date: input.due_date }),
  });
  if ("reason" in out) {
    failed("create", out.reason);
    return { status: "unavailable" };
  }
  const { res } = out;
  if (res.status === 201) {
    const body = await readJson(res);
    const task = body ? toTask(body.value) : null;
    if (task) return { status: "created", task };
    failed("create", "body", 201);
    return { status: "unavailable" };
  }
  if (res.status === 422) {
    const body = await readJson(res);
    const fields: TaskFieldErrors = {};
    if (body && isRecord(body.value) && Array.isArray(body.value.errors)) {
      for (const entry of body.value.errors) {
        if (!isRecord(entry) || typeof entry.message !== "string") continue;
        if (entry.field === "title" && fields.title === undefined) fields.title = entry.message;
        if (entry.field === "due_date" && fields.due_date === undefined) {
          fields.due_date = entry.message;
        }
      }
    }
    const names = Object.keys(fields);
    if (names.length > 0) {
      logger.info("task rejected by api", { fields: names });
      return { status: "invalid", fields };
    }
    failed("create", "body", 422);
    return { status: "unavailable" };
  }
  failed("create", "status", res.status);
  return { status: "unavailable" };
}
