import type { Artifact, Message, Part, Task, TaskState } from "./types.ts";
import { TaskState as State } from "./types.ts";
import { newId, now } from "./ids.ts";

/**
 * Context handed to an agent's executor for a single incoming message.
 * `updater` is the only supported way to mutate the Task, mirroring the
 * A2A server SDKs (Python/JS) where executors publish events rather than
 * touching persistence directly.
 */
export interface RequestContext {
  readonly message: Message;
  readonly task: Task;
  readonly updater: TaskUpdater;
}

/**
 * An agent's business logic. `execute` runs once per `message/send`; it should
 * emit artifacts and drive the task to a terminal state via the updater.
 */
export interface AgentExecutor {
  execute(ctx: RequestContext): Promise<void>;
}

/** Ergonomic wrapper for mutating a Task's status/history/artifacts. */
export class TaskUpdater {
  private readonly task: Task;

  constructor(task: Task) {
    this.task = task;
  }

  setState(state: TaskState, note?: string): void {
    this.task.status = {
      state,
      timestamp: now(),
      ...(note
        ? {
            message: {
              role: "agent",
              messageId: newId("msg"),
              parts: [{ kind: "text", text: note }],
              taskId: this.task.id,
              contextId: this.task.contextId,
            } satisfies Message,
          }
        : {}),
    };
  }

  addArtifact(parts: Part[], name?: string, description?: string): Artifact {
    const artifact: Artifact = {
      artifactId: newId("artifact"),
      parts,
      ...(name ? { name } : {}),
      ...(description ? { description } : {}),
    };
    (this.task.artifacts ??= []).push(artifact);
    return artifact;
  }

  complete(note?: string): void {
    this.setState(State.Completed, note);
  }

  fail(note: string): void {
    this.setState(State.Failed, note);
  }
}
