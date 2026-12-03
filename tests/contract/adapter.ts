// Project-owned: wire this to your form so the contract check (tests/contract.test.ts) can drive it (spec 110).
import { createElement } from "react";
import { expect } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

import { TaskBoard } from "@/app/_components/task-board";
import type { ContractAdapter } from "@/lib/contract/engine";
import { validateTask } from "@/lib/tasks/validation";

export const adapter: ContractAdapter = {
  base: () => ({ title: "Buy milk", due_date: null }),
  validate: (_endpoint, body) => validateTask(body),
  showResponse: async (_endpoint, response) => {
    const previousUrl = process.env.API_URL;
    const previousFetch = globalThis.fetch;
    process.env.API_URL = "http://task-api.contract.test";
    globalThis.fetch = (async () =>
      new Response(JSON.stringify(response.body), {
        status: response.status,
        headers: { "content-type": "application/json" },
      })) as typeof fetch;
    try {
      render(createElement(TaskBoard, { initial: { ok: true, tasks: [] } }));
      fireEvent.change(screen.getByLabelText(/^Title/), { target: { value: "Buy milk" } });
      fireEvent.click(screen.getByRole("button", { name: "Add task" }));
      await screen.findByRole("button", { name: "Adding…" }).catch(() => undefined);
      await waitFor(() => expect(screen.getByRole("button", { name: "Add task" })).toBeEnabled());
      // Let the committed state settle (messages render with the same commit as the idle button).
      await waitFor(() => {
        const settled =
          document.getElementById("title-error") ??
          document.getElementById("due_date-error") ??
          screen.queryByRole("alert") ??
          screen.queryByRole("status")?.textContent;
        expect(settled).toBeTruthy();
      });
      const fields: Record<string, string> = {};
      const title = document.getElementById("title-error")?.textContent;
      const due = document.getElementById("due_date-error")?.textContent;
      if (title) fields.title = title;
      if (due) fields.due_date = due;
      const form = screen.queryByRole("alert")?.textContent ?? undefined;
      return { fields, form };
    } finally {
      cleanup();
      globalThis.fetch = previousFetch;
      if (previousUrl === undefined) delete process.env.API_URL;
      else process.env.API_URL = previousUrl;
    }
  },
};
