/**
 * A2A client library.
 *
 * Lets any caller (including another agent) discover a remote agent via its
 * Agent Card and then delegate work to it over JSON-RPC. This is the half of
 * A2A that turns isolated agents into a collaborating mesh.
 */
import { newId } from "./ids.ts";
import type {
  AgentCard,
  JsonRpcRequest,
  JsonRpcResponse,
  Message,
  MessageSendParams,
  Part,
  StreamEvent,
  Task,
  TaskStatusUpdateEvent,
} from "./types.ts";

const WELL_KNOWN_PATH = "/.well-known/agent-card.json";

export class A2AClient {
  readonly card: AgentCard;
  private readonly endpoint: string;

  private constructor(card: AgentCard, endpoint: string) {
    this.card = card;
    this.endpoint = endpoint;
  }

  /** Discover an agent by fetching its well-known Agent Card. */
  static async discover(baseUrl: string): Promise<A2AClient> {
    const base = baseUrl.replace(/\/+$/, "");
    const res = await fetch(`${base}${WELL_KNOWN_PATH}`);
    if (!res.ok) {
      throw new Error(`Agent Card fetch failed: HTTP ${res.status} from ${base}`);
    }
    const card = (await res.json()) as AgentCard;
    return new A2AClient(card, card.url || base);
  }

  private async rpc<R>(method: string, params: unknown): Promise<R> {
    const request: JsonRpcRequest = {
      jsonrpc: "2.0",
      id: newId("rpc"),
      method,
      params,
    };
    const res = await fetch(this.endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(request),
    });
    const body = (await res.json()) as JsonRpcResponse<R>;
    if (body.error) {
      throw new Error(`${method} -> [${body.error.code}] ${body.error.message}`);
    }
    return body.result as R;
  }

  /** Send a text prompt and block until the task reaches a terminal state. */
  async sendText(text: string, contextId?: string): Promise<Task> {
    const message: Message = {
      kind: "message",
      role: "user",
      parts: [{ kind: "text", text }],
      messageId: newId("msg"),
      contextId,
    };
    const params: MessageSendParams = { message };
    return this.rpc<Task>("message/send", params);
  }

  /** Fetch the latest snapshot of a previously created task. */
  getTask(id: string): Promise<Task> {
    return this.rpc<Task>("tasks/get", { id });
  }

  /** Request cancellation of an in-flight task. */
  cancelTask(id: string): Promise<Task> {
    return this.rpc<Task>("tasks/cancel", { id });
  }

  /**
   * Stream a text prompt via SSE, yielding each protocol event as it arrives
   * (initial Task snapshot, status-update and artifact-update events).
   */
  async *streamText(
    text: string,
    contextId?: string,
  ): AsyncGenerator<StreamEvent, void, unknown> {
    const message: Message = {
      kind: "message",
      role: "user",
      parts: [{ kind: "text", text }],
      messageId: newId("msg"),
      contextId,
    };
    const request: JsonRpcRequest = {
      jsonrpc: "2.0",
      id: newId("rpc"),
      method: "message/stream",
      params: { message } satisfies MessageSendParams,
    };
    const res = await fetch(this.endpoint, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "text/event-stream" },
      body: JSON.stringify(request),
    });
    if (!res.body) throw new Error("stream: empty response body");

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let sep: number;
      while ((sep = buffer.indexOf("\n\n")) !== -1) {
        const frame = buffer.slice(0, sep);
        buffer = buffer.slice(sep + 2);
        const line = frame.split("\n").find((l) => l.startsWith("data:"));
        if (!line) continue;
        const json = line.slice("data:".length).trim();
        const parsed = JSON.parse(json) as JsonRpcResponse<StreamEvent>;
        if (parsed.result) yield parsed.result;
      }
    }
  }
}

/* ----------------------- result extraction helpers ----------------------- */

/** Pull the concatenated text out of all of a task's artifacts. */
export function artifactText(task: Task): string {
  const parts: Part[] = (task.artifacts ?? []).flatMap((a) => a.parts);
  return textOfParts(parts);
}

/** Like artifactText, but only the human-readable TextParts (skips DataParts). */
export function artifactSummary(task: Task): string {
  return (task.artifacts ?? [])
    .flatMap((a) => a.parts)
    .filter((p): p is Extract<Part, { kind: "text" }> => p.kind === "text")
    .map((p) => p.text)
    .join("\n");
}

/** Concatenate the text parts; render data parts as compact JSON. */
export function textOfParts(parts: Part[]): string {
  return parts
    .map((p) => (p.kind === "text" ? p.text : JSON.stringify(p.data)))
    .join("");
}

export function isStatusUpdate(ev: StreamEvent): ev is TaskStatusUpdateEvent {
  return (ev as TaskStatusUpdateEvent).kind === "status-update";
}
