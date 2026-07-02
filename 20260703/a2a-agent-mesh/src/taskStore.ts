/** In-memory Task store that also applies streaming events to Task state. */

import type {
  Artifact,
  Message,
  StreamEvent,
  Task,
  TaskState,
} from "./types.ts";
import { newId, nowIso } from "./util.ts";

export class TaskStore {
  private tasks = new Map<string, Task>();

  create(userMessage: Message, contextId?: string): Task {
    const id = userMessage.taskId ?? newId("task");
    const ctx = contextId ?? userMessage.contextId ?? newId("ctx");
    const task: Task = {
      kind: "task",
      id,
      contextId: ctx,
      status: { state: "submitted", timestamp: nowIso() },
      history: [{ ...userMessage, taskId: id, contextId: ctx }],
      artifacts: [],
    };
    this.tasks.set(id, task);
    return task;
  }

  get(id: string): Task | undefined {
    return this.tasks.get(id);
  }

  setState(id: string, state: TaskState, message?: Message): Task | undefined {
    const task = this.tasks.get(id);
    if (!task) return undefined;
    task.status = { state, message, timestamp: nowIso() };
    if (message) task.history.push(message);
    return task;
  }

  /**
   * Fold a streaming event into the stored Task so a snapshot fetched via
   * `tasks/get` always reflects everything a streaming client saw.
   */
  apply(event: StreamEvent): void {
    if (event.kind === "status-update") {
      const task = this.tasks.get(event.taskId);
      if (!task) return;
      task.status = event.status;
      if (event.status.message) task.history.push(event.status.message);
    } else if (event.kind === "artifact-update") {
      const task = this.tasks.get(event.taskId);
      if (!task) return;
      this.mergeArtifact(task, event.artifact, event.append ?? false);
    } else if (event.kind === "message") {
      const task = event.taskId ? this.tasks.get(event.taskId) : undefined;
      if (task) task.history.push(event);
    }
    // A full Task snapshot event needs no folding.
  }

  private mergeArtifact(task: Task, artifact: Artifact, append: boolean): void {
    const existing = task.artifacts.find(
      (a) => a.artifactId === artifact.artifactId,
    );
    if (existing && append) {
      existing.parts.push(...artifact.parts);
    } else if (existing) {
      existing.parts = artifact.parts;
    } else {
      task.artifacts.push(artifact);
    }
  }
}
