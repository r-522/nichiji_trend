/**
 * A2AClient — talks to any A2A-compliant agent over HTTP + JSON-RPC 2.0.
 *
 * Discovery-first: construct with the agent's base URL, call `resolveCard()`
 * to fetch its Agent Card, then `sendMessage` (blocking) or `streamMessage`
 * (SSE async iterator). Uses the global `fetch` shipped with Node 18+.
 */

import {
  AGENT_CARD_PATH,
  PROTOCOL_VERSION,
} from "./types.ts";
import type {
  AgentCard,
  JsonRpcResponse,
  Message,
  StreamEvent,
  Task,
} from "./types.ts";
import { newId, textMessage } from "./util.ts";

export class A2AError extends Error {
  code: number;
  constructor(code: number, message: string) {
    super(message);
    this.code = code;
    this.name = "A2AError";
  }
}

export class A2AClient {
  readonly baseUrl: string;
  card?: AgentCard;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/$/, "");
  }

  /** Fetch and cache the remote Agent Card. */
  async resolveCard(): Promise<AgentCard> {
    const res = await fetch(this.baseUrl + AGENT_CARD_PATH);
    if (!res.ok) {
      throw new A2AError(res.status, `Agent Card fetch failed: ${res.status}`);
    }
    this.card = (await res.json()) as AgentCard;
    return this.card;
  }

  /** Blocking send: returns the final Task once the agent finishes. */
  async sendMessage(text: string, ctx?: { contextId?: string }): Promise<Task> {
    const message = this.buildMessage(text, ctx);
    const rpc = await this.rpc("message/send", { message });
    return rpc as Task;
  }

  /** Streaming send: yields every protocol event as it arrives over SSE. */
  async *streamMessage(
    text: string,
    ctx?: { contextId?: string },
  ): AsyncGenerator<StreamEvent, void, unknown> {
    const message = this.buildMessage(text, ctx);
    const res = await fetch(this.baseUrl + "/", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: newId("rpc"),
        method: "message/stream",
        params: { message },
      }),
    });
    if (!res.ok || !res.body) {
      throw new A2AError(res.status, `stream failed: ${res.status}`);
    }
    for await (const frame of parseSse(res.body)) {
      const parsed = JSON.parse(frame) as JsonRpcResponse;
      if (parsed.error) throw new A2AError(parsed.error.code, parsed.error.message);
      if (parsed.result) yield parsed.result as StreamEvent;
    }
  }

  async getTask(id: string): Promise<Task> {
    return (await this.rpc("tasks/get", { id })) as Task;
  }

  async cancelTask(id: string): Promise<Task> {
    return (await this.rpc("tasks/cancel", { id })) as Task;
  }

  // -------------------------------------------------------------------------

  private buildMessage(text: string, ctx?: { contextId?: string }): Message {
    return textMessage("user", text, { contextId: ctx?.contextId });
  }

  private async rpc(method: string, params: unknown): Promise<unknown> {
    const res = await fetch(this.baseUrl + "/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: newId("rpc"), method, params }),
    });
    const json = (await res.json()) as JsonRpcResponse;
    if (json.error) throw new A2AError(json.error.code, json.error.message);
    return json.result;
  }
}

/** Minimal SSE frame parser over a WHATWG ReadableStream of bytes. */
async function* parseSse(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<string, void, unknown> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let sep: number;
    while ((sep = buffer.indexOf("\n\n")) !== -1) {
      const rawEvent = buffer.slice(0, sep);
      buffer = buffer.slice(sep + 2);
      const dataLines = rawEvent
        .split("\n")
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).trim());
      if (dataLines.length) yield dataLines.join("\n");
    }
  }
}

export { PROTOCOL_VERSION };
