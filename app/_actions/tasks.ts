"use server";

import { createTask, listTasks } from "@/lib/tasks/api";
import type { CreateResult, ListResult, NewTask } from "@/lib/tasks/api";

export async function createTaskAction(input: NewTask): Promise<CreateResult> {
  // Server actions take untrusted input: normalise before forwarding.
  const raw: Partial<Record<keyof NewTask, unknown>> =
    typeof input === "object" && input !== null ? input : {};
  const title = typeof raw.title === "string" ? raw.title : "";
  const due_date =
    typeof raw.due_date === "string" && raw.due_date !== ""
      ? raw.due_date
      : null;
  return createTask({ title, due_date });
}

export async function listTasksAction(): Promise<ListResult> {
  return listTasks();
}
