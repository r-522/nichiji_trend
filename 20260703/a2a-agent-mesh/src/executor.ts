/**
 * AgentExecutor — the contract every A2A agent implements.
 *
 * An executor receives the inbound user Message plus the freshly-created Task
 * and yields a stream of protocol events. It should emit intermediate
 * `working` status updates, any `artifact-update` events, and finish with a
 * terminal `status-update` whose `final` is true. The server drives this same
 * generator for both blocking (`message/send`) and streaming
 * (`message/stream`) transports, so an agent is written once and works for
 * both.
 */

import type {
  Artifact,
  Message,
  StreamEvent,
  Task,
  TaskState,
  TaskStatusUpdateEvent,
  TaskArtifactUpdateEvent,
} from "./types.ts";
import { TERMINAL_STATES } from "./types.ts";
import { newId, nowIso, textMessage } from "./util.ts";

export interface AgentExecutor {
  execute(
    userMessage: Message,
    task: Task,
  ): AsyncGenerator<StreamEvent, void, unknown>;
}

// --- Event factory helpers agents can use to keep their code terse ----------

export function status(
  task: Task,
  state: TaskState,
  agentText?: string,
): TaskStatusUpdateEvent {
  return {
    kind: "status-update",
    taskId: task.id,
    contextId: task.contextId,
    status: {
      state,
      message: agentText ? textMessage("agent", agentText, {
        taskId: task.id,
        contextId: task.contextId,
      }) : undefined,
      timestamp: nowIso(),
    },
    final: TERMINAL_STATES.has(state),
  };
}

export function artifact(
  task: Task,
  name: string,
  parts: Artifact["parts"],
  opts: { append?: boolean; lastChunk?: boolean; artifactId?: string } = {},
): TaskArtifactUpdateEvent {
  return {
    kind: "artifact-update",
    taskId: task.id,
    contextId: task.contextId,
    artifact: {
      artifactId: opts.artifactId ?? newId("artifact"),
      name,
      parts,
    },
    append: opts.append,
    lastChunk: opts.lastChunk,
  };
}
