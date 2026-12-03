"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import type { FormEvent } from "react";

import { createTaskAction, listTasksAction } from "@/app/_actions/tasks";
import type { CreateResult, ListResult, TaskFieldErrors } from "@/lib/tasks/api";
import { validateTask } from "@/lib/tasks/validation";

import { AlertIcon } from "./icons";
import { TaskList } from "./task-list";

export type TaskBoardProps = { initial: ListResult };

type FocusTarget = "title" | "due_date" | "form";

const SAVE_ERROR = "The task could not be saved. Please try again.";

export function TaskBoard({ initial }: TaskBoardProps) {
  const [list, setList] = useState<ListResult>(initial);
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [errors, setErrors] = useState<TaskFieldErrors>({});
  const [formError, setFormError] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [focusRequest, setFocusRequest] = useState<{ target: FocusTarget } | null>(null);
  const [pending, startTransition] = useTransition();

  const titleRef = useRef<HTMLInputElement>(null);
  const dueRef = useRef<HTMLInputElement>(null);
  const formMessageRef = useRef<HTMLDivElement>(null);

  // Focus after the state that renders the target has been committed.
  useEffect(() => {
    if (!focusRequest) return;
    const refs = { title: titleRef, due_date: dueRef, form: formMessageRef };
    refs[focusRequest.target].current?.focus();
  }, [focusRequest]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setErrors({});
    setFormError(false);

    const invalid = validateTask({ title, due_date: dueRef.current?.value ?? dueDate });
    if (invalid.title) {
      setErrors({ title: invalid.title });
      setFocusRequest({ target: "title" });
      return;
    }

    startTransition(async () => {
      let result: CreateResult;
      try {
        result = await createTaskAction({ title, due_date: dueDate === "" ? null : dueDate });
      } catch {
        result = { status: "unavailable" };
      }

      if (result.status === "created") {
        const task = result.task;
        if (list.ok) {
          setList({ ok: true, tasks: [...list.tasks, task] });
        } else {
          try {
            setList(await listTasksAction());
          } catch {
            setList({ ok: false });
          }
        }
        setTitle("");
        setDueDate("");
        setAnnouncement(`Task added: ${task.title}`);
        setFocusRequest({ target: "title" });
      } else if (result.status === "invalid") {
        setErrors(result.fields);
        setFocusRequest({ target: result.fields.title ? "title" : "due_date" });
      } else {
        setFormError(true);
        setFocusRequest({ target: "form" });
      }
    });
  }

  return (
    <>
      <section className="section" aria-labelledby="add-task-title">
        <div className="section-head">
          <h2 id="add-task-title" className="section-title">
            Add a task
          </h2>
        </div>
        <form className="card card-static" onSubmit={onSubmit} noValidate aria-busy={pending}>
          {formError ? (
            <div className="form-message" role="alert" tabIndex={-1} ref={formMessageRef}>
              <AlertIcon />
              {SAVE_ERROR}
            </div>
          ) : null}

          <div className="field">
            <label className="field-label" htmlFor="title">
              Title
            </label>
            <input
              className="field-input"
              ref={titleRef}
              id="title"
              name="title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              aria-invalid={errors.title ? true : undefined}
              aria-describedby={errors.title ? "title-error" : undefined}
            />
            {errors.title ? (
              <p className="field-message" id="title-error">
                <AlertIcon />
                {errors.title}
              </p>
            ) : null}
          </div>

          <div className="field">
            <label className="field-label" htmlFor="due_date">
              Due date
            </label>
            <span className="field-hint" id="due_date-hint">
              Optional
            </span>
            <input
              className="field-input"
              ref={dueRef}
              id="due_date"
              name="due_date"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              aria-invalid={errors.due_date ? true : undefined}
              aria-describedby={errors.due_date ? "due_date-hint due_date-error" : "due_date-hint"}
            />
            {errors.due_date ? (
              <p className="field-message" id="due_date-error">
                <AlertIcon />
                {errors.due_date}
              </p>
            ) : null}
          </div>

          <button className="btn btn-primary" type="submit" disabled={pending}>
            {pending ? "Adding…" : "Add task"}
          </button>
        </form>
        <div className="visually-hidden" role="status" aria-live="polite">
          {announcement}
        </div>
      </section>

      <section className="section" aria-labelledby="all-tasks-title">
        <div className="section-head">
          <h2 id="all-tasks-title" className="section-title">
            All tasks
          </h2>
        </div>
        <TaskList result={list} />
      </section>
    </>
  );
}
