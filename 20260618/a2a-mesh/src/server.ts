/**
 * A2AServer — a reusable, zero-dependency A2A-compliant agent server.
 *
 * Each agent is just an {@link AgentCard} plus a handler that turns an
 * incoming user {@link Message} into output {@link Part}s. The server takes
 * care of the protocol mechanics:
 *
 *   GET  /.well-known/agent.json   → discovery (serves the Agent Card)
 *   POST /                         → JSON-RPC 2.0 endpoint
 *        - message/send            → create a task, run the handler, return it
 *        - message/stream          → same, but stream status events over SSE
 *        - tasks/get               → fetch a task by id
 *        - tasks/cancel            → cancel a (terminal-safe) task
 */

import http from "node:http";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import {
  AgentCard,
  Artifact,
  ErrorCodes,
  JsonRpcRequest,
  JsonRpcResponse,
  Message,
  MessageSendParams,
  Part,
  Task,
  TaskIdParams,
  TaskState,
} from "./types.js";

/**
 * Result of an agent handler: the parts that become the task's artifact,
 * and the terminal state to land the task in (defaults to "completed").
 */
export interface HandlerResult {
  parts: Part[];
  state?: Extract<TaskState, "completed" | "failed" | "input-required">;
  artifactName?: string;
}

export type AgentHandler = (
  message: Message,
  task: Task,
) => Promise<HandlerResult> | HandlerResult;

function now(): string {
  return new Date().toISOString();
}

export class A2AServer {
  private readonly card: AgentCard;
  private readonly handler: AgentHandler;
  private readonly tasks = new Map<string, Task>();
  private server?: http.Server;

  constructor(card: AgentCard, handler: AgentHandler) {
    this.card = card;
    this.handler = handler;
  }

  /** Start listening. With port 0 the OS assigns a free port. */
  async listen(port = 0): Promise<number> {
    this.server = http.createServer((req, res) => {
      this.route(req, res).catch((err) => {
        this.sendJson(res, 500, { error: String(err) });
      });
    });
    await new Promise<void>((resolve) =>
      this.server!.listen(port, "127.0.0.1", resolve),
    );
    const assigned = (this.server!.address() as AddressInfo).port;
    // Reflect the real bound URL back into the published card.
    this.card.url = `http://127.0.0.1:${assigned}/`;
    return assigned;
  }

  async close(): Promise<void> {
    if (!this.server) return;
    await new Promise<void>((resolve, reject) =>
      this.server!.close((err) => (err ? reject(err) : resolve())),
    );
  }

  // -- routing --------------------------------------------------------------

  private async route(
    req: http.IncomingMessage,
    res: http.ServerResponse,
  ): Promise<void> {
    if (req.method === "GET" && req.url === "/.well-known/agent.json") {
      this.sendJson(res, 200, this.card);
      return;
    }
    if (req.method === "POST" && (req.url === "/" || req.url === "")) {
      await this.handleRpc(req, res);
      return;
    }
    this.sendJson(res, 404, { error: "not found" });
  }

  private async handleRpc(
    req: http.IncomingMessage,
    res: http.ServerResponse,
  ): Promise<void> {
    let rpc: JsonRpcRequest;
    try {
      rpc = JSON.parse(await readBody(req)) as JsonRpcRequest;
    } catch {
      this.sendRpcError(res, null, ErrorCodes.ParseError, "invalid JSON");
      return;
    }
    if (rpc.jsonrpc !== "2.0" || typeof rpc.method !== "string") {
      this.sendRpcError(res, rpc?.id ?? null, ErrorCodes.InvalidRequest, "bad request");
      return;
    }

    switch (rpc.method) {
      case "message/send":
        await this.onMessageSend(rpc, res);
        return;
      case "message/stream":
        await this.onMessageStream(rpc, res);
        return;
      case "tasks/get":
        this.onTaskGet(rpc, res);
        return;
      case "tasks/cancel":
        this.onTaskCancel(rpc, res);
        return;
      default:
        this.sendRpcError(
          res,
          rpc.id,
          ErrorCodes.MethodNotFound,
          `unknown method: ${rpc.method}`,
        );
    }
  }

  // -- method handlers ------------------------------------------------------

  private newTask(message: Message): Task {
    const task: Task = {
      kind: "task",
      id: randomUUID(),
      contextId: message.contextId ?? randomUUID(),
      status: { state: "submitted", timestamp: now() },
      history: [message],
      artifacts: [],
    };
    this.tasks.set(task.id, task);
    return task;
  }

  private async runHandler(task: Task, message: Message): Promise<void> {
    task.status = { state: "working", timestamp: now() };
    try {
      const result = await this.handler(message, task);
      const artifact: Artifact = {
        artifactId: randomUUID(),
        name: result.artifactName,
        parts: result.parts,
      };
      task.artifacts.push(artifact);
      task.status = { state: result.state ?? "completed", timestamp: now() };
    } catch (err) {
      task.status = {
        state: "failed",
        timestamp: now(),
        message: {
          kind: "message",
          role: "agent",
          messageId: randomUUID(),
          parts: [{ kind: "text", text: `handler error: ${String(err)}` }],
        },
      };
    }
  }

  private async onMessageSend(
    rpc: JsonRpcRequest,
    res: http.ServerResponse,
  ): Promise<void> {
    const params = rpc.params as MessageSendParams;
    if (!params?.message) {
      this.sendRpcError(res, rpc.id, ErrorCodes.InvalidParams, "missing message");
      return;
    }
    const task = this.newTask(params.message);
    await this.runHandler(task, params.message);
    this.sendRpcResult(res, rpc.id, task);
  }

  private async onMessageStream(
    rpc: JsonRpcRequest,
    res: http.ServerResponse,
  ): Promise<void> {
    const params = rpc.params as MessageSendParams;
    if (!params?.message) {
      this.sendRpcError(res, rpc.id, ErrorCodes.InvalidParams, "missing message");
      return;
    }
    if (!this.card.capabilities.streaming) {
      this.sendRpcError(res, rpc.id, ErrorCodes.InvalidRequest, "streaming unsupported");
      return;
    }
    res.writeHead(200, {
      "content-type": "text/event-stream",
      "cache-control": "no-cache",
      connection: "keep-alive",
    });
    const task = this.newTask(params.message);
    const emit = (payload: unknown) => res.write(`data: ${JSON.stringify(payload)}\n\n`);
    // Initial snapshot, then run, then final snapshot.
    emit(this.rpcResult(rpc.id, task));
    await this.runHandler(task, params.message);
    emit(this.rpcResult(rpc.id, task));
    res.end();
  }

  private onTaskGet(rpc: JsonRpcRequest, res: http.ServerResponse): void {
    const id = (rpc.params as TaskIdParams)?.id;
    const task = id ? this.tasks.get(id) : undefined;
    if (!task) {
      this.sendRpcError(res, rpc.id, ErrorCodes.TaskNotFound, "task not found");
      return;
    }
    this.sendRpcResult(res, rpc.id, task);
  }

  private onTaskCancel(rpc: JsonRpcRequest, res: http.ServerResponse): void {
    const id = (rpc.params as TaskIdParams)?.id;
    const task = id ? this.tasks.get(id) : undefined;
    if (!task) {
      this.sendRpcError(res, rpc.id, ErrorCodes.TaskNotFound, "task not found");
      return;
    }
    const terminal: TaskState[] = ["completed", "failed", "canceled", "rejected"];
    if (terminal.includes(task.status.state)) {
      this.sendRpcError(res, rpc.id, ErrorCodes.TaskNotCancelable, "task is terminal");
      return;
    }
    task.status = { state: "canceled", timestamp: now() };
    this.sendRpcResult(res, rpc.id, task);
  }

  // -- low-level write helpers ---------------------------------------------

  private rpcResult<R>(id: string | number, result: R): JsonRpcResponse<R> {
    return { jsonrpc: "2.0", id, result };
  }

  private sendJson(res: http.ServerResponse, status: number, body: unknown): void {
    const text = JSON.stringify(body);
    res.writeHead(status, { "content-type": "application/json" });
    res.end(text);
  }

  private sendRpcResult<R>(res: http.ServerResponse, id: string | number, result: R): void {
    this.sendJson(res, 200, this.rpcResult(id, result));
  }

  private sendRpcError(
    res: http.ServerResponse,
    id: string | number | null,
    code: number,
    message: string,
  ): void {
    this.sendJson(res, 200, { jsonrpc: "2.0", id, error: { code, message } });
  }
}

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => (data += chunk));
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}
