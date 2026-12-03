export const TITLE_MESSAGE = "Title must be 1 to 200 characters";

/** title missing, not a string, or trimmed length 0 or > 200 -> { title: TITLE_MESSAGE }; else {} */
export function validateTask(body: Record<string, unknown>): Record<string, string> {
  const title = body.title;
  if (typeof title !== "string") return { title: TITLE_MESSAGE };
  const length = title.trim().length;
  if (length < 1 || length > 200) return { title: TITLE_MESSAGE };
  return {};
}
