/**
 * A2AClient — a tiny client for talking to A2A agents.
 *
 * Supports Agent Card discovery, blocking `message/send`, SSE `message/stream`,
 * and `tasks/get` / `tasks/cancel`. Uses the global `fetch` available in
 * modern Node.
 */

import { randomUUID } from "node:crypto";
import {
  type AgentCard,
  type JsonRpcRequest,
  type JsonRpcResponse,
  type Message,
  type Part,
  type StreamEvent,
  type Task,
} from "./types.ts";

export class A2AClient {
  private rpcId = 0;
  private readonly baseUrl: string;

  /** @param baseUrl e.g. "http://127.0.0.1:4001" */
  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
  }

  /** Fetch and return the remote agent's Agent Card. */
  async discover(): Promise<AgentCard> {
    const res = await fetch(`${this.baseUrl}/.well-known/agent-card.json`);
    if (!res.ok) throw new Error(`Agent Card fetch failed: ${res.status}`);
    return (await res.json()) as AgentCard;
  }

  /** Build a user Message from plain text. */
  static text(text: string, contextId?: string): Message {
    return {
      kind: "message",
      role: "user",
      parts: [{ kind: "text", text }],
      messageId: randomUUID(),
      contextId,
    };
  }

  /** Blocking send. Returns the resulting Task (or Message). */
  async sendMessage(message: Message): Promise<Task> {
    const result = await this.rpc<Task>("message/send", {
      message,
      configuration: { blocking: true },
    });
    return result;
  }

  /** Streaming send. Yields each SSE event as it arrives. */
  async *streamMessage(message: Message): AsyncGenerator<StreamEvent> {
    const body: JsonRpcRequest = {
      jsonrpc: "2.0",
      id: ++this.rpcId,
      method: "message/stream",
      params: { message, configuration: { blocking: false } },
    };
    const res = await fetch(`${this.baseUrl}/`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
      body: JSON.stringify(body),
    });
    if (!res.body) throw new Error("No response body for stream");

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let idx: number;
      while ((idx = buffer.indexOf("\n\n")) !== -1) {
        const frame = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 2);
        const line = frame.split("\n").find((l) => l.startsWith("data:"));
        if (!line) continue;
        const json = line.slice("data:".length).trim();
        const envelope = JSON.parse(json) as JsonRpcResponse<StreamEvent>;
        if (envelope.result) yield envelope.result;
      }
    }
  }

  async getTask(id: string): Promise<Task> {
    return await this.rpc<Task>("tasks/get", { id });
  }

  async cancelTask(id: string): Promise<Task> {
    return await this.rpc<Task>("tasks/cancel", { id });
  }

  // -- internals -----------------------------------------------------------

  private async rpc<R>(method: string, params: unknown): Promise<R> {
    const body: JsonRpcRequest = {
      jsonrpc: "2.0",
      id: ++this.rpcId,
      method,
      params,
    };
    const res = await fetch(`${this.baseUrl}/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const envelope = (await res.json()) as JsonRpcResponse<R>;
    if (envelope.error) {
      throw new Error(`A2A RPC error ${envelope.error.code}: ${envelope.error.message}`);
    }
    return envelope.result as R;
  }
}

/** Collect all text parts from a Task's artifacts into one string. */
export function artifactText(task: Task): string {
  const parts: Part[] = task.artifacts.flatMap((a) => a.parts);
  return parts
    .filter((p): p is { kind: "text"; text: string } => p.kind === "text")
    .map((p) => p.text)
    .join("\n");
}
