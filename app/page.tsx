import { listTasks } from "@/lib/tasks/api";

import { TaskBoard } from "./_components/task-board";

// The list is read per request, never at build time.
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const initial = await listTasks();
  return (
    <main id="main-content">
      <section className="hero" aria-labelledby="hero-title">
        <h1 id="hero-title" className="hero-title">
          Tasks
        </h1>
        <p className="lead">Add a task and see everything on the board.</p>
      </section>
      <TaskBoard initial={initial} />
    </main>
  );
}
