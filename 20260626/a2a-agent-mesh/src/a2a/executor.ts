import { randomUUID } from "node:crypto";
import type { EventBus } from "./eventBus.js";
import type {
  Artifact,
  Message,
  Part,
  Task,
  TaskState,
} from "./types.js";

/**
 * Context handed to an AgentExecutor for one unit of work.
 *
 * It bundles the triggering message, the task being worked on, and a set of
 * convenience helpers that publish correctly-shaped A2A events onto the bus.
 */
export class RequestContext {
  constructor(
    public readonly task: Task,
    public readonly message: Message,
    private readonly bus: EventBus,
  ) {}

  get taskId(): string {
    return this.task.id;
  }

  get contextId(): string {
    return this.task.contextId;
  }

  /** The plain-text content of the triggering message (parts concatenated). */
  get text(): string {
    return this.message.parts
      .filter((p): p is Extract<Part, { kind: "text" }> => p.kind === "text")
      .map((p) => p.text)
      .join("");
  }

  /** Emit a non-terminal status transition (e.g. working / input-required). */
  status(state: TaskState, note?: string): void {
    this.bus.publish({
      kind: "status-update",
      taskId: this.task.id,
      contextId: this.task.contextId,
      status: {
        state,
        message: note ? this.agentMessage(note) : undefined,
        timestamp: new Date().toISOString(),
      },
      final: false,
    });
  }

  /** Emit an artifact produced by the agent. */
  artifact(name: string, parts: Part[], description?: string): void {
    const artifact: Artifact = {
      artifactId: randomUUID(),
      name,
      description,
      parts,
    };
    this.bus.publish({
      kind: "artifact-update",
      taskId: this.task.id,
      contextId: this.task.contextId,
      artifact,
      lastChunk: true,
    });
  }

  /** Emit a terminal status transition and close the stream. */
  complete(state: Extract<TaskState, "completed" | "failed" | "rejected">, note?: string): void {
    this.bus.publish({
      kind: "status-update",
      taskId: this.task.id,
      contextId: this.task.contextId,
      status: {
        state,
        message: note ? this.agentMessage(note) : undefined,
        timestamp: new Date().toISOString(),
      },
      final: true,
    });
  }

  private agentMessage(text: string): Message {
    return {
      kind: "message",
      role: "agent",
      messageId: randomUUID(),
      taskId: this.task.id,
      contextId: this.task.contextId,
      parts: [{ kind: "text", text }],
    };
  }
}

/**
 * The contract every agent implements. The executor pushes A2A events for the
 * lifecycle of a task; it must end every successful run with a terminal
 * `complete(...)` call so the transport can finalize and close the stream.
 */
export interface AgentExecutor {
  execute(ctx: RequestContext): Promise<void>;
  cancel?(taskId: string): Promise<void>;
}
