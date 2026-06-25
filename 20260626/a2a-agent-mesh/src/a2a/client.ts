import { randomUUID } from "node:crypto";
import { AGENT_CARD_PATH } from "./server.js";
import type { JsonRpcResponse } from "./jsonrpc.js";
import type {
  AgentCard,
  A2AEvent,
  Message,
  MessageSendParams,
  Part,
  Task,
} from "./types.js";

/** Raised when a peer agent returns a JSON-RPC error. */
export class A2AClientError extends Error {
  constructor(public readonly code: number, message: string, public readonly data?: unknown) {
    super(message);
    this.name = "A2AClientError";
  }
}

/**
 * A thin client for talking to a single remote A2A agent. Construct it from a
 * base URL (or, preferably, from a discovered Agent Card).
 */
export class A2AClient {
  private constructor(
    public readonly baseUrl: string,
    public readonly card: AgentCard,
  ) {}

  /** Discover an agent by fetching its well-known Agent Card. */
  static async discover(baseUrl: string): Promise<A2AClient> {
    const url = trimSlash(baseUrl) + AGENT_CARD_PATH;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Failed to fetch Agent Card: HTTP ${res.status}`);
    const card = (await res.json()) as AgentCard;
    return new A2AClient(trimSlash(baseUrl), card);
  }

  /** Build a user message addressed to this agent. */
  static userMessage(text: string, opts: { taskId?: string; contextId?: string } = {}): Message {
    return {
      kind: "message",
      role: "user",
      messageId: randomUUID(),
      parts: [{ kind: "text", text }],
      taskId: opts.taskId,
      contextId: opts.contextId,
    };
  }

  /** Send a message and block until a Task (or Message) result returns. */
  async sendMessage(params: MessageSendParams): Promise<Task> {
    const result = await this.rpc<Task>("message/send", params);
    return result;
  }

  /** Send a message and yield each streamed A2A event as it arrives over SSE. */
  async *sendStreamingMessage(params: MessageSendParams): AsyncGenerator<A2AEvent> {
    const res = await fetch(this.baseUrl + "/", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
      body: JSON.stringify(rpcEnvelope("message/stream", params)),
    });
    if (!res.body) throw new Error("No response body for stream");
    for await (const frame of parseSse(res.body)) {
      const message = JSON.parse(frame) as JsonRpcResponse<A2AEvent>;
      if ("error" in message) {
        throw new A2AClientError(message.error.code, message.error.message, message.error.data);
      }
      yield message.result;
    }
  }

  getTask(id: string, historyLength?: number): Promise<Task> {
    return this.rpc<Task>("tasks/get", { id, historyLength });
  }

  cancelTask(id: string): Promise<Task> {
    return this.rpc<Task>("tasks/cancel", { id });
  }

  // -- internals -------------------------------------------------------------

  private async rpc<T>(method: string, params: unknown): Promise<T> {
    const res = await fetch(this.baseUrl + "/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(rpcEnvelope(method, params)),
    });
    const body = (await res.json()) as JsonRpcResponse<T>;
    if ("error" in body) {
      throw new A2AClientError(body.error.code, body.error.message, body.error.data);
    }
    return body.result;
  }
}

/** Concatenate all text parts of a Task's latest artifacts. */
export function artifactText(task: Task): string {
  const parts: Part[] = (task.artifacts ?? []).flatMap((a) => a.parts);
  return parts
    .filter((p): p is Extract<Part, { kind: "text" }> => p.kind === "text")
    .map((p) => p.text)
    .join("\n");
}

function rpcEnvelope(method: string, params: unknown) {
  return { jsonrpc: "2.0" as const, id: randomUUID(), method, params };
}

function trimSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

/** Parse an SSE byte stream into individual `data:` payload strings. */
async function* parseSse(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let sep: number;
    while ((sep = buffer.indexOf("\n\n")) !== -1) {
      const block = buffer.slice(0, sep);
      buffer = buffer.slice(sep + 2);
      const data = block
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trim())
        .join("");
      if (data) yield data;
    }
  }
}
