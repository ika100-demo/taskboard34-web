import type { ListResult } from "@/lib/tasks/api";
import { AlertIcon } from "./icons";

export type TaskListProps = { result: ListResult };

export function TaskList({ result }: TaskListProps) {
  if (!result.ok) {
    return (
      <p className="state-text state-text-error">
        <AlertIcon />
        Tasks could not be loaded. Please try again later.
      </p>
    );
  }
  if (result.tasks.length === 0) {
    return <p className="state-text">No tasks yet</p>;
  }
  return (
    <ol className="task-list">
      {result.tasks.map((task) => (
        <li key={task.id} className="task-item card card-static">
          <span className="task-title">{task.title}</span>
          {task.due_date !== null ? (
            <span className="task-date">
              <span className="visually-hidden">Due </span>
              <time dateTime={task.due_date}>{task.due_date}</time>
            </span>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
