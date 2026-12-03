import { describe, expect, it } from "vitest";

describe("AC-001.5 validateTask applies the title rules", () => {
  it("AC-001.5 exposes the fixed message", async () => {
    const { TITLE_MESSAGE } = await import("@/lib/tasks/validation");
    expect(TITLE_MESSAGE).toBe("Title must be 1 to 200 characters");
  });

  it.each([
    ["empty", ""],
    ["only whitespace", "   \t\n "],
    ["201 characters", "a".repeat(201)],
    ["201 characters after trimming only the edges", `  ${"a".repeat(201)}  `],
    ["missing", undefined],
    ["not a string", 42],
  ])("AC-001.5 rejects a title that is %s", async (_name, title) => {
    const { validateTask, TITLE_MESSAGE } = await import("@/lib/tasks/validation");
    expect(validateTask({ title, due_date: null })).toEqual({ title: TITLE_MESSAGE });
  });

  it.each([
    ["1 character", "a"],
    ["200 characters", "a".repeat(200)],
    ["200 characters surrounded by whitespace", ` ${"a".repeat(200)} `],
    ["a normal title", "Buy milk"],
  ])("AC-001.5 accepts a title with %s", async (_name, title) => {
    const { validateTask } = await import("@/lib/tasks/validation");
    expect(validateTask({ title, due_date: "2027-01-15" })).toEqual({});
  });
});
