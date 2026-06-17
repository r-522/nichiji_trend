/**
 * A2AClient — the consumer side of the A2A protocol.
 *
 * It discovers a remote agent by fetching its Agent Card from the well-known
 * path, then drives the JSON-RPC endpoint to send messages and inspect tasks.
 * Uses the global `fetch` available in modern Node (>= 18).
 */

import { randomUUID } from "node:crypto";
import {
  AgentCard,
  JsonRpcRequest,
  JsonRpcResponse,
  Message,
  Part,
  Task,
} from "./types.js";

export class A2AClient {
  private constructor(
    /** The discovered Agent Card of the remote agent. */
    readonly card: AgentCard,
    private readonly endpoint: string,
  ) {}

  /** Discover an agent at `baseUrl` by fetching its Agent Card. */
  static async discover(baseUrl: string): Promise<A2AClient> {
    const base = baseUrl.replace(/\/$/, "");
    const res = await fetch(`${base}/.well-known/agent.json`);
    if (!res.ok) {
      throw new Error(`discovery failed for ${baseUrl}: HTTP ${res.status}`);
    }
    const card = (await res.json()) as AgentCard;
    // Prefer the URL the agent advertises; fall back to the probed base.
    const endpoint = (card.url || `${base}/`).replace(/\/$/, "") + "/";
    return new A2AClient(card, endpoint);
  }

  /** Returns true if the agent advertises a skill carrying every given tag. */
  hasSkillWithTags(...tags: string[]): boolean {
    return this.card.skills.some((skill) =>
      tags.every((t) => skill.tags.includes(t)),
    );
  }

  private async rpc<R>(method: string, params: unknown): Promise<R> {
    const request: JsonRpcRequest = {
      jsonrpc: "2.0",
      id: randomUUID(),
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
      throw new Error(`${method} failed: [${body.error.code}] ${body.error.message}`);
    }
    return body.result as R;
  }

  /** Build a well-formed user message from plain text. */
  static textMessage(text: string, contextId?: string): Message {
    return {
      kind: "message",
      role: "user",
      messageId: randomUUID(),
      contextId,
      parts: [{ kind: "text", text }],
    };
  }

  /** Build a user message carrying structured data. */
  static dataMessage(data: Record<string, unknown>, contextId?: string): Message {
    return {
      kind: "message",
      role: "user",
      messageId: randomUUID(),
      contextId,
      parts: [{ kind: "data", data }],
    };
  }

  /** Send a message via `message/send` and return the resulting Task. */
  sendMessage(message: Message): Promise<Task> {
    return this.rpc<Task>("message/send", { message });
  }

  /** Fetch a task by id via `tasks/get`. */
  getTask(id: string): Promise<Task> {
    return this.rpc<Task>("tasks/get", { id });
  }

  /** Cancel a task via `tasks/cancel`. */
  cancelTask(id: string): Promise<Task> {
    return this.rpc<Task>("tasks/cancel", { id });
  }
}

/** Convenience: collect the text from the first artifact of a task. */
export function artifactText(task: Task): string {
  const parts = task.artifacts[0]?.parts ?? [];
  return parts
    .filter((p): p is Extract<Part, { kind: "text" }> => p.kind === "text")
    .map((p) => p.text)
    .join("\n");
}

/** Convenience: collect the data object from the first artifact of a task. */
export function artifactData(task: Task): Record<string, unknown> | undefined {
  const part = task.artifacts[0]?.parts.find((p) => p.kind === "data");
  return part?.kind === "data" ? part.data : undefined;
}
