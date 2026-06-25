import { randomUUID } from "node:crypto";
import type { Artifact, Message, Task, TaskState, TaskStatus } from "./types.js";

/** In-memory persistence for tasks. Swap for Redis/SQL in production. */
export class TaskStore {
  private tasks = new Map<string, Task>();

  create(contextId: string, initial: Message): Task {
    const id = randomUUID();
    const task: Task = {
      kind: "task",
      id,
      contextId,
      status: { state: "submitted", timestamp: now() },
      history: [initial],
      artifacts: [],
    };
    this.tasks.set(id, task);
    return task;
  }

  get(id: string): Task | undefined {
    return this.tasks.get(id);
  }

  /** Transition a task to a new state, optionally attaching an agent message. */
  setStatus(id: string, state: TaskState, message?: Message): TaskStatus {
    const task = this.require(id);
    task.status = { state, message, timestamp: now() };
    if (message) task.history?.push(message);
    return task.status;
  }

  appendMessage(id: string, message: Message): void {
    this.require(id).history?.push(message);
  }

  addArtifact(id: string, artifact: Artifact): void {
    const task = this.require(id);
    (task.artifacts ??= []).push(artifact);
  }

  /** Return a copy of the task, trimming history to `historyLength` if given. */
  snapshot(id: string, historyLength?: number): Task {
    const task = this.require(id);
    const clone: Task = structuredClone(task);
    if (typeof historyLength === "number" && clone.history) {
      clone.history = clone.history.slice(-Math.max(0, historyLength));
    }
    return clone;
  }

  private require(id: string): Task {
    const task = this.tasks.get(id);
    if (!task) throw new Error(`Task not found: ${id}`);
    return task;
  }
}

function now(): string {
  // Wall-clock timestamps are fine here; tasks are runtime-only state.
  return new Date().toISOString();
}
