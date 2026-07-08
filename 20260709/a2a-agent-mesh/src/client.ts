import type { AgentCard, Message, MessageSendParams, Task } from "./types.ts";
import { newId } from "./ids.ts";
import { textPart } from "./parts.ts";
import type { JsonRpcResponse } from "./jsonrpc.ts";

const AGENT_CARD_PATH = "/.well-known/agent-card.json";

/**
 * A2A client: discovers a remote agent via its Agent Card and speaks the
 * JSON-RPC transport (message/send, tasks/get, tasks/cancel).
 */
export class A2AClient {
  public readonly card: AgentCard;
  private readonly endpoint: string;

  private constructor(card: AgentCard, endpoint: string) {
    this.card = card;
    this.endpoint = endpoint;
  }

  /** Discover an agent from its base URL by fetching the well-known Agent Card. */
  static async fromBaseUrl(baseUrl: string): Promise<A2AClient> {
    const base = baseUrl.replace(/\/$/, "");
    const res = await fetch(base + AGENT_CARD_PATH);
    if (!res.ok) throw new Error(`Failed to fetch Agent Card (${res.status}) from ${base}`);
    const card = (await res.json()) as AgentCard;
    return new A2AClient(card, card.url || base + "/");
  }

  /** Construct directly from an already-known Agent Card. */
  static fromCard(card: AgentCard): A2AClient {
    return new A2AClient(card, card.url);
  }

  private async rpc<T>(method: string, params: unknown): Promise<T> {
    const res = await fetch(this.endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: newId(), method, params }),
    });
    const payload = (await res.json()) as JsonRpcResponse;
    if ("error" in payload) {
      throw new Error(`A2A error ${payload.error.code}: ${payload.error.message}`);
    }
    return payload.result as T;
  }

  /** Send a fully-formed message. Returns the resulting Task. */
  sendMessage(params: MessageSendParams): Promise<Task> {
    return this.rpc<Task>("message/send", params);
  }

  /** Convenience: send a plain text message and return the resulting Task. */
  sendText(text: string, opts: { taskId?: string; contextId?: string } = {}): Promise<Task> {
    const message: Message = {
      role: "user",
      messageId: newId("msg"),
      kind: "message",
      parts: [textPart(text)],
      ...(opts.taskId ? { taskId: opts.taskId } : {}),
      ...(opts.contextId ? { contextId: opts.contextId } : {}),
    };
    return this.sendMessage({ message, configuration: { blocking: true } });
  }

  getTask(id: string, historyLength?: number): Promise<Task> {
    return this.rpc<Task>("tasks/get", { id, ...(historyLength ? { historyLength } : {}) });
  }

  cancelTask(id: string): Promise<Task> {
    return this.rpc<Task>("tasks/cancel", { id });
  }
}
